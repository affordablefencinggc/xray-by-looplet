import { z } from "zod";
import { constructionFormSchema, createEmptyConstructionForm, type ConstructionForm } from "./constructionForm.ts";
import { FIELD_SECTIONS, fieldSectionLabel } from "./fieldSections.ts";

/**
 * F-14: the worksheet travels to another device as a file and comes back. A field copy carries every section and the
 * SHA-256 of each as it was taken; its return carries the same base. Bringing a return back compares each section three
 * ways: changed only in the field (taken), changed only here (kept), the same, or changed differently on both (this
 * device's version stays in place and the field copy's is kept beside it until a person chooses). Nothing is deleted: a
 * replaced or unchosen version stays in the kept copies. There is no live sync and no team storage: copies are files.
 */
const FORMAT = "xray.construction-field-copy/1";
/** A worksheet draft is at most 2,000,000 characters, so a larger file is not a field copy; checked before the file is read. */
export const FIELD_COPY_MAX_BYTES = 4_000_000;
type Kept = ConstructionForm["fieldKept"][number];
type Exchange = ConstructionForm["fieldExchanges"][number];
type Print = { sectionId: string; sha256: string };

const fileSchema = z.object({
  format: z.literal(FORMAT),
  kind: z.enum(["field-copy", "field-return"]),
  projectId: z.string().min(1).max(200),
  projectName: z.string().max(500),
  copyId: z.string().min(1).max(200),
  takenAt: z.string().max(100),
  takenBy: z.string().max(200),
  returnedAt: z.string().max(100),
  returnedBy: z.string().max(200),
  base: z.array(z.object({ sectionId: z.string().max(100), sha256: z.string().regex(/^[0-9a-f]{64}$/) }).strict()).max(100),
  sections: z.record(z.string(), z.record(z.string(), z.unknown())),
}).strict();
export type FieldCopyFile = z.infer<typeof fileSchema>;

/** Stable JSON (object keys sorted), so the same content has the same text and fingerprint on every device. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function sectionOf(sectionId: string) {
  const section = FIELD_SECTIONS.find((candidate) => candidate.id === sectionId);
  if (!section) throw Error(`The worksheet has no section ${sectionId}.`);
  return section;
}

function sectionValue(form: ConstructionForm, sectionId: string): Record<string, unknown> {
  return Object.fromEntries(sectionOf(sectionId).keys.map((key) => [key, (form as Record<string, unknown>)[key]]));
}

/** One section's content as stable text; its SHA-256 is the section's fingerprint. */
export const fieldSectionText = (form: ConstructionForm, sectionId: string) => canonical(sectionValue(form, sectionId));

function withSection(form: ConstructionForm, sectionId: string, value: Record<string, unknown>): ConstructionForm {
  const picked = Object.fromEntries(sectionOf(sectionId).keys.map((key) => [key, value[key]]));
  return constructionFormSchema.parse({ ...form, ...picked });
}

function formFromSections(sections: Record<string, Record<string, unknown>>): ConstructionForm {
  const values = Object.assign({}, ...FIELD_SECTIONS.map((section) => Object.fromEntries(section.keys.map((key) => [key, sections[section.id]?.[key]]))));
  return constructionFormSchema.parse({ ...createEmptyConstructionForm(), ...values });
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const printsOf = (form: ConstructionForm): Promise<Print[]> =>
  Promise.all(FIELD_SECTIONS.map(async (section) => ({ sectionId: section.id, sha256: await sha256Hex(fieldSectionText(form, section.id)) })));

const deviceName = (form: ConstructionForm) => form.fieldDeviceName.trim() || "Unnamed device";
const newId = () => globalThis.crypto.randomUUID();
const exchange = (entry: Omit<Exchange, "taken" | "kept" | "same" | "conflicts" | "prints" | "unmatched"> & Partial<Exchange>): Exchange =>
  ({ taken: [], kept: [], same: [], conflicts: [], prints: [], unmatched: [], ...entry });

/**
 * Saves the worksheet as a file for another device. On a device that opened a field copy this is the copy's return,
 * carrying the base it was taken from; otherwise it is a new field copy whose base is this worksheet as it stands.
 */
export async function saveFieldCopy(form: ConstructionForm, options: { projectId: string; projectName: string; now: string }): Promise<{ file: FieldCopyFile; text: string; form: ConstructionForm }> {
  const name = deviceName(form);
  const sections = Object.fromEntries(FIELD_SECTIONS.map((section) => [section.id, sectionValue(form, section.id)]));
  const origin = form.fieldCopyOf;
  const file: FieldCopyFile = origin === null
    ? { format: FORMAT, kind: "field-copy", projectId: options.projectId, projectName: options.projectName, copyId: newId(), takenAt: options.now, takenBy: name, returnedAt: "", returnedBy: "", base: await printsOf(form), sections }
    : { format: FORMAT, kind: "field-return", projectId: options.projectId, projectName: options.projectName, copyId: origin.copyId, takenAt: origin.takenAt, takenBy: origin.takenBy, returnedAt: options.now, returnedBy: name, base: origin.base, sections };
  // Review finding 11: the issuing device records the base it gave out, so a return is compared with this record, never with
  // the base the returned file says it had.
  const saved = exchange({ at: options.now, kind: origin === null ? "saved-copy" : "saved-return", from: name, copyId: file.copyId, prints: origin === null ? file.base : [] });
  return { file, text: `${JSON.stringify(file, null, 1)}\n`, form: { ...form, fieldExchanges: [...form.fieldExchanges, saved] } };
}

/** Reads a field copy or a return. Another project's copy, a damaged file or one whose sections are not valid is refused. */
export function parseFieldCopyFile(text: string, projectId: string): FieldCopyFile {
  if (text.length > FIELD_COPY_MAX_BYTES) throw Error("This file is not a worksheet field copy: it is larger than a worksheet can be.");
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw Error("This file is not a worksheet field copy: it is not readable."); }
  const parsed = fileSchema.safeParse(raw);
  if (!parsed.success) throw Error("This file is not a worksheet field copy, or it is damaged.");
  const file = parsed.data;
  const ids = Object.keys(file.sections);
  if (ids.length !== FIELD_SECTIONS.length || FIELD_SECTIONS.some((section) => !ids.includes(section.id))) {
    throw Error("This file is not a worksheet field copy, or it is damaged: its sections are not this worksheet's.");
  }
  let form: ConstructionForm;
  try { form = formFromSections(file.sections); } catch { throw Error("This file is not a worksheet field copy, or it is damaged: a section's values are not valid."); }
  if (file.projectId !== projectId) throw Error(`This field copy belongs to another project (${file.projectName}). Open that project first.`);
  return { ...file, sections: Object.fromEntries(FIELD_SECTIONS.map((section) => [section.id, sectionValue(form, section.id)])) };
}

/** Opens a field copy on this device: its sections replace this worksheet's, and each of this device's own differing, non-empty sections is kept. */
export async function openFieldCopy(form: ConstructionForm, file: FieldCopyFile, options: { now: string }): Promise<{ form: ConstructionForm; exchange: Exchange }> {
  if (file.kind !== "field-copy") throw Error("This file is a field copy coming back from another device. Bring it back on the device it was taken from.");
  const incoming = formFromSections(file.sections);
  const empty = createEmptyConstructionForm();
  let next = form;
  const kept: Kept[] = [];
  const taken: string[] = [], same: string[] = [];
  for (const section of FIELD_SECTIONS) {
    const here = fieldSectionText(form, section.id);
    if (here === fieldSectionText(incoming, section.id)) { same.push(section.id); continue; }
    if (here !== fieldSectionText(empty, section.id)) {
      kept.push({ keptId: newId(), sectionId: section.id, state: "before-field-copy", from: deviceName(form), keptAt: options.now, resolvedAt: "", value: here });
    }
    next = withSection(next, section.id, sectionValue(incoming, section.id));
    taken.push(section.id);
  }
  const opened = exchange({ at: options.now, kind: "opened", from: file.takenBy, copyId: file.copyId, taken, same });
  return {
    form: { ...next, fieldCopyOf: { copyId: file.copyId, takenAt: file.takenAt, takenBy: file.takenBy, base: file.base }, fieldKept: [...next.fieldKept, ...kept], fieldExchanges: [...next.fieldExchanges, opened] },
    exchange: opened,
  };
}

/**
 * Brings a return back. For each section: the same on both; changed only in the field (this device still holds the base,
 * or a version already brought back from this copy), taken; changed only here, kept; changed differently on both, a
 * conflict: this device's version stays in place and the field copy's is kept beside it, awaiting a person's choice.
 *
 * Review finding 11: the base is the one this device recorded when it issued the copy (and versions it already brought
 * back from it), never the base the returned file carries, which anyone can edit. A section whose base in the file does
 * not match that record is listed as unmatched. With no record of issuing the copy, nothing is taken on the file's word:
 * every section that differs is kept twice for the person's choice.
 */
export async function bringBackFieldCopy(form: ConstructionForm, file: FieldCopyFile, options: { now: string }): Promise<{ form: ConstructionForm; exchange: Exchange }> {
  if (file.kind !== "field-return") throw Error("This file is a field copy to open on another device, not a return. Open it on the device that will work on it.");
  const incoming = formFromSections(file.sections);
  const [here, there] = await Promise.all([printsOf(form), printsOf(incoming)]);
  const earlier = form.fieldExchanges.filter((entry) => entry.kind === "brought-back" && entry.copyId === file.copyId).flatMap((entry) => entry.prints);
  const issued = form.fieldExchanges.find((entry) => entry.kind === "saved-copy" && entry.copyId === file.copyId && entry.prints.length > 0)?.prints ?? [];
  const unmatched = FIELD_SECTIONS.map((section) => section.id).filter((id) => {
    const recorded = issued.find((entry) => entry.sectionId === id)?.sha256;
    return recorded === undefined || recorded !== file.base.find((entry) => entry.sectionId === id)?.sha256;
  });
  let next = form;
  const kept: Kept[] = [];
  const taken: string[] = [], keptHere: string[] = [], same: string[] = [], conflicts: string[] = [];
  for (const section of FIELD_SECTIONS) {
    const mine = here.find((entry) => entry.sectionId === section.id)!.sha256;
    const theirs = there.find((entry) => entry.sectionId === section.id)!.sha256;
    const bases = new Set([...issued, ...earlier].filter((entry) => entry.sectionId === section.id).map((entry) => entry.sha256));
    if (mine === theirs) same.push(section.id);
    else if (bases.has(mine)) { next = withSection(next, section.id, sectionValue(incoming, section.id)); taken.push(section.id); }
    else if (bases.has(theirs)) keptHere.push(section.id);
    else {
      kept.push({ keptId: newId(), sectionId: section.id, state: "awaiting-review", from: file.returnedBy, keptAt: options.now, resolvedAt: "", value: fieldSectionText(incoming, section.id) });
      conflicts.push(section.id);
    }
  }
  const back = exchange({ at: options.now, kind: "brought-back", from: file.returnedBy, copyId: file.copyId, taken, kept: keptHere, same, conflicts, prints: there, unmatched });
  return { form: { ...next, fieldKept: [...next.fieldKept, ...kept], fieldExchanges: [...next.fieldExchanges, back] }, exchange: back };
}

/** A person's choice for one conflict. The version not chosen stays in the kept copies. */
export function resolveFieldConflict(form: ConstructionForm, keptId: string, choice: "this-device" | "field-copy", now: string): ConstructionForm {
  const entry = form.fieldKept.find((candidate) => candidate.keptId === keptId);
  if (!entry) throw Error("That kept copy is not on this device.");
  if (entry.state !== "awaiting-review") throw Error("This conflict has already been chosen; both versions stay in the kept copies.");
  const mark = (state: Kept["state"]) => (candidate: Kept) => candidate.keptId === keptId ? { ...candidate, state, resolvedAt: now } : candidate;
  if (choice === "this-device") return { ...form, fieldKept: form.fieldKept.map(mark("not-chosen")) };
  const replaced: Kept = { keptId: newId(), sectionId: entry.sectionId, state: "not-chosen", from: deviceName(form), keptAt: now, resolvedAt: now, value: fieldSectionText(form, entry.sectionId) };
  const next = withSection(form, entry.sectionId, JSON.parse(entry.value) as Record<string, unknown>);
  return { ...next, fieldKept: [...next.fieldKept.map(mark("chosen")), replaced] };
}

const ROW_LABELS: Record<string, string> = {
  currentRevisions: "Current drawing", rfis: "RFI", submittals: "Submittal", submissions: "Submission", reviews: "Review", itpSteps: "Step",
  asBuiltSources: "As-built drawing", asBuiltRedlines: "Redline", deliveryOrders: "Order", deliveryOrderLines: "Order line",
  deliveryDockets: "Docket", deliveryDocketLines: "Docket line", deliveryReturns: "Return", deliveryReturnLines: "Return line",
  deliveryInvoices: "Invoice", deliveryInvoiceLines: "Invoice line", timesheetEntries: "Timesheet entry", timesheetOutputs: "Output",
  safetyPermits: "Permit", safetyWork: "Work", safetyObservations: "Observation", claimItems: "Contract item", claims: "Claim",
  claimLines: "Claim line", twItems: "Temporary works item", twCranes: "Crane", twChart: "Chart point", twLifts: "Lift",
  offlineRequired: "Required item", offlineBundled: "Bundled item", offlineExpected: "Assembly fingerprint", syncServer: "Server record",
  syncPushes: "Push", dsrReports: "Report", dsrLabour: "Labour line", dsrPlant: "Plant line", dsrWork: "Work record",
  dsrAttachments: "Attachment", punchTasks: "Task", punchEvidence: "Evidence",
};
const words = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
const shown = (value: unknown) => value === "" ? "(blank)" : typeof value === "string" ? value : JSON.stringify(value);
const rowSummary = (row: unknown) => {
  const filled = Object.values(row as Record<string, unknown>).filter((value) => typeof value === "string" && value !== "").slice(0, 3);
  return filled.length > 0 ? filled.join(", ") : "(blank row)";
};

/** What differs between this device's section and a kept version, field by field, in the worksheet's own words (at most 50 lines). */
export function fieldSectionDifferences(form: ConstructionForm, entry: Pick<Kept, "sectionId" | "value">): Array<{ where: string; here: string; there: string }> {
  const mine = sectionValue(form, entry.sectionId);
  const theirs = JSON.parse(entry.value) as Record<string, unknown>;
  const lines: Array<{ where: string; here: string; there: string }> = [];
  for (const key of sectionOf(entry.sectionId).keys) {
    const a = mine[key], b = theirs[key];
    if (Array.isArray(a) && Array.isArray(b)) {
      const label = ROW_LABELS[key] ?? words(key);
      for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
        if (index >= a.length) { lines.push({ where: `${label} ${index + 1}`, here: "(not on this device)", there: rowSummary(b[index]) }); continue; }
        if (index >= b.length) { lines.push({ where: `${label} ${index + 1}`, here: rowSummary(a[index]), there: "(not in this version)" }); continue; }
        const left = a[index] as Record<string, unknown>, right = b[index] as Record<string, unknown>;
        for (const field of new Set([...Object.keys(left), ...Object.keys(right)])) {
          if (canonical(left[field]) !== canonical(right[field])) lines.push({ where: `${label} ${index + 1} ${words(field)}`, here: shown(left[field]), there: shown(right[field]) });
        }
      }
    } else if (canonical(a) !== canonical(b)) {
      const label = words(key);
      lines.push({ where: label.charAt(0).toUpperCase() + label.slice(1), here: shown(a), there: shown(b) });
    }
  }
  return lines.slice(0, 50);
}

/** One sentence for an exchange of field copies, as the worksheet and its result show it. */
export function fieldExchangeSentence(entry: Exchange): string {
  const list = (ids: readonly string[]) => ids.length === 0 ? "none" : ids.map(fieldSectionLabel).join(", ");
  const count = (n: number) => `${n} ${n === 1 ? "section" : "sections"}`;
  switch (entry.kind) {
    case "saved-copy": return `A field copy was saved at ${entry.at} on ${entry.from}.`;
    case "saved-return": return `This field copy was saved to return it at ${entry.at} on ${entry.from}.`;
    case "opened": return `The field copy from ${entry.from} was opened at ${entry.at}. Taken from it: ${list(entry.taken)}. Already the same: ${count(entry.same.length)}.`;
    case "brought-back": {
      const base = `The field copy from ${entry.from} was brought back at ${entry.at}. Taken from the field copy: ${list(entry.taken)}. Kept from this device: ${list(entry.kept)}. Changed on both, both versions kept for your choice: ${list(entry.conflicts)}. The same on both: ${count(entry.same.length)}.`;
      if (entry.unmatched.length === FIELD_SECTIONS.length) return `${base} This device has no record of issuing this field copy, so every section that differs is kept twice for your choice.`;
      if (entry.unmatched.length > 0) return `${base} The base this return carries does not match the copy this device issued for: ${list(entry.unmatched)}; this device's own record was used.`;
      return base;
    }
  }
}

/** How a kept copy is described in the list of kept copies. */
export const fieldKeptStateText: Record<Kept["state"], string> = {
  "awaiting-review": "the field copy's version, waiting for your choice",
  "chosen": "the field copy's version, chosen",
  "not-chosen": "a version not chosen, kept",
  "before-field-copy": "this device's version before a field copy replaced it, kept",
};
