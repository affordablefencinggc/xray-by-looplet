import { z } from "zod";
import { calculateStructuralForm, createEmptyStructuralForm, type StructuralForm } from "./structuralForm.ts";
import { structuralFingerprint } from "./structuralReport.ts";

export const contributionUnits = ["N", "kN", "lbf", "kip"] as const;
type ForceUnit = typeof contributionUnits[number];
const text = z.string().max(1000);
const numberText = z.string().max(80);
const common = { caseId: text, itemId: text, source: text, revision: text };
const forceSchema = z.object({ ...common, kind: z.literal("Applied force"), value: numberText, unit: z.enum(["", ...contributionUnits]) }).strict();
const massSchema = z.object({
  ...common, kind: z.literal("Member mass"), memberId: text, lengthRevision: text, sectionRevision: text,
  gravity: numberText, gravitySource: text, gravityRevision: text, direction: z.enum(["", "Positive", "Negative"]),
}).strict();
const revisionSchema = z.object({ combinationId: text, caseId: text, caseRevision: text, factorRevision: text }).strict();
export const MAX_CONTRIBUTIONS = 200;
export const loadContributionFormSchema = z.object({
  combinationId: text, revisions: z.array(revisionSchema).max(2000),
  entries: z.array(z.discriminatedUnion("kind", [forceSchema, massSchema])).max(MAX_CONTRIBUTIONS),
  binding: z.object({ projectId: text, fingerprint: text }).strict().nullable(),
}).strict();
export type LoadContributionForm = z.infer<typeof loadContributionFormSchema>;
export type ContributionEntry = LoadContributionForm["entries"][number];
export type ContributionRevision = LoadContributionForm["revisions"][number];

export function createEmptyLoadContributionForm(): LoadContributionForm {
  return { combinationId: "", revisions: [], entries: [], binding: null };
}
export function createContributionEntry(kind: ContributionEntry["kind"]): ContributionEntry {
  const fields = { caseId: "", itemId: "", source: "", revision: "" };
  return kind === "Applied force" ? { ...fields, kind, value: "", unit: "" } : {
    ...fields, kind, memberId: "", lengthRevision: "", sectionRevision: "",
    gravity: "", gravitySource: "", gravityRevision: "", direction: "",
  };
}

export function bindLoadContributions(value: LoadContributionForm, schedule: StructuralForm, projectId: string): LoadContributionForm {
  return { ...value, binding: { projectId, fingerprint: structuralFingerprint(schedule) } };
}

function required(value: string, label: string) {
  const trimmed = value.trim();
  if (!trimmed) throw Error("Enter " + label + ".");
  return trimmed;
}

function unique<T>(rows: readonly T[], label: string) {
  if (rows.length !== 1) throw Error(label + (rows.length ? " is duplicated." : " is missing."));
  return rows[0];
}

// One common force scale is 10^-16 N. A signed force with three decimal places and
// the exact conventional pound-force (4.4482216152605 N) both fit on this scale.
const newtonsTimes1e13: Record<ForceUnit, bigint> = { N: 10000000000000n, kN: 10000000000000000n, lbf: 44482216152605n, kip: 44482216152605000n };
function unitScale(unit: string) {
  if (!contributionUnits.includes(unit as ForceUnit)) throw Error("Incompatible or missing force unit: " + (unit || "(blank)") + ". Use N, kN, lbf or kip.");
  return newtonsTimes1e13[unit as ForceUnit];
}

function milli(raw: string, label: string, positive = false, maximum = 1000000) {
  const value = raw.trim();
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) throw Error(label + " needs an explicit decimal with at most three places.");
  const [whole, digits = ""] = value.replace(/^-/, "").split(".");
  const fraction = digits.replace(/0+$/, "");
  if (fraction.length > 3) throw Error(label + " needs an explicit decimal with at most three places.");
  const unsigned = BigInt(whole || "0") * 1000n + BigInt(fraction.padEnd(3, "0"));
  if (unsigned > BigInt(maximum) * 1000n) throw Error(label + " exceeds its supported range.");
  const result = value.startsWith("-") ? -unsigned : unsigned;
  if (positive && result <= 0n) throw Error(label + " must be positive.");
  return result;
}

function decimal(value: bigint, places: number) {
  const sign = value < 0n ? "-" : "";
  const digits = (value < 0n ? -value : value).toString().padStart(places + 1, "0");
  const fraction = digits.slice(-places).replace(/0+$/, "");
  return sign + digits.slice(0, -places) + (fraction ? "." + fraction : "");
}

function contribution(entry: ContributionEntry, schedule: StructuralForm) {
  const itemId = required(entry.itemId, "the contribution ID");
  const source = required(entry.source, itemId + " source");
  const revision = required(entry.revision, itemId + " revision");
  if (entry.kind === "Applied force") {
    const raw = milli(entry.value, itemId + " force") * unitScale(entry.unit);
    return { raw, itemId, source, revision, equation: entry.value.trim() + " " + entry.unit + " = " + decimal(raw, 19) + " kN", model: null };
  }
  const memberId = required(entry.memberId, itemId + " schedule member");
  const member = unique(schedule.members.filter(row => row.memberId.trim() === memberId), "Schedule member " + memberId);
  const sectionId = required(member.sectionId, memberId + " section");
  const section = unique(schedule.sections.filter(row => row.sectionId.trim() === sectionId), "Section " + sectionId);
  const lengthSource = required(member.length.sourceReference, memberId + " length source");
  const lengthRevision = required(entry.lengthRevision, memberId + " length revision");
  const sectionRevision = required(entry.sectionRevision, sectionId + " mass-per-length revision");
  if (!section.massKgPerM) throw Error(sectionId + " mass per metre is missing.");
  const sectionSource = required(section.massKgPerM.sourceReference, sectionId + " mass-per-length source");
  const gravitySource = required(entry.gravitySource, itemId + " gravity source");
  const gravityRevision = required(entry.gravityRevision, itemId + " gravity revision");
  if (!entry.direction) throw Error("Choose the direction of the weight for " + itemId + ".");
  const length = milli(member.length.value, memberId + " length", true, 100000);
  const rate = milli(section.massKgPerM.value, sectionId + " mass per metre", true, 100000);
  const gravity = milli(entry.gravity, itemId + " gravity", true);
  const mass = length * rate;
  const raw = (entry.direction === "Negative" ? -1n : 1n) * mass * gravity * 10000000n;
  return { raw, itemId, source, revision,
    equation: member.length.value.trim() + " m × " + section.massKgPerM.value.trim() + " kg/m = " + decimal(mass, 6)
      + " kg. " + entry.direction + " weight at " + entry.gravity.trim() + " m/s² = " + decimal(raw, 19) + " kN",
    model: { memberId, sectionId, massKg: decimal(mass, 6), lengthSource, lengthRevision, sectionSource, sectionRevision, gravitySource, gravityRevision },
  };
}

function inspect(form: LoadContributionForm, schedule: StructuralForm, projectId: string) {
  if (!form.binding || !projectId.trim() || form.binding.projectId !== projectId) throw Error("Reconcile these records in the current project.");
  if (form.binding.fingerprint !== structuralFingerprint(schedule)) throw Error("The schedule has changed. Check the sources and revisions and reconcile again.");
  const id = required(form.combinationId, "a scheduled combination");
  const combo = unique(schedule.combinations.filter(row => row.combinationId.trim() === id), "Scheduled combination " + id);
  const factors = schedule.combinationFactors.filter(row => row.combinationId.trim() === id);
  if (!factors.length) throw Error(id + " needs at least one scheduled case and factor.");
  const caseIds = new Set(factors.map(factor => required(factor.caseId, "the factor's case")));
  if (caseIds.size !== factors.length) throw Error(id + " repeats a scheduled case or factor.");
  const caseRows = [...caseIds].map(caseId => unique(schedule.loadCases.filter(row => row.caseId.trim() === caseId), "Scheduled case " + caseId));
  for (const load of caseRows) unitScale(load.unit.trim());
  const legacy = calculateStructuralForm({ ...createEmptyStructuralForm(), loadCases: caseRows, combinations: [combo], combinationFactors: factors }).loadCombinations;
  if (!legacy?.consistent || legacy.combinations[0]?.value == null) throw Error("The scheduled combination must reconcile in a common force unit before its contributions can be checked.");

  const usedIds = new Set<string>();
  const usedMembers = new Map<string, Set<string>>();
  const grouped = new Map<string, ReturnType<typeof contribution>[]>();
  for (const entry of form.entries) {
    const caseId = required(entry.caseId, "the case for each contribution");
    if (!caseIds.has(caseId)) throw Error("Contribution case " + caseId + " is outside combination " + id + ".");
    const row = contribution(entry, schedule);
    if (usedIds.has(row.itemId)) throw Error("Duplicate contribution ID " + row.itemId + ".");
    usedIds.add(row.itemId);
    if (row.model) {
      const members = usedMembers.get(caseId) ?? new Set<string>();
      if (members.has(row.model.memberId)) throw Error("Member " + row.model.memberId + " is counted twice in " + caseId + ".");
      members.add(row.model.memberId);
      usedMembers.set(caseId, members);
    }
    const entries = grouped.get(caseId) ?? [];
    entries.push(row);
    grouped.set(caseId, entries);
  }

  let combined = 0n;
  let scheduledCombined = 0n;
  const cases = factors.map((factor, index) => {
    const load = caseRows[index];
    const caseId = load.caseId.trim();
    const revisions = unique(form.revisions.filter(row => row.combinationId.trim() === id && row.caseId.trim() === caseId), "Case and factor revision record for " + caseId);
    const caseRevision = required(revisions.caseRevision, caseId + " schedule source revision");
    const factorRevision = required(revisions.factorRevision, caseId + " factor source revision");
    const entries = grouped.get(caseId);
    if (!entries?.length) throw Error("No applied load or model mass records for " + caseId + ".");
    const expected = load.magnitude.trim()
      ? milli(load.magnitude, caseId + " magnitude") * unitScale(load.unit.trim())
      : milli(load.massKg, caseId + " mass", true) * milli(load.gravityMPerS2, caseId + " gravity", true) * 10000000000n;
    const sum = entries.reduce((value, entry) => value + entry.raw, 0n);
    const factorValue = milli(factor.factor.value, caseId + " combination factor", true);
    combined += sum * factorValue;
    scheduledCombined += expected * factorValue;
    return { caseId, caseSource: load.sourceReference.trim(), caseRevision, factor: factor.factor.value.trim(),
      factorSource: factor.factor.sourceReference.trim(), factorRevision,
      declared: load.magnitude.trim() ? load.magnitude.trim() + " " + load.unit.trim() : load.massKg.trim() + " kg × " + load.gravityMPerS2.trim() + " m/s²",
      entries: entries.map(({raw, ...entry}) => ({ ...entry, forceKN: decimal(raw, 19) })),
      sumKN: decimal(sum, 19), scheduledKN: decimal(expected, 19), differenceKN: decimal(sum - expected, 19),
      factoredKN: decimal(sum * factorValue, 22), matches: sum === expected,
    };
  });
  return { status: cases.every(row => row.matches) ? "reconciled" as const : "mismatch" as const,
    combinationId: id, cases, appliedTotalKN: decimal(combined, 22), scheduledTotalKN: decimal(scheduledCombined, 22),
    scheduleReportValue: legacy.combinations[0].value, scheduleReportUnit: legacy.combinations[0].unit };
}

export function evaluateLoadContributions(input: unknown, schedule: StructuralForm, projectId: string) {
  const parsed = loadContributionFormSchema.safeParse(input);
  if (!parsed.success) return { status: "needs-input" as const, error: "The contribution draft contains missing fields or an incompatible force unit." };
  try { return inspect(parsed.data, schedule, projectId); }
  catch (error) { return { status: "needs-input" as const, error: error instanceof Error ? error.message : "Check the supplied contribution records." }; }
}
