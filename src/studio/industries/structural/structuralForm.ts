import { z, ZodError } from "zod";
import { calculateBarScheduleDraft } from "./barSchedule.ts";
import { checkStructuralModelDraft } from "./modelConnectivity.ts";
import { combineLoadsDraft } from "./loadCombinations.ts";
import { calculateMemberScheduleDraft } from "./memberSchedule.ts";
import { modalStudyFormSchema } from "./modalStudy.ts";
import { steelMemberCheckFormSchema } from "./steelMemberCheck.ts";
import { concreteMemberDraftSchema } from "./concreteMemberCheck.ts";
import { materialMethodCheckFormSchema } from "./materialMethodCheck.ts";
import { connectionDemandFormSchema } from "./connectionDemandForm.ts";
import { foundationInteractionDraftSchema } from "./foundationInteraction.ts";
import { retainingStagesFormSchema } from "./retainingStages.ts";
import { sectionRevisionLibrarySchema } from "./sectionRevisionLibrary.ts";
import { loadContributionFormSchema } from "./loadContributionForm.ts";
import { barDrawingComparisonDraftSchema } from "./barDrawingComparison.ts";

const text = z.string().max(1000);
const numericText = z.string().max(80);

/** A draft operand as the user types it: the number and where it came from. Both are strings, so an
 * empty field is visibly empty and never becomes a zero. */
const operandForm = z.object({ value: numericText, sourceReference: text }).strict();

const sectionForm = z.object({
  sectionId: text,
  description: text,
  /** Optional: an empty value means "not supplied", which leaves the mass unknown, never zero. */
  massKgPerM: operandForm.optional(),
}).strict();
const memberForm = z.object({ memberId: text, sectionId: text, length: operandForm }).strict();
const barLibraryForm = z.object({ diameterMm: numericText, massKgPerM: operandForm }).strict();
const barForm = z.object({ mark: text, diameterMm: numericText, count: numericText, cutLength: operandForm }).strict();

const loadCaseForm = z.object({
  caseId: text, description: text, unit: text,
  /** Either a magnitude (negative for an opposing action) or a mass with a gravity, never both. */
  magnitude: numericText, massKg: numericText, gravityMPerS2: numericText,
  sourceReference: text,
}).strict();
const combinationForm = z.object({ combinationId: text, description: text }).strict();
const modelNodeForm = z.object({ nodeId: text, x: numericText, y: numericText, z: numericText }).strict();
const modelMemberForm = z.object({ memberId: text, startNodeId: text, endNodeId: text }).strict();
const combinationFactorForm = z.object({ combinationId: text, caseId: text, factor: operandForm }).strict();

export const structuralFormSchema = z.object({
  sections: z.array(sectionForm).max(200),
  members: z.array(memberForm).max(2000),
  // Defaults keep a draft saved before the bar schedule existed openable.
  barLibrary: z.array(barLibraryForm).max(100).default([]),
  bars: z.array(barForm).max(5000).default([]),
  loadCases: z.array(loadCaseForm).max(200).default([]),
  combinations: z.array(combinationForm).max(200).default([]),
  combinationFactors: z.array(combinationFactorForm).max(2000).default([]),
  modelNodes: z.array(modelNodeForm).max(5000).default([]),
  modelMembers: z.array(modelMemberForm).max(10000).default([]),
  // Studies appear in saved drafts only after someone enters them.
  modalStudy: modalStudyFormSchema.optional(),
  steelMemberCheck: steelMemberCheckFormSchema.optional(),
  concreteMember: concreteMemberDraftSchema.optional(),
  materialMethodCheck: materialMethodCheckFormSchema.optional(),
  connectionDemand: connectionDemandFormSchema.optional(),
  foundationInteraction: foundationInteractionDraftSchema.optional(),
  retainingStages: retainingStagesFormSchema.optional(),
  sectionRevisionLibrary: sectionRevisionLibrarySchema.optional(),
  loadContributions: loadContributionFormSchema.optional(),
  barDrawingComparison: barDrawingComparisonDraftSchema.optional(),
  // S-14: who checked these exact inputs (typed name, not a sign-in), bound by a fingerprint.
  review: z.object({ reviewer: text, reviewedAt: text, fingerprint: text }).strict().nullable().optional(),
  calculated: z.boolean(),
}).strict();

export type StructuralForm = z.infer<typeof structuralFormSchema>;
export type StructuralSectionForm = StructuralForm["sections"][number];
export type StructuralMemberForm = StructuralForm["members"][number];
type OperandForm = z.infer<typeof operandForm>;

const emptyOperand = (): OperandForm => ({ value: "", sourceReference: "" });
export const createEmptyStructuralSection = (): StructuralSectionForm => ({ sectionId: "", description: "", massKgPerM: emptyOperand() });
export const createEmptyStructuralMember = (): StructuralMemberForm => ({ memberId: "", sectionId: "", length: emptyOperand() });
export const createEmptyStructuralBarLibraryEntry = (): StructuralForm["barLibrary"][number] => ({ diameterMm: "", massKgPerM: emptyOperand() });
export const createEmptyStructuralBar = (): StructuralForm["bars"][number] => ({ mark: "", diameterMm: "", count: "", cutLength: emptyOperand() });
export const createEmptyStructuralLoadCase = (): StructuralForm["loadCases"][number] => ({ caseId: "", description: "", unit: "", magnitude: "", massKg: "", gravityMPerS2: "", sourceReference: "" });
export const createEmptyStructuralCombination = (): StructuralForm["combinations"][number] => ({ combinationId: "", description: "" });
export const createEmptyStructuralCombinationFactor = (): StructuralForm["combinationFactors"][number] => ({ combinationId: "", caseId: "", factor: emptyOperand() });
export const createEmptyStructuralModelNode = (): StructuralForm["modelNodes"][number] => ({ nodeId: "", x: "", y: "", z: "" });
export const createEmptyStructuralModelMember = (): StructuralForm["modelMembers"][number] => ({ memberId: "", startNodeId: "", endNodeId: "" });
export const createEmptyStructuralForm = (): StructuralForm => ({
  sections: [createEmptyStructuralSection()],
  members: [],
  barLibrary: [],
  bars: [],
  loadCases: [],
  combinations: [],
  combinationFactors: [],
  modelNodes: [],
  modelMembers: [],
  calculated: false,
});

/** A decimal as typed, optionally negative, never zero, limited to a number of decimals and refused in words. */
function decimalFrom(raw: string, label: string, decimals: number, allowNegative: boolean): number {
  const trimmed = raw.trim();
  if (trimmed === "") throw Error(`${label}: enter the value.`);
  const pattern = allowNegative ? /^-?(?:\d+(?:\.\d*)?|\.\d+)$/ : /^(?:\d+(?:\.\d*)?|\.\d+)$/;
  if (!pattern.test(trimmed)) throw Error(`${label}: enter an explicit decimal value.`);
  const value = Number(trimmed);
  if (!Number.isFinite(value)) throw Error(`${label}: value is outside the supported numeric range.`);
  if (value === 0) throw Error(`${label}: enter a value other than zero.`);
  const factor = 10 ** decimals;
  if (Math.abs(value * factor - Math.round(value * factor)) > 1e-6) throw Error(`${label}: enter at most ${decimals} decimal places.`);
  return value;
}

/** A coordinate as typed: any decimal including zero and negative, at most three decimal places. */
function coordinateFrom(raw: string, label: string): number {
  const trimmed = raw.trim();
  if (trimmed === "") throw Error(`${label}: enter the value.`);
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) throw Error(`${label}: enter an explicit decimal value.`);
  const value = Number(trimmed);
  if (!Number.isFinite(value) || Math.abs(value) > 1_000_000) throw Error(`${label}: value is outside the supported numeric range.`);
  if (Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-6) throw Error(`${label}: enter at most 3 decimal places.`);
  return value;
}

/** A whole number as typed, for a diameter in millimetres or a bar count. */
function wholeNumberFrom(raw: string, label: string, max: number): number {
  const trimmed = raw.trim();
  if (trimmed === "") throw Error(`${label}: enter the value.`);
  if (!/^\d+$/.test(trimmed)) throw Error(`${label}: enter a whole number.`);
  const value = Number(trimmed);
  if (!(value > 0)) throw Error(`${label}: enter a value greater than zero.`);
  if (value > max) throw Error(`${label}: enter at most ${max}.`);
  return value;
}

/** A supplied operand limited to a number of decimals, so a longer value is refused in words and never
 * silently rounded. It must be an explicit positive decimal with a source reference. */
function operandFrom(form: OperandForm, label: string, decimals: number): { value: number; sourceReference: string } {
  const raw = form.value.trim();
  if (raw === "") throw Error(`${label}: enter the value.`);
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) throw Error(`${label}: enter an explicit decimal value.`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw Error(`${label}: value is outside the supported numeric range.`);
  if (!(value > 0)) throw Error(`${label}: enter a value greater than zero.`);
  const factor = 10 ** decimals;
  if (Math.abs(value * factor - Math.round(value * factor)) > 1e-6) throw Error(`${label}: enter at most ${decimals} decimal places.`);
  const sourceReference = form.sourceReference.trim();
  if (sourceReference === "") throw Error(`${label}: enter the source reference for this value.`);
  return { value, sourceReference };
}

/** Optional: empty value and empty reference mean "not supplied". A reference with no value is refused. */
function optionalOperandFrom(form: OperandForm | undefined, label: string, decimals: number): { value: number; sourceReference: string } | undefined {
  if (form === undefined) return undefined;
  if (form.value.trim() === "") {
    if (form.sourceReference.trim() !== "") throw Error(`${label}: enter the value for this reference, or clear the reference.`);
    return undefined;
  }
  return operandFrom(form, label, decimals);
}

function requiredText(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the identifier.`);
  return trimmed;
}

/** A row the user has not started yet is skipped. A row with anything in it is validated strictly. */
function rowIsBlank(fields: ReadonlyArray<string | { value: string } | undefined>): boolean {
  return fields.every((field) => {
    if (field === undefined) return true;
    if (typeof field === "string") return field.trim() === "";
    return field.value.trim() === "";
  });
}

export type StructuralFormResult = {
  memberSchedule: ReturnType<typeof calculateMemberScheduleDraft> | null;
  barSchedule: ReturnType<typeof calculateBarScheduleDraft> | null;
  loadCombinations: ReturnType<typeof combineLoadsDraft> | null;
  modelConnectivity: ReturnType<typeof checkStructuralModelDraft> | null;
};

/** Run every calculation the user has entered inputs for. A worksheet with nothing entered reports
 * nothing rather than a zero. Throws an Error with a plain message for the first row that is wrong. */
export function calculateStructuralForm(form: unknown): StructuralFormResult {
  const parsed = structuralFormSchema.parse(form);
  const sections = parsed.sections.filter((entry) => !rowIsBlank([entry.sectionId, entry.description, entry.massKgPerM]));
  const members = parsed.members.filter((entry) => !rowIsBlank([entry.memberId, entry.sectionId, entry.length]));
  const memberSchedule = (): ReturnType<typeof calculateMemberScheduleDraft> | null => {
    if (sections.length === 0 && members.length === 0) return null;
    if (sections.length === 0) throw Error("Member schedule: enter at least one section before listing members.");
    if (members.length === 0) throw Error("Member schedule: enter at least one member.");
    return calculateMemberScheduleDraft({
      sections: sections.map((entry, index) => {
        const mass = optionalOperandFrom(entry.massKgPerM, `Section ${index + 1} mass per metre`, 3);
        return {
          sectionId: requiredText(entry.sectionId, `Section ${index + 1} id`),
          description: requiredText(entry.description, `Section ${index + 1} description`),
          ...(mass === undefined ? {} : { massKgPerM: mass }),
        };
      }),
      members: members.map((entry, index) => ({
        memberId: requiredText(entry.memberId, `Member ${index + 1} id`),
        sectionId: requiredText(entry.sectionId, `Member ${index + 1} section`),
        length: operandFrom(entry.length, `Member ${index + 1} length`, 3),
      })),
    });
  };
  const libraryRows = parsed.barLibrary.filter((entry) => !rowIsBlank([entry.diameterMm, entry.massKgPerM]));
  const barRows = parsed.bars.filter((entry) => !rowIsBlank([entry.mark, entry.diameterMm, entry.count, entry.cutLength]));
  const barSchedule = (): ReturnType<typeof calculateBarScheduleDraft> | null => {
    if (libraryRows.length === 0 && barRows.length === 0) return null;
    if (barRows.length === 0) throw Error("Bar schedule: enter at least one bar.");
    return calculateBarScheduleDraft({
      library: libraryRows.map((entry, index) => ({
        diameterMm: wholeNumberFrom(entry.diameterMm, `Bar size ${index + 1} diameter`, 200),
        massKgPerM: operandFrom(entry.massKgPerM, `Bar size ${index + 1} mass per metre`, 3),
      })),
      bars: barRows.map((entry, index) => ({
        mark: requiredText(entry.mark, `Bar ${index + 1} mark`),
        diameterMm: wholeNumberFrom(entry.diameterMm, `Bar ${index + 1} diameter`, 200),
        count: wholeNumberFrom(entry.count, `Bar ${index + 1} count`, 1_000_000),
        cutLength: operandFrom(entry.cutLength, `Bar ${index + 1} cut length`, 3),
      })),
    });
  };
  const caseRows = parsed.loadCases.filter((entry) => !rowIsBlank([entry.caseId, entry.description, entry.unit, entry.magnitude, entry.massKg, entry.gravityMPerS2, entry.sourceReference]));
  const combinationRows = parsed.combinations.filter((entry) => !rowIsBlank([entry.combinationId, entry.description]));
  const factorRows = parsed.combinationFactors.filter((entry) => !rowIsBlank([entry.combinationId, entry.caseId, entry.factor]));
  const loadCombinations = (): ReturnType<typeof combineLoadsDraft> | null => {
    if (caseRows.length === 0 && combinationRows.length === 0 && factorRows.length === 0) return null;
    if (caseRows.length === 0) throw Error("Load combinations: enter at least one load case.");
    if (combinationRows.length === 0) throw Error("Load combinations: enter at least one combination.");
    const cases = caseRows.map((entry, index) => {
      const label = `Load case ${index + 1}`;
      const hasMagnitude = entry.magnitude.trim() !== "";
      const hasMass = entry.massKg.trim() !== "" || entry.gravityMPerS2.trim() !== "";
      if (hasMagnitude && hasMass) throw Error(`${label}: give either a magnitude or a mass with a gravity, not both.`);
      if (!hasMagnitude && !hasMass) throw Error(`${label}: enter a magnitude, or a mass with a gravity.`);
      const sourceReference = entry.sourceReference.trim();
      if (sourceReference === "") throw Error(`${label}: enter the source reference.`);
      return {
        caseId: requiredText(entry.caseId, `${label} id`),
        description: requiredText(entry.description, `${label} description`),
        unit: requiredText(entry.unit, `${label} unit`),
        sourceReference,
        ...(hasMagnitude
          ? { magnitude: decimalFrom(entry.magnitude, `${label} magnitude`, 3, true) }
          : { massKg: decimalFrom(entry.massKg, `${label} mass`, 3, false), gravityMPerS2: decimalFrom(entry.gravityMPerS2, `${label} gravity`, 3, false) }),
      };
    });
    const combinations = combinationRows.map((entry, index) => {
      const id = requiredText(entry.combinationId, `Combination ${index + 1} id`);
      const factors = factorRows.filter((row) => row.combinationId.trim() === id).map((row) => {
        const rowIndex = factorRows.indexOf(row) + 1;
        const factor = operandFrom(row.factor, `Factor ${rowIndex}`, 3);
        return { caseId: requiredText(row.caseId, `Factor ${rowIndex} load case`), factor: factor.value, sourceReference: factor.sourceReference };
      });
      if (factors.length === 0) throw Error(`Combination ${index + 1}: add at least one factor row naming ${id}.`);
      return { combinationId: id, description: requiredText(entry.description, `Combination ${index + 1} description`), factors };
    });
    const known = new Set(combinations.map((entry) => entry.combinationId));
    factorRows.forEach((row, index) => {
      if (!known.has(row.combinationId.trim())) throw Error(`Factor ${index + 1} combination: ${row.combinationId.trim() === "" ? "enter the identifier." : `${row.combinationId.trim()} is not in the list of combinations.`}`);
    });
    return combineLoadsDraft({ cases, combinations });
  };
  const nodeRows = parsed.modelNodes.filter((entry) => !rowIsBlank([entry.nodeId, entry.x, entry.y, entry.z]));
  const modelMemberRows = parsed.modelMembers.filter((entry) => !rowIsBlank([entry.memberId, entry.startNodeId, entry.endNodeId]));
  const modelConnectivity = (): ReturnType<typeof checkStructuralModelDraft> | null => {
    if (nodeRows.length === 0 && modelMemberRows.length === 0) return null;
    if (nodeRows.length === 0) throw Error("Model connectivity: enter at least one node before listing members.");
    return checkStructuralModelDraft({
      nodes: nodeRows.map((entry, index) => ({
        nodeId: requiredText(entry.nodeId, `Node ${index + 1} id`),
        x: coordinateFrom(entry.x, `Node ${index + 1} x`),
        y: coordinateFrom(entry.y, `Node ${index + 1} y`),
        z: coordinateFrom(entry.z, `Node ${index + 1} z`),
      })),
      members: modelMemberRows.map((entry, index) => ({
        memberId: requiredText(entry.memberId, `Model member ${index + 1} id`),
        startNodeId: requiredText(entry.startNodeId, `Model member ${index + 1} start node`),
        endNodeId: requiredText(entry.endNodeId, `Model member ${index + 1} end node`),
      })),
    });
  };
  return { memberSchedule: memberSchedule(), barSchedule: barSchedule(), loadCombinations: loadCombinations(), modelConnectivity: modelConnectivity() };
}

/** The same calculation for a screen: never throws, and turns a schema refusal into one plain sentence. */
export function evaluateStructuralForm(form: StructuralForm): { result: StructuralFormResult | null; error: string } {
  try {
    return { result: calculateStructuralForm(form), error: "" };
  } catch (failure) {
    if (failure instanceof ZodError) {
      const first = failure.issues[0];
      return { result: null, error: first ? `${first.path.join(" ") || "Input"}: ${first.message}` : "The worksheet could not be calculated." };
    }
    return { result: null, error: failure instanceof Error ? failure.message : "The worksheet could not be calculated." };
  }
}
