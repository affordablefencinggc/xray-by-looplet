import { z } from "zod";
import type { StructuralSectionForm } from "./structuralForm.ts";

const draftRecord = z.object({
  source: z.string().max(200), designation: z.string().max(120), revision: z.string().max(80),
  location: z.string().max(200), originalValue: z.string().max(80), unit: z.string().max(20),
}).strict();
const required = (limit: number) => z.string().trim().min(1).max(limit);
const publishedRecord = z.object({
  source: required(200), designation: required(120), revision: required(80), location: required(200),
  originalValue: z.string().max(80).regex(/^(?:\d+(?:\.\d+)?|\.\d+)$/), unit: z.enum(["kg/m", "lb/ft"]),
}).strict();
export type SectionRevision = z.infer<typeof publishedRecord>;
export function sectionRevisionKey(record: Pick<SectionRevision, "source" | "designation" | "revision">) {
  return JSON.stringify([record.source, record.designation, record.revision]);
}
export const sectionRevisionLibrarySchema = z.object({
  projectId: z.string().max(200), draft: draftRecord, entries: z.array(publishedRecord).max(100),
  selectedKey: z.string().max(1000), targetSectionId: z.string().max(1000),
  links: z.array(z.object({ sectionId: required(1000), record: publishedRecord }).strict()).max(200),
}).strict().superRefine((library, context) => {
  if (new Set(library.entries.map(sectionRevisionKey)).size !== library.entries.length ||
      new Set(library.links.map(link => link.sectionId)).size !== library.links.length) {
    context.addIssue({ code: "custom", message: "Duplicate source revision or section selection." });
  }
  if ((library.entries.length || library.links.length) && !library.projectId.trim()) {
    context.addIssue({ code: "custom", message: "These recorded revisions need a project." });
  }
});
export type SectionRevisionLibrary = z.infer<typeof sectionRevisionLibrarySchema>;
const emptyRecord = (): SectionRevisionLibrary["draft"] => ({ source: "", designation: "", revision: "", location: "", originalValue: "", unit: "" });
export const createEmptySectionRevisionLibrary = (): SectionRevisionLibrary => ({
  projectId: "", draft: emptyRecord(), entries: [], selectedKey: "", targetSectionId: "", links: [],
});

/** Round an exact positive mass to the member schedule's 0.001 kg/m precision, half up. */
export function previewSectionRevision(input: unknown) {
  const parsed = publishedRecord.safeParse(input);
  if (!parsed.success) throw Error("Enter a source, section designation, revision, table location, positive decimal mass and its original kg/m or lb/ft unit.");
  const record = parsed.data;
  const [whole, fraction = ""] = record.originalValue.split(".");
  let numerator = BigInt((whole || "0") + fraction), denominator = 10n ** BigInt(fraction.length);
  if (record.unit === "lb/ft") {
    // International avoirdupois pound = 0.45359237 kg, international foot = 0.3048 m.
    numerator *= 45359237n;
    denominator *= 30480000n;
  }
  if (numerator === 0n || numerator > 100000n * denominator) throw Error("The existing section schedule requires a positive mass no greater than 100000 kg/m.");
  const scaled = 1000n * numerator, grams = (2n * scaled + denominator) / (2n * denominator);
  if (grams === 0n) throw Error("This mass rounds to zero at the section schedule's 0.001 kg/m precision.");
  const tail = (grams % 1000n).toString().padStart(3, "0").replace(/0+$/, "");
  const scheduleKgPerM = String(grams / 1000n) + (tail ? "." + tail : "");
  const rounded = scaled % denominator !== 0n;
  const sourceReference = record.source + ", " + record.location + ", " + record.designation + ", revision " + record.revision +
    "; original " + record.originalValue + " " + record.unit + "; schedule " + scheduleKgPerM + " kg/m" + (rounded ? " (rounded to 0.001 kg/m)" : " (exact)");
  return { record, scheduleKgPerM, rounded, sourceReference };
}

function projectLibrary(input: SectionRevisionLibrary, projectId: string | undefined) {
  if (!projectId || !projectId.trim() || projectId.length > 200) throw Error("Open a current project before recording a section revision.");
  const library = sectionRevisionLibrarySchema.parse(input);
  if (library.projectId && library.projectId !== projectId) throw Error("These section revisions belong to another project.");
  return { ...library, projectId };
}
function sameRecord(a: SectionRevision, b: SectionRevision) {
  return sectionRevisionKey(a) === sectionRevisionKey(b) && a.location === b.location &&
    a.originalValue === b.originalValue && a.unit === b.unit;
}
export function addSectionRevision(input: SectionRevisionLibrary, projectId?: string): SectionRevisionLibrary {
  const library = projectLibrary(input, projectId);
  const { record } = previewSectionRevision(library.draft);
  const selectedKey = sectionRevisionKey(record);
  const existing = library.entries.find(entry => sectionRevisionKey(entry) === selectedKey);
  if (existing && !sameRecord(existing, record)) throw Error("This source revision already exists with different evidence. Record another revision.");
  if (!existing && library.entries.length >= 100) throw Error("The project section library holds up to 100 revisions.");
  return { ...library, selectedKey, draft: emptyRecord(), entries: existing ? library.entries : [...library.entries, record] };
}
function targetSection(sections: StructuralSectionForm[], target: string) {
  const found = sections.filter(section => section.sectionId.trim() === target.trim());
  if (!target.trim() || found.length !== 1) throw Error("Select exactly one existing schedule section with a unique identifier.");
  return found[0];
}
export function applySectionRevision(input: SectionRevisionLibrary, sections: StructuralSectionForm[], projectId?: string) {
  const library = projectLibrary(input, projectId), section = targetSection(sections, library.targetSectionId);
  const selected = library.entries.find(entry => sectionRevisionKey(entry) === library.selectedKey);
  if (!selected) throw Error("Select a recorded source revision before applying it to the section.");
  const value = previewSectionRevision(selected), sectionId = section.sectionId.trim();
  const links = library.links.filter(link => link.sectionId !== sectionId);
  if (links.length >= 200) throw Error("The project holds up to 200 linked sections.");
  return {
    library: { ...library, links: [...links, { sectionId, record: { ...value.record } }] },
    sections: sections.map(row => row === section ? { ...row, massKgPerM: { value: value.scheduleKgPerM, sourceReference: value.sourceReference } } : row),
  };
}
export function inspectSectionRevision(input: SectionRevisionLibrary, sections: StructuralSectionForm[], projectId?: string) {
  const library = projectLibrary(input, projectId), section = targetSection(sections, library.targetSectionId);
  const link = library.links.find(item => item.sectionId === section.sectionId.trim());
  if (!link) throw Error("This section has no applied source revision.");
  const entry = library.entries.find(item => sectionRevisionKey(item) === sectionRevisionKey(link.record));
  if (!entry || !sameRecord(link.record, entry)) throw Error("The recorded source revision has changed or is missing.");
  const result = previewSectionRevision(link.record);
  if (section.massKgPerM?.value !== result.scheduleKgPerM || section.massKgPerM.sourceReference !== result.sourceReference) {
    throw Error("The schedule mass or source changed after this revision was applied.");
  }
  return result;
}
