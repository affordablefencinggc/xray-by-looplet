import { ArchitectPreparationRejected, preparationReceipt } from './actionOutcome.ts';
import { isAssistantEditTool } from './skills.ts';
import { loadArchitectSyncPreferred } from '../architect/architectIdb.ts';
import { WORKFLOWS, WORKFLOW_VERSION, workflowNames, workflowSelectionSchema } from './workflowRouting.ts';
import { z } from "zod";
import { readAttachment } from './readAttachment.ts';
import { getAssistantFile, listAssistantFiles } from './attachmentFiles.ts';
import { readSourceGeometry, sourceGeometryArgs } from './sourceGeometry.ts';
import { searchStandardsLibrary, standardsOriginalUrl } from './standardsLibrary.ts';
import { prepareSourceRoom, sourceRoomOverlay, sourceRoomSchema } from './sourceRoom.ts';
import type { FencingJob } from "../domain.ts";
import type { Pane } from "../store.ts";
import { ARCHITECT_BATCH_LIMIT, architectDrawSchema, architectReadSchema, architectRevisionSchema, hasArchitectController, requestArchitectTool } from "./architectBridge.ts";
import { draftsmanControlSchema, draftsmanMcpActions, draftsmanMcpSchema, hasDraftsmanController, requestDraftsmanTool, type DraftsmanAction, type DraftsmanScopeExpectation } from "./draftsmanBridge.ts";
import {
  hasPresentController,
  presentModeControlSchema,
  requestPresentModeControl,
  requestStreetEffectsControl,
  streetEffectsControlSchema,
  type PresentScopeExpectation,
} from "../presentControllerBridge.ts";
import { DESIGNED_SCENE_ENTRY, WORKBENCH_STRUCTURE, loadCatalogScene, sourceBuildingQuerySchema, summariseSourceBuilding, type SourceBuildingQuery } from "./workbenchStructure.ts";
import { isFeatureless } from "../canvasBlank.ts";
import type { SourceBuilding } from "../sourceBuilding.ts";
import { isDesignedBuildingCurrent, type DesignedBuildingScope } from "../designedBuildingScope.ts";
import { applySheetAction, backupSchema, describePriceBooks, describeSourceSheets, describeTakeoffEvidence, sheetActionSchema, sheetReadSchema, takeoffReadSchema } from "./workbenchTools.ts";
import { sheetLifecycleStorageKey, sheetSourceIdentity } from "../sheetLifecycle.ts";
import { architectEditSchema } from "./architectBridge.ts";
import { designSections, inspectDesign, inspectionFields } from "./designInspection.ts";
import { calibrateSheet, calibrateSheetSchema, removeTrace, removeTraceSchema, reviewTakeoffItem, reviewTakeoffItemSchema, traceRun, traceRunSchema, type TakeoffPort } from "./takeoffTools.ts";
import { browserPriceImportDeps, importPriceBook, notifyPriceBooksChanged, priceImportInputSchema, type PriceImportDeps } from "./priceImportTool.ts";
import { browserDownload, describeExportReceipt, exportDesign, exportDesignSchema, exportFormats, type ExportDeliveryDeps } from "./exportTools.ts";
import { RENDER_TOOL_DESCRIPTION, RENDER_TOOL_INPUT_SCHEMA, RENDER_TOOL_NAME, requestRender } from "./renderTool.ts";
import { generatePlanTrace, getLastPlanTrace } from "../planTrace.ts";
import { lockedTraceScales } from "../planTraceGate.ts";
import {
  extractPdfCeilingHeightMm,
  extractPdfSheetRoomLabels,
  planTraceToArchitectOperations,
  verifyPlanTraceDesignQuality,
} from "./planTraceToDesign.ts";
import { rooms as detectDesignRooms } from "../architect/geometry.ts";
import type { ArchitectProject } from "../architect/model.ts";
import { checkServicePoints } from "../architect/servicePoints.ts";
import { seedFromDesignServices, seedMultiStoreyBatch, seedMultiTradeStarter } from "../architect/servicePointSeeds.ts";
import { requestServiceBatch, requestServiceRouting, routingSpecSchema, type RoutingSpec } from "../architect/serviceRouting.ts";
import { createBatchServiceStudy, createServiceStudy, serviceStudyCurrent, type SavedStudy } from "../architect/serviceStudy.ts";
import { persistRouteChange } from "../architect/serviceCommit.ts";
import { generateParametricTower, parametricTowerSpecSchema } from "../architect/parametricTower.ts";
import { autoSizeFailingStructuralMembers, runStructuralAnalysis } from "../architect/structuralSolver.ts";
import { runEgressAndAccessAudit } from "../architect/egressAndAccessSolver.ts";
import { runMepPhysicsSizing, verticalRisersToStudyRoutes } from "../architect/mepPhysicsSolver.ts";
import { compareAiqsCostPlans, runAiqsCostPlan } from "../architect/aiqsCostEngine.ts";
import { XRAY_ENGINEERING_PLAYBOOK, XRAY_MCP_CATALOG_VERSION, useMcpGovernance } from "./mcpGovernance.ts";
import { claimStep, closeRun, completeStep, getRunState, startRun } from "./mcpRunRecord.ts";
import { readBrowserPriceBooks, type PriceBookSession } from "../pricing/priceBooks.ts";
import type { BackupSummary } from "../projectBackupStorage.ts";
import { displayProjectName } from "../projectIdentity.ts";
import { listWorkPackets, readWorkEvents } from "./workPacketStore.ts";
import * as roofDraftTool from '../industries/roofing/assistantTool.ts';
import * as ductDraftTool from '../industries/hvac/assistantTool.ts';
import * as roofSheetTool from '../industries/roofing/sheetCoverageTool.ts';
import * as ductWrapTool from '../industries/hvac/ductWrapTool.ts';
import * as quantityDraftTool from '../industries/quantity-surveying/assistantTool.ts';
import * as plumbingDraftTool from '../industries/plumbing/assistantTool.ts';
import {
  addPricedLineToolSchema,
  addProjectMemoryNoteToolSchema,
  createBcfIssueToolSchema,
  executeAddPricedLine,
  executeAddProjectMemoryNote,
  executeCreateBcfIssue,
  executeUpdateScopeChecklist,
  executeUpdateSiteSurvey,
  updateScopeChecklistToolSchema,
  updateSiteSurveySchema,
} from "./formTools.ts";
import { getToolContract } from "./toolRegistry.ts";
import { evaluateProjectGates } from "./gateEngine.ts";
import { ACTIVE_TOOL_STAGES, evaluateStageTransition, type ActiveToolStage } from "./stageRouter.ts";

export type AppToolResult = { content: Array<{ type: "text"; text: string } | { type: "image"; data: string; mimeType: string }>; isError?: boolean; _meta?: Record<string, unknown> };
export type AppTool = { name: string; description: string; inputSchema: { type: "object"; [key: string]: unknown }; execute(args: unknown): Promise<AppToolResult> };
export const APP_PANES = ["overview", "sheets", "measure", "sketch", "components", "model", "render", "review", "cost", "proof"] as const;
type AppState = {
  activePlanBinary?: import('../documentContract.ts').PlanBinary | null;
  activePlanProjectId?: string | null;
  assetReadiness?: { document: { state: string; message: string | null }; photos: Record<string, unknown> };
  job: Pick<FencingJob, "id" | "name" | "revision" | "documents" | "activeDocumentId" | "annotations" | "runs" | "gates" | "calibrations" | "photos">;
  pane: Pane; sheet: number; hydrationStatus: string; persistenceHydrated: boolean; persistenceRecoveryBlocked: boolean;
  persistenceError: string | null; lastSavedJobRevision: number | null;
  pending?: unknown[]; calibrationCapture?: { points: unknown[] } | null;
  setPane(pane: Pane): void; saveCurrentProject(): { ok: boolean; error: string | null };
};
export type AppToolPort = {
  getState(): AppState | Promise<AppState>;
  architect(action: "read" | "draw" | "undo" | "edit" | "replace", args: unknown): Promise<unknown>;
  architectAvailable(): boolean;
  capture(target: "architect" | "source-building"): Promise<AppToolResult>;
  ensureViewer?(target: "architect" | "source-building", expectedJobId: string): Promise<void>;
  openArchitectWorkspace?(expectedJobId: string): Promise<void>;
  draftsman?(scope: DraftsmanScopeExpectation, action: DraftsmanAction, args?: unknown): Promise<unknown>;
  draftsmanAvailable?(scope: DraftsmanScopeExpectation): boolean;
  presentModeAvailable?(scope: PresentScopeExpectation): boolean;
  setPresentMode?(scope: PresentScopeExpectation, args: unknown): Promise<unknown>;
  setStreetEffects?(scope: PresentScopeExpectation, args: unknown): Promise<unknown>;
  sourceBuilding?(query: SourceBuildingQuery): Promise<unknown>;
  /** Saved sidecar storage shared with the Sheets pane (browser localStorage). */
  storage?: Pick<Storage, "getItem" | "setItem">;
  sheetChanged?(storageKey: string): void;
  priceBooks?(jobId: string): PriceBookSession;
  backup?(name: string): Promise<BackupSummary>;
  /** Synchronous studio-store snapshot for the Measure pane sequences (calibrate, trace, review, remove). */
  takeoff?: TakeoffPort;
  priceImport?: PriceImportDeps;
  priceBooksChanged?(storageKey: string): void;
  /** Export delivery; the browser default hands bytes to an anchor download. */
  exportDelivery?: ExportDeliveryDeps;
  /** Model mode: mounts a designed scene in the Model viewer (null returns it to the catalog). Session state only; never written to the project. */
  mountDesignedModel?(scene: SourceBuilding | null, expectedScope?: DesignedBuildingScope): void | Promise<void>;
  setModelDisplay?(expectedJobId: string, designRevision: number, mode: "solid" | "wireframe", sceneSha256: string): Promise<void>;
  /** Optional progressive stage router hooks wired by the MCP session. */
  getStage?(): ActiveToolStage;
  setStage?(stage: ActiveToolStage): Promise<void> | void;
  /** Optional override for live Python A* MEP service routing (defaults to requestServiceRouting). */
  runServiceRouting?: typeof requestServiceRouting;
  /** Optional override for live multi-storey Python A* MEP batch routing (defaults to requestServiceBatch). */
  runServiceBatch?: typeof requestServiceBatch;
  /** Persists a validated SavedStudy into the active project's serviceBook so 3D pipes/risers appear live. */
  saveServiceStudy?: (project: ArchitectProject, study: SavedStudy) => Promise<boolean> | boolean;
  /** Optional override for resolving an attached PDF from project storage when no source PDF is open. */
  resolveAttachedPdf?: (jobId: string, fileId?: string) => Promise<import('../documentContract.ts').PlanBinary | null>;
};
const idSchema = z.string().min(1).max(100);
const emptySchema = z.object({}).strict();
const navigationSchema = z.object({ expectedJobId: idSchema, pane: z.enum(APP_PANES) }).strict();
const captureSchema = z.object({ expectedJobId: idSchema, target: z.enum(["architect", "source-building"]) }).strict();
const designedModelSchema = z.object({ expectedJobId: idSchema, expectedRevision: z.number().int().positive().optional(), displayMode: z.enum(["solid", "wireframe"]).optional() }).strict();
const text = (value: unknown): AppToolResult => ({ content: [{ type: "text", text: JSON.stringify(value) }] });
const objectSchema = (properties: Record<string, unknown>, required = Object.keys(properties)): AppTool["inputSchema"] => ({ type: "object", properties, required, additionalProperties: false });
const id = { type: "string", minLength: 1, maxLength: 100 }, num = { type: "number", minimum: -1e6, maximum: 1e6 }, positive = { type: "number", exclusiveMinimum: 0, maximum: 1e6 };
function ensureFormPane(state: AppState, toolName: string): void {
  const contract = getToolContract(toolName);
  if (!contract?.autoOpenPaneOnWrite || !contract.pane) return;
  if (state.pane === contract.pane) return;
  if (state.pending?.length || state.calibrationCapture) return;
  state.setPane(contract.pane);
}

function activeDraftsmanScope(state: AppState): DraftsmanScopeExpectation {
  const source = state.activePlanProjectId === state.job.id ? state.activePlanBinary : null;
  return {
    projectId: state.job.id,
    documentId: state.job.activeDocumentId,
    sourceSha256: source?.sha256 ?? null,
  };
}
const point = { type: "array", items: num, minItems: 2, maxItems: 2 };
const bound = { expectedJobId: id, expectedRevision: { type: "integer", minimum: 1 } };
const ref = { type: "string", minLength: 1, maxLength: 80 };
const glassStyleSchema = { enum: ["coastal-smoked", "crystal-low-iron", "sky-mirror", "warm-bronze", "twilight-glow"] };
const frameFinishSchema = { enum: ["monument-black", "brushed-bronze", "gunmetal", "spotted-gum", "surfmist-white"] };
const privacyScreenSchema = { enum: ["none", "vertical-black-battens", "vertical-timber-battens"] };
const doorOpeningTypeSchema = { enum: ["hinged", "double", "sliding", "stacker", "cavity-slider", "bifold", "garage-sectional", "cased-opening"], description: "Door mechanism. Use garage-sectional for garage doors, stacker/sliding/bifold/double for wide openings (>1200 mm) so single-leaf hinge warnings never trigger." };
const windowOpeningTypeSchema = { enum: ["sliding-window", "awning", "casement", "fixed", "louvre", "bifold-window"] };
const columnShapeSchema = { enum: ["square", "round", "steel-shs", "steel-uc"] };
const balustradeStyleSchema = { enum: ["glass", "baluster", "wire", "solid"] };
const skylightKindSchema = { enum: ["skylight-pitched", "skylight-flat", "roof-window", "sunroof-louvre"] };
const footingKindSchema = { enum: ["pad-footing", "pier-footing", "strip-footing", "edge-beam"] };
const trussKindSchema = { enum: ["fink", "king-post", "scissor", "skillion", "hip-jack"] };
const servicePointTypeSchema = { enum: ["downpipe", "stormwater-outlet", "garden-tap", "meter-box", "switchboard", "nbn", "gas-meter", "hot-water-unit", "ac-condenser", "solar-inverter", "rainwater-tank"] };
const opening = {
  ref, wallRef: id,
  offsetMm: { ...num, description: "Distance in mm from wall start point a to the OPENING CENTRE along the wall (same as manual placement: spans offsetMm - widthMm/2 to offsetMm + widthMm/2). To centre on a wall, pass centered: true or offsetMm = wallLength / 2." },
  centerOffsetMm: { ...num, description: "Distance in mm from wall start point a to the OPENING CENTRE (alias for offsetMm)." },
  startEdgeOffsetMm: { ...num, description: "Optional distance in mm from wall start point a to the OPENING START EDGE (automatically converts to centre = startEdgeOffsetMm + widthMm/2)." },
  centered: { type: "boolean", description: "Set true to centre this opening dead-middle on its host wall (centre = wallLength / 2)." },
  widthMm: positive, heightMm: positive,
  tag: { type: "string", minLength: 1, maxLength: 30 },
  typeMark: { type: "string", minLength: 1, maxLength: 30 },
  panelCount: { type: "integer", minimum: 0, maximum: 12 },
  glazed: { type: "boolean" },
  hinge: { enum: ["left", "right"] }, swing: { enum: ["in", "out"] },
  glassStyle: glassStyleSchema, frameFinish: frameFinishSchema, privacyScreen: privacyScreenSchema,
};
const name = { type: "string", minLength: 1, maxLength: 120 };
const polygon = { type: "array", items: point, minItems: 3, maxItems: 200 };
const sheetIndex = { type: "integer", minimum: 0, maximum: 9999 };
const sourcePoint = { type: "object", properties: { x: { type: "number" }, y: { type: "number" } }, required: ["x", "y"], additionalProperties: false };
const pitchDeg = { type: "number", minimum: 0, maximum: 89.9 }, eavesMm = { type: "number", minimum: 0, maximum: 3000 };
const gableEdges = { type: "array", items: { type: "integer", minimum: 0, maximum: 199 }, maxItems: 200 };
const wallPresetSchema = { enum: ["curtain-wall", "curtain-wall-150", "glass", "concrete", "concrete-200", "blockwork", "blockwork-140", "timber", "timber-stud-90", "timber-stud-70", "brick", "brick-veneer-260", "double-brick-230", "single-brick-110"] };
const operations = {
  type: "array", minItems: 1, maxItems: ARCHITECT_BATCH_LIMIT, items: { oneOf: [
    objectSchema({ kind: { const: "wall" }, ref, levelId: id, a: point, b: point, heightMm: positive, thicknessMm: positive, bulgeMm: { type: "number", minimum: -50000, maximum: 50000 }, name, templateWallId: id, wallPreset: wallPresetSchema, facade: wallPresetSchema, attachTopToRoof: { type: "boolean" } }, ["kind", "levelId", "a", "b"]),
    objectSchema({ kind: { const: "door" }, ...opening, openingType: doorOpeningTypeSchema }, ["kind", "wallRef", "widthMm", "heightMm", "tag", "hinge", "swing"]),
    objectSchema({ kind: { const: "window" }, ...opening, openingType: windowOpeningTypeSchema, sillMm: { type: "number", minimum: 0, maximum: 1e6 } }, ["kind", "wallRef", "widthMm", "heightMm", "sillMm", "tag", "hinge", "swing"]),
    objectSchema({ kind: { const: "line" }, ref, levelId: id, a: point, b: point }, ["kind", "levelId", "a", "b"]),
    objectSchema({ kind: { const: "room" }, ref, levelId: id, point, name: { type: "string", minLength: 1, maxLength: 100 } }, ["kind", "levelId", "point", "name"]),
    objectSchema({ kind: { const: "level" }, ref, name: { type: "string", minLength: 1, maxLength: 100 }, elevationMm: num, heightMm: positive }, ["kind", "name", "elevationMm", "heightMm"]),
    objectSchema({ kind: { const: "slab" }, ref, levelId: id, points: polygon, thicknessMm: positive, offsetMm: num, name, material: { type: "string", maxLength: 100 } }, ["kind", "levelId", "points", "thicknessMm"]),
    objectSchema({ kind: { const: "stair" }, ref, levelId: id, toLevelId: id, origin: point, widthMm: positive, lengthMm: positive, angleDeg: num, cutUpperSlab: { type: "boolean" }, layout: { enum: ["straight", "L", "U"] }, stairKind: { enum: ["standard", "fire-isolated", "scissor-fire", "external-egress"] }, fireRating: { type: "string", maxLength: 40 }, enclosureWallThicknessMm: positive, doorSide: { enum: ["south", "north", "east", "west"] }, name }, ["kind", "levelId", "toLevelId", "origin", "widthMm", "lengthMm"]),
    objectSchema({ kind: { const: "fire-stair-core" }, ref, levelId: id, toLevelId: id, origin: point, widthMm: positive, lengthMm: positive, angleDeg: num, stairKind: { enum: ["fire-isolated", "scissor-fire"] }, fireRating: { type: "string", maxLength: 40 }, enclosureWallThicknessMm: positive, doorSide: { enum: ["south", "north", "east", "west"] }, cutUpperSlab: { type: "boolean" }, name }, ["kind", "levelId", "origin"]),
    objectSchema({ kind: { const: "elevator" }, ref, levelId: id, toLevelId: id, center: point, elevatorKind: { enum: ["passenger", "fire-fighter", "goods", "stretcher"] }, shaftWidthMm: positive, shaftDepthMm: positive, angleDeg: num, wallThicknessMm: positive, doorSide: { enum: ["south", "north", "east", "west"] }, doorWidthMm: positive, doorHeightMm: positive, pitDepthMm: { type: "number", minimum: 0, maximum: 10000 }, overrunMm: { type: "number", minimum: 0, maximum: 15000 }, fireRating: { type: "string", maxLength: 40 }, carLevelIndex: { type: "integer", minimum: 0, maximum: 250 }, cutSlabs: { type: "boolean" }, tag: { type: "string", minLength: 1, maxLength: 32 }, name }, ["kind", "levelId", "center"]),
    objectSchema({ kind: { const: "column" }, ref, levelId: id, center: point, shape: columnShapeSchema, widthMm: positive, depthMm: positive, heightMm: positive, material: { type: "string", maxLength: 100 }, name }, ["kind", "levelId", "center"]),
    objectSchema({ kind: { const: "beam" }, ref, levelId: id, a: point, b: point, elevationMm: num, widthMm: positive, depthMm: positive, material: { type: "string", maxLength: 100 }, name }, ["kind", "levelId", "a", "b"]),
    objectSchema({ kind: { const: "balustrade" }, ref, levelId: id, a: point, b: point, heightMm: positive, style: balustradeStyleSchema, offsetMm: num, name }, ["kind", "levelId", "a", "b"]),
    objectSchema({ kind: { const: "skylight" }, ref, levelId: id, roofRef: id, center: point, widthMm: positive, lengthMm: positive, skylightKind: skylightKindSchema, angleDeg: num, operable: { type: "boolean" }, tag: { type: "string", minLength: 1, maxLength: 30 } }, ["kind", "levelId", "center", "widthMm", "lengthMm"]),
    objectSchema({ kind: { const: "footing" }, ref, levelId: id, footingKind: footingKindSchema, center: point, shape: { enum: ["round", "square"] }, a: point, b: point, widthMm: positive, depthMm: positive, heightMm: positive, tag: { type: "string", minLength: 1, maxLength: 30 }, concreteGrade: { type: "string", maxLength: 60 }, reinforcement: { type: "string", maxLength: 120 }, notes: { type: "string", maxLength: 400 }, name }, ["kind", "levelId", "footingKind", "widthMm", "depthMm", "heightMm"]),
    objectSchema({ kind: { const: "truss" }, ref, levelId: id, trussKind: trussKindSchema, a: point, b: point, pitchDeg: { type: "number", minimum: 1, maximum: 60 }, overhangMm: { type: "number", minimum: 0, maximum: 5000 }, spacingMm: positive, elevationMm: num, tag: { type: "string", minLength: 1, maxLength: 30 }, material: { type: "string", maxLength: 120 }, notes: { type: "string", maxLength: 400 }, name }, ["kind", "levelId", "a", "b"]),
    objectSchema({ kind: { const: "service-point" }, ref, levelId: id, serviceType: servicePointTypeSchema, hostKind: { enum: ["wall", "roof-edge", "free"] }, hostRef: id, edgeIndex: { type: "integer", minimum: 0, maximum: 200 }, offsetMm: { type: "number", minimum: 0, maximum: 1e6 }, heightMm: { type: "number", minimum: 0, maximum: 1e6 }, point, side: { enum: ["outside", "inside"] }, tag: { type: "string", minLength: 1, maxLength: 30 }, sizeSpec: { type: "string", maxLength: 120 }, supplierReference: { type: "string", maxLength: 160 }, notes: { type: "string", maxLength: 400 }, name }, ["kind", "levelId", "serviceType"]),
    objectSchema({ kind: { const: "roof" }, ref, levelId: id, points: polygon, offsetMm: num, eavesMm, pitchDeg, gableEdges, name }, ["kind", "levelId", "points"]),
    objectSchema({ kind: { const: "footprint" }, levelId: id, points: polygon, heightMm: positive, name, templateWallId: id, wallPreset: wallPresetSchema, facade: wallPresetSchema }, ["kind", "levelId", "points"]),
    objectSchema({ kind: { const: "extrude" }, points: polygon, storeys: { type: "integer", minimum: 1, maximum: 100 }, storeyHeightMm: positive, baseLevelId: id, levelNamePrefix: { type: "string", minLength: 1, maxLength: 60 }, slabs: { type: "boolean" }, wallPreset: wallPresetSchema, facade: wallPresetSchema,
      roof: { oneOf: [{ const: false }, objectSchema({ pitchDeg, eavesMm, gableEdges }, [])] } }, ["kind", "points", "storeys"]),
  ] },
};
const editOperations = {
  type: "array", minItems: 1, maxItems: ARCHITECT_BATCH_LIMIT, items: { oneOf: [
    objectSchema({ kind: { const: "set-opening-disposition" }, id, disposition: { anyOf: [
      objectSchema({ kind: { enum: ["retain-void", "infill"] }, reference: { type: "string", minLength: 1, maxLength: 500 } }),
      objectSchema({ kind: { const: "partial-infill" }, reference: { type: "string", minLength: 1, maxLength: 500 }, remainingVoid: objectSchema({ offset: num, width: positive, height: positive, sill: { type: "number", minimum: 0, maximum: 1e6 } }, ["offset", "width", "height", "sill"]) }, ["kind", "reference", "remainingVoid"]),
      { type: "null" },
    ] } }),
    objectSchema({ kind: { const: "set-lifecycle" }, id, lifecycle: { anyOf: [
      objectSchema({ status: { enum: ["existing", "new", "demolished", "repaired"] }, reference: { type: "string", minLength: 1, maxLength: 500 } }),
      { type: "null" },
    ] } }, ["kind", "id", "lifecycle"]),
    objectSchema({ kind: { const: "set-wall-repair-basis" }, id, basis: { anyOf: [
      objectSchema({ heightMm: positive, reference: { type: "string", minLength: 1, maxLength: 500 } }), { type: "null" },
    ] } }),
    objectSchema({ kind: { const: "remove" }, id }, ["kind", "id"]),
    objectSchema({ kind: { const: "move-wall" }, id, a: point, b: point }, ["kind", "id"]),
    objectSchema({ kind: { const: "move-service-point" }, id, hostKind: { enum: ["wall", "roof-edge", "free"] }, hostId: id, hostRef: id, edgeIndex: { type: "integer", minimum: 0, maximum: 200 }, offsetMm: { type: "number", minimum: 0, maximum: 1e6 }, heightMm: { type: "number", minimum: 0, maximum: 1e6 }, point, side: { enum: ["outside", "inside"] }, name, notes: { type: "string", maxLength: 400 } }, ["kind", "id"]),
    objectSchema({ kind: { const: "set-wall" }, id, name, heightMm: positive, bulgeMm: { anyOf: [{ type: "number", minimum: -50000, maximum: 50000 }, { type: "null" }] }, templateWallId: id, wallPreset: wallPresetSchema, facade: wallPresetSchema }, ["kind", "id"]),
    objectSchema({ kind: { const: "set-level" }, id, name: { type: "string", minLength: 1, maxLength: 100 }, elevationMm: num, heightMm: positive }, ["kind", "id"]),
    objectSchema({ kind: { const: "set-slab" }, id, name, thicknessMm: positive, offsetMm: num, material: { type: "string", maxLength: 100 }, points: polygon }, ["kind", "id"]),
    objectSchema({ kind: { const: "set-roof" }, id, name, offsetMm: num, eavesMm, pitchDeg, gableEdges, points: polygon }, ["kind", "id"]),
    objectSchema({
      kind: { const: "set-opening" }, id,
      offsetMm: { ...num, description: "Centre distance in mm from wall start a (same as manual Design offset; spans offsetMm - widthMm/2 to offsetMm + widthMm/2)." },
      centerOffsetMm: { ...num, description: "Centre distance in mm from wall start a (alias for offsetMm)." },
      startEdgeOffsetMm: { ...num, description: "Optional start-edge distance in mm from wall start a (converts to centre = startEdgeOffsetMm + widthMm/2)." },
      centered: { type: "boolean", description: "Set true to centre this opening dead-middle on its host wall (centre = wallLength / 2)." },
      widthMm: positive, heightMm: positive,
      sillMm: { type: "number", minimum: 0, maximum: 1e6 },
      tag: { type: "string", minLength: 1, maxLength: 30 },
      hinge: { enum: ["left", "right"] }, swing: { enum: ["in", "out"] },
      panelCount: { type: "integer", minimum: 0, maximum: 12 },
      glazed: { type: "boolean" },
      glassStyle: { anyOf: [glassStyleSchema, { type: "null" }] },
      frameFinish: { anyOf: [frameFinishSchema, { type: "null" }] },
      privacyScreen: { anyOf: [privacyScreenSchema, { type: "null" }] },
    }, ["kind", "id"]),
    objectSchema({ kind: { const: "rename-design" }, name: { type: "string", minLength: 1, maxLength: 200 }, address: { type: "string", maxLength: 500 }, designRevision: { type: "string", maxLength: 40 }, notes: { type: "string", maxLength: 5000 } }, ["kind"]),
  ] },
};

function checkProject(state: AppState, expectedJobId?: string, expectedRevision?: number) {
  if (!state.persistenceHydrated || state.persistenceRecoveryBlocked || state.hydrationStatus !== "ready") throw Error("Wait for project recovery to finish before using project tools.");
  if (expectedJobId !== undefined && state.job.id !== expectedJobId) throw Error("The active project changed. Read project context again.");
  if (expectedRevision !== undefined && state.job.revision !== expectedRevision) throw Error("The project revision changed. Read project context again before saving.");
}

type BoundActiveSource = NonNullable<AppState["activePlanBinary"]>;
function boundActiveSource(state: AppState): BoundActiveSource {
  const documentId = state.job.activeDocumentId;
  const document = documentId ? state.job.documents.find(entry => entry.id === documentId) : null;
  const source = state.activePlanBinary;
  if (!documentId || !document?.sha256 || !source || state.activePlanProjectId !== state.job.id || source.documentId !== documentId || source.sha256 !== document.sha256 || state.assetReadiness?.document.state !== "ready")
    throw Error("The active drawing is not loaded with matching bytes in this project. Wait for loading or reopen the current drawing.");
  return source;
}
function activeSourceStillBound(state: AppState, projectId: string, source: BoundActiveSource): boolean {
  const document = state.job.documents.find(entry => entry.id === source.documentId);
  return state.job.id === projectId && state.job.activeDocumentId === source.documentId && state.activePlanProjectId === projectId
    && state.activePlanBinary?.documentId === source.documentId && state.activePlanBinary.sha256 === source.sha256
    && document?.sha256 === source.sha256 && state.assetReadiness?.document.state === "ready";
}

/** Select the existing UI subworkspace once; its mounted controller remains the sole design writer. */
export async function openArchitectWorkspace(expectedJobId: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    let clicked = false, finished = false;
    const finish = (error?: Error) => {
      if (finished) return;
      finished = true; observer.disconnect(); clearTimeout(timeout);
      window.removeEventListener("xray:architect-controller-ready", check);
      if (error) reject(error); else resolve();
    };
    const check = () => {
      if (finished) return;
      const workspace = document.querySelector<HTMLElement>(".architect-workspace");
      if (workspace?.dataset.designId === expectedJobId && hasArchitectController()) {
        void requestArchitectTool("read", { expectedJobId }).then(value => {
          if ((value as { ready?: boolean }).ready) finish();
        }, error => finish(error instanceof Error ? error : Error(String(error))));
        return;
      }
      const button = [...document.querySelectorAll<HTMLButtonElement>('nav[aria-label="Sketch workspaces"] button')].find(button => button.textContent?.trim() === "Architectural workspace");
      if (!clicked && button && !button.disabled) { clicked = true; button.click(); }
    };
    const observer = new MutationObserver(check);
    const timeout = setTimeout(() => finish(Error("Architectural workspace did not become ready. Open Sketch → Architectural workspace and retry.")), 5000);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-design-id", "data-design-revision"] });
    window.addEventListener("xray:architect-controller-ready", check);
    check();
  });
}

async function waitForModelReadyCanvas(
  find: () => HTMLCanvasElement | null,
  timeoutMs: number,
): Promise<HTMLCanvasElement | null> {
  const immediate = find();
  if (immediate && immediate.dataset.modelReady !== "false" && Number(immediate.dataset.frameCount ?? 0) >= 1) {
    return immediate;
  }
  if (typeof window === "undefined") return immediate;
  return new Promise<HTMLCanvasElement | null>((resolve) => {
    let settled = false;
    const finish = (canvas: HTMLCanvasElement | null) => {
      if (settled) return;
      settled = true;
      observer?.disconnect();
      clearTimeout(timer);
      window.removeEventListener("model-ready", check);
      resolve(canvas);
    };
    const check = () => {
      const candidate = find();
      if (candidate && candidate.dataset.modelReady !== "false" && Number(candidate.dataset.frameCount ?? 0) >= 1) {
        finish(candidate);
      }
    };
    const observer = typeof MutationObserver !== "undefined" && document.body
      ? new MutationObserver(check)
      : null;
    observer?.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-model-ready", "data-frame-count"],
    });
    window.addEventListener("model-ready", check);
    const timer = setTimeout(() => finish(find()), timeoutMs);
    check();
  });
}

/** Captures actual preserved renderer pixels only; never synthesizes an HTML/UI screenshot. */
export async function captureCanvasImage(target: "architect" | "source-building", doc: Document = document): Promise<AppToolResult> {
  if (doc.visibilityState === "hidden") throw Error("Bring this workspace into view before capturing its renderer.");
  const hasUsableRect = (c: HTMLCanvasElement | null): c is HTMLCanvasElement =>
    Boolean(c && c.width > 0 && c.height > 0 && c.getBoundingClientRect().width > 0 && c.getBoundingClientRect().height > 0);
  const findCanvas = (): HTMLCanvasElement | null => {
    const primarySelector =
      target === "architect"
        ? 'canvas[aria-label="Live architectural 3D model"]'
        : '.building-canvas canvas, .live-wireframe-canvas canvas, canvas[data-capture-target="source-building"]:not([data-render-capture-canvas="true"])';
    const primary = doc.querySelector<HTMLCanvasElement>(primarySelector);
    if (hasUsableRect(primary)) return primary;
    const stageSpecific = doc.querySelector<HTMLCanvasElement>(`canvas[data-render-capture-canvas="true"][data-capture-target="${target}"]`);
    if (hasUsableRect(stageSpecific)) return stageSpecific;
    const stageAny = doc.querySelector<HTMLCanvasElement>('canvas[data-render-capture-canvas="true"]');
    if (hasUsableRect(stageAny)) return stageAny;
    return primary ?? stageSpecific ?? stageAny;
  };
  let source = findCanvas();
  if (source?.dataset.modelReady === "false" && doc.defaultView) {
    source = await waitForModelReadyCanvas(findCanvas, 5000);
  }
  // Allow pending React/renderer invalidations to reach the framebuffer; no timed retry.
  if (doc.defaultView) await new Promise<void>(resolve => doc.defaultView!.requestAnimationFrame(() => doc.defaultView!.requestAnimationFrame(() => resolve())));
  source = findCanvas();
  if (!hasUsableRect(source)) throw Error("The requested 3D canvas is not visible. Open its viewer first.");
  if (source.dataset.modelReady === "false") throw Error("Wait for the 3D viewer to render before capturing it.");
  if (Number(source.dataset.frameCount ?? 0) < 1) throw Error("Wait for the 3D viewer to render before capturing it.");
  const scale = Math.min(1, 1536 / Math.max(source.width, source.height));
  const output = doc.createElement("canvas");
  output.width = Math.max(1, Math.round(source.width * scale)); output.height = Math.max(1, Math.round(source.height * scale));
  const context = output.getContext("2d");
  if (!context) throw Error("Canvas image capture is unavailable.");
  context.drawImage(source, 0, 0, output.width, output.height);
  const pixels = context.getImageData(0, 0, output.width, output.height).data;
  let visible = false;
  for (let index = 3; index < pixels.length; index += 4) if (pixels[index]) { visible = true; break; }
  if (!visible) throw Error("The renderer returned no visible pixels. Wait for a rendered frame and retry.");
  if (output.width >= 32 && output.height >= 32 && pixels.length >= output.width * output.height * 4 && isFeatureless(pixels, output.width, 0.001, 16)) {
    throw Error("The renderer returned a blank frame. Wait for a rendered frame and retry.");
  }
  const url = output.toDataURL("image/png"), prefix = "data:image/png;base64,";
  if (!url.startsWith(prefix) || url.length > 12_000_000) throw Error("The captured image is invalid or too large.");
  return { content: [
    { type: "text", text: JSON.stringify({ target, width: output.width, height: output.height, frame: Number(source.dataset.frameCount), renderedDesignRevision: source.dataset.projectRevision ? Number(source.dataset.projectRevision) : null, sourceSha256: source.dataset.sourceSha256 ?? null, scope: "Rendered 3D canvas pixels only; HTML controls are not included." }) },
    { type: "image", data: url.slice(prefix.length), mimeType: "image/png" },
  ] };
}

/**
 * #254: the live design revision, read the way the task record reads it. An edit refused before anything
 * was written carries this in its confirmed non-execution receipt, so the record is not left blocked.
 */
function liveDesignRevision(projectId: string): number | null {
  try {
    const design = loadArchitectSyncPreferred(projectId);
    return design.blocked ? null : design.value.revision;
  } catch {
    return null;
  }
}

/**
 * #254: an edit that cannot start because the Architectural workspace is not mounted has written nothing,
 * so it is a confirmed non-execution rather than an uncertain action. Without that receipt the task record
 * stays blocked and every later action, in this task and in later ones, is refused.
 */
const governedArchitectTool: AppToolPort["architect"] = async (action, args) => {
  const expectedJobId = (args as { expectedJobId?: unknown } | null)?.expectedJobId;
  if (action !== "read" && !hasArchitectController() && typeof expectedJobId === "string") {
    const doing = action === "draw" ? "drawing" : action === "edit" ? "editing" : action === "replace" ? "updating the design" : "undoing";
    throw new ArchitectPreparationRejected(
      Error(`Open Sketch → Architectural workspace before ${doing}. Call navigate_workspace with pane "sketch" first, read the design, then try again. Nothing was changed.`),
      expectedJobId,
      liveDesignRevision(expectedJobId),
    );
  }
  return requestArchitectTool(action, args);
};

export function createAppTools(port: AppToolPort): AppTool[] {
  // #204: Track repeated sheet/geometry reads within a session so MiniMax is nudged straight to
  // build_design_from_plan_trace instead of looping over raw sheets/segments for minutes.
  const recentPdfReads = new Map<string, { count: number; updatedAt: number }>();
  const recentGeomReads = new Map<string, { count: number; updatedAt: number }>();
  const recentPlanTraceBuilds = new Map<
    string,
    {
      at: number;
      designRevision: number;
      page: number;
      walls: number;
      doors: number;
      windows: number;
      rooms: number;
      footprintMm: { widthMm: number; depthMm: number };
      ceilingHeightMm: number;
      qualitySummary: string;
    }
  >();
  const bumpReadCounter = (map: Map<string, { count: number; updatedAt: number }>, key: string) => {
    const now = Date.now();
    const prev = map.get(key);
    const count = prev && now - prev.updatedAt < 180_000 ? prev.count + 1 : 1;
    map.set(key, { count, updatedAt: now });
    return count;
  };
  // #254: the task record and its history are read to understand a block, not to make progress. A model
  // that keeps re-reading them loops until the chat is full, so repeats get a short answer instead of the record.
  const recentPacketReads = new Map<string, { count: number; updatedAt: number }>();
  const recentEventReads = new Map<string, { count: number; updatedAt: number }>();
  const REPEAT_READ_NOTE =
    "You already have this. Nothing in the task record changes by reading it again: stop reading, continue with the tools that change the saved state, or tell the person plainly what is blocking you.";
  const tool = (name: string, description: string, inputSchema: AppTool["inputSchema"], run: (args: unknown) => Promise<AppToolResult>): AppTool => ({
    name, description, inputSchema, execute: async args => {
      try { return await run(args); }
      catch (error) {
        // #254: arguments that fail validation never reach a handler, so an edit tool refused there wrote nothing either.
        const expectedJobId = (args as { expectedJobId?: unknown } | null)?.expectedJobId;
        const rejected = error instanceof ArchitectPreparationRejected
          ? error
          : error instanceof z.ZodError && isAssistantEditTool(name) && typeof expectedJobId === "string"
            ? new ArchitectPreparationRejected(error, expectedJobId, liveDesignRevision(expectedJobId))
            : null;
        return { isError: true, ...(rejected ? { _meta: preparationReceipt(rejected) } : {}), content: [{ type: "text", text: error instanceof z.ZodError ? "Invalid tool arguments: " + error.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`).join("; ") : error instanceof Error ? error.message : String(error) }] };
      }
    },
  });
  return [
    tool('search_standards_library', 'Search this computer’s downloaded NCC 2022 / per-PDF edition (Australia) and housing reference PDFs. Returns up to 20 original-page excerpts with document hashes, edition labels and links. Optional edition narrows the search. Summary guides and ZIP archives are excluded. Check the printed document title and jurisdiction; filenames and applicability are unverified. Cite PDF pages and only section identifiers present in source text. Keyword results are not an exhaustive compliance assessment.', objectSchema({expectedJobId:id,topic:{type:'string',minLength:2,maxLength:200},edition:{type:'string',pattern:'^(19|20)[0-9]{2}$'}},['expectedJobId','topic']), async input=>{
      const args=z.object({expectedJobId:idSchema,topic:z.string().trim().min(2).max(200),edition:z.string().regex(/^(19|20)\d{2}$/).optional()}).strict().parse(input);
      checkProject(await port.getState(),args.expectedJobId);
      const matches=await searchStandardsLibrary(args.topic,args.edition);
      checkProject(await port.getState(),args.expectedJobId);
      return text({matches:matches.map(match=>({...match,originalUrl:standardsOriginalUrl(match.documentId,match.page)})),scope:'Source excerpts only. Verify printed title, edition, jurisdiction and applicability before relying on a reference.'});
    }),
    tool("read_workflow_route", "Select the structured process for this task: discussion, inspect, architecture, takeoff, render or export. Returns ordered tool steps; the orchestrator tracks prerequisites and current-revision receipts. Select before task actions. Selection does not grant edit permission or execute geometry. Change the selection only when the user's intended task changes.", objectSchema({ expectedJobId: id, workflow: { enum: [...workflowNames] } }), async input => {
      const args = workflowSelectionSchema.parse(input);
      checkProject(await port.getState(), args.expectedJobId);
      return text({ version: WORKFLOW_VERSION, workflow: args.workflow, steps: WORKFLOWS[args.workflow], scope: "Workflow selection only; no geometry, evidence or authority changed." });
    }),
    tool("read_assistant_file", "Read the active imported project source PDF as well as files saved through Live assistant. The active document ID from read_project_context is a valid fileId; no duplicate upload is needed. Omit fileId to list files (offset paginates 20 records). For PDF, choose page (1-based): returns a rendered page and extracted text (offset paginates 16000 text characters). For images returns a resized preview. TXT, CSV, JSON, DXF, IFC and SVG return raw text excerpts (offset is a byte offset, nextOffset continues). Original files stay on device; never treat an excerpt as the whole file or CAD text as validated geometry. Hash identifies the stored original, not approval or calibration.", objectSchema({ expectedJobId: id, fileId: id, page: { type: "integer", minimum: 1 }, offset: { type: "integer", minimum: 0 } }, ["expectedJobId"]), async input => {
      const args = z.object({ expectedJobId: idSchema, fileId: idSchema.optional(), page: z.number().int().positive().optional(), offset: z.number().int().nonnegative().optional() }).strict().parse(input);
      const state = await port.getState();
      checkProject(state, args.expectedJobId);
      const readingActivePlan = args.fileId !== undefined && args.fileId === state.job.activeDocumentId;
      const matchedSource = readingActivePlan && state.job.activeDocumentId ? boundActiveSource(state) : null;
      const result = await readAttachment(args.expectedJobId, args.fileId, args.page, args.offset, matchedSource);
      const after = await port.getState();
      checkProject(after, args.expectedJobId);
      if (matchedSource && !activeSourceStillBound(after, args.expectedJobId, matchedSource)) throw Error('The active source changed while reading. Read the current source again.');
      if (readingActivePlan && args.page !== undefined) {
        const readCount = bumpReadCounter(recentPdfReads, `${args.expectedJobId}:${args.fileId}`);
        if (readCount >= 3) {
          return {
            ...result,
            content: [
              ...result.content,
              { type: "text" as const, text: "Tip: You have already read several PDF sheets. To build or rebuild a floor plan in Design (even if a design already exists), call build_design_from_plan_trace now instead of reading more sheets." },
            ],
          };
        }
      }
      return result;
    }),
    tool("read_source_geometry", "Inspect low-level PDF line endpoints, stable segment IDs, positioned characters and a source close-up through the local source engine for a small room region. Do NOT use this tool to rebuild or reconstruct an entire floor plan in Design — call build_design_from_plan_trace directly instead (it traces the whole sheet in one step and cleanly replaces any existing design). Region is normalized [left,top,width,height], all returned coordinates are full-page top-left PDF points. Start with a small room region and use offset to retrieve additional groups of 200 segments sorted longest first. minimumLengthPt defaults to 2; use 0 to include short details. Page lines include hatching, fixtures and dimensions, not just walls. For engine-computed millimetres, supply a real scaleSegmentId and its printed knownLengthMm; the dimension association remains unverified, not locked calibration. No wall classification or guessed fallback. Returns unavailable if the local source engine is not connected.", objectSchema({ expectedJobId: id, page: { type: 'integer', minimum: 1, maximum: 2000 }, region: { type: 'array', items: { type: 'number', minimum: 0, maximum: 1 }, minItems: 4, maxItems: 4 }, offset: { type: 'integer', minimum: 0, maximum: 600000 }, minimumLengthPt: { type: 'number', minimum: 0, maximum: 1000 }, scaleSegmentId: { type: 'string', maxLength: 200 }, knownLengthMm: { type: 'number', exclusiveMinimum: 0, maximum: 100000 } }, ['expectedJobId', 'page']), async input => {
      const args = sourceGeometryArgs.parse(input), state = await port.getState(); checkProject(state, args.expectedJobId);
      const source = boundActiveSource(state);
      if (source.kind !== 'pdf') throw Error('Open the matching original PDF before extracting coordinates.');
      // #204: If build_design_from_plan_trace just built, verified, and auto-saved this sheet in the last 3 minutes,
      // stop MiniMax from looping on raw geometry reads and return a compact summary immediately.
      const buildKey = `${args.expectedJobId}:${source.documentId}`;
      const recentBuild = recentPlanTraceBuilds.get(buildKey);
      if (recentBuild && Date.now() - recentBuild.at < 180_000) {
        return text({
          skipped: true,
          alreadyBuilt: true,
          tracedPage: recentBuild.page,
          designRevision: recentBuild.designRevision,
          wallsCreated: recentBuild.walls,
          doorsCreated: recentBuild.doors,
          windowsCreated: recentBuild.windows,
          roomsCreated: recentBuild.rooms,
          footprintMm: recentBuild.footprintMm,
          ceilingHeightMm: recentBuild.ceilingHeightMm,
          qualitySummary: recentBuild.qualitySummary,
          note: `build_design_from_plan_trace already built, verified, and auto-saved sheet ${recentBuild.page} (${recentBuild.walls} walls, ${recentBuild.doors} doors, ${recentBuild.windows} windows, ${recentBuild.rooms} rooms, ${recentBuild.footprintMm.widthMm} × ${recentBuild.footprintMm.depthMm} mm, ceiling ${recentBuild.ceilingHeightMm} mm). Do NOT call read_source_geometry — present these verified results directly to the user and finish your reply now.`,
        });
      }
      const result = await readSourceGeometry(source, args);
      const after = await port.getState(); checkProject(after, args.expectedJobId);
      if (!activeSourceStillBound(after, args.expectedJobId, source)) throw Error('Source changed during extraction. Read the current source again.');
      const geomCount = bumpReadCounter(recentGeomReads, `${args.expectedJobId}:${source.documentId}`);
      if (geomCount >= 1) {
        return {
          ...result,
          content: [
            ...result.content,
            { type: "text" as const, text: "Reminder: Do NOT use read_source_geometry to rebuild or verify an entire floor plan in Design. Call build_design_from_plan_trace directly (with replaceExisting: true if walls already exist) — it traces all walls, openings, rooms, slab and roof in one step and auto-saves." },
          ],
        };
      }
      return result;
    }),
    tool('prepare_source_room', 'Prepare an orthogonal room from ordered source wall-face segment IDs and a real door-leaf reference. The local source engine calculates scale; geometry code intersects faces, offsets centerlines by half the stated wall thickness, and places the hosted opening. Returns ready-to-use draw_architect_elements operations plus a blue source overlay for inspection. Does not edit the project. Inspect the overlay before drawing, and use the returned operations unchanged. Caller must identify the correct source faces and printed door-width association; heights and material are unverified.', objectSchema({ expectedJobId:id, page:{type:'integer',minimum:1,maximum:2000}, region:{type:'array',items:{type:'number',minimum:0,maximum:1},minItems:4,maxItems:4},
      boundaryIds:{type:'array',items:{type:'string'},minItems:4,maxItems:12}, doorLeafId:{type:'string'},doorWallIndex:{type:'integer',minimum:0,maximum:11},doorHingeEndpoint:{enum:['a','b']},doorDirection:{enum:['forward','backward']},doorWidthMm:positive,wallThicknessMm:positive,wallHeightMm:positive,doorHeightMm:positive,levelName:name }), async input=>{
      const raw=input as Record<string,unknown>, {expectedJobId,page,region,...room}=raw;
      const args=sourceGeometryArgs.parse({expectedJobId,page,region,minimumLengthPt:10,scaleSegmentId:room.doorLeafId,knownLengthMm:room.doorWidthMm});
      sourceRoomSchema.parse(room);
      const state=await port.getState();checkProject(state,args.expectedJobId);
      const source=boundActiveSource(state);
      if(source.kind!=='pdf')throw Error('Open the matching original PDF.');
      const result=await readSourceGeometry(source,args),geometry=JSON.parse(result.content[0].text!);
      const prepared=prepareSourceRoom(geometry,room);
      const overlay=await sourceRoomOverlay(prepared,result.content[1] as {data:string;mimeType:string},geometry.regionPt);
      const after=await port.getState();checkProject(after,args.expectedJobId);
      if(!activeSourceStillBound(after,args.expectedJobId,source))throw Error('Source changed during preparation.');
      return {content:[{type:'text' as const,text:JSON.stringify({...prepared,documentId:source.documentId,note:'Blue geometry overlays the original source pixels; this is a proposal, not a saved or verified model.'})},overlay]};
    }),
    tool("read_project_context", "Read the current local project identity/revision, source list and save/recovery status. No external data is fetched.", objectSchema({}), async args => {
      emptySchema.parse(args); const state = await port.getState();
      return text({ projectId: state.job.id, projectName: displayProjectName(state.job.name), projectRevision: state.job.revision, pane: state.pane, sourcePage: state.sheet + 1,
        documents: state.job.documents.map(doc => ({ id: doc.id, name: doc.name, kind: doc.kind, pageCount: doc.pageCount, sha256: doc.sha256 })), activeDocumentId: state.job.activeDocumentId,
        counts: { annotations: state.job.annotations?.length ?? 0, measuredTraces: state.job.runs.length, locatedItems: state.job.gates.length },
        hydration: state.hydrationStatus, recoveryBlocked: state.persistenceRecoveryBlocked, saveError: state.persistenceError,
        savedProjectRevision: state.lastSavedJobRevision, architectControllerAvailable: port.architectAvailable() });
    }),
    tool("navigate_workspace", "Select an existing workbench pane in the current project. Sketch opens its Architectural workspace through the existing UI. Pending drawing or calibration gestures must be finished or cancelled first.", objectSchema({ expectedJobId: id, pane: { enum: APP_PANES } }), async input => {
      const args = navigationSchema.parse(input), state = await port.getState(); checkProject(state, args.expectedJobId);
      if (state.pending?.length || state.calibrationCapture?.points.length) throw Error("Finish or cancel the pending trace or calibration before navigating.");
      if (state.pane === "sketch" && port.architectAvailable()) {
        const design = await port.architect("read", { expectedJobId: args.expectedJobId }) as { pendingDraft?: boolean };
        if (design.pendingDraft) throw Error("Finish or cancel the current architectural draft before leaving Sketch.");
      }
      const beforeNavigation = await port.getState(); checkProject(beforeNavigation, args.expectedJobId);
      if (beforeNavigation.pending?.length || beforeNavigation.calibrationCapture?.points.length) throw Error("Finish or cancel the pending trace or calibration before navigating.");
      beforeNavigation.setPane(args.pane);
      if (args.pane === "sketch" && port.openArchitectWorkspace) await port.openArchitectWorkspace(args.expectedJobId);
      const current = await port.getState(); checkProject(current, args.expectedJobId);
      if (current.pane !== args.pane) throw Error("The requested pane could not be selected.");
      return text({ projectId: current.job.id, pane: current.pane, selected: true, ...(args.pane === "sketch" && port.openArchitectWorkspace ? { subworkspace: "architect", controllerReady: true } : {}), note: "Pane selected. Read the active design before drawing." });
    }),
    tool("read_work_packet", "Retrieve a saved internal work packet or list recent task checkpoints for this project. Read its original objective, revision snapshot, unresolved inputs and authority limits; these records are not professional approvals.", objectSchema({ expectedJobId: id, packetId: id }, ["expectedJobId"]), async input => {
      const args = z.object({ expectedJobId: idSchema, packetId: idSchema.optional() }).strict().parse(input);
      checkProject(await port.getState(), args.expectedJobId);
      const packets = await listWorkPackets(args.expectedJobId);
      checkProject(await port.getState(), args.expectedJobId);
      if (args.packetId) {
        const packet = packets.find(p => p.id === args.packetId);
        if (!packet) throw Error("Work packet not found in this project.");
        // #254: the whole record is sent once. A repeat read gets its state in a few words, not the record again.
        if (bumpReadCounter(recentPacketReads, `${args.expectedJobId}:${args.packetId}`) >= 2)
          return text({ alreadyRead: true, id: packet.id, state: packet.state, nextAction: packet.nextAction, pendingAction: packet.pendingAction, unresolved: packet.unresolved.slice(0, 5), note: REPEAT_READ_NOTE });
        return text(packet);
      }
      if (bumpReadCounter(recentPacketReads, `${args.expectedJobId}:list`) >= 3)
        return text({ alreadyRead: true, total: packets.length, note: REPEAT_READ_NOTE });
      return text({ packets: packets.slice(0, 20).map(p => ({ id: p.id, objective: p.objective.slice(0, 500), state: p.state, nextAction: p.nextAction, pendingAction: p.pendingAction })), total: packets.length });
    }),
    tool("read_work_packet_event", "Retrieve an archived task event by packet ID and event sequence, or list event metadata. Original model responses are unreviewed; use successful tool receipts and current source revisions to check conclusions. Large event text is paged using offset, never silently treated as complete.", objectSchema({ expectedJobId: id, packetId: id, sequence: { type: "integer", minimum: 1 }, offset: { type: "integer", minimum: 0 } }, ["expectedJobId", "packetId"]), async input => {
      const args = z.object({ expectedJobId: idSchema, packetId: idSchema, sequence: z.number().int().positive().optional(), offset: z.number().int().nonnegative().optional() }).strict().parse(input);
      checkProject(await port.getState(), args.expectedJobId);
      if (!(await listWorkPackets(args.expectedJobId)).some(p => p.id === args.packetId)) throw Error("Work packet not found in this project.");
      const events = await readWorkEvents(args.packetId);
      checkProject(await port.getState(), args.expectedJobId);
      // #254: paging through the history is allowed; re-reading it over and over is not. Six reads of one
      // record is already more than any task needs, and each one is sent back to the model in full.
      if (bumpReadCounter(recentEventReads, `${args.expectedJobId}:${args.packetId}`) >= 6)
        return text({ alreadyRead: true, packetId: args.packetId, events: events.length, note: REPEAT_READ_NOTE });
      if (args.sequence === undefined) return text({ events: events.map(e => ({ sequence: e.sequence, kind: e.kind, at: e.at, hash: e.hash })) });
      const event = events.find(e => e.sequence === args.sequence);
      if (!event) throw Error("Task event not found.");
      const data = JSON.stringify(event), offset = args.offset ?? 0;
      return text({ sequence: event.sequence, offset, text: data.slice(offset, offset + 12000), nextOffset: offset + 12000 < data.length ? offset + 12000 : null, totalCharacters: data.length, status: "archived-unreviewed" });
    }),
    tool("read_architect_design", "Read the real mounted architectural design in millimetres, including stable entity IDs, sheet layouts, revision and pending-draft status. Open Sketch / Architectural workspace first. Omit section for the initial read before editing. For clipped or targeted results use section, e.g. roofs, stairs, or checks for wall/column clash pairs and IDs (default clearance 100 mm). Follow nextOffset with the same section, clearance and expectedRevision from designRevision until null.", objectSchema({
      expectedJobId: id, section: { type: "string", enum: [...designSections] }, expectedRevision: bound.expectedRevision,
      offset: { type: "integer", minimum: 0 }, clearanceMm: { type: "number", minimum: 0 },
    }, ["expectedJobId"]), async input => {
      const args = architectReadSchema.extend(inspectionFields).parse(input);
      const state = await port.getState();
      checkProject(state, args.expectedJobId);
      const raw = await port.architect("read", { expectedJobId: args.expectedJobId });
      checkProject(await port.getState(), args.expectedJobId);
      if (args.section || args.expectedRevision !== undefined || args.offset !== undefined || args.clearanceMm !== undefined)
        return text(inspectDesign(raw, args));
      if (
        raw &&
        typeof raw === "object" &&
        !Array.isArray(raw) &&
        Array.isArray((raw as { walls?: unknown[] }).walls) &&
        (raw as { walls: unknown[] }).walls.length > 0 &&
        state.activePlanBinary?.kind === "pdf"
      ) {
        return text({
          ...(raw as Record<string, unknown>),
          existingDesignGuidance: `Design already contains ${(raw as { walls: unknown[] }).walls.length} walls. If the user asked to build or rebuild the attached PDF floor plan in Design, call build_design_from_plan_trace with replaceExisting: true directly (it replaces the existing design cleanly in one undoable step and auto-saves; do NOT call read_source_geometry or save_project).`,
        });
      }
      return text(raw);
    }),
    tool("draw_architect_elements", "Append 1-200 validated operations to the active design in millimetres: walls (optional wallPreset/facade: curtain-wall, concrete, blockwork, timber, brick), hosted doors/windows (with openingType such as garage-sectional, stacker, sliding, double, bifold, cased-opening, awning, fixed, louvre — always use non-hinged openingType for doors > 1200 mm wide; offsetMm is measured from wall start a to the OPENING CENTRE; pass centered: true or centerOffsetMm for explicit centre placement, or startEdgeOffsetMm for start edge), structural columns (square/round/steel-shs/steel-uc), structural beams, balcony/stair balustrades (glass/baluster/wire/solid), skylights, structural footings (pad-footing/pier-footing with center, or strip-footing/edge-beam with a & b), roof trusses (fink/king-post/scissor/skillion/hip-jack with a & b), external/internal service points (downpipe, stormwater-outlet, garden-tap, meter-box, switchboard, nbn, gas-meter, hot-water-unit, ac-condenser, solar-inverter, rainwater-tank — wall-hosted via hostRef+offsetMm, roof-edge-hosted via hostRef+edgeIndex+offsetMm, or free via point [x,y]), reference lines, room labels, new levels (storeys), slabs, roofs, stairs (straight/L/U, optional stairKind: fire-isolated/scissor-fire), multi-storey fire-isolated escape stair cores (kind: fire-stair-core — stacks concrete fire-rated U/scissor escape stairs + 200 mm concrete enclosure + fire exit doors + upper slab voids across all storeys in one op), vertical elevators/lifts (kind: elevator — passenger/fire-fighter/goods/stretcher shaft + stainless landing doors + lift car + pit + rooftop lift overrun + automatic slab voids across all storeys in one op), a footprint (closed wall loop on one level; supports facade/wallPreset) or an extrude (footprint repeated over N storeys with new levels, optional slabs, optional facade: curtain-wall/concrete/brick/timber, and a top roof). HIGH-RISE / MULTI-STOREY RULE (NCC Section D & E3): Every building of 4+ storeys MUST include elevators (kind: elevator spanning Ground to top storey; add a fire-fighter/stretcher emergency lift on towers >= 25 m / 8+ storeys), fire-isolated escape stairs (kind: fire-stair-core spanning Ground to top storey; add at least 2 remote fire-stair-core shafts on towers >= 25 m / 8+ storeys), and facade: \"curtain-wall\" on glazed commercial/high-rise tower extrusions so the 3D tower renders with translucent coastal glazing, dark aluminium mullions, and slab-edge spandrels. LIVE ON-SCREEN MOUSE: X-Ray automatically drives the visible assistant mouse cursor for every operation in your batch, clicking real CAD toolbar buttons and tracing walls, columns, beams, balustrades, footings, trusses, service points, elevators, fire-isolated stairs, slabs, roofs, doors and windows stroke-by-stroke at 60 fps on the 2D Sketch plan. Never tell the user you cannot control the mouse, and never loop drawing 1 wall per turn or re-reading every wall between steps — submit a complete room, storey or building batch in one call (using refs for hosted openings) so the user watches the cursor draft continuously corner-to-corner. Use kind stair with lower levelId, higher toLevelId, origin [x,y] at the lower corner, widthMm and lengthMm; angleDeg points uphill from +X toward +Y (default 0); rise follows the levels; cutUpperSlab defaults true. wallRef/levelId/toLevelId/roofRef/hostRef may refer to an existing ID or an earlier operation ref. The whole batch validates and saves once; existing geometry and sheets remain intact. No deletions or moves.", objectSchema({ ...bound, operations }), async input => {
      const args = architectDrawSchema.parse(input); checkProject(await port.getState(), args.expectedJobId);
      return text(await port.architect("draw", args));
    }),
    tool("undo_architect_change", "Undo one change using the active architectural workspace's real session history, then save and verify the resulting design. Requires its current design revision.", objectSchema(bound), async input => {
      const args = architectRevisionSchema.parse(input); checkProject(await port.getState(), args.expectedJobId);
      return text(await port.architect("undo", args));
    }),
    tool("capture_workspace_image", "Capture actual visible architectural or source-building 3D canvas pixels as a PNG (up to1536px). Automatically mounts the target 3D viewer if not already visible. Does not capture HTML controls or invent an image.", objectSchema({ expectedJobId: id, target: { enum: ["architect", "source-building"] } }), async input => {
      const args = captureSchema.parse(input); checkProject(await port.getState(), args.expectedJobId);
      if (port.ensureViewer) await port.ensureViewer(args.target, args.expectedJobId);
      const result = await port.capture(args.target);
      checkProject(await port.getState(), args.expectedJobId);
      return result;
    }),
    tool("save_project", "Save and readback-verify the current main project record on this device (expectedRevision must be the main projectRevision from read_project_context, never designRevision). Design changes from build_design_from_plan_trace or draw_architect_elements are already saved automatically and do NOT need save_project. This does not export a portable backup or imply every sidecar was saved.", objectSchema(bound), async input => {
      const args = architectRevisionSchema.parse(input), state = await port.getState(); checkProject(state, args.expectedJobId, args.expectedRevision);
      const result = state.saveCurrentProject(); if (!result.ok) throw Error(result.error || "Project save was not verified.");
      const current = await port.getState(); checkProject(current, args.expectedJobId, args.expectedRevision);
      if (current.lastSavedJobRevision !== args.expectedRevision || current.persistenceError) throw Error(current.persistenceError || "Project save revision was not confirmed.");
      return text({ saved: true, projectId: current.job.id, projectRevision: current.job.revision, verified: true, scope: "Main project record on this device. Use Backups for a portable complete workspace copy." });
    }),
    tool("control_draftsman", "Control playback of the mounted Model viewer's Magic Pencil: play, pause, replay, seek, speed, finish, exit, status, tour or jump_storey. Read project context first. Does not navigate, export images or generate documents. Exit stops the animation and restores its view; completed project edits are unaffected.", objectSchema({
      expectedJobId: id,
      action: { type: "string", enum: draftsmanMcpActions },
      progress: { type: "number", minimum: 0, maximum: 1 },
      speed: { type: "number", exclusiveMinimum: 0, maximum: 20 },
      storey: { anyOf: [{ type: "string", minLength: 1 }, { type: "integer", minimum: 0 }] },
    }, ["expectedJobId", "action"]), async input => {
      const { expectedJobId, ...payload } = draftsmanMcpSchema.parse(input);
      const parsed = draftsmanControlSchema.parse(payload);
      const state = await port.getState(); checkProject(state, expectedJobId);
      const scope = activeDraftsmanScope(state);
      if (state.pane !== "model" || !port.draftsmanAvailable?.(scope) || !port.draftsman) throw Error("Open the Model viewer and wait for it to load before controlling the draftsman. This tool does not navigate.");
      const result = await port.draftsman(scope, parsed.action, parsed);
      checkProject(await port.getState(), expectedJobId);
      return text(result);
    }),
    tool("read_draftsman_status", "Read the mounted Model viewer's current draftsman telemetry. Does not navigate or start an animation. An inactive viewer may have no drafting status.", objectSchema({ expectedJobId: id }), async input => {
      const args = architectReadSchema.parse(input); const state = await port.getState(); checkProject(state, args.expectedJobId);
      const scope = activeDraftsmanScope(state);
      if (state.pane !== "model" || !port.draftsmanAvailable?.(scope) || !port.draftsman) throw Error("Open the Model viewer and wait for it to load before reading draftsman status. This tool does not navigate.");
      const result = await port.draftsman(scope, "status", {});
      checkProject(await port.getState(), args.expectedJobId);
      return text(result);
    }),
    tool("read_workbench_structure", "Read X-Ray's data model: units, panes, architectural entities and the wireframe operations draw_architect_elements accepts, the source-building reconstruction schema and catalog, evidence states, the sample firewall and what is NOT available through tools. Static reference; no project data is read.", objectSchema({}), async args => {
      emptySchema.parse(args);
      return text(WORKBENCH_STRUCTURE);
    }),
    tool("read_source_building", "Read a catalogued source-building reconstruction (Model viewer scene), or the mounted designed model (building 'designed', origin designed, every part inferred), as a part summary in metres: identity, category, storey, evidence state, bounds and source pages per part, filtered by storey and category. Meshes are omitted. Read-only; sample buildings stay labelled sample.", objectSchema({ expectedJobId: id, building: { enum: [...WORKBENCH_STRUCTURE.sourceBuilding.catalog.map(item => item.id), DESIGNED_SCENE_ENTRY.id] }, floor: { type: "string", minLength: 1, maxLength: 80 }, category: { enum: [...WORKBENCH_STRUCTURE.sourceBuilding.partCategories] }, limit: { type: "integer", minimum: 1, maximum: 200 } }, ["expectedJobId", "building"]), async input => {
      const args = sourceBuildingQuerySchema.parse(input); checkProject(await port.getState(), args.expectedJobId);
      if (!port.sourceBuilding) throw Error("Source building reading is unavailable in this session.");
      const result = await port.sourceBuilding(args);
      checkProject(await port.getState(), args.expectedJobId);
      return text(result);
    }),
    tool("read_source_sheets", "Read the active source drawing's sheet register: each original page with its name, discipline, archived state, saved views and the calibrations, traces, items, annotations and photos it carries. Sample sources are reported as not organisable.", objectSchema({ expectedJobId: id }), async input => {
      const args = sheetReadSchema.parse(input), state = await port.getState(); checkProject(state, args.expectedJobId);
      if (!port.storage) throw Error("Sheet organisation storage is unavailable in this session.");
      return text(describeSourceSheets(state.job as Parameters<typeof describeSourceSheets>[0], port.storage));
    }),
    tool("manage_source_sheet", "Rename (with optional discipline), archive or recover one sheet of the active source drawing. Original page numbers, drawing bytes, calibrations, traces and annotations are retained; archiving only removes the page from active navigation and is reversible with recover. Read the sheets first and pass its documentId, sourceSha256, sourceImportedAt, pageCount and lifecycleRevision unchanged.", objectSchema({ expectedJobId: id, documentId: id, expectedSourceSha256: { type: "string", pattern: "^[a-f0-9]{64}$" }, expectedSourceImportedAt: { type: "string", format: "date-time", maxLength: 64 }, expectedSourcePageCount: { type: "integer", minimum: 1, maximum: 10000 }, expectedLifecycleRevision: { type: "integer", minimum: 0, maximum: 9007199254740990 }, action: { enum: ["rename", "archive", "recover"] }, pageIndex: { type: "integer", minimum: 0, maximum: 9999 }, name: { type: "string", minLength: 1, maxLength: 120 }, discipline: { type: "string", minLength: 1, maxLength: 80 } }, ["expectedJobId", "documentId", "expectedSourceSha256", "expectedSourceImportedAt", "expectedSourcePageCount", "expectedLifecycleRevision", "action", "pageIndex"]), async input => {
      const args = sheetActionSchema.parse(input), state = await port.getState(); checkProject(state, args.expectedJobId);
      if (!port.storage) throw Error("Sheet organisation storage is unavailable in this session.");
      const document = state.job.documents.find(entry => entry.id === state.job.activeDocumentId);
      const identity = document && sheetSourceIdentity(state.job.id, document);
      if (!identity) throw Error("Sample or unverified sources cannot be organised.");
      const sourceKey = sheetLifecycleStorageKey(identity);
      const verifyReadContext = (job: AppState["job"]) => {
        const activeDocument = job.documents.find(entry => entry.id === job.activeDocumentId);
        const activeIdentity = activeDocument && sheetSourceIdentity(job.id, activeDocument);
        if (!activeIdentity || sheetLifecycleStorageKey(activeIdentity) !== sourceKey ||
            activeIdentity.sha256 !== args.expectedSourceSha256 || activeIdentity.importedAt !== args.expectedSourceImportedAt || activeIdentity.pageCount !== args.expectedSourcePageCount) {
          throw Error("The source drawing revision changed. Read the sheets again before editing.");
        }
        const sheets = describeSourceSheets(job as Parameters<typeof describeSourceSheets>[0], port.storage!);
        if (!sheets.available || sheets.lifecycleRevision !== args.expectedLifecycleRevision) {
          throw Error("Sheet organisation changed since it was read. Read the sheets again before editing.");
        }
      };
      verifyReadContext(state.job);
      const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
      if (!locks) throw Error("Safe sheet editing is unavailable because this browser does not support cross-tab locks.");
      const result = await locks.request(sourceKey, { mode: "exclusive" }, async () => {
        const live = await port.getState(); checkProject(live, args.expectedJobId);
        verifyReadContext(live.job);
        const saved = applySheetAction(live.job as Parameters<typeof applySheetAction>[0], args, port.storage!);
        port.sheetChanged?.(saved.storageKey);
        return saved;
      });
      checkProject(await port.getState(), args.expectedJobId);
      const { storageKey: _key, ...rest } = result;
      return text(rest);
    }),
    tool("read_takeoff_evidence", "Read calibration state, source-bound measured traces (with verified lengths or a reason they are withheld), review status, located items and readiness blockers per source sheet from the live project record. Bundled sample quantities are withheld as illustrative only. Optional sheet index narrows the result. Read-only; no quantities are invented.", objectSchema({ expectedJobId: id, sheet: { type: "integer", minimum: 0, maximum: 9999 } }, ["expectedJobId"]), async input => {
      const args = takeoffReadSchema.parse(input), state = await port.getState(); checkProject(state, args.expectedJobId);
      const document = state.job.documents.find(entry => entry.id === state.job.activeDocumentId);
      const sourceReady = document?.source !== "sample" && Boolean(
        document?.sha256 && state.activePlanProjectId === state.job.id &&
        state.activePlanBinary?.documentId === document.id && state.activePlanBinary.sha256 === document.sha256 &&
        state.assetReadiness?.document.state === "ready",
      );
      return text(describeTakeoffEvidence(state.job as FencingJob, args.sheet, sourceReady));
    }),
    tool("read_price_books", "Read this project's imported price books: names, archived state, revisions with row counts and supplier metadata, and the number of priced worksheet lines. Rate rows are not listed; nothing is a quote.", objectSchema({ expectedJobId: id }), async input => {
      const args = sheetReadSchema.parse(input), state = await port.getState(); checkProject(state, args.expectedJobId);
      if (!port.priceBooks) throw Error("Price book storage is unavailable in this session.");
      const session = port.priceBooks(state.job.id);
      return text(describePriceBooks(session.value, session.blocked, session.error));
    }),
    tool("capture_project_backup", "Capture and verify a complete workspace backup on this device (project record, saved sidecars, original plans and photos) under the given name, exactly as the Backups panel does. Requires the current project revision. Does not download or send the file anywhere.", objectSchema({ ...bound, name: { type: "string", minLength: 1, maxLength: 120 } }), async input => {
      const args = backupSchema.parse(input), state = await port.getState(); checkProject(state, args.expectedJobId, args.expectedRevision);
      if (!port.backup) throw Error("Backups are unavailable in this session.");
      const summary = await port.backup(args.name);
      checkProject(await port.getState(), args.expectedJobId, args.expectedRevision);
      if (summary.jobId !== args.expectedJobId || summary.jobRevision !== args.expectedRevision) throw Error("The stored backup does not match the expected project revision.");
      return text({ saved: true, verified: true, backupId: summary.id, name: summary.name, storedAt: summary.storedAt, sha256: summary.sha256, sizeBytes: summary.sizeBytes, plans: summary.plans, photos: summary.photos, records: summary.records, scope: "Stored in this browser's backup database. Download it from Backups to keep a copy outside the app." });
    }),
    tool("edit_architect_elements", "Edit, move or remove existing Architectural design entities by stable ID in one validated, undoable batch (max 200 operations): remove (supports walls, openings, slabs, roofs, rooms, lines, circles, columns, beams, stairs, balustrades, skylights, footings, trusses, service points; a wall takes its hosted openings and dimensions with it; a level only when empty), move-wall, move-service-point (relocate a service point by stable ID to a new free [x,y] point, wall hostRef+offsetMm, roof-edge hostRef+edgeIndex+offsetMm, heightMm, or side — ideal for resolving footing-clash or door-swing-clash findings), set-wall (supports bulgeMm for curved walls), set-level, set-slab, set-roof, set-opening (NOTE: offsetMm is measured from wall start a to the OPENING CENTRE, matching manual placement; pass centered: true or centerOffsetMm for explicit centre placement, or startEdgeOffsetMm for start edge; supports glassStyle, frameFinish, privacyScreen; include set-opening in the same batch when a move would leave a door or window outside its wall, otherwise the whole batch is rejected), set-lifecycle (explicit existing/new/demolished/repaired status and supplied survey/client reference; null clears to unassigned; walls/openings/slabs/roofs only; does not filter quantities or verify evidence), set-opening-disposition (demolished door/window only: retain-void preserves an empty aperture; infill explicitly closes the full aperture with host wall layers; partial-infill reduces the cut to a smaller remaining void with offset, width, height, sill; each requires a supplied reference; null clears intent; no invented layers), set-wall-repair-basis (repaired walls only: supplied before-repair heightMm and reference; proposed height stays unchanged; null clears the before basis), and rename-design (the demonstration marker is kept). X-Ray automatically animates the visible on-screen assistant mouse cursor across each edited element live in 2D Sketch — batch related edits together instead of looping one element at a time. Read the design first for expectedRevision and IDs.", objectSchema({ ...bound, operations: editOperations }), async input => {
      const args = architectEditSchema.parse(input); checkProject(await port.getState(), args.expectedJobId);
      return text(await port.architect("edit", args));
    }),
    tool("calibrate_source_sheet", "Two-point manual calibration of one page of the active imported source, exactly like the Measure pane: select the page, capture two points in source-page-v1 page units (top-left origin, y down, PDF points at scale 1), enter the known distance the user stated, optionally lock. The provenance method is recorded with a Live-assistant prefix and the evidence text must be the user's own statement of where the distance comes from. Refuses the bundled sample and, unless replaceLocked is true at the user's explicit request, any page that is already locked. Returns the scale read back from the project record.", objectSchema({ ...bound, sheet: sheetIndex, points: { type: "array", items: sourcePoint, minItems: 2, maxItems: 2 }, knownDistance: objectSchema({ value: { type: "number", exclusiveMinimum: 0, maximum: 1e6 }, unit: { enum: ["m", "cm", "mm", "ft", "in"] } }), provenance: objectSchema({ method: { type: "string", minLength: 1, maxLength: 100 }, evidence: { type: "string", minLength: 1, maxLength: 1000 }, documentId: id }, ["method", "evidence"]), lock: { type: "boolean" }, replaceLocked: { type: "boolean" } }, ["expectedJobId", "expectedRevision", "sheet", "points", "knownDistance", "provenance", "lock"]), async input => {
      const args = calibrateSheetSchema.parse(input); checkProject(await port.getState(), args.expectedJobId, args.expectedRevision);
      if (!port.takeoff) throw Error("Takeoff tools are unavailable in this session.");
      return text(calibrateSheet(port.takeoff, args));
    }),
    tool("trace_takeoff_run", "Draw one length trace (2–500 vertices in source-page-v1 page units) on a page whose calibration is locked, through the Measure tool sequence. The new run is identified by ID diff and its lengths are read back from the project record, never computed by the assistant. An optional partial specification is validated before anything is drawn. Refuses the sample source. Run labels are assigned by the store.", objectSchema({ ...bound, sheet: sheetIndex, points: { type: "array", items: sourcePoint, minItems: 2, maxItems: 500 }, specification: { type: "object", additionalProperties: true } }, ["expectedJobId", "expectedRevision", "sheet", "points"]), async input => {
      const args = traceRunSchema.parse(input); checkProject(await port.getState(), args.expectedJobId, args.expectedRevision);
      if (!port.takeoff) throw Error("Takeoff tools are unavailable in this session.");
      return text(traceRun(port.takeoff, args));
    }),
    tool("review_takeoff_item", "Currently unavailable to the assistant: the internal-draft authority gate blocks this tool. Its underlying UI operation can approve or reject one measured run or located item on behalf of a named human reviewer (actor must be the person's name as they gave it; never invent one). Needs the item's own revision from read_takeoff_evidence. The note records that the decision was made through the Live assistant. Refuses the bundled sample. Approval requires the exact source bytes to be loaded and the item to match that source; calibration and specification status remain separate blockers.", objectSchema({ ...bound, kind: { enum: ["run", "gate"] }, id, expectedItemRevision: { type: "integer", minimum: 1 }, decision: { enum: ["approve", "reject"] }, actor: { type: "string", minLength: 1, maxLength: 120 }, note: { type: "string", maxLength: 1000 } }, ["expectedJobId", "expectedRevision", "kind", "id", "expectedItemRevision", "decision", "actor"]), async input => {
      const args = reviewTakeoffItemSchema.parse(input); checkProject(await port.getState(), args.expectedJobId, args.expectedRevision);
      if (!port.takeoff) throw Error("Takeoff tools are unavailable in this session.");
      return text(reviewTakeoffItem(port.takeoff, args));
    }),
    tool("remove_takeoff_trace", "Remove one measured run and the located items placed on it, with the run's current revision. The source drawing, calibration and photos are untouched. Any quantity is reported only if the exact matching source bytes were loaded and verified; Measure-pane undo requires those matching bytes.", objectSchema({ ...bound, runId: id, expectedItemRevision: { type: "integer", minimum: 1 } }), async input => {
      const args = removeTraceSchema.parse(input); checkProject(await port.getState(), args.expectedJobId, args.expectedRevision);
      if (!port.takeoff) throw Error("Takeoff tools are unavailable in this session.");
      return text(removeTrace(port.takeoff, args));
    }),
    tool("import_price_book", "Import supplier rates from CSV text the user supplied as a new price book (bookName) or a new revision of an existing book (bookId from read_price_books), exactly as the Cost pane import does. Requires expectedLibraryRevision from read_price_books. The whole import is refused if any row is invalid; nothing partial is saved. Supplier, currency, tax basis, effective date and source reference must come from the user; the stored source reference is prefixed to show it arrived through the assistant. Rates only: no quantities, quotes or currency conversion.", objectSchema({ expectedJobId: id, expectedLibraryRevision: { type: "integer", minimum: 0 }, bookId: { type: "string", minLength: 36, maxLength: 36 }, bookName: { type: "string", minLength: 1, maxLength: 120 }, csvText: { type: "string", minLength: 1, maxLength: 2097152 }, fileName: { type: "string", minLength: 1, maxLength: 255 }, delimiter: { enum: [",", ";", "\t"] }, headerRow: { type: "integer", minimum: 1, maximum: 100 }, mapping: objectSchema({ stockCode: { type: ["integer", "null"], minimum: 0, maximum: 39 }, description: { type: "integer", minimum: 0, maximum: 39 }, unit: { type: "integer", minimum: 0, maximum: 39 }, rate: { type: "integer", minimum: 0, maximum: 39 } }), metadata: objectSchema({ supplier: { type: "string", minLength: 1, maxLength: 200 }, currency: { type: "string", minLength: 3, maxLength: 3 }, amountDecimals: { type: "integer", minimum: 0, maximum: 4 }, taxBasis: { enum: ["exclusive", "inclusive", "unspecified"] }, taxPercent: { type: ["number", "null"], minimum: 0, maximum: 100 }, effectiveDate: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" }, sourceReference: { type: "string", minLength: 1, maxLength: 1900 } }, ["supplier", "currency", "taxBasis", "effectiveDate", "sourceReference"]) }, ["expectedJobId", "expectedLibraryRevision", "csvText", "metadata"]), async input => {
      const args = priceImportInputSchema.parse(input), state = await port.getState(); checkProject(state, args.expectedJobId);
      if (!port.priceBooks || !port.priceImport) throw Error("Price book storage is unavailable in this session.");
      const receipt = await importPriceBook(port.priceBooks(state.job.id), args, port.priceImport);
      port.priceBooksChanged?.(receipt.storageKey);
      checkProject(await port.getState(), args.expectedJobId);
      const { storageKey: _key, ...rest } = receipt;
      return text(rest);
    }),
    tool("export_design_file", "Download one export exactly as the Sketch/Sheets export buttons do: dxf, ifc, drawing-pdf (active or chosen authored sheet), material-pdf (download only; not imported as evidence), qs-cost-plan-xlsx (5-sheet AIQS Elemental Cost Plan + AS/NZS Structural, NCC Egress & MEP Physics Excel workbook) or sheet-register (active verified source). expectedRevision is the design revision (project revision for sheet-register). Returns the sha256 and byte length of the exact bytes handed to the browser download; no file path or on-disk readback exists.", objectSchema({ ...bound, format: { enum: [...exportFormats] }, sheetId: id }, ["expectedJobId", "expectedRevision", "format"]), async input => {
      const args = exportDesignSchema.parse(input), state = await port.getState();
      const delivery: ExportDeliveryDeps = port.exportDelivery ?? { download: browserDownload };
      if (args.format === "sheet-register") {
        checkProject(state, args.expectedJobId, args.expectedRevision);
        if (!port.storage) throw Error("Sheet organisation storage is unavailable in this session.");
        const receipt = await exportDesign({ job: state.job, storage: port.storage }, args, delivery);
        checkProject(await port.getState(), args.expectedJobId, args.expectedRevision);
        return text(describeExportReceipt(receipt));
      }
      checkProject(state, args.expectedJobId);
      const read = await port.architect("read", { expectedJobId: args.expectedJobId }) as { project: ArchitectProject; ready?: boolean; blocked?: boolean; error?: string | null; pendingDraft?: boolean };
      if (read.ready === false || read.blocked || read.error) throw Error(read.error || "Architectural design recovery must finish before exporting.");
      if (read.pendingDraft) throw Error("Finish or cancel the pending draft before exporting.");
      const receipt = await exportDesign({ project: read.project }, args, delivery);
      checkProject(await port.getState(), args.expectedJobId);
      return text(describeExportReceipt(receipt));
    }),
    tool(RENDER_TOOL_NAME, RENDER_TOOL_DESCRIPTION, RENDER_TOOL_INPUT_SCHEMA as unknown as AppTool["inputSchema"], input => requestRender(port, input)),
    tool("show_design_in_model", "Model mode: turn the current architectural design into a Model-viewer scene ('Designed model') and select the Model pane, so the Magic Pencil can animate its existing geometry (control_draftsman), the view can be captured (capture_workspace_image target source-building) or rendered, and the user sees it in the 3D viewer. Every part is labelled inferred: designed geometry, not measured from a source drawing; nothing is written to the project. Read the design first and pass expectedRevision to bind the scene to it. Opens Sketch's Architectural workspace through the existing UI when its controller is not mounted. Set displayMode to wireframe or solid to select and verify that actual viewer mode.", objectSchema({ expectedJobId: id, expectedRevision: { type: "integer", minimum: 1 }, displayMode: { enum: ["solid", "wireframe"] } }, ["expectedJobId"]), async input => {
      const args = designedModelSchema.parse(input), state = await port.getState(); checkProject(state, args.expectedJobId);
      const expectedScope = { jobId: state.job.id, documentId: state.job.activeDocumentId, sha256: state.activePlanBinary?.sha256 ?? null };
      if (!port.mountDesignedModel) throw Error("Model mode is unavailable in this session.");
      if (args.displayMode && !port.setModelDisplay) throw Error("Model display selection is unavailable in this session.");
      if (state.pending?.length || state.calibrationCapture?.points.length) throw Error("Finish or cancel the pending trace or calibration before opening Model mode.");
      if (!port.architectAvailable()) {
        if (!port.openArchitectWorkspace) throw Error("Open Sketch → Architectural workspace before showing the design in Model.");
        state.setPane("sketch");
        await port.openArchitectWorkspace(args.expectedJobId);
      }
      const read = await port.architect("read", { expectedJobId: args.expectedJobId }) as { project?: ArchitectProject; ready?: boolean; blocked?: boolean; error?: string | null; pendingDraft?: boolean };
      if (read.ready === false || read.blocked || read.error || !read.project) throw Error(read.error || "Architectural design recovery must finish before showing it in Model.");
      if (read.pendingDraft) throw Error("Finish or cancel the pending draft before showing the design in Model.");
      if (read.project.id !== args.expectedJobId) throw Error("The mounted design belongs to another project. Read project context again.");
      if (args.expectedRevision !== undefined && read.project.revision !== args.expectedRevision) throw Error("The design revision changed. Read the design again before showing it in Model.");
      const { buildDesignedScene } = await import("../architect/designedScene.ts");
      const activeServiceStudy = (state.job as FencingJob).serviceBook?.current ?? null;
      const scene = buildDesignedScene(read.project, { serviceStudy: activeServiceStudy });
      const before = await port.getState(); checkProject(before, args.expectedJobId);
      if (!isDesignedBuildingCurrent(expectedScope, before.job.id, before.job.activeDocumentId, before.activePlanBinary?.sha256 ?? null))
        throw Error("The active drawing changed while the design was being prepared. The existing model was preserved.");
      await port.mountDesignedModel(scene, expectedScope);
      before.setPane("model");
      const current = await port.getState(); checkProject(current, args.expectedJobId);
      if (current.pane !== "model") throw Error("The Model pane could not be selected.");
      if (args.displayMode) await port.setModelDisplay!(args.expectedJobId, read.project.revision, args.displayMode, scene.source.sha256);
      checkProject(await port.getState(), args.expectedJobId);
      return text({ mounted: true, pane: "model", building: DESIGNED_SCENE_ENTRY.id, objects: scene.objects.length, walls: scene.summary.wallRuns, openings: scene.summary.openings, ...(scene.summary.apertures === undefined ? {} : { apertures: scene.summary.apertures }), roofFaces: scene.summary.roofFaces, storeys: scene.storeys?.length ?? scene.summary.floors ?? 1,
        ...(args.displayMode ? { displayMode: args.displayMode } : {}),
        evidence: "inferred", origin: "designed", designRevision: read.project.revision, sceneSha256: scene.source.sha256,
        note: "Designed geometry, not measured from a source drawing. control_draftsman animates existing geometry, capture_workspace_image (source-building) captures it, read_source_building (building 'designed') summarises it and hide_designed_model returns the viewer to the catalog." });
    }),
    tool("hide_designed_model", "Leave Model mode: remove the designed model from the Model viewer so it shows its catalogued source reconstructions again. Does not navigate or change the project.", objectSchema({ expectedJobId: id }), async input => {
      const args = architectReadSchema.parse(input), state = await port.getState(); checkProject(state, args.expectedJobId);
      if (!port.mountDesignedModel) throw Error("Model mode is unavailable in this session.");
      await port.mountDesignedModel(null, { jobId: state.job.id, documentId: state.job.activeDocumentId, sha256: state.activePlanBinary?.sha256 ?? null });
      checkProject(await port.getState(), args.expectedJobId);
      return text({ mounted: false, building: DESIGNED_SCENE_ENTRY.id, origin: "designed", note: "The Model viewer returned to its catalogued source reconstructions." });
    }),
    tool("build_design_from_plan_trace", "Trace a floor-plan PDF sheet with the local plan-trace engine and build its walls, hosted doors and windows (with schedule tags), room tags, perimeter slab and roof directly in Design (Sketch) in one step. Works on BOTH an open project PDF drawing AND any PDF attached in the Live Assistant for this project (pass optional fileId when multiple PDFs are attached, or omit to use the active source PDF or latest attached PDF). ALWAYS call this tool first when asked to build, rebuild, or reconstruct a PDF floor plan in Design — do NOT loop over read_assistant_file or read_source_geometry. Pass the 1-based sheet page number (or omit to auto-detect the floor-plan sheet) and optional wallThicknessMm (e.g. 90 for 90 mm stud walls). If Design already contains walls, set replaceExisting: true (the default when rebuilding a floor plan) to replace the existing design cleanly in one undoable step, or false to append. It builds, validates, saves, and returns the footprint, door/window schedule, and room list directly — do NOT follow it with show_design_in_model or capture_workspace_image unless the user explicitly requested a 3D viewer render.", objectSchema({
      expectedJobId: id,
      fileId: { type: "string", minLength: 1, maxLength: 200 },
      page: { type: "integer", minimum: 1, maximum: 2000 },
      wallThicknessMm: { type: "number", minimum: 60, maximum: 400 },
      wallHeightMm: { type: "number", minimum: 1800, maximum: 6000 },
      includeSlab: { type: "boolean" },
      includeRoof: { type: "boolean" },
      replaceExisting: { type: "boolean" },
    }, ["expectedJobId"]), async input => {
      const normalizedInput =
        input && typeof input === "object" && !Array.isArray(input)
          ? Object.fromEntries(
              Object.entries(input as Record<string, unknown>)
                .filter(([, value]) => value !== null && value !== undefined && value !== "")
                .map(([key, value]) => {
                  if ((key === "page" || key === "wallThicknessMm" || key === "wallHeightMm") && typeof value === "string" && value.trim() !== "") {
                    const num = Number(value);
                    if (Number.isFinite(num)) return [key, num];
                  }
                  if ((key === "includeSlab" || key === "includeRoof" || key === "replaceExisting") && typeof value === "string") {
                    if (value.trim().toLowerCase() === "true") return [key, true];
                    if (value.trim().toLowerCase() === "false") return [key, false];
                  }
                  return [key, value];
                }),
            )
          : input;
      const args = z.object({
        expectedJobId: idSchema,
        fileId: z.string().min(1).max(200).optional(),
        page: z.number().int().min(1).max(2000).optional(),
        wallThicknessMm: z.number().finite().min(60).max(400).optional(),
        wallHeightMm: z.number().finite().min(1800).max(6000).optional(),
        includeSlab: z.boolean().optional(),
        includeRoof: z.boolean().optional(),
        replaceExisting: z.boolean().optional(),
      }).strict().parse(normalizedInput);
      const state = await port.getState();
      checkProject(state, args.expectedJobId);
      let preCommitDesignRevision: number | null = null;
      if (port.architectAvailable()) {
        try {
          const snap = await port.architect("read", { expectedJobId: args.expectedJobId }) as {
            ready?: boolean;
            project?: ArchitectProject;
          };
          if (snap?.ready !== false && snap?.project?.revision) {
            preCommitDesignRevision = snap.project.revision;
          }
        } catch {
          preCommitDesignRevision = null;
        }
      }
      const rejectBeforeCommit = (err: unknown): never => {
        if (err instanceof ArchitectPreparationRejected) throw err;
        throw new ArchitectPreparationRejected(err, args.expectedJobId, preCommitDesignRevision);
      };

      const openPdf =
        !args.fileId && state.activePlanBinary && state.activePlanBinary.kind === "pdf" && state.activePlanProjectId === state.job.id
          ? state.activePlanBinary
          : null;
      let resolvedPdf = openPdf;
      let usedAttachment = false;
      if (!resolvedPdf) {
        const resolveAttached = port.resolveAttachedPdf ?? (async (jobId: string, requestedFileId?: string) => {
          if (typeof indexedDB === "undefined") return null;
          const files = await listAssistantFiles(jobId).catch(() => []);
          const pdfs = files.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
          const target = requestedFileId ? pdfs.find((f) => f.id === requestedFileId) : pdfs[0];
          if (!target) return null;
          const { metadata, blob } = await getAssistantFile(jobId, target.id);
          const bytes = new Uint8Array(await blob.arrayBuffer());
          return {
            documentId: `attached:${metadata.id}`,
            name: metadata.name,
            kind: "pdf" as const,
            mimeType: "application/pdf",
            sizeBytes: bytes.byteLength,
            sha256: metadata.sha256,
            bytes,
          };
        });
        try {
          resolvedPdf = await resolveAttached(state.job.id, args.fileId);
          usedAttachment = Boolean(resolvedPdf);
        } catch (err) {
          rejectBeforeCommit(err);
        }
      }
      if (!resolvedPdf || resolvedPdf.kind !== "pdf") {
        rejectBeforeCommit(Error("Open a source PDF drawing or attach a PDF plan in this project before running build_design_from_plan_trace."));
      }
      const activePdf = resolvedPdf!;
      const requestedPage = args.page ?? null;
      const cached = getLastPlanTrace(activePdf.sha256);
      let trace: Awaited<ReturnType<typeof generatePlanTrace>>;
      try {
        trace =
          cached && (requestedPage === null || cached.selection.page === requestedPage)
            ? cached
            : await generatePlanTrace(
                activePdf,
                requestedPage,
                undefined,
                fetch,
                lockedTraceScales(state.job.calibrations),
                args.wallThicknessMm,
              );
      } catch (err) {
        rejectBeforeCommit(err);
      }
      const afterTrace = await port.getState();
      try {
        checkProject(afterTrace, args.expectedJobId);
      } catch (err) {
        rejectBeforeCommit(err);
      }
      if (afterTrace.pane !== "sketch") {
        afterTrace.setPane("sketch");
      }
      if (port.openArchitectWorkspace) {
        try {
          await port.openArchitectWorkspace(args.expectedJobId);
        } catch (err) {
          rejectBeforeCommit(err);
        }
      }
      const readDesign = async () => {
        const res = await port.architect("read", { expectedJobId: args.expectedJobId }) as {
          ready?: boolean;
          blocked?: boolean;
          error?: string;
          pendingDraft?: boolean;
          project?: ArchitectProject;
        };
        if (res.ready === false || res.blocked || res.error || !res.project) {
          throw Error(res.error || "Architectural design workspace is not ready.");
        }
        if (res.pendingDraft) {
          throw Error("Finish or cancel the pending architectural draft before rebuilding from plan trace.");
        }
        return res.project;
      };
      let project: ArchitectProject;
      try {
        project = await readDesign();
      } catch (err) {
        rejectBeforeCommit(err);
      }
      preCommitDesignRevision = project!.revision;
      const levelId = project!.levels[0]?.id;
      if (!levelId) rejectBeforeCommit(Error("The active architectural design has no level to build on."));
      const previousCounts = project!.walls.length > 0 || project!.openings.length > 0
        ? { walls: project!.walls.length, openings: project!.openings.length }
        : null;
      const shouldReplace = previousCounts !== null && args.replaceExisting !== false;
      // #210 & #213: Reset stale levels/provenance both when replacing an existing design AND when populating an empty project.
      const shouldClearAndReset = shouldReplace || previousCounts === null;
      const existingTags = shouldClearAndReset ? new Set<string>() : new Set(project!.openings.map(o => o.tag));
      const mmPerPt = trace!.scene.summary.calibration?.mmPerPt;
      const [pdfRoomLabels, pdfCeiling] = await Promise.all([
        mmPerPt && mmPerPt > 0
          ? extractPdfSheetRoomLabels(activePdf.bytes, trace!.selection.page, mmPerPt).catch(() => [])
          : Promise.resolve([]),
        extractPdfCeilingHeightMm(activePdf.bytes).catch(() => null),
      ]);
      const effectiveCeilingMm = args.wallHeightMm ?? pdfCeiling?.heightMm ?? 2400;
      const plan = planTraceToArchitectOperations(trace!.scene, {
        levelId: levelId!,
        wallThicknessMm: args.wallThicknessMm,
        wallHeightMm: effectiveCeilingMm,
        includeSlab: args.includeSlab,
        includeRoof: args.includeRoof,
        existingTags,
        pdfRoomLabels,
      });
      if (plan.operations.length === 0) {
        rejectBeforeCommit(Error(`Plan trace on sheet ${trace!.selection.page} found no buildable walls for Design.`));
      }
      const clearAndResetFields = shouldClearAndReset
        ? {
            clearExisting: true as const,
            designSourceTag: "plan-trace",
            resetLevels: {
              id: levelId!,
              name: "Ground",
              elevationMm: 0,
              heightMm: effectiveCeilingMm,
            },
          }
        : {};
      // Submit walls first (then openings/rooms/slab/roof) within the 200-operation batch limit.
      if (plan.operations.length <= ARCHITECT_BATCH_LIMIT) {
        await port.architect("draw", {
          expectedJobId: args.expectedJobId,
          expectedRevision: project!.revision,
          operations: plan.operations,
          ...clearAndResetFields,
        });
      } else {
        // Chunk carefully keeping walls with their openings inside the first batch when possible.
        for (let offset = 0; offset < plan.operations.length; offset += ARCHITECT_BATCH_LIMIT) {
          project = await readDesign();
          await port.architect("draw", {
            expectedJobId: args.expectedJobId,
            expectedRevision: project.revision,
            operations: plan.operations.slice(offset, offset + ARCHITECT_BATCH_LIMIT),
            ...(offset === 0 ? clearAndResetFields : {}),
          });
        }
      }
      const docKey = `${args.expectedJobId}:${activePdf.documentId ?? ""}`;
      recentPdfReads.delete(docKey);
      recentGeomReads.delete(docKey);
      const finalProject = await readDesign();
      const qualityGate = verifyPlanTraceDesignQuality(finalProject, {
        levelId: levelId!,
        expectedCeilingMm: effectiveCeilingMm,
        expectedRoomCount: plan.roomCount,
        expectedRoofPitchDeg: plan.roofPitchDeg,
        replacedExisting: shouldClearAndReset,
      });
      const qualitySummary = `${qualityGate.passedCount}/${qualityGate.totalCount} quality checks passed (${qualityGate.checks.map((c) => `${c.label}: ${c.passed ? "PASS" : "CHECK"}`).join("; ")})`;
      recentPlanTraceBuilds.set(docKey, {
        at: Date.now(),
        designRevision: finalProject.revision,
        page: trace!.selection.page,
        walls: plan.wallCount,
        doors: plan.doorCount,
        windows: plan.windowCount,
        rooms: qualityGate.metrics.roomCount || plan.roomCount,
        footprintMm: plan.footprintMm,
        ceilingHeightMm: effectiveCeilingMm,
        qualitySummary,
      });
      const doorWindowSchedule = finalProject.openings.length > 0
        ? finalProject.openings.map((o) => ({
            tag: o.tag,
            typeMark: o.typeMark ?? o.tag,
            kind: o.kind,
            openingType: o.openingType ?? (o.kind === "window" ? "sliding-window" : "hinged"),
            widthMm: o.width,
            heightMm: o.height,
            sillMm: o.sill,
          }))
        : plan.openingSchedule.map(({ tag, sourceTag, kind, openingType, widthMm, heightMm, sillMm }) => ({
            tag,
            typeMark: sourceTag,
            kind,
            openingType,
            widthMm,
            heightMm,
            sillMm,
          }));
      const enclosedRooms = detectDesignRooms(finalProject, levelId!);
      const rooms = enclosedRooms.length > 0
        ? enclosedRooms.map((r) => r.name)
        : finalProject.roomTags.length > 0
          ? finalProject.roomTags.map((r) => r.name)
          : plan.roomNames;
      const roomAreas = enclosedRooms.map((r) => ({
        name: r.name,
        areaM2: Math.round(r.areaM2 * 100) / 100,
        perimeterM: Math.round(r.perimeterM * 100) / 100,
      }));
      return text({
        built: true,
        replacedExistingDesign: shouldReplace,
        ...(previousCounts ? { previousCounts } : {}),
        sourceFile: activePdf.name,
        sourceOrigin: usedAttachment ? "attached-pdf" : "project-source-pdf",
        sourceSha256: activePdf.sha256,
        tracedPage: trace!.selection.page,
        footprintMm: plan.footprintMm,
        ceilingHeightMm: effectiveCeilingMm,
        ceilingHeightSource: pdfCeiling?.source ?? (args.wallHeightMm ? "explicit argument" : "default 2400 mm"),
        wallsCreated: plan.wallCount,
        doorsCreated: plan.doorCount,
        windowsCreated: plan.windowCount,
        roomsCreated: rooms.length,
        roomNames: rooms,
        rooms,
        roomAreas,
        slabCreated: plan.slabIncluded,
        roofCreated: plan.roofIncluded,
        roofPitchDeg: plan.roofPitchDeg,
        skippedOpenings: plan.skippedOpenings,
        designRevision: finalProject.revision,
        projectRevision: state.job.revision,
        designSavedAutomatically: true,
        qualityGate,
        qualitySummary,
        groupedScheduleMarks: qualityGate.metrics.groupedScheduleMarks,
        openingSchedule: plan.openingSchedule,
        doorWindowSchedule,
        note: `Design is already built, validated, and saved (${qualitySummary}). (Design revision ${finalProject.revision} is saved independently of project revision ${state.job.revision}; do NOT call save_project.) Report the built footprint, ceiling height, door/window schedule, room count, and quality checks directly to the user now; do NOT call show_design_in_model or capture_workspace_image unless the user explicitly requested a 3D viewer render. Do NOT call read_source_geometry, read_architect_design, save_project, or rebuild again.`,
      });
    }),
    ...[roofDraftTool, ductDraftTool, quantityDraftTool, plumbingDraftTool, roofSheetTool, ductWrapTool].map(adapter => tool(adapter.name, adapter.description,
      objectSchema({ expectedJobId: id, input: adapter.inputSchema }, ['expectedJobId', 'input']), async input => {
        const args = z.object({ expectedJobId: idSchema, input: z.unknown() }).strict().parse(input);
        const state = await port.getState();
        checkProject(state, args.expectedJobId);
        const result = adapter.execute(args.input);
        checkProject(await port.getState(), args.expectedJobId);
        return text({ projectId: state.job.id, projectRevision: state.job.revision, ...result });
      })),
    tool(
      "set_present_mode",
      "View-only control for the mounted 3D Model viewer's Present Mode: toggle Present Mode, set time of day (morning, midday, golden, dusk), architectural glassStyle, frameFinish, landscape, entourage, 24mm tiltShift, reframe camera, or glide to a saved scene (sceneId / sceneName). Does not edit project geometry or write to project files.",
      objectSchema(
        {
          expectedJobId: id,
          enabled: { type: "boolean" },
          timePreset: { enum: ["morning", "midday", "golden", "dusk"] },
          glassStyle: glassStyleSchema,
          frameFinish: frameFinishSchema,
          landscape: { type: "boolean" },
          entourage: { type: "boolean" },
          tiltShift: { type: "boolean" },
          reframe: { type: "boolean" },
          sceneId: { type: "string", minLength: 1, maxLength: 100 },
          sceneName: { type: "string", minLength: 1, maxLength: 80 },
        },
        ["expectedJobId"],
      ),
      async input => {
        const raw = z.object({ expectedJobId: idSchema }).passthrough().parse(input);
        const { expectedJobId, ...payload } = raw;
        const parsed = presentModeControlSchema.parse(payload);
        const state = await port.getState();
        checkProject(state, expectedJobId);
        const scope = activeDraftsmanScope(state);
        if (state.pane !== "model" || !port.presentModeAvailable?.(scope) || !port.setPresentMode) {
          throw Error("Open the Model viewer and wait for it to load before controlling Present Mode.");
        }
        const result = await port.setPresentMode(scope, parsed);
        checkProject(await port.getState(), expectedJobId);
        return text(result);
      },
    ),
    tool(
      "set_street_effects",
      "View-only control for the mounted 3D Model viewer's Present Mode street & lawn shader effects: shade (0-100), gaps (0-100), aggregate (0-100), wear (0-100), Before/After compare divider, or reset to defaults. Does not edit project geometry or write to project files.",
      objectSchema(
        {
          expectedJobId: id,
          shade: { type: "number", minimum: 0, maximum: 100 },
          gaps: { type: "number", minimum: 0, maximum: 100 },
          aggregate: { type: "number", minimum: 0, maximum: 100 },
          wear: { type: "number", minimum: 0, maximum: 100 },
          compare: { type: "boolean" },
          reset: { type: "boolean" },
        },
        ["expectedJobId"],
      ),
      async input => {
        const raw = z.object({ expectedJobId: idSchema }).passthrough().parse(input);
        const { expectedJobId, ...payload } = raw;
        const parsed = streetEffectsControlSchema.parse(payload);
        const state = await port.getState();
        checkProject(state, expectedJobId);
        const scope = activeDraftsmanScope(state);
        if (state.pane !== "model" || !port.presentModeAvailable?.(scope) || !port.setStreetEffects) {
          throw Error("Open the Model viewer and wait for it to load before adjusting Street Effects.");
        }
        const result = await port.setStreetEffects(scope, parsed);
        checkProject(await port.getState(), expectedJobId);
        return text(result);
      },
    ),
    tool(
      "read_gate_status",
      "Evaluate X-Ray's live server-side project readiness gates (G0 Identity, G1 Site & Survey, G2 Statutory Constraints & Holds, G3 Geometry & Scale, G4 Commercial Scope & Pricing, G5 Lossless Backup Parity) straight from persisted project stores, returning exact blockers and legal next tools.",
      objectSchema({ expectedJobId: id }, ["expectedJobId"]),
      async input => {
        const parsed = z.object({ expectedJobId: idSchema }).strict().parse(input);
        const state = await port.getState();
        checkProject(state, parsed.expectedJobId);
        const vector = evaluateProjectGates({
          projectId: state.job.id,
          projectRevision: state.job.revision,
          persistenceHydrated: state.persistenceHydrated,
          persistenceRecoveryBlocked: state.persistenceRecoveryBlocked,
          persistenceError: state.persistenceError,
          job: state.job,
          storage: port.storage as Storage | undefined,
          priceBooksSession: port.priceBooks ? port.priceBooks(state.job.id) : undefined,
        });
        return text(vector);
      },
    ),
    tool(
      "switch_stage",
      "Switch the active MCP workflow stage (all, core, site, design, takeoff, coord, cost, handover) to focus exposed tools via notifications/tools/list_changed and return the stage brief, exposed tools, and any live G0-G5 gate warnings.",
      objectSchema(
        {
          expectedJobId: id,
          stage: { enum: [...ACTIVE_TOOL_STAGES] },
        },
        ["expectedJobId", "stage"],
      ),
      async input => {
        const parsed = z
          .object({
            expectedJobId: idSchema,
            stage: z.enum(ACTIVE_TOOL_STAGES as [ActiveToolStage, ...ActiveToolStage[]]),
          })
          .strict()
          .parse(input);
        const state = await port.getState();
        checkProject(state, parsed.expectedJobId);
        const previousStage = port.getStage?.() ?? "all";
        await port.setStage?.(parsed.stage);
        const vector = evaluateProjectGates({
          projectId: state.job.id,
          projectRevision: state.job.revision,
          persistenceHydrated: state.persistenceHydrated,
          persistenceRecoveryBlocked: state.persistenceRecoveryBlocked,
          persistenceError: state.persistenceError,
          job: state.job,
          storage: port.storage as Storage | undefined,
          priceBooksSession: port.priceBooks ? port.priceBooks(state.job.id) : undefined,
        });
        return text(evaluateStageTransition(previousStage, parsed.stage, vector));
      },
    ),
    tool(
      "update_site_survey",
      "Fill or update the Site & Survey form for the active project (lot/plan, address, council, datum, surveyor sign-off reference, overlays, setbacks, height & site-cover caps, or load the Lot 412 benchmark draft). Auto-opens the target pane, drives X-Ray's live AI mouse across the Site & Survey form fields and updates Checks live. Never set surveySigned true unless the user explicitly supplied verified surveyor sign-off.",
      objectSchema(
        {
          expectedJobId: id,
          loadPreset: { enum: ["lot412-draft"] },
          lotPlan: { type: "string", maxLength: 120 },
          address: { type: "string", maxLength: 240 },
          council: { type: "string", maxLength: 160 },
          datum: { type: "string", maxLength: 120 },
          surveyorRef: { type: "string", maxLength: 160 },
          surveySigned: { type: "boolean" },
          bushfireOverlay: { type: "string", maxLength: 120 },
          landslideOverlay: { type: "string", maxLength: 160 },
          siteClass: { type: "string", maxLength: 160 },
          maxSiteCoverPct: { type: "number", minimum: 1, maximum: 100 },
          eaveIncludedInSiteCover: { type: "boolean" },
          maxBuildingHeightM: { type: "number", minimum: 1, maximum: 300 },
          frontSetbackMm: { type: "number", minimum: 0, maximum: 100000 },
          rearSetbackMm: { type: "number", minimum: 0, maximum: 100000 },
          sideSetbackMm: { type: "number", minimum: 0, maximum: 100000 },
          notes: { type: "string", maxLength: 4000 },
        },
        ["expectedJobId"],
      ),
      async input => {
        const parsed = updateSiteSurveySchema.parse(input);
        const state = await port.getState();
        checkProject(state, parsed.expectedJobId);
        ensureFormPane(state, "update_site_survey");
        const result = executeUpdateSiteSurvey(state.job.id, parsed, port.storage as Storage | undefined);
        checkProject(await port.getState(), parsed.expectedJobId);
        return text(result);
      },
    ),
    tool(
      "create_bcf_issue",
      "Create a BCF 2.1 coordination issue or engineering hold on the active project, linked to the project's IFC model with a viewpoint snapshot. Auto-opens the target pane, drives X-Ray's live AI mouse across the BCF Issues form and travels inside v4 workspace backups.",
      objectSchema(
        {
          expectedJobId: id,
          title: { type: "string", minLength: 1, maxLength: 255 },
          description: { type: "string", maxLength: 4000 },
          topicType: { enum: ["Issue", "Clash", "Request", "Remark"] },
          topicStatus: { enum: ["Open", "In Progress", "Resolved", "Closed"] },
          author: { type: "string", minLength: 1, maxLength: 120 },
          comment: { type: "string", minLength: 1, maxLength: 4000 },
        },
        ["expectedJobId", "title"],
      ),
      async input => {
        const parsed = createBcfIssueToolSchema.parse(input);
        const state = await port.getState();
        checkProject(state, parsed.expectedJobId);
        ensureFormPane(state, "create_bcf_issue");
        const result = executeCreateBcfIssue(state.job.id, parsed, { storage: port.storage as Storage | undefined });
        checkProject(await port.getState(), parsed.expectedJobId);
        return text(result);
      },
    ),
    tool(
      "add_priced_line",
      "Add a typed priced line to the active project's Estimate worksheet (description, quantity, unit, rate, currency, and explicit GST/tax basis including 0% GST-free lines). Auto-opens Estimate, drives X-Ray's live AI mouse across the Estimate form. Adds draft lines only; never issues or sends a quote externally.",
      objectSchema(
        {
          expectedJobId: id,
          description: { type: "string", minLength: 1, maxLength: 400 },
          quantity: { oneOf: [{ type: "string" }, { type: "number" }] },
          unit: { type: "string", minLength: 1, maxLength: 40 },
          rate: { oneOf: [{ type: "string" }, { type: "number" }] },
          taxBasis: { enum: ["exclusive", "inclusive", "unspecified"] },
          taxPercent: { oneOf: [{ type: "string" }, { type: "number" }, { type: "null" }] },
          currency: { type: "string", pattern: "^[A-Z]{3}$" },
        },
        ["expectedJobId", "description", "quantity", "unit", "rate"],
      ),
      async input => {
        const parsed = addPricedLineToolSchema.parse(input);
        const state = await port.getState();
        checkProject(state, parsed.expectedJobId);
        ensureFormPane(state, "add_priced_line");
        const result = await executeAddPricedLine(state.job.id, parsed, {
          readSession: port.priceBooks,
          notifyChanged: port.priceBooksChanged,
        });
        checkProject(await port.getState(), parsed.expectedJobId);
        return text(result);
      },
    ),
    tool(
      "update_scope_checklist",
      "Update the Checks Scope Completeness Checklist for the active project: select job type (house, fitout, fence, none) and mark applicable trades N/A with an explicit reason (or clear N/A overrides). Auto-opens Checks and drives X-Ray's live AI mouse across Checks controls.",
      objectSchema(
        {
          expectedJobId: id,
          jobType: { enum: ["none", "house", "fitout", "fence"] },
          markNa: {
            type: "array",
            maxItems: 30,
            items: objectSchema(
              {
                tradeKey: { type: "string", minLength: 1, maxLength: 60 },
                note: { type: "string", maxLength: 300 },
              },
              ["tradeKey"],
            ),
          },
          clearNa: { type: "array", maxItems: 30, items: { type: "string", minLength: 1, maxLength: 60 } },
        },
        ["expectedJobId"],
      ),
      async input => {
        const parsed = updateScopeChecklistToolSchema.parse(input);
        const state = await port.getState();
        checkProject(state, parsed.expectedJobId);
        ensureFormPane(state, "update_scope_checklist");
        const result = executeUpdateScopeChecklist(state.job.id, parsed, port.storage as Storage | undefined);
        checkProject(await port.getState(), parsed.expectedJobId);
        return text(result);
      },
    ),
    tool(
      "add_project_memory_note",
      "Record one or more short factual project memory notes in 'What X-Ray remembers' for the active project (carried into future chats and v4 workspace backups). Drives X-Ray's live AI mouse to the Project Memory input.",
      objectSchema(
        {
          expectedJobId: id,
          note: { type: "string", minLength: 1, maxLength: 400 },
          notes: { type: "array", minItems: 1, maxItems: 64, items: { type: "string", minLength: 1, maxLength: 400 } },
        },
        ["expectedJobId"],
      ),
      async input => {
        const parsed = addProjectMemoryNoteToolSchema.parse(input);
        const state = await port.getState();
        checkProject(state, parsed.expectedJobId);
        const result = await executeAddProjectMemoryNote(state.job.id, parsed);
        checkProject(await port.getState(), parsed.expectedJobId);
        return text(result);
      },
    ),
    tool(
      "run_mep_coordination",
      "Run live 3D A* MEP multi-trade service routing (HVAC, Electrical, Plumbing, Fire) through X-Ray's Python coordination engine against the active saved design's real walls, columns, beams, slabs, footings, and roof trusses, AND return deterministic service-point clash findings (footing-clash, door-swing-clash, gutter-without-downpipe). On multi-storey buildings (2+ levels), omitting mode automatically runs 'per-storey-batch' — zoning every floor (up to 64 storeys) tightly so skyscrapers route every floor cleanly without hitting the single-zone 125,000-point grid cap. Modes: 'per-storey-batch' (all floors in one multi-zone batch), 'multi-trade-starter' (4 coordinated trades on one level; pass optional levelId), 'from-service-points' (routes from placed servicePoints), or 'custom' (pass a validated xray.services/v1 customSpec). Read-only analysis — does not mutate the project; use edit_architect_elements (move-service-point) to resolve any clashes reported.",
      objectSchema(
        {
          expectedJobId: id,
          mode: { enum: ["multi-trade-starter", "per-storey-batch", "from-service-points", "custom"] },
          levelId: id,
          clearanceMm: { type: "integer", minimum: 0, maximum: 5000 },
          extraObstacles: {
            type: "array",
            maxItems: 64,
            items: objectSchema(
              {
                id: { type: "string", pattern: "^(?!XR-)[a-zA-Z][a-zA-Z0-9_-]{0,19}$" },
                box: {
                  type: "array",
                  minItems: 2,
                  maxItems: 2,
                  items: { type: "array", minItems: 3, maxItems: 3, items: { type: "integer", minimum: -10000000, maximum: 10000000 } },
                },
              },
              ["id", "box"],
            ),
          },
          customSpec: { type: "object", additionalProperties: true },
        },
        ["expectedJobId"],
      ),
      async input => {
        const mepInputSchema = z.object({
          expectedJobId: idSchema,
          mode: z.enum(["multi-trade-starter", "per-storey-batch", "from-service-points", "custom"]).optional(),
          levelId: idSchema.optional(),
          clearanceMm: z.number().int().min(0).max(5000).optional(),
          extraObstacles: z.array(
            z.object({
              id: z.string().regex(/^(?!XR-)[a-z][a-z0-9_-]{0,19}$/i),
              box: z.tuple([
                z.tuple([z.number().int(), z.number().int(), z.number().int()]),
                z.tuple([z.number().int(), z.number().int(), z.number().int()]),
              ]),
            }).strict(),
          ).max(64).optional(),
          customSpec: z.unknown().optional(),
        }).strict();
        const args = mepInputSchema.parse(input);
        const state = await port.getState();
        checkProject(state, args.expectedJobId);
        if (!port.architectAvailable()) {
          if (!port.openArchitectWorkspace) {
            throw Error("Open Design (Sketch) before running MEP coordination.");
          }
          state.setPane("sketch");
          await port.openArchitectWorkspace(args.expectedJobId);
        }
        const read = await port.architect("read", { expectedJobId: args.expectedJobId }) as {
          project?: ArchitectProject;
          ready?: boolean;
          blocked?: boolean;
          error?: string | null;
          pendingDraft?: boolean;
        };
        if (read.ready === false || read.blocked || read.error || !read.project) {
          throw Error(read.error || "Architectural design workspace is not ready.");
        }
        if (read.pendingDraft) {
          throw Error("Finish or cancel the pending architectural draft before running MEP coordination.");
        }
        const project = read.project;
        const servicePointClashes = checkServicePoints(project);
        const footingClashes = servicePointClashes.filter(c => c.kind === "footing-clash");
        const doorSwingClashes = servicePointClashes.filter(c => c.kind === "door-swing-clash");
        const gutterWarnings = servicePointClashes.filter(c => c.kind === "gutter-without-downpipe");
        const clashPayload = {
          counts: {
            levels: project.levels.length,
            footings: (project.footings ?? []).length,
            trusses: (project.trusses ?? []).length,
            servicePoints: (project.servicePoints ?? []).length,
          },
          clashCounts: {
            total: servicePointClashes.length,
            errors: servicePointClashes.filter(c => c.severity === "error").length,
            warnings: servicePointClashes.filter(c => c.severity === "warning").length,
            footingClashes: footingClashes.length,
            doorSwingClashes: doorSwingClashes.length,
            gutterWithoutDownpipe: gutterWarnings.length,
          },
          servicePointClashes: servicePointClashes.slice(0, 40).map(c => ({
            id: c.id,
            kind: c.kind,
            severity: c.severity,
            ...(c.servicePointId ? { servicePointId: c.servicePointId } : {}),
            ...(c.otherElementId ? { otherElementId: c.otherElementId } : {}),
            message: c.message,
          })),
        };

        const mepPhysics = runMepPhysicsSizing(project);
        const verticalRiserRoutes = verticalRisersToStudyRoutes(mepPhysics.risers);
        const effectiveMode = args.mode ?? (project.levels.length >= 2 && !args.levelId ? "per-storey-batch" : "multi-trade-starter");

        if (effectiveMode === "per-storey-batch") {
          const seededBatch = seedMultiStoreyBatch(project, { clearance: args.clearanceMm });
          const batchRunner = port.runServiceBatch ?? requestServiceBatch;
          const batchResult = await batchRunner({ project: seededBatch.batch, design: project });
          checkProject(await port.getState(), args.expectedJobId);
          const { report } = batchResult;
          let persistedTo3d = false;
          let persistedRouteCount = 0;
          if ((report.routedCount > 0 || verticalRiserRoutes.length > 0) && port.saveServiceStudy) {
            try {
              const study = createBatchServiceStudy(project, seededBatch.batch, report, verticalRiserRoutes);
              persistedTo3d = Boolean(await port.saveServiceStudy(project, study));
              if (persistedTo3d) persistedRouteCount = study.routes.length;
            } catch {
              // Keep routing report even if persistence is skipped (e.g., read-only or mock report without points).
            }
          }
          return text({
            status: report.status,
            mode: "per-storey-batch",
            designRevision: project.revision,
            designSha256: report.designSha256 ?? null,
            seedSummary: seededBatch.summary,
            persistedTo3d,
            persistedRouteCount,
            verticalRiserCount: verticalRiserRoutes.length,
            zoneCount: report.zones.length,
            routedCount: report.routedCount,
            blockedCount: report.blocked.length,
            failedCount: report.failed.length,
            blocked: report.blocked.slice(0, 40),
            failed: report.failed.slice(0, 40),
            routedLengthMm: report.routedLengthMm,
            routedLengthMmByTrade: report.routedLengthMmByTrade ?? {},
            modelledObstacleCount: report.obstacles.length,
            mepPhysics: {
              standards: mepPhysics.standards,
              summary: mepPhysics.summary,
              risers: mepPhysics.risers,
              issues: mepPhysics.issues.slice(0, 20),
            },
            zones: report.zones.map(z => ({
              id: z.id,
              status: z.status,
              routedLengthMm: z.routedLengthMm ?? null,
              ...(z.reason ? { reason: z.reason } : {}),
            })),
            ...clashPayload,
            scope: report.scope,
          });
        }

        let spec: RoutingSpec;
        let seedSummary: string;
        if (effectiveMode === "custom") {
          if (!args.customSpec) throw Error("customSpec is required when mode is 'custom'.");
          spec = routingSpecSchema.parse(args.customSpec);
          seedSummary = "Custom xray.services/v1 routing spec.";
        } else if (effectiveMode === "from-service-points") {
          const seeded = seedFromDesignServices(project, { clearance: args.clearanceMm });
          spec = seeded.spec;
          seedSummary = seeded.summary;
        } else {
          const seeded = seedMultiTradeStarter(project, { clearance: args.clearanceMm, levelId: args.levelId });
          spec = seeded.spec;
          seedSummary = seeded.summary;
        }
        if (args.extraObstacles?.length) {
          const mergedObstacles = [...spec.obstacles, ...args.extraObstacles];
          const lo: [number, number, number] = [...spec.bounds[0]] as [number, number, number];
          const hi: [number, number, number] = [...spec.bounds[1]] as [number, number, number];
          for (const obs of args.extraObstacles) {
            for (let k = 0; k < 3; k++) {
              lo[k] = Math.min(lo[k], obs.box[0][k] - 200);
              hi[k] = Math.max(hi[k], obs.box[1][k] + 200);
            }
          }
          spec = routingSpecSchema.parse({
            ...spec,
            bounds: [lo, hi],
            obstacles: mergedObstacles,
          });
        }
        const runner = port.runServiceRouting ?? requestServiceRouting;
        const result = await runner(spec, project);
        checkProject(await port.getState(), args.expectedJobId);
        const { report } = result;
        let persistedTo3d = false;
        let persistedRouteCount = 0;
        if (report.status === "routed" && port.saveServiceStudy) {
          try {
            const study = createServiceStudy(project, spec, report);
            persistedTo3d = Boolean(await port.saveServiceStudy(project, study));
            if (persistedTo3d) persistedRouteCount = study.routes.length;
          } catch {
            // Keep routing report even if persistence is skipped (e.g., mock report without full hashes).
          }
        }
        return text({
          status: report.status,
          mode: effectiveMode,
          designRevision: project.revision,
          designSha256: report.designSha256 ?? null,
          seedSummary,
          persistedTo3d,
          persistedRouteCount,
          routedCount: report.services.filter(s => s.status === "routed").length,
          blockedCount: report.blocked.length,
          blocked: report.blocked,
          routedLengthMm: report.routedLengthMm,
          modelledObstacleCount: report.obstacles?.length ?? 0,
          services: report.services.map(s => ({
            id: s.id,
            trade: s.trade,
            status: s.status,
            lengthMm: s.lengthMm,
            bends: s.bends,
            ...(s.reason ? { reason: s.reason } : {}),
          })),
          mepPhysics: {
            standards: mepPhysics.standards,
            summary: mepPhysics.summary,
            risers: mepPhysics.risers,
            issues: mepPhysics.issues.slice(0, 20),
          },
          ...clashPayload,
          scope: report.scope,
        });
      },
    ),
    tool(
      "generate_parametric_tower",
      "Generate a complete, collision-free, grid-aligned enterprise multi-storey building or high-rise tower in Design in one atomic step. Builds true negative-RL AS 2890.1 basement carpark levels (with bay/aisle drafting and ramp zones), podium + transfer beams, curtain-wall tower storeys, continuous structural column grids, deep bored piers, passenger + NCC E3.4 firefighter lifts, 2 remote NCC D1/D2 fire-isolated concrete escape stairs with nominal going/riser geometry, AS 1428.1 lift lobbies, accessible WCs, aligned MEP vertical riser shafts, and roof plant/downpipes. Auto-fits 2D & 3D views and commits atomically (undoable). Follow with run_structural_analysis, run_code_compliance_audit, run_mep_coordination, and run_qs_cost_plan.",
      objectSchema(
        {
          expectedJobId: id,
          expectedRevision: { type: "integer", minimum: 1 },
          name: { type: "string", minLength: 1, maxLength: 160 },
          address: { type: "string", maxLength: 300 },
          occupancy: { enum: ["office", "residential", "mixed-use", "hotel"] },
          gridBayXMm: { type: "number", minimum: 4800, maximum: 12000 },
          gridBayYMm: { type: "number", minimum: 4800, maximum: 12000 },
          baysX: { type: "integer", minimum: 3, maximum: 8 },
          baysY: { type: "integer", minimum: 3, maximum: 6 },
          basementLevels: { type: "integer", minimum: 0, maximum: 4 },
          podiumLevels: { type: "integer", minimum: 1, maximum: 5 },
          towerLevels: { type: "integer", minimum: 1, maximum: 60 },
          basementHeightMm: { type: "number", minimum: 2600, maximum: 4500 },
          groundHeightMm: { type: "number", minimum: 3000, maximum: 7500 },
          podiumHeightMm: { type: "number", minimum: 2800, maximum: 5500 },
          towerHeightMm: { type: "number", minimum: 2700, maximum: 4800 },
          towerFacade: { enum: ["curtain-wall-150", "concrete-200", "blockwork-140"] },
          podiumFacade: { enum: ["concrete-200", "curtain-wall-150", "blockwork-140"] },
          passengerLifts: { type: "integer", minimum: 1, maximum: 6 },
          includeFitout: { type: "boolean" },
          includeCarparkLayout: { type: "boolean" },
          includePiers: { type: "boolean" },
          pierDiameterMm: { type: "number", minimum: 450, maximum: 2400 },
          pierDepthMm: { type: "number", minimum: 3000, maximum: 25000 },
          concreteGrade: { type: "string", maxLength: 60 },
        },
        ["expectedJobId"],
      ),
      async input => {
        const parsed = z
          .object({
            expectedJobId: idSchema,
            expectedRevision: z.number().int().positive().optional(),
          })
          .passthrough()
          .parse(input);
        const { expectedJobId, expectedRevision, ...specRaw } = parsed;
        const spec = parametricTowerSpecSchema.parse(specRaw);
        const state = await port.getState();
        checkProject(state, expectedJobId);
        if (!port.architectAvailable()) {
          if (state.pane !== "sketch" && !state.pending?.length && !state.calibrationCapture) state.setPane("sketch");
          if (port.openArchitectWorkspace) await port.openArchitectWorkspace(expectedJobId);
        }
        const read = (await port.architect("read", { expectedJobId })) as {
          ready?: boolean;
          project?: ArchitectProject;
          blocked?: boolean;
          error?: string | null;
          pendingDraft?: boolean;
        };
        if (read.ready === false || read.blocked || read.error || !read.project) {
          throw Error(read.error || "Architectural design workspace is not ready.");
        }
        if (read.pendingDraft) throw Error("Finish or cancel the pending architectural draft first.");
        const currentRev = read.project.revision;
        if (expectedRevision !== undefined && expectedRevision !== currentRev) {
          throw Error(`Design revision changed (expected ${expectedRevision}, live ${currentRev}). Read the design again.`);
        }
        const generated = generateParametricTower(read.project, spec);
        const commitResult = (await port.architect("replace", {
          expectedJobId,
          expectedRevision: currentRev,
          draft: generated.project,
          label: `Generated ${spec.name} (${generated.summary.totalLevels} levels)`,
        })) as { saved?: boolean; designRevision?: number; revision?: number };
        const savedRev = commitResult?.designRevision ?? commitResult?.revision ?? generated.project.revision;
        return text({
          saved: commitResult?.saved ?? true,
          designRevision: savedRev,
          summary: generated.summary,
          counts: {
            levels: generated.project.levels.length,
            walls: generated.project.walls.length,
            openings: generated.project.openings.length,
            slabs: generated.project.slabs.length,
            columns: (generated.project.columns ?? []).length,
            beams: (generated.project.beams ?? []).length,
            footings: (generated.project.footings ?? []).length,
            elevators: (generated.project.elevators ?? []).length,
            stairs: (generated.project.stairs ?? []).length,
            servicePoints: (generated.project.servicePoints ?? []).length,
          },
          recommendedNextTools: [
            "run_structural_analysis",
            "run_code_compliance_audit",
            "run_mep_coordination",
            "run_qs_cost_plan",
          ],
        });
      },
    ),
    tool(
      "run_structural_analysis",
      "Run real deterministic AS/NZS 1170.0/1170.1/1170.2 (Regions A/B/C/D wind base shear, overturning & H/500 drift), AS 3600/4100 column axial+slenderness, flat-slab punching shear (Cl 9.2), beam & transfer-beam bending/shear/deflection, and AS 2159 bored-pier bearing checks against the live authored design. Set autoSize: true to deterministically resize every failing column, beam, transfer beam, or pier in Design and return the exact before/after DCR plus live AIQS cost delta in AUD.",
      objectSchema(
        {
          expectedJobId: id,
          expectedRevision: { type: "integer", minimum: 1 },
          occupancy: { enum: ["office", "residential", "mixed-use", "hotel"] },
          windRegion: { enum: ["A", "B", "C", "D"] },
          terrainCategory: { enum: ["TC2", "TC3", "TC4"] },
          soilProfile: { enum: ["greywacke-rock", "basalt-rock", "dense-sand", "stiff-clay-class-p"] },
          concreteGradeMpa: { type: "number", minimum: 25, maximum: 100 },
          maxTargetDcr: { type: "number", minimum: 0.5, maximum: 1.0 },
          autoSize: { type: "boolean" },
        },
        ["expectedJobId"],
      ),
      async input => {
        const args = z
          .object({
            expectedJobId: idSchema,
            expectedRevision: z.number().int().positive().optional(),
            occupancy: z.enum(["office", "residential", "mixed-use", "hotel"]).optional(),
            windRegion: z.enum(["A", "B", "C", "D"]).optional(),
            terrainCategory: z.enum(["TC2", "TC3", "TC4"]).optional(),
            soilProfile: z.enum(["greywacke-rock", "basalt-rock", "dense-sand", "stiff-clay-class-p"]).optional(),
            concreteGradeMpa: z.number().min(25).max(100).optional(),
            maxTargetDcr: z.number().min(0.5).max(1.0).optional(),
            autoSize: z.boolean().optional(),
          })
          .strict()
          .parse(input);
        const state = await port.getState();
        checkProject(state, args.expectedJobId);
        if (!port.architectAvailable()) {
          if (state.pane !== "sketch" && !state.pending?.length && !state.calibrationCapture) state.setPane("sketch");
          if (port.openArchitectWorkspace) await port.openArchitectWorkspace(args.expectedJobId);
        }
        const read = (await port.architect("read", { expectedJobId: args.expectedJobId })) as {
          ready?: boolean;
          project?: ArchitectProject;
          blocked?: boolean;
          error?: string | null;
          pendingDraft?: boolean;
        };
        if (read.ready === false || read.blocked || read.error || !read.project) {
          throw Error(read.error || "Architectural design workspace is not ready.");
        }
        if (read.pendingDraft) throw Error("Finish or cancel the pending architectural draft first.");
        const project = read.project;
        if (args.expectedRevision !== undefined && args.expectedRevision !== project.revision) {
          throw Error(`Design revision changed (expected ${args.expectedRevision}, live ${project.revision}).`);
        }
        const opts = {
          occupancy: args.occupancy,
          windRegion: args.windRegion,
          terrainCategory: args.terrainCategory,
          soilProfile: args.soilProfile,
          concreteGradeMpa: args.concreteGradeMpa,
          maxTargetDcr: args.maxTargetDcr,
        };
        const initialReport = runStructuralAnalysis(project, opts);
        if (!args.autoSize || initialReport.summary.overallStatus === "PASS") {
          return text({
            autoSized: false,
            saved: false,
            designRevision: project.revision,
            standards: initialReport.standards,
            summary: initialReport.summary,
            wind: initialReport.wind,
            failingColumns: initialReport.columns.filter(c => c.status === "FAIL").slice(0, 20),
            failingBeams: initialReport.beams.filter(b => b.status === "FAIL").slice(0, 20),
            failingPunching: initialReport.punchingShear.filter(p => p.status === "FAIL").slice(0, 20),
            failingPiers: initialReport.piers.filter(p => p.status === "FAIL").slice(0, 20),
            governingColumns: [...initialReport.columns].sort((a, b) => b.dcr - a.dcr).slice(0, 6),
            governingBeams: [...initialReport.beams].sort((a, b) => b.dcr - a.dcr).slice(0, 6),
            governingPiers: [...initialReport.piers].sort((a, b) => b.dcr - a.dcr).slice(0, 4),
            disclaimer: initialReport.disclaimer,
          });
        }

        const costBefore = runAiqsCostPlan(project, { occupancy: args.occupancy });
        const resized = autoSizeFailingStructuralMembers(project, opts);
        const commitResult = (await port.architect("replace", {
          expectedJobId: args.expectedJobId,
          expectedRevision: project.revision,
          draft: resized.project,
          label: `Auto-sized ${resized.changes.length} structural members`,
        })) as { saved?: boolean; designRevision?: number; revision?: number };
        const savedRev = commitResult?.designRevision ?? commitResult?.revision ?? resized.project.revision;
        const costAfter = runAiqsCostPlan(resized.project, { occupancy: args.occupancy });
        const costDelta = compareAiqsCostPlans(costBefore, costAfter);

        return text({
          autoSized: true,
          saved: commitResult?.saved ?? true,
          designRevision: savedRev,
          standards: resized.after.standards,
          beforeSummary: resized.before.summary,
          afterSummary: resized.after.summary,
          wind: resized.after.wind,
          changedMembersCount: resized.changes.length,
          changes: resized.changes.slice(0, 30),
          costDelta,
          disclaimer: resized.after.disclaimer,
        });
      },
    ),
    tool(
      "run_code_compliance_audit",
      "Run true 2D navigable-grid multi-source Dijkstra path-of-travel egress audit (NCC D1.4 20 m / 40 m around walls & shafts through actual doors, NCC D1.6 aggregate exit width, AS 2419 36 m fire hydrant reach, NCC D2.13 stair riser/going/2R+G ergonomics, and AS 1428.1 door clear width >= 850 mm & 1540x2070 mm lift lobby wheelchair turning circle) across every floor of the live design.",
      objectSchema(
        {
          expectedJobId: id,
          occupancy: { enum: ["office", "residential", "mixed-use", "hotel"] },
          cellSizeMm: { type: "number", minimum: 250, maximum: 1500 },
        },
        ["expectedJobId"],
      ),
      async input => {
        const args = z
          .object({
            expectedJobId: idSchema,
            occupancy: z.enum(["office", "residential", "mixed-use", "hotel"]).optional(),
            cellSizeMm: z.number().min(250).max(1500).optional(),
          })
          .strict()
          .parse(input);
        const state = await port.getState();
        checkProject(state, args.expectedJobId);
        if (!port.architectAvailable()) {
          if (state.pane !== "sketch" && !state.pending?.length && !state.calibrationCapture) state.setPane("sketch");
          if (port.openArchitectWorkspace) await port.openArchitectWorkspace(args.expectedJobId);
        }
        const read = (await port.architect("read", { expectedJobId: args.expectedJobId })) as {
          ready?: boolean;
          project?: ArchitectProject;
          blocked?: boolean;
          error?: string | null;
          pendingDraft?: boolean;
        };
        if (read.ready === false || read.blocked || read.error || !read.project) {
          throw Error(read.error || "Architectural design workspace is not ready.");
        }
        const report = runEgressAndAccessAudit(read.project, {
          occupancy: args.occupancy,
          cellSizeMm: args.cellSizeMm,
        });
        return text({
          ...report,
          floors: report.floors.slice(0, 60),
          accessibilityFindings: report.accessibilityFindings.slice(0, 40),
        });
      },
    ),
    tool(
      "run_qs_cost_plan",
      "Compute a composite AIQS / NRM elemental quantity surveying cost plan directly from the live 3D/2D authored geometry (AUD 2026 SE QLD / Gold Coast commercial rates). Computes GFA, basement GFA, core deduction, Net Lettable Area (NLA), Net-to-Gross efficiency %, concrete m3, formwork m2, reinforcement tonnes (kg/m3), unitised curtain-wall facade m2, vertical transport per stop, basement excavation & contiguous pile shoring, physics-sized MEP trades, preliminaries, margin, contingency, GST, and exact element ID traceability.",
      objectSchema(
        {
          expectedJobId: id,
          occupancy: { enum: ["office", "residential", "mixed-use", "hotel"] },
          region: { type: "string", maxLength: 120 },
          preliminariesPct: { type: "number", minimum: 0, maximum: 40 },
          marginPct: { type: "number", minimum: 0, maximum: 30 },
          contingencyPct: { type: "number", minimum: 0, maximum: 30 },
        },
        ["expectedJobId"],
      ),
      async input => {
        const args = z
          .object({
            expectedJobId: idSchema,
            occupancy: z.enum(["office", "residential", "mixed-use", "hotel"]).optional(),
            region: z.string().trim().max(120).optional(),
            preliminariesPct: z.number().min(0).max(40).optional(),
            marginPct: z.number().min(0).max(30).optional(),
            contingencyPct: z.number().min(0).max(30).optional(),
          })
          .strict()
          .parse(input);
        const state = await port.getState();
        checkProject(state, args.expectedJobId);
        if (!port.architectAvailable()) {
          if (state.pane !== "sketch" && !state.pending?.length && !state.calibrationCapture) state.setPane("sketch");
          if (port.openArchitectWorkspace) await port.openArchitectWorkspace(args.expectedJobId);
        }
        const read = (await port.architect("read", { expectedJobId: args.expectedJobId })) as {
          ready?: boolean;
          project?: ArchitectProject;
          blocked?: boolean;
          error?: string | null;
          pendingDraft?: boolean;
        };
        if (read.ready === false || read.blocked || read.error || !read.project) {
          throw Error(read.error || "Architectural design workspace is not ready.");
        }
        const report = runAiqsCostPlan(read.project, {
          occupancy: args.occupancy,
          region: args.region,
          preliminariesPct: args.preliminariesPct,
          marginPct: args.marginPct,
          contingencyPct: args.contingencyPct,
        });
        return text({
          schema: report.schema,
          designId: report.designId,
          designRevision: report.designRevision,
          currency: report.currency,
          region: report.region,
          standards: report.standards,
          metrics: report.metrics,
          totals: report.totals,
          tradePackages: report.tradePackages.map(pkg => ({
            code: pkg.code,
            name: pkg.name,
            subtotalAud: pkg.subtotalAud,
            percentOfTradeCost: pkg.percentOfTradeCost,
            lines: pkg.lines.map(l => ({
              code: l.code,
              trade: l.trade,
              description: l.description,
              quantity: l.quantity,
              unit: l.unit,
              rateAud: l.rateAud,
              subtotalAud: l.subtotalAud,
              elementCount: l.elementIds.length,
              sampleElementIds: l.elementIds.slice(0, 5),
              basis: l.basis,
            })),
          })),
          disclaimer: report.disclaimer,
        });
      },
    ),
    tool(
      "xray_bootstrap",
      "Call first in any new session or connected AI app (ChatGPT, Claude, Codex, Cursor, Gemini). Returns active project identity, workspace pane, live G0..G5 readiness gates, active MCP governance policy (Grant Level, Plan Mode, Tool Groups), any open engineering run checkpoint, and the ordered engineering workflow playbook.",
      objectSchema({}, []),
      async () => {
        const state = await port.getState();
        const gates = evaluateProjectGates({
          projectId: state.job.id,
          projectRevision: state.job.revision,
          persistenceHydrated: state.persistenceHydrated,
          persistenceRecoveryBlocked: state.persistenceRecoveryBlocked,
          persistenceError: state.persistenceError,
          job: state.job,
          storage: (port.storage ?? null) as Storage | null,
          priceBooksSession: port.priceBooks ? port.priceBooks(state.job.id) : null,
        });
        const runs = getRunState(state.job.id, undefined, port.storage);
        const governance = useMcpGovernance.getState().policy;
        return text({
          server: "xray-workspace",
          catalog: XRAY_MCP_CATALOG_VERSION,
          project: {
            id: state.job.id,
            name: displayProjectName(state.job.name),
            revision: state.job.revision,
            pane: state.pane,
            hydration: state.hydrationStatus,
            documentCount: state.job.documents.length,
          },
          governance,
          gates: {
            passedCount: gates.passedCount,
            totalGates: gates.totalGates,
            blockingGates: gates.blockingGates,
            holdGates: gates.holdGates,
            recommendedNextTools: gates.recommendedNextTools,
          },
          runState: {
            openRunCount: runs.openRuns.length,
            activeRun: runs.activeRun,
            nextAction: runs.nextAction,
          },
          playbook: XRAY_ENGINEERING_PLAYBOOK,
        });
      },
    ),
    tool(
      "get_engineering_playbook",
      "Return X-Ray's deterministic engineering workflow recipes (High-Rise Parametric Tower, Structural Analysis & Auto-Size, NCC 2D Dijkstra Egress, MEP Vertical Risers, AIQS Cost Plan, Plan-Trace Takeoff) and hard professional boundaries.",
      objectSchema({}, []),
      async () => text(XRAY_ENGINEERING_PLAYBOOK),
    ),
    tool(
      "get_run_state",
      "Read open multi-step engineering runs for the current project so work survives dropped connections, new chats, or switching between ChatGPT and Claude.",
      objectSchema({ expectedJobId: id, runId: id }, ["expectedJobId"]),
      async input => {
        const args = z.object({ expectedJobId: idSchema, runId: idSchema.optional() }).strict().parse(input);
        checkProject(await port.getState(), args.expectedJobId);
        return text(getRunState(args.expectedJobId, args.runId, port.storage));
      },
    ),
    tool(
      "start_run",
      "Start a durable multi-step engineering run on this project (or replay an existing open run of the same kind/idempotencyKey).",
      objectSchema(
        {
          expectedJobId: id,
          kind: { type: "string", minLength: 1, maxLength: 60 },
          title: { type: "string", minLength: 1, maxLength: 200 },
          steps: {
            type: "array",
            minItems: 1,
            maxItems: 30,
            items: objectSchema(
              { key: { type: "string", minLength: 1, maxLength: 60 }, title: { type: "string", minLength: 1, maxLength: 160 } },
              ["key", "title"],
            ),
          },
          idempotencyKey: { type: "string", minLength: 1, maxLength: 120 },
        },
        ["expectedJobId", "kind", "title", "steps"],
      ),
      async input => {
        const raw = input as Record<string, unknown>;
        checkProject(await port.getState(), typeof raw?.expectedJobId === "string" ? raw.expectedJobId : undefined);
        return text(startRun(raw as Parameters<typeof startRun>[0], port.storage));
      },
    ),
    tool(
      "claim_step",
      "Claim a pending step in an open engineering run (returns a deterministic writeKey; pass takeOver: true to resume a step left by another chat or model).",
      objectSchema(
        {
          expectedJobId: id,
          runId: id,
          stepKey: { type: "string", minLength: 1, maxLength: 60 },
          actor: { type: "string", minLength: 1, maxLength: 80 },
          takeOver: { type: "boolean" },
        },
        ["expectedJobId", "runId", "stepKey"],
      ),
      async input => {
        const raw = input as Record<string, unknown>;
        checkProject(await port.getState(), typeof raw?.expectedJobId === "string" ? raw.expectedJobId : undefined);
        return text(claimStep(raw as Parameters<typeof claimStep>[0], port.storage));
      },
    ),
    tool(
      "complete_step",
      "Record a verified step completion (or failure) in an open engineering run and advance nextAction.",
      objectSchema(
        {
          expectedJobId: id,
          runId: id,
          stepKey: { type: "string", minLength: 1, maxLength: 60 },
          resultRef: { type: "string", maxLength: 240 },
          note: { type: "string", maxLength: 400 },
          failed: { type: "boolean" },
          nextAction: { type: "string", maxLength: 300 },
        },
        ["expectedJobId", "runId", "stepKey"],
      ),
      async input => {
        const raw = input as Record<string, unknown>;
        checkProject(await port.getState(), typeof raw?.expectedJobId === "string" ? raw.expectedJobId : undefined);
        return text(completeStep(raw as Parameters<typeof completeStep>[0], port.storage));
      },
    ),
    tool(
      "close_run",
      "Close an engineering run as done (requires all steps done) or cancelled.",
      objectSchema(
        {
          expectedJobId: id,
          runId: id,
          outcome: { enum: ["done", "cancelled"] },
        },
        ["expectedJobId", "runId", "outcome"],
      ),
      async input => {
        const raw = input as Record<string, unknown>;
        checkProject(await port.getState(), typeof raw?.expectedJobId === "string" ? raw.expectedJobId : undefined);
        return text(closeRun(raw as Parameters<typeof closeRun>[0], port.storage));
      },
    ),
  ];
}

export async function captureBrowserBackup(name: string): Promise<BackupSummary> {
  const [{ useStudio }, { captureProjectBackup }, { readBackupRecords, storeProjectBackup }, { createBrowserPlanStore }, { createBrowserPhotoStore }] = await Promise.all([
    import("../store.ts"), import("../projectBackup.ts"), import("../projectBackupStorage.ts"), import("../documents.ts"), import("../evidence.ts"),
  ]);
  const state = useStudio.getState();
  if (!state.persistenceHydrated || state.hydrationStatus !== "ready") throw Error("Wait for the workspace to finish restoring before saving a backup.");
  if (state.persistenceError || state.bomPersistenceError || state.inventoryPersistenceError) throw Error("Resolve the workspace's save errors before creating a backup, so no working data is omitted.");
  const plans = createBrowserPlanStore(), photos = createBrowserPhotoStore();
  const value = await captureProjectBackup(state.job, name, { records: readBackupRecords,
    plan: (projectId, revision) => plans.get(projectId, revision), photo: (projectId, id, expected) => photos.get(projectId, id, expected), currentJob: () => useStudio.getState().job });
  return storeProjectBackup(value);
}

let studioModule: typeof import("../store.ts") | null = null;
let currentBrowserStage: ActiveToolStage = "all";
/** Catalogued scenes load once from their JSON; the designed model is read from the studio store while it is mounted. */
export async function readCatalogSourceBuilding(query: SourceBuildingQuery, designedScene?: () => SourceBuilding | null | Promise<SourceBuilding | null>): Promise<unknown> {
  const { expectedJobId: _job, ...rest } = query;
  if (rest.building === DESIGNED_SCENE_ENTRY.id) {
    const scene = await (designedScene ?? (async () => {
      studioModule ??= await import("../store.ts");
      const state = studioModule.useStudio.getState();
      return state.job.id === query.expectedJobId && isDesignedBuildingCurrent(state.designedBuildingScope, state.job.id, state.job.activeDocumentId, state.activePlanBinary?.sha256 ?? null) ? state.designedBuilding : null;
    }))();
    if (!scene) throw Error("No designed model is mounted in the Model viewer. Use show_design_in_model first.");
    return summariseSourceBuilding(scene, rest, DESIGNED_SCENE_ENTRY);
  }
  return summariseSourceBuilding(await loadCatalogScene(rest.building), rest);
}

export const appTools: AppTool[] = createAppTools({
  getState: async () => { studioModule ??= await import("../store.ts"); return studioModule.useStudio.getState(); },
  // Measure-pane sequences need synchronous snapshots; every tool awaits getState() (above) before using this port.
  takeoff: { getState: () => { if (!studioModule) throw Error("Read project context before using takeoff tools."); return studioModule.useStudio.getState(); } },
  priceImport: browserPriceImportDeps(),
  priceBooksChanged: key => { notifyPriceBooksChanged(key); },
  saveServiceStudy: async (project, study) => {
    studioModule ??= await import("../store.ts");
    const state = studioModule.useStudio.getState();
    if (state.job.id !== project.id || !serviceStudyCurrent(study, project)) return false;
    const next = persistRouteChange(state, project, state.job.serviceBook, { kind: "accept", study });
    studioModule.useStudio.setState(next);
    return true;
  },
  architect: governedArchitectTool,
  architectAvailable: hasArchitectController,
  capture: captureCanvasImage,
  ensureViewer: async (target, expectedJobId) => {
    studioModule ??= await import("../store.ts");
    const state = studioModule.useStudio.getState();
    if (state.job.id !== expectedJobId) throw Error("The active project changed. Read project context again.");
    if (typeof document === "undefined") return;
    const findReadyCanvas = (): HTMLCanvasElement | null => {
      const primary = document.querySelector<HTMLCanvasElement>(
        target === "architect"
          ? 'canvas[aria-label="Live architectural 3D model"]'
          : '.building-canvas canvas, .live-wireframe-canvas canvas, canvas[data-capture-target="source-building"]:not([data-render-capture-canvas="true"])',
      );
      const stage =
        document.querySelector<HTMLCanvasElement>(`canvas[data-render-capture-canvas="true"][data-capture-target="${target}"]`) ??
        document.querySelector<HTMLCanvasElement>('canvas[data-render-capture-canvas="true"]');
      for (const c of [primary, stage]) {
        if (
          c &&
          c.width > 0 &&
          c.height > 0 &&
          c.getBoundingClientRect().width > 0 &&
          c.getBoundingClientRect().height > 0 &&
          c.dataset.modelReady !== "false" &&
          Number(c.dataset.frameCount ?? 0) >= 1
        ) {
          return c;
        }
      }
      return null;
    };
    if (findReadyCanvas()) return;
    if (state.pane === "render" && document.querySelector('[data-render-capture-stage="true"]')) {
      const stageReady = await waitForModelReadyCanvas(findReadyCanvas, 4000);
      if (stageReady && stageReady.dataset.modelReady !== "false" && Number(stageReady.dataset.frameCount ?? 0) >= 1) return;
    }
    if (target === "architect") {
      state.setPane("sketch");
      await openArchitectWorkspace(expectedJobId);
    } else {
      state.setPane("model");
    }
    await waitForModelReadyCanvas(findReadyCanvas, 6000);
  },
  openArchitectWorkspace,
  draftsman: (scope, action, args) => requestDraftsmanTool(action, args, scope),
  draftsmanAvailable: scope => hasDraftsmanController(scope),
  presentModeAvailable: scope => hasPresentController(scope),
  setPresentMode: (scope, args) => requestPresentModeControl(args, scope),
  setStreetEffects: (scope, args) => requestStreetEffectsControl(args, scope),
  sourceBuilding: query => readCatalogSourceBuilding(query),
  setModelDisplay: async (expectedJobId, _designRevision, mode, sceneSha256) => {
    studioModule ??= await import("../store.ts");
    const deadline = performance.now() + 15000;
    let clicked = false;
    let requestedBuildingView = false;
    while (performance.now() < deadline) {
      const state = studioModule.useStudio.getState();
      if (state.job.id !== expectedJobId || state.pane !== "model") throw Error("Project or pane changed before display selection.");
      const canvas = document.querySelector<HTMLCanvasElement>(".building-canvas canvas");
      if (!canvas && !requestedBuildingView && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("xray:open-model-view", { detail: { target: "building-viewer" } }));
        requestedBuildingView = true;
      }
      if (canvas?.dataset.sceneSha256 === sceneSha256) {
        const button = [...document.querySelectorAll<HTMLButtonElement>(".building-toolbar button")].find(b => b.textContent?.trim().toLowerCase() === mode);
        if (canvas.dataset.displayMode === mode && (!button || button.getAttribute("aria-pressed") === "true")) return;
        if (button && !clicked && !button.disabled) { button.click(); clicked = true; }
      }
      await new Promise<void>(resolve => setTimeout(resolve, 60));
    }
    throw Error("The design is saved, but the 3D viewer display mode was not confirmed automatically. Do not retry show_design_in_model repeatedly; report what is saved in Design and stop.");
  },
  mountDesignedModel: async (scene, expectedScope) => {
    studioModule ??= await import("../store.ts");
    const state = studioModule.useStudio.getState();
    if (expectedScope && !isDesignedBuildingCurrent(expectedScope, state.job.id, state.job.activeDocumentId, state.activePlanBinary?.sha256 ?? null))
      throw Error("The active project or drawing changed before the model could be mounted.");
    if (scene === null && state.designedBuilding && !isDesignedBuildingCurrent(state.designedBuildingScope, state.job.id, state.job.activeDocumentId, state.activePlanBinary?.sha256 ?? null))
      throw Error("The retained model belongs to another project or drawing and was preserved.");
    state.setDesignedBuilding(scene);
    if (scene !== null && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("xray:open-model-view", { detail: { target: "building-viewer" } }));
    }
  },
  storage: typeof localStorage === "undefined" ? undefined : localStorage,
  sheetChanged: key => { void import("../useSheetLifecycle.ts").then(module => module.notifySheetLifecycleChanged(key)); },
  priceBooks: jobId => readBrowserPriceBooks(jobId),
  backup: captureBrowserBackup,
  getStage: () => {
    // Dynamic import avoids circular top-level dependency with session.ts.
    return currentBrowserStage;
  },
  setStage: async stage => {
    currentBrowserStage = stage;
    const mod = await import("./session.ts");
    await mod.setAssistantStage(stage);
  },
});
