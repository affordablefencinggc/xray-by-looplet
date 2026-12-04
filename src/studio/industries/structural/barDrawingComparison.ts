import { z } from "zod";
import type { StructuralForm } from "./structuralForm.ts";
import type { IndustryProjectRecords } from "../projectRecords.ts";
import { STRUCTURAL_ESTIMATE_LABEL } from "./structuralPolicy.ts";

const text = z.string().max(1000);
const numberText = z.string().max(80);
const rowSchema = z.object({ mark: text, count: numberText, diameterMm: numberText, cutLengthMm: numberText, locator: text }).strict();
const issueSchema = z.object({ projectId: text, drawingId: text, documentId: text, sha256: text, revisionLabel: text }).strict();
export const barDrawingComparisonDraftSchema = z.object({
  scheduleReference: text, scheduleRevision: text, activeIndex: z.number().int().nonnegative().nullable(),
  transcriptions: z.array(z.object({ issue: issueSchema, rows: z.array(rowSchema).max(5000) }).strict()).max(50),
  calculated: z.boolean(),
}).strict();
export type BarDrawingComparisonDraft = z.infer<typeof barDrawingComparisonDraftSchema>;
type Issue = z.infer<typeof issueSchema>;
type Row = z.infer<typeof rowSchema>;
export type BarDrawingContext = {
  projectId?: string; structuralForm: Pick<StructuralForm, "bars">;
  projectRecords?: Pick<IndustryProjectRecords, "drawings">;
  projectSources?: readonly { id: string; sha256: string }[];
};
export const createEmptyBarDrawingRow = (): Row => ({ mark: "", count: "", diameterMm: "", cutLengthMm: "", locator: "" });
export const createEmptyBarDrawingComparisonDraft = (): BarDrawingComparisonDraft => ({
  scheduleReference: "", scheduleRevision: "", activeIndex: null, transcriptions: [], calculated: false,
});

function needed(raw: string, name: string) {
  const value = raw.trim();
  if (!value) throw Error("Enter " + name + ".");
  return value;
}

function findCurrent(documentId: string, context: BarDrawingContext) {
  const projectId = context.projectId;
  if (!projectId?.trim()) throw Error("Open an active project before selecting a drawing.");
  const drawings = context.projectRecords?.drawings ?? [];
  const matches = drawings.flatMap(drawing => drawing.revisions.filter(revision => revision.documentId === documentId)
    .map(revision => ({ drawing, revision })));
  if (matches.length !== 1) throw Error("The issue must identify exactly one revision in the active project drawing register.");
  const { drawing, revision } = matches[0];
  if (drawings.filter(other => other.drawingId === drawing.drawingId).length !== 1) throw Error("The drawing identifier is ambiguous in the project register.");
  if (revision.status !== "current" || drawing.currentDocumentId !== documentId) throw Error("The selected revision is no longer confirmed current in the project drawing register.");
  if (!revision.revisionLabel?.trim()) throw Error("The drawing register must name this issued revision.");
  const documents = context.projectSources?.filter(file => file.id === documentId) ?? [];
  if (documents.length !== 1 || !/^[a-f0-9]{64}$/.test(revision.sha256) || documents[0].sha256 !== revision.sha256) {
    throw Error("The project document and registered drawing issue must have the same document ID and SHA-256.");
  }
  const issue: Issue = { projectId, drawingId: drawing.drawingId, documentId, sha256: revision.sha256, revisionLabel: revision.revisionLabel.trim() };
  return { issue, drawingLabel: drawing.label, fileName: revision.fileName };
}
const sameIssue = (left: Issue, right: Issue) => left.projectId === right.projectId && left.drawingId === right.drawingId &&
  left.documentId === right.documentId && left.sha256 === right.sha256 && left.revisionLabel === right.revisionLabel;
const failure = (error: unknown) => ({ ok: false as const, error: error instanceof Error ? error.message : "The drawing comparison could not be checked." });

/** Selecting another issue retains the previous transcription and gives new document bytes their own rows. */
export function selectBarDrawingIssue(draft: BarDrawingComparisonDraft, documentId: string, context: BarDrawingContext) {
  try {
    const { issue } = findCurrent(documentId, context);
    const existing = draft.transcriptions.findIndex(item => sameIssue(item.issue, issue));
    if (existing >= 0) return { ok: true as const, value: { ...draft, activeIndex: existing, calculated: false } };
    if (draft.transcriptions.length >= 50) throw Error("The worksheet already contains 50 drawing transcriptions.");
    return { ok: true as const, value: { ...draft, activeIndex: draft.transcriptions.length, calculated: false,
      transcriptions: [...draft.transcriptions, { issue, rows: [createEmptyBarDrawingRow()] }] } };
  } catch (error) { return failure(error); }
}

function whole(raw: string, limit: number, name: string) {
  const value = raw.trim().replace(/^0+(?=\d)/, "");
  if (!/^\d{1,9}$/.test(value) || Number(value) < 1 || Number(value) > limit) throw Error(name + " must be a positive whole number up to " + limit + ".");
  return Number(value);
}

// Each length is stored in exact thousandths of a millimetre. No numeric tolerance is assumed.
function length(raw: string, unit: "m" | "mm", name: string): bigint {
  const value = raw.trim().replace(/^0+(?=\d)/, "").replace(/(\.\d*?)0+$/, "$1");
  if (!/^(?:\d{1,9}(?:\.\d{0,3})?|\.\d{1,3})$/.test(value)) throw Error("Enter " + name + " in " + unit + " with up to three decimal places.");
  const [integer, fraction = ""] = value.split(".");
  const thousandths = (BigInt(integer || "0") * 1000n + BigInt(fraction.padEnd(3, "0"))) * (unit === "m" ? 1000n : 1n);
  if (thousandths <= 0n || thousandths > 100_000_000_000n) throw Error(name + " must be positive and within the schedule limit of 100,000 m.");
  return thousandths;
}

function millimetres(value: bigint) {
  const absolute = value < 0n ? -value : value;
  const digits = String(absolute % 1000n).padStart(3, "0").replace(/0+$/, "");
  return (value < 0n ? "-" : "") + String(absolute / 1000n) + (digits ? "." + digits : "");
}
type Bar = { mark: string; count: number; diameter: number; cut: bigint; locator: string };
type InputBar = Omit<Row, "cutLengthMm"> & { cutLength: string };
function indexed(rows: InputBar[], unit: "m" | "mm", label: string) {
  const result = new Map<string, Bar>();
  for (const [i, row] of rows.entries()) {
    if (Object.values(row).every(raw => !raw.trim())) continue;
    const position = label + " row " + (i + 1);
    const mark = needed(row.mark, "the mark for " + position);
    if (result.has(mark)) throw Error("Duplicate mark " + mark + " in the " + label + ". Each mark must be unique on that side.");
    const count = whole(row.count, 1_000_000, position + " quantity");
    const diameter = whole(row.diameterMm, 200, position + " diameter in mm");
    const cut = length(row.cutLength, unit, position + " cut length");
    result.set(mark, { mark, count, diameter, cut, locator: needed(row.locator, "the source location for " + position) });
  }
  if (!result.size) throw Error("Enter at least one complete " + label + " row.");
  return result;
}
const reading = (bar: Bar | undefined) => bar ? { count: bar.count, diameterMm: bar.diameter, cutLengthMm: millimetres(bar.cut), locator: bar.locator } : null;
function difference(schedule: Bar | undefined, drawing: Bar | undefined) {
  const changes: { field: string; delta: string; unit: string }[] = [];
  if (schedule && drawing) {
    if (schedule.count !== drawing.count) changes.push({ field: "quantity", delta: String(drawing.count - schedule.count), unit: "bars" });
    if (schedule.diameter !== drawing.diameter) changes.push({ field: "diameter", delta: String(drawing.diameter - schedule.diameter), unit: "mm" });
    if (schedule.cut !== drawing.cut) changes.push({ field: "cut length", delta: millimetres(drawing.cut - schedule.cut), unit: "mm" });
  }
  return changes;
}

export function compareBarDrawing(input: unknown, context: BarDrawingContext) {
  try {
    const parsed = barDrawingComparisonDraftSchema.safeParse(input);
    if (!parsed.success) throw Error("The reinforcement drawing comparison draft could not be read.");
    const draft = parsed.data;
    const scheduleReference = needed(draft.scheduleReference, "the schedule reference");
    const scheduleRevision = needed(draft.scheduleRevision, "the schedule revision");
    const selected = draft.activeIndex === null ? null : draft.transcriptions[draft.activeIndex];
    if (!selected) throw Error("Select the current issued drawing to compare.");
    if (draft.transcriptions.filter(item => sameIssue(item.issue, selected.issue)).length !== 1) throw Error("Multiple transcriptions identify the same drawing issue. Resolve the duplicate before comparing.");
    if (selected.issue.projectId !== context.projectId) throw Error("This transcription belongs to a different project.");
    const live = findCurrent(selected.issue.documentId, context);
    if (!sameIssue(selected.issue, live.issue)) throw Error("The drawing identity, revision or fingerprint has changed. Select the issue and transcribe its rows.");
    const schedule = indexed(context.structuralForm.bars.map(bar => ({ mark: bar.mark, count: bar.count, diameterMm: bar.diameterMm,
      cutLength: bar.cutLength.value, locator: bar.cutLength.sourceReference })), "m", "schedule");
    const drawing = indexed(selected.rows.map(({ cutLengthMm, ...row }) => ({ ...row, cutLength: cutLengthMm })), "mm", "drawing");
    const marks = [...new Set([...schedule.keys(), ...drawing.keys()])].sort();
    const rows = marks.map(mark => {
      const fromSchedule = schedule.get(mark), fromDrawing = drawing.get(mark), changes = difference(fromSchedule, fromDrawing);
      const status = !fromDrawing ? "schedule only" : !fromSchedule ? "drawing only" : changes.length ? "different" : "matching";
      return { mark, status, schedule: reading(fromSchedule), drawing: reading(fromDrawing), changes };
    });
    const total = (items: Map<string, Bar>) => [...items.values()].reduce((sum, bar) => sum + bar.count, 0);
    return { ok: true as const, record: { ...live, scheduleReference, scheduleRevision, label: STRUCTURAL_ESTIMATE_LABEL,
      scope: "Supplied mark quantity, nominal diameter and cut length", rows, allMatch: rows.every(row => row.status === "matching"),
      scheduleQuantity: total(schedule), drawingQuantity: total(drawing) } };
  } catch (error) { return failure(error); }
}
