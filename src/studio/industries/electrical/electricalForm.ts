import { z, ZodError } from "zod";
import { calculateVoltageDropDraft } from "./voltageDrop.ts";
import { cableSizingFormSchema, createEmptyCableSizingForm } from "./cableSizing.ts";
import { calculateLoadScheduleDraft, electricalBoardFeedsSchema, type ElectricalBoardFeed } from "./loadSchedule.ts";
import { checkBoardSchedule, circuitPhaseSchema, wayPhaseSchema } from "./boardSchedule.ts";
import { joinCircuitsToBoards } from "./circuitBoardJoin.ts";
import { checkCircuitIdentity } from "./circuitRegistry.ts";
import { buildElectricalSingleLineDiagram, type ElectricalSingleLineDiagramResult } from "./singleLineDiagram.ts";
import { calculateContainmentDraft, containmentPlanRouteBindingSchema, type ContainmentPlanRouteState } from "./containmentRoute.ts";
import { checkLightingDraft } from "./lightingCheck.ts";
import { checkProtectionDraft } from "./protectionCheck.ts";
import { checkEarthingDraft } from "./earthingCheck.ts";
import { checkTestHandover } from "./testHandover.ts";
import { checkEnergySystemDraft } from "./energySystemCheck.ts";
import { checkControlsIoSchedule } from "./controlsIoSchedule.ts";
import { checkTelecomSchedule } from "./telecomSchedule.ts";
import { checkSecurityCoverage, securityCoverageEntrySchema } from "./securityCoverage.ts";
import { checkInstrumentationLoopSchedule } from "./instrumentationLoopSchedule.ts";

const text = z.string().max(1000);
const numericText = z.string().max(80);

/** A draft operand as the user types it: the number and where it came from. Both are strings, so
 * an empty field is visibly empty and never becomes a zero. */
const operandForm = z.object({ value: numericText, sourceReference: text }).strict();

const voltageRunForm = z.object({
  circuitId: text,
  nominalVoltageV: operandForm,
  loadCurrentA: operandForm,
  routeLengthM: operandForm,
  cableMvPerAmpM: operandForm,
  maxDropPercent: operandForm,
  powerFactor: operandForm.default(() => ({ value: "", sourceReference: "" })),
}).strict();

const loadForm = z.object({
  circuitId: text,
  boardId: text,
  phase: circuitPhaseSchema.default("not stated"),
  connectedKw: operandForm,
  /** Optional: an empty value means "not supplied", which makes demand unknown, never zero. */
  diversityFactor: operandForm.optional(),
}).strict();

const boardForm = z.object({
  boardId: text,
  totalWays: numericText,
  sourceReference: text,
  phaseBalanceThreshold: operandForm.default(() => ({ value: "", sourceReference: "" })),
  feedType: z.enum(["not stated", "supply", "board"]).default("not stated"),
  feedFromBoardId: text.default(""),
  feedDiversityFactor: operandForm.default(() => ({ value: "", sourceReference: "" })),
  incomingSubmainDropV: operandForm.default(() => ({ value: "", sourceReference: "" })),
}).strict();
const assignmentForm = z.object({
  boardId: text,
  circuitId: text,
  wayNumber: numericText,
  phase: wayPhaseSchema.default("not stated"),
  deviceId: z.string().trim().max(200).default(""),
  equipmentRatingA: operandForm.default(() => ({ value: "", sourceReference: "" })),
  equipmentRevision: z.string().trim().max(200).default(""),
  sourceReference: z.string().trim().max(200).default(""),
}).strict();

const fixtureTypeForm = z.object({ fixtureTypeId: text, luminousFluxLm: operandForm }).strict();
const lightingFixtureTableForm = z.object({ tableId: text, revision: text, sourceReference: text }).strict();
const roomForm = z.object({
  roomId: text,
  areaM2: operandForm,
  targetLux: operandForm,
  fixtureTypeId: text,
  fixtureCount: numericText,
  /** Optional: an empty value means "not supplied", which leaves the average unknown, never assumed to be 1. */
  utilisationFactor: operandForm.optional(),
  maintenanceFactor: operandForm.optional(),
  measuredAverageLux: operandForm.default(() => ({ value: "", sourceReference: "" })),
  referenceToleranceLux: operandForm.default(() => ({ value: "", sourceReference: "" })),
}).strict();

const protectionCircuitForm = z.object({
  circuitId: text,
  designCurrentA: operandForm,
  cableCapacityA: operandForm,
  prospectiveFaultKa: operandForm,
}).strict();
const protectionDeviceForm = z.object({
  deviceId: text,
  circuitId: text,
  /** Optional: blank for the first device in a chain. */
  upstreamDeviceId: text,
  ratingA: operandForm,
  breakingCapacityKa: operandForm,
}).strict();
const protectionCurvePointForm = z.object({
  faultCurrentKa: operandForm,
  tripTimeMs: operandForm,
}).strict();
const protectionDeviceCurveForm = z.object({
  deviceId: text,
  points: z.array(protectionCurvePointForm).max(1000),
}).strict();
const protectionCurveTableForm = z.object({
  tableId: text,
  revision: text,
  sourceReference: text,
  deviceCurves: z.array(protectionDeviceCurveForm).max(100),
}).strict();
const protectionFaultAssumptionSetForm = z.object({
  setId: text,
  revision: text,
  sourceReference: text,
}).strict();
const protectionCurveUseForm = z.object({
  tableId: text,
  revision: text,
  fingerprint: z.string().max(200_000),
}).strict();
const protectionFaultAssumptionUseForm = z.object({
  setId: text,
  revision: text,
  fingerprint: z.string().max(200_000),
}).strict();

const earthingCircuitForm = z.object({
  circuitId: text,
  conductorId: z.string().trim().max(200).default(""),
  criteriaDocumentId: z.string().trim().max(200).optional(),
  /** Optional: blank means no protective conductor recorded, which is reported, never taken as adequate. */
  protectiveConductorMm2: operandForm.optional(),
  requiredMinimumMm2: operandForm,
}).strict();
const earthingCriteriaDocumentForm = z.object({
  documentId: z.string().trim().max(200).default(""),
  title: z.string().trim().max(300).default(""),
  revision: z.string().trim().max(100).default(""),
  sourceReference: z.string().trim().max(500).default(""),
  reviewStatus: z.enum(["reviewed", "not-reviewed"]).default("not-reviewed"),
  reviewerReference: z.string().trim().max(200).default(""),
  reviewedOn: z.string().trim().max(10).default(""),
}).strict();
const electrodeForm = z.object({ electrodeId: text, criteriaDocumentId: z.string().trim().max(200).optional(), resistanceOhm: operandForm, limitOhm: operandForm }).strict();
const earthingTestPointForm = z.object({
  testPointId: text,
  location: text,
  conductorId: text,
  criteriaDocumentId: z.string().trim().max(200).optional(),
  expectedValue: operandForm,
  unit: text,
}).strict();
const bondForm = z.object({ name: text }).strict();

const testRequirementForm = z.object({
  circuitId: text,
  testType: text,
  direction: z.enum(["at-least", "at-most"]),
  limit: operandForm,
  unit: text,
}).strict();
const testResultForm = z.object({
  resultId: text,
  circuitId: text,
  testType: text,
  measured: numericText,
  unit: text,
  testedOn: numericText,
  testedBy: text,
  instrumentId: text,
  sourceReference: text.optional(),
}).strict();
const testInstrumentForm = z.object({ instrumentId: text, calibrationDueOn: numericText }).strict();

const inverterForm = z.object({ inverterId: text, maxDcInputV: operandForm, maxDcInputKw: operandForm, acRatedKw: operandForm }).strict();
const stringForm = z.object({
  stringId: text,
  inverterId: text,
  modulesInSeries: numericText,
  modulePowerW: operandForm,
  /** Open-circuit voltage of one module at the coldest temperature you take the site to reach. Supplied, never derived. */
  moduleVocAtColdestV: operandForm,
}).strict();
const batteryForm = z.object({ batteryId: text, nominalCapacityKwh: operandForm, usableFraction: operandForm }).strict();
const chargerForm = z.object({ chargerId: text, ratedKw: operandForm }).strict();
const containmentClearanceForm = z.object({
  clearanceId: text,
  label: text,
  measuredMm: operandForm,
  requiredMm: operandForm,
}).strict();
const containmentRouteForm = z.object({
  routeId: text,
  circuitIds: text,
  allowanceM: operandForm,
  planBinding: containmentPlanRouteBindingSchema.nullable().optional(),
  usableAreaMm2: operandForm.optional(),
  maximumFillPercent: operandForm.optional(),
  clearances: z.array(containmentClearanceForm).max(500).optional(),
}).strict();
const containmentSegmentForm = z.object({ routeId: text, segmentId: text, lengthM: operandForm }).strict();
const containmentCableForm = z.object({
  cableId: text,
  circuitId: text,
  count: numericText,
  diameterMm: operandForm,
}).strict();
const containmentCableTableForm = z.object({
  tableId: text,
  revision: text,
  sourceReference: text,
  cables: z.array(containmentCableForm).max(5000),
}).strict();
const identityCircuitForm = z.object({ circuitId: text, boardId: text, description: text, sourceReference: text }).strict();
const identityDocumentForm = z.object({ kind: z.enum(["drawing", "schedule"]), documentId: text, revision: text }).strict();
const identityAliasForm = z.object({ documentId: text, aliasId: text, circuitId: text, sourceReference: text }).strict();
// sourceReference is optional: where an imported mention came from (the file and the line). Judged exactly like a typed mention; only recorded.
const identityReferenceForm = z.object({ documentId: text, circuitId: text, boardId: text, sourceReference: text.optional(), importedFromCsv: z.boolean().optional() }).strict();
const controlsIoEntryForm = z.object({
  tag: z.string().trim().max(200).default(""),
  device: z.string().trim().max(200).default(""),
  terminal: z.string().trim().max(200).default(""),
  channel: z.string().trim().max(200).default(""),
  sourceReference: z.string().trim().max(200).default(""),
}).strict();
const securityCoverageEntryForm = securityCoverageEntrySchema;
const blankOperand = () => ({ value: "", sourceReference: "" });
const telecomPortForm = z.object({ portId: z.string().trim().max(200).default(""), deviceId: z.string().trim().max(200).default(""), sourceReference: z.string().trim().max(200).default("") }).strict();
const telecomFibreForm = z.object({
  fibreId: z.string().trim().max(200).default(""),
  fromPortId: z.string().trim().max(200).default(""),
  toPortId: z.string().trim().max(200).default(""),
  lengthKm: operandForm.default(blankOperand),
  sourceReference: z.string().trim().max(200).default(""),
}).strict();
const telecomSpliceForm = z.object({ spliceId: z.string().trim().max(200).default(""), fibreId: z.string().trim().max(200).default(""), sourceReference: z.string().trim().max(200).default("") }).strict();
const instrumentationTagForm = z.object({ tagId: z.string().trim().max(100).default(""), device: z.string().trim().max(500).default(""), area: z.string().trim().max(500).default(""), sourceReference: z.string().trim().max(500).default("") }).strict();
const instrumentationLoopForm = z.object({ loopId: z.string().trim().max(100).default(""), fromTag: z.string().trim().max(100).default(""), toTag: z.string().trim().max(100).default(""), description: z.string().trim().max(500).default(""), sourceReference: z.string().trim().max(500).default("") }).strict();
const instrumentationDocumentReferenceForm = z.object({ tagId: z.string().trim().max(100).default(""), documentId: z.string().trim().max(500).default(""), revision: z.string().trim().max(200).default(""), lineNumber: z.string().trim().max(100).default(""), lineText: z.string().trim().max(1000).default(""), sourceReference: z.string().trim().max(500).default("") }).strict();

// The lighting, protection, earthing, test and energy arrays default to empty so a draft saved before they existed still opens.
export const electricalFormSchema = z.object({
  voltageRuns: z.array(voltageRunForm).max(200),
  loads: z.array(loadForm).max(500),
  boards: z.array(boardForm).max(100),
  assignments: z.array(assignmentForm).max(2000),
  fixtureTypes: z.array(fixtureTypeForm).max(100).default([]),
  fixtureTable: lightingFixtureTableForm.nullable().default(null),
  rooms: z.array(roomForm).max(500).default([]),
  protectionCircuits: z.array(protectionCircuitForm).max(500).default([]),
  protectionDevices: z.array(protectionDeviceForm).max(500).default([]),
  protectionCurveTable: protectionCurveTableForm.nullable().default(null),
  protectionCurveLastUsed: protectionCurveUseForm.nullable().default(null),
  protectionFaultAssumptionSet: protectionFaultAssumptionSetForm.nullable().default(null),
  protectionFaultAssumptionLastUsed: protectionFaultAssumptionUseForm.nullable().default(null),
  earthingCriteriaDocuments: z.array(earthingCriteriaDocumentForm).max(500).default([]),
  earthingCircuits: z.array(earthingCircuitForm).max(500).default([]),
  electrodes: z.array(electrodeForm).max(100).default([]),
  earthingTestPoints: z.array(earthingTestPointForm).max(1000).default([]),
  requiredBonds: z.array(bondForm).max(200).default([]),
  recordedBonds: z.array(bondForm).max(200).default([]),
  testRequirements: z.array(testRequirementForm).max(1000).default([]),
  testResults: z.array(testResultForm).max(2000).default([]),
  testInstruments: z.array(testInstrumentForm).max(100).default([]),
  energyInverters: z.array(inverterForm).max(100).default([]),
  energyStrings: z.array(stringForm).max(500).default([]),
  energyBatteries: z.array(batteryForm).max(100).default([]),
  energyChargers: z.array(chargerForm).max(200).default([]),
  identityCircuits: z.array(identityCircuitForm).max(1000).default([]),
  identityDocuments: z.array(identityDocumentForm).max(500).default([]),
  identityAliases: z.array(identityAliasForm).max(2000).default([]),
  identityReferences: z.array(identityReferenceForm).max(10000).default([]),
  controlsIoEntries: z.array(controlsIoEntryForm).max(500).default([]),
  securityCoverageEntries: z.array(securityCoverageEntryForm).max(500).default([]),
  restrictedCredentialRecordExistsElsewhere: z.boolean().default(false),
  telecomPorts: z.array(telecomPortForm).max(500).default([]),
  telecomFibres: z.array(telecomFibreForm).max(500).default([]),
  telecomSplices: z.array(telecomSpliceForm).max(1000).default([]),
  instrumentationTags: z.array(instrumentationTagForm).max(500).default([]),
  instrumentationLoops: z.array(instrumentationLoopForm).max(500).default([]),
  instrumentationDocumentReferences: z.array(instrumentationDocumentReferenceForm).max(2000).default([]),
  telecomLossDbPerKm: operandForm.default(blankOperand),
  telecomLossDbPerSplice: operandForm.default(blankOperand),
  containmentRoutes: z.array(containmentRouteForm).max(500).default([]),
  containmentSegments: z.array(containmentSegmentForm).max(5000).default([]),
  containmentCableTable: containmentCableTableForm.default(() => ({ tableId: "", revision: "", sourceReference: "", cables: [] })),
  chargerSupplyKw: operandForm.default(blankOperand),
  chargerSimultaneity: operandForm.default(blankOperand),
  cableSizing: cableSizingFormSchema.default(createEmptyCableSizingForm),
  calculated: z.boolean(),
}).strict();

export type ElectricalForm = z.infer<typeof electricalFormSchema>;
export type ElectricalVoltageRunForm = ElectricalForm["voltageRuns"][number];
export type ElectricalLoadForm = ElectricalForm["loads"][number];
export type ElectricalBoardForm = ElectricalForm["boards"][number];
export type ElectricalAssignmentForm = ElectricalForm["assignments"][number];
export type ElectricalFixtureTypeForm = ElectricalForm["fixtureTypes"][number];
export type ElectricalLightingFixtureTableForm = z.infer<typeof lightingFixtureTableForm>;
export type ElectricalRoomForm = ElectricalForm["rooms"][number];
export type ElectricalProtectionCircuitForm = ElectricalForm["protectionCircuits"][number];
export type ElectricalProtectionDeviceForm = ElectricalForm["protectionDevices"][number];
export type ElectricalProtectionCurveTableForm = z.infer<typeof protectionCurveTableForm>;
export type ElectricalProtectionCurveUseForm = z.infer<typeof protectionCurveUseForm>;
export type ElectricalProtectionFaultAssumptionSetForm = z.infer<typeof protectionFaultAssumptionSetForm>;
export type ElectricalProtectionFaultAssumptionUseForm = z.infer<typeof protectionFaultAssumptionUseForm>;
export type ElectricalEarthingCircuitForm = ElectricalForm["earthingCircuits"][number];
export type ElectricalElectrodeForm = ElectricalForm["electrodes"][number];
export type ElectricalBondForm = ElectricalForm["requiredBonds"][number];
export type ElectricalTestRequirementForm = ElectricalForm["testRequirements"][number];
export type ElectricalTestResultForm = ElectricalForm["testResults"][number];
export type ElectricalTestInstrumentForm = ElectricalForm["testInstruments"][number];
export type ElectricalInverterForm = ElectricalForm["energyInverters"][number];
export type ElectricalStringForm = ElectricalForm["energyStrings"][number];
export type ElectricalBatteryForm = ElectricalForm["energyBatteries"][number];
export type ElectricalChargerForm = ElectricalForm["energyChargers"][number];
export type ElectricalControlsIoEntryForm = ElectricalForm["controlsIoEntries"][number];
export type ElectricalSecurityCoverageEntryForm = ElectricalForm["securityCoverageEntries"][number];
export type ElectricalTelecomPortForm = ElectricalForm["telecomPorts"][number];
export type ElectricalTelecomFibreForm = ElectricalForm["telecomFibres"][number];
export type ElectricalTelecomSpliceForm = ElectricalForm["telecomSplices"][number];
export type ElectricalInstrumentationTagForm = ElectricalForm["instrumentationTags"][number];
export type ElectricalInstrumentationLoopForm = ElectricalForm["instrumentationLoops"][number];
export type ElectricalInstrumentationDocumentReferenceForm = ElectricalForm["instrumentationDocumentReferences"][number];
type OperandForm = z.infer<typeof operandForm>;

const emptyOperand = (): OperandForm => ({ value: "", sourceReference: "" });
export const createEmptyElectricalVoltageRun = (): ElectricalVoltageRunForm => ({
  circuitId: "", nominalVoltageV: emptyOperand(), loadCurrentA: emptyOperand(), routeLengthM: emptyOperand(),
  cableMvPerAmpM: emptyOperand(), maxDropPercent: emptyOperand(), powerFactor: emptyOperand(),
});
export const createEmptyElectricalLoad = (): ElectricalLoadForm => ({ circuitId: "", boardId: "", phase: "not stated", connectedKw: emptyOperand(), diversityFactor: emptyOperand() });
export const createEmptyElectricalBoard = (): ElectricalBoardForm => ({
  boardId: "", totalWays: "", sourceReference: "", phaseBalanceThreshold: emptyOperand(),
  feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: emptyOperand(), incomingSubmainDropV: emptyOperand(),
});
export const createEmptyElectricalAssignment = (): ElectricalAssignmentForm => ({ boardId: "", circuitId: "", wayNumber: "", phase: "not stated", deviceId: "", equipmentRatingA: emptyOperand(), equipmentRevision: "", sourceReference: "" });
export const createEmptyElectricalFixtureType = (): ElectricalFixtureTypeForm => ({ fixtureTypeId: "", luminousFluxLm: emptyOperand() });
export const createEmptyElectricalLightingFixtureTable = (): ElectricalLightingFixtureTableForm => ({ tableId: "", revision: "", sourceReference: "" });
export const createEmptyElectricalRoom = (): ElectricalRoomForm => ({
  roomId: "", areaM2: emptyOperand(), targetLux: emptyOperand(), fixtureTypeId: "", fixtureCount: "",
  utilisationFactor: emptyOperand(), maintenanceFactor: emptyOperand(), measuredAverageLux: emptyOperand(), referenceToleranceLux: emptyOperand(),
});
export const createEmptyElectricalProtectionCircuit = (): ElectricalProtectionCircuitForm => ({ circuitId: "", designCurrentA: emptyOperand(), cableCapacityA: emptyOperand(), prospectiveFaultKa: emptyOperand() });
export const createEmptyElectricalProtectionDevice = (): ElectricalProtectionDeviceForm => ({ deviceId: "", circuitId: "", upstreamDeviceId: "", ratingA: emptyOperand(), breakingCapacityKa: emptyOperand() });
export const createEmptyElectricalProtectionCurvePoint = (): ElectricalProtectionCurveTableForm["deviceCurves"][number]["points"][number] => ({ faultCurrentKa: emptyOperand(), tripTimeMs: emptyOperand() });
export const createEmptyElectricalProtectionDeviceCurve = (): ElectricalProtectionCurveTableForm["deviceCurves"][number] => ({ deviceId: "", points: [createEmptyElectricalProtectionCurvePoint()] });
export const createEmptyElectricalProtectionCurveTable = (): ElectricalProtectionCurveTableForm => ({
  tableId: "", revision: "", sourceReference: "", deviceCurves: [createEmptyElectricalProtectionDeviceCurve()],
});
export const createEmptyElectricalProtectionFaultAssumptionSet = (): ElectricalProtectionFaultAssumptionSetForm => ({ setId: "", revision: "", sourceReference: "" });
export function snapshotProtectionCurveTable(table: ElectricalProtectionCurveTableForm | null): ElectricalProtectionCurveUseForm | null {
  return table === null ? null : { tableId: table.tableId.trim(), revision: table.revision.trim(), fingerprint: JSON.stringify(table) };
}
export function protectionCurveTableIsStale(table: ElectricalProtectionCurveTableForm | null, used: ElectricalProtectionCurveUseForm | null): boolean {
  return used !== null && JSON.stringify(table) !== used.fingerprint;
}
function protectionFaultFingerprint(set: ElectricalProtectionFaultAssumptionSetForm, circuits: ElectricalProtectionCircuitForm[]): string {
  return JSON.stringify({ set, circuits: circuits.map(({ circuitId, prospectiveFaultKa }) => ({ circuitId, prospectiveFaultKa })) });
}
export function snapshotProtectionFaultAssumptionSet(
  set: ElectricalProtectionFaultAssumptionSetForm | null,
  circuits: ElectricalProtectionCircuitForm[],
): ElectricalProtectionFaultAssumptionUseForm | null {
  return set === null ? null : { setId: set.setId.trim(), revision: set.revision.trim(), fingerprint: protectionFaultFingerprint(set, circuits) };
}
export function protectionFaultAssumptionSetIsStale(
  set: ElectricalProtectionFaultAssumptionSetForm | null,
  circuits: ElectricalProtectionCircuitForm[],
  used: ElectricalProtectionFaultAssumptionUseForm | null,
): boolean {
  return used !== null && (set === null || protectionFaultFingerprint(set, circuits) !== used.fingerprint);
}
export const createEmptyElectricalEarthingCriteriaDocument = (): ElectricalForm["earthingCriteriaDocuments"][number] => ({ documentId: "", title: "", revision: "", sourceReference: "", reviewStatus: "not-reviewed", reviewerReference: "", reviewedOn: "" });
export const createEmptyElectricalEarthingCircuit = (): ElectricalEarthingCircuitForm => ({ circuitId: "", conductorId: "", criteriaDocumentId: "", protectiveConductorMm2: emptyOperand(), requiredMinimumMm2: emptyOperand() });
export const createEmptyElectricalElectrode = (): ElectricalElectrodeForm => ({ electrodeId: "", criteriaDocumentId: "", resistanceOhm: emptyOperand(), limitOhm: emptyOperand() });
export const createEmptyElectricalEarthingTestPoint = (): ElectricalForm["earthingTestPoints"][number] => ({ testPointId: "", location: "", conductorId: "", criteriaDocumentId: "", expectedValue: emptyOperand(), unit: "" });
export const createEmptyElectricalBond = (): ElectricalBondForm => ({ name: "" });
export const createEmptyElectricalTestRequirement = (): ElectricalTestRequirementForm => ({ circuitId: "", testType: "", direction: "at-least", limit: emptyOperand(), unit: "" });
export const createEmptyElectricalTestResult = (): ElectricalTestResultForm => ({ resultId: "", circuitId: "", testType: "", measured: "", unit: "", testedOn: "", testedBy: "", instrumentId: "" });
export const createEmptyElectricalTestInstrument = (): ElectricalTestInstrumentForm => ({ instrumentId: "", calibrationDueOn: "" });
export const createEmptyElectricalInverter = (): ElectricalInverterForm => ({ inverterId: "", maxDcInputV: emptyOperand(), maxDcInputKw: emptyOperand(), acRatedKw: emptyOperand() });
export const createEmptyElectricalString = (): ElectricalStringForm => ({ stringId: "", inverterId: "", modulesInSeries: "", modulePowerW: emptyOperand(), moduleVocAtColdestV: emptyOperand() });
export const createEmptyElectricalBattery = (): ElectricalBatteryForm => ({ batteryId: "", nominalCapacityKwh: emptyOperand(), usableFraction: emptyOperand() });
export const createEmptyElectricalCharger = (): ElectricalChargerForm => ({ chargerId: "", ratedKw: emptyOperand() });
export const createEmptyElectricalControlsIoEntry = (): ElectricalControlsIoEntryForm => ({ tag: "", device: "", terminal: "", channel: "", sourceReference: "" });
export const createEmptyElectricalSecurityCoverageEntry = (): ElectricalSecurityCoverageEntryForm => ({ deviceId: "", deviceType: "", area: "", coverageDescription: "", sourceReference: "" });
export const createEmptyElectricalTelecomPort = (): ElectricalTelecomPortForm => ({ portId: "", deviceId: "", sourceReference: "" });
export const createEmptyElectricalTelecomFibre = (): ElectricalTelecomFibreForm => ({ fibreId: "", fromPortId: "", toPortId: "", lengthKm: emptyOperand(), sourceReference: "" });
export const createEmptyElectricalTelecomSplice = (): ElectricalTelecomSpliceForm => ({ spliceId: "", fibreId: "", sourceReference: "" });
export const createEmptyElectricalInstrumentationTag = (): ElectricalInstrumentationTagForm => ({ tagId: "", device: "", area: "", sourceReference: "" });
export const createEmptyElectricalInstrumentationLoop = (): ElectricalInstrumentationLoopForm => ({ loopId: "", fromTag: "", toTag: "", description: "", sourceReference: "" });
export const createEmptyElectricalInstrumentationDocumentReference = (): ElectricalInstrumentationDocumentReferenceForm => ({ tagId: "", documentId: "", revision: "", lineNumber: "", lineText: "", sourceReference: "" });
export const createEmptyElectricalContainmentRoute = (): ElectricalForm["containmentRoutes"][number] => ({ routeId: "", circuitIds: "", allowanceM: emptyOperand(), planBinding: null, usableAreaMm2: emptyOperand(), maximumFillPercent: emptyOperand(), clearances: [] });
export const createEmptyElectricalContainmentClearance = (): NonNullable<ElectricalForm["containmentRoutes"][number]["clearances"]>[number] => ({ clearanceId: "", label: "", measuredMm: emptyOperand(), requiredMm: emptyOperand() });
export const createEmptyElectricalContainmentCable = (): ElectricalForm["containmentCableTable"]["cables"][number] => ({ cableId: "", circuitId: "", count: "", diameterMm: emptyOperand() });
export const createEmptyElectricalContainmentCableTable = (): ElectricalForm["containmentCableTable"] => ({ tableId: "", revision: "", sourceReference: "", cables: [] });
export const createEmptyElectricalContainmentSegment = (): ElectricalForm["containmentSegments"][number] => ({ routeId: "", segmentId: "", lengthM: emptyOperand() });
export const createEmptyElectricalIdentityCircuit = (): ElectricalForm["identityCircuits"][number] => ({ circuitId: "", boardId: "", description: "", sourceReference: "" });
export const createEmptyElectricalIdentityDocument = (): ElectricalForm["identityDocuments"][number] => ({ kind: "drawing", documentId: "", revision: "" });
export const createEmptyElectricalIdentityAlias = (): ElectricalForm["identityAliases"][number] => ({ documentId: "", aliasId: "", circuitId: "", sourceReference: "" });
export const createEmptyElectricalIdentityReference = (): ElectricalForm["identityReferences"][number] => ({ documentId: "", circuitId: "", boardId: "" });
export const createEmptyElectricalForm = (): ElectricalForm => ({
  voltageRuns: [createEmptyElectricalVoltageRun()],
  loads: [],
  boards: [],
  assignments: [],
  fixtureTypes: [],
  fixtureTable: null,
  rooms: [],
  protectionCircuits: [],
  protectionDevices: [],
  protectionCurveTable: null,
  protectionCurveLastUsed: null,
  protectionFaultAssumptionSet: null,
  protectionFaultAssumptionLastUsed: null,
  earthingCriteriaDocuments: [],
  earthingCircuits: [],
  electrodes: [],
  earthingTestPoints: [],
  requiredBonds: [],
  recordedBonds: [],
  testRequirements: [],
  testResults: [],
  testInstruments: [],
  energyInverters: [],
  energyStrings: [],
  energyBatteries: [],
  energyChargers: [],
  identityCircuits: [],
  identityDocuments: [],
  identityAliases: [],
  identityReferences: [],
  controlsIoEntries: [],
  securityCoverageEntries: [],
  restrictedCredentialRecordExistsElsewhere: false,
  telecomPorts: [],
  telecomFibres: [],
  telecomSplices: [],
  instrumentationTags: [],
  instrumentationLoops: [],
  instrumentationDocumentReferences: [],
  telecomLossDbPerKm: emptyOperand(),
  telecomLossDbPerSplice: emptyOperand(),
  containmentRoutes: [],
  containmentSegments: [],
  containmentCableTable: createEmptyElectricalContainmentCableTable(),
  chargerSupplyKw: emptyOperand(),
  chargerSimultaneity: emptyOperand(),
  cableSizing: createEmptyCableSizingForm(),
  calculated: false,
});

/** A supplied operand with a source reference. Positive values are the default; only energy fractions
 * opt into zero. A number with no origin is refused rather than calculated. */
function operandFrom(form: OperandForm, label: string, allowZero = false): { value: number; sourceReference: string } {
  const raw = form.value.trim();
  if (raw === "") throw Error(`${label}: enter the value.`);
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) throw Error(`${label}: enter an explicit decimal value.`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw Error(`${label}: value is outside the supported numeric range.`);
  if (allowZero ? value < 0 : !(value > 0)) {
    throw Error(allowZero ? `${label}: enter a value of zero or greater.` : `${label}: enter a value greater than zero.`);
  }
  const sourceReference = form.sourceReference.trim();
  if (sourceReference === "") throw Error(`${label}: enter the source reference for this value.`);
  return { value, sourceReference };
}

/** An optional operand. Empty value and empty reference mean "not supplied". A reference with no
 * value is refused rather than quietly dropped. */
function optionalOperandFrom(form: OperandForm | undefined, label: string): { value: number; sourceReference: string } | undefined {
  if (form === undefined) return undefined;
  if (form.value.trim() === "") {
    if (form.sourceReference.trim() !== "") throw Error(`${label}: enter the value for this reference, or clear the reference.`);
    return undefined;
  }
  return operandFrom(form, label);
}

/** A sourced diversity factor may be zero, but is never defaulted and cannot exceed one. */
function optionalDiversityFactorFrom(form: OperandForm | undefined, label: string): { value: number; sourceReference: string } | undefined {
  const supplied = optionalNonnegativeOperandFrom(form, label);
  if (supplied === undefined) return undefined;
  if (supplied.value > 1) throw Error(`${label}: enter a factor from 0 to 1.`);
  return supplied;
}

/** An optional supplied nonnegative drop; zero remains a sourced value, not a blank. */
function optionalNonnegativeOperandFrom(form: OperandForm | undefined, label: string): { value: number; sourceReference: string } | undefined {
  if (form === undefined) return undefined;
  if (form.value.trim() === "") {
    if (form.sourceReference.trim() !== "") throw Error(`${label}: enter the value for this reference, or clear the reference.`);
    return undefined;
  }
  const raw = form.value.trim();
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) throw Error(`${label}: enter an explicit decimal value.`);
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) throw Error(`${label}: enter a value of 0 or more.`);
  const sourceReference = form.sourceReference.trim();
  if (sourceReference === "") throw Error(`${label}: enter the source reference for this value.`);
  return { value, sourceReference };
}

/** An optional, sourced whole number of lux; zero remains a real supplied value. */
function optionalNonnegativeWholeOperandFrom(form: OperandForm | undefined, label: string): { value: number; sourceReference: string } | undefined {
  const operand = optionalNonnegativeOperandFrom(form, label);
  if (operand === undefined) return undefined;
  if (!Number.isSafeInteger(operand.value)) throw Error(`${label}: enter a whole number of lux.`);
  return operand;
}

function nonnegativeOperandFrom(form: OperandForm, label: string): { value: number; sourceReference: string } {
  const supplied = optionalNonnegativeOperandFrom(form, label);
  if (supplied === undefined) throw Error(`${label}: enter the value.`);
  return supplied;
}

/** A sourced percentage from 0 to 100; unlike a load, a zero limit is meaningful. */
function optionalPhaseThresholdFrom(form: OperandForm, label: string): { value: number; sourceReference: string } | undefined {
  const raw = form.value.trim();
  const sourceReference = form.sourceReference.trim();
  if (raw === "") {
    if (sourceReference !== "") throw Error(`${label}: enter the value for this reference, or clear the reference.`);
    return undefined;
  }
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) throw Error(`${label}: enter an explicit decimal percentage.`);
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 100) throw Error(`${label}: enter a percentage from 0 to 100.`);
  if (sourceReference === "") throw Error(`${label}: enter the source reference for this value.`);
  return { value, sourceReference };
}

function requiredNonnegativeOperandFrom(form: OperandForm, label: string): { value: number; sourceReference: string } {
  const result = optionalNonnegativeOperandFrom(form, label);
  if (result === undefined) throw Error(`${label}: enter the measured value.`);
  return result;
}

function optionalPercentOperandFrom(form: OperandForm | undefined, label: string): { value: number; sourceReference: string } | undefined {
  const raw = form?.value.trim() ?? "";
  const sourceReference = form?.sourceReference.trim() ?? "";
  if (raw === "") {
    if (sourceReference !== "") throw Error(`${label}: enter the value for this reference, or clear the reference.`);
    return undefined;
  }
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) throw Error(`${label}: enter an explicit decimal percentage.`);
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 100) throw Error(`${label}: enter a percentage from 0 to 100.`);
  if (sourceReference === "") throw Error(`${label}: enter the source reference for this value.`);
  return { value, sourceReference };
}


/** A supplied operand that must be a whole number (a lumen output, a target in lux). */
function wholeOperandFrom(form: OperandForm, label: string): { value: number; sourceReference: string } {
  const operand = operandFrom(form, label);
  if (!Number.isInteger(operand.value)) throw Error(`${label}: enter a whole number, no decimals.`);
  return operand;
}

/** A supplied operand limited to a number of decimals, so a longer value is refused in words rather than rounded. */
function limitedOperandFrom(form: OperandForm, label: string, decimals: number): { value: number; sourceReference: string } {
  const operand = operandFrom(form, label);
  const factor = 10 ** decimals;
  if (Math.abs(operand.value * factor - Math.round(operand.value * factor)) > 1e-6) throw Error(`${label}: enter at most ${decimals} decimal place${decimals === 1 ? "" : "s"}.`);
  return operand;
}

/** The same, for an optional operand (a factor between 0 and 1). */
function optionalLimitedOperandFrom(form: OperandForm | undefined, label: string, decimals: number): { value: number; sourceReference: string } | undefined {
  const operand = optionalOperandFrom(form, label);
  if (operand === undefined) return undefined;
  const factor = 10 ** decimals;
  if (Math.abs(operand.value * factor - Math.round(operand.value * factor)) > 1e-6) throw Error(`${label}: enter at most ${decimals} decimal places.`);
  if (operand.value > 1) throw Error(`${label}: enter a value between 0 and 1.`);
  return operand;
}

/** A measured value: zero or more, because a measured 0 is a real reading. A blank is refused, never read as 0. */
function measuredFrom(value: string, label: string): number {
  const raw = value.trim();
  if (raw === "") throw Error(`${label}: enter the measured value.`);
  if (!/^(?:[0-9]+(?:[.][0-9]*)?|[.][0-9]+)$/.test(raw)) throw Error(`${label}: enter an explicit decimal value, 0 or more.`);
  const number = Number(raw);
  if (!Number.isFinite(number)) throw Error(`${label}: value is outside the supported numeric range.`);
  return number;
}

/** A calendar date as YYYY-MM-DD that exists. */
function dateFrom(value: string, label: string): string {
  const raw = value.trim();
  if (raw === "") throw Error(`${label}: enter the date as YYYY-MM-DD.`);
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(raw)) throw Error(`${label}: enter the date as YYYY-MM-DD.`);
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) throw Error(`${label}: that is not a real calendar date.`);
  return raw;
}

/** A whole number of 1 or more, used for modules in series. */
function seriesCountFrom(value: string, label: string): number {
  const raw = value.trim();
  if (raw === "") throw Error(`${label}: enter a whole number of 1 or more.`);
  if (!/^[0-9]+$/.test(raw)) throw Error(`${label}: enter a whole number, no decimals or signs.`);
  const number = Number(raw);
  if (!Number.isSafeInteger(number) || number < 1) throw Error(`${label}: enter a whole number of 1 or more.`);
  return number;
}

/** A supplied fraction; energy fractions may be zero, while the other electrical fractions stay positive. */
function fractionFrom(form: OperandForm, label: string, allowZero = false): { value: number; sourceReference: string } {
  const operand = operandFrom(form, label, allowZero);
  if (operand.value > 1) throw Error(`${label}: enter a value between 0 and 1.`);
  return operand;
}

/** A count that may be zero (a room with no fixtures yet is a real answer). */
function countFrom(value: string, label: string): number {
  const raw = value.trim();
  if (raw === "") throw Error(`${label}: enter a whole number, 0 or more.`);
  if (!/^\d+$/.test(raw)) throw Error(`${label}: enter a whole number, no decimals or signs.`);
  const number = Number(raw);
  if (!Number.isSafeInteger(number)) throw Error(`${label}: value is outside the supported numeric range.`);
  return number;
}

function requiredText(value: string, label: string): string {
  const trimmed = value.trim();
  if (trimmed === "") throw Error(`${label}: enter the identifier.`);
  return trimmed;
}

function wholeNumber(value: string, label: string): number {
  const raw = value.trim();
  if (raw === "") throw Error(`${label}: enter a whole number.`);
  if (!/^\d+$/.test(raw)) throw Error(`${label}: enter a whole number, no decimals or signs.`);
  const number = Number(raw);
  if (!Number.isSafeInteger(number) || number < 1) throw Error(`${label}: enter a whole number of 1 or more.`);
  return number;
}

/** A row the user has not started yet is skipped rather than reported as a mistake. A row with anything
 * in it is validated strictly, so a half-filled row is still an error. */
function rowIsBlank(fields: ReadonlyArray<string | { value: string } | undefined>): boolean {
  return fields.every((field) => {
    if (field === undefined) return true;
    if (typeof field === "string") return field.trim() === "";
    return field.value.trim() === "";
  });
}

export type ElectricalFormResult = {
  voltageDrop: ReturnType<typeof calculateVoltageDropDraft> | null;
  loadSchedule: ReturnType<typeof calculateLoadScheduleDraft> | null;
  boardSchedule: ReturnType<typeof checkBoardSchedule> | null;
  controlsIo: ReturnType<typeof checkControlsIoSchedule> | null;
  telecom: ReturnType<typeof checkTelecomSchedule> | null;
  instrumentationLoop: ReturnType<typeof checkInstrumentationLoopSchedule> | null;
  lighting: ReturnType<typeof checkLightingDraft> | null;
  protection: ReturnType<typeof checkProtectionDraft> | null;
  earthing: ReturnType<typeof checkEarthingDraft> | null;
  testHandover: ReturnType<typeof checkTestHandover> | null;
  energySystem: ReturnType<typeof checkEnergySystemDraft> | null;
  containment: ReturnType<typeof calculateContainmentDraft> | null;
  circuitBoardJoin: ReturnType<typeof joinCircuitsToBoards> | null;
  circuitIdentity: ReturnType<typeof checkCircuitIdentity> | null;
  security: ReturnType<typeof checkSecurityCoverage> | null;
  singleLineDiagram: ElectricalSingleLineDiagramResult | null;
};

export type ElectricalVoltageDropSectionEvaluation = {
  result: ReturnType<typeof calculateVoltageDropDraft> | null;
  error: string;
};

type ElectricalSupplyPath =
  | { status: "not-stated" }
  | { status: "stated"; boardIds: string[]; submains: Array<{ boardId: string; dropV?: { value: number; sourceReference: string } }> };

function parseBoardFeedRows(boards: ElectricalForm["boards"]): ElectricalBoardFeed[] {
  const feeds = boards.flatMap((board, index) => {
    const feedIsBlank = board.feedType === "not stated"
      && rowIsBlank([board.boardId, board.feedFromBoardId, board.feedDiversityFactor, board.incomingSubmainDropV]);
    if (feedIsBlank) return [];
    const diversityFactor = optionalDiversityFactorFrom(board.feedDiversityFactor, `Board ${index + 1} feed diversity factor`);
    const submainDropV = optionalNonnegativeOperandFrom(board.incomingSubmainDropV, `Board ${index + 1} incoming submain drop`);
    return [{
      boardId: requiredText(board.boardId, `Board ${index + 1} id`),
      feedType: board.feedType,
      feedFromBoardId: board.feedFromBoardId.trim(),
      ...(diversityFactor === undefined ? {} : { diversityFactor }),
      ...(submainDropV === undefined ? {} : { submainDropV }),
    }];
  });
  return electricalBoardFeedsSchema.parse(feeds);
}

function supplyPathForCircuit(circuitId: string, loads: ElectricalForm["loads"], feeds: readonly ElectricalBoardFeed[]): ElectricalSupplyPath {
  const matchingLoads = loads.filter((load) => load.circuitId.trim() === circuitId.trim()
    && !rowIsBlank([load.circuitId, load.boardId, load.connectedKw]));
  if (matchingLoads.length !== 1) return { status: "not-stated" };
  const feedByBoard = new Map(feeds.map((feed) => [feed.boardId, feed]));
  let boardId = matchingLoads[0].boardId.trim();
  const boardIds: string[] = [];
  const submains: Array<{ boardId: string; dropV?: { value: number; sourceReference: string } }> = [];
  const visited = new Set<string>();
  while (!visited.has(boardId)) {
    visited.add(boardId);
    const feed = feedByBoard.get(boardId);
    if (!feed || feed.feedType === "not stated") return { status: "not-stated" };
    boardIds.push(boardId);
    if (feed.feedType === "supply") {
      return { status: "stated", boardIds: boardIds.reverse(), submains };
    }
    submains.push({
      boardId,
      ...(feed.submainDropV === undefined ? {} : { dropV: feed.submainDropV }),
    });
    boardId = feed.feedFromBoardId;
  }
  return { status: "not-stated" };
}

/** Calculate only the voltage-drop section so a missing citation does not block unrelated results. */
export function evaluateVoltageDropSection(
  runs: ElectricalForm["voltageRuns"],
  loads: ElectricalForm["loads"] = [],
  boards: ElectricalForm["boards"] = [],
): ElectricalVoltageDropSectionEvaluation {
  let boardFeeds: ElectricalBoardFeed[];
  try {
    boardFeeds = parseBoardFeedRows(boards);
  } catch (failure) {
    return { result: null, error: failure instanceof Error ? failure.message : "The board feed path could not be read." };
  }
  const active = runs.flatMap((run, displayIndex) => {
    const values = [
      run.circuitId,
      run.nominalVoltageV.value, run.nominalVoltageV.sourceReference,
      run.loadCurrentA.value, run.loadCurrentA.sourceReference,
      run.routeLengthM.value, run.routeLengthM.sourceReference,
      run.cableMvPerAmpM.value, run.cableMvPerAmpM.sourceReference,
      run.maxDropPercent.value, run.maxDropPercent.sourceReference,
      run.powerFactor?.value ?? "", run.powerFactor?.sourceReference ?? "",
    ];
    return values.every((value) => value.trim() === "") ? [] : [{ run, displayIndex }];
  });
  if (active.length === 0) return { result: null, error: "Add or complete a voltage-drop run first." };

  const missing: string[] = [];
  for (const { run, displayIndex } of active) {
    const runLabel = "Run " + (displayIndex + 1);
    if (run.circuitId.trim() === "") missing.push(runLabel + " Circuit");
    const operands = [
      ["Nominal voltage (V)", run.nominalVoltageV],
      ["Load current (A)", run.loadCurrentA],
      ["Route length (m)", run.routeLengthM],
      ["Cable drop (mV per amp per metre)", run.cableMvPerAmpM],
      ["Allowed drop (% of nominal)", run.maxDropPercent],
    ] as const;
    for (const [label, operand] of operands) {
      if (operand.value.trim() === "") missing.push(runLabel + " " + label + " value");
      if (operand.sourceReference.trim() === "") missing.push(runLabel + " " + label + " source reference");
    }
  }
  if (missing.length > 0) return { result: null, error: "Enter " + missing.join("; ") + "." };

  try {
    const result = calculateVoltageDropDraft({
      runs: active.map(({ run, displayIndex }) => ({
        circuitId: requiredText(run.circuitId, "Run " + (displayIndex + 1) + " circuit"),
        nominalVoltageV: operandFrom(run.nominalVoltageV, "Run " + (displayIndex + 1) + " nominal voltage"),
        loadCurrentA: operandFrom(run.loadCurrentA, "Run " + (displayIndex + 1) + " load current"),
        routeLengthM: operandFrom(run.routeLengthM, "Run " + (displayIndex + 1) + " route length"),
        cableMvPerAmpM: operandFrom(run.cableMvPerAmpM, "Run " + (displayIndex + 1) + " cable mV/A.m"),
        maxDropPercent: operandFrom(run.maxDropPercent, "Run " + (displayIndex + 1) + " allowed drop"),
        supplyPath: supplyPathForCircuit(run.circuitId, loads, boardFeeds),
      })),
    });
    return { result, error: "" };
  } catch (failure) {
    if (failure instanceof ZodError) {
      const first = failure.issues[0];
      return { result: null, error: first ? first.path.join(" ") + ": " + first.message : "The voltage-drop section could not be calculated." };
    }
    return { result: null, error: failure instanceof Error ? failure.message : "The voltage-drop section could not be calculated." };
  }
}

/** Run every calculation the user has entered inputs for. A section with no entries is not calculated
 * at all, so an empty worksheet reports nothing rather than a zero. Throws an Error with a plain message
 * for the first row that is wrong. */
export function calculateElectricalForm(form: unknown, planRoutes?: ContainmentPlanRouteState): ElectricalFormResult {
  const parsed = electricalFormSchema.parse(form);
  const voltageRuns = parsed.voltageRuns.flatMap((run, displayIndex) =>
    rowIsBlank([run.circuitId, run.nominalVoltageV, run.loadCurrentA, run.routeLengthM, run.cableMvPerAmpM, run.maxDropPercent, run.powerFactor])
      ? []
      : [{ run, displayIndex }],
  );
  const loads = parsed.loads.filter((load) => !rowIsBlank([load.circuitId, load.boardId, load.phase === "not stated" ? "" : load.phase, load.connectedKw, load.diversityFactor]));
  const boards = parsed.boards.filter((board) => board.feedType !== "not stated"
    || !rowIsBlank([board.boardId, board.totalWays, board.sourceReference, board.phaseBalanceThreshold, board.feedFromBoardId, board.feedDiversityFactor, board.incomingSubmainDropV]));
  const boardFeeds = parseBoardFeedRows(boards);
  const assignments = parsed.assignments.filter((entry) => !rowIsBlank([entry.boardId, entry.circuitId, entry.wayNumber, entry.phase === "not stated" ? "" : entry.phase, entry.deviceId, entry.equipmentRatingA, entry.equipmentRevision, entry.sourceReference]));
  const controlsIoEntries = parsed.controlsIoEntries.filter((entry) => !rowIsBlank([entry.tag, entry.device, entry.terminal, entry.channel, entry.sourceReference]));
  const securityCoverageEntries = parsed.securityCoverageEntries.filter((entry) => !rowIsBlank([entry.deviceId, entry.deviceType, entry.area, entry.coverageDescription, entry.sourceReference]));
  const securityHasInput = securityCoverageEntries.length > 0 || parsed.restrictedCredentialRecordExistsElsewhere;
  const telecomPorts = parsed.telecomPorts.filter((entry) => !rowIsBlank([entry.portId, entry.deviceId, entry.sourceReference]));
  const telecomFibres = parsed.telecomFibres.filter((entry) => !rowIsBlank([entry.fibreId, entry.fromPortId, entry.toPortId, entry.lengthKm.value, entry.lengthKm.sourceReference, entry.sourceReference]));
  const telecomSplices = parsed.telecomSplices.filter((entry) => !rowIsBlank([entry.spliceId, entry.fibreId, entry.sourceReference]));
  const instrumentationTags = parsed.instrumentationTags.filter((entry) => !rowIsBlank([entry.tagId, entry.device, entry.area, entry.sourceReference]));
  const instrumentationLoops = parsed.instrumentationLoops.filter((entry) => !rowIsBlank([entry.loopId, entry.fromTag, entry.toTag, entry.description, entry.sourceReference]));
  const instrumentationDocumentReferences = parsed.instrumentationDocumentReferences.filter((entry) => !rowIsBlank([entry.tagId, entry.documentId, entry.revision, entry.lineNumber, entry.lineText, entry.sourceReference]));
  const instrumentationHasInput = instrumentationTags.length > 0 || instrumentationLoops.length > 0 || instrumentationDocumentReferences.length > 0;
  const telecomHasInput = telecomPorts.length > 0 || telecomFibres.length > 0 || telecomSplices.length > 0
    || !rowIsBlank([parsed.telecomLossDbPerKm.value, parsed.telecomLossDbPerKm.sourceReference])
    || !rowIsBlank([parsed.telecomLossDbPerSplice.value, parsed.telecomLossDbPerSplice.sourceReference]);
  const fixtureTypes = parsed.fixtureTypes.filter((type) => !rowIsBlank([type.fixtureTypeId, type.luminousFluxLm]));
  const rooms = parsed.rooms.filter((room) => !rowIsBlank([room.roomId, room.areaM2, room.targetLux, room.fixtureTypeId, room.fixtureCount, room.utilisationFactor, room.maintenanceFactor, room.measuredAverageLux, room.referenceToleranceLux]));
  const protectionCircuits = parsed.protectionCircuits.filter((entry) => !rowIsBlank([entry.circuitId, entry.designCurrentA, entry.cableCapacityA, entry.prospectiveFaultKa]));
  const protectionDevices = parsed.protectionDevices.filter((entry) => !rowIsBlank([entry.deviceId, entry.circuitId, entry.upstreamDeviceId, entry.ratingA, entry.breakingCapacityKa]));
  const earthingCriteriaDocuments = parsed.earthingCriteriaDocuments.filter((entry) => !rowIsBlank([entry.documentId, entry.title, entry.revision, entry.sourceReference, entry.reviewerReference, entry.reviewedOn]));
  const testRequirements = parsed.testRequirements.filter((entry) => !rowIsBlank([entry.circuitId, entry.testType, entry.limit, entry.unit]));
  const testResults = parsed.testResults.filter((entry) => !rowIsBlank([entry.resultId, entry.circuitId, entry.testType, entry.measured, entry.unit, entry.testedOn, entry.testedBy, entry.instrumentId]));
  const testInstruments = parsed.testInstruments.filter((entry) => !rowIsBlank([entry.instrumentId, entry.calibrationDueOn]));
  const routeRows = parsed.containmentRoutes.filter((entry) => !rowIsBlank([
    entry.routeId, entry.circuitIds, entry.allowanceM.value, entry.allowanceM.sourceReference,
    entry.usableAreaMm2?.value, entry.usableAreaMm2?.sourceReference,
    entry.maximumFillPercent?.value, entry.maximumFillPercent?.sourceReference,
  ]) || entry.planBinding != null || (entry.clearances ?? []).some((row) => !rowIsBlank([
    row.clearanceId, row.label, row.measuredMm.value, row.measuredMm.sourceReference, row.requiredMm.value, row.requiredMm.sourceReference,
  ])));
  const segmentRows = parsed.containmentSegments.filter((entry) => !rowIsBlank([entry.routeId, entry.segmentId, entry.lengthM]));
  const containment = (planRoutes?: ContainmentPlanRouteState): ReturnType<typeof calculateContainmentDraft> | null => {
    const tableForm = parsed.containmentCableTable;
    const cableRows = tableForm.cables.filter((row) => !rowIsBlank([row.cableId, row.circuitId, row.count, row.diameterMm.value, row.diameterMm.sourceReference]));
    const tableHasInput = !rowIsBlank([tableForm.tableId, tableForm.revision, tableForm.sourceReference]) || cableRows.length > 0;
    if (routeRows.length === 0 && segmentRows.length === 0 && !tableHasInput) return null;
    if (routeRows.length === 0) throw Error("Containment: enter at least one route before listing segments or a cable table.");
    const routeIds = routeRows.map((entry, index) => requiredText(entry.routeId, `Route ${index + 1} id`));
    routeIds.forEach((id, index) => { if (routeIds.indexOf(id) !== index) throw Error(`Route ${index + 1}: ${id} is listed more than once.`); });
    segmentRows.forEach((entry, index) => {
      const id = entry.routeId.trim();
      if (id === "") throw Error(`Segment ${index + 1} route: enter the identifier.`);
      if (!routeIds.includes(id)) throw Error(`Segment ${index + 1} route: ${id} is not in the list of routes.`);
    });
    const knownCircuitIds = [...new Set([
      ...parsed.voltageRuns.map((row) => row.circuitId), ...parsed.loads.map((row) => row.circuitId),
      ...parsed.assignments.map((row) => row.circuitId), ...parsed.protectionCircuits.map((row) => row.circuitId),
      ...parsed.protectionDevices.map((row) => row.circuitId), ...parsed.earthingCircuits.map((row) => row.circuitId),
      ...parsed.testRequirements.map((row) => row.circuitId), ...parsed.testResults.map((row) => row.circuitId),
      ...parsed.identityCircuits.map((row) => row.circuitId),
    ].map((id) => id.trim()).filter(Boolean))];
    const cableTable = tableHasInput ? {
      tableId: requiredText(tableForm.tableId, "Cable diameter table id"),
      revision: requiredText(tableForm.revision, "Cable diameter table revision"),
      sourceReference: requiredText(tableForm.sourceReference, "Cable diameter table source reference"),
      cables: cableRows.map((row, index) => ({
        cableId: requiredText(row.cableId, `Cable table row ${index + 1} id`),
        circuitId: requiredText(row.circuitId, `Cable table row ${index + 1} circuit`),
        count: wholeNumber(row.count, `Cable table row ${index + 1} cable count`),
        diameterMm: operandFrom(row.diameterMm, `Cable table row ${index + 1} diameter`),
      })),
    } : undefined;
    const routes = routeRows.map((entry, index) => {
      const circuitIds = entry.circuitIds.split(",").map((id) => id.trim()).filter((id) => id !== "");
      if (circuitIds.length === 0) throw Error(`Route ${index + 1} circuits: enter at least one circuit, separated by commas.`);
      circuitIds.forEach((id) => { if (circuitIds.indexOf(id) !== circuitIds.lastIndexOf(id)) throw Error(`Route ${index + 1} circuits: ${id} is listed more than once.`); });
      const segments = segmentRows.filter((segment) => segment.routeId.trim() === routeIds[index]);
      let typedSegments: Array<{ segmentId: string; lengthM: { value: number; sourceReference: string } }> = [];
      if (entry.planBinding) {
        if (segments.length > 0) throw Error(`Route ${index + 1}: remove typed segments from ${routeIds[index]} before linking its plan geometry.`);
      } else {
        if (segments.length === 0) throw Error(`Route ${index + 1}: add at least one segment for ${routeIds[index]}.`);
        const segmentIds = segments.map((segment) => requiredText(segment.segmentId, `Segment ${segmentRows.indexOf(segment) + 1} id`));
        segmentIds.forEach((id) => { if (segmentIds.indexOf(id) !== segmentIds.lastIndexOf(id)) throw Error(`Route ${index + 1}: segment ${id} is listed more than once.`); });
        typedSegments = segments.map((segment) => ({ segmentId: segment.segmentId.trim(), lengthM: operandFrom(segment.lengthM, `Segment ${segmentRows.indexOf(segment) + 1} length`) }));
      }
      const allowance = optionalOperandFrom(entry.allowanceM, `Route ${index + 1} allowance`);
      const usableAreaMm2 = optionalOperandFrom(entry.usableAreaMm2, `Route ${index + 1} usable area`);
      const maximumFillPercent = optionalPercentOperandFrom(entry.maximumFillPercent, `Route ${index + 1} maximum fill`);
      const clearances = (entry.clearances ?? []).filter((row) => !rowIsBlank([row.clearanceId, row.label, row.measuredMm.value, row.measuredMm.sourceReference, row.requiredMm.value, row.requiredMm.sourceReference])).map((row, clearanceIndex) => ({
        clearanceId: requiredText(row.clearanceId, `Route ${index + 1} clearance ${clearanceIndex + 1} id`),
        label: requiredText(row.label, `Route ${index + 1} clearance ${clearanceIndex + 1} description`),
        measuredMm: requiredNonnegativeOperandFrom(row.measuredMm, `Route ${index + 1} clearance ${clearanceIndex + 1} measured distance`),
        requiredMm: requiredNonnegativeOperandFrom(row.requiredMm, `Route ${index + 1} clearance ${clearanceIndex + 1} required distance`),
      }));
      return {
        routeId: routeIds[index], circuitIds, segments: typedSegments,
        ...(allowance === undefined ? {} : { allowanceM: allowance }),
        ...(entry.planBinding ? { planBinding: entry.planBinding } : {}),
        ...(usableAreaMm2 === undefined ? {} : { usableAreaMm2 }),
        ...(maximumFillPercent === undefined ? {} : { maximumFillPercent }),
        clearances,
      };
    });
    return calculateContainmentDraft({ routes, ...(cableTable ? { cableTable } : {}) }, { planRoutes, circuitIds: knownCircuitIds });
  };
  const identityCircuitRows = parsed.identityCircuits.filter((entry) => !rowIsBlank([entry.circuitId, entry.boardId, entry.description, entry.sourceReference]));
  const identityDocumentRows = parsed.identityDocuments.filter((entry) => !rowIsBlank([entry.documentId, entry.revision]));
  const identityAliasRows = parsed.identityAliases.filter((entry) => !rowIsBlank([entry.documentId, entry.aliasId, entry.circuitId, entry.sourceReference]));
  const identityReferenceRows = parsed.identityReferences.filter((entry) => !rowIsBlank([entry.documentId, entry.circuitId, entry.boardId]));
  const circuitIdentity = (): ReturnType<typeof checkCircuitIdentity> | null => {
    if (identityCircuitRows.length === 0 && identityDocumentRows.length === 0 && identityAliasRows.length === 0 && identityReferenceRows.length === 0) return null;
    if (identityCircuitRows.length === 0) throw Error("Circuit identity: enter at least one circuit before listing drawings, schedules, aliases or references.");
    const documentIds = identityDocumentRows.map((entry, index) => requiredText(entry.documentId, `Document ${index + 1} id`));
    documentIds.forEach((id, index) => { if (documentIds.indexOf(id) !== index) throw Error(`Document ${index + 1}: ${id} is listed more than once.`); });
    const documents = identityDocumentRows.map((entry, index) => ({
      kind: entry.kind,
      documentId: documentIds[index],
      revision: requiredText(entry.revision, `Document ${index + 1} revision`),
      references: identityReferenceRows.filter((reference) => reference.documentId.trim() === documentIds[index]).map((reference) => {
        const n = identityReferenceRows.indexOf(reference) + 1;
        return {
          circuitId: requiredText(reference.circuitId, `Reference ${n} circuit`),
          boardId: requiredText(reference.boardId, `Reference ${n} board`),
          ...(reference.sourceReference?.trim() ? { sourceReference: reference.sourceReference.trim() } : {}),
        };
      }),
    }));
    identityReferenceRows.forEach((reference, index) => {
      const id = reference.documentId.trim();
      if (id === "") throw Error(`Reference ${index + 1} document: enter the identifier.`);
      if (!documentIds.includes(id)) throw Error(`Reference ${index + 1} document: ${id} is not in the list of drawings and schedules.`);
    });
    const aliases = identityAliasRows.map((entry, index) => ({
      documentId: requiredText(entry.documentId, `Alias ${index + 1} document`),
      aliasId: requiredText(entry.aliasId, `Alias ${index + 1} id`),
      circuitId: requiredText(entry.circuitId, `Alias ${index + 1} listed circuit`),
      sourceReference: requiredText(entry.sourceReference, `Alias ${index + 1} source reference`),
    }));
    return checkCircuitIdentity({
      circuits: identityCircuitRows.map((entry, index) => ({
        id: requiredText(entry.circuitId, `Circuit ${index + 1} id`),
        boardId: requiredText(entry.boardId, `Circuit ${index + 1} board`),
        description: requiredText(entry.description, `Circuit ${index + 1} description`),
        sourceReference: (() => {
          const reference = entry.sourceReference.trim();
          if (reference === "") throw Error(`Circuit ${index + 1}: enter the source reference.`);
          return reference;
        })(),
      })),
      drawings: documents.filter((document) => document.kind === "drawing").map(({ kind, ...rest }) => rest),
      schedules: documents.filter((document) => document.kind === "schedule").map(({ kind, ...rest }) => rest),
      aliases,
    });
  };
  const testHandover = (): ReturnType<typeof checkTestHandover> | null => {
    if (testRequirements.length === 0 && testResults.length === 0 && testInstruments.length === 0) return null;
    if (testRequirements.length === 0) throw Error("Test records: enter at least one required test before listing results or instruments.");
    return checkTestHandover({
      requirements: testRequirements.map((entry, index) => {
        const limit = operandFrom(entry.limit, `Required test ${index + 1} limit`);
        return {
          circuitId: requiredText(entry.circuitId, `Required test ${index + 1} circuit`),
          testType: requiredText(entry.testType, `Required test ${index + 1} type`),
          direction: entry.direction,
          limit: { value: limit.value, unit: requiredText(entry.unit, `Required test ${index + 1} unit`), sourceReference: limit.sourceReference },
        };
      }),
      results: testResults.map((entry, index) => ({
        resultId: requiredText(entry.resultId, `Test result ${index + 1} id`),
        circuitId: requiredText(entry.circuitId, `Test result ${index + 1} circuit`),
        testType: requiredText(entry.testType, `Test result ${index + 1} type`),
        measured: { value: measuredFrom(entry.measured, `Test result ${index + 1} measured value`), unit: requiredText(entry.unit, `Test result ${index + 1} unit`) },
        testedOn: dateFrom(entry.testedOn, `Test result ${index + 1} test date`),
        testedBy: requiredText(entry.testedBy, `Test result ${index + 1} tester`),
        instrumentId: requiredText(entry.instrumentId, `Test result ${index + 1} instrument`),
        ...(entry.sourceReference?.trim() ? { sourceReference: entry.sourceReference.trim() } : {}),
      })),
      instruments: testInstruments.map((entry, index) => ({
        instrumentId: requiredText(entry.instrumentId, `Instrument ${index + 1} id`),
        calibrationDueOn: dateFrom(entry.calibrationDueOn, `Instrument ${index + 1} calibration due date`),
      })),
    });
  };
  const energyInverters = parsed.energyInverters.filter((entry) => !rowIsBlank([entry.inverterId, entry.maxDcInputV, entry.maxDcInputKw, entry.acRatedKw]));
  const energyStrings = parsed.energyStrings.filter((entry) => !rowIsBlank([entry.stringId, entry.inverterId, entry.modulesInSeries, entry.modulePowerW, entry.moduleVocAtColdestV]));
  const energyBatteries = parsed.energyBatteries.filter((entry) => !rowIsBlank([entry.batteryId, entry.nominalCapacityKwh, entry.usableFraction]));
  const energyChargers = parsed.energyChargers.filter((entry) => !rowIsBlank([entry.chargerId, entry.ratedKw]));
  const energySystem = (): ReturnType<typeof checkEnergySystemDraft> | null => {
    const supply = optionalOperandFrom(parsed.chargerSupplyKw, "Charger supply");
    const simultaneity = parsed.chargerSimultaneity.value.trim() === "" && parsed.chargerSimultaneity.sourceReference.trim() === "" ? undefined : fractionFrom(parsed.chargerSimultaneity, "Charger simultaneity", true);
    if (energyInverters.length === 0 && energyStrings.length === 0 && energyBatteries.length === 0 && energyChargers.length === 0 && supply === undefined && simultaneity === undefined) return null;
    if (energyInverters.length === 0 && (energyStrings.length > 0)) throw Error("Energy system: enter at least one inverter before listing strings.");
    return checkEnergySystemDraft({
      inverters: energyInverters.map((entry, index) => ({
        inverterId: requiredText(entry.inverterId, `Inverter ${index + 1} id`),
        maxDcInputV: operandFrom(entry.maxDcInputV, `Inverter ${index + 1} maximum DC voltage`),
        maxDcInputKw: operandFrom(entry.maxDcInputKw, `Inverter ${index + 1} maximum DC power`),
        acRatedKw: operandFrom(entry.acRatedKw, `Inverter ${index + 1} AC rating`),
      })),
      strings: energyStrings.map((entry, index) => ({
        stringId: requiredText(entry.stringId, `String ${index + 1} id`),
        inverterId: requiredText(entry.inverterId, `String ${index + 1} inverter`),
        modulesInSeries: seriesCountFrom(entry.modulesInSeries, `String ${index + 1} modules in series`),
        modulePowerW: operandFrom(entry.modulePowerW, `String ${index + 1} module power`),
        moduleVocAtColdestV: operandFrom(entry.moduleVocAtColdestV, `String ${index + 1} module voltage at the coldest temperature`),
      })),
      batteries: energyBatteries.map((entry, index) => ({
        batteryId: requiredText(entry.batteryId, `Battery ${index + 1} id`),
        nominalCapacityKwh: operandFrom(entry.nominalCapacityKwh, `Battery ${index + 1} nominal capacity`),
        usableFraction: fractionFrom(entry.usableFraction, `Battery ${index + 1} usable fraction`, true),
      })),
      chargers: energyChargers.map((entry, index) => ({
        chargerId: requiredText(entry.chargerId, `Charger ${index + 1} id`),
        ratedKw: operandFrom(entry.ratedKw, `Charger ${index + 1} rating`),
      })),
      ...(supply === undefined ? {} : { chargerSupplyKw: supply }),
      ...(simultaneity === undefined ? {} : { chargerSimultaneity: simultaneity }),
    });
  };
  const earthingCircuits = parsed.earthingCircuits.filter((entry) => !rowIsBlank([entry.circuitId, entry.conductorId, entry.protectiveConductorMm2, entry.requiredMinimumMm2]));
  const electrodes = parsed.electrodes.filter((entry) => !rowIsBlank([entry.electrodeId, entry.resistanceOhm, entry.limitOhm]));
  const earthingTestPoints = parsed.earthingTestPoints.filter((entry) => !rowIsBlank([entry.testPointId, entry.location, entry.conductorId, entry.expectedValue, entry.unit]));
  const requiredBonds = parsed.requiredBonds.filter((entry) => !rowIsBlank([entry.name]));
  const recordedBonds = parsed.recordedBonds.filter((entry) => !rowIsBlank([entry.name]));
  const earthing = (): ReturnType<typeof checkEarthingDraft> | null => {
    if (earthingCriteriaDocuments.length === 0 && earthingCircuits.length === 0 && electrodes.length === 0 && earthingTestPoints.length === 0 && requiredBonds.length === 0 && recordedBonds.length === 0) return null;
    return checkEarthingDraft({
      criteriaDocuments: earthingCriteriaDocuments.map((entry, index) => ({
        documentId: requiredText(entry.documentId, `Earthing criteria document ${index + 1} id`),
        title: requiredText(entry.title, `Earthing criteria document ${index + 1} title`),
        revision: requiredText(entry.revision, `Earthing criteria document ${index + 1} revision`),
        sourceReference: requiredText(entry.sourceReference, `Earthing criteria document ${index + 1} source reference`),
        reviewStatus: entry.reviewStatus,
        ...(entry.reviewerReference.trim() ? { reviewerReference: requiredText(entry.reviewerReference, `Earthing criteria document ${index + 1} reviewer reference`) } : {}),
        ...(entry.reviewedOn.trim() ? { reviewedOn: requiredText(entry.reviewedOn, `Earthing criteria document ${index + 1} review date`) } : {}),
      })),
      circuits: earthingCircuits.map((entry, index) => {
        const conductor = optionalOperandFrom(entry.protectiveConductorMm2, `Earthing circuit ${index + 1} protective conductor`);
        return {
          circuitId: requiredText(entry.circuitId, `Earthing circuit ${index + 1} id`),
          ...(entry.conductorId.trim() ? { conductorId: requiredText(entry.conductorId, `Earthing circuit ${index + 1} conductor id`) } : {}),
          ...(entry.criteriaDocumentId?.trim() ? { criteriaDocumentId: requiredText(entry.criteriaDocumentId, `Earthing circuit ${index + 1} criteria document`) } : {}),
          requiredMinimumMm2: operandFrom(entry.requiredMinimumMm2, `Earthing circuit ${index + 1} required minimum`),
          ...(conductor === undefined ? {} : { protectiveConductorMm2: conductor }),
        };
      }),
      testPoints: earthingTestPoints.map((entry, index) => ({
        testPointId: requiredText(entry.testPointId, `Test point ${index + 1} id`),
        location: requiredText(entry.location, `Test point ${index + 1} location`),
        conductorId: requiredText(entry.conductorId, `Test point ${index + 1} linked conductor`),
        ...(entry.criteriaDocumentId?.trim() ? { criteriaDocumentId: requiredText(entry.criteriaDocumentId, `Test point ${index + 1} criteria document`) } : {}),
        expectedValue: nonnegativeOperandFrom(entry.expectedValue, `Test point ${index + 1} expected value`),
        unit: requiredText(entry.unit, `Test point ${index + 1} unit`),
      })),
      electrodes: electrodes.map((entry, index) => ({
        electrodeId: requiredText(entry.electrodeId, `Electrode ${index + 1} id`),
        ...(entry.criteriaDocumentId?.trim() ? { criteriaDocumentId: requiredText(entry.criteriaDocumentId, `Electrode ${index + 1} criteria document`) } : {}),
        resistanceOhm: operandFrom(entry.resistanceOhm, `Electrode ${index + 1} resistance`),
        limitOhm: operandFrom(entry.limitOhm, `Electrode ${index + 1} limit`),
      })),
      requiredBonds: requiredBonds.map((entry, index) => requiredText(entry.name, `Required bond ${index + 1}`)),
      recordedBonds: recordedBonds.map((entry, index) => requiredText(entry.name, `Recorded bond ${index + 1}`)),
    });
  };
  const protection = (): ReturnType<typeof checkProtectionDraft> | null => {
    if (protectionCircuits.length === 0 && protectionDevices.length === 0 && parsed.protectionCurveTable === null) return null;
    if (protectionCircuits.length === 0) throw Error("Protection: enter at least one circuit before listing devices.");
    if (protectionDevices.length === 0) throw Error("Protection: enter at least one device.");
    const curveTable = parsed.protectionCurveTable === null ? undefined : {
      tableId: requiredText(parsed.protectionCurveTable.tableId, "Protection curve table id"),
      revision: requiredText(parsed.protectionCurveTable.revision, "Protection curve table revision"),
      sourceReference: requiredText(parsed.protectionCurveTable.sourceReference, "Protection curve table source reference"),
      deviceCurves: parsed.protectionCurveTable.deviceCurves.map((curve, curveIndex) => ({
        deviceId: requiredText(curve.deviceId, `Protection curve ${curveIndex + 1} device id`),
        points: curve.points.map((point, pointIndex) => ({
          faultCurrentKa: operandFrom(point.faultCurrentKa, `Protection curve ${curveIndex + 1} point ${pointIndex + 1} fault current`),
          tripTimeMs: operandFrom(point.tripTimeMs, `Protection curve ${curveIndex + 1} point ${pointIndex + 1} trip time`),
        })),
      })),
    };
    const faultAssumptionSet = parsed.protectionFaultAssumptionSet === null ? undefined : {
      setId: requiredText(parsed.protectionFaultAssumptionSet.setId, "Protection fault assumption set id"),
      revision: requiredText(parsed.protectionFaultAssumptionSet.revision, "Protection fault assumption set revision"),
      sourceReference: requiredText(parsed.protectionFaultAssumptionSet.sourceReference, "Protection fault assumption set source reference"),
    };
    return checkProtectionDraft({
      circuits: protectionCircuits.map((entry, index) => ({
        circuitId: requiredText(entry.circuitId, `Protection circuit ${index + 1} id`),
        designCurrentA: operandFrom(entry.designCurrentA, `Protection circuit ${index + 1} design current`),
        cableCapacityA: operandFrom(entry.cableCapacityA, `Protection circuit ${index + 1} cable capacity`),
        prospectiveFaultKa: operandFrom(entry.prospectiveFaultKa, `Protection circuit ${index + 1} fault level`),
      })),
      devices: protectionDevices.map((entry, index) => {
        const upstream = entry.upstreamDeviceId.trim();
        return {
          deviceId: requiredText(entry.deviceId, `Protection device ${index + 1} id`),
          circuitId: requiredText(entry.circuitId, `Protection device ${index + 1} circuit`),
          ...(upstream === "" ? {} : { upstreamDeviceId: upstream }),
          ratingA: operandFrom(entry.ratingA, `Protection device ${index + 1} rating`),
          breakingCapacityKa: operandFrom(entry.breakingCapacityKa, `Protection device ${index + 1} breaking capacity`),
        };
      }),
      ...(curveTable === undefined ? {} : { curveTable }),
      ...(faultAssumptionSet === undefined ? {} : { faultAssumptionSet }),
    });
  };
  const lighting = (): ReturnType<typeof checkLightingDraft> | null => {
    if (rooms.length === 0 && fixtureTypes.length === 0) return null;
    if (fixtureTypes.length === 0) throw Error("Lighting: enter at least one fixture type before listing rooms.");
    if (rooms.length === 0) throw Error("Lighting: enter at least one room.");
    return checkLightingDraft({
      ...(parsed.fixtureTable === null ? {} : { fixtureTable: {
        tableId: requiredText(parsed.fixtureTable.tableId, "Lighting fixture table id"),
        revision: requiredText(parsed.fixtureTable.revision, "Lighting fixture table revision"),
        sourceReference: requiredText(parsed.fixtureTable.sourceReference, "Lighting fixture table source"),
      } }),
      fixtureTypes: fixtureTypes.map((type, index) => ({
        fixtureTypeId: requiredText(type.fixtureTypeId, `Fixture type ${index + 1} id`),
        luminousFluxLm: wholeOperandFrom(type.luminousFluxLm, `Fixture type ${index + 1} light output (lumens)`),
      })),
      rooms: rooms.map((room, index) => {
        const uf = optionalLimitedOperandFrom(room.utilisationFactor, `Room ${index + 1} utilisation factor`, 3);
        const mf = optionalLimitedOperandFrom(room.maintenanceFactor, `Room ${index + 1} maintenance factor`, 3);
        const measuredAverageLux = optionalNonnegativeWholeOperandFrom(room.measuredAverageLux, `Room ${index + 1} measured average (lux)`);
        const referenceToleranceLux = optionalNonnegativeWholeOperandFrom(room.referenceToleranceLux, `Room ${index + 1} reference tolerance (lux)`);
        if ((measuredAverageLux === undefined) !== (referenceToleranceLux === undefined)) {
          throw Error(`Room ${index + 1}: enter both the measured average and its reference tolerance, or leave both blank.`);
        }
        return {
          roomId: requiredText(room.roomId, `Room ${index + 1} id`),
          areaM2: limitedOperandFrom(room.areaM2, `Room ${index + 1} area (m2)`, 2),
          targetLux: wholeOperandFrom(room.targetLux, `Room ${index + 1} target (lux)`),
          fixtureTypeId: requiredText(room.fixtureTypeId, `Room ${index + 1} fixture type`),
          fixtureCount: countFrom(room.fixtureCount, `Room ${index + 1} number of fixtures`),
          ...(uf === undefined ? {} : { utilisationFactor: uf }),
          ...(mf === undefined ? {} : { maintenanceFactor: mf }),
          ...(measuredAverageLux === undefined ? {} : { measuredAverageLux }),
          ...(referenceToleranceLux === undefined ? {} : { referenceToleranceLux }),
        };
      }),
    });
  };
  return {
    voltageDrop: voltageRuns.length === 0 ? null : calculateVoltageDropDraft({
      runs: voltageRuns.map(({ run, displayIndex }) => ({
        circuitId: requiredText(run.circuitId, `Run ${displayIndex + 1} circuit`),
        nominalVoltageV: operandFrom(run.nominalVoltageV, `Run ${displayIndex + 1} nominal voltage`),
        loadCurrentA: operandFrom(run.loadCurrentA, `Run ${displayIndex + 1} load current`),
        routeLengthM: operandFrom(run.routeLengthM, `Run ${displayIndex + 1} route length`),
        cableMvPerAmpM: operandFrom(run.cableMvPerAmpM, `Run ${displayIndex + 1} cable mV/A.m`),
        maxDropPercent: operandFrom(run.maxDropPercent, `Run ${displayIndex + 1} allowed drop`),
        supplyPath: supplyPathForCircuit(run.circuitId, loads, boardFeeds),
      })),
    }),
    loadSchedule: loads.length === 0 ? null : calculateLoadScheduleDraft({
      loads: loads.map((load, index) => {
        const diversity = optionalDiversityFactorFrom(load.diversityFactor, "Load " + (index + 1) + " diversity factor");
        return {
          circuitId: requiredText(load.circuitId, "Load " + (index + 1) + " circuit"),
          boardId: requiredText(load.boardId, "Load " + (index + 1) + " board"),
          phase: load.phase,
          connectedKw: operandFrom(load.connectedKw, "Load " + (index + 1) + " connected load"),
          ...(diversity === undefined ? {} : { diversityFactor: diversity }),
        };
      }),
      phaseBalanceThresholds: boards.flatMap((board, index) => {
        const thresholdPercent = optionalPhaseThresholdFrom(board.phaseBalanceThreshold, `Board ${index + 1} phase-balance threshold`);
        return thresholdPercent === undefined ? [] : [{ boardId: requiredText(board.boardId, `Board ${index + 1} id`), thresholdPercent }];
      }),
      wayAssignments: assignments.map((entry, index) => ({
        boardId: requiredText(entry.boardId, `Way ${index + 1} board`),
        circuitId: requiredText(entry.circuitId, `Way ${index + 1} circuit`),
        wayNumber: wholeNumber(entry.wayNumber, `Way ${index + 1} number`),
        phase: entry.phase,
      })),
      boardFeeds,
    }),
    boardSchedule: boards.length === 0 ? (assignments.length === 0 ? null : (() => { throw Error("Board schedule: enter at least one board before listing circuit ways."); })()) : checkBoardSchedule({
      boards: boards.map((board, index) => ({
        boardId: requiredText(board.boardId, `Board ${index + 1} id`),
        totalWays: wholeNumber(board.totalWays, `Board ${index + 1} total ways`),
        sourceReference: (() => {
          const reference = board.sourceReference.trim();
          if (reference === "") throw Error(`Board ${index + 1}: enter the source reference for the way count.`);
          return reference;
        })(),
      })),
      assignments: assignments.map((entry, index) => {
        const equipmentRatingA = optionalOperandFrom(entry.equipmentRatingA, "Way " + (index + 1) + " equipment rating");
        return {
          boardId: requiredText(entry.boardId, `Way ${index + 1} board`),
          circuitId: requiredText(entry.circuitId, `Way ${index + 1} circuit`),
          wayNumber: wholeNumber(entry.wayNumber, "Way " + (index + 1) + " number"),
          phase: entry.phase,
          deviceId: entry.deviceId.trim(),
          ...(equipmentRatingA === undefined ? {} : { equipmentRatingA }),
          equipmentRevision: entry.equipmentRevision.trim(),
          sourceReference: entry.sourceReference.trim(),
        };
      }),
    }),
    controlsIo: controlsIoEntries.length === 0 ? null : checkControlsIoSchedule({ entries: controlsIoEntries }),
    telecom: telecomHasInput ? checkTelecomSchedule({
      ports: telecomPorts,
      fibres: telecomFibres,
      splices: telecomSplices,
      lossDbPerKm: parsed.telecomLossDbPerKm,
      lossDbPerSplice: parsed.telecomLossDbPerSplice,
    }) : null,
    instrumentationLoop: instrumentationHasInput ? checkInstrumentationLoopSchedule({
      tags: instrumentationTags,
      loops: instrumentationLoops,
      documentReferences: instrumentationDocumentReferences,
    }) : null,
    security: securityHasInput ? checkSecurityCoverage({
      entries: securityCoverageEntries,
      restrictedCredentialRecordExistsElsewhere: parsed.restrictedCredentialRecordExistsElsewhere,
    }) : null,
    lighting: lighting(),
    protection: protection(),
    earthing: earthing(),
    testHandover: testHandover(),
    energySystem: energySystem(),
    containment: containment(planRoutes),
    circuitIdentity: circuitIdentity(),
    singleLineDiagram: identityCircuitRows.length === 0 ? null : buildElectricalSingleLineDiagram({
      circuits: identityCircuitRows.map(entry => ({
        circuitId: entry.circuitId.trim(),
        boardId: entry.boardId.trim(),
        description: entry.description.trim(),
        sourceReference: entry.sourceReference.trim(),
      })),
      boards: boards.map((board, index) => ({
        boardId: requiredText(board.boardId, `Board ${index + 1} id`),
        totalWays: wholeNumber(board.totalWays, `Board ${index + 1} total ways`),
        sourceReference: board.sourceReference.trim(),
        feedType: board.feedType,
        feedFromBoardId: board.feedFromBoardId.trim(),
      })),
      assignments: assignments.map((entry, index) => ({
        boardId: requiredText(entry.boardId, `Way ${index + 1} board`),
        circuitId: requiredText(entry.circuitId, `Way ${index + 1} circuit`),
        wayNumber: wholeNumber(entry.wayNumber, `Way ${index + 1} number`),
        phase: entry.phase,
        sourceReference: entry.sourceReference.trim(),
      })),
      loads: loads.map((load, index) => ({
        circuitId: requiredText(load.circuitId, `Load ${index + 1} circuit`),
        boardId: requiredText(load.boardId, `Load ${index + 1} board`),
        connectedKw: operandFrom(load.connectedKw, `Load ${index + 1} connected load`).value,
        phase: load.phase,
        sourceReference: load.connectedKw.sourceReference.trim(),
      })),
    }),
    // The load schedule says which board owns each circuit; the board schedule says which ways they sit on. Both are
    // already entered above, so this compares them and asks for nothing new.
    circuitBoardJoin: loads.length === 0 || assignments.length === 0 ? null : joinCircuitsToBoards({
      circuits: loads.map((load, index) => ({ id: requiredText(load.circuitId, "Load " + (index + 1) + " circuit"), boardId: requiredText(load.boardId, "Load " + (index + 1) + " board"), phase: load.phase })),
      assignments: assignments.map((entry, index) => ({
        boardId: requiredText(entry.boardId, `Way ${index + 1} board`),
        circuitId: requiredText(entry.circuitId, `Way ${index + 1} circuit`),
        wayNumber: wholeNumber(entry.wayNumber, "Way " + (index + 1) + " number"),
        phase: entry.phase,
      })),
    }),
  };
}

/** The same calculation for a screen: never throws, and turns a schema refusal into one plain sentence. */
export function evaluateElectricalForm(form: ElectricalForm, planRoutes?: ContainmentPlanRouteState): { result: ElectricalFormResult | null; error: string } {
  try {
    return { result: calculateElectricalForm(form, planRoutes), error: "" };
  } catch (failure) {
    if (failure instanceof ZodError) {
      const first = failure.issues[0];
      return { result: null, error: first ? `${first.path.join(" ") || "Input"}: ${first.message}` : "The worksheet could not be calculated." };
    }
    return { result: null, error: failure instanceof Error ? failure.message : "The worksheet could not be calculated." };
  }
}
