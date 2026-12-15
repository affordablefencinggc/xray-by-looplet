import { persistRouteChange, ServiceWriteConflict } from "./architect/serviceCommit.ts";
import { POLAR_STEPS, type AngleLock } from "./linework.ts";
import { buildShape, isShapeTool, SHAPE_CLICKS, type ShapeTool } from "./shapes.ts";
import { create } from "zustand";
import { browserSingleton } from './browserSingleton.ts';
import { getDiscipline } from "../lib/disciplines.ts";
import { changeSourceArea, type SourceAreaChange } from "./sourceAreaChanges.ts";
import { SHEETS, type SheetKind } from "./geometry.ts";
import {
  createDefaultJob,
  createGateSpecification,
  createId,
  createReviewDecision,
  createNewRunSpecification,
  takeoffModelPartAssociationSchema,
  takeoffOverlapReviewSchema,
  type FencingJob,
  type FenceRun,
  type GateRecord,
  type GateSpecification,
  type PhotoEvidence,
  type RunSpecification,
  type TakeoffItem,
  type TakeoffAssignment,
  type TakeoffModelPartAssociationDraft,
  type TakeoffOverlapDecision,
  type QuantityCreationOrigin,
  type SiteDetails,
} from "./domain.ts";
import {
  captureDocumentWorkspace,
  restoreDocumentWorkspace,
  prepareDocumentSelection,
} from "./documentWorkspaces.ts";
import { isReadOnlyWindow } from "./persistence/readOnlyWindow.ts";
import { migrateAllLegacyArchitectKeysToIdb } from "./architect/architectIdb.ts";
import { hydrateModuleIdbCache } from "./persistence/moduleIdbCache.ts";
import { assessStorageQuota, TRANSIENT_RENDER_CACHE } from "./persistence/storageQuotaManager.ts";
import { activePlanForCurrentProject } from "./activePlanScope.ts";
import { pdfLabels, preparePdfRevision, type PdfRevisionRequest } from "./pdfRevision.ts";
import { FENCING_JOB_STORAGE_KEY, loadOrCreateBrowserProject, saveFencingJob, type JobPersistenceResult } from "./persistence.ts";
import type { ImportedPlan, PlanBinary, ProjectStoredPlanContent, StoredPlanContent } from "./documentContract.ts";
import { polygonProblem } from "./polygon.ts";
import { isRasterConvertedDocument } from "./formats/rasterPlanToPdf.ts";
import { assignMeasurements, mergeTakeoff, TakeoffHistoryConflict, type MeasurementRef, type TakeoffSnapshot } from "./takeoffBulk.ts";
import { GROUP_NOUN, reclassifyItems, type ReclassifyChange } from "./takeoffTrades.ts";
import {
  addTakeoffItem as addItemToList,
  assignMeasurement,
  listTakeoffMeasurements,
  pruneAssignments,
  removeTakeoffItem as removeItemFromList,
  updateTakeoffItem as updateItemInList,
  TakeoffItemError,
  computeTakeoffTotals,
  type MeasurementEntityType,
  type TakeoffItemDraft,
} from "./takeoffItems.ts";
import type { TakeoffSourceFocusRequest } from "./takeoffSourceLink.ts";
// [SC-21 designed model] begin
import type { SourceBuilding } from "./sourceBuilding.ts";
// [SC-21 designed model] end
import {
  createBrowserPlanStore,
  isPlanMimeType,
  persistImportedPlanContents,
  readVerifiedProjectPlan,
} from "./documents.ts";
import { printedScaleMetresPerPoint } from './printedScale.ts';
import {
  browserProjectWorkspaceSettingsStorage,
  projectWorkspaceSettingsDefaults,
  projectWorkspaceSettingsKey,
  readProjectWorkspaceSettings,
  updateProjectWorkspaceSettings,
  type ProjectWorkspaceSettingsValue,
} from "./projectWorkspaceSettings.ts";
import { applySourceDrawingRegisterCommand, type SourceDrawingRegisterCommand } from "./sourceDrawingRegisterModel.ts";
import { applySupportingDocumentRegisterCommand, type SupportingDocumentRegisterCommand } from "./supportingDocumentRegisterModel.ts";
import {
  calibrationSchema,
  canvasPointToDocument,
  documentPointToCanvas,
  type DocumentToCanvasTransform,
  createScaleCalibrationCandidate,
  createTwoPointCalibrationCandidate,
  createUnverifiedCalibration,
  getCalibrationForSheet,
  rotatePageRotationDeg,
  lockCalibration,
  lockCalibrationAxes,
  areaM2,
  documentLengthM,
  withoutAxisScales,
  reconcileCalibrationCandidates,
  unlockCalibration,
  type Calibration,
  type CalibrationCandidate,
  type CalibrationInputDistance,
  type CalibrationPoint,
  type ScaleCandidateInput,
} from "./calibration.ts";
import { sourceDrawingRevisionContext } from "./calibrationRevision.ts";
import {
  createCalibratedScaleZone,
  createNtsScaleZone,
  ntsBlockedMessage,
  pointInScaleZoneBox,
  normalizePointInBounds,
  resolveMeasurementScaleZone,
  validPageBounds,
  type CalibratedScaleZone,
  type MeasurementZoneBinding,
  type NtsScaleZone,
  type PageBounds,
  type ScaleZone,
  type ScaleZoneBox,
} from "./scaleZones.ts";
import {
  applyTraceCommand,
  calibratedZoneForEntity,
  createEditableRun,
  migrateTraceState,
  zoneBoundCalibrationIssue,
  zoneEffectiveCalibration,
  type TraceCommand,
  type TraceState,
} from "./tracing.ts";
import {
  appendJobRevision,
  applyEvidenceCommand,
  type PhotoEvidencePatch,
} from "./evidenceCommands.ts";
import {
  createBrowserPhotoStore,
  importPhotoFile,
  photoContentObjectUrl,
  verifyPhotoContent,
} from "./evidence.ts";
import {
  EMPTY_RUNTIME_ASSET_READINESS,
  getQuoteReadiness,
  type QuoteReadiness,
  type RuntimeAssetReadiness,
} from "./quoteReadiness.ts";
import type { BomBuildRequest, BomRecipeSet } from "./bomContract.ts";
import {
  beginBomBuild as beginBomStateBuild,
  completeBomBuild as completeBomStateBuild,
  createBomState,
  failBomBuild as failBomStateBuild,
  reconcileBomBinding,
  type BomStateEnvelope,
  type BomStateTransition,
} from "./bomState.ts";
import { bomStorageKey, loadBomState, saveBomState } from "./bomPersistence.ts";
import { storeFailureText } from "../lib/storageFailure.ts";
import { readScaleRecovery } from "./scaleRecovery.ts";
import {
  createEmptyInventory,
  componentInventorySchema,
  type ComponentInventory,
  type ComponentDiscipline,
} from "./construction/inventory.ts";
import {
  loadComponentInventory,
  saveComponentInventory,
  type InventoryPersistenceLoadResult,
  type InventoryPersistenceWriteResult,
} from "./construction/inventoryPersistence.ts";


export type Pane =
  | "overview"
  | "sheets"
  | "measure"
  | "sketch"
  | "components"
  | "model"
  | "render"
  | "review"
  | "cost"
  | "proof";

export type Tool = "none" | "length" | "area" | "count" | "sketch" | "marker" | "rect" | "circle" | "arc" | "angle";

export type Markup = {
  id: string;
  kind: "length" | "area" | "count" | "sketch" | "marker" | "angle";
  label: string;
  value: number;
  unit: string;
  sheet: number;
  points: { x: number; y: number }[];
  zoneId?: string;
  calibrationRevision?: number;
};

export type Trade = { id: string; name: string; note: string };

export type CalibrationCapture = {
  projectId: string;
  sourceRef: { documentId: string; sourceSha256: string } | null;
  sheet: number;
  points: CalibrationPoint[];
  /** T-02: set when the person is picking a second reference (for a scan that may be stretched); it is kept beside the first, not over it. */
  candidateId?: string;
};

export type ManualCalibrationInput = {
  distance: CalibrationInputDistance;
  provenance: CalibrationCandidate["provenance"];
  candidateId?: string;
  confidence?: number;
  coordinateSpace?: Calibration["coordinateSpace"];
};

export const TRACE_HISTORY_LIMIT = 100;

export type StoreTraceCommand =
  | TraceCommand
  | { type: "create-run"; runId: string }
  | { type: "remove-run"; runId: string; expectedRevision: number }
  /** A source annotation (area, trace, marker) was added, edited or removed. */
  | { type: "annotation-change"; summary: string }
  /** Several runs, gates and annotations were removed in one step. */
  | { type: "remove-many"; ids: string[] }
  /** T-14: takeoff items or their assignments changed (one item, or a bulk edit); the trace is untouched. */
  | { type: "takeoff-change"; summary: string }
  /** #249: per-view scale zone or NTS zone added/removed on a sheet. */
  | { type: "scale-zone-change"; summary: string };

export type AnnotationSnapshot = NonNullable<FencingJob["annotations"]>;

export type TraceHistoryEntry = {
  command: StoreTraceCommand;
  previous: TraceState;
  next: TraceState;
  /** The source annotations before and after, for entries that changed any. */
  annotations?: { previous: AnnotationSnapshot; next: AnnotationSnapshot };
  /** #249: sheet calibrations before and after scale zone or zone-bound measurement edits. */
  calibrations?: { previous: Calibration[]; next: Calibration[] };
  /** Takeoff assignments that pointed at items this step removed, put back when it is undone. */
  assignments?: TakeoffAssignment[];
  /** T-14: every takeoff item and assignment before and after a takeoff change, so undo puts back exactly what the step changed. */
  takeoff?: { previous: TakeoffSnapshot; next: TakeoffSnapshot };
  /** What the step did and on which sheet, for the note shown after an undo or redo. */
  summary?: string;
  sheet?: number;
};

export type GateDraft = Partial<Omit<GateSpecification, "widthM">> & {
  id?: string;
  runId: string;
  point: CalibrationPoint;
  widthM: number;
  label?: string;
};

export type MergeRunsInput = {
  firstRunId: string;
  firstEndpoint: "start" | "end";
  secondRunId: string;
  secondEndpoint: "start" | "end";
  mergedRunId?: string;
  label?: string;
};

export type LegacyPhotoMetadataInput = Pick<
  PhotoEvidence,
  "name" | "mimeType" | "sizeBytes" | "caption" | "runIds" | "gateIds"
> &
  Partial<Pick<PhotoEvidence, "id" | "addedAt" | "capturedAt" | "source">>;

export type HydrationStatus = "idle" | "loading" | "ready" | "error";

export type RenderMaterials = {
  roof: string;
  walls: string;
  windows: string;
  landscaping: string;
  lighting: string;
  style: string;
  direction: string;
};

/**
 * Appearance direction is session data, not a global browser preference. A project marker keeps
 * it from appearing in a second project while its source revision may be identical.
 */
export const DEFAULT_RENDER_MATERIALS: Readonly<RenderMaterials> = {
  roof: "Standing-seam metal - warm white",
  walls: "Painted exterior cladding and restrained natural timber accents",
  windows: "Charcoal aluminium frames - clear glazing",
  landscaping: "Temperate Australian residential planting - mown grass, native grasses and shrubs",
  lighting: "Crisp natural daylight - physically plausible shadows",
  style: "Photoreal architectural visualisation",
  direction: "Optional finish, weather or presentation direction",
};

export function defaultRenderMaterials(): RenderMaterials {
  return { ...DEFAULT_RENDER_MATERIALS };
}

/** A lightweight shape shared by the UI and assistant render request guards. */
export type RenderMaterialsProjectScope = {
  job: { id: string };
  renderMaterials?: Partial<RenderMaterials> | null;
  renderMaterialsProjectId?: string | null;
};

/**
 * Read appearance direction only when the project that owns it is still active. The fallback is
 * deliberately the neutral local defaults rather than another project's unfinished brief.
 */
export function renderMaterialsForProject(
  state: RenderMaterialsProjectScope,
  projectId = state.job.id,
): RenderMaterials {
  if (
    typeof projectId !== "string" ||
    projectId.length === 0 ||
    state.renderMaterialsProjectId !== projectId
  )
    return defaultRenderMaterials();
  return { ...DEFAULT_RENDER_MATERIALS, ...(state.renderMaterials ?? {}) };
}

// A service change commits the stored bytes before updating the UI. Consume that
// exact reference once so the normal autosave subscriber does not write it twice.
const storedServiceChanges = new WeakSet<FencingJob>();

type StudioState = {
  discipline: string;
  setDiscipline: (id: string) => void;
  job: FencingJob;
  bomState: BomStateEnvelope;
  bomPersistenceError: string | null;
  selectedRunId: string | null;
  selectedAreaId: string | null;
  /** While set, the Area tool draws an opening (deduction) inside this source area instead of a new area. */
  deductionAreaId: string | null;
  selectedVertexIndex: number | null;
  selectedGateId: string | null;
  traceError: string | null;
  /** Why the last takeoff-item edit was refused, or null. */
  takeoffItemError: string | null;
  traceUndoStack: TraceHistoryEntry[];
  /** Ids (runs, gates, annotations) picked together with Ctrl/Cmd-click, removed together by Delete. */
  multiSelectedIds: string[];
  /** What the last undo or redo did, so a step on another sheet or pane is never silent. */
  historyNote: string | null;
  traceRedoStack: TraceHistoryEntry[];
  photoPreviewUrls: Record<string, string>;
  photoError: string | null;
  activePlanBinary: PlanBinary | null;
  /** One-shot focus request from an explicitly source-linked takeoff row; session-only. */
  sourceFocusRequest: TakeoffSourceFocusRequest | null;
  sourceFocusOutcome: { requestId: string; result: "focused" | "unavailable" } | null;
  requestSourceFocus: (request: TakeoffSourceFocusRequest) => void;
  finishSourceFocusRequest: (requestId: string, result: "focused" | "unavailable") => void;
  /** Project that owns the loaded bytes; document IDs alone are not a project boundary. */
  activePlanProjectId: string | null;
  documentError: string | null;
  persistenceError: string | null;
  persistenceHydrated: boolean;
  persistenceRecoveryBlocked: boolean;
  lastSavedJobRevision: number | null;
  /** Exact bytes this window last loaded or wrote to the main job record; the compare-and-swap expectation. */
  lastSavedJobRaw: string | null;
  /** True once storage holds a newer revision this window never loaded; writes stay refused until reload. */
  projectWriteStale: boolean;
  hydrationStatus: HydrationStatus;
  assetReadiness: RuntimeAssetReadiness;
  quoteReadiness: QuoteReadiness;
  pane: Pane;
  // [SC-21 designed model] begin
  /** Model mode: the designed scene the Model viewer shows instead of the catalog. Session-only; never persisted. */
  designedBuilding: SourceBuilding | null;
  designedBuildingScope: { jobId: string; documentId: string | null; sha256: string | null } | null;
  setDesignedBuilding: (scene: SourceBuilding | null) => void;
  // [SC-21 designed model] end
  sheet: number;
  skin: "navy" | "paper";
  /** Project that owns the device-local skin and drawing-display settings currently in memory. */
  workspaceSettingsProjectId: string | null;
  /** Words for a display or measurement choice that applies on screen but could not be stored; null when stored. */
  workspaceSettingsSaveError: string | null;
  /** Choices made while the browser could not store them: they show on screen and are written with the next change that can be stored. */
  workspaceSettingsUnsaved: Partial<ProjectWorkspaceSettingsValue>;
  lifted: boolean;
  chromeHidden: boolean;
  showSrc: boolean;
  showBld: boolean;
  showRoof: boolean;
  showMan: boolean;
  pose: "standing" | "laid";
  cam: "plan" | "iso";
  height: number;
  az: number;
  el: number;
  dist: number;
  planName: string | null;
  takeoff: unknown | null;
  engineNote: string;
  scaleM: number;
  currentCalibration: Calibration;
  calibrationCapture: CalibrationCapture | null;
  calibrationError: string | null;
  sourcePageBounds: Record<string, PageBounds>;
  setSourcePageBounds: (sheet: number, bounds: PageBounds) => void;
  addScaleZone: (input: {
    label: string;
    box: ScaleZoneBox;
    metresPerUnit: number;
    evidenceKind: "two-point" | "printed-scale";
    evidence: string;
    knownDistanceM?: number | null;
    points?: [CalibrationPoint, CalibrationPoint] | null;
    printedDenominator?: number | null;
    sheet?: number;
  }) => CalibratedScaleZone | null;
  addNtsScaleZone: (input: {
    label: string;
    box: ScaleZoneBox;
    reason?: string;
    sheet?: number;
  }) => NtsScaleZone | null;
  removeScaleZone: (zoneId: string, sheet?: number) => boolean;
  tool: Tool;
  pending: { x: number; y: number }[];
  markups: Markup[];
  trades: Trade[];
  componentInventory: ComponentInventory;
  inventoryPersistenceError: string | null;
  inventoryRecoveryBlocked: boolean;
  selectedComponentId: string | null;
  componentFilterDiscipline: "all" | ComponentDiscipline;
  componentFilterCategory: "all" | string;
  componentSearchQuery: string;
  capsOpen: boolean;
  rightCollapsed: boolean;
  zoom2d: number;
  pan2d: { x: number; y: number };
  snappingEnabled: boolean;
  /** Holds a trace on an axis (ortho) or on steps of `polarStepDeg` (polar). */
  angleLock: AngleLock;
  polarStepDeg: number;
  floors: number;
  explodeFloors: number;
  activeFloor: number | null;
  showSurfaces: boolean;
  projectPreset: "wtc" | "highrise" | "fencing" | "ruffles";
  wtcLayers: { perimeter: boolean; core: boolean; floors: boolean };
  renderMaterials: RenderMaterials;
  /** Project that owns the transient render direction. Never infer ownership from document bytes. */
  renderMaterialsProjectId: string | null;
  capturedView: string | null;
  geometryLock: boolean;
  setProjectPreset: (preset: "wtc" | "highrise" | "fencing" | "ruffles") => void;
  toggleWtcLayer: (layer: "perimeter" | "core" | "floors") => void;
  setRenderMaterial: (key: string, val: string) => void;
  setCapturedView: (val: string | null) => void;
  toggleGeometryLock: () => void;
  setPane: (pane: Pane) => void;
  setSheet: (sheet: number) => void;
  rotateSourcePage: (sheet: number, direction: "clockwise" | "counterclockwise") => void;
  toggle: (
    k:
      | "showSrc"
      | "showBld"
      | "showRoof"
      | "showMan"
      | "rightCollapsed"
      | "capsOpen"
      | "snappingEnabled"
      | "showSurfaces",
    expectedProjectId?: string,
  ) => void;
  toggleSnapping: (expectedProjectId?: string) => void;
  cycleAngleLock: () => void;
  setAngleLock: (lock: AngleLock) => void;
  setPolarStepDeg: (step: number) => void;
  toggleSurfaces: () => void;
  setFloors: (floors: number) => void;
  setExplodeFloors: (val: number) => void;
  setActiveFloor: (floor: number | null) => void;
  setSkin: (skin: "navy" | "paper", expectedProjectId?: string) => void;
  lift: () => void;
  hideChrome: () => void;
  stand: () => void;
  lay: () => void;
  setCam: (cam: "plan" | "iso") => void;
  fit: () => void;
  setOrbit: (az: number, el: number) => void;
  setDist: (dist: number) => void;
  setHeight: (h: number) => void;
  setScale: (m: number) => void;
  applyPrintedSheetScale: (denominator: number, evidence: string, expectedRevision: number, recoveryKey: string) => void;
  /** Syncs a verified engine calibration discovered in Visualise into Takeoff for the matching sheet without overwriting existing locked scales or geometry. */
  syncVerifiedEngineScale: (sheetIndex: number, mmPerPt: number, label: string, sourceDoc: { documentId: string; sha256: string }) => void;
  /** Lock the exact scale of a CAD sheet drawn by the engine (see DocumentRevision.cadView). */
  applyCadViewScale: (expectedRevision: number, recoveryKey: string) => void;
  /** With { secondReference: true } the capture is a second reference, kept beside the first (T-02). Anything else starts the usual one. */
  startCalibrationCapture: (options?: unknown) => void;
  cancelCalibrationCapture: () => void;
  addCalibrationPoint: (point: CalibrationPoint) => void;
  upsertManualCalibrationCandidate: (input: ManualCalibrationInput) => void;
  ingestCalibrationCandidate: (input: ScaleCandidateInput) => void;
  resolveCalibrationCandidate: (candidateId: string) => void;
  lockCurrentCalibration: (candidateId?: string) => void;
  /** T-02: lock a stretched sheet with one scale across and one down, from the two references that conflict. The person's explicit choice only. */
  lockCalibrationAxes: (candidateIds: [string, string]) => void;
  unlockCurrentCalibration: () => void;
  /** #235: Remove runs, gates and annotations on the current sheet and unlock calibration in one action. */
  unlockAndClearSheetMeasurements: () => void;
  setTool: (t: Tool) => void;
  setZoom2d: (zoom: number) => void;
  setPan2d: (pan: { x: number; y: number }) => void;
  setPlanName: (name: string | null) => void;
  importPlan: (imported: ImportedPlan) => Promise<void>;
  importPlans: (importedPlans: ImportedPlan[], revision?: PdfRevisionRequest) => Promise<void>;
  selectDocument: (documentId: string) => Promise<void>;
  updateSourceDrawingRegister: (
    command: SourceDrawingRegisterCommand,
    expectedJobId: string,
    expectedJobRevision: number,
  ) => { ok: boolean; error?: string };
  updateSupportingDocumentRegister: (
    command: SupportingDocumentRegisterCommand,
    expectedJobId: string,
    expectedJobRevision: number,
  ) => { ok: boolean; error?: string };
  addPoint: (p: { x: number; y: number }) => void;
  commitPending: (origin?: QuantityCreationOrigin) => void;
  clearPending: () => void;
  removeMarkup: (id: string) => void;
  selectSourceArea: (id: string | null) => void;
  updateSourceArea: (id: string, expectedRevision: number, change: SourceAreaChange) => boolean;
  beginAreaDeduction: (areaId: string) => void;
  cancelAreaDeduction: () => void;
  selectVertex: (runId: string, vertexIndex: number) => void;
  selectGate: (gateId: string) => void;
  executeTraceCommand: (command: TraceCommand) => void;
  moveRunVertex: (runId: string, vertexIndex: number, point: CalibrationPoint) => void;
  insertRunVertex: (runId: string, segmentIndex: number, point: CalibrationPoint) => void;
  removeRunVertex: (runId: string, vertexIndex: number) => void;
  splitRun: (runId: string, vertexIndex: number) => void;
  mergeRuns: (input: MergeRunsInput) => void;
  upsertGate: (input: GateDraft) => void;
  removeGate: (gateId: string) => void;
  removeRun: (runId: string, expectedRevision?: number) => void;
  undoTrace: () => void;
  redoTrace: () => void;
  addTrade: (name: string) => void;
  removeTrade: (id: string) => void;
  selectComponent: (id: string | null) => void;
  setComponentFilterDiscipline: (discipline: "all" | ComponentDiscipline) => void;
  setComponentFilterCategory: (category: "all" | string) => void;
  setComponentSearchQuery: (query: string) => void;
  replaceInventoryWithEmpty: () => void;
  setComponentInventory: (inventory: ComponentInventory) => void;
  saveCurrentInventory: () => InventoryPersistenceWriteResult;
  loadCurrentInventory: () => InventoryPersistenceLoadResult;
  updateSite: (site: Partial<SiteDetails>) => void;
  commitRouteChange: (design: Parameters<typeof persistRouteChange>[1], expected: Parameters<typeof persistRouteChange>[2], change: Parameters<typeof persistRouteChange>[3]) => void;
  updateJobName: (name: string) => void;
  /** Returns the new item's id, or null with takeoffItemError set. */
  addTakeoffItem: (draft: TakeoffItemDraft) => string | null;
  updateTakeoffItem: (
    id: string,
    patch: Partial<Pick<TakeoffItem, "name" | "kind" | "wastePercent" | "note">> & { packSize?: number | null; classification?: TakeoffItem["classification"] | null },
  ) => boolean;
  removeTakeoffItem: (id: string) => boolean;
  /** itemId null removes the assignment. Returns false with takeoffItemError set when refused. */
  assignTakeoffItem: (entityType: MeasurementEntityType, entityId: string, itemId: string | null) => boolean;
  /** T-14: assign (or, with null, unassign) several measurements in one undoable step. All or nothing. */
  bulkAssignTakeoff: (targets: MeasurementRef[], itemId: string | null) => boolean;
  /** T-14: set (or, with null, clear) the classification of several items in one undoable step. */
  bulkClassifyTakeoffItems: (itemIds: string[], classification: TakeoffItem["classification"] | null) => boolean;
  /** T-06: set (or, with null, clear) the trade or work package of one or more items in one undoable step. Measurements are not touched. */
  reclassifyTakeoffItems: (itemIds: string[], change: ReclassifyChange) => boolean;
  /** Resolves one exact current-source overlap pair, or reopens its review when decision is null. */
  reviewTakeoffOverlap: (pairId: string, decision: TakeoffOverlapDecision | null) => boolean;
  /** Explicitly links a current-source model part to an existing takeoff measurement; quantity is untouched. */
  associateTakeoffModelPart: (draft: TakeoffModelPartAssociationDraft) => boolean;
  removeTakeoffModelPartAssociation: (id: string, expectedProjectId: string) => boolean;
  clearTakeoffItemError: () => void;
  updateRunSpecification: (
    runId: string,
    expectedRevision: number,
    patch: Partial<RunSpecification>,
  ) => void;
  updateGateSpecification: (
    gateId: string,
    expectedRevision: number,
    patch: Partial<GateSpecification>,
  ) => void;
  approveRun: (runId: string, expectedRevision: number, actor: string, note?: string) => void;
  rejectRun: (runId: string, expectedRevision: number, actor: string, note?: string) => void;
  approveGate: (gateId: string, expectedRevision: number, actor: string, note?: string) => void;
  rejectGate: (gateId: string, expectedRevision: number, actor: string, note?: string) => void;
  selectRun: (runId: string | null) => void;
  /** Ctrl/Cmd-click: add or remove one run, gate, area, trace or marker from the group selection. */
  toggleMultiSelect: (id: string) => void;
  /** Plain click on a marker: select just that marker. */
  selectMarker: (id: string) => void;
  clearSelection: () => void;
  /** Delete the group selection (and the single selection) as one undoable step. */
  removeSelection: () => void;
  /** Take back the last point of the trace in progress. */
  undoLastPoint: () => void;
  addPhotos: (files: File[]) => Promise<void>;
  updatePhotoEvidence: (
    photoId: string,
    expectedRevision: number,
    patch: PhotoEvidencePatch,
  ) => void;
  reorderPhoto: (photoId: string, toIndex: number, expectedRevision: number) => void;
  removePhoto: (photoId: string, expectedRevision: number) => Promise<void>;
  beginBomGeneration: (request: BomBuildRequest, startedAt?: string) => BomStateEnvelope;
  completeBomGeneration: (response: unknown, completedAt?: string) => BomStateTransition;
  failBomGeneration: (message: string, failedAt?: string) => BomStateTransition;
  reconcileBomRecipeSet: (recipeSet: BomRecipeSet, changedAt?: string) => BomStateEnvelope;
  hydratePersistence: () => Promise<void>;
  retryProjectLoad: () => Promise<void>;
  saveCurrentProject: () => JobPersistenceResult;
  /** Another window changed the stored main job record; returns true when this window became stale. */
  noteExternalProjectWrite: (newValue: string | null) => boolean;
};

/**
 * Build the markup a finished shape tool draws, in document space so a rotated or skewed sheet
 * transform cannot turn a circle into an ellipse, then map its points back to the sheet.
 */
function shapeMarkup(
  tool: ShapeTool,
  clicked: ReadonlyArray<{ x: number; y: number }>,
  calibration: { transform: DocumentToCanvasTransform; metresPerUnit: number; axisScales?: Calibration["axisScales"] },
  sheet: number,
): { markup: Markup } | { error: string } {
  const built = buildShape(tool, clicked.map((point) => canvasPointToDocument(point, calibration.transform)));
  if ("error" in built) return built;
  const mpu = calibration.metresPerUnit;
  const stretched = Boolean(calibration.axisScales);
  const back = (points: Array<{ x: number; y: number }>) => points.map((point) => documentPointToCanvas(point, calibration.transform));
  if (built.type === "ring") {
    const label = built.tool === "rect" ? "Rectangle" : stretched ? "Circle (stretched sheet: no single diameter)" : `Circle \u00d8 ${(2 * (built.radiusDoc ?? 0) * mpu).toFixed(2)} m`;
    return { markup: { id: uid(), kind: "area", label, value: areaM2(built.areaDoc, calibration), unit: "m\u00b2", sheet, points: back(built.points) } };
  }
  if (built.type === "polyline") {
    const value = stretched ? built.points.slice(1).reduce((sum, point, index) => sum + documentLengthM(built.points[index], point, calibration), 0) : built.lengthDoc * mpu;
    return { markup: { id: uid(), kind: "sketch", label: stretched ? "Arc (stretched sheet: no single radius)" : `Arc R ${(built.radiusDoc * mpu).toFixed(2)} m`, value, unit: "m", sheet, points: back(built.points) } };
  }
  return { markup: { id: uid(), kind: "angle", label: "Angle", value: built.degrees, unit: "\u00b0", sheet, points: clicked.map((point) => ({ ...point })) } };
}

/** Two clicks closer than this (source-page units, about a point) are one marker. */
const MARKER_MIN_SPACING = 0.5;

function takeoffItemMessage(error: unknown): string {
  return error instanceof TakeoffItemError ? error.message : "The takeoff item could not be changed.";
}

function uid() {
  return Math.random().toString(36).slice(2, 9);
}

function dist2(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function polyArea(pts: { x: number; y: number }[]) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    s += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(s) / 2;
}

function nowIso() {
  return new Date().toISOString();
}

function activeCalibration(job: FencingJob, sheet: number): Calibration {
  return getCalibrationForSheet(job.calibrations, sheet) ?? createUnverifiedCalibration(sheet);
}

function assertCalibrationCandidateSourceBinding(
  job: FencingJob,
  candidate: CalibrationCandidate,
  sheet: number,
): void {
  const activeDocument = job.documents.find((document) => document.id === job.activeDocumentId);
  if (activeDocument?.source === "sample") return;
  if (!activeDocument) {
    throw new Error("Select an active source document before calibrating or measuring this sheet.");
  }
  if (candidate.provenance.documentId !== activeDocument.id) {
    throw new Error(
      `Calibration for sheet ${sheet + 1} is tied to a different source document. Calibrate the active drawing before measuring.`,
    );
  }
  if (!activeDocument.sha256 || !/^[a-f0-9]{64}$/.test(activeDocument.sha256)) {
    throw new Error("The active source drawing has no verified file identity.");
  }
  if (candidate.provenance.sourceSha256 !== activeDocument.sha256) {
    throw new Error(
      `Calibration for sheet ${sheet + 1} is tied to a different source revision. Recalibrate the active drawing before measuring.`,
    );
  }
}

function activeSourceReference(job: FencingJob): { documentId: string; sourceSha256: string } | null {
  const activeDocument = job.documents.find((document) => document.id === job.activeDocumentId);
  if (!activeDocument || activeDocument.source === "sample") return null;
  if (!activeDocument.sha256 || !/^[a-f0-9]{64}$/.test(activeDocument.sha256)) {
    throw new Error("The active source drawing has no verified file identity.");
  }
  return { documentId: activeDocument.id, sourceSha256: activeDocument.sha256 };
}

function assertLoadedSourceMatches(
  state: Pick<StudioState, "job" | "activePlanProjectId" | "activePlanBinary" | "assetReadiness">,
  label: string,
): { documentId: string; sourceSha256: string } | null {
  const document = state.job.documents.find((entry) => entry.id === state.job.activeDocumentId);
  if (!document) throw new Error("Select an active source drawing before calibrating or measuring.");
  if (document.source === "sample") return null;
  const reference = activeSourceReference(state.job);
  const binary = state.activePlanBinary;
  if (
    !reference ||
    !binary ||
    state.activePlanProjectId !== state.job.id ||
    binary.documentId !== reference.documentId ||
    binary.sha256 !== reference.sourceSha256 ||
    state.assetReadiness.document.state !== "ready"
  ) {
    throw new Error(`Open and verify the matching original source drawing before ${label}.`);
  }
  return reference;
}

function assertMeasurementSourceBinding(
  job: FencingJob,
  sourceRef: { documentId: string; sourceSha256: string } | null | undefined,
  label: string,
): void {
  const activeDocument = job.documents.find((document) => document.id === job.activeDocumentId);
  if (activeDocument?.source === "sample") return;
  if (!activeDocument || !activeDocument.sha256 ||
      sourceRef?.documentId !== activeDocument.id || sourceRef.sourceSha256 !== activeDocument.sha256) {
    throw new Error(`${label} must be tied to the active source drawing revision before it can be changed.`);
  }
}

function assertReviewSourceAuthority(
  state: Pick<StudioState, "job" | "activePlanProjectId" | "activePlanBinary" | "assetReadiness">,
  item: FenceRun | GateRecord,
): void {
  const reference = assertLoadedSourceMatches(state, `approving ${item.label}`);
  if (!reference) return;
  assertMeasurementSourceBinding(state.job, item.sourceRef, item.label);
  assertCalibrationSourceBinding(state, item.sheet);
  if ("runId" in item && item.runId) {
    const run = state.job.runs.find((entry) => entry.id === item.runId);
    if (!run || run.sheet !== item.sheet ||
        run.sourceRef?.documentId !== item.sourceRef?.documentId ||
        run.sourceRef?.sourceSha256 !== item.sourceRef?.sourceSha256) {
      throw new Error(`${item.label} must share its linked run's source revision and sheet before approval.`);
    }
  }
}

function assertCalibrationSourceBinding(
  state: Pick<StudioState, "job" | "activePlanProjectId" | "activePlanBinary" | "assetReadiness">,
  sheet: number,
  calibration = activeCalibration(state.job, sheet),
  candidateId = calibration.selectedCandidateId,
): void {
  const { job } = state;
  const activeDocument = job.documents.find((document) => document.id === job.activeDocumentId);
  if (activeDocument?.source === "sample") return;
  const revisionIssue = sourceDrawingRevisionContext(job).issue;
  if (revisionIssue) throw new Error(revisionIssue);
  if (calibration.conflict) {
    throw new Error("Calibration candidates conflict; select one explicitly before measuring.");
  }
  assertLoadedSourceMatches(state, `using calibration on sheet ${sheet + 1}`);
  const candidate = calibration.candidates.find(
    (entry) => entry.id === candidateId,
  );
  if (!candidate) {
    if (calibration.locked) throw new Error(`Locked calibration for sheet ${sheet + 1} has no selected source candidate.`);
    return;
  }
  if (candidate.pageRotationDeg !== calibration.pageRotationDeg) {
    throw new Error(`Calibration evidence for sheet ${sheet + 1} belongs to a different page orientation.`);
  }
  assertCalibrationCandidateSourceBinding(job, candidate, sheet);
  if (calibration.locked && (
    calibration.selectedCandidateId !== candidate.id ||
    calibration.pageRotationDeg !== candidate.pageRotationDeg ||
    calibration.source !== candidate.source ||
    calibration.metresPerUnit !== candidate.metresPerUnit
  )) {
    throw new Error(`Locked calibration for sheet ${sheet + 1} no longer matches its selected source evidence.`);
  }
}

function usesImportedSource(job: FencingJob): boolean {
  return Boolean(
    job.documents.find(
      (document) => document.id === job.activeDocumentId && document.source !== "sample",
    ),
  );
}
function hasLegacySourceEvidence(job: FencingJob, sheet: number): boolean {
  const calibration = activeCalibration(job, sheet);
  return (
    usesImportedSource(job) &&
    calibration.coordinateSpace !== "source-page-v1" &&
    (calibration.candidates.length > 0 || calibration.locked || calibrationHasGeometry(job, sheet))
  );
}
function assertSourceCoordinateAuthority(job: FencingJob, sheet: number) {
  if (usesImportedSource(job) && activeCalibration(job, sheet).coordinateSpace !== "source-page-v1")
    throw Error(
      "Legacy source coordinates are unverified. Preserve/export the evidence before a reviewed retrace.",
    );
}
function assertTraceChangeAuthority(
  state: Pick<StudioState, "job" | "activePlanProjectId" | "activePlanBinary" | "assetReadiness">,
  next: TraceState,
  calibrationsOverride?: readonly Calibration[],
) {
  const { job } = state;
  const activeDocument = job.documents.find((document) => document.id === job.activeDocumentId);
  const calibrations = calibrationsOverride ?? job.calibrations;
  // Commands/history can target another page. Validate every changed, inserted
  // or removed entity's actual page, including both sides of a reassociation.
  for (const kind of ["runs", "gates"] as const) {
    const before = job[kind],
      after = next[kind];
    for (const id of new Set([...before.map((e) => e.id), ...after.map((e) => e.id)])) {
      const old = before.find((e) => e.id === id),
        incoming = after.find((e) => e.id === id);
      if (old && incoming && sameDurableEntity(old, incoming)) continue;
      // Pure deletion cannot add or restore quantity. Allow it so stale traces
      // can be cleaned up even when their original bytes are unavailable.
      // Any edit, reassociation, or restoration still requires the exact source.
      if (incoming) {
        assertLoadedSourceMatches(state, "editing source-linked measurements");
        if (old) assertSourceCoordinateAuthority(job, old.sheet);
        assertSourceCoordinateAuthority(job, incoming.sheet);
        assertMeasurementSourceBinding(job, incoming.sourceRef, incoming.label);
        if (kind === "runs") {
          const sheetCal = getCalibrationForSheet(calibrations, incoming.sheet) ?? activeCalibration(job, incoming.sheet);
          const zone = calibratedZoneForEntity(sheetCal, "run", incoming.id);
          if (zone) {
            if (activeDocument && activeDocument.source !== "sample" && activeDocument.sha256) {
              const issue = zoneBoundCalibrationIssue(sheetCal, zone, {
                sheet: incoming.sheet,
                documentId: activeDocument.id,
                sourceSha256: activeDocument.sha256,
              });
              if (issue) throw new Error(issue);
            }
          } else {
            assertCalibrationSourceBinding(state, incoming.sheet, sheetCal);
          }
        }
      }
    }
  }
}

function scaleForCalibration(calibration: Calibration): number {
  return calibration.locked ? calibration.metresPerUnit : 1;
}

function replaceCalibration(job: FencingJob, calibration: Calibration): FencingJob {
  return {
    ...job,
    updatedAt: nowIso(),
    calibrations: [
      ...job.calibrations.filter((entry) => entry.sheet !== calibration.sheet),
      calibration,
    ].sort((left, right) => left.sheet - right.sheet),
  };
}

function revisedCalibration(
  job: FencingJob,
  calibration: Calibration,
  summary: string,
): FencingJob {
  return appendJobRevision(replaceCalibration(job, calibration), {
    entityType: "job",
    entityId: job.id,
    action: "update",
    summary,
  });
}

function unlockedCalibrationWithCandidates(
  calibration: Calibration,
  candidates: CalibrationCandidate[],
  explicitCandidateId: string | null = null,
): Calibration {
  const reconciliation = reconcileCalibrationCandidates(candidates, explicitCandidateId);
  const selected = reconciliation.selectedCandidateId
    ? (candidates.find((candidate) => candidate.id === reconciliation.selectedCandidateId) ?? null)
    : null;
  return calibrationSchema.parse({
    ...withoutAxisScales(calibration),
    locked: false,
    metresPerUnit: selected?.metresPerUnit ?? 1,
    source: selected?.source ?? "unverified",
    confidence: selected?.confidence ?? 0,
    knownDistanceM: selected?.knownDistanceM ?? null,
    points: selected?.points ?? null,
    inputDistance: selected?.inputDistance ?? null,
    candidates,
    selectedCandidateId: reconciliation.selectedCandidateId,
    conflict: reconciliation.conflict,
  });
}

function pageBoundsKey(documentId: string | null | undefined, sheet: number, rotation: Calibration["pageRotationDeg"]): string {
  return `${documentId ?? "none"}:${sheet}:${rotation}`;
}

function pageBoundsForSheet(
  state: Pick<StudioState, "job" | "sourcePageBounds">,
  sheet: number,
  calibration: Calibration,
): PageBounds | null {
  const activeDoc = state.job.documents.find((doc) => doc.id === state.job.activeDocumentId);
  const stored = state.sourcePageBounds[pageBoundsKey(activeDoc?.id, sheet, calibration.pageRotationDeg)];
  if (validPageBounds(stored)) return stored;
  if (activeDoc?.cadView?.widthPt && activeDoc?.cadView?.heightPt) {
    return { x: 0, y: 0, width: activeDoc.cadView.widthPt, height: activeDoc.cadView.heightPt };
  }
  return null;
}

function withMeasurementZoneBindings(
  job: FencingJob,
  sheet: number,
  additions: readonly MeasurementZoneBinding[],
): FencingJob {
  if (!additions.length) return job;
  const calibration = activeCalibration(job, sheet);
  const keys = new Set(additions.map((entry) => `${entry.entityType}:${entry.entityId}`));
  const retained = (calibration.measurementZoneBindings ?? []).filter(
    (entry) => !keys.has(`${entry.entityType}:${entry.entityId}`),
  );
  const nextCal = calibrationSchema.parse({
    ...calibration,
    measurementZoneBindings: [...retained, ...additions],
  });
  return replaceCalibration(job, nextCal);
}

function resolveSheetPointsZone(
  state: Pick<StudioState, "job" | "sourcePageBounds">,
  sheet: number,
  calibration: Calibration,
  points: readonly CalibrationPoint[],
) {
  const activeDoc = state.job.documents.find((doc) => doc.id === state.job.activeDocumentId);
  const documentPoints = points.map((pt) => canvasPointToDocument(pt, calibration.transform));
  return resolveMeasurementScaleZone({
    points: documentPoints,
    zones: calibration.scaleZones,
    sheet,
    documentId: activeDoc?.id ?? "",
    sourceSha256: activeDoc?.sha256 ?? "",
    pageRotationDeg: calibration.pageRotationDeg,
    bounds: pageBoundsForSheet(state, sheet, calibration),
  });
}

function calibrationFailure(message: string): Pick<StudioState, "calibrationError" | "pending"> {
  return { calibrationError: message, pending: [] };
}

function traceStateFromJob(job: FencingJob): TraceState {
  return migrateTraceState(job.runs, job.gates, job.calibrations);
}

function markupsWithTrace(
  existing: readonly Markup[],
  trace: TraceState,
  calibrations?: readonly Calibration[],
): Markup[] {
  const nonTrace = existing.filter((markup) => markup.kind !== "length" && markup.kind !== "count");
  const zoneMetaFor = (runId: string, sheet: number) => {
    const binding = calibrations
      ? getCalibrationForSheet(calibrations, sheet)?.measurementZoneBindings?.find(
          (entry) => entry.entityType === "run" && entry.entityId === runId,
        )
      : undefined;
    if (binding) return { zoneId: binding.zoneId, calibrationRevision: binding.calibrationRevision };
    const previous = existing.find((entry) => entry.kind === "length" && entry.id === runId);
    if (!previous) return {};
    return {
      ...(previous.zoneId ? { zoneId: previous.zoneId } : {}),
      ...(previous.calibrationRevision !== undefined ? { calibrationRevision: previous.calibrationRevision } : {}),
    };
  };
  return [
    ...nonTrace,
    ...trace.runs.map((run) => ({
      id: run.id,
      kind: "length" as const,
      label: run.label,
      value: run.netLengthM,
      unit: "m",
      sheet: run.sheet,
      points: run.points,
      ...zoneMetaFor(run.id, run.sheet),
    })),
    ...trace.gates.map((gate) => ({
      id: gate.id,
      kind: "count" as const,
      label: gate.label,
      value: 1,
      unit: "ea",
      sheet: gate.sheet,
      points: [gate.point],
    })),
  ];
}

function jobWithTrace(job: FencingJob, trace: TraceState): FencingJob {
  const timestamp = nowIso();
  const runs = trace.runs.map((incoming) => {
    const current = job.runs.find((run) => run.id === incoming.id);
    if (!current) return { ...incoming, revision: incoming.revision ?? 1 };
    if (sameDurableEntity(current, incoming)) return current;
    return {
      ...incoming,
      revision: Math.max(incoming.revision ?? 1, (current.revision ?? 0) + 1),
      review: invalidateReviewForChange(current.review, "Geometry changed after review."),
    };
  });
  const gates = trace.gates.map((incoming) => {
    const current = job.gates.find((gate) => gate.id === incoming.id);
    if (!current) return { ...incoming, revision: incoming.revision ?? 1 };
    if (sameDurableEntity(current, incoming)) return current;
    return {
      ...incoming,
      revision: Math.max(incoming.revision ?? 1, (current.revision ?? 0) + 1),
      review: invalidateReviewForChange(current.review, "Geometry changed after review."),
    };
  });
  const photos = job.photos.map((photo) => {
    const runIds = runs.filter((run) => run.photoIds.includes(photo.id)).map((run) => run.id);
    const gateIds = gates.filter((gate) => gate.photoIds.includes(photo.id)).map((gate) => gate.id);
    if (sameIds(photo.runIds, runIds) && sameIds(photo.gateIds, gateIds)) return photo;
    return { ...photo, runIds, gateIds, revision: photo.revision + 1, updatedAt: timestamp };
  });
  return { ...job, updatedAt: timestamp, runs, gates, photos };
}

function sameDurableEntity(left: object, right: object): boolean {
  const strip = (value: object) => {
    const { revision: _revision, review: _review, ...durable } = value as Record<string, unknown>;
    return durable;
  };
  return JSON.stringify(strip(left)) === JSON.stringify(strip(right));
}

function invalidateReviewForChange<
  T extends { status: string; decidedAt: string | null; decidedBy: string; note: string },
>(review: T, note: string): T {
  if (review.status === "draft") return review;
  return { ...review, status: "needs-review", decidedAt: null, decidedBy: "", note };
}

function revisedTraceJob(
  job: FencingJob,
  trace: TraceState,
  descriptor: Parameters<typeof appendJobRevision>[1],
): FencingJob {
  return appendJobRevision(jobWithTrace(job, trace), descriptor);
}

function traceRevisionDescriptor(
  job: FencingJob,
  command: TraceCommand,
): Parameters<typeof appendJobRevision>[1] {
  switch (command.type) {
    case "move-vertex":
    case "insert-vertex":
    case "remove-vertex":
      return {
        entityType: "run",
        entityId: command.runId,
        action: "update",
        summary: `Updated geometry for ${command.runId}.`,
      };
    case "split-run":
      return {
        entityType: "run",
        entityId: command.runId,
        action: "update",
        summary: `Split ${command.runId}.`,
      };
    case "merge-runs":
      return {
        entityType: "run",
        entityId: command.mergedRunId,
        action: "create",
        summary: `Merged runs into ${command.mergedRunId}.`,
      };
    case "place-gate":
      return {
        entityType: "gate",
        entityId: command.gate.id,
        action: command.expectedRevision === null ? "create" : "update",
        summary: `${command.expectedRevision === null ? "Placed" : "Updated"} ${command.gate.label}.`,
      };
    case "remove-gate":
      return {
        entityType: "gate",
        entityId: command.gateId,
        action: "delete",
        summary: `Removed gate ${command.gateId}.`,
      };
  }
}

function sameIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

function repairedSelection(
  state: Pick<StudioState, "selectedRunId" | "selectedVertexIndex" | "selectedGateId">,
  trace: TraceState,
) {
  const run = state.selectedRunId
    ? trace.runs.find((entry) => entry.id === state.selectedRunId)
    : null;
  const selectedRunId = run?.id ?? null;
  const selectedVertexIndex =
    run && state.selectedVertexIndex !== null
      ? Math.min(state.selectedVertexIndex, run.points.length - 1)
      : null;
  const selectedGateId =
    state.selectedGateId && trace.gates.some((gate) => gate.id === state.selectedGateId)
      ? state.selectedGateId
      : null;
  return { selectedRunId, selectedVertexIndex, selectedGateId };
}

function boundedHistory(entries: TraceHistoryEntry[]): TraceHistoryEntry[] {
  return entries.slice(-TRACE_HISTORY_LIMIT);
}

/** A later change to the same item that history did not record, so this step cannot be reversed safely. */
class HistoryConflict extends Error {}

/** Compare items by content. The revision counter and review decision are rewritten by the store itself
 * when geometry moves, so they do not count as someone else's edit. */
function sameContent(a: unknown, b: unknown): boolean {
  const strip = (_key: string, value: unknown) => (_key === "revision" || _key === "review" ? undefined : value);
  return JSON.stringify(a, strip) === JSON.stringify(b, strip);
}

/**
 * Move a collection from the state `from` to the state `to` by applying only what the step changed.
 * Items the step did not touch keep whatever they are now, so an edit made after the step (a run's
 * specification, a photo link) is never overwritten by an old snapshot.
 */
function mergeById<T extends { id: string }>(current: readonly T[], from: readonly T[], to: readonly T[], what: string): T[] {
  const fromMap = new Map(from.map((item) => [item.id, item]));
  const toMap = new Map(to.map((item) => [item.id, item]));
  const currentMap = new Map(current.map((item) => [item.id, item]));
  const out = new Map(current.map((item) => [item.id, item]));
  for (const item of from) if (!toMap.has(item.id)) out.delete(item.id);
  for (const item of to) {
    const was = fromMap.get(item.id);
    if (!was) { if (!out.has(item.id)) out.set(item.id, item); continue; }
    if (sameContent(was, item)) continue;
    const now = currentMap.get(item.id);
    if (!now) continue;
    if (!sameContent(now, was)) throw new HistoryConflict(`This ${what} was changed after that step, so the step can no longer be reversed safely.`);
    out.set(item.id, item);
  }
  const ordered = to.filter((item) => out.has(item.id)).map((item) => out.get(item.id)!);
  const placed = new Set(ordered.map((item) => item.id));
  for (const [id, item] of out) if (!placed.has(id)) ordered.push(item);
  return ordered;
}

/** Move the job to one side of a history entry (traces and, when recorded, annotations). */
function applyHistoryEntry(
  state: StudioState,
  entry: TraceHistoryEntry,
  side: "previous" | "next",
) {
  const verb = side === "previous" ? "Undid" : "Redid";
  const other = side === "previous" ? "next" : "previous";
  let job = state.job;
  let trace = traceStateFromJob(job);
  if (entry.command.type !== "annotation-change" && entry.command.type !== "takeoff-change" && entry.command.type !== "scale-zone-change") {
    const target: TraceState = {
      runs: mergeById(trace.runs, entry[other].runs, entry[side].runs, "run"),
      gates: mergeById(trace.gates, entry[other].gates, entry[side].gates, "gate"),
    };
    assertTraceChangeAuthority(state, target, entry.calibrations?.[side]);
    trace = target;
    job = revisedTraceJob(job, trace, {
      entityType: "job",
      entityId: job.id,
      action: "update",
      summary: `${verb} a trace change.`,
    });
  }
  if (entry.calibrations) {
    job = appendJobRevision(
      { ...job, calibrations: entry.calibrations[side] },
      { entityType: "job", entityId: job.id, action: "update", summary: `${verb} a scale zone change.` },
    );
  }
  if (entry.takeoff) {
    let merged: TakeoffSnapshot;
    try {
      merged = mergeTakeoff({ items: job.takeoffItems ?? [], assignments: job.takeoffAssignments ?? [] }, entry.takeoff[other], entry.takeoff[side]);
    } catch (error) {
      if (error instanceof TakeoffHistoryConflict) throw new HistoryConflict(error.message);
      throw error;
    }
    const withItems = { ...job, takeoffItems: merged.items, takeoffAssignments: merged.assignments };
    job = appendJobRevision(
      { ...withItems, takeoffAssignments: pruneAssignments(withItems) },
      { entityType: "job", entityId: job.id, action: "update", summary: `${verb} a takeoff change.` },
    );
  }
  if (entry.annotations) {
    const target = mergeById(job.annotations ?? [], entry.annotations[other], entry.annotations[side], "drawing item");
    const current = job.annotations ?? [];
    for (const sheet of changedAnnotationSheets(current, target)) assertSourceCoordinateAuthority(job, sheet);
    job = appendJobRevision(
      { ...job, annotations: target },
      { entityType: "job", entityId: job.id, action: "update", summary: `${verb} a drawing change.` },
    );
  }
  if (entry.assignments?.length && side === "previous") {
    // The step removed items that were assigned to takeoff lines; they come back assigned.
    const live = new Set<string>([...trace.runs.map((r) => r.id), ...trace.gates.map((g) => g.id), ...(job.annotations ?? []).map((a) => a.id)]);
    const items = new Set((job.takeoffItems ?? []).map((item) => item.id));
    const have = new Set((job.takeoffAssignments ?? []).map((item) => `${item.entityType}:${item.entityId}`));
    const back = entry.assignments.filter((item) => live.has(item.entityId) && items.has(item.itemId) && !have.has(`${item.entityType}:${item.entityId}`));
    if (back.length) job = { ...job, takeoffAssignments: [...(job.takeoffAssignments ?? []), ...back] };
  }
  const ids = new Set(job.annotations?.map((item) => item.id) ?? []);
  const live = new Set<string>([...trace.runs.map((r) => r.id), ...trace.gates.map((g) => g.id), ...ids]);
  const note = `${verb}: ${(entry.summary ?? "a change").replace(/\.$/, "")}${entry.sheet !== undefined && !/sheet \d/.test(entry.summary ?? "") ? ` (sheet ${entry.sheet + 1})` : ""}.`;
  const restoredCal = activeCalibration(job, state.sheet);
  return {
    job,
    ...(entry.calibrations ? { currentCalibration: restoredCal, scaleM: scaleForCalibration(restoredCal) } : {}),
    markups: markupsFromJob(job),
    ...repairedSelection(state, trace),
    selectedAreaId: state.selectedAreaId && ids.has(state.selectedAreaId) ? state.selectedAreaId : null,
    multiSelectedIds: state.multiSelectedIds.filter((id) => live.has(id)),
    historyNote: note,
  };
}

/**
 * What Delete or a group action would act on: the group, plus the single selection, limited to
 * items on the sheet and drawing that are open. A selected gate means the gate, not its run.
 */
export function selectionIds(
  state: Pick<StudioState, "job" | "sheet" | "multiSelectedIds" | "selectedRunId" | "selectedGateId" | "selectedAreaId">,
): string[] {
  const visible = new Set<string>([
    ...state.job.runs.filter((run) => run.sheet === state.sheet).map((run) => run.id),
    ...state.job.gates.filter((gate) => gate.sheet === state.sheet).map((gate) => gate.id),
    ...(state.job.annotations ?? [])
      .filter((item) => item.sheet === state.sheet && item.documentId === state.job.activeDocumentId)
      .map((item) => item.id),
  ]);
  const single = state.selectedGateId ? [state.selectedGateId] : [state.selectedRunId, state.selectedAreaId];
  return [...new Set([...state.multiSelectedIds, ...single].filter((id): id is string => Boolean(id) && visible.has(id as string)))];
}

/** A history entry recording what really happened to the job, including anything the store adjusted. */
function historyEntryFor(
  command: StoreTraceCommand,
  before: FencingJob,
  after: FencingJob,
  withAnnotations: boolean,
): TraceHistoryEntry {
  const previous = traceStateFromJob(before);
  const next = traceStateFromJob(after);
  const ids = (job: FencingJob) => new Set<string>([
    ...job.runs.map((r) => r.id), ...job.gates.map((g) => g.id), ...(job.annotations ?? []).map((a) => a.id),
  ]);
  const kept = ids(after);
  const gone = [...ids(before)].filter((id) => !kept.has(id));
  const assignments = (before.takeoffAssignments ?? []).filter((item) => gone.includes(item.entityId));
  // The sheet the step touched: the first run, gate or annotation that differs.
  const sheetOf = () => {
    for (const run of [...previous.runs, ...next.runs]) {
      const other = (previous.runs.includes(run) ? next.runs : previous.runs).find((r) => r.id === run.id);
      if (!other || !sameContent(other, run)) return run.sheet;
    }
    for (const gate of [...previous.gates, ...next.gates]) {
      const other = (previous.gates.includes(gate) ? next.gates : previous.gates).find((g) => g.id === gate.id);
      if (!other || !sameContent(other, gate)) return gate.sheet;
    }
    const sheets = changedAnnotationSheets(before.annotations ?? [], after.annotations ?? []);
    return sheets[0];
  };
  return {
    command,
    previous,
    next,
    ...(withAnnotations ? { annotations: { previous: before.annotations ?? [], next: after.annotations ?? [] } } : {}),
    ...(assignments.length ? { assignments } : {}),
    summary: after.revisionHistory.at(-1)?.summary,
    sheet: sheetOf(),
  };
}

/** T-14: one undoable step for a change to takeoff items or their assignments. Undo and redo apply only the difference between the two
 * recorded snapshots, so the snapshots are kept as recorded: a change made outside the history in between is left as it is. */
function takeoffHistory(stack: TraceHistoryEntry[], before: FencingJob, after: FencingJob, summary: string) {
  const snapshot = (job: FencingJob): TakeoffSnapshot => ({ items: job.takeoffItems ?? [], assignments: job.takeoffAssignments ?? [] });
  const entry: TraceHistoryEntry = {
    command: { type: "takeoff-change", summary },
    previous: traceStateFromJob(before), next: traceStateFromJob(after),
    takeoff: { previous: snapshot(before), next: snapshot(after) },
    summary,
  };
  return { traceUndoStack: boundedHistory([...stack, entry]), traceRedoStack: [] as TraceHistoryEntry[] };
}

/** One undoable step for a change that touched source annotations (and, optionally, traces). */
function annotationHistory(
  stack: TraceHistoryEntry[],
  before: FencingJob,
  after: FencingJob,
  command: StoreTraceCommand,
) {
  return {
    traceUndoStack: boundedHistory([...stack, historyEntryFor(command, before, after, true)]),
    traceRedoStack: [] as TraceHistoryEntry[],
  };
}

/** Sheets whose annotations differ between two snapshots (each needs source authority to change). */
function changedAnnotationSheets(from: AnnotationSnapshot, to: AnnotationSnapshot): number[] {
  const before = new Map(from.map((item) => [item.id, JSON.stringify(item)]));
  const after = new Map(to.map((item) => [item.id, JSON.stringify(item)]));
  const sheets = new Set<number>();
  for (const item of from) if (after.get(item.id) !== before.get(item.id)) sheets.add(item.sheet);
  for (const item of to) if (before.get(item.id) !== after.get(item.id)) sheets.add(item.sheet);
  return [...sheets];
}

function calibrationHasGeometry(job: FencingJob, sheet: number): boolean {
  return (
    job.runs.some((run) => run.sheet === sheet) ||
    job.gates.some((gate) => gate.sheet === sheet) ||
    (job.annotations ?? []).some((item) => item.sheet === sheet)
  );
}

function assertCalibrationCanChange(job: FencingJob, sheet: number) {
  if (hasLegacySourceEvidence(job, sheet))
    throw Error(
      "Legacy source coordinates are preserved read-only. Export the current manifest in Proof before a reviewed retrace.",
    );
  if (calibrationHasGeometry(job, sheet)) {
    throw new Error("Remove measurements from this sheet before changing its locked calibration.");
  }
}

function markupsFromJob(job: FencingJob): Markup[] {
  const bindingFor = (sheet: number, entityType: MeasurementZoneBinding["entityType"], entityId: string) =>
    getCalibrationForSheet(job.calibrations, sheet)?.measurementZoneBindings?.find(
      (entry) => entry.entityType === entityType && entry.entityId === entityId,
    );
  return [
    ...(job.annotations ?? []).map((annotation) => {
      const entityType: MeasurementZoneBinding["entityType"] =
        annotation.kind === "area" ? "area" : annotation.kind === "marker" ? "marker" : "sketch";
      const binding = bindingFor(annotation.sheet, entityType, annotation.id);
      return binding
        ? { ...annotation, zoneId: binding.zoneId, calibrationRevision: binding.calibrationRevision }
        : annotation;
    }),
    ...job.runs.map((run) => {
      const binding = bindingFor(run.sheet, "run", run.id);
      return {
        id: run.id,
        kind: "length" as const,
        label: run.label,
        value: run.lengthM,
        unit: "m",
        sheet: run.sheet,
        points: run.points,
        ...(binding ? { zoneId: binding.zoneId, calibrationRevision: binding.calibrationRevision } : {}),
      };
    }),
    ...job.gates.map((gate) => ({
      id: gate.id,
      kind: "count" as const,
      label: gate.label,
      value: 1,
      unit: "ea",
      sheet: gate.sheet,
      points: [gate.point],
    })),
  ];
}

function planBinary(content: StoredPlanContent | ProjectStoredPlanContent): PlanBinary {
  const { projectId: _projectId, ...binary } = content as StoredPlanContent & { projectId?: string };
  return { ...binary, bytes: new Uint8Array(content.bytes.slice(0)) };
}

export async function verifyStoredPlanContent(
  content: StoredPlanContent | ProjectStoredPlanContent | null,
  document: FencingJob["documents"][number],
  expectedProjectId?: string,
): Promise<PlanBinary> {
  if (!content)
    throw new Error(
      `${document.name} metadata exists, but its saved plan bytes are missing. Import the plan again.`,
    );
  if (document.sha256 === null)
    throw new Error(`${document.name} has no canonical SHA-256 metadata.`);
  if (
    (expectedProjectId !== undefined &&
      (!("projectId" in content) || content.projectId !== expectedProjectId)) ||
    content.documentId !== document.id ||
    content.name !== document.name ||
    content.kind !== document.kind ||
    !isPlanMimeType(document.kind, content.mimeType) ||
    content.bytes.byteLength !== content.sizeBytes
  ) {
    throw new Error(`${document.name} saved bytes do not match the canonical document metadata.`);
  }
  const actualSha256 = await sha256(new Uint8Array(content.bytes));
  if (actualSha256 !== document.sha256 || actualSha256 !== content.sha256) {
    throw new Error(`${document.name} failed SHA-256 verification.`);
  }
  return planBinary(content);
}

async function sha256(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle)
    throw new Error("SHA-256 verification is unavailable in this browser.");
  const input = new Uint8Array(bytes.byteLength);
  input.set(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", input.buffer);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function readiness(
  job: FencingJob,
  assets: RuntimeAssetReadiness,
  hydrated: boolean,
): QuoteReadiness {
  return getQuoteReadiness(job, assets, hydrated);
}

function jobForImportedPlan(job: FencingJob, imported: ImportedPlan, sheet = 0): FencingJob {
  const captured = captureDocumentWorkspace(job, sheet);
  let restored = restoreDocumentWorkspace(
    { ...captured, documents: [...captured.documents, imported.revision] },
    imported.revision,
  );
  // Register verified imported drawings once on open so Drawings, Takeoff, and Material Register share one lineage instead of requiring three registrations.
  if (
    imported.revision.source !== "sample" &&
    imported.revision.sha256 &&
    /^[a-f0-9]{64}$/.test(imported.revision.sha256)
  ) {
    const existingDrawings = restored.sourceDrawingRegister?.drawings ?? [];
    const alreadyRegistered = existingDrawings.some((drawing) =>
      drawing.revisions.some((rev) => rev.documentId === imported.revision.id),
    );
    if (!alreadyRegistered) {
      const cleanTitle = imported.revision.name.replace(/\.[^/.]+$/, "").trim() || imported.revision.name;
      const codeMatch = /^([A-Z]{1,4}\d{1,4}(?:[_-]\d{1,5})?)/i.exec(cleanTitle);
      const revMatch = /\b((?:DA|REV|R|ISSUE)[-_ ]?\d{1,3}[A-Z]?)\b/i.exec(cleanTitle);
      const pdf = imported.revision.kind === "pdf" ? pdfLabels(imported.revision.name) : null;
      const inferredNumber = (pdf?.number ?? codeMatch?.[1] ?? cleanTitle.slice(0, 32)).trim();
      const inferredRevision = (pdf?.label ?? revMatch?.[1] ?? "Issue 1").trim();
      restored = {
        ...restored,
        sourceDrawingRegister: {
          schemaVersion: 1,
          drawings: [
            ...existingDrawings,
            {
              id: createId("drawing"),
              title: cleanTitle,
              drawingNumber: inferredNumber || null,
              discipline: null,
              currentDocumentId: imported.revision.id,
              revisions: [
                {
                  documentId: imported.revision.id,
                  sourceSha256: imported.revision.sha256,
                  revisionLabel: inferredRevision,
                  issueDateText: null,
                  metadataConfirmed: true,
                  supersedesDocumentId: null,
                },
              ],
            },
          ],
        },
      };
    }
  }
  return appendJobRevision(
    restored,
    {
      entityType: "job",
      entityId: job.id,
      action: "update",
      summary: `Imported plan ${imported.revision.name}.`,
    },
    nowIso(),
  );
}

function appendSourceMarkup(job: FencingJob, markup: Markup): FencingJob {
  const document = job.documents.find((item) => item.id === job.activeDocumentId);
  if (!document || (markup.kind !== "area" && markup.kind !== "sketch" && markup.kind !== "marker" && markup.kind !== "angle"))
    throw Error("A source document is required for this annotation.");
  const coordinateSpace =
    activeCalibration(job, markup.sheet).coordinateSpace === "source-page-v1" && document.sha256
      ? ("source-page-v1" as const)
      : ("legacy-unverified" as const);
  const annotation = {
    ...markup,
    kind: markup.kind,
    quantityOrigin: "manual" as const,
    documentId: document.id,
    sourceSha256: document.sha256 ?? null,
    coordinateSpace,
    // Newly drawn rectangles, circles and polygons on calibrated sheets default to plan/room area so area (m2) and perimeter (m) are both immediately available; users can still reclassify to a sloped roof plane anytime.
    ...(markup.kind === "area" && coordinateSpace === "source-page-v1"
      ? { measurement: { entityType: "room-area" as const, revision: 1, holes: [], roofSlope: null } }
      : {}),
  };
  return appendJobRevision(
    { ...job, annotations: [...(job.annotations ?? []), annotation] },
    {
      entityType: "job",
      entityId: job.id,
      action: "update",
      summary: `Saved ${markup.label} on sheet ${markup.sheet + 1}.`,
    },
  );
}

/** Migration/test seam only. Production photo imports must use addPhotos with real bytes. */
export function addLegacyPhotoMetadataForMigration(
  job: FencingJob,
  photo: LegacyPhotoMetadataInput,
  timestamp = photo.addedAt ?? nowIso(),
): FencingJob {
  const record: PhotoEvidence = {
    id: photo.id ?? createId("photo"),
    revision: 1,
    name: photo.name,
    mimeType: photo.mimeType,
    sizeBytes: photo.sizeBytes,
    sha256: null,
    order: job.photos.length,
    addedAt: timestamp,
    updatedAt: timestamp,
    capturedAt: photo.capturedAt ?? null,
    source: photo.source ?? "web",
    caption: photo.caption,
    runIds: photo.runIds,
    gateIds: photo.gateIds,
  };
  return applyEvidenceCommand(job, { type: "add-photo", photo: record }, timestamp);
}

const initialJob = createDefaultJob();
let hydrationFlight: Promise<void> | null = null;
let documentSelectionVersion = 0;

type ProjectWorkspaceSettingKey = "skin" | "snappingEnabled" | "showSrc" | "showMan";

function workspaceSettingsPatch(projectId: string) {
  const preferences = readProjectWorkspaceSettings(projectId, browserProjectWorkspaceSettingsStorage());
  // A choice that could not be stored belongs to the project it was made in: it never follows the person into another one.
  return { ...preferences, workspaceSettingsProjectId: projectId, workspaceSettingsSaveError: null, workspaceSettingsUnsaved: {} };
}

/**
 * A settings action must be tied to the project whose control created it. This blocks a click
 * captured from a departing settings panel, and it also refuses writes while a project reload is
 * between identities.
 */
/** Applies one display or measurement choice: written on top of what is stored now plus any earlier choice that could not be stored; a refusal is kept to try again with the next change. */
function changeWorkspaceSetting(state: Pick<StudioState, "job" | "workspaceSettingsUnsaved">, patch: Partial<ProjectWorkspaceSettingsValue>) {
  const carried = { ...state.workspaceSettingsUnsaved, ...patch };
  const update = updateProjectWorkspaceSettings(state.job.id, carried, browserProjectWorkspaceSettingsStorage());
  return { ...update.value, workspaceSettingsSaveError: update.error, workspaceSettingsUnsaved: update.saved ? {} : carried };
}

function canChangeProjectWorkspaceSettings(
  state: Pick<StudioState, "job" | "workspaceSettingsProjectId" | "persistenceHydrated" | "persistenceRecoveryBlocked" | "hydrationStatus">,
  expectedProjectId?: string,
) {
  return (
    state.workspaceSettingsProjectId === state.job.id &&
    state.persistenceHydrated &&
    !state.persistenceRecoveryBlocked &&
    state.hydrationStatus === "ready" &&
    (expectedProjectId === undefined || expectedProjectId === state.job.id)
  );
}

const studioInstance = browserSingleton('xray.studio.store.v1', () => create<StudioState>((set, get) => ({
  discipline: initialJob.disciplineId ?? "auto",
  setDiscipline: (id) => {
    const state = get();
    const selected = getDiscipline(id);
    if (selected.id !== id) return;
    if (!state.persistenceHydrated || state.persistenceRecoveryBlocked || state.hydrationStatus !== "ready") {
      set({ persistenceError: "The project is still restoring or needs recovery. Its workflow selection was not changed." });
      return;
    }
    if (state.projectWriteStale) {
      set({ persistenceError: "A newer project revision exists in storage. Reload the project before changing its workflow selection." });
      return;
    }
    if ((state.job.disciplineId ?? "auto") === id) {
      if (state.discipline !== id) set({ discipline: id });
      return;
    }
    try {
      const job = appendJobRevision(
        { ...state.job, disciplineId: id },
        { entityType: "job", entityId: state.job.id, action: "update", summary: "Changed the project workflow selection." },
      );
      set({ job, discipline: id, persistenceError: null });
    } catch (error) {
      set({ persistenceError: error instanceof Error ? error.message : "The project workflow selection could not be saved." });
    }
  },
  job: initialJob,
  bomState: createBomState(initialJob.id),
  bomPersistenceError: null,
  takeoffItemError: null,
  selectedRunId: null,
  selectedAreaId: null,
  deductionAreaId: null,
  selectedVertexIndex: null,
  selectedGateId: null,
  traceError: null,
  traceUndoStack: [],
  multiSelectedIds: [],
  historyNote: null,
  traceRedoStack: [],
  photoPreviewUrls: {},
  photoError: null,
  activePlanBinary: null,
  sourceFocusRequest: null,
  sourceFocusOutcome: null,
  activePlanProjectId: null,
  documentError: null,
  persistenceError: null,
  persistenceHydrated: false,
  persistenceRecoveryBlocked: true,
  lastSavedJobRevision: null,
  lastSavedJobRaw: null,
  projectWriteStale: false,
  hydrationStatus: "idle",
  assetReadiness: EMPTY_RUNTIME_ASSET_READINESS,
  quoteReadiness: readiness(initialJob, EMPTY_RUNTIME_ASSET_READINESS, false),
  pane: "sheets",
  // [SC-21 designed model] begin
  designedBuilding: null,
  designedBuildingScope: null,
  // [SC-21 designed model] end
  sheet: 0,
  skin: "paper",
  workspaceSettingsProjectId: null,
  workspaceSettingsSaveError: null,
  workspaceSettingsUnsaved: {},
  lifted: false,
  chromeHidden: false,
  showSrc: true,
  showBld: true,
  showRoof: true,
  showMan: true,
  pose: "standing",
  cam: "iso",
  height: 0,
  az: -0.7,
  el: 0.35,
  dist: 1,
  planName: "Ruffles.pdf",
  takeoff: null,
  engineNote: "demo filename — PDF engine runs in the Tauri shell",
  scaleM: 1,
  currentCalibration: initialJob.calibrations[0],
  calibrationCapture: null,
  calibrationError: null,
  sourcePageBounds: {},
  tool: "none",
  pending: [],
  markups: [],
  trades: [],
  componentInventory: createEmptyInventory(initialJob.id),
  inventoryPersistenceError: null,
  inventoryRecoveryBlocked: false,
  selectedComponentId: null,
  componentFilterDiscipline: "all",
  componentFilterCategory: "all",
  componentSearchQuery: "",
  capsOpen: false,
  rightCollapsed: false,
  zoom2d: 1,
  pan2d: { x: 0, y: 0 },
  snappingEnabled: true,
  angleLock: "off",
  polarStepDeg: 15,
  floors: 1,
  explodeFloors: 0,
  activeFloor: null,
  showSurfaces: true,
  projectPreset: "ruffles",
  wtcLayers: { perimeter: true, core: true, floors: true },
  renderMaterials: defaultRenderMaterials(),
  renderMaterialsProjectId: initialJob.id,
  capturedView: null,
  geometryLock: true,
  setProjectPreset: (preset) => {
    if (preset === "wtc") {
      set({
        projectPreset: preset,
        planName: "WTC.DXF",
        floors: 110,
        pane: "model",
        cam: "iso",
        az: -0.75,
        el: 0.28,
        dist: 1.4,
      });
    } else if (preset === "highrise") {
      set({
        projectPreset: preset,
        planName: "191217_752 HIGH_FOR CONSTRUCTION L...",
        floors: 40,
        pane: "model",
        cam: "iso",
        az: -0.65,
        el: 0.32,
      });
    } else if (preset === "fencing") {
      set({
        projectPreset: preset,
        planName: "fencing-boundary.dxf",
        floors: 1,
        pane: "cost",
      });
    } else {
      set({
        projectPreset: "ruffles",
        planName: "10558 REV C - 356 RUFFLES RD, WILLOW...",
        floors: 1,
        pane: "model",
        sheet: 16,
      });
    }
  },
  toggleWtcLayer: (layer) =>
    set({
      wtcLayers: {
        ...get().wtcLayers,
        [layer]: !get().wtcLayers[layer],
      },
    }),
  setRenderMaterial: (key, val) =>
    set((state) => ({
      renderMaterials: { ...renderMaterialsForProject(state), [key]: val },
      renderMaterialsProjectId: state.job.id,
    })),
  setCapturedView: (val) => set({ capturedView: val }),
  toggleGeometryLock: () => set({ geometryLock: !get().geometryLock }),
  toggleSnapping: (expectedProjectId) => {
    const state = get();
    if (!canChangeProjectWorkspaceSettings(state, expectedProjectId)) return;
    set(changeWorkspaceSetting(state, { snappingEnabled: !state.snappingEnabled }));
  },
  cycleAngleLock: () => set({ angleLock: ({ off: "ortho", ortho: "polar", polar: "off" } as const)[get().angleLock] }),
  setAngleLock: (angleLock) => set({ angleLock }),
  setPolarStepDeg: (step) => { if (POLAR_STEPS.includes(step as (typeof POLAR_STEPS)[number])) set({ polarStepDeg: step }); },
  toggleSurfaces: () => set({ showSurfaces: !get().showSurfaces }),
  setFloors: (floors) => set({ floors: Math.max(1, Math.min(100, floors)) }),
  setExplodeFloors: (val) => set({ explodeFloors: Math.max(0, Math.min(3, val)) }),
  setActiveFloor: (floor) => set({ activeFloor: floor }),
  setPane: (pane) =>
    set({ pane, lifted: pane === "model" ? get().lifted : false, chromeHidden: false }),
  // [SC-21 designed model] begin
  setDesignedBuilding: (scene) => set((state) => ({ designedBuilding: scene, designedBuildingScope: scene ? {
    jobId: state.job.id, documentId: state.job.activeDocumentId, sha256: state.activePlanBinary?.sha256 ?? null,
  } : null })),
  // [SC-21 designed model] end
  setSheet: (sheet) => {
    const state = get();
    const activeDocument = state.job.documents.find(
      (document) => document.id === state.job.activeDocumentId,
    );
    const pageCount = activeDocument?.pageCount ?? 1;
    const safeSheet = Math.max(0, Math.min(pageCount - 1, sheet));
    const calibration = activeCalibration(state.job, safeSheet);
    const job = { ...state.job, activeSheet: safeSheet };
    const selectedRun = state.selectedRunId
      ? job.runs.find((run) => run.id === state.selectedRunId && run.sheet === safeSheet)
      : null;
    const selectedGate = state.selectedGateId
      ? job.gates.find((gate) => gate.id === state.selectedGateId && gate.sheet === safeSheet)
      : null;
    const calibrationState = {
      job,
      currentCalibration: calibration,
      scaleM: scaleForCalibration(calibration),
      calibrationCapture: null,
      calibrationError: null,
      pending: [],
      selectedRunId: selectedRun?.id ?? selectedGate?.runId ?? null,
      selectedVertexIndex: selectedRun ? state.selectedVertexIndex : null,
      selectedGateId: selectedGate?.id ?? null,
      ...(safeSheet === state.sheet ? {} : { multiSelectedIds: [] as string[], selectedAreaId: null, historyNote: null }),
    };
    if (activeDocument?.source !== "sample") {
      set({
        ...calibrationState,
        sheet: safeSheet,
        pose: "laid",
        cam: "plan",
        az: -Math.PI / 2,
        el: 1.38,
      });
      return;
    }
    const kind: SheetKind = SHEETS[safeSheet]?.kind ?? "plan";
    if (kind === "elev") {
      set({
        ...calibrationState,
        sheet: safeSheet,
        pose: "standing",
        cam: "iso",
        az: -0.7,
        el: 0.35,
      });
    } else {
      set({
        ...calibrationState,
        sheet: safeSheet,
        pose: "laid",
        cam: "plan",
        az: -Math.PI / 2,
        el: 1.38,
      });
    }
  },
  rotateSourcePage: (sheet, direction) => {
    try {
      const state = get();
      const document = state.job.documents.find((entry) => entry.id === state.job.activeDocumentId);
      if (!Number.isInteger(sheet) || sheet < 0 || (document?.pageCount != null && sheet >= document.pageCount))
        throw Error("Choose a page in the active source drawing before rotating it.");
      if (!document || document.source === "sample" || document.kind !== "pdf")
        throw Error("Page rotation is available for an imported PDF drawing.");
      assertLoadedSourceMatches(state, "rotating the source page");
      const calibration = activeCalibration(state.job, sheet);
      if (calibration.locked || calibration.candidates.length > 0 || calibrationHasGeometry(state.job, sheet))
        throw Error("Page orientation is locked once calibration or measurements exist. Remove that evidence before rotating the page.");
      if ((calibration.scaleZones?.length ?? 0) > 0)
        throw Error("Page orientation is locked once scale zones exist. Remove those scale zones before rotating the page.");
      const next = calibrationSchema.parse({
        ...calibration,
        pageRotationDeg: rotatePageRotationDeg(calibration.pageRotationDeg, direction),
      });
      const job = revisedCalibration(state.job, next, `Rotated source page ${sheet + 1} ${direction}.`);
      set({
        job,
        ...(state.sheet === sheet ? { currentCalibration: next } : {}),
        calibrationError: null,
        calibrationCapture: null,
        pending: [],
        tool: "none",
      });
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
    }
  },
  toggle: (k, expectedProjectId) => {
    const state = get();
    if (k === "showSrc" || k === "showMan" || k === "snappingEnabled") {
      if (!canChangeProjectWorkspaceSettings(state, expectedProjectId)) return;
      set(changeWorkspaceSetting(state, { [k]: !state[k] } as Partial<ProjectWorkspaceSettingsValue>));
      return;
    }
    set({ [k]: !state[k] } as Partial<StudioState>);
  },
  setSkin: (skin, expectedProjectId) => {
    const state = get();
    if (!canChangeProjectWorkspaceSettings(state, expectedProjectId)) return;
    set(changeWorkspaceSetting(state, { skin }));
  },
  lift: () =>
    set((s) => {
      if (!s.lifted) return { lifted: true, chromeHidden: false };
      if (!s.chromeHidden) return { chromeHidden: true };
      return { lifted: false, chromeHidden: false };
    }),
  hideChrome: () => set({ chromeHidden: !get().chromeHidden }),
  stand: () => set({ pose: "standing", cam: "iso", az: -0.7, el: 0.35 }),
  lay: () => set({ pose: "laid", cam: "plan", az: -Math.PI / 2, el: 1.38 }),
  setCam: (cam) =>
    set(
      cam === "plan"
        ? { cam, az: -Math.PI / 2, el: 1.38, pose: "laid" }
        : { cam, az: -0.7, el: 0.35, pose: "standing" },
    ),
  fit: () =>
    set({
      dist: 1,
      az: get().cam === "plan" ? -Math.PI / 2 : -0.7,
      el: get().cam === "plan" ? 1.38 : 0.35,
      zoom2d: 1,
      pan2d: { x: 0, y: 0 },
    }),
  setOrbit: (az, el) => set({ az, el }),
  setDist: (dist) => set({ dist }),
  setHeight: (h) => set({ height: h }),
  setScale: () =>
    set(calibrationFailure("Use a verified calibration candidate and lock it before measuring.")),
  setSourcePageBounds: (sheet, bounds) => {
    if (!Number.isInteger(sheet) || sheet < 0 || !validPageBounds(bounds)) return;
    const state = get();
    const calibration = activeCalibration(state.job, sheet);
    const activeDoc = state.job.documents.find((doc) => doc.id === state.job.activeDocumentId);
    const key = pageBoundsKey(activeDoc?.id, sheet, calibration.pageRotationDeg);
    const existing = state.sourcePageBounds[key];
    if (
      existing &&
      existing.x === bounds.x &&
      existing.y === bounds.y &&
      existing.width === bounds.width &&
      existing.height === bounds.height
    ) {
      return;
    }
    set({ sourcePageBounds: { ...state.sourcePageBounds, [key]: bounds } });
  },
  addScaleZone: (input) => {
    try {
      const state = get();
      const sheet = input.sheet ?? state.sheet;
      const loadedRef = assertLoadedSourceMatches(state, "adding a per-view scale zone");
      const activeDoc = state.job.documents.find((doc) => doc.id === state.job.activeDocumentId);
      if (!activeDoc || activeDoc.source === "sample" || !activeDoc.sha256 || !loadedRef) {
        throw new Error("Open a verified source drawing before adding a per-view scale zone.");
      }
      if (hasLegacySourceEvidence(state.job, sheet)) {
        throw new Error("Legacy source coordinates are preserved read-only. Export the current manifest in Proof first.");
      }
      const prior = activeCalibration(state.job, sheet);
      const nextRev = (prior.calibrationRevision ?? 1) + 1;
      const zone = createCalibratedScaleZone({
        id: createId("zone"),
        label: input.label,
        sheet,
        documentId: loadedRef.documentId,
        sourceSha256: loadedRef.sourceSha256,
        pageRotationDeg: prior.pageRotationDeg,
        box: input.box,
        metresPerUnit: input.metresPerUnit,
        evidenceKind: input.evidenceKind,
        evidence: input.evidence,
        knownDistanceM: input.knownDistanceM ?? null,
        points: input.points ?? null,
        printedDenominator: input.printedDenominator ?? null,
        calibrationRevision: nextRev,
      });
      const nextCal = calibrationSchema.parse({
        ...prior,
        coordinateSpace: "source-page-v1",
        calibrationRevision: nextRev,
        scaleZones: [...(prior.scaleZones ?? []), zone],
      });
      const nextJob = revisedCalibration(
        state.job,
        nextCal,
        `Added calibrated scale zone "${zone.label}" on sheet ${sheet + 1}.`,
      );
      const history: TraceHistoryEntry = {
        command: { type: "scale-zone-change", summary: `Added scale zone "${zone.label}".` },
        previous: traceStateFromJob(state.job),
        next: traceStateFromJob(nextJob),
        calibrations: { previous: state.job.calibrations, next: nextJob.calibrations },
        summary: `Added scale zone "${zone.label}"`,
        sheet,
      };
      set({
        job: nextJob,
        ...(state.sheet === sheet ? { currentCalibration: nextCal } : {}),
        calibrationError: null,
        traceError: null,
        traceUndoStack: boundedHistory([...state.traceUndoStack, history]),
        traceRedoStack: [],
      });
      return zone;
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
      return null;
    }
  },
  addNtsScaleZone: (input) => {
    try {
      const state = get();
      const sheet = input.sheet ?? state.sheet;
      const loadedRef = assertLoadedSourceMatches(state, "marking a Not to Scale (NTS) zone");
      const activeDoc = state.job.documents.find((doc) => doc.id === state.job.activeDocumentId);
      if (!activeDoc || activeDoc.source === "sample" || !activeDoc.sha256 || !loadedRef) {
        throw new Error("Open a verified source drawing before marking a Not to Scale (NTS) zone.");
      }
      const prior = activeCalibration(state.job, sheet);
      const nextRev = (prior.calibrationRevision ?? 1) + 1;
      const zone = createNtsScaleZone({
        id: createId("nts"),
        label: input.label,
        sheet,
        documentId: loadedRef.documentId,
        sourceSha256: loadedRef.sourceSha256,
        pageRotationDeg: prior.pageRotationDeg,
        box: input.box,
        reason: input.reason,
        calibrationRevision: nextRev,
      });
      const nextCal = calibrationSchema.parse({
        ...prior,
        coordinateSpace: prior.coordinateSpace ?? "source-page-v1",
        calibrationRevision: nextRev,
        scaleZones: [...(prior.scaleZones ?? []), zone],
      });
      const nextJob = revisedCalibration(
        state.job,
        nextCal,
        `Marked Not to Scale (NTS) zone "${zone.label}" on sheet ${sheet + 1}.`,
      );
      const history: TraceHistoryEntry = {
        command: { type: "scale-zone-change", summary: `Marked NTS zone "${zone.label}".` },
        previous: traceStateFromJob(state.job),
        next: traceStateFromJob(nextJob),
        calibrations: { previous: state.job.calibrations, next: nextJob.calibrations },
        summary: `Marked NTS zone "${zone.label}"`,
        sheet,
      };
      set({
        job: nextJob,
        ...(state.sheet === sheet ? { currentCalibration: nextCal } : {}),
        calibrationError: null,
        traceError: null,
        traceUndoStack: boundedHistory([...state.traceUndoStack, history]),
        traceRedoStack: [],
      });
      return zone;
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
      return null;
    }
  },
  removeScaleZone: (zoneId, targetSheet) => {
    try {
      const state = get();
      const sheet = targetSheet ?? state.sheet;
      const prior = activeCalibration(state.job, sheet);
      const existing = (prior.scaleZones ?? []).find((z) => z.id === zoneId);
      if (!existing) return false;
      const nextRev = (prior.calibrationRevision ?? 1) + 1;
      const nextCal = calibrationSchema.parse({
        ...prior,
        calibrationRevision: nextRev,
        scaleZones: (prior.scaleZones ?? []).filter((z) => z.id !== zoneId),
      });
      const nextJob = revisedCalibration(
        state.job,
        nextCal,
        `Removed scale zone "${existing.label}" on sheet ${sheet + 1}.`,
      );
      const history: TraceHistoryEntry = {
        command: { type: "scale-zone-change", summary: `Removed scale zone "${existing.label}".` },
        previous: traceStateFromJob(state.job),
        next: traceStateFromJob(nextJob),
        calibrations: { previous: state.job.calibrations, next: nextJob.calibrations },
        summary: `Removed scale zone "${existing.label}"`,
        sheet,
      };
      set({
        job: nextJob,
        ...(state.sheet === sheet ? { currentCalibration: nextCal } : {}),
        calibrationError: null,
        traceError: null,
        traceUndoStack: boundedHistory([...state.traceUndoStack, history]),
        traceRedoStack: [],
      });
      return true;
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
      return false;
    }
  },
  applyPrintedSheetScale: (denominator, evidence, expectedRevision, recoveryKey) => {
    try {
      const state = get();
      if (state.job.revision !== expectedRevision) throw Error('The project changed. Try applying the scale again.');
      const document = state.job.documents.find(item => item.id === state.job.activeDocumentId);
      const loadedRef = assertLoadedSourceMatches(state, "applying its printed scale");
      if (!document || document.source === 'sample' || document.kind !== 'pdf' || !document.sha256 || !loadedRef || loadedRef.documentId !== document.id || loadedRef.sourceSha256 !== document.sha256) throw Error('Open the original PDF before applying its printed scale.');
      if (isRasterConvertedDocument(document, state.activePlanBinary)) {
        throw Error('Printed scale cannot be applied to a converted image because its original paper size is unknown. Use two-point calibration against a printed dimension or scale bar instead.');
      }
      if (calibrationHasGeometry(state.job, state.sheet)) throw Error('This sheet already has measurements. They are preserved; a new scale cannot silently change them.');
      const prior = activeCalibration(state.job, state.sheet);
      const archive = readScaleRecovery(localStorage, recoveryKey) as { projectId?: unknown; revision?: unknown; sha256?: unknown; calibration?: unknown } | null;
      if (archive?.projectId !== state.job.id || archive?.revision !== expectedRevision || archive?.sha256 !== document.sha256 || JSON.stringify(archive?.calibration) !== JSON.stringify(prior)) throw Error('The previous calibration must be saved before applying a new scale.');
      const candidate = createScaleCalibrationCandidate({ id: `printed-${state.sheet}-${denominator}`, pageRotationDeg: prior.pageRotationDeg, source: 'declared', metresPerUnit: printedScaleMetresPerPoint(denominator), confidence: 0.95, provenance: { method: 'printed PDF scale', evidence, documentId: document.id, sourceSha256: document.sha256 } });
      const fresh = { ...createUnverifiedCalibration(state.sheet), pageRotationDeg: prior.pageRotationDeg, coordinateSpace: 'source-page-v1' as const };
      const next = lockCalibration(unlockedCalibrationWithCandidates(fresh, [candidate]), candidate.id);
      set({ job: revisedCalibration(state.job, next, `Applied printed 1:${denominator} on sheet ${state.sheet + 1}; prior calibration preserved in ${recoveryKey}.`), currentCalibration: next, scaleM: next.metresPerUnit, calibrationError: null, calibrationCapture: null, pending: [], tool: 'none', traceUndoStack: [], multiSelectedIds: [], selectedAreaId: null, historyNote: null, traceRedoStack: [] });
    } catch (error) { set(calibrationFailure(error instanceof Error ? error.message : String(error))); }
  },
  syncVerifiedEngineScale: (sheetIndex, mmPerPt, label, sourceDoc) => {
    try {
      if (!Number.isInteger(sheetIndex) || sheetIndex < 0 || !Number.isFinite(mmPerPt) || mmPerPt <= 0) return;
      const state = get();
      const document = state.job.documents.find((item) => item.id === state.job.activeDocumentId);
      if (
        !document ||
        document.source === "sample" ||
        isRasterConvertedDocument(document, state.activePlanBinary) ||
        document.id !== sourceDoc.documentId ||
        document.sha256 !== sourceDoc.sha256 ||
        state.activePlanBinary?.documentId !== document.id ||
        state.activePlanBinary?.sha256 !== document.sha256
      ) return;
      const prior = activeCalibration(state.job, sheetIndex);
      if (prior.locked || calibrationHasGeometry(state.job, sheetIndex)) return;
      const metresPerUnit = mmPerPt / 1000;
      const safeLabel = label.trim() || `1:${Math.round(metresPerUnit * 72 / 0.0254)}`;
      const candidate = createScaleCalibrationCandidate({
        id: `engine-verified-${sheetIndex}-${Math.round(mmPerPt * 100)}`,
        pageRotationDeg: prior.pageRotationDeg,
        source: "declared",
        metresPerUnit,
        confidence: 0.98,
        provenance: {
          method: "X-Ray engine verified scale",
          evidence: `Verified ${safeLabel} (${mmPerPt.toFixed(4)} mm/pt) by X-Ray engine on sheet ${sheetIndex + 1}; synced across Visualise and Takeoff.`,
          documentId: document.id,
          sourceSha256: document.sha256,
        },
      });
      const fresh = { ...createUnverifiedCalibration(sheetIndex), pageRotationDeg: prior.pageRotationDeg, coordinateSpace: "source-page-v1" as const };
      const next = lockCalibration(unlockedCalibrationWithCandidates(fresh, [candidate]), candidate.id);
      const nextJob = revisedCalibration(state.job, next, `Synced verified engine scale ${safeLabel} on sheet ${sheetIndex + 1}.`);
      set({
        job: nextJob,
        ...(state.sheet === sheetIndex ? { currentCalibration: next, scaleM: next.metresPerUnit, calibrationError: null } : {}),
      });
    } catch {
      // Fail closed: leave existing sheet calibration untouched.
    }
  },
  applyCadViewScale: (expectedRevision, recoveryKey) => {
    try {
      const state = get();
      if (state.job.revision !== expectedRevision) throw Error("The project changed. Try applying the scale again.");
      const document = state.job.documents.find(item => item.id === state.job.activeDocumentId);
      const view = document?.cadView;
      const loadedRef = assertLoadedSourceMatches(state, "applying its CAD sheet scale");
      if (!document || document.source === "sample" || document.kind !== "dxf" || !document.sha256 || !view || !loadedRef || loadedRef.documentId !== document.id || loadedRef.sourceSha256 !== document.sha256)
        throw Error("Open the original CAD drawing before applying its sheet scale.");
      if (view.mmPerPt === null) throw Error("This drawing's units could not be determined, so no sheet scale is available. Calibrate from a known dimension instead.");
      if (state.sheet !== 0) throw Error("A CAD drawing has a single sheet.");
      if (calibrationHasGeometry(state.job, state.sheet)) throw Error("This sheet already has measurements. They are preserved; a new scale cannot silently change them.");
      const prior = activeCalibration(state.job, state.sheet);
      const archive = readScaleRecovery(localStorage, recoveryKey) as { projectId?: unknown; revision?: unknown; sha256?: unknown; calibration?: unknown } | null;
      if (archive?.projectId !== state.job.id || archive?.revision !== expectedRevision || archive?.sha256 !== document.sha256 || JSON.stringify(archive?.calibration) !== JSON.stringify(prior))
        throw Error("The previous calibration must be saved before applying a new scale.");
      const basis = view.unitVerified
        ? `confirmed by ${view.unitBasis}`
        : `from ${view.unitBasis || "the file header"}, not corroborated by the drawing geometry`;
      const candidate = createScaleCalibrationCandidate({
        id: `cad-view-${state.sheet}-${view.ratio ?? "units"}`,
        pageRotationDeg: prior.pageRotationDeg,
        source: "declared",
        metresPerUnit: view.mmPerPt / 1000,
        confidence: view.unitVerified ? 0.95 : 0.8,
        provenance: {
          method: "CAD sheet units",
          evidence: `CAD drawing drawn at ${view.ratio ?? "its native scale"} from declared units (${view.unit}), ${basis}. One PDF point = ${view.mmPerPt.toFixed(4)} mm.`,
          documentId: document.id,
          sourceSha256: document.sha256,
        },
      });
      const fresh = { ...createUnverifiedCalibration(state.sheet), pageRotationDeg: prior.pageRotationDeg, coordinateSpace: "source-page-v1" as const };
      const next = lockCalibration(unlockedCalibrationWithCandidates(fresh, [candidate]), candidate.id);
      set({
        job: revisedCalibration(state.job, next, `Applied CAD sheet scale ${view.ratio ?? ""} on sheet ${state.sheet + 1}; prior calibration preserved in ${recoveryKey}.`),
        currentCalibration: next, scaleM: next.metresPerUnit, calibrationError: null, calibrationCapture: null,
        pending: [], tool: "none", traceUndoStack: [], multiSelectedIds: [], selectedAreaId: null, historyNote: null, traceRedoStack: [],
      });
    } catch (error) { set(calibrationFailure(error instanceof Error ? error.message : String(error))); }
  },
  startCalibrationCapture: (options) => {
    const state = get();
    const { sheet, job } = state;
    // A click handler may pass its event here; only an explicit { secondReference: true } asks for a second reference.
    const secondReference = typeof options === "object" && options !== null && (options as { secondReference?: unknown }).secondReference === true;
    if (hasLegacySourceEvidence(job, sheet)) {
      set(
        calibrationFailure(
          "Legacy source coordinates require reviewed recovery; export the current manifest in Proof.",
        ),
      );
      return;
    }
    let sourceRef: { documentId: string; sourceSha256: string } | null;
    try {
      sourceRef = assertLoadedSourceMatches(state, "starting a two-point calibration");
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
      return;
    }
    set({
      calibrationCapture: { projectId: job.id, sourceRef, sheet, points: [], ...(secondReference ? { candidateId: `manual-sheet-${sheet}-second` } : {}) },
      calibrationError: null,
      pending: [],
      tool: "none",
    });
  },
  cancelCalibrationCapture: () => set({ calibrationCapture: null, calibrationError: null }),
  addCalibrationPoint: (point) => {
    const state = get();
    const capture = state.calibrationCapture;
    if (!capture || capture.sheet !== state.sheet || capture.projectId !== state.job.id) {
      set(calibrationFailure("Start a two-point calibration on the current sheet first."));
      return;
    }
    try {
      const currentRef = assertLoadedSourceMatches(state, "capturing calibration points");
      if (JSON.stringify(currentRef) !== JSON.stringify(capture.sourceRef)) {
        throw new Error("The source drawing changed during calibration. Start the two-point capture again.");
      }
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
      return;
    }
    if (capture.points.length >= 2) {
      set(
        calibrationFailure(
          "Two calibration points are already captured. Enter the known distance or start again.",
        ),
      );
      return;
    }
    set({
      calibrationCapture: { ...capture, points: [...capture.points, point] },
      calibrationError: null,
    });
  },
  upsertManualCalibrationCandidate: (input) => {
    try {
      const state = get();
      const capture = state.calibrationCapture;
      if (!capture || capture.sheet !== state.sheet || capture.points.length !== 2) {
        throw new Error(
          "Capture exactly two points on the current sheet before entering a known distance.",
        );
      }
      if (capture.projectId !== state.job.id) {
        throw new Error("The project changed during calibration. Start the two-point capture again.");
      }
      assertCalibrationCanChange(state.job, state.sheet);
      const calibration = activeCalibration(state.job, state.sheet);
      const currentRef = assertLoadedSourceMatches(state, "saving a two-point calibration");
      if (JSON.stringify(currentRef) !== JSON.stringify(capture.sourceRef)) {
        throw new Error("The source drawing changed during calibration. Start the two-point capture again.");
      }
      if (usesImportedSource(state.job) && input.coordinateSpace !== "source-page-v1")
        throw Error("Source calibration requires explicit source-page-v1 coordinates.");
      if (capture.sourceRef && (
        input.provenance.documentId !== capture.sourceRef.documentId ||
        (input.provenance.sourceSha256 !== undefined && input.provenance.sourceSha256 !== null &&
          input.provenance.sourceSha256 !== capture.sourceRef.sourceSha256)
      )) {
        throw new Error("The calibration evidence does not match the drawing captured from.");
      }
      const candidateId = input.candidateId ?? capture.candidateId ?? `manual-sheet-${state.sheet}`;
      const secondReference = !input.candidateId && capture.candidateId !== undefined;
      const activeDoc = state.job.documents.find((d) => d.id === state.job.activeDocumentId) ?? null;
      const rasterConverted = isRasterConvertedDocument(activeDoc, state.activePlanBinary);
      const rawConfidence = input.confidence ?? 1;
      // #234: Never report >50% calibration confidence on a raster-converted image (pixel dimensions without true sheet paper size).
      const boundedConfidence = rasterConverted ? Math.min(rawConfidence, 0.5) : rawConfidence;
      const candidate = createTwoPointCalibrationCandidate({
        id: candidateId,
        pageRotationDeg: calibration.pageRotationDeg,
        source: "manual",
        points: [capture.points[0], capture.points[1]],
        distance: input.distance,
        transform: calibration.transform,
        confidence: boundedConfidence,
        provenance: {
          ...(capture.sourceRef ? { ...input.provenance, sourceSha256: capture.sourceRef.sourceSha256 } : input.provenance),
          ...(secondReference ? { method: `${input.provenance.method} (second reference)`.slice(0, 120) } : {}),
        },
      });
      assertCalibrationCandidateSourceBinding(state.job, candidate, state.sheet);
      const candidates = [
        ...calibration.candidates.filter((entry) => entry.id !== candidateId),
        candidate,
      ];
      const next = unlockedCalibrationWithCandidates(
        { ...calibration, coordinateSpace: input.coordinateSpace ?? calibration.coordinateSpace },
        candidates,
      );
      set({
        job: revisedCalibration(
          state.job,
          next,
          `Updated calibration candidate for sheet ${state.sheet + 1}.`,
        ),
        currentCalibration: next,
        scaleM: 1,
        calibrationCapture: null,
        calibrationError: null,
        pending: [],
        traceUndoStack: [], multiSelectedIds: [], selectedAreaId: null, historyNote: null,
        traceRedoStack: [],
      });
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
    }
  },
  ingestCalibrationCandidate: (input) => {
    try {
      const state = get();
      assertCalibrationCanChange(state.job, state.sheet);
      const calibration = activeCalibration(state.job, state.sheet);
      assertLoadedSourceMatches(state, "adding calibration evidence");
      const activeDoc = state.job.documents.find((d) => d.id === state.job.activeDocumentId) ?? null;
      const rasterConverted = isRasterConvertedDocument(activeDoc, state.activePlanBinary);
      const candidate = createScaleCalibrationCandidate({
        ...input,
        confidence: rasterConverted ? Math.min(input.confidence ?? 0.5, 0.5) : input.confidence,
        pageRotationDeg: input.pageRotationDeg ?? calibration.pageRotationDeg,
      });
      assertCalibrationCandidateSourceBinding(state.job, candidate, state.sheet);
      const candidates = [
        ...calibration.candidates.filter((entry) => entry.id !== candidate.id),
        candidate,
      ];
      const next = unlockedCalibrationWithCandidates(calibration, candidates);
      set({
        job: revisedCalibration(
          state.job,
          next,
          `Ingested calibration candidate for sheet ${state.sheet + 1}.`,
        ),
        currentCalibration: next,
        scaleM: 1,
        calibrationError: null,
        pending: [],
        traceUndoStack: [], multiSelectedIds: [], selectedAreaId: null, historyNote: null,
        traceRedoStack: [],
      });
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
    }
  },
  resolveCalibrationCandidate: (candidateId) => {
    try {
      const state = get();
      assertCalibrationCanChange(state.job, state.sheet);
      const calibration = activeCalibration(state.job, state.sheet);
      const candidate = calibration.candidates.find((entry) => entry.id === candidateId);
      if (!candidate) throw new Error("The selected calibration candidate is not available on this sheet.");
      assertLoadedSourceMatches(state, "resolving a calibration candidate");
      assertCalibrationCandidateSourceBinding(state.job, candidate, state.sheet);
      const next = unlockedCalibrationWithCandidates(
        calibration,
        calibration.candidates,
        candidateId,
      );
      set({
        job: revisedCalibration(
          state.job,
          next,
          `Resolved calibration for sheet ${state.sheet + 1}.`,
        ),
        currentCalibration: next,
        scaleM: 1,
        calibrationError: null,
        pending: [],
        traceUndoStack: [], multiSelectedIds: [], selectedAreaId: null, historyNote: null,
        traceRedoStack: [],
      });
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
    }
  },
  lockCurrentCalibration: (candidateId) => {
    try {
      const state = get();
      if (hasLegacySourceEvidence(state.job, state.sheet))
        throw Error(
          "Legacy source calibration cannot authorize measurements; export before reviewed recovery.",
        );
      const calibration = activeCalibration(state.job, state.sheet);
      const requestedCandidateId = candidateId ?? calibration.selectedCandidateId;
      if (requestedCandidateId) {
        assertLoadedSourceMatches(state, "locking its calibration");
        assertCalibrationSourceBinding(state, state.sheet, calibration, requestedCandidateId);
      }
      if (
        calibration.locked &&
        (candidateId === undefined || candidateId === calibration.selectedCandidateId)
      ) {
        set({ calibrationError: null, scaleM: calibration.metresPerUnit });
        return;
      }
      if (
        calibrationHasGeometry(state.job, state.sheet) &&
        (!calibration.locked ||
          (candidateId !== undefined && candidateId !== calibration.selectedCandidateId))
      ) {
        throw new Error(
          "Remove measurements from this sheet before changing its locked calibration.",
        );
      }
      const next = lockCalibration(calibration, candidateId ?? calibration.selectedCandidateId);
      set({
        job: revisedCalibration(
          state.job,
          next,
          `Locked calibration for sheet ${state.sheet + 1}.`,
        ),
        currentCalibration: next,
        scaleM: next.metresPerUnit,
        calibrationCapture: null,
        calibrationError: null,
        pending: [],
        traceUndoStack: [], multiSelectedIds: [], selectedAreaId: null, historyNote: null,
        traceRedoStack: [],
      });
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
    }
  },
  lockCalibrationAxes: (candidateIds) => {
    try {
      const state = get();
      if (hasLegacySourceEvidence(state.job, state.sheet))
        throw Error("Legacy source calibration cannot authorize measurements; export before reviewed recovery.");
      assertCalibrationCanChange(state.job, state.sheet);
      const calibration = activeCalibration(state.job, state.sheet);
      if (calibrationHasGeometry(state.job, state.sheet))
        throw new Error("Remove measurements from this sheet before changing its locked calibration.");
      assertLoadedSourceMatches(state, "locking its calibration");
      const next = lockCalibrationAxes(calibration, candidateIds);
      assertCalibrationSourceBinding(state, state.sheet, next, candidateIds[0]);
      const second = next.candidates.find((candidate) => candidate.id === candidateIds[1])!;
      assertCalibrationCandidateSourceBinding(state.job, second, state.sheet);
      const axes = next.axisScales!;
      set({
        job: revisedCalibration(
          state.job,
          next,
          `Locked separate scales on sheet ${state.sheet + 1}: across 1 unit = ${Number(axes.x.toPrecision(5))} m, down 1 unit = ${Number(axes.y.toPrecision(5))} m.`,
        ),
        currentCalibration: next,
        scaleM: next.metresPerUnit,
        calibrationCapture: null,
        calibrationError: null,
        pending: [],
        traceUndoStack: [], multiSelectedIds: [], selectedAreaId: null, historyNote: null,
        traceRedoStack: [],
      });
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
    }
  },
  unlockCurrentCalibration: () => {
    try {
      const state = get();
      assertCalibrationCanChange(state.job, state.sheet);
      const next = unlockCalibration(activeCalibration(state.job, state.sheet));
      set({
        job: revisedCalibration(
          state.job,
          next,
          `Unlocked calibration for sheet ${state.sheet + 1}.`,
        ),
        currentCalibration: next,
        scaleM: 1,
        calibrationError: null,
        pending: [],
        traceUndoStack: [], multiSelectedIds: [], selectedAreaId: null, historyNote: null,
        traceRedoStack: [],
      });
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
    }
  },
  unlockAndClearSheetMeasurements: () => {
    try {
      const state = get();
      if (hasLegacySourceEvidence(state.job, state.sheet)) {
        throw Error(
          "Legacy source coordinates are preserved read-only. Export the current manifest in Proof before a reviewed retrace.",
        );
      }
      const nextCal = unlockCalibration(activeCalibration(state.job, state.sheet));
      const clearedJob: FencingJob = {
        ...state.job,
        runs: state.job.runs.filter((r) => r.sheet !== state.sheet),
        gates: state.job.gates.filter((g) => g.sheet !== state.sheet),
        annotations: (state.job.annotations ?? []).filter((a) => a.sheet !== state.sheet),
      };
      set({
        job: revisedCalibration(
          clearedJob,
          nextCal,
          `Cleared sheet ${state.sheet + 1} measurements and unlocked calibration.`,
        ),
        currentCalibration: nextCal,
        scaleM: 1,
        calibrationError: null,
        pending: [],
        selectedRunId: null,
        selectedAreaId: null,
        selectedGateId: null,
        traceUndoStack: [], multiSelectedIds: [], historyNote: null,
        traceRedoStack: [],
      });
    } catch (error) {
      set(calibrationFailure(error instanceof Error ? error.message : String(error)));
    }
  },
  setTool: (t) => set((state) => ({ tool: t, pending: [], deductionAreaId: t === "area" ? state.deductionAreaId : null })),
  setZoom2d: (zoom2d) => set({ zoom2d }),
  setPan2d: (pan2d) => set({ pan2d }),
  requestSourceFocus: (request) => set({ sourceFocusRequest: request, sourceFocusOutcome: null }),
  finishSourceFocusRequest: (requestId, result) => set((state) =>
    state.sourceFocusRequest?.requestId === requestId
      ? { sourceFocusRequest: null, sourceFocusOutcome: { requestId, result } }
      : {},
  ),
  setPlanName: (name) => set({ planName: name }),
  updateSourceDrawingRegister: (command, expectedJobId, expectedJobRevision) => {
    const before = get();
    if (!before.persistenceHydrated || before.persistenceRecoveryBlocked) {
      return { ok: false, error: "The project is still restoring or needs recovery. Drawing-register edits are paused." };
    }
    if (before.projectWriteStale) {
      return { ok: false, error: "A newer project revision exists in storage. Reload the project before editing its drawing register." };
    }
    if (before.job.id !== expectedJobId || before.job.revision !== expectedJobRevision) {
      return { ok: false, error: "The project changed while this drawing-register edit was open. Review the current project and try again." };
    }
    try {
      const job = applySourceDrawingRegisterCommand(before.job, command);
      set({ job });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "The drawing register could not be updated." };
    }
  },
  updateSupportingDocumentRegister: (command, expectedJobId, expectedJobRevision) => {
    const before = get();
    if (!before.persistenceHydrated || before.persistenceRecoveryBlocked) {
      return { ok: false, error: "The project is still restoring or needs recovery. Supporting-document edits are paused." };
    }
    if (before.projectWriteStale) {
      return { ok: false, error: "A newer project revision exists in storage. Reload the project before editing its supporting-document register." };
    }
    if (before.job.id !== expectedJobId || before.job.revision !== expectedJobRevision) {
      return { ok: false, error: "The project changed while this supporting-document edit was open. Review the current project and try again." };
    }
    try {
      const job = applySupportingDocumentRegisterCommand(before.job, command);
      set({ job });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "The supporting-document register could not be updated." };
    }
  },
  selectDocument: async (documentId) => {
    const before = get();
    if (before.pending.length || before.calibrationCapture)
      throw Error("Finish or cancel the current trace or calibration before switching plans.");
    if (!before.job.documents.some((document) => document.id === documentId && document.source !== "sample"))
      throw Error("The selected source plan is unavailable.");
    if (
      documentId === before.job.activeDocumentId &&
      before.activePlanBinary &&
      before.activePlanProjectId === before.job.id &&
      before.activePlanBinary.documentId === documentId
    ) return;
    const version = ++documentSelectionVersion;
    set({
      activePlanBinary: null,
      activePlanProjectId: null,
      designedBuilding: null,
      designedBuildingScope: null,
      planName: null,
      takeoff: null,
      documentError: null,
      assetReadiness: {
        ...get().assetReadiness,
        document: { state: "loading", message: null },
      },
    });
    const unchanged = () =>
      version === documentSelectionVersion &&
      get().job === before.job &&
      get().sheet === before.sheet &&
      get().pending === before.pending &&
      get().calibrationCapture === before.calibrationCapture;
    const photoPreviewUrls: Record<string, string> = {};
    try {
      const prepared = await prepareDocumentSelection(
        before,
        documentId,
        async (document) =>
          verifyStoredPlanContent(
            await createBrowserPlanStore().get(before.job.id, document),
            document,
            before.job.id,
          ),
        unchanged,
      );
      const photoReadiness: RuntimeAssetReadiness["photos"] = {};
      const messages: string[] = [];
      if (prepared.job.photos.length) {
        const photoStore = createBrowserPhotoStore();
        for (const photo of prepared.job.photos) {
          const storedPhoto = await (photoStore.getOrMigrateLegacy?.(prepared.job.id, photo.id, photo) ??
            photoStore.get(prepared.job.id, photo.id, photo));
          const result = await verifyPhotoContent(storedPhoto, photo);
          if (result.status === "ready") {
            photoPreviewUrls[photo.id] = photoContentObjectUrl(result.content);
            photoReadiness[photo.id] = { state: "ready", message: null };
          } else {
            photoReadiness[photo.id] = { state: result.status, message: result.message };
            messages.push(result.message);
          }
        }
      }
      if (!unchanged())
        throw Error(
          "The workbench changed while this plan loaded. Your current work was preserved; select the plan again.",
        );
      const job = appendJobRevision(prepared.job, {
        entityType: "job",
        entityId: before.job.id,
        action: "update",
        summary: `Selected source ${prepared.binary.name}.`,
      });
      const sheet = job.activeSheet ?? 0,
        calibration = activeCalibration(job, sheet);
      set({
        job,
        activePlanBinary: prepared.binary,
        activePlanProjectId: before.job.id,
        planName: prepared.binary.name,
        sheet,
        currentCalibration: calibration,
        scaleM: scaleForCalibration(calibration),
        markups: markupsFromJob(job),
        pending: [],
        calibrationCapture: null,
        selectedRunId: null,
        selectedVertexIndex: null,
        selectedGateId: null,
        traceUndoStack: [], multiSelectedIds: [], selectedAreaId: null, historyNote: null,
        traceRedoStack: [],
        tool: "none",
        zoom2d: 1,
        pan2d: { x: 0, y: 0 },
        takeoff: null,
        engineNote: "Restored original source and its saved evidence.",
        documentError: null,
        calibrationError: null,
        traceError: null,
        photoPreviewUrls,
        photoError: messages.join(" ") || null,
        assetReadiness: { document: { state: "ready", message: null }, photos: photoReadiness },
      });
      for (const url of Object.values(before.photoPreviewUrls)) URL.revokeObjectURL(url);
    } catch (error) {
      for (const url of Object.values(photoPreviewUrls)) URL.revokeObjectURL(url);
      const current = get();
      if (version === documentSelectionVersion && current.job.id === before.job.id) {
        const message = error instanceof Error ? error.message : String(error);
        set({
          activePlanBinary: null,
          activePlanProjectId: null,
          designedBuilding: null,
          designedBuildingScope: null,
          documentError: message,
          assetReadiness: {
            ...current.assetReadiness,
            document: {
              state: /missing/i.test(message) ? "missing" : "corrupt",
              message,
            },
          },
        });
      }
      throw error;
    }
  },
  importPlan: async (imported) => get().importPlans([imported]),
  importPlans: async (importedPlans, revision) => {
    const before = get();
    let selectionVersion: number | null = null;
    try {
      if (!Array.isArray(importedPlans) || importedPlans.length === 0)
        throw Error("Choose at least one drawing to import.");
      if (before.pending.length || before.calibrationCapture)
        throw Error(
          "Finish or cancel the current trace or calibration before opening another plan.",
        );
      const ids = new Set<string>();
      for (const imported of importedPlans) {
        if (ids.has(imported.revision.id))
          throw Error("The selected batch contains the same source more than once. No drawings were saved.");
        ids.add(imported.revision.id);
      }
      if (before.job.documents.some((item) => ids.has(item.id)))
        throw Error("A selected source ID already exists in this project. Select the saved plan instead.");
      const revisionBlocked = () => {
        if (!revision) return false;
        const current = get();
        return !current.persistenceHydrated || current.persistenceRecoveryBlocked || current.projectWriteStale ||
          isReadOnlyWindow() || current.assetReadiness.document.state !== "ready" ||
          activePlanForCurrentProject(current) !== before.activePlanBinary || !before.activePlanBinary;
      };
      if (revisionBlocked()) throw Error("Wait for this project and its current drawing to finish loading before adding a revision.");
      const version = ++documentSelectionVersion;
      selectionVersion = version;
      let revisedJob: FencingJob | undefined;
      if (revision) {
        if (importedPlans.length !== 1) throw Error("Choose one PDF for the new revision.");
        // Pin both identities across the predecessor read. The normal import path checks
        // the incoming bytes against this same metadata before committing them.
        const plan = importedPlans[0];
        importedPlans = [{ ...plan, revision: { ...plan.revision }, binary: { ...plan.binary } }];
        revisedJob = preparePdfRevision(before.job, before.sheet, importedPlans[0].revision, revision);
        const prior = before.job.documents.find(d => d.id === before.job.activeDocumentId)!;
        await readVerifiedProjectPlan(before.job.id, prior);
      }
      const validated = await persistImportedPlanContents(
        importedPlans,
        before.job.id,
        createBrowserPlanStore(),
        () => {
          if (
            version !== documentSelectionVersion || revisionBlocked() ||
            get().job !== before.job ||
            get().pending !== before.pending ||
            get().calibrationCapture !== before.calibrationCapture
          )
            throw Error(
              "The workbench changed while the source was checked. Current work was preserved; open the plan again.",
            );
        },
      );
      if (
        version !== documentSelectionVersion || revisionBlocked() ||
        get().job !== before.job ||
        get().pending !== before.pending ||
        get().calibrationCapture !== before.calibrationCapture
      )
        throw Error(
          "The workbench changed while the source was stored. Current evidence was preserved; open the plan again.",
        );
      const active = validated[validated.length - 1];
      const importedJob = revisedJob ?? validated.reduce(
        (job, imported) => jobForImportedPlan(job, imported, before.sheet),
        before.job,
      );
      set((state) => ({
        activePlanBinary: active.binary,
        activePlanProjectId: before.job.id,
        documentError: null,
        planName: active.revision.name,
        takeoff: active.takeoff,
        engineNote: active.note,
        sheet: 0,
        scaleM: 1,
        currentCalibration: createUnverifiedCalibration(0),
        calibrationCapture: null,
        calibrationError: null,
        selectedRunId: null,
        selectedVertexIndex: null,
        selectedGateId: null,
        traceError: null,
        traceUndoStack: [], multiSelectedIds: [], selectedAreaId: null, historyNote: null,
        traceRedoStack: [],
        pending: [],
        markups: [],
        job: importedJob,
        assetReadiness: {
          ...state.assetReadiness,
          document: { state: "ready", message: null },
        },
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (
        (selectionVersion === null || selectionVersion === documentSelectionVersion) &&
        get().job === before.job
      ) {
        set({ documentError: message });
      }
      throw error;
    }
  },
  addPoint: (p) => {
    if (get().calibrationCapture) {
      get().addCalibrationPoint(p);
      return;
    }
    const state = get();
    const { tool, pending, sheet, job, markups } = state;
    try {
      assertSourceCoordinateAuthority(job, sheet);
    } catch (error) {
      set(calibrationFailure((error as Error).message));
      return;
    }
    if (tool === "count") {
      const runId = get().selectedRunId;
      if (!runId) {
        set({ traceError: "Select a run before placing a gate." });
        return;
      }
      get().upsertGate({ runId, point: p, widthM: 1 });
      return;
    }
    const calibration = activeCalibration(job, sheet);
    const activeDoc = job.documents.find((doc) => doc.id === job.activeDocumentId);
    const hasCalibratedZone = Boolean(
      activeDoc?.sha256 &&
        calibration.scaleZones?.some(
          (zone) =>
            zone.kind === "calibrated" &&
            zone.sheet === sheet &&
            zone.documentId === activeDoc.id &&
            zone.sourceSha256 === activeDoc.sha256 &&
            zone.pageRotationDeg === calibration.pageRotationDeg,
        ),
    );
    const needsLockedCalibration = tool === "length" || tool === "area" || tool === "sketch" || tool === "marker" || isShapeTool(tool);
    let resolvedPointZone: CalibratedScaleZone | null = null;
    if (needsLockedCalibration) {
      try {
        assertCalibrationSourceBinding(state, sheet, calibration);
      } catch (error) {
        set(calibrationFailure((error as Error).message));
        return;
      }
      if (calibration.scaleZones?.length && activeDoc?.sha256) {
        try {
          const pointResolution = resolveSheetPointsZone(state, sheet, calibration, [p]);
          if (pointResolution.status === "nts-blocked" || pointResolution.status === "ambiguity-blocked") {
            set({ ...calibrationFailure(pointResolution.message), traceError: pointResolution.message });
            return;
          }
          if (pointResolution.status === "calibrated-zone") {
            resolvedPointZone = pointResolution.zone;
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          set({ ...calibrationFailure(message), traceError: message });
          return;
        }
      }
    }
    if ((tool === "length" || tool === "area" || tool === "sketch" || tool === "marker" || isShapeTool(tool)) && !calibration.locked && !hasCalibratedZone) {
      set(
        calibrationFailure(
          "Lock a verified calibration for this sheet before drawing metric measurements.",
        ),
      );
      return;
    }
    if (tool === "marker") {
      if (!calibration.locked && !resolvedPointZone) {
        set(
          calibrationFailure(
            "Lock a verified calibration for this sheet before placing measurements outside a calibrated zone.",
          ),
        );
        return;
      }
      // A double click must not count one thing twice.
      const duplicate = markups.some(
        (markup) => markup.kind === "marker" && markup.sheet === sheet &&
          Math.hypot(markup.points[0].x - p.x, markup.points[0].y - p.y) < MARKER_MIN_SPACING,
      );
      // Silent on purpose: a notice banner shifts the canvas, so the second click of a
      // double click would land somewhere else and count a different spot.
      if (duplicate) return;
      // The next number after the highest in use, so removing Mark 02 never makes a second Mark 03.
      const number = markups.reduce((highest, markup) => {
        const used = markup.kind === "marker" ? Number(/(\d+)$/.exec(markup.label)?.[1] ?? 0) : 0;
        return Math.max(highest, used);
      }, 0) + 1;
      const zoneProps = resolvedPointZone
        ? { zoneId: resolvedPointZone.id, calibrationRevision: resolvedPointZone.calibrationRevision }
        : {};
      const markup: Markup = {
        id: uid(), kind: "marker", label: `Mark ${String(number).padStart(2, "0")}`,
        value: 1, unit: "ea", sheet, points: [p],
        ...zoneProps,
      };
      let nextJob = appendSourceMarkup(job, markup);
      if (resolvedPointZone) {
        nextJob = withMeasurementZoneBindings(nextJob, sheet, [
          { entityType: "marker", entityId: markup.id, zoneId: resolvedPointZone.id, calibrationRevision: resolvedPointZone.calibrationRevision },
        ]);
      }
      const historyPatch = annotationHistory(get().traceUndoStack, job, nextJob, { type: "annotation-change", summary: `Placed ${markup.label}.` });
      if (resolvedPointZone && historyPatch.traceUndoStack.length) {
        const last = historyPatch.traceUndoStack.at(-1)!;
        historyPatch.traceUndoStack = [...historyPatch.traceUndoStack.slice(0, -1), { ...last, calibrations: { previous: job.calibrations, next: nextJob.calibrations } }];
      }
      set({
        markups: [...markups, markup], job: nextJob,
        ...(resolvedPointZone ? { currentCalibration: activeCalibration(nextJob, sheet) } : {}),
        traceError: null,
        ...historyPatch,
      });
      return;
    }
    const next = [...pending, p];
    set({ pending: next });
    // A shape tool draws as soon as its last click lands; there is nothing to finish.
    if (isShapeTool(tool) && next.length >= SHAPE_CLICKS[tool]) get().commitPending();
  },
  commitPending: (origin: QuantityCreationOrigin = "manual") => {
    const state = get();
    const { tool, pending, sheet, markups, job } = state;
    try {
      assertLoadedSourceMatches(state, "committing a drawing measurement");
      assertSourceCoordinateAuthority(job, sheet);
    } catch (error) {
      set(calibrationFailure((error as Error).message));
      return;
    }
    const calibration = activeCalibration(job, sheet);
    const needsLockedCalibration = tool === "length" || tool === "area" || tool === "sketch" || isShapeTool(tool);
    if (needsLockedCalibration) {
      try {
        assertCalibrationSourceBinding(state, sheet, calibration);
      } catch (error) {
        set(calibrationFailure((error as Error).message));
        return;
      }
    }
    let resolvedZone: CalibratedScaleZone | null = null;
    if (needsLockedCalibration && pending.length > 0 && calibration.scaleZones?.length) {
      try {
        const resolution = resolveSheetPointsZone(state, sheet, calibration, pending);
        if (resolution.status === "nts-blocked" || resolution.status === "ambiguity-blocked") {
          set({ ...calibrationFailure(resolution.message), traceError: resolution.message });
          return;
        }
        if (resolution.status === "calibrated-zone") {
          resolvedZone = resolution.zone;
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        set({ ...calibrationFailure(message), traceError: message });
        return;
      }
    }
    if (needsLockedCalibration && !calibration.locked && !resolvedZone) {
      set(
        calibrationFailure(
          "Lock a verified calibration for this sheet before drawing metric measurements.",
        ),
      );
      return;
    }
    const effectiveCalibration = resolvedZone ? zoneEffectiveCalibration(calibration, resolvedZone) : calibration;
    const zoneProps = resolvedZone
      ? { zoneId: resolvedZone.id, calibrationRevision: resolvedZone.calibrationRevision }
      : {};
    if (isShapeTool(tool)) {
      if (pending.length < SHAPE_CLICKS[tool]) return;
      try {
        const built = shapeMarkup(tool, pending.slice(0, SHAPE_CLICKS[tool]), effectiveCalibration, sheet);
        if ("error" in built) {
          set({ pending: [], traceError: built.error });
          return;
        }
        const taggedMarkup: Markup = { ...built.markup, ...zoneProps };
        let nextJob = appendSourceMarkup(job, taggedMarkup);
        if (resolvedZone) {
          const bindings: MeasurementZoneBinding[] = taggedMarkup.kind === "area"
            ? [
                { entityType: "area", entityId: taggedMarkup.id, zoneId: resolvedZone.id, calibrationRevision: resolvedZone.calibrationRevision },
                { entityType: "perimeter", entityId: taggedMarkup.id, zoneId: resolvedZone.id, calibrationRevision: resolvedZone.calibrationRevision },
              ]
            : taggedMarkup.kind === "sketch"
              ? [{ entityType: "sketch", entityId: taggedMarkup.id, zoneId: resolvedZone.id, calibrationRevision: resolvedZone.calibrationRevision }]
              : [];
          nextJob = withMeasurementZoneBindings(nextJob, sheet, bindings);
        }
        const historyPatch = annotationHistory(get().traceUndoStack, job, nextJob, { type: "annotation-change", summary: `Drew ${taggedMarkup.label}.` });
        if (resolvedZone && historyPatch.traceUndoStack.length) {
          const last = historyPatch.traceUndoStack.at(-1)!;
          historyPatch.traceUndoStack = [...historyPatch.traceUndoStack.slice(0, -1), { ...last, calibrations: { previous: job.calibrations, next: nextJob.calibrations } }];
        }
        set({
          pending: [],
          markups: [...markups, taggedMarkup],
          job: nextJob,
          ...(resolvedZone ? { currentCalibration: activeCalibration(nextJob, sheet) } : {}),
          traceError: null,
          ...historyPatch,
        });
      } catch (error) {
        set({ pending: [], traceError: error instanceof Error ? error.message : String(error) });
      }
      return;
    }
    if (tool === "length" && pending.length >= 2) {
      try {
        const previous = traceStateFromJob(job);
        const id = createId("run");
        const runNumber = job.runs.length + 1;
        const run = createEditableRun(
          {
            id,
            revision: 1,
            sourceRef: activeSourceReference(job),
            sheet,
            label: `Run ${String(runNumber).padStart(2, "0")}`,
            points: pending,
            lengthM: 0,
            specification: createNewRunSpecification(job),
            photoIds: [],
            review: createReviewDecision(),
            quantityOrigin: origin,
          },
          effectiveCalibration,
          previous.gates,
        );
        const next = { ...previous, runs: [...previous.runs, run] };
        set((state) => {
          let created = revisedTraceJob(state.job, next, {
            entityType: "run",
            entityId: id,
            action: "create",
            summary: `Created ${run.label}.`,
          });
          if (resolvedZone) {
            created = withMeasurementZoneBindings(created, sheet, [
              { entityType: "run", entityId: id, zoneId: resolvedZone.id, calibrationRevision: resolvedZone.calibrationRevision },
            ]);
          }
          const baseHistory = historyEntryFor({ type: "create-run", runId: id }, state.job, created, false);
          const history: TraceHistoryEntry = resolvedZone
            ? { ...baseHistory, calibrations: { previous: state.job.calibrations, next: created.calibrations } }
            : baseHistory;
          return {
          job: created,
          ...(resolvedZone ? { currentCalibration: activeCalibration(created, sheet) } : {}),
          markups: markupsWithTrace(state.markups, next, created.calibrations).map((m) =>
            m.id === id ? { ...m, ...zoneProps } : m,
          ),
          pending: [],
          selectedRunId: id,
          selectedVertexIndex: null,
          selectedGateId: null,
          traceError: null,
          traceUndoStack: boundedHistory([...state.traceUndoStack, history]),
          traceRedoStack: [],
          };
        });
      } catch (error) {
        set({ traceError: error instanceof Error ? error.message : String(error), pending: [] });
      }
      return;
    }
    if (tool === "area" && pending.length >= 3) {
      // A self-crossing outline has a plausible shoelace sum that is not an area.
      const problem = polygonProblem(pending);
      if (problem) {
        set({ traceError: state.deductionAreaId
          ? `The deduction outline ${problem}. Cancel and redraw it so it does not cross itself.`
          : `The area outline ${problem}. Cancel and redraw it so it does not cross itself.` });
        return;
      }
      if (state.deductionAreaId) {
        const target = job.annotations?.find((item) => item.id === state.deductionAreaId);
        if (!target?.measurement) { set({ traceError: "Classify the area before adding a deduction." }); return; }
        const added = get().updateSourceArea(target.id, target.measurement.revision, { kind: "hole", points: pending.map((point) => ({ x: point.x, y: point.y })) });
        // A refused deduction keeps the drawing mode on so the opening can be redrawn; the reason is in traceError.
        set(added ? { pending: [], deductionAreaId: null, tool: "none" } : { pending: [] });
        return;
      }
      // Same document-space step runs use, so a non-identity transform cannot make
      // an area and a run on the same sheet disagree.
      const documentPoints = pending.map((point) => canvasPointToDocument(point, effectiveCalibration.transform));
      const markup: Markup = {
        id: uid(),
        kind: "area",
        label: "Area",
        value: areaM2(polyArea(documentPoints), effectiveCalibration),
        unit: "m\u00b2",
        sheet,
        points: pending,
        ...zoneProps,
      };
      let nextJob = appendSourceMarkup(job, markup);
      if (resolvedZone) {
        nextJob = withMeasurementZoneBindings(nextJob, sheet, [
          { entityType: "area", entityId: markup.id, zoneId: resolvedZone.id, calibrationRevision: resolvedZone.calibrationRevision },
          { entityType: "perimeter", entityId: markup.id, zoneId: resolvedZone.id, calibrationRevision: resolvedZone.calibrationRevision },
        ]);
      }
      const historyPatch = annotationHistory(get().traceUndoStack, job, nextJob, { type: "annotation-change", summary: `Drew ${markup.label}.` });
      if (resolvedZone && historyPatch.traceUndoStack.length) {
        const last = historyPatch.traceUndoStack.at(-1)!;
        historyPatch.traceUndoStack = [...historyPatch.traceUndoStack.slice(0, -1), { ...last, calibrations: { previous: job.calibrations, next: nextJob.calibrations } }];
      }
      set({
        pending: [],
        markups: [...markups, markup],
        job: nextJob,
        ...(resolvedZone ? { currentCalibration: activeCalibration(nextJob, sheet) } : {}),
        traceError: null,
        ...historyPatch,
      });
      return;
    }
    if (tool === "sketch" && pending.length >= 2) {
      const documentPoints = pending.map((point) => canvasPointToDocument(point, effectiveCalibration.transform));
      const metres = documentPoints
        .slice(1)
        .reduce((acc, pt, i) => acc + documentLengthM(documentPoints[i], pt, effectiveCalibration), 0);
      const markup: Markup = {
        id: uid(),
        kind: "sketch",
        label: "Manual trace",
        value: metres,
        unit: "m",
        sheet,
        points: pending,
        ...zoneProps,
      };
      let nextJob = appendSourceMarkup(job, markup);
      if (resolvedZone) {
        nextJob = withMeasurementZoneBindings(nextJob, sheet, [
          { entityType: "sketch", entityId: markup.id, zoneId: resolvedZone.id, calibrationRevision: resolvedZone.calibrationRevision },
        ]);
      }
      const historyPatch = annotationHistory(get().traceUndoStack, job, nextJob, { type: "annotation-change", summary: `Drew ${markup.label}.` });
      if (resolvedZone && historyPatch.traceUndoStack.length) {
        const last = historyPatch.traceUndoStack.at(-1)!;
        historyPatch.traceUndoStack = [...historyPatch.traceUndoStack.slice(0, -1), { ...last, calibrations: { previous: job.calibrations, next: nextJob.calibrations } }];
      }
      set({
        pending: [],
        markups: [...markups, markup],
        job: nextJob,
        ...(resolvedZone ? { currentCalibration: activeCalibration(nextJob, sheet) } : {}),
        traceError: null,
        ...historyPatch,
      });
    }
  },
  clearPending: () => set({ pending: [] }),
  beginAreaDeduction: (areaId) => {
    const state = get();
    const area = state.job.annotations?.find((item) => item.id === areaId && item.kind === "area" && item.sheet === state.sheet && item.documentId === state.job.activeDocumentId);
    if (!area) { set({ traceError: "Open the sheet that holds this area before adding a deduction." }); return; }
    if (!area.measurement) { set({ traceError: "Classify the area as a room area or roof plane before adding a deduction." }); return; }
    const zoneBound = calibratedZoneForEntity(state.currentCalibration, "area", areaId);
    if (!state.currentCalibration.locked && !zoneBound) { set({ traceError: "Lock the scale for this sheet before drawing a deduction." }); return; }
    set({ selectedAreaId: areaId, selectedRunId: null, selectedGateId: null, tool: "area", pending: [], deductionAreaId: areaId, traceError: null });
  },
  cancelAreaDeduction: () => set({ deductionAreaId: null, tool: "none", pending: [] }),
  selectSourceArea: (id) => {
    const state = get();
    if (state.multiSelectedIds.length) set({ multiSelectedIds: [] });
    if (id !== null && !state.job.annotations?.some(item => item.id === id && item.kind === "area" && item.sheet === state.sheet && item.documentId === state.job.activeDocumentId)) return;
    set({ selectedAreaId: id, selectedRunId: null, selectedVertexIndex: null, selectedGateId: null, tool: "none", pending: [], traceError: null, deductionAreaId: null });
  },
  updateSourceArea: (id, expectedRevision, change) => {
    const state = get();
    try {
      if (!state.persistenceHydrated || state.persistenceRecoveryBlocked || state.projectWriteStale || state.assetReadiness.document.state !== "ready")
        throw Error("Source and project storage must be ready before editing this area.");
      const document = state.job.documents.find(item => item.id === state.job.activeDocumentId);
      if (state.activePlanProjectId !== state.job.id || state.activePlanBinary?.documentId !== document?.id || !document?.sha256 || state.activePlanBinary?.sha256 !== document.sha256)
        throw Error("Reopen the matching original source bytes before editing this area.");
      const annotation = state.job.annotations?.find(item => item.id === id);
      if (annotation?.sheet !== state.sheet) throw Error("Open the source area's sheet before editing.");
      const job = changeSourceArea(state.job, id, expectedRevision, change);
      set({
        job, markups: markupsFromJob(job), traceError: null,
        ...annotationHistory(state.traceUndoStack, state.job, job, { type: "annotation-change", summary: "Edited an area." }),
      });
      return true;
    } catch (error) {
      set({ traceError: error instanceof Error ? error.message : String(error) });
      return false;
    }
  },
  selectVertex: (runId, vertexIndex) => {
    const run = get().job.runs.find((entry) => entry.id === runId);
    if (!run || vertexIndex < 0 || vertexIndex >= run.points.length) {
      set({ traceError: "The selected run vertex no longer exists." });
      return;
    }
    set({
      selectedRunId: runId,
      selectedVertexIndex: vertexIndex,
      selectedGateId: null,
      traceError: null,
    });
  },
  selectGate: (gateId) => {
    const gate = get().job.gates.find((entry) => entry.id === gateId);
    if (!gate) {
      set({ selectedGateId: null, traceError: "The selected gate no longer exists." });
      return;
    }
    set({
      selectedGateId: gateId,
      selectedRunId: gate.runId,
      selectedVertexIndex: null,
      multiSelectedIds: [],
      traceError: null,
    });
  },
  executeTraceCommand: (command) => {
    try {
      const state = get();
      const previous = traceStateFromJob(state.job);
      let commandCalibrations = state.job.calibrations;
      let finalCalibrations = state.job.calibrations;
      if (command.type === "split-run") {
        const targetRun = state.job.runs.find((entry) => entry.id === command.runId);
        if (targetRun) {
          const sheetCal = activeCalibration(state.job, targetRun.sheet);
          const zone = calibratedZoneForEntity(sheetCal, "run", targetRun.id);
          if (zone) {
            const existingBindings = sheetCal.measurementZoneBindings ?? [];
            const addedBindings = [
              { entityType: "run" as const, entityId: command.newRunIds[0], zoneId: zone.id, calibrationRevision: zone.calibrationRevision },
              { entityType: "run" as const, entityId: command.newRunIds[1], zoneId: zone.id, calibrationRevision: zone.calibrationRevision },
            ];
            const forCommand = calibrationSchema.parse({
              ...sheetCal,
              measurementZoneBindings: [
                ...existingBindings.filter(
                  (entry) => !(entry.entityType === "run" && (entry.entityId === command.newRunIds[0] || entry.entityId === command.newRunIds[1])),
                ),
                ...addedBindings,
              ],
            });
            const forFinal = calibrationSchema.parse({
              ...sheetCal,
              measurementZoneBindings: [
                ...existingBindings.filter(
                  (entry) => !(entry.entityType === "run" && (entry.entityId === targetRun.id || entry.entityId === command.newRunIds[0] || entry.entityId === command.newRunIds[1])),
                ),
                ...addedBindings,
              ],
            });
            commandCalibrations = replaceCalibration(state.job, forCommand).calibrations;
            finalCalibrations = replaceCalibration(state.job, forFinal).calibrations;
          }
        }
      } else if (command.type === "merge-runs") {
        const firstRun = state.job.runs.find((entry) => entry.id === command.firstRunId);
        const secondRun = state.job.runs.find((entry) => entry.id === command.secondRunId);
        if (firstRun && secondRun && firstRun.sheet === secondRun.sheet) {
          const sheetCal = activeCalibration(state.job, firstRun.sheet);
          const firstZone = calibratedZoneForEntity(sheetCal, "run", firstRun.id);
          const secondZone = calibratedZoneForEntity(sheetCal, "run", secondRun.id);
          if ((firstZone?.id ?? null) !== (secondZone?.id ?? null)) {
            throw new Error("Merged runs must belong to the same calibration or scale zone.");
          }
          if (firstZone) {
            const existingBindings = sheetCal.measurementZoneBindings ?? [];
            const mergedBinding = { entityType: "run" as const, entityId: command.mergedRunId, zoneId: firstZone.id, calibrationRevision: firstZone.calibrationRevision };
            const forCommand = calibrationSchema.parse({
              ...sheetCal,
              measurementZoneBindings: [
                ...existingBindings.filter(
                  (entry) => !(entry.entityType === "run" && entry.entityId === command.mergedRunId),
                ),
                mergedBinding,
              ],
            });
            const forFinal = calibrationSchema.parse({
              ...sheetCal,
              measurementZoneBindings: [
                ...existingBindings.filter(
                  (entry) => !(entry.entityType === "run" && (entry.entityId === firstRun.id || entry.entityId === secondRun.id || entry.entityId === command.mergedRunId)),
                ),
                mergedBinding,
              ],
            });
            commandCalibrations = replaceCalibration(state.job, forCommand).calibrations;
            finalCalibrations = replaceCalibration(state.job, forFinal).calibrations;
          }
        }
      }
      const result = applyTraceCommand(previous, command, commandCalibrations);
      assertTraceChangeAuthority(state, result.next, finalCalibrations);
      const revisedBase = revisedTraceJob(state.job, result.next, traceRevisionDescriptor(state.job, command));
      const calibrationsChanged = finalCalibrations !== state.job.calibrations;
      const revised = calibrationsChanged ? { ...revisedBase, calibrations: finalCalibrations } : revisedBase;
      const baseHistory = historyEntryFor(command, state.job, revised, false);
      const history: TraceHistoryEntry = calibrationsChanged
        ? { ...baseHistory, calibrations: { previous: state.job.calibrations, next: revised.calibrations } }
        : baseHistory;
      set({
        job: revised,
        ...(calibrationsChanged ? { currentCalibration: activeCalibration(revised, state.sheet) } : {}),
        markups: markupsWithTrace(state.markups, result.next, revised.calibrations),
        ...repairedSelection(state, result.next),
        traceError: null,
        traceUndoStack: boundedHistory([...state.traceUndoStack, history]),
        traceRedoStack: [],
      });
    } catch (error) {
      set({ traceError: error instanceof Error ? error.message : String(error) });
    }
  },
  moveRunVertex: (runId, vertexIndex, point) => {
    const run = get().job.runs.find((entry) => entry.id === runId);
    if (!run?.revision) {
      set({ traceError: `Unknown editable run: ${runId}` });
      return;
    }
    const before = get().traceUndoStack.at(-1);
    get().executeTraceCommand({
      type: "move-vertex",
      runId,
      expectedRevision: run.revision,
      vertexIndex,
      point,
    });
    if (get().traceError === null && get().traceUndoStack.at(-1) !== before)
      get().selectVertex(runId, vertexIndex);
  },
  insertRunVertex: (runId, segmentIndex, point) => {
    const run = get().job.runs.find((entry) => entry.id === runId);
    if (!run?.revision) {
      set({ traceError: `Unknown editable run: ${runId}` });
      return;
    }
    const before = get().traceUndoStack.at(-1);
    get().executeTraceCommand({
      type: "insert-vertex",
      runId,
      expectedRevision: run.revision,
      segmentIndex,
      point,
    });
    if (get().traceError === null && get().traceUndoStack.at(-1) !== before)
      get().selectVertex(runId, segmentIndex + 1);
  },
  removeRunVertex: (runId, vertexIndex) => {
    const run = get().job.runs.find((entry) => entry.id === runId);
    if (!run?.revision) {
      set({ traceError: `Unknown editable run: ${runId}` });
      return;
    }
    const before = get().traceUndoStack.at(-1);
    get().executeTraceCommand({
      type: "remove-vertex",
      runId,
      expectedRevision: run.revision,
      vertexIndex,
    });
    if (get().traceError === null && get().traceUndoStack.at(-1) !== before) {
      const changed = get().job.runs.find((entry) => entry.id === runId);
      if (changed) get().selectVertex(runId, Math.min(vertexIndex, changed.points.length - 1));
    }
  },
  splitRun: (runId, vertexIndex) => {
    const run = get().job.runs.find((entry) => entry.id === runId);
    if (!run?.revision) {
      set({ traceError: `Unknown editable run: ${runId}` });
      return;
    }
    const newRunIds: [string, string] = [createId("run"), createId("run")];
    const before = get().traceUndoStack.at(-1);
    get().executeTraceCommand({
      type: "split-run",
      runId,
      expectedRevision: run.revision,
      vertexIndex,
      newRunIds,
    });
    if (get().traceError === null && get().traceUndoStack.at(-1) !== before)
      get().selectRun(newRunIds[0]);
  },
  mergeRuns: (input) => {
    const first = get().job.runs.find((entry) => entry.id === input.firstRunId);
    const second = get().job.runs.find((entry) => entry.id === input.secondRunId);
    if (!first?.revision || !second?.revision) {
      set({ traceError: "Both editable runs are required before merging." });
      return;
    }
    const mergedRunId = input.mergedRunId ?? createId("run");
    const before = get().traceUndoStack.at(-1);
    get().executeTraceCommand({
      type: "merge-runs",
      firstRunId: first.id,
      firstExpectedRevision: first.revision,
      firstEndpoint: input.firstEndpoint,
      secondRunId: second.id,
      secondExpectedRevision: second.revision,
      secondEndpoint: input.secondEndpoint,
      mergedRunId,
      label: input.label,
    });
    if (get().traceError === null && get().traceUndoStack.at(-1) !== before)
      get().selectRun(mergedRunId);
  },
  upsertGate: (input) => {
    const state = get();
    const previous = (() => {
      try {
        return traceStateFromJob(state.job);
      } catch {
        return null;
      }
    })();
    const run = previous?.runs.find((entry) => entry.id === input.runId);
    if (!run) {
      set({ traceError: `Unknown editable run: ${input.runId}` });
      return;
    }
    if (!Number.isFinite(input.widthM) || input.widthM <= 0 || input.widthM > 30) {
      set({ traceError: "Gate width must be greater than zero and no more than 30 metres." });
      return;
    }
    const existing = input.id ? previous!.gates.find((entry) => entry.id === input.id) : undefined;
    const id = existing?.id ?? input.id ?? createId("gate");
    const gateNumber = state.job.gates.length + 1;
    const gate: GateRecord = {
      ...createGateSpecification(),
      ...existing,
      id,
      revision: existing?.revision,
      sourceRef: run.sourceRef ?? null,
      sheet: run.sheet,
      label: input.label ?? existing?.label ?? `Gate ${String(gateNumber).padStart(2, "0")}`,
      point: input.point,
      runId: run.id,
      widthM: input.widthM,
      heightM: input.heightM ?? existing?.heightM ?? null,
      type: input.type ?? existing?.type ?? "unselected",
      hardware: input.hardware ?? existing?.hardware ?? "",
      motorised: input.motorised ?? existing?.motorised ?? false,
      customType: input.customType ?? existing?.customType ?? "",
      openingDirection: input.openingDirection ?? existing?.openingDirection ?? "unselected",
      hingeSide: input.hingeSide ?? existing?.hingeSide ?? "unselected",
      latch: input.latch ?? existing?.latch ?? "",
      postSize: input.postSize ?? existing?.postSize ?? "",
      finish: input.finish ?? existing?.finish ?? "",
      clearanceM: input.clearanceM ?? existing?.clearanceM ?? null,
      notes: input.notes ?? existing?.notes ?? "",
      photoIds: existing?.photoIds ?? [],
      review: existing?.review ?? createReviewDecision(),
      quantityOrigin: existing ? (existing.quantityOrigin ?? "unrecorded") : "manual",
    };
    const before = state.traceUndoStack.at(-1);
    get().executeTraceCommand({
      type: "place-gate",
      gate,
      runId: run.id,
      expectedRevision: existing?.revision ?? null,
    });
    if (get().traceError === null && get().traceUndoStack.at(-1) !== before) get().selectGate(id);
  },
  removeGate: (gateId) => {
    const before = get().traceUndoStack.at(-1);
    get().executeTraceCommand({ type: "remove-gate", gateId });
    if (get().traceError === null && get().traceUndoStack.at(-1) !== before)
      set({ selectedGateId: null });
  },
  removeRun: (runId, expectedRevision) => {
    try {
      const state = get();
      const previous = traceStateFromJob(state.job);
      const run = previous.runs.find((entry) => entry.id === runId);
      if (!run) throw new Error(`Unknown fence run: ${runId}`);
      if (expectedRevision !== undefined && expectedRevision !== run.revision) {
        throw new Error(
          `Stale fence run revision for ${runId}: expected ${expectedRevision}, current ${run.revision}.`,
        );
      }
      const next = {
        runs: previous.runs.filter((entry) => entry.id !== runId),
        gates: previous.gates.filter((gate) => gate.runId !== runId),
      };
      assertTraceChangeAuthority(state, next);
      const removed = revisedTraceJob(state.job, next, {
        entityType: "run",
        entityId: run.id,
        action: "delete",
        summary: `Removed ${run.label}.`,
      });
      const history = historyEntryFor({ type: "remove-run", runId, expectedRevision: run.revision }, state.job, removed, false);
      set({
        job: removed,
        markups: markupsWithTrace(state.markups, next, removed.calibrations),
        ...repairedSelection(state, next),
        traceError: null,
        traceUndoStack: boundedHistory([...state.traceUndoStack, history]),
        traceRedoStack: [],
      });
    } catch (error) {
      set({ traceError: error instanceof Error ? error.message : String(error) });
    }
  },
  undoTrace: () => {
    const state = get();
    const entry = state.traceUndoStack.at(-1);
    if (!entry) return;
    try {
      const applied = applyHistoryEntry(state, entry, "previous");
      // The redo side records what the job really became, not what the step first recorded.
      const settled: TraceHistoryEntry = {
        ...entry,
        previous: traceStateFromJob(applied.job),
        ...(entry.annotations ? { annotations: { previous: applied.job.annotations ?? [], next: entry.annotations.next } } : {}),
      };
      set({
        ...applied,
        traceError: null,
        traceUndoStack: state.traceUndoStack.slice(0, -1),
        traceRedoStack: boundedHistory([...state.traceRedoStack, settled]),
      });
    } catch (error) {
      if (error instanceof HistoryConflict) {
        // This step can never be reversed now; drop it so earlier steps are not blocked behind it.
        set({
          traceUndoStack: state.traceUndoStack.slice(0, -1),
          traceError: `${error.message} It was skipped; edit the item directly.`,
        });
      } else set({ traceError: error instanceof Error ? error.message : String(error) });
    }
  },
  redoTrace: () => {
    const state = get();
    const entry = state.traceRedoStack.at(-1);
    if (!entry) return;
    try {
      const applied = applyHistoryEntry(state, entry, "next");
      const settled: TraceHistoryEntry = {
        ...entry,
        next: traceStateFromJob(applied.job),
        ...(entry.annotations ? { annotations: { previous: entry.annotations.previous, next: applied.job.annotations ?? [] } } : {}),
      };
      set({
        ...applied,
        traceError: null,
        traceUndoStack: boundedHistory([...state.traceUndoStack, settled]),
        traceRedoStack: state.traceRedoStack.slice(0, -1),
      });
    } catch (error) {
      if (error instanceof HistoryConflict) {
        set({
          traceRedoStack: state.traceRedoStack.slice(0, -1),
          traceError: `${error.message} It was skipped; edit the item directly.`,
        });
      } else set({ traceError: error instanceof Error ? error.message : String(error) });
    }
  },
  removeMarkup: (id) => {
    if (get().job.runs.some((run) => run.id === id)) {
      get().removeRun(id);
      return;
    }
    if (get().job.gates.some((gate) => gate.id === id)) {
      get().removeGate(id);
      return;
    }
    const state = get();
    const annotation = state.job.annotations?.find((item) => item.id === id);
    try {
      if (annotation) assertSourceCoordinateAuthority(state.job, annotation.sheet);
    } catch (error) {
      set({ traceError: error instanceof Error ? error.message : String(error) });
      return;
    }
    if (!annotation) {
      set({ markups: state.markups.filter((markup) => markup.id !== id) });
      return;
    }
    const nextJob = appendJobRevision(
      { ...state.job, annotations: state.job.annotations!.filter((item) => item.id !== id) },
      {
        entityType: "job",
        entityId: state.job.id,
        action: "update",
        summary: `Removed ${annotation.label}.`,
      },
    );
    set({
      markups: state.markups.filter((markup) => markup.id !== id),
      job: nextJob,
      selectedAreaId: state.selectedAreaId === id ? null : state.selectedAreaId,
      multiSelectedIds: state.multiSelectedIds.filter((entry) => entry !== id),
      ...annotationHistory(state.traceUndoStack, state.job, nextJob, { type: "annotation-change", summary: `Removed ${annotation.label}.` }),
    });
  },
  addTrade: (name) => {
    const n = name.trim().slice(0, 200);
    if (!n) return;
    const state = get(),
      trades = [...state.trades, { id: uid(), name: n, note: "Recorded from project evidence" }];
    set({
      trades,
      job: appendJobRevision(
        { ...state.job, componentRegistry: trades },
        {
          entityType: "job",
          entityId: state.job.id,
          action: "update",
          summary: `Added component ${n}.`,
        },
      ),
    });
  },
  removeTrade: (id) => {
    const state = get(),
      trades = state.trades.filter((item) => item.id !== id);
    set({
      trades,
      job: appendJobRevision(
        { ...state.job, componentRegistry: trades },
        {
          entityType: "job",
          entityId: state.job.id,
          action: "update",
          summary: "Removed component name.",
        },
      ),
    });
  },
  selectComponent: (id) => set({ selectedComponentId: id }),
  setComponentFilterDiscipline: (discipline) => set({ componentFilterDiscipline: discipline }),
  setComponentFilterCategory: (category) => set({ componentFilterCategory: category }),
  setComponentSearchQuery: (query) => set({ componentSearchQuery: query }),
  replaceInventoryWithEmpty: () => {
    const { job, inventoryRecoveryBlocked } = get();
    const emptyInventory = createEmptyInventory(job.id);
    // Replacing saved data is explicit recovery. Only a successful write can
    // release an unreadable-data lock; a failed replacement must retain it.
    const result = saveComponentInventory(job.id, emptyInventory);
    set({
      componentInventory: emptyInventory,
      selectedComponentId: null,
      inventoryRecoveryBlocked: result.ok ? false : inventoryRecoveryBlocked,
      inventoryPersistenceError: result.ok ? null
        : `Component inventory could not be saved (${result.reason}${result.preservedPrevious ? "; previous snapshot preserved" : ""}).`,
    });
  },
  setComponentInventory: (inventory) => {
    const state = get();
    const parsed = componentInventorySchema.safeParse(inventory);
    if (!parsed.success) {
      set({
        inventoryRecoveryBlocked: true,
        inventoryPersistenceError: "Component inventory was not accepted because its data is invalid. Reload the saved project or explicitly replace its inventory with an empty one.",
      });
      return;
    }
    const validated = parsed.data;
    if (validated.projectId !== state.job.id) {
      set({
        selectedComponentId: null,
        inventoryRecoveryBlocked: true,
        inventoryPersistenceError: "Component inventory belongs to a different project. The active inventory was left unchanged and persistence is blocked.",
      });
      return;
    }
    // Editing in memory does not acknowledge a failed restore. The hydrated
    // autosave subscription uses the same guarded action as explicit Save.
    set({ componentInventory: validated });
  },
  saveCurrentInventory: () => {
    const state = get();
    if (state.inventoryRecoveryBlocked) {
      return { ok: false, reason: "recovery-required", preservedPrevious: true };
    }
    if (state.componentInventory.projectId !== state.job.id) {
      const error = "Component inventory belongs to a different project. Persistence is blocked until the active project is restored.";
      set({ inventoryRecoveryBlocked: true, inventoryPersistenceError: error, selectedComponentId: null });
      return { ok: false, reason: "project-mismatch", preservedPrevious: true };
    }
    const result = saveComponentInventory(state.job.id, state.componentInventory);
    if (result.ok) {
      if (state.inventoryPersistenceError) set({ inventoryPersistenceError: null });
    } else {
      const error = storeFailureText("The component inventory", result);
      if (state.inventoryPersistenceError !== error) set({ inventoryPersistenceError: error });
    }
    return result;
  },
  loadCurrentInventory: () => {
    const state = get();
    const result = loadComponentInventory(state.job.id);
    if (result.ok) {
      set({ componentInventory: result.inventory, selectedComponentId: null, inventoryPersistenceError: null, inventoryRecoveryBlocked: false });
    } else if (result.reason === "not-found") {
      set({ componentInventory: createEmptyInventory(state.job.id), selectedComponentId: null, inventoryPersistenceError: null, inventoryRecoveryBlocked: false });
    } else {
      set({
        componentInventory: createEmptyInventory(state.job.id),
        selectedComponentId: null,
        inventoryRecoveryBlocked: true,
        inventoryPersistenceError: `Saved component inventory could not be restored (${result.reason}). Unreadable data preserved in storage; autosave blocked until recovery.`,
      });
    }
    return result;
  },
  updateSite: (site) =>
    set((state) => ({
      job: appendJobRevision(
        {
          ...state.job,
          site: { ...state.job.site, ...site },
        },
        {
          entityType: "job",
          entityId: state.job.id,
          action: "update",
          summary: "Updated site details.",
        },
      ),
    })),
  commitRouteChange: (design, expected, change) => {
    try {
      const saved = persistRouteChange(get(), design, expected, change);
      storedServiceChanges.add(saved.job);
      set(saved);
    } catch (error) {
      if (error instanceof ServiceWriteConflict)
        set({ persistenceError: error.message, projectWriteStale: true, persistenceRecoveryBlocked: true });
      throw error;
    }
  },
  updateJobName: (name) => {
    if (!name.trim()) return;
    set((state) => ({
      job: appendJobRevision(
        { ...state.job, name: name.slice(0, 200) },
        {
          entityType: "job",
          entityId: state.job.id,
          action: "update",
          summary: "Updated job name.",
        },
      ),
    }));
  },
  addTakeoffItem: (draft) => {
    try {
      const { job } = get();
      const result = addItemToList(job.takeoffItems ?? [], draft);
      const nextJob = appendJobRevision(
        { ...job, takeoffItems: result.items },
        { entityType: "job", entityId: job.id, action: "create", summary: `Added takeoff item "${result.item.name}".` },
      );
      set({ job: nextJob, takeoffItemError: null, ...takeoffHistory(get().traceUndoStack, job, nextJob, `Added takeoff item "${result.item.name}".`) });
      return result.item.id;
    } catch (error) {
      set({ takeoffItemError: takeoffItemMessage(error) });
      return null;
    }
  },
  updateTakeoffItem: (id, patch) => {
    try {
      const { job } = get();
      const items = updateItemInList(job.takeoffItems ?? [], job.takeoffAssignments ?? [], id, patch);
      const renamed = patch.name !== undefined ? ` and renamed it to "${patch.name.trim()}"` : "";
      const classified = patch.classification === null ? " and removed its classification" : patch.classification ? ` and classified it as ${patch.classification.pathAtBinding.slice(0, 200)}` : "";
      const nextJob = appendJobRevision(
        { ...job, takeoffItems: items },
        { entityType: "job", entityId: job.id, action: "update", summary: `Updated takeoff item${renamed}${classified}.` },
      );
      set({ job: nextJob, takeoffItemError: null, ...takeoffHistory(get().traceUndoStack, job, nextJob, `Updated takeoff item${renamed}${classified}.`) });
      return true;
    } catch (error) {
      set({ takeoffItemError: takeoffItemMessage(error) });
      return false;
    }
  },
  removeTakeoffItem: (id) => {
    try {
      const { job } = get();
      const name = (job.takeoffItems ?? []).find((item) => item.id === id)?.name ?? "item";
      const result = removeItemFromList(job.takeoffItems ?? [], job.takeoffAssignments ?? [], id);
      const nextJob = appendJobRevision(
        { ...job, takeoffItems: result.items, takeoffAssignments: result.assignments },
        { entityType: "job", entityId: job.id, action: "delete", summary: `Removed takeoff item "${name}".` },
      );
      set({ job: nextJob, takeoffItemError: null, ...takeoffHistory(get().traceUndoStack, job, nextJob, `Removed takeoff item "${name}" and its assignments.`) });
      return true;
    } catch (error) {
      set({ takeoffItemError: takeoffItemMessage(error) });
      return false;
    }
  },
  assignTakeoffItem: (entityType, entityId, itemId) => {
    try {
      const { job } = get();
      const assignments = assignMeasurement(job.takeoffItems ?? [], job.takeoffAssignments ?? [], entityType, entityId, itemId);
      const withoutOrphans = pruneAssignments({ ...job, takeoffAssignments: assignments });
      const summary = itemId === null ? `Unassigned a ${entityType} from its takeoff item.` : `Assigned a ${entityType} to a takeoff item.`;
      const nextJob = appendJobRevision(
        { ...job, takeoffAssignments: withoutOrphans },
        { entityType: "job", entityId: job.id, action: itemId === null ? "unlink" : "link", summary },
      );
      set({ job: nextJob, takeoffItemError: null, ...takeoffHistory(get().traceUndoStack, job, nextJob, summary) });
      return true;
    } catch (error) {
      set({ takeoffItemError: takeoffItemMessage(error) });
      return false;
    }
  },
  bulkAssignTakeoff: (targets, itemId) => {
    try {
      const { job } = get();
      const assignments = assignMeasurements(job.takeoffItems ?? [], job.takeoffAssignments ?? [], targets, itemId);
      const withoutOrphans = pruneAssignments({ ...job, takeoffAssignments: assignments });
      const name = itemId === null ? null : (job.takeoffItems ?? []).find((item) => item.id === itemId)?.name;
      const summary = itemId === null ? `Unassigned ${targets.length} measurements from their takeoff items.` : `Assigned ${targets.length} measurements to "${name}".`;
      const nextJob = appendJobRevision(
        { ...job, takeoffAssignments: withoutOrphans },
        { entityType: "job", entityId: job.id, action: itemId === null ? "unlink" : "link", summary },
      );
      set({ job: nextJob, takeoffItemError: null, ...takeoffHistory(get().traceUndoStack, job, nextJob, summary) });
      return true;
    } catch (error) {
      set({ takeoffItemError: takeoffItemMessage(error) });
      return false;
    }
  },
  bulkClassifyTakeoffItems: (itemIds, classification) => {
    try {
      const { job } = get();
      if (!itemIds.length) throw new TakeoffItemError("Choose at least one item.");
      let items = job.takeoffItems ?? [];
      for (const id of itemIds) items = updateItemInList(items, job.takeoffAssignments ?? [], id, { classification });
      const summary = classification === null
        ? `Removed the classification of ${itemIds.length} takeoff items.`
        : `Classified ${itemIds.length} takeoff items as ${classification!.pathAtBinding.slice(0, 200)}.`;
      const nextJob = appendJobRevision(
        { ...job, takeoffItems: items },
        { entityType: "job", entityId: job.id, action: "update", summary },
      );
      set({ job: nextJob, takeoffItemError: null, ...takeoffHistory(get().traceUndoStack, job, nextJob, summary) });
      return true;
    } catch (error) {
      set({ takeoffItemError: takeoffItemMessage(error) });
      return false;
    }
  },
  reclassifyTakeoffItems: (itemIds, change) => {
    try {
      const { job } = get();
      const before = job.takeoffItems ?? [];
      const items = reclassifyItems(before, itemIds, change);
      // Only the items' trade or work package changes; assignments and measurements are left exactly as they are.
      if (items.every((item, index) => item[change.field] === before[index][change.field])) {
        set({ takeoffItemError: null });
        return true;
      }
      const value = items.find((item) => item.id === itemIds[0])?.[change.field] ?? null;
      const count = `${itemIds.length} takeoff ${itemIds.length === 1 ? "item" : "items"}`;
      const summary = value === null ? `Removed the ${GROUP_NOUN[change.field]} of ${count}.` : `Moved ${count} to ${GROUP_NOUN[change.field]} "${value}".`;
      const nextJob = appendJobRevision(
        { ...job, takeoffItems: items },
        { entityType: "job", entityId: job.id, action: "update", summary },
      );
      set({ job: nextJob, takeoffItemError: null, ...takeoffHistory(get().traceUndoStack, job, nextJob, summary) });
      return true;
    } catch (error) {
      set({ takeoffItemError: takeoffItemMessage(error) });
      return false;
    }
  },
  reviewTakeoffOverlap: (pairId, decision) => {
    try {
      const state = get();
      const job = state.job;
      const document = job.documents.find((entry) => entry.id === job.activeDocumentId) ?? null;
      const binary = state.activePlanBinary;
      if (
        !document || document.source === "sample" || !document.sha256 ||
        state.activePlanProjectId !== job.id || binary?.documentId !== document.id ||
        binary.sha256 !== document.sha256 || state.assetReadiness.document.state !== "ready" ||
        state.projectWriteStale || state.persistenceRecoveryBlocked
      ) throw new TakeoffItemError("Open and verify this project's current drawing before reviewing line overlap.");

      const measurements = listTakeoffMeasurements(job, { sourceReady: true });
      const pair = computeTakeoffTotals(job, measurements).overlapPairs.find((candidate) => candidate.id === pairId);
      if (!pair) throw new TakeoffItemError("This overlap review is stale. Refresh the current drawing and review its updated measurements.");
      const currentReviews = job.takeoffOverlapReviews ?? [];
      const existing = currentReviews.find((review) => review.pairId === pairId);
      if (decision === null && pair.decision === null) {
        throw new TakeoffItemError("This overlap pair is already awaiting review.");
      }
      if (decision !== null && pair.decision === decision) return true;

      const nextReviews = decision === null
        ? currentReviews.filter((review) => review.pairId !== pairId)
        : [
            ...currentReviews.filter((review) => review.pairId !== pairId),
            takeoffOverlapReviewSchema.parse({
              pairId: pair.id,
              projectId: pair.projectId,
              documentId: pair.documentId,
              sourceSha256: pair.sourceSha256,
              sheet: pair.sheet,
              itemId: pair.itemId,
              left: {
                entityType: pair.left.entityType,
                entityId: pair.left.entityId,
                geometryFingerprint: pair.left.geometryFingerprint,
              },
              right: {
                entityType: pair.right.entityType,
                entityId: pair.right.entityId,
                geometryFingerprint: pair.right.geometryFingerprint,
              },
              decision,
              reviewedAt: new Date().toISOString(),
              reviewedBy: "local operator",
            }),
          ];
      if (nextReviews.length > 20000) throw new TakeoffItemError("This project has reached the saved overlap-review limit.");
      if (decision === null && !existing) throw new TakeoffItemError("No saved decision exists for this overlap pair.");
      set({
        job: appendJobRevision(
          { ...job, takeoffOverlapReviews: nextReviews },
          {
            entityType: "job", entityId: job.id, action: "update",
            summary: decision === null ? "Reopened a source-line overlap review." : "Saved a source-line overlap review decision.",
          },
        ),
        takeoffItemError: null,
      });
      return true;
    } catch (error) {
      set({ takeoffItemError: takeoffItemMessage(error) });
      return false;
    }
  },
  associateTakeoffModelPart: (draft) => {
    try {
      const state = get();
      const job = state.job;
      const document = job.documents.find((entry) => entry.id === job.activeDocumentId) ?? null;
      const binary = state.activePlanBinary;
      if (
        !document || document.source === "sample" || !document.sha256 ||
        state.activePlanProjectId !== job.id || binary?.documentId !== document.id ||
        binary.sha256 !== document.sha256 || state.assetReadiness.document.state !== "ready" ||
        state.projectWriteStale || state.persistenceRecoveryBlocked
      ) throw new Error("Open and verify the active project's original drawing before linking a model part.");
      if (
        draft.projectId !== job.id || draft.documentId !== document.id ||
        draft.sourceSha256 !== document.sha256 || !/^[a-f0-9]{64}$/.test(draft.modelFingerprint)
      ) throw new Error("This model part belongs to a different project or drawing revision. Refresh the source model and try again.");
      const measurementExists = listTakeoffMeasurements(job, { sourceReady: true }).some(
        (measurement) => measurement.entityType === draft.entityType && measurement.entityId === draft.entityId,
      );
      if (!measurementExists) throw new TakeoffItemError("The takeoff measurement no longer exists in this project.");
      const associations = job.takeoffModelPartAssociations ?? [];
      const sameMeasurement = associations.filter(
        (association) => association.projectId === job.id && association.documentId === draft.documentId &&
          association.sourceSha256 === draft.sourceSha256 && association.entityType === draft.entityType &&
          association.entityId === draft.entityId,
      );
      if (sameMeasurement.length >= 30 && !sameMeasurement.some(
        (association) => association.modelKind === draft.modelKind && association.modelPartId === draft.modelPartId,
      )) throw new TakeoffItemError("A measurement can link up to 30 model parts. Remove an old link before adding another.");

      const identity = (association: typeof associations[number]) =>
        association.projectId === draft.projectId && association.documentId === draft.documentId &&
        association.sourceSha256 === draft.sourceSha256 && association.modelKind === draft.modelKind &&
        association.entityType === draft.entityType && association.entityId === draft.entityId &&
        association.modelPartId === draft.modelPartId;
      const existing = associations.find(identity);
      const nextAssociation = takeoffModelPartAssociationSchema.parse({
        ...draft,
        id: existing?.id ?? createId("model-part-link"),
        linkedAt: new Date().toISOString(),
      });
      const nextAssociations = existing
        ? associations.map((association) => identity(association) ? nextAssociation : association)
        : [...associations, nextAssociation];
      set({
        job: appendJobRevision(
          { ...job, takeoffModelPartAssociations: nextAssociations },
          { entityType: "job", entityId: job.id, action: "link", summary: "Linked one source-model part to a takeoff measurement; its quantity was unchanged." },
        ),
        takeoffItemError: null,
      });
      return true;
    } catch (error) {
      set({ takeoffItemError: error instanceof Error ? error.message : "The model-part link could not be saved." });
      return false;
    }
  },
  removeTakeoffModelPartAssociation: (id, expectedProjectId) => {
    try {
      const { job } = get();
      if (job.id !== expectedProjectId) throw new Error("The active project changed. Reload its takeoff before removing this link.");
      const associations = job.takeoffModelPartAssociations ?? [];
      const remaining = associations.filter((association) => association.id !== id);
      if (remaining.length === associations.length) throw new Error("This model-part link no longer exists.");
      set({
        job: appendJobRevision(
          { ...job, takeoffModelPartAssociations: remaining },
          { entityType: "job", entityId: job.id, action: "unlink", summary: "Removed a model-part link from a takeoff measurement." },
        ),
        takeoffItemError: null,
      });
      return true;
    } catch (error) {
      set({ takeoffItemError: error instanceof Error ? error.message : "The model-part link could not be removed." });
      return false;
    }
  },
  clearTakeoffItemError: () => set({ takeoffItemError: null }),
  updateRunSpecification: (runId, expectedRevision, patch) => {
    try {
      set((state) => ({
        job: applyEvidenceCommand(state.job, {
          type: "update-run-specification",
          runId,
          expectedRevision,
          patch,
        }),
        photoError: null,
      }));
    } catch (error) {
      set({ photoError: error instanceof Error ? error.message : String(error) });
    }
  },
  updateGateSpecification: (gateId, expectedRevision, patch) => {
    try {
      const state = get();
      const gate = state.job.gates.find((entry) => entry.id === gateId);
      if (gate && patch.widthM !== undefined && patch.widthM !== gate.widthM) {
        assertLoadedSourceMatches(state, "changing a measured gate width");
        assertMeasurementSourceBinding(state.job, gate.sourceRef, gate.label);
        if (gate.runId) {
          const run = state.job.runs.find((entry) => entry.id === gate.runId);
          if (!run || run.sheet !== gate.sheet ||
              run.sourceRef?.documentId !== gate.sourceRef?.documentId ||
              run.sourceRef?.sourceSha256 !== gate.sourceRef?.sourceSha256) {
            throw new Error(`${gate.label} must share its linked run's source revision and sheet before its width changes.`);
          }
          assertMeasurementSourceBinding(state.job, run.sourceRef, run.label);
          assertCalibrationSourceBinding(state, run.sheet);
        }
      }
      set({
        job: applyEvidenceCommand(state.job, {
          type: "update-gate-specification",
          gateId,
          expectedRevision,
          patch,
        }),
        photoError: null,
      });
    } catch (error) {
      set({ photoError: error instanceof Error ? error.message : String(error) });
    }
  },
  approveRun: (runId, expectedRevision, actor, note) => {
    try {
      const state = get();
      const run = state.job.runs.find((entry) => entry.id === runId);
      if (run) assertReviewSourceAuthority(state, run);
      set({
        job: applyEvidenceCommand(state.job, {
          type: "review-run",
          runId,
          expectedRevision,
          decision: "approve",
          actor,
          note,
        }),
        traceError: null,
      });
    } catch (error) {
      set({ traceError: error instanceof Error ? error.message : String(error) });
    }
  },
  rejectRun: (runId, expectedRevision, actor, note) => {
    try {
      set((state) => ({
        job: applyEvidenceCommand(state.job, {
          type: "review-run",
          runId,
          expectedRevision,
          decision: "reject",
          actor,
          note,
        }),
        traceError: null,
      }));
    } catch (error) {
      set({ traceError: error instanceof Error ? error.message : String(error) });
    }
  },
  approveGate: (gateId, expectedRevision, actor, note) => {
    try {
      const state = get();
      const gate = state.job.gates.find((entry) => entry.id === gateId);
      if (gate) assertReviewSourceAuthority(state, gate);
      set({
        job: applyEvidenceCommand(state.job, {
          type: "review-gate",
          gateId,
          expectedRevision,
          decision: "approve",
          actor,
          note,
        }),
        traceError: null,
      });
    } catch (error) {
      set({ traceError: error instanceof Error ? error.message : String(error) });
    }
  },
  rejectGate: (gateId, expectedRevision, actor, note) => {
    try {
      set((state) => ({
        job: applyEvidenceCommand(state.job, {
          type: "review-gate",
          gateId,
          expectedRevision,
          decision: "reject",
          actor,
          note,
        }),
        traceError: null,
      }));
    } catch (error) {
      set({ traceError: error instanceof Error ? error.message : String(error) });
    }
  },
  selectRun: (selectedRunId) =>
    set({ selectedRunId, selectedAreaId: null, selectedVertexIndex: null, selectedGateId: null, multiSelectedIds: [], traceError: null }),
  toggleMultiSelect: (id) => {
    const state = get();
    const live = new Set<string>([
      ...state.job.runs.map((run) => run.id),
      ...state.job.gates.map((gate) => gate.id),
      ...(state.job.annotations ?? []).filter((item) => item.documentId === state.job.activeDocumentId).map((item) => item.id),
    ]);
    if (!live.has(id)) return;
    // The first Ctrl-click keeps whatever was already selected.
    const seed = state.multiSelectedIds.length ? state.multiSelectedIds : selectionIds(state);
    const next = seed.includes(id) ? seed.filter((entry) => entry !== id) : [...seed, id];
    set({
      multiSelectedIds: next, selectedRunId: null, selectedGateId: null, selectedAreaId: null,
      selectedVertexIndex: null, tool: "none", pending: [], traceError: null,
    });
  },
  selectMarker: (id) => {
    const state = get();
    if (!state.job.annotations?.some((item) => item.id === id && item.kind === "marker")) return;
    set({
      multiSelectedIds: [id], selectedRunId: null, selectedGateId: null, selectedAreaId: null,
      selectedVertexIndex: null, tool: "none", pending: [], traceError: null,
    });
  },
  clearSelection: () => set({
    multiSelectedIds: [], selectedRunId: null, selectedGateId: null, selectedAreaId: null, selectedVertexIndex: null,
  }),
  undoLastPoint: () => set((state) => ({ pending: state.pending.slice(0, -1) })),
  removeSelection: () => {
    const state = get();
    const ids = new Set<string>(selectionIds(state));
    if (!ids.size) return;
    try {
      const before = traceStateFromJob(state.job);
      const runs = before.runs.filter((run) => !ids.has(run.id));
      const gates = before.gates.filter((gate) => !ids.has(gate.id) && !(gate.runId && ids.has(gate.runId)));
      const annotations = (state.job.annotations ?? []).filter((item) => !ids.has(item.id));
      const removedTrace = before.runs.length - runs.length + (before.gates.length - gates.length);
      const removedAnnotations = (state.job.annotations ?? []).length - annotations.length;
      if (removedTrace + removedAnnotations === 0) return;
      // T-14: the runs are recalculated against the gates that remain, so a run that lost a gate is measured again (a stale deduction left the whole run uncounted).
      const after: TraceState = traceStateFromJob({ ...state.job, runs, gates });
      let job = state.job;
      if (removedTrace > 0) {
        assertTraceChangeAuthority(state, after);
        job = revisedTraceJob(job, after, {
          entityType: "job", entityId: job.id, action: "update",
          summary: `Removed ${removedTrace} traced item${removedTrace === 1 ? "" : "s"}.`,
        });
      }
      if (removedAnnotations > 0) {
        for (const sheet of changedAnnotationSheets(state.job.annotations ?? [], annotations)) assertSourceCoordinateAuthority(job, sheet);
        job = appendJobRevision({ ...job, annotations }, {
          entityType: "job", entityId: job.id, action: "update",
          summary: `Removed ${removedAnnotations} drawing item${removedAnnotations === 1 ? "" : "s"}.`,
        });
      }
      const command: StoreTraceCommand = removedTrace > 0
        ? { type: "remove-many", ids: [...ids] }
        : { type: "annotation-change", summary: "Removed drawing items." };
      set({
        job,
        markups: markupsFromJob(job),
        ...repairedSelection(state, after),
        selectedAreaId: null,
        multiSelectedIds: [],
        traceError: null,
        ...annotationHistory(state.traceUndoStack, state.job, job, command),
      });
    } catch (error) {
      set({ traceError: error instanceof Error ? error.message : String(error) });
    }
  },
  addPhotos: async (files) => {
    if (files.length === 0) return;
    const timestamp = nowIso();
    const original = get();
    const photoStore = createBrowserPhotoStore();
    const savedIds: string[] = [];
    const previewUrls: Record<string, string> = {};
    try {
      const imported = await Promise.all(
        files.map((file, index) =>
          importPhotoFile(file, original.job.photos.length + index, timestamp, "web"),
        ),
      );
      for (const item of imported) {
        await photoStore.put(original.job.id, item.content);
        savedIds.push(item.record.id);
        previewUrls[item.record.id] = photoContentObjectUrl(item.content);
      }
      const latest = get();
      if (latest.job.id !== original.job.id)
        throw new Error("The active project changed while photos were being added. The import was saved to the original project only; reopen it to continue.");
      let job = latest.job;
      for (let index = 0; index < imported.length; index += 1) {
        job = applyEvidenceCommand(
          job,
          {
            type: "add-photo",
            photo: { ...imported[index].record, order: job.photos.length },
          },
          timestamp,
        );
      }
      set({
        job,
        photoPreviewUrls: { ...latest.photoPreviewUrls, ...previewUrls },
        photoError: null,
        assetReadiness: {
          ...latest.assetReadiness,
          photos: {
            ...latest.assetReadiness.photos,
            ...Object.fromEntries(
              imported.map((item) => [item.record.id, { state: "ready" as const, message: null }]),
            ),
          },
        },
      });
    } catch (error) {
      for (const url of Object.values(previewUrls)) URL.revokeObjectURL(url);
      await Promise.allSettled(savedIds.map((id) => photoStore.delete(original.job.id, id)));
      const message = error instanceof Error ? error.message : String(error);
      set({ photoError: message });
      throw error;
    }
  },
  updatePhotoEvidence: (photoId, expectedRevision, patch) => {
    try {
      set((state) => ({
        job: applyEvidenceCommand(state.job, {
          type: "update-photo",
          photoId,
          expectedRevision,
          patch,
        }),
        photoError: null,
      }));
    } catch (error) {
      set({ photoError: error instanceof Error ? error.message : String(error) });
    }
  },
  reorderPhoto: (photoId, toIndex, expectedRevision) => {
    try {
      set((state) => ({
        job: applyEvidenceCommand(state.job, {
          type: "reorder-photo",
          photoId,
          toIndex,
          expectedRevision,
        }),
        photoError: null,
      }));
    } catch (error) {
      set({ photoError: error instanceof Error ? error.message : String(error) });
    }
  },
  removePhoto: async (photoId, expectedRevision) => {
    const state = get();
    let next: FencingJob;
    try {
      next = applyEvidenceCommand(state.job, { type: "remove-photo", photoId, expectedRevision });
    } catch (error) {
      set({ photoError: error instanceof Error ? error.message : String(error) });
      return;
    }
    const photoStore = createBrowserPhotoStore();
    try {
      const photo = state.job.photos.find((entry) => entry.id === photoId)!;
      const content = photo.sha256 === null ? null : await photoStore.get(state.job.id, photoId, photo);
      if (photo.sha256 !== null) await photoStore.delete(state.job.id, photoId);
      if (get().job.id !== state.job.id || get().job.revision !== state.job.revision) {
        if (content) await photoStore.put(state.job.id, content);
        throw new Error("The job changed while the photo was being removed. Try again.");
      }
      const previewUrl = state.photoPreviewUrls[photoId];
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const photoPreviewUrls = { ...state.photoPreviewUrls };
      delete photoPreviewUrls[photoId];
      const photos = { ...state.assetReadiness.photos };
      delete photos[photoId];
      set({
        job: next,
        photoPreviewUrls,
        photoError: null,
        assetReadiness: { ...state.assetReadiness, photos },
      });
    } catch (error) {
      set({ photoError: error instanceof Error ? error.message : String(error) });
    }
  },
  beginBomGeneration: (request, startedAt = nowIso()) => {
    const current = get();
    const activeDocument = current.job.documents.find(
      (document) => document.id === current.job.activeDocumentId,
    );
    if (
      request.job.id !== current.job.id ||
      request.job.revision !== current.job.revision ||
      !activeDocument ||
      activeDocument.sha256 !== request.document.sha256
    ) {
      throw new Error(
        "A BOM build can start only for the active job revision and verified source document.",
      );
    }
    const next = beginBomStateBuild(current.bomState, request, startedAt);
    set({ bomState: next, bomPersistenceError: null });
    return next;
  },
  completeBomGeneration: (response, completedAt = nowIso()) => {
    const state = get();
    const pendingRequestId = state.bomState.pending?.requestId ?? "no-pending-request";
    const result = completeBomStateBuild(state.bomState, {
      expectedRequestId: pendingRequestId,
      expectedJobRevision: state.job.revision,
      completedAt,
      response,
    });
    if (result.state !== state.bomState) set({ bomState: result.state });
    return result;
  },
  failBomGeneration: (message, failedAt = nowIso()) => {
    const state = get();
    const pendingRequestId = state.bomState.pending?.requestId ?? "no-pending-request";
    const result = failBomStateBuild(state.bomState, {
      expectedRequestId: pendingRequestId,
      expectedJobRevision: state.job.revision,
      failedAt,
      message,
    });
    if (result.state !== state.bomState) set({ bomState: result.state });
    return result;
  },
  reconcileBomRecipeSet: (recipeSet, changedAt = nowIso()) => {
    const state = get();
    const reference = state.bomState.pending?.binding ?? state.bomState.snapshot?.binding;
    if (!reference) return state.bomState;
    const next = reconcileBomBinding(
      state.bomState,
      {
        ...reference,
        recipeSetId: recipeSet.id,
        recipeSetRevision: recipeSet.revision,
        recipeSetDigest: recipeSet.digest,
      },
      changedAt,
    );
    if (next !== state.bomState) set({ bomState: next });
    return next;
  },
  retryProjectLoad: async () => {
    if (!get().persistenceRecoveryBlocked || hydrationFlight) return;
    set({ persistenceHydrated: false });
    await get().hydratePersistence();
  },
  saveCurrentProject: () => {
    const state = get();
    if (!state.persistenceHydrated || state.persistenceRecoveryBlocked || state.hydrationStatus !== "ready")
      return { ok: false, error: "Saved project recovery must finish before saving. Existing records have been preserved." };
    // Compare-and-swap against the bytes this window last loaded or wrote (null for a slot it created).
    const result = saveFencingJob(state.job, undefined, { expectedRaw: state.lastSavedJobRaw });
    if (result.ok) {
      set({ persistenceError: null, lastSavedJobRevision: state.job.revision, lastSavedJobRaw: result.raw ?? null });
    } else if (result.stale) {
      // Stop autosave retries: the in-memory revision is kept for download, storage keeps the newer one.
      set({ persistenceError: result.error, projectWriteStale: true, persistenceRecoveryBlocked: true });
    } else {
      set({ persistenceError: result.error });
    }
    return result;
  },
  noteExternalProjectWrite: (newValue) => {
    const state = get();
    if (!state.persistenceHydrated || state.hydrationStatus !== "ready" || state.persistenceRecoveryBlocked) return false;
    if (newValue === state.lastSavedJobRaw) return false;
    set({
      projectWriteStale: true,
      persistenceRecoveryBlocked: true,
      persistenceError:
        "Another window saved a newer revision of this project. Saving from this window is paused so the newer revision is not overwritten. Reload the latest revision to continue, or download this window's unsaved revision first.",
    });
    return true;
  },
  hydratePersistence: () => {
    if (get().persistenceHydrated) return Promise.resolve();
    if (hydrationFlight) return hydrationFlight;
    // A drawing in progress belongs to the project that was open; it must not complete in the next one.
    ++documentSelectionVersion;
    set({
      discipline: "auto",
      hydrationStatus: "loading",
      persistenceError: null,
      persistenceRecoveryBlocked: true,
      lastSavedJobRevision: null,
      lastSavedJobRaw: null,
      tool: "none",
      pending: [],
      activePlanBinary: null,
      activePlanProjectId: null,
      designedBuilding: null,
      designedBuildingScope: null,
      ...projectWorkspaceSettingsDefaults(),
      workspaceSettingsProjectId: null,
      workspaceSettingsSaveError: null,
      workspaceSettingsUnsaved: {},
      planName: null,
      takeoff: null,
    });
    hydrationFlight = (async () => {
      await Promise.resolve();
      void migrateAllLegacyArchitectKeysToIdb().then(() => {
        const estimate = typeof navigator !== "undefined" ? navigator.storage?.estimate?.bind(navigator.storage) : undefined;
        if (!estimate) return;
        return estimate().then((est) => {
          const assessment = assessStorageQuota(est);
          if (assessment.evict.some((key) => key === TRANSIENT_RENDER_CACHE)) {
            return migrateAllLegacyArchitectKeysToIdb(undefined, undefined, { evictTransientCache: true });
          }
          return undefined;
        });
      }).catch(() => undefined);
      const staleUrls = get().photoPreviewUrls;
      for (const url of Object.values(staleUrls)) URL.revokeObjectURL(url);
      if (Object.keys(staleUrls).length > 0) set({ photoPreviewUrls: {} });
      const loaded = await loadOrCreateBrowserProject(get().job);
      if (!loaded.job) {
        const fallbackJobId = get().job.id;
        await hydrateModuleIdbCache(fallbackJobId).catch(() => undefined);
        const persistedInventory = loadComponentInventory(fallbackJobId);
        const inventoryPersistenceError = !persistedInventory.ok && persistedInventory.reason !== "not-found"
          ? `Saved component inventory could not be restored (${persistedInventory.reason}). Unreadable data preserved in storage; autosave blocked until recovery.`
          : null;
        set({
          componentInventory: persistedInventory.ok ? persistedInventory.inventory : createEmptyInventory(fallbackJobId),
          selectedComponentId: null,
          inventoryPersistenceError,
          inventoryRecoveryBlocked: inventoryPersistenceError !== null,
          persistenceError: loaded.error,
          persistenceRecoveryBlocked: true,
          persistenceHydrated: true,
          hydrationStatus: loaded.error ? "error" : "ready",
          assetReadiness: EMPTY_RUNTIME_ASSET_READINESS,
          // A failed reload is a load problem, not a stale-writer condition: show the preservation notice.
          projectWriteStale: false,
        });
        return;
      }

      const job = loaded.job;
      await hydrateModuleIdbCache(job.id).catch(() => undefined);
      const projectWorkspace = workspaceSettingsPatch(job.id);
      const persistedBom = loadBomState(job.id);
      let bomState = persistedBom.ok ? persistedBom.state : createBomState(job.id);
      const bomPersistenceError =
        !persistedBom.ok && persistedBom.reason !== "not-found"
          ? `Saved BOM state could not be restored (${persistedBom.reason}).`
          : null;
      if (bomState.pending) {
        const interrupted = failBomStateBuild(bomState, {
          expectedRequestId: bomState.pending.requestId,
          expectedJobRevision: bomState.pending.expectedJobRevision,
          failedAt: nowIso(),
          message: "BOM generation was interrupted before reload.",
        });
        bomState = interrupted.state;
      }
      bomState = reconcileBomStateForJob(bomState, job);
      const restoredSheet = Math.max(
        0,
        Math.min(
          job.activeSheet ?? 0,
          (job.documents.find((item) => item.id === job.activeDocumentId)?.pageCount ?? 1) - 1,
        ),
      );
      const loadedCalibration = activeCalibration(job, restoredSheet);
      let traceError: string | null = null;
      try {
        traceStateFromJob(job);
      } catch (error) {
        traceError = error instanceof Error ? error.message : String(error);
      }

      const assetReadiness: RuntimeAssetReadiness = {
        document: { state: "idle", message: null },
        photos: Object.fromEntries(
          job.photos.map((photo) => [photo.id, { state: "loading" as const, message: null }]),
        ),
      };
      const persistedInventory = loadComponentInventory(job.id);
      let componentInventory: ComponentInventory;
      let inventoryPersistenceError: string | null = null;
      if (persistedInventory.ok) {
        componentInventory = persistedInventory.inventory;
      } else {
        componentInventory = createEmptyInventory(job.id);
        if (persistedInventory.reason !== "not-found") {
          inventoryPersistenceError = `Saved component inventory could not be restored (${persistedInventory.reason}). Unreadable data preserved in storage; autosave blocked until recovery.`;
        }
      }

      set({
        job,
        discipline: getDiscipline(job.disciplineId).id,
        bomState,
        bomPersistenceError,
        componentInventory,
        selectedComponentId: null,
        inventoryPersistenceError,
        inventoryRecoveryBlocked: inventoryPersistenceError !== null,
        markups: markupsFromJob(job),
        trades: job.componentRegistry ?? [],
        currentCalibration: loadedCalibration,
        scaleM: scaleForCalibration(loadedCalibration),
        sheet: restoredSheet,
        calibrationCapture: null,
        calibrationError: null,
        selectedRunId: null,
        selectedVertexIndex: null,
        selectedGateId: null,
        selectedAreaId: null,
        pending: [],
        tool: "none",
        traceError,
        traceUndoStack: [], multiSelectedIds: [], historyNote: null,
        traceRedoStack: [],
        photoPreviewUrls: {},
        photoError: null,
        activePlanBinary: null,
        activePlanProjectId: null,
        designedBuilding: null,
        designedBuildingScope: null,
        renderMaterials: defaultRenderMaterials(),
        renderMaterialsProjectId: job.id,
        ...projectWorkspace,
        documentError: null,
        planName:
          job.documents.find((document) => document.id === job.activeDocumentId)?.name ?? null,
        persistenceError: null,
        assetReadiness,
      });

      const photoPreviewUrls: Record<string, string> = {};
      const photoMessages: string[] = [];
      if (job.photos.length > 0) {
        try {
          const photoStore = createBrowserPhotoStore();
          for (const photo of job.photos) {
            const storedPhoto = await (photoStore.getOrMigrateLegacy?.(job.id, photo.id, photo) ??
              photoStore.get(job.id, photo.id, photo));
            const result = await verifyPhotoContent(storedPhoto, photo);
            if (result.status === "ready") {
              photoPreviewUrls[photo.id] = photoContentObjectUrl(result.content);
              assetReadiness.photos[photo.id] = { state: "ready", message: null };
            } else {
              assetReadiness.photos[photo.id] = { state: result.status, message: result.message };
              photoMessages.push(result.message);
            }
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          photoMessages.push(message);
          for (const photo of job.photos) {
            if (assetReadiness.photos[photo.id]?.state === "loading") {
              assetReadiness.photos[photo.id] = { state: "unverified", message };
            }
          }
        }
      }

      let activePlanBinary: PlanBinary | null = null;
      let documentError: string | null = null;
      const activeDocument = job.documents.find((document) => document.id === job.activeDocumentId);
      if (!activeDocument || activeDocument.source === "sample") {
        assetReadiness.document = {
          state: "unverified",
          message: "Import a source document before final review.",
        };
      } else {
        try {
          activePlanBinary = await verifyStoredPlanContent(
            await createBrowserPlanStore().get(job.id, activeDocument),
            activeDocument,
            job.id,
          );
          assetReadiness.document = { state: "ready", message: null };
        } catch (error) {
          documentError = error instanceof Error ? error.message : String(error);
          assetReadiness.document = {
            state: /missing/i.test(documentError) ? "missing" : "corrupt",
            message: documentError,
          };
        }
      }

      const finalState = get();
      const sourceStillCurrent =
        finalState.job.id === job.id && finalState.job.activeDocumentId === job.activeDocumentId;
      set({
        photoPreviewUrls,
        photoError: photoMessages.length > 0 ? photoMessages.join(" ") : null,
        activePlanBinary: sourceStillCurrent ? activePlanBinary : finalState.activePlanBinary,
        activePlanProjectId: sourceStillCurrent
          ? activePlanBinary ? job.id : null
          : finalState.activePlanProjectId,
        documentError: sourceStillCurrent ? documentError : finalState.documentError,
        assetReadiness: sourceStillCurrent
          ? assetReadiness
          : { ...assetReadiness, document: finalState.assetReadiness.document },
        persistenceHydrated: true,
        hydrationStatus: "ready",
        persistenceRecoveryBlocked: false,
        lastSavedJobRevision: job.revision,
        lastSavedJobRaw: loaded.raw,
        projectWriteStale: false,
      });
    })()
      .catch((error) => {
        set({
          persistenceError: error instanceof Error ? error.message : String(error),
          persistenceHydrated: true,
          hydrationStatus: "error",
          persistenceRecoveryBlocked: true,
          projectWriteStale: false,
        });
      })
      .finally(() => {
        hydrationFlight = null;
      });
    return hydrationFlight;
  },
})));
export const useStudio = studioInstance.value;

/** Test-only reset for the module-level hydration flight. */
export function resetStudioHydrationForTests() {
  hydrationFlight = null;
}

if (studioInstance.created) {
useStudio.subscribe((state, previous) => {
  if (
    state.job === previous.job &&
    state.assetReadiness === previous.assetReadiness &&
    state.persistenceHydrated === previous.persistenceHydrated
  )
    return;
  useStudio.setState({
    quoteReadiness: readiness(state.job, state.assetReadiness, state.persistenceHydrated),
  });
});

useStudio.subscribe((state, previous) => {
  if (state.job === previous.job) return;
  const next = reconcileBomStateForJob(state.bomState, state.job);
  if (next !== state.bomState) useStudio.setState({ bomState: next });
});

// A direct project record replacement is used by recovery and test harnesses as well as the
// normal project switch. Replace the project-owned settings in the same synchronous store turn so
// a stale project never paints its drawing controls over the new project.
useStudio.subscribe((state, previous) => {
  if (state.job.id === previous.job.id || state.workspaceSettingsProjectId === state.job.id) return;
  useStudio.setState(workspaceSettingsPatch(state.job.id));
});

// Render appearance is transient, but it still contains user direction. Wipe it on every project
// identity transition. `renderMaterialsForProject` protects the synchronous read before this
// subscriber runs, so a render request cannot bridge the transition.
useStudio.subscribe((state, previous) => {
  if (state.job.id === previous.job.id) return;
  useStudio.setState({
    renderMaterials: defaultRenderMaterials(),
    renderMaterialsProjectId: state.job.id,
  });
});

useStudio.subscribe((state, previous) => {
  const currentDocument = state.job.documents.find(
    (document) => document.id === state.job.activeDocumentId,
  );
  const previousDocument = previous.job.documents.find(
    (document) => document.id === previous.job.activeDocumentId,
  );
  if (
    state.job.id === previous.job.id &&
    state.job.activeDocumentId === previous.job.activeDocumentId &&
    currentDocument?.sha256 === previousDocument?.sha256 &&
    currentDocument?.name === previousDocument?.name &&
    currentDocument?.kind === previousDocument?.kind
  ) return;
  const activeDocumentId = state.job.activeDocumentId;
  const expectedSourceSha256 =
    currentDocument && currentDocument.source !== "sample" ? currentDocument.sha256 : null;
  const binaryMatchesCurrentSource = Boolean(
    state.activePlanBinary &&
      state.activePlanProjectId === state.job.id &&
      currentDocument &&
      currentDocument.source !== "sample" &&
      state.activePlanBinary.documentId === activeDocumentId &&
      state.activePlanBinary.name === currentDocument.name &&
      state.activePlanBinary.kind === currentDocument.kind &&
      state.activePlanBinary.sha256 === currentDocument.sha256,
  );
  const sceneMatchesCurrentSource = Boolean(
    state.designedBuilding &&
      state.designedBuildingScope &&
      state.designedBuildingScope.jobId === state.job.id &&
      state.designedBuildingScope.documentId === activeDocumentId &&
      state.designedBuildingScope.sha256 === expectedSourceSha256,
  );
  const binaryScopeIsClear = binaryMatchesCurrentSource
    ? state.activePlanProjectId === state.job.id
    : state.activePlanBinary === null && state.activePlanProjectId === null;
  if (
    binaryScopeIsClear &&
    (sceneMatchesCurrentSource || state.designedBuilding === null)
  ) return;
  useStudio.setState({
    activePlanBinary: binaryMatchesCurrentSource ? state.activePlanBinary : null,
    activePlanProjectId: binaryMatchesCurrentSource ? state.activePlanProjectId : null,
    designedBuilding: sceneMatchesCurrentSource ? state.designedBuilding : null,
    designedBuildingScope: sceneMatchesCurrentSource ? state.designedBuildingScope : null,
    planName: binaryMatchesCurrentSource
      ? state.planName
      : state.job.documents.find((document) => document.id === activeDocumentId)?.name ?? null,
    takeoff: binaryMatchesCurrentSource ? state.takeoff : null,
  });
});

if (typeof window !== "undefined") {
  useStudio.subscribe((state, previous) => {
    if (isReadOnlyWindow() || state.job === previous.job || !state.persistenceHydrated || state.persistenceRecoveryBlocked) return;
    if (storedServiceChanges.delete(state.job)) return;
    state.saveCurrentProject();
  });
  // Cross-window detection: 'storage' fires only in other windows, so same-window writes rely on the
  // compare-and-swap inside saveCurrentProject instead.
  if (typeof window.addEventListener === "function") {
    window.addEventListener("storage", (event: StorageEvent) => {
      if (event.key !== FENCING_JOB_STORAGE_KEY) return;
      if (event.storageArea && event.storageArea !== window.localStorage) return;
      useStudio.getState().noteExternalProjectWrite(event.newValue);
    });
  }
  // The same for the display and measurement choices: another window's save is adopted when it happens, so this window's next change starts from it.
  if (typeof window.addEventListener === "function") {
    window.addEventListener("storage", (event: StorageEvent) => {
      const state = useStudio.getState();
      if (!state.persistenceHydrated || state.workspaceSettingsProjectId !== state.job.id) return;
      if (event.key !== projectWorkspaceSettingsKey(state.job.id)) return;
      if (event.storageArea && event.storageArea !== window.localStorage) return;
      useStudio.setState({ ...readProjectWorkspaceSettings(state.job.id, browserProjectWorkspaceSettingsStorage()), workspaceSettingsSaveError: null, workspaceSettingsUnsaved: {} });
    });
  }
  // The bill of materials state is shared the same way: a newer state saved by another window is adopted when it happens (B-12), so this window does not later
  // try to put an older one over it. Only a state that reads cleanly and is newer than this window's is taken.
  if (typeof window.addEventListener === "function") {
    window.addEventListener("storage", (event: StorageEvent) => {
      const state = useStudio.getState();
      if (!state.persistenceHydrated || state.persistenceRecoveryBlocked) return;
      if (event.key !== bomStorageKey(state.job.id)) return;
      if (event.storageArea && event.storageArea !== window.localStorage) return;
      const loaded = loadBomState(state.job.id);
      if (loaded.ok && loaded.state.stateRevision > state.bomState.stateRevision) useStudio.setState({ bomState: loaded.state, bomPersistenceError: null });
    });
  }
  useStudio.subscribe((state, previous) => {
    if (!state.persistenceHydrated || state.persistenceRecoveryBlocked) return;
    if (state.bomState === previous.bomState && previous.persistenceHydrated) return;
    const result = saveBomState(state.bomState);
    const error = result.ok
      ? null
      : storeFailureText("The bill of materials state", result);
    if (state.bomPersistenceError !== error) useStudio.setState({ bomPersistenceError: error });
  });
  useStudio.subscribe((state, previous) => {
    if (!state.persistenceHydrated || state.persistenceRecoveryBlocked) return;
    if (state.inventoryRecoveryBlocked) return;
    if (state.componentInventory.projectId !== state.job.id) return;
    if (state.componentInventory === previous.componentInventory && previous.persistenceHydrated) return;
    state.saveCurrentInventory();
  });
}

}

function reconcileBomStateForJob(state: BomStateEnvelope, job: FencingJob): BomStateEnvelope {
  if (state.jobId !== job.id) return createBomState(job.id);
  const reference = state.pending?.binding ?? state.snapshot?.binding;
  if (!reference) return state;
  const activeDocument = job.documents.find((document) => document.id === job.activeDocumentId);
  return reconcileBomBinding(
    state,
    {
      ...reference,
      jobRevision: job.revision,
      documentSha256: activeDocument?.sha256 ?? reference.documentSha256,
    },
    nowIso(),
  );
}
