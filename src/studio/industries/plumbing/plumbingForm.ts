import { z } from "zod";
import { calculatePipeScheduleDraft } from "./pipeSchedule.ts";
import { calculateFixtureDemandDraft } from "./fixtureDemand.ts";
import { calculatePipeFlowCheckDraft } from "./pipeFlowCheck.ts";
import { checkDrainageFallsDraft } from "./drainageFalls.ts";
import { calculateRoofCatchmentDraft } from "./roofCatchment.ts";
import { calculateGasSupplyDraft } from "./gasSupply.ts";
import {
  INDUSTRY_SOURCE_BINDING_SCHEMA,
  createIndustrySourceBinding,
  evaluateIndustryBinding,
  industrySourceBindingSchema,
  isVerifiedEvidenceClass,
  type IndustryBindingEvaluation,
  type IndustrySourceBinding,
  type IndustrySourceState,
} from "../sourceBinding.ts";

const text = z.string().max(1000);
const numericText = z.string().max(80);
const referenceText = z.string().max(1000);

/** A draft operand as the user types it: the number and where it came from. Both are strings,
 * so an empty field is visibly empty and never becomes a zero. */
const operandForm = z.object({ value: numericText, sourceReference: referenceText }).strict();

const pipeRunForm = z.object({
  id: text,
  material: text,
  nominalDiameterMm: operandForm,
  lengthM: operandForm,
  /** Optional: an absent field means "not supplied", which the engine reports as unknown. */
  fittings: operandForm.optional(),
  insulationLengthM: operandForm.optional(),
}).strict();

const fixtureForm = z.object({
  id: text,
  branchId: text,
  riserId: text,
  loadingUnits: operandForm,
  demandFactor: operandForm.optional(),
}).strict();

const flowRunForm = z.object({
  id: text,
  flowLps: operandForm,
  internalDiameterMm: operandForm,
  lengthM: operandForm,
  lossPerMetreKpa: operandForm,
  maxVelocityMs: operandForm,
  fittingEquivalentLengthM: operandForm.optional(),
  maxPressureLossKpa: operandForm.optional(),
}).strict();

const drainageRunForm = z.object({
  id: text,
  upstreamInvertM: operandForm,
  downstreamInvertM: operandForm,
  lengthM: operandForm,
  minimumGradientOneIn: operandForm,
  upstreamRunId: text,
}).strict();

const catchmentForm = z.object({
  id: text,
  areaM2: operandForm,
  outletId: text,
}).strict();

const gasServiceForm = z.object({
  gasType: text,
  supplyPressureKpa: operandForm,
  gasDensityKgM3: operandForm,
  referenceCalorificValueMjKg: operandForm,
  referenceTemperatureC: operandForm,
  declaredCapacityKw: operandForm.optional(),
}).strict();

const gasBranchForm = z.object({
  branchId: text,
  nominalDiameterMm: operandForm,
  lengthM: operandForm,
  pressureDropPerMetreKpa: operandForm,
  fittingEquivalentLengthM: operandForm.optional(),
  maxVelocityMs: operandForm,
}).strict();

const gasApplianceForm = z.object({
  applianceId: text,
  branchId: text,
  gasType: text,
  ratedInputKw: operandForm,
  minimumSupplyPressureKpa: operandForm,
}).strict();

export const plumbingFormSchema = z.object({
  pipeRuns: z.array(pipeRunForm),
  fixtures: z.array(fixtureForm),
  flowRuns: z.array(flowRunForm),
  drainageRuns: z.array(drainageRunForm),
  catchments: z.array(catchmentForm),
  rainfallIntensityMmPerHour: operandForm,
  gasService: gasServiceForm,
  gasBranches: z.array(gasBranchForm),
  gasAppliances: z.array(gasApplianceForm),
  /** Any input edit hides the previous result until the user recalculates. */
  calculated: z.boolean(),
  // Optional so drafts saved before source binding existed still open; `null` is an explicit unbound worksheet.
  binding: industrySourceBindingSchema.nullable().optional(),
}).strict();

export type PlumbingForm = z.infer<typeof plumbingFormSchema>;
export type PlumbingPipeRunForm = PlumbingForm["pipeRuns"][number];
export type PlumbingFixtureForm = PlumbingForm["fixtures"][number];
export type PlumbingFlowRunForm = PlumbingForm["flowRuns"][number];
export type PlumbingDrainageRunForm = PlumbingForm["drainageRuns"][number];
export type PlumbingCatchmentForm = PlumbingForm["catchments"][number];
export type PlumbingGasServiceForm = PlumbingForm["gasService"];
export type PlumbingGasBranchForm = PlumbingForm["gasBranches"][number];
export type PlumbingGasApplianceForm = PlumbingForm["gasAppliances"][number];

export const createEmptyPlumbingPipeRun = (): PlumbingPipeRunForm => ({
  id: "", material: "", nominalDiameterMm: { value: "", sourceReference: "" }, lengthM: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingFixture = (): PlumbingFixtureForm => ({
  id: "", branchId: "", riserId: "", loadingUnits: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingFlowRun = (): PlumbingFlowRunForm => ({
  id: "", flowLps: { value: "", sourceReference: "" }, internalDiameterMm: { value: "", sourceReference: "" },
  lengthM: { value: "", sourceReference: "" }, lossPerMetreKpa: { value: "", sourceReference: "" },
  maxVelocityMs: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingDrainageRun = (): PlumbingDrainageRunForm => ({
  id: "", upstreamInvertM: { value: "", sourceReference: "" }, downstreamInvertM: { value: "", sourceReference: "" },
  lengthM: { value: "", sourceReference: "" }, minimumGradientOneIn: { value: "", sourceReference: "" }, upstreamRunId: "",
});
export const createEmptyPlumbingCatchment = (): PlumbingCatchmentForm => ({
  id: "", areaM2: { value: "", sourceReference: "" }, outletId: "",
});
export const createEmptyPlumbingGasBranch = (): PlumbingGasBranchForm => ({
  branchId: "", nominalDiameterMm: { value: "", sourceReference: "" }, lengthM: { value: "", sourceReference: "" },
  pressureDropPerMetreKpa: { value: "", sourceReference: "" }, maxVelocityMs: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingGasAppliance = (): PlumbingGasApplianceForm => ({
  applianceId: "", branchId: "", gasType: "", ratedInputKw: { value: "", sourceReference: "" },
  minimumSupplyPressureKpa: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingGasService = (): PlumbingGasServiceForm => ({
  gasType: "", supplyPressureKpa: { value: "", sourceReference: "" }, gasDensityKgM3: { value: "", sourceReference: "" },
  referenceCalorificValueMjKg: { value: "", sourceReference: "" }, referenceTemperatureC: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingForm = (): PlumbingForm => ({
  pipeRuns: [createEmptyPlumbingPipeRun()],
  fixtures: [],
  flowRuns: [],
  drainageRuns: [],
  catchments: [],
  rainfallIntensityMmPerHour: { value: "", sourceReference: "" },
  gasService: createEmptyPlumbingGasService(),
  gasBranches: [],
  gasAppliances: [],
  calculated: false,
  binding: null,
});

type OperandForm = { value: string; sourceReference: string };

/** A supplied operand. The value must be an explicit positive decimal and the reference must be
 * given: a number with no origin is refused rather than calculated. */
function operandFrom(form: OperandForm, label: string): { value: number; sourceReference: string } {
  const raw = form.value.trim();
  if (raw === "") throw Error(`${label}: enter the value.`);
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) throw Error(`${label}: enter an explicit decimal value.`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw Error(`${label}: value is outside the supported numeric range.`);
  if (!(value > 0)) throw Error(`${label}: enter a value greater than zero.`);
  const sourceReference = form.sourceReference.trim();
  if (sourceReference === "") throw Error(`${label}: enter the source reference for this value.`);
  return { value, sourceReference };
}

/** An optional operand. An empty value with no reference means "not supplied", which the engines
 * report as unknown. A reference with no value is refused rather than quietly dropped. */
function optionalOperandFrom(form: OperandForm | undefined, label: string): { value: number; sourceReference: string } | undefined {
  if (form === undefined) return undefined;
  if (form.value.trim() === "") {
    if (form.sourceReference.trim() !== "") throw Error(`${label}: enter the value for this reference, or clear the reference.`);
    return undefined;
  }
  return operandFrom(form, label);
}

/** Spread an optional operand into an engine input, or leave the key out entirely so the engine
 * sees the operand as not supplied. The key is the engine's field name; the label is what the
 * user is told. */
function optionalField(form: OperandForm | undefined, key: string, label: string): Record<string, unknown> {
  const operand = optionalOperandFrom(form, label);
  return operand === undefined ? {} : { [key]: operand };
}

function requiredText(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the identifier.`);
  return trimmed;
}

/** A row the user has not started yet. The form opens with a blank row ready for input, so a row
 * where every field is empty is skipped rather than reported as a mistake. A row with anything in
 * it is validated strictly, so a half-filled row is still an error. */
function rowIsBlank(fields: ReadonlyArray<string | { value: string } | undefined>): boolean {
  return fields.every((field) => {
    if (field === undefined) return true;
    if (typeof field === "string") return field.trim() === "";
    return field.value.trim() === "";
  });
}

export type PlumbingFormResult = {
  pipeSchedule: ReturnType<typeof calculatePipeScheduleDraft> | null;
  fixtureDemand: ReturnType<typeof calculateFixtureDemandDraft> | null;
  pipeFlowCheck: ReturnType<typeof calculatePipeFlowCheckDraft> | null;
  drainageFalls: ReturnType<typeof checkDrainageFallsDraft> | null;
  roofCatchment: ReturnType<typeof calculateRoofCatchmentDraft> | null;
  gasSupply: ReturnType<typeof calculateGasSupplyDraft> | null;
};

/** Run every calculation the user has entered inputs for. A section with no entries is not
 * calculated at all, so an empty worksheet reports nothing rather than a zero. */
export function calculatePlumbingForm(form: unknown): PlumbingFormResult {
  const parsed = plumbingFormSchema.parse(form);
  const pipeRuns = parsed.pipeRuns.filter((run) => !rowIsBlank([run.id, run.material, run.nominalDiameterMm, run.lengthM, run.fittings, run.insulationLengthM]));
  const fixtures = parsed.fixtures.filter((fixture) => !rowIsBlank([fixture.id, fixture.branchId, fixture.riserId, fixture.loadingUnits, fixture.demandFactor]));
  const flowRuns = parsed.flowRuns.filter((run) => !rowIsBlank([run.id, run.flowLps, run.internalDiameterMm, run.lengthM, run.lossPerMetreKpa, run.maxVelocityMs, run.fittingEquivalentLengthM, run.maxPressureLossKpa]));
  const drainageRuns = parsed.drainageRuns.filter((run) => !rowIsBlank([run.id, run.upstreamInvertM, run.downstreamInvertM, run.lengthM, run.minimumGradientOneIn, run.upstreamRunId]));
  const catchments = parsed.catchments.filter((catchment) => !rowIsBlank([catchment.id, catchment.areaM2, catchment.outletId]));
  const gasBranches = parsed.gasBranches.filter((branch) => !rowIsBlank([branch.branchId, branch.nominalDiameterMm, branch.lengthM, branch.pressureDropPerMetreKpa, branch.fittingEquivalentLengthM, branch.maxVelocityMs]));
  const gasAppliances = parsed.gasAppliances.filter((appliance) => !rowIsBlank([appliance.applianceId, appliance.branchId, appliance.gasType, appliance.ratedInputKw, appliance.minimumSupplyPressureKpa]));
  return {
    pipeSchedule: pipeRuns.length === 0 ? null : calculatePipeScheduleDraft({
      runs: pipeRuns.map((run, index) => ({
        runId: requiredText(run.id, `Pipe run ${index + 1} id`),
        material: requiredText(run.material, `Pipe run ${index + 1} material`),
        nominalDiameterMm: operandFrom(run.nominalDiameterMm, `Pipe run ${index + 1} nominal diameter`),
        lengthM: operandFrom(run.lengthM, `Pipe run ${index + 1} length`),
        ...optionalField(run.fittings, "fittings", `Pipe run ${index + 1} fitting count`),
        ...optionalField(run.insulationLengthM, "insulationLengthM", `Pipe run ${index + 1} insulation length`),
      })),
    }),
    fixtureDemand: fixtures.length === 0 ? null : calculateFixtureDemandDraft({
      fixtures: fixtures.map((fixture, index) => ({
        fixtureId: requiredText(fixture.id, `Fixture ${index + 1} id`),
        branchId: requiredText(fixture.branchId, `Fixture ${index + 1} branch`),
        riserId: requiredText(fixture.riserId, `Fixture ${index + 1} riser`),
        loadingUnits: operandFrom(fixture.loadingUnits, `Fixture ${index + 1} loading units`),
        ...optionalField(fixture.demandFactor, "demandFactor", `Fixture ${index + 1} demand factor`),
      })),
    }),
    pipeFlowCheck: flowRuns.length === 0 ? null : calculatePipeFlowCheckDraft({
      runs: flowRuns.map((run, index) => ({
        runId: requiredText(run.id, `Flow run ${index + 1} id`),
        flowLps: operandFrom(run.flowLps, `Flow run ${index + 1} flow`),
        internalDiameterMm: operandFrom(run.internalDiameterMm, `Flow run ${index + 1} internal diameter`),
        lengthM: operandFrom(run.lengthM, `Flow run ${index + 1} length`),
        lossPerMetreKpa: operandFrom(run.lossPerMetreKpa, `Flow run ${index + 1} loss per metre`),
        maxVelocityMs: operandFrom(run.maxVelocityMs, `Flow run ${index + 1} velocity limit`),
        ...optionalField(run.fittingEquivalentLengthM, "fittingEquivalentLengthM", `Flow run ${index + 1} fitting equivalent length`),
        ...optionalField(run.maxPressureLossKpa, "maxPressureLossKpa", `Flow run ${index + 1} pressure loss limit`),
      })),
    }),
    drainageFalls: drainageRuns.length === 0 ? null : checkDrainageFallsDraft({
      runs: drainageRuns.map((run, index) => ({
        runId: requiredText(run.id, `Drainage run ${index + 1} id`),
        upstreamInvertM: operandFrom(run.upstreamInvertM, `Drainage run ${index + 1} upstream invert`),
        downstreamInvertM: operandFrom(run.downstreamInvertM, `Drainage run ${index + 1} downstream invert`),
        lengthM: operandFrom(run.lengthM, `Drainage run ${index + 1} length`),
        minimumGradientOneIn: operandFrom(run.minimumGradientOneIn, `Drainage run ${index + 1} minimum gradient`),
        ...(run.upstreamRunId.trim() === "" ? {} : { upstreamRunId: run.upstreamRunId.trim() }),
      })),
    }),
    roofCatchment: catchments.length === 0 ? null : calculateRoofCatchmentDraft({
      designRainfallIntensityMmPerHour: operandFrom(parsed.rainfallIntensityMmPerHour, "Design rainfall intensity"),
      catchments: catchments.map((catchment, index) => ({
        catchmentId: requiredText(catchment.id, `Catchment ${index + 1} id`),
        areaM2: operandFrom(catchment.areaM2, `Catchment ${index + 1} area`),
        ...(catchment.outletId.trim() === "" ? {} : { outletId: catchment.outletId.trim() }),
      })),
    }),
    gasSupply: gasBranches.length === 0 || gasAppliances.length === 0 ? null : calculateGasSupplyDraft({
      service: {
        gasType: requiredText(parsed.gasService.gasType, "Gas service type"),
        supplyPressureKpa: operandFrom(parsed.gasService.supplyPressureKpa, "Gas supply pressure"),
        gasDensityKgM3: operandFrom(parsed.gasService.gasDensityKgM3, "Gas density"),
        referenceCalorificValueMjKg: operandFrom(parsed.gasService.referenceCalorificValueMjKg, "Reference calorific value"),
        referenceTemperatureC: operandFrom(parsed.gasService.referenceTemperatureC, "Reference temperature"),
        ...optionalField(parsed.gasService.declaredCapacityKw, "declaredCapacityKw", "Declared service capacity"),
      },
      branches: gasBranches.map((branch, index) => ({
        branchId: requiredText(branch.branchId, `Gas branch ${index + 1} id`),
        nominalDiameterMm: operandFrom(branch.nominalDiameterMm, `Gas branch ${index + 1} nominal diameter`),
        lengthM: operandFrom(branch.lengthM, `Gas branch ${index + 1} length`),
        pressureDropPerMetreKpa: operandFrom(branch.pressureDropPerMetreKpa, `Gas branch ${index + 1} pressure drop per metre`),
        maxVelocityMs: operandFrom(branch.maxVelocityMs, `Gas branch ${index + 1} velocity limit`),
        ...optionalField(branch.fittingEquivalentLengthM, "fittingEquivalentLengthM", `Gas branch ${index + 1} fitting equivalent length`),
      })),
      appliances: gasAppliances.map((appliance, index) => ({
        applianceId: requiredText(appliance.applianceId, `Gas appliance ${index + 1} id`),
        branchId: requiredText(appliance.branchId, `Gas appliance ${index + 1} branch`),
        gasType: requiredText(appliance.gasType, `Gas appliance ${index + 1} gas type`),
        ratedInputKw: operandFrom(appliance.ratedInputKw, `Gas appliance ${index + 1} rated input`),
        minimumSupplyPressureKpa: operandFrom(appliance.minimumSupplyPressureKpa, `Gas appliance ${index + 1} minimum supply pressure`),
      })),
    }),
  };
}

export function plumbingFormError(error: unknown): string {
  if (error instanceof z.ZodError) return error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
  return error instanceof Error ? error.message : "Check the plumbing inputs.";
}

/** What the user types to bind. Identity, hash, units and calibration are read from the live source
 * state, never from these fields, so a typed value can never masquerade as source identity. */
export type PlumbingBindingDraft = { pageIndexText: string; evidenceClass: string; reference: string };
export const createEmptyPlumbingBindingDraft = (): PlumbingBindingDraft => ({ pageIndexText: "", evidenceClass: "", reference: "" });

/** Build a binding from the live source state plus the user's explicit inputs. A blank page index or
 * evidence class is refused rather than defaulted to a plausible-looking page zero or class. */
export function createPlumbingSourceBinding(source: IndustrySourceState, draft: PlumbingBindingDraft, boundAt: string): IndustrySourceBinding {
  const revision = source.sourceRevision;
  if (revision === null) throw Error("This project has no current source revision. Open or add a source before binding.");
  const pageIndexText = draft.pageIndexText.trim();
  if (!/^\d+$/.test(pageIndexText)) throw Error("Page index: enter the page you measured from as a whole number.");
  const evidenceClass = draft.evidenceClass.trim();
  if (evidenceClass === "") throw Error("Evidence class: choose how the source evidence was obtained.");
  if (draft.reference.trim() === "") throw Error("Reference: describe where this evidence came from.");
  return createIndustrySourceBinding({
    schema: INDUSTRY_SOURCE_BINDING_SCHEMA,
    projectId: source.projectId,
    sourceRevisionId: revision.id,
    sha256: revision.sha256,
    // The document's own label when the project supplies one; otherwise its revision id.
    sourceName: revision.name ?? revision.id,
    locator: { kind: "page", pageIndex: Number(pageIndexText) },
    calibrationId: source.calibrationId,
    // Pipe diameters are supplied in millimetres, so the source length unit is the millimetre.
    units: "mm",
    evidenceClass,
    reference: draft.reference,
    boundAt,
  });
}

export type PlumbingFormBindingEvaluation = {
  evaluation: IndustryBindingEvaluation;
  result: PlumbingFormResult | null;
  error: string | null;
};

/** Pair the form with the live project state. A stale binding withholds the result entirely: the
 * worksheet must never present a current-looking number once its source has changed underneath it.
 * An unbound or current worksheet still calculates, exactly as a manual worksheet always has. */
export function evaluatePlumbingFormBinding(form: PlumbingForm, source: IndustrySourceState): PlumbingFormBindingEvaluation {
  const evaluation = evaluateIndustryBinding(form.binding ?? null, source);
  if (!form.calculated || evaluation.status === "stale") return { evaluation, result: null, error: null };
  try { return { evaluation, result: calculatePlumbingForm(form), error: null }; }
  catch (cause) { return { evaluation, result: null, error: plumbingFormError(cause) }; }
}

const PLUMBING_EVIDENCE_TEXT: Record<IndustrySourceBinding["evidenceClass"], string> = {
  traced: "traced source geometry",
  dimensioned: "dimensioned source geometry",
  inferred: "an inferred reconstruction",
  declared: "a typed reference",
};

/** Evidence classes are never promoted. Only traced and dimensioned evidence is source-derived; a
 * declared or inferred binding stays supplied and unverified, even while its binding is current. */
export function describePlumbingBindingEvidence(binding: IndustrySourceBinding | null | undefined): string {
  if (!binding) return "Not bound: results use the supplied inputs only and are not verified against any source.";
  return isVerifiedEvidenceClass(binding.evidenceClass)
    ? `Source-derived ${binding.evidenceClass} evidence from "${binding.sourceName}". Results remain a draft calculation and are not eligible for verified quotes.`
    : `Supplied evidence (${binding.evidenceClass}): ${PLUMBING_EVIDENCE_TEXT[binding.evidenceClass]} from "${binding.sourceName}", not verified against the source.`;
}
