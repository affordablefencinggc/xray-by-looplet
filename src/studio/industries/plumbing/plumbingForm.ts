import { z } from "zod";
import { calculatePipeScheduleDraft } from "./pipeSchedule.ts";
import { calculateFixtureDemandDraft } from "./fixtureDemand.ts";
import { calculatePipeFlowCheckDraft } from "./pipeFlowCheck.ts";
import { checkDrainageFallsDraft } from "./drainageFalls.ts";
import { calculateRoofCatchmentDraft } from "./roofCatchment.ts";
import { calculateGasSupplyDraft } from "./gasSupply.ts";
import { calculateProcessServiceDraft } from "./processService.ts";
import { checkReferenceCaseDraft } from "./referenceCase.ts";
import { checkOutletCapacityDraft } from "./outletCapacity.ts";
import { calculateSupportSpacingDraft } from "./supportSpacing.ts";
import { checkScheduleConsistencyDraft } from "./scheduleConsistency.ts";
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

/** The design conditions the service carries. Nothing about the fluid is assumed: the fluid,
 * the density, the supply pressure and the supply temperature are all the user's to supply
 * and to cite. */
const processServiceForm = z.object({
  fluid: text,
  supplyPressureKpa: operandForm,
  supplyTemperatureC: operandForm,
  densityKgM3: operandForm,
  /** Optional: an absent field means "not supplied", which the engine reports as unknown. */
  declaredCapacityM3PerHour: operandForm.optional(),
}).strict();

const processBranchForm = z.object({
  branchId: text,
  material: text,
  nominalDiameterMm: operandForm,
  lengthM: operandForm,
  pressureDropPerMetreKpa: operandForm,
  /** Optional: an absent field means the fittings loss is unknown, so the branch pressure
   * stays unknown rather than being read as the straight run's pressure. */
  fittingEquivalentLengthM: operandForm.optional(),
  maxVelocityMs: operandForm,
  maxPressureKpa: operandForm,
  maxTemperatureC: operandForm,
}).strict();

const processConsumerForm = z.object({
  consumerId: text,
  branchId: text,
  fluid: text,
  demandM3PerHour: operandForm,
  minSupplyPressureKpa: operandForm,
  maxPressureKpa: operandForm,
  maxTemperatureC: operandForm,
}).strict();

/** One published case compared with the engine's own figures. The density, the gravity and
 * both tolerances are supplied and cited, so no case is ever fetched or held here. */
const referenceCaseForm = z.object({
  caseId: text,
  description: text,
  conditions: z.object({
    fluidDensityKgM3: operandForm,
    gravityMPerS2: operandForm,
  }).strict(),
  computed: z.object({
    flowLps: operandForm,
    pressureDropKpa: operandForm,
  }).strict(),
  reference: z.object({
    flowLps: operandForm,
    headLossM: operandForm,
    operatingPointLps: operandForm,
  }).strict(),
  tolerance: z.object({
    flowLpsPercent: operandForm,
    headLossMPercent: operandForm,
  }).strict(),
}).strict();

/** The catchment that discharges to an outlet, with the area the user gives. */
const outletCatchmentForm = z.object({
  catchmentId: text,
  areaM2: operandForm,
}).strict();

/** The outlet and the capacity the user states for it. No outlet capacity is looked up. */
const outletForm = z.object({
  outletId: text,
  capacityM3PerSecond: operandForm,
  catchments: z.array(outletCatchmentForm),
}).strict();

/** The run the supports are spaced along. The maximum spacing, the selected spacing, the
 * insulation length and the designed support count are all optional, and an absent field
 * means "not supplied" rather than a zero. */
const supportRunForm = z.object({
  runId: text,
  material: text,
  nominalDiameterMm: operandForm,
  lengthM: operandForm,
  maxSupportSpacingM: operandForm.optional(),
  selectedSupportSpacingM: operandForm.optional(),
  barePipeLengthM: operandForm,
  insulationLengthM: operandForm.optional(),
  supportCount: operandForm.optional(),
}).strict();

/** One riser as the riser schedule states it: the service it serves, the branch it belongs
 * to and the node it appears as in the schematic are all the user's to state. The insulation
 * length is optional: an absent field means "not supplied", which the engine reports as
 * unknown and never as zero. */
const scheduleRiserForm = z.object({
  riserId: text,
  service: text,
  branchId: text,
  nodeId: text,
  nominalDiameterMm: operandForm,
  insulationLengthM: operandForm.optional(),
}).strict();

/** One fixture as the fixture schedule states it: the riser it sits on and the branch it
 * belongs to, with its loading units. */
const scheduleFixtureForm = z.object({
  fixtureId: text,
  riserId: text,
  branchId: text,
  loadingUnits: operandForm,
}).strict();

/** One takeoff run as the pipe takeoff states it: the riser it serves, its material, its
 * nominal diameter and its length. */
const scheduleRunForm = z.object({
  runId: text,
  riserId: text,
  material: text,
  nominalDiameterMm: operandForm,
  lengthM: operandForm,
}).strict();

/** One node of the schematic the riser schedule is checked against. */
const scheduleNodeForm = z.object({ nodeId: text }).strict();

/** One pipe of that schematic, between two of its nodes. */
const schedulePipeForm = z.object({ pipeId: text, fromNodeId: text, toNodeId: text }).strict();

/** The schematic itself: the nodes it has and the pipes between them. Nothing here draws a
 * schematic or works out a connectivity: both lists are the user's to enter. */
const scheduleSchematicForm = z.object({
  nodes: z.array(scheduleNodeForm),
  pipes: z.array(schedulePipeForm),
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
  // The four sections below are defaulted so a draft saved before they existed still opens
  // with the section empty, rather than failing to load.
  processService: processServiceForm.default(() => createEmptyPlumbingProcessService()),
  processBranches: z.array(processBranchForm).default([]),
  processConsumers: z.array(processConsumerForm).default([]),
  referenceCases: z.array(referenceCaseForm).default([]),
  outletRainfallIntensityMmPerHour: operandForm.default(() => ({ value: "", sourceReference: "" })),
  outlets: z.array(outletForm).default([]),
  supportRuns: z.array(supportRunForm).default([]),
  // The four representations the schedule-consistency check compares are defaulted too, so a
  // draft saved before they existed still opens with the section empty rather than failing
  // to load.
  scheduleRisers: z.array(scheduleRiserForm).default([]),
  scheduleFixtures: z.array(scheduleFixtureForm).default([]),
  scheduleRuns: z.array(scheduleRunForm).default([]),
  scheduleSchematic: scheduleSchematicForm.default(() => createEmptyPlumbingScheduleSchematic()),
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
// The four new sections are typed from their own row schemas rather than from the form
// type, because the schema defaults and the empty creators below are built from them and
// must not depend on the form type that is inferred from the schema.
export type PlumbingProcessServiceForm = z.infer<typeof processServiceForm>;
export type PlumbingProcessBranchForm = z.infer<typeof processBranchForm>;
export type PlumbingProcessConsumerForm = z.infer<typeof processConsumerForm>;
export type PlumbingReferenceCaseForm = z.infer<typeof referenceCaseForm>;
export type PlumbingOutletCatchmentForm = z.infer<typeof outletCatchmentForm>;
export type PlumbingOutletForm = z.infer<typeof outletForm>;
export type PlumbingSupportRunForm = z.infer<typeof supportRunForm>;
// The schedule-consistency rows are typed from their own row schemas for the same reason.
export type PlumbingScheduleRiserForm = z.infer<typeof scheduleRiserForm>;
export type PlumbingScheduleFixtureForm = z.infer<typeof scheduleFixtureForm>;
export type PlumbingScheduleRunForm = z.infer<typeof scheduleRunForm>;
export type PlumbingScheduleNodeForm = z.infer<typeof scheduleNodeForm>;
export type PlumbingSchedulePipeForm = z.infer<typeof schedulePipeForm>;
export type PlumbingScheduleSchematicForm = z.infer<typeof scheduleSchematicForm>;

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
export const createEmptyPlumbingProcessService = (): PlumbingProcessServiceForm => ({
  fluid: "", supplyPressureKpa: { value: "", sourceReference: "" }, supplyTemperatureC: { value: "", sourceReference: "" },
  densityKgM3: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingProcessBranch = (): PlumbingProcessBranchForm => ({
  branchId: "", material: "", nominalDiameterMm: { value: "", sourceReference: "" }, lengthM: { value: "", sourceReference: "" },
  pressureDropPerMetreKpa: { value: "", sourceReference: "" }, maxVelocityMs: { value: "", sourceReference: "" },
  maxPressureKpa: { value: "", sourceReference: "" }, maxTemperatureC: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingProcessConsumer = (): PlumbingProcessConsumerForm => ({
  consumerId: "", branchId: "", fluid: "", demandM3PerHour: { value: "", sourceReference: "" },
  minSupplyPressureKpa: { value: "", sourceReference: "" }, maxPressureKpa: { value: "", sourceReference: "" },
  maxTemperatureC: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingReferenceCase = (): PlumbingReferenceCaseForm => ({
  caseId: "", description: "",
  conditions: { fluidDensityKgM3: { value: "", sourceReference: "" }, gravityMPerS2: { value: "", sourceReference: "" } },
  computed: { flowLps: { value: "", sourceReference: "" }, pressureDropKpa: { value: "", sourceReference: "" } },
  reference: {
    flowLps: { value: "", sourceReference: "" }, headLossM: { value: "", sourceReference: "" },
    operatingPointLps: { value: "", sourceReference: "" },
  },
  tolerance: { flowLpsPercent: { value: "", sourceReference: "" }, headLossMPercent: { value: "", sourceReference: "" } },
});
export const createEmptyPlumbingOutletCatchment = (): PlumbingOutletCatchmentForm => ({
  catchmentId: "", areaM2: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingOutlet = (): PlumbingOutletForm => ({
  outletId: "", capacityM3PerSecond: { value: "", sourceReference: "" }, catchments: [createEmptyPlumbingOutletCatchment()],
});
export const createEmptyPlumbingSupportRun = (): PlumbingSupportRunForm => ({
  runId: "", material: "", nominalDiameterMm: { value: "", sourceReference: "" }, lengthM: { value: "", sourceReference: "" },
  barePipeLengthM: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingScheduleRiser = (): PlumbingScheduleRiserForm => ({
  riserId: "", service: "", branchId: "", nodeId: "",
  nominalDiameterMm: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingScheduleFixture = (): PlumbingScheduleFixtureForm => ({
  fixtureId: "", riserId: "", branchId: "", loadingUnits: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingScheduleRun = (): PlumbingScheduleRunForm => ({
  runId: "", riserId: "", material: "",
  nominalDiameterMm: { value: "", sourceReference: "" }, lengthM: { value: "", sourceReference: "" },
});
export const createEmptyPlumbingScheduleNode = (): PlumbingScheduleNodeForm => ({ nodeId: "" });
export const createEmptyPlumbingSchedulePipe = (): PlumbingSchedulePipeForm => ({
  pipeId: "", fromNodeId: "", toNodeId: "",
});
export const createEmptyPlumbingScheduleSchematic = (): PlumbingScheduleSchematicForm => ({
  nodes: [], pipes: [],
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
  processService: createEmptyPlumbingProcessService(),
  processBranches: [],
  processConsumers: [],
  referenceCases: [],
  outletRainfallIntensityMmPerHour: { value: "", sourceReference: "" },
  outlets: [],
  supportRuns: [],
  scheduleRisers: [],
  scheduleFixtures: [],
  scheduleRuns: [],
  scheduleSchematic: createEmptyPlumbingScheduleSchematic(),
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
  processService: ReturnType<typeof calculateProcessServiceDraft> | null;
  /** One checked case per reference case row, so a worksheet can check more than one. */
  referenceCase: ReturnType<typeof checkReferenceCaseDraft>[] | null;
  outletCapacity: ReturnType<typeof checkOutletCapacityDraft> | null;
  supportSpacing: ReturnType<typeof calculateSupportSpacingDraft> | null;
  /** One consistency check over the riser schedule, the fixture schedule, the takeoff and
   * the schematic together. */
  scheduleConsistency: ReturnType<typeof checkScheduleConsistencyDraft> | null;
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
  const processBranches = parsed.processBranches.filter((branch) => !rowIsBlank([branch.branchId, branch.material, branch.nominalDiameterMm, branch.lengthM, branch.pressureDropPerMetreKpa, branch.fittingEquivalentLengthM, branch.maxVelocityMs, branch.maxPressureKpa, branch.maxTemperatureC]));
  const processConsumers = parsed.processConsumers.filter((consumer) => !rowIsBlank([consumer.consumerId, consumer.branchId, consumer.fluid, consumer.demandM3PerHour, consumer.minSupplyPressureKpa, consumer.maxPressureKpa, consumer.maxTemperatureC]));
  const referenceCases = parsed.referenceCases.filter((entry) => !rowIsBlank([
    entry.caseId, entry.description,
    entry.conditions.fluidDensityKgM3, entry.conditions.gravityMPerS2,
    entry.computed.flowLps, entry.computed.pressureDropKpa,
    entry.reference.flowLps, entry.reference.headLossM, entry.reference.operatingPointLps,
    entry.tolerance.flowLpsPercent, entry.tolerance.headLossMPercent,
  ]));
  const outlets = parsed.outlets.filter((outlet) => !rowIsBlank([
    outlet.outletId, outlet.capacityM3PerSecond,
    ...outlet.catchments.map((catchment) => catchment.catchmentId),
    ...outlet.catchments.map((catchment) => catchment.areaM2),
  ]));
  const supportRuns = parsed.supportRuns.filter((run) => !rowIsBlank([run.runId, run.material, run.nominalDiameterMm, run.lengthM, run.maxSupportSpacingM, run.selectedSupportSpacingM, run.barePipeLengthM, run.insulationLengthM, run.supportCount]));
  const scheduleRisers = parsed.scheduleRisers.filter((riser) => !rowIsBlank([riser.riserId, riser.service, riser.branchId, riser.nodeId, riser.nominalDiameterMm, riser.insulationLengthM]));
  const scheduleFixtures = parsed.scheduleFixtures.filter((fixture) => !rowIsBlank([fixture.fixtureId, fixture.riserId, fixture.branchId, fixture.loadingUnits]));
  const scheduleRuns = parsed.scheduleRuns.filter((run) => !rowIsBlank([run.runId, run.riserId, run.material, run.nominalDiameterMm, run.lengthM]));
  const scheduleNodes = parsed.scheduleSchematic.nodes.filter((node) => !rowIsBlank([node.nodeId]));
  const schedulePipes = parsed.scheduleSchematic.pipes.filter((pipe) => !rowIsBlank([pipe.pipeId, pipe.fromNodeId, pipe.toNodeId]));
  // The consistency check compares all four representations against each other, so a section
  // with only some of them entered is refused rather than quietly reported as consistent.
  const scheduleConsistency = (): ReturnType<typeof checkScheduleConsistencyDraft> | null => {
    if (scheduleRisers.length === 0) return null;
    if (scheduleFixtures.length === 0) throw Error("Schedule consistency: enter at least one fixture row.");
    if (scheduleRuns.length === 0) throw Error("Schedule consistency: enter at least one takeoff run row.");
    if (scheduleNodes.length === 0) throw Error("Schedule consistency: enter at least one schematic node row.");
    if (schedulePipes.length === 0) throw Error("Schedule consistency: enter at least one schematic pipe row.");
    return checkScheduleConsistencyDraft({
      risers: scheduleRisers.map((riser, index) => ({
        riserId: requiredText(riser.riserId, `Schedule riser ${index + 1} id`),
        service: requiredText(riser.service, `Schedule riser ${index + 1} service`),
        branchId: requiredText(riser.branchId, `Schedule riser ${index + 1} branch`),
        nodeId: requiredText(riser.nodeId, `Schedule riser ${index + 1} node`),
        nominalDiameterMm: operandFrom(riser.nominalDiameterMm, `Schedule riser ${index + 1} nominal diameter`),
        ...optionalField(riser.insulationLengthM, "insulationLengthM", `Schedule riser ${index + 1} insulation length`),
      })),
      fixtures: scheduleFixtures.map((fixture, index) => ({
        fixtureId: requiredText(fixture.fixtureId, `Schedule fixture ${index + 1} id`),
        riserId: requiredText(fixture.riserId, `Schedule fixture ${index + 1} riser`),
        branchId: requiredText(fixture.branchId, `Schedule fixture ${index + 1} branch`),
        loadingUnits: operandFrom(fixture.loadingUnits, `Schedule fixture ${index + 1} loading units`),
      })),
      runs: scheduleRuns.map((run, index) => ({
        runId: requiredText(run.runId, `Schedule run ${index + 1} id`),
        riserId: requiredText(run.riserId, `Schedule run ${index + 1} riser`),
        material: requiredText(run.material, `Schedule run ${index + 1} material`),
        nominalDiameterMm: operandFrom(run.nominalDiameterMm, `Schedule run ${index + 1} nominal diameter`),
        lengthM: operandFrom(run.lengthM, `Schedule run ${index + 1} length`),
      })),
      schematic: {
        nodes: scheduleNodes.map((node, index) => ({ nodeId: requiredText(node.nodeId, `Schematic node ${index + 1} id`) })),
        pipes: schedulePipes.map((pipe, index) => ({
          pipeId: requiredText(pipe.pipeId, `Schematic pipe ${index + 1} id`),
          fromNodeId: requiredText(pipe.fromNodeId, `Schematic pipe ${index + 1} from node`),
          toNodeId: requiredText(pipe.toNodeId, `Schematic pipe ${index + 1} to node`),
        })),
      },
    });
  };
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
    processService: processBranches.length === 0 || processConsumers.length === 0 ? null : calculateProcessServiceDraft({
      service: {
        fluid: requiredText(parsed.processService.fluid, "Process service fluid"),
        supplyPressureKpa: operandFrom(parsed.processService.supplyPressureKpa, "Process service supply pressure"),
        supplyTemperatureC: operandFrom(parsed.processService.supplyTemperatureC, "Process service supply temperature"),
        densityKgM3: operandFrom(parsed.processService.densityKgM3, "Process service fluid density"),
        ...optionalField(parsed.processService.declaredCapacityM3PerHour, "declaredCapacityM3PerHour", "Declared process service capacity"),
      },
      branches: processBranches.map((branch, index) => ({
        branchId: requiredText(branch.branchId, `Process branch ${index + 1} id`),
        material: requiredText(branch.material, `Process branch ${index + 1} material`),
        nominalDiameterMm: operandFrom(branch.nominalDiameterMm, `Process branch ${index + 1} nominal diameter`),
        lengthM: operandFrom(branch.lengthM, `Process branch ${index + 1} length`),
        pressureDropPerMetreKpa: operandFrom(branch.pressureDropPerMetreKpa, `Process branch ${index + 1} pressure drop per metre`),
        ...optionalField(branch.fittingEquivalentLengthM, "fittingEquivalentLengthM", `Process branch ${index + 1} fitting equivalent length`),
        maxVelocityMs: operandFrom(branch.maxVelocityMs, `Process branch ${index + 1} velocity limit`),
        maxPressureKpa: operandFrom(branch.maxPressureKpa, `Process branch ${index + 1} allowable pressure`),
        maxTemperatureC: operandFrom(branch.maxTemperatureC, `Process branch ${index + 1} allowable temperature`),
      })),
      consumers: processConsumers.map((consumer, index) => ({
        consumerId: requiredText(consumer.consumerId, `Process consumer ${index + 1} id`),
        branchId: requiredText(consumer.branchId, `Process consumer ${index + 1} branch`),
        fluid: requiredText(consumer.fluid, `Process consumer ${index + 1} fluid`),
        demandM3PerHour: operandFrom(consumer.demandM3PerHour, `Process consumer ${index + 1} demand`),
        minSupplyPressureKpa: operandFrom(consumer.minSupplyPressureKpa, `Process consumer ${index + 1} minimum supply pressure`),
        maxPressureKpa: operandFrom(consumer.maxPressureKpa, `Process consumer ${index + 1} allowable pressure`),
        maxTemperatureC: operandFrom(consumer.maxTemperatureC, `Process consumer ${index + 1} allowable temperature`),
      })),
    }),
    referenceCase: referenceCases.length === 0 ? null : referenceCases.map((entry, index) => checkReferenceCaseDraft({
      caseId: requiredText(entry.caseId, `Reference case ${index + 1} id`),
      description: requiredText(entry.description, `Reference case ${index + 1} description`),
      conditions: {
        fluidDensityKgM3: operandFrom(entry.conditions.fluidDensityKgM3, `Reference case ${index + 1} fluid density`),
        gravityMPerS2: operandFrom(entry.conditions.gravityMPerS2, `Reference case ${index + 1} gravity`),
      },
      computed: {
        flowLps: operandFrom(entry.computed.flowLps, `Reference case ${index + 1} computed flow`),
        pressureDropKpa: operandFrom(entry.computed.pressureDropKpa, `Reference case ${index + 1} computed pressure drop`),
      },
      reference: {
        flowLps: operandFrom(entry.reference.flowLps, `Reference case ${index + 1} reference flow`),
        headLossM: operandFrom(entry.reference.headLossM, `Reference case ${index + 1} reference head loss`),
        operatingPointLps: operandFrom(entry.reference.operatingPointLps, `Reference case ${index + 1} reference operating point`),
      },
      tolerance: {
        flowLpsPercent: operandFrom(entry.tolerance.flowLpsPercent, `Reference case ${index + 1} flow tolerance`),
        headLossMPercent: operandFrom(entry.tolerance.headLossMPercent, `Reference case ${index + 1} head loss tolerance`),
      },
    })),
    outletCapacity: outlets.length === 0 ? null : checkOutletCapacityDraft({
      designRainfallIntensityMmPerHour: operandFrom(parsed.outletRainfallIntensityMmPerHour, "Outlet capacity design rainfall intensity"),
      outlets: outlets.map((outlet, index) => {
        // A catchment row the user has not started is not entered, but an outlet with no
        // catchment at all has no flow to check and is refused.
        const catchments = outlet.catchments.filter((catchment) => !rowIsBlank([catchment.catchmentId, catchment.areaM2]));
        if (catchments.length === 0) throw Error(`Outlet ${index + 1}: enter at least one catchment.`);
        return {
          outletId: requiredText(outlet.outletId, `Outlet ${index + 1} id`),
          capacityM3PerSecond: operandFrom(outlet.capacityM3PerSecond, `Outlet ${index + 1} capacity`),
          catchments: catchments.map((catchment, catchmentIndex) => ({
            catchmentId: requiredText(catchment.catchmentId, `Outlet ${index + 1} catchment ${catchmentIndex + 1} id`),
            areaM2: operandFrom(catchment.areaM2, `Outlet ${index + 1} catchment ${catchmentIndex + 1} area`),
          })),
        };
      }),
    }),
    supportSpacing: supportRuns.length === 0 ? null : calculateSupportSpacingDraft({
      runs: supportRuns.map((run, index) => ({
        runId: requiredText(run.runId, `Support run ${index + 1} id`),
        material: requiredText(run.material, `Support run ${index + 1} material`),
        nominalDiameterMm: operandFrom(run.nominalDiameterMm, `Support run ${index + 1} nominal diameter`),
        lengthM: operandFrom(run.lengthM, `Support run ${index + 1} length`),
        ...optionalField(run.maxSupportSpacingM, "maxSupportSpacingM", `Support run ${index + 1} maximum support spacing`),
        ...optionalField(run.selectedSupportSpacingM, "selectedSupportSpacingM", `Support run ${index + 1} selected support spacing`),
        barePipeLengthM: operandFrom(run.barePipeLengthM, `Support run ${index + 1} bare pipe length`),
        ...optionalField(run.insulationLengthM, "insulationLengthM", `Support run ${index + 1} insulation length`),
        ...optionalField(run.supportCount, "supportCount", `Support run ${index + 1} support count`),
      })),
    }),
    scheduleConsistency: scheduleConsistency(),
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
