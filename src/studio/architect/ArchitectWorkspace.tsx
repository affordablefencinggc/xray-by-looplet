import { AdjustableTopRow } from "../AdjustableTopRow";
import { useDesignConfirmation } from "./useDesignConfirmation";
import { historyKeyAllowed } from "./historyKeys.ts";
import { SyncDesignMaterials } from "./SyncDesignMaterials";
import { prepareArchitectEdits, prepareArchitectElements, registerArchitectController, type ArchitectController } from "../assistant/architectBridge.ts";
import { buildDraftingScript, filterProjectForDrafting, useAssistantPointer } from "../assistant/assistantPointer.ts";
import { ArchitectPreparationRejected } from "../assistant/actionOutcome.ts";
import { ArchitectAi } from "./ArchitectAi";
import { AlterationStagePreview } from "./AlterationStagePreview";
import { ArchitectSheets } from "./ArchitectSheets";
import { BcfIssuesPanel } from "./BcfIssuesPanel";
import { SiteSurveyPanel } from "./SiteSurveyPanel";
import {
  SITE_SURVEY_CHANGED_EVENT,
  effectiveBoundaryPolygon,
  loadSiteSurvey,
  type SiteSurvey,
} from "./siteSurvey.ts";
import { tableCsv, type Table } from "../tabular";
import { designQuantitiesTable, openingScheduleTable } from "./designTables";
import { ArchitectCadExchange } from "./ArchitectCadExchange";
import { ClashCheckPanel } from "./ClashCheckPanel";
import { ServiceRoutingPanel } from "./ServiceRoutingPanel";
import { serviceStudyCurrent } from "./serviceStudy.ts";
import { designBackupPreview } from "./importPreview.ts";
import { guardNumericInput, type NumericGuardOptions } from "../numericInputGuard.ts";
import { buildHouseServicesKit, checkServicePoints, servicePointTakeoff } from "./servicePoints.ts";
import { buildStructuralKit, checkStructuralElements, structuralTakeoff } from "./structuralElements.ts";
import { derivedBuildingQuantities } from "./derivedQuantities.ts";
import { StarterTemplatesModal } from "../templates/StarterTemplatesModal";
import { addTemplateToDesign, designIsEmpty } from "../templates/insertTemplate.ts";
import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  MousePointer2,
  PenTool,
  DoorOpen,
  AppWindow,
  Layers,
  Home,
  Undo2,
  Redo2,
  Maximize,
  Download,
  Upload,
  Plus,
  Save,
  Scissors,
  MoveHorizontal,
  FlipHorizontal,
  Trash2,
  FolderOpen,
  Link2,
  MapPin,
} from "lucide-react";
import { captureSvgElementToPng, saveProjectSnapshot } from "../snapshots/snapshotStore";
import { SnapshotsFolderDrawer, useProjectSnapshots } from "../snapshots/SnapshotsFolderPanel";
import {
  createCollaborationPin,
  emitJumpToPin,
  loadProjectPins,
  saveProjectPins,
  subscribeJumpToPin,
  subscribePinsUpdated,
  type CollaborationPin,
} from "../collaborationPins";
import { CollaborationPinsDrawer, PinDropComposerModal } from "../CollaborationPinsDrawer";
import { useStudio } from "../store";
import {
  emptyProject,
  demonstration,
  validateProject,
  revise,
  removeEntity,
  newWall,
  computeStairRiseAndRisers,
  MAX_ARCHITECT_LEVELS,
  slabCopyName,
  sortLevelsByElevation,
  fallbackLevelAfterDelete,
  countElementsOnLevel,
  deleteLevel,
  formatColumnMaterial,
  uuid,
  distance,
  projectPoint,
  add,
  sub,
  mul,
  unit,
  type Point,
  type ArchitectProject,
} from "./model";
import { type ArchitectSession } from "./persistence";
import {
  flushPendingArchitectWrites,
  loadArchitectFromIdb,
  loadArchitectHistoryFromIdb,
  loadArchitectSyncPreferred,
  saveArchitectHistoryToIdb,
  saveArchitectPrimary,
} from "./architectIdb";
import { MAX_IDB_HISTORY_STEPS } from "./history.ts";
import { describeArchitectChange, roomBoundariesChanged, wallDeletionEffects } from "./editingFeedback.ts";
import { combineSelection, describeSelection, entityLabel, rectOf, selectInRect } from "./selection.ts";
import { anchorAt, dimensionsFollowing } from "./dimensionAnchors.ts";
import { describeDesignError } from "./designProblems.ts";
import { DEFAULT_LAYER_ID, currentLayerOf, hiddenIds, placeOnCurrentLayer } from "./drawingLayers.ts";
import { checkNoteDraft, noteToolHint, placeNoteFromClicks, type NoteDraft } from "./noteTool.ts";
import { addPolyline, addSpline, snapSource } from "./draftingCurves.ts";
import { LayerPanel } from "./LayerPanel";
import { CoordinatesPanel } from "./CoordinatesPanel";
import { CursorReadout } from "./CursorReadout";
import { DraftingInspector } from "./DraftingInspector";
import {
  snapPoint,
  constrainPoint,
  parseTypedEntry,
  SNAP_KINDS,
  SNAP_LABELS,
  offsetSegment,
  mirrorPoint,
  trimSegment,
  extendSegment,
  fillet,
  type SnapKind,
} from "./precision";
import { roundCoordMm, roundPointMm } from "./displayNumbers.ts";
import {
  DEFAULT_WALL_PRESET_ID,
  WALL_TYPE_PRESETS,
  layersForWallPreset,
  loadProjectWallPresetId,
  resolveUpdatedWallPresetId,
  saveProjectWallPresetId,
  wallPresetLabel,
} from "./wallPresets.ts";
import { isPointInsideBuilding, primitives, projectBounds, type Primitive, type View } from "./drawing";
import { rooms, designQuantities, stairFootprint, elevatorFootprint } from "./geometry";
import { designAssemblyBreakdown } from "./assemblyBreakdown";
import { modelLineProvenance, modelProvenanceSummary, registerStatusLabel } from "./quantityProvenance";
import { ifcViewerCoverageForDesign } from "./materialBridge";
import { restoreMaterialDatabase } from "../projectMaterialsPersistence";
import type { ProjectMaterials } from "../construction/projectMaterials";
import { DrawingPrimitives } from "./DrawingPrimitives";
import { unusedBoundaryName, unusedGridLabel, unusedOpeningTag } from "./entityNames.ts";
import { Architect3D } from "./Architect3D";
import {
  buildEngineeringOverlayData,
  DEFAULT_ENGINEERING_OVERLAY_OPTIONS,
  formatAudCompact,
  type EngineeringOverlayOptions,
} from "./engineeringOverlay";
import {
  EngineeringAnalysisPanel,
  type AutoSizeReceiptBanner,
} from "./EngineeringAnalysisPanel";
import { autoSizeFailingStructuralMembers } from "./structuralSolver";
import { compareAiqsCostPlans, runAiqsCostPlan } from "./aiqsCostEngine";
import { saveDownload } from "./sheets";
import { logExport } from "../exportLogBrowser";
import { PlanModelSplit } from './PlanModelSplit';
import { ArchitectInspector, NumberField } from "./ArchitectInspector";
import { revealCanvas } from "../orbitKeyboard";
import { KEYBOARD_DESIGN_HELP, describeDesignCursor, designPlacementHead, keyboardIntent, planToScreen, stepPlanPoint, type DesignPlacementState } from "../canvasKeyboard.ts";
import "../canvasKeyboard.css";
import "./architect.css";
import { projectNameLabel } from "../projectIdentity";
import { createArchitectAgentApi, type ArchitectAgentApi } from "./agentApi.ts";
import { isUploadDisabled } from "../demo/engineerDemoMode.ts";
import {
  DOOR_TYPE_PRESETS,
  WINDOW_TYPE_PRESETS,
  SKYLIGHT_PRESETS,
  buildOpeningSchedule,
  type DoorOpeningType,
  type WindowOpeningType,
  type SkylightKind,
} from "./openingLibrary.ts";
type Tool =
  | "select"
  | "wall"
  | "door"
  | "window"
  | "skylight"
  | "slab"
  | "roof"
  | "stair"
  | "fire-stair"
  | "elevator"
  | "column"
  | "beam"
  | "balustrade"
  | "line"
  | "circle"
  | "polyline"
  | "spline"
  | "dimension"
  | "freedim"
  | "note"
  | "room"
  | "section"
  | "grid";
const toolNames: Record<Tool, string> = {
  select: "Select",
  wall: "Wall",
  door: "Place Door",
  window: "Place Window",
  skylight: "Skylight / Sunroof",
  slab: "Slab / Deck",
  roof: "Roof",
  stair: "Stair",
  "fire-stair": "Fire Stair",
  elevator: "Elevator",
  column: "Column / Post",
  beam: "Beam",
  balustrade: "Balustrade",
  line: "Line",
  circle: "Circle",
  polyline: "Polyline",
  spline: "Spline",
  dimension: "Dimension",
  freedim: "Free dimension",
  note: "Note",
  room: "Room tag",
  section: "Section",
  grid: "Grid",
};
function computeFitViewBox(proj: ArchitectProject): [number, number, number, number] {
  const b = projectBounds(proj);
  const spanW = Math.max(b.max[0] - b.min[0], 3000);
  const spanH = Math.max(b.max[1] - b.min[1], 3000);
  const pad = Math.max(1200, Math.round(Math.max(spanW, spanH) * 0.16));
  return [b.min[0] - pad, b.min[1] - pad, spanW + pad * 2, spanH + pad * 2];
}
function computeProjectionFitViewBox(
  proj: ArchitectProject,
  activeLevelId: string,
  targetView: View,
): [number, number, number, number] {
  if (targetView === "plan" || !activeLevelId) return computeFitViewBox(proj);
  const items: Primitive[] = primitives(proj, activeLevelId, targetView);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const include = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  for (const item of items) {
    if (item.points) {
      for (const [x, y] of item.points) include(x, y);
    }
    if (item.rings) {
      for (const ring of item.rings) {
        for (const [x, y] of ring) include(x, y);
      }
    }
    if (item.center) {
      const r = Number.isFinite(item.radius) ? Math.abs(item.radius ?? 0) : 0;
      include(item.center[0] - r, item.center[1] - r);
      include(item.center[0] + r, item.center[1] + r);
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    const b = projectBounds(proj);
    return [b.min[0] - 2000, -10000, Math.max(b.max[0] - b.min[0], 6000) + 4000, 14000];
  }
  const spanW = Math.max(maxX - minX, 3000);
  const spanH = Math.max(maxY - minY, 3000);
  const padX = Math.max(1400, Math.round(spanW * 0.14));
  const padY = Math.max(1400, Math.round(spanH * 0.12));
  return [minX - padX, minY - padY, spanW + padX * 2, spanH + padY * 2];
}
function projectHasGeometry(proj: ArchitectProject): boolean {
  return (
    proj.walls.length > 0 ||
    proj.slabs.length > 0 ||
    proj.roofs.length > 0 ||
    (proj.columns?.length ?? 0) > 0 ||
    (proj.stairs?.length ?? 0) > 0 ||
    (proj.elevators?.length ?? 0) > 0 ||
    (proj.footings?.length ?? 0) > 0
  );
}
function download(data: string, name: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** I-09: an XLSX copy of a typed table. The workbook library loads only when someone asks for a workbook. */
async function downloadXlsx(sheets: { name: string; table: Table }[], name: string) {
  const { tableXlsx } = await import("../tabularXlsx");
  const bytes = tableXlsx(sheets);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function loadBrowserArchitect(jobId: string): ArchitectSession {
  try { return loadArchitectSyncPreferred(jobId); }
  catch (error) {
    return { value: emptyProject(jobId), raw: null, blocked: true,
      error: "Saved design storage is unavailable. Editing and autosave are blocked. " + (error instanceof Error ? error.message : String(error)) };
  }
}

/**
 * A workspace render may receive a new Studio job before its project-scoped
 * browser session has been restored. Never treat the prior session as content
 * for the new job during that transition.
 */
export function architectSessionForJob<T extends { value: { id: string } }>(
  session: T | null | undefined,
  jobId: string,
): T | null {
  return session && session.value.id === jobId ? session : null;
}

export function ArchitectWorkspace() {
  const { confirmDesign, confirmation } = useDesignConfirmation();
  const jobId = useStudio((s) => s.job.id);
  const projectName = useStudio((s) => s.job.name);
  const [siteSurvey, setSiteSurvey] = useState<SiteSurvey | null>(() =>
    typeof window !== "undefined" ? loadSiteSurvey(jobId, window.localStorage) : null,
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const reloadSurvey = () => setSiteSurvey(loadSiteSurvey(jobId, window.localStorage));
    reloadSurvey();
    window.addEventListener(SITE_SURVEY_CHANGED_EVENT, reloadSurvey);
    return () => window.removeEventListener(SITE_SURVEY_CHANGED_EVENT, reloadSurvey);
  }, [jobId]);
  const [session, setSession] = useState<ArchitectSession>(() => ({
      value: emptyProject(jobId),
      raw: null,
      blocked: true,
      error: null,
    })),
    [ready, setReady] = useState(false),
    [tool, setTool] = useState<Tool>("select"),
    [stairHeading, setStairHeading] = useState(0),
    [elevatorKind, setElevatorKind] = useState<"passenger" | "fire-fighter" | "goods" | "stretcher">("passenger"),
    [shaftDoorSide, setShaftDoorSide] = useState<"south" | "north" | "east" | "west">("south"),
    [selection, setSelection] = useState<string[]>([]),
    // C-12 (c): the words and letter height typed in the Notes panel, which the Note tool places with a click.
    [noteDraft, setNoteDraft] = useState<NoteDraft>({ text: "", height: "" }),
    [levelId, setLevelId] = useState(""),
    [view, setView] = useState<View>("plan"),
    [panel, setPanel] = useState<"draw" | "site" | "services" | "schedule" | "materials" | "sheets" | "bcf" | "ai" | "engineering">("draw"),
    [showDcrHeatmap, setShowDcrHeatmap] = useState(false),
    [showEgressOverlay, setShowEgressOverlay] = useState(false),
    [engineeringOptions, setEngineeringOptions] = useState<EngineeringOverlayOptions>(DEFAULT_ENGINEERING_OVERLAY_OPTIONS),
    [autoSizeBanner, setAutoSizeBanner] = useState<AutoSizeReceiptBanner | null>(null),
    [show3D, setShow3D] = useState(true),
    [showRoof, setShowRoof] = useState(true),
    [templatesOpen, setTemplatesOpen] = useState(false),
    // CR-12: All levels in 3D is ON by default so multi-storey houses never appear truncated
    [allLevels, setAllLevels] = useState(true),
    [modifyOpen, setModifyOpen] = useState(false),
    // CR-07: Pre-placement defaults for Door, Window & Skylight / Sunroof tools
    [doorPresetType, setDoorPresetType] = useState<DoorOpeningType>("hinged"),
    [doorDefaultWidth, setDoorDefaultWidth] = useState(870),
    [doorDefaultHeight, setDoorDefaultHeight] = useState(2100),
    [doorDefaultPanels, setDoorDefaultPanels] = useState(1),
    [windowPresetType, setWindowPresetType] = useState<WindowOpeningType>("sliding-window"),
    [windowDefaultWidth, setWindowDefaultWidth] = useState(1800),
    [windowDefaultHeight, setWindowDefaultHeight] = useState(1200),
    [windowDefaultSill, setWindowDefaultSill] = useState(900),
    [skylightPresetKind, setSkylightPresetKind] = useState<SkylightKind>("skylight-pitched"),
    [skylightDefaultWidth, setSkylightDefaultWidth] = useState(980),
    [skylightDefaultLength, setSkylightDefaultLength] = useState(1180),
    [columnDefaults, setColumnDefaults] = useState<{
      shape: "square" | "round" | "steel-shs" | "steel-uc";
      widthMm: number;
      depthMm: number;
      material: string;
    }>(() => {
      const fallback: {
        shape: "square" | "round" | "steel-shs" | "steel-uc";
        widthMm: number;
        depthMm: number;
        material: string;
      } = {
        shape: "steel-shs",
        widthMm: 90,
        depthMm: 90,
        material: formatColumnMaterial("steel-shs", 90, 90),
      };
      if (typeof window === "undefined") return fallback;
      try {
        const raw = window.localStorage.getItem(`xray:architect:colDefaults:v1:${encodeURIComponent(jobId)}`);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw) as Partial<typeof fallback>;
        const shape =
          parsed.shape === "square" || parsed.shape === "round" || parsed.shape === "steel-shs" || parsed.shape === "steel-uc"
            ? parsed.shape
            : fallback.shape;
        const widthMm = typeof parsed.widthMm === "number" && parsed.widthMm > 0 ? parsed.widthMm : fallback.widthMm;
        const depthMm = typeof parsed.depthMm === "number" && parsed.depthMm > 0 ? parsed.depthMm : fallback.depthMm;
        const material =
          typeof parsed.material === "string" && parsed.material.trim()
            ? parsed.material
            : formatColumnMaterial(shape, widthMm, depthMm);
        return { shape, widthMm, depthMm, material };
      } catch {
        return fallback;
      }
    }),
    [fitToken, setFitToken] = useState(0),
    [error, setError] = useState<string | null>(null),
    [notice, setNotice] = useState(""),
    [anchor, setAnchor] = useState<Point | null>(null),
    [points, setPoints] = useState<Point[]>([]),
    [cursor, setCursor] = useState<Point>([0, 0]),
    [snapKind, setSnapKind] = useState<SnapKind | null>(null),
    [tracking, setTracking] = useState<"free" | "ortho" | "polar">("ortho"),
    [angle, setAngle] = useState(45),
    [length, setLength] = useState(""),
    [lengthError, setLengthError] = useState<string | null>(null),
    lastValidLength = useRef(""),
    [snaps, setSnaps] = useState<SnapKind[]>(SNAP_KINDS),
    [gridSnapMm, setGridSnapMm] = useState(5),
    [wallPresetId, setWallPresetId] = useState<string>(() =>
      loadProjectWallPresetId(typeof window !== "undefined" ? window.localStorage : null, jobId),
    ),
    [viewBox, setViewBox] = useState([-1500, -1500, 12000, 9000]),
    [operationDistance, setOperationDistance] = useState(1500),
    [boundary, setBoundary] = useState(""),
    [gridAxis, setGridAxis] = useState<"x" | "y">("x"),
    [deleteRequest, setDeleteRequest] = useState(0),
    [marquee, setMarquee] = useState<{ a: Point; b: Point } | null>(null),
    // C-06 and C-05: the layer new objects are drawn on, and the local origin the cursor is also read in. Neither is part of the design.
    [currentLayerId, setCurrentLayerId] = useState(DEFAULT_LAYER_ID),
    [readoutOriginId, setReadoutOriginId] = useState(""),
    [jurisdiction, setJurisdiction] = useState<"AU" | "NZ">("AU"),
    [activeViewport, setActiveViewport] = useState<"2d" | "3d" | null>(null),
    [zoomLinked, setZoomLinked] = useState(false),
    [zoom3dCommand, setZoom3dCommand] = useState<{ token: number; factor: number } | null>(null),
    [snapshotsOpen, setSnapshotsOpen] = useState(false),
    [materialsView, setMaterialsView] = useState<"rollup" | "detail">("rollup"),
    [expandedMaterialGroups, setExpandedMaterialGroups] = useState<Record<string, boolean>>({});
  const projectSnapshots = useProjectSnapshots(jobId);
  const activeViewportRef = useRef(activeViewport);
  const zoomLinkedRef = useRef(zoomLinked);
  activeViewportRef.current = activeViewport;
  zoomLinkedRef.current = zoomLinked;
  // C-07: a selection is a list of ids. One object selected is the single selection the screens have always had (`selected`); several are edited together by the inspector selection panel.
  const selected = selection.length === 1 ? selection[0] : null;
  const setSelected = (id: string | null) => setSelection(id ? [id] : []);
  const selectionSet = useMemo(() => new Set(selection), [selection]);
  /** A press on the plan in the Select tool is a click or the start of a marquee; which it was is known when the pointer has moved or is released. */
  const gesture = useRef<{ start: Point; startClient: [number, number]; target: string | null; how: "replace" | "add" | "toggle"; dragging: boolean } | null>(null);
  const svg = useRef<SVGSVGElement>(null),
    restore = useRef<HTMLInputElement>(null),
    undo = useRef<ArchitectProject[]>([]),
    redo = useRef<ArchitectProject[]>([]),
    sessionRef = useRef(session),
    historySaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    historySaveDirty = useRef(false);
  sessionRef.current = session;
  function flushArchitectHistory() {
    if (historySaveTimer.current !== null) {
      clearTimeout(historySaveTimer.current);
      historySaveTimer.current = null;
    }
    if (!historySaveDirty.current) return;
    historySaveDirty.current = false;
    try {
      void saveArchitectHistoryToIdb(sessionRef.current.value, undo.current, redo.current);
    } catch {
      /* ignore storage errors on unload */
    }
  }
  function scheduleArchitectHistorySave() {
    historySaveDirty.current = true;
    if (historySaveTimer.current !== null) clearTimeout(historySaveTimer.current);
    historySaveTimer.current = setTimeout(() => {
      historySaveTimer.current = null;
      if (!historySaveDirty.current) return;
      historySaveDirty.current = false;
      void saveArchitectHistoryToIdb(sessionRef.current.value, undo.current, redo.current);
    }, 250);
  }
  function saveColumnDefaultsForProject(
    projectId: string,
    next: { shape: "square" | "round" | "steel-shs" | "steel-uc"; widthMm: number; depthMm: number; material: string },
  ) {
    setColumnDefaults(next);
    try {
      window.localStorage.setItem(`xray:architect:colDefaults:v1:${encodeURIComponent(projectId)}`, JSON.stringify(next));
    } catch {
      /* ignore storage errors */
    }
  }
  useEffect(() => {
    const onUnload = () => flushArchitectHistory();
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("pagehide", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("pagehide", onUnload);
      flushArchitectHistory();
    };
  }, []);
  const activeSession = architectSessionForJob(session, jobId);
  // The fallback keeps pre-render hooks safe; the render boundary below keeps
  // every visible Design surface hidden until the matching session is ready.
  const p = activeSession?.value ?? emptyProject(jobId);
  const aiDrafting = useAssistantPointer((s) => s.drafting);
  const aiDraftingLevelId = aiDrafting?.levelId ?? null;
  const aiDraftingHiddenIds = aiDrafting?.hiddenIds ?? null;
  const projectFor3D = useMemo(
    () => (aiDraftingHiddenIds && aiDraftingHiddenIds.size > 0 ? filterProjectForDrafting(p, aiDraftingHiddenIds) : p),
    [p, aiDraftingHiddenIds],
  );
  useEffect(() => {
    if (aiDraftingLevelId && aiDraftingLevelId !== levelId && p.levels.some((lvl) => lvl.id === aiDraftingLevelId)) {
      setLevelId(aiDraftingLevelId);
    }
  }, [aiDraftingLevelId, levelId, p.levels]);
  const aiDraftingActive = Boolean(aiDrafting);
  const aiDraftingSteps = aiDrafting?.totalSteps ?? 0;
  useEffect(() => {
    // Keep the entire building footprint cleanly framed on the 2D plan whenever live AI drafting plays or switches storeys.
    if (aiDraftingActive && projectHasGeometry(p)) {
      setViewBox(computeFitViewBox(p));
      setFitToken((n) => n + 1);
    }
  }, [aiDraftingActive, aiDraftingSteps, aiDraftingLevelId, p.revision]);
  const [collabPins, setCollabPins] = useState<CollaborationPin[]>([]);
  const [dropPinMode, setDropPinMode] = useState(false);
  const [pendingPinPt, setPendingPinPt] = useState<Point | null>(null);
  const [pinsDrawerOpen, setPinsDrawerOpen] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void loadProjectPins(jobId).then((res) => {
        if (alive) setCollabPins(res.pins);
      });
    };
    refresh();
    const unsub = subscribePinsUpdated(jobId, refresh);
    return () => {
      alive = false;
      unsub();
    };
  }, [jobId]);
  useEffect(() => subscribeJumpToPin((pin) => {
    if (pin.projectId !== jobId || pin.surface !== "2d-plan") return;
    if (pin.levelId && p.levels.some((l) => l.id === pin.levelId)) setLevelId(pin.levelId);
    setPanel("draw");
    setView("plan");
    const [px, py] = pin.position;
    setViewBox((b) => [px - b[2] / 2, py - b[3] / 2, b[2], b[3]]);
    setSelectedPinId(pin.id);
    setPinsDrawerOpen(true);
  }), [jobId, p.levels]);
  const serviceBook = useStudio(s => s.job.serviceBook);
  const [hiddenServices, setHiddenServices] = useState<string | null>(null);
  const savedServices = serviceBook?.current;
  const currentServices = useMemo(() => savedServices && serviceStudyCurrent(savedServices, p) ? savedServices : null, [p, savedServices]);
  const previousForUndo = undo.current.at(-1);
  const nextForRedo = redo.current.at(-1);
  const undoLabel = useMemo(
    () => (previousForUndo ? describeArchitectChange(previousForUndo, p) : "last design change"),
    [previousForUndo, p],
  );
  const redoLabel = useMemo(
    () => (nextForRedo ? describeArchitectChange(p, nextForRedo) : "last undone change"),
    [p, nextForRedo],
  );
  // C-06: what is on a hidden layer is not drawn, so it does not stay selected (a locked object does: it is drawn and can be selected).
  const hiddenNow = useMemo(() => hiddenIds(p), [p]);
  useEffect(() => {
    if (hiddenNow.size) setSelection((current) => (current.some((id) => hiddenNow.has(id)) ? current.filter((id) => !hiddenNow.has(id)) : current));
  }, [hiddenNow]);
  useEffect(() => {
    let cancelled = false;
    flushArchitectHistory();
    useAssistantPointer.getState().cancelDraftingPlayback();
    // A nested Project Library switch preserves this component instance. Clear
    // every in-progress drawing and visible status before the replacement
    // project becomes interactive.
    setReady(false);
    setSelected(null);
    setError(null);
    setNotice("");
    setAnchor(null);
    setPoints([]);
    setCursor([0, 0]);
    setSnapKind(null);
    setLength("");
    setBoundary("");
    setCurrentLayerId(DEFAULT_LAYER_ID);
    setReadoutOriginId("");
    setTool("select");
    setView("plan");
    setPanel("draw");
    setViewBox([-1500, -1500, 12000, 9000]);
    const hydrate = async () => {
      const s = await loadArchitectFromIdb(jobId);
      if (cancelled || useStudio.getState().job.id !== jobId) return;
      // #217: Default the architectural design name to the active project name whenever the design still holds a generic placeholder name.
      const isGenericName = (v: string | undefined | null) =>
        !v || !v.trim() || /^(untitled project|new project|new architectural design|architectural design)$/i.test(v.trim());
      let loadedSession = s;
      const activeJobName = useStudio.getState().job.name?.trim() ?? "";
      if (!s.blocked && isGenericName(s.value.name) && activeJobName && !isGenericName(activeJobName)) {
        try {
          const renamed = revise(s.value, { ...s.value, name: activeJobName }, { ignoreLocks: true });
          const { session: saved } = saveArchitectPrimary(s, renamed, false, { prevalidated: true });
          if (!saved.error) loadedSession = saved;
        } catch {
          // Keep the loaded design unchanged if auto-naming cannot be persisted.
        }
      }
      // Delayed callbacks must see the new session identity even before the
      // following state update has rendered.
      sessionRef.current = loadedSession;
      setSession(loadedSession);
      const orderedLevels = sortLevelsByElevation(loadedSession.value.levels);
      const primaryLevel = orderedLevels.reduce(
        (best, lvl) => {
          const wc = loadedSession.value.walls.filter((w) => w.levelId === lvl.id).length;
          return wc > best.wc ? { id: lvl.id, wc } : best;
        },
        { id: orderedLevels[0]!.id, wc: 0 },
      );
      setLevelId(primaryLevel.id);
      if (projectHasGeometry(loadedSession.value)) {
        setViewBox(computeFitViewBox(loadedSession.value));
        setFitToken((n) => n + 1);
      }
      setWallPresetId(loadProjectWallPresetId(window.localStorage, jobId, loadedSession.value));
      const lastCol = (loadedSession.value.columns ?? []).at(-1);
      const colFallback: {
        shape: "square" | "round" | "steel-shs" | "steel-uc";
        widthMm: number;
        depthMm: number;
        material: string;
      } = lastCol
        ? { shape: lastCol.shape, widthMm: lastCol.widthMm, depthMm: lastCol.depthMm, material: lastCol.material }
        : { shape: "steel-shs", widthMm: 90, depthMm: 90, material: formatColumnMaterial("steel-shs", 90, 90) };
      try {
        const rawCol = window.localStorage.getItem(`xray:architect:colDefaults:v1:${encodeURIComponent(jobId)}`);
        if (rawCol) {
          const parsed = JSON.parse(rawCol) as Partial<typeof colFallback>;
          const shape =
            parsed.shape === "square" || parsed.shape === "round" || parsed.shape === "steel-shs" || parsed.shape === "steel-uc"
              ? parsed.shape
              : colFallback.shape;
          const widthMm = typeof parsed.widthMm === "number" && parsed.widthMm > 0 ? parsed.widthMm : colFallback.widthMm;
          const depthMm = typeof parsed.depthMm === "number" && parsed.depthMm > 0 ? parsed.depthMm : colFallback.depthMm;
          const material =
            typeof parsed.material === "string" && parsed.material.trim()
              ? parsed.material
              : formatColumnMaterial(shape, widthMm, depthMm);
          setColumnDefaults({ shape, widthMm, depthMm, material });
        } else {
          setColumnDefaults(colFallback);
        }
      } catch {
        setColumnDefaults(colFallback);
      }
      const restoredHistory = await loadArchitectHistoryFromIdb(loadedSession.value);
      if (cancelled || useStudio.getState().job.id !== jobId) return;
      undo.current = restoredHistory.undo;
      redo.current = restoredHistory.redo;
      setReady(true);
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [jobId]);
  // #217: Stay in sync when the user renames the project from the Project menu while Design is open.
  useEffect(() => {
    const onNameSynced = (ev: Event) => {
      const detail = (ev as CustomEvent<{ projectId?: string; name?: string; session?: ArchitectSession }>).detail;
      if (!detail || detail.projectId !== jobId) return;
      if (detail.session && detail.session.value.id === jobId) {
        sessionRef.current = detail.session;
        setSession(detail.session);
        setLevelId((cur) =>
          detail.session!.value.levels.some((l) => l.id === cur)
            ? cur
            : detail.session!.value.levels[0]!.id,
        );
      } else if (detail.name && sessionRef.current.value.id === jobId && !sessionRef.current.blocked) {
        try {
          const renamed = revise(
            sessionRef.current.value,
            { ...sessionRef.current.value, name: detail.name },
            { ignoreLocks: true },
          );
          const { session: saved } = saveArchitectPrimary(sessionRef.current, renamed, false, { prevalidated: true });
          if (!saved.error) {
            sessionRef.current = saved;
            setSession(saved);
          }
        } catch {
          const reloaded = loadBrowserArchitect(jobId);
          sessionRef.current = reloaded;
          setSession(reloaded);
          setLevelId((cur) =>
            reloaded.value.levels.some((l) => l.id === cur)
              ? cur
              : reloaded.value.levels[0]!.id,
          );
        }
      }
    };
    const onFocusExport = (ev: Event) => {
      const target = (ev as CustomEvent<{ target?: string }>).detail?.target;
      if (target === "drawing-pdf") setPanel("sheets");
      else if (target === "bcf") setPanel("bcf");
      else if (target === "site") setPanel("site");
      else if (target === "dxf" || target === "ifc") {
        setPanel("draw");
        requestAnimationFrame(() => {
          document.querySelector(".arch-exchange")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        });
      }
    };
    window.addEventListener("xray-architect-name-synced", onNameSynced);
    window.addEventListener("xray-focus-export", onFocusExport);
    return () => {
      window.removeEventListener("xray-architect-name-synced", onNameSynced);
      window.removeEventListener("xray-focus-export", onFocusExport);
    };
  }, [jobId]);
  useEffect(() => {
    const listener = (e: StorageEvent) => {
      if (
        e.key === "xray:architect:v1:" + encodeURIComponent(jobId) &&
        e.newValue !== null &&
        e.newValue !== sessionRef.current.raw
      )
        setSession((s) => ({
          ...s,
          blocked: true,
          error: "Design changed in another window. Reload before editing.",
        }));
    };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, [jobId]);
  /** `replace` is a confirmed replacement of the whole design (an import, the demonstration): like undo, redo and a restore, it is not an edit of objects on a locked layer (C-06). */
  function commit(draft: ArchitectProject, history = true, recovery = false, replace = false) {
    try {
      const currentJobId = useStudio.getState().job.id;
      const currentSession = architectSessionForJob(sessionRef.current, currentJobId);
      if (
        currentJobId !== jobId ||
        !currentSession ||
        currentSession !== session ||
        p !== currentSession.value ||
        draft.id !== currentJobId
      )
        throw Error("The active architectural project changed. Wait for the current design to finish restoring before editing.");
      if (currentSession.blocked && !recovery) throw Error(currentSession.error ?? "Design is not ready.");
      const value = revise(currentSession.value, draft, { ignoreLocks: !history || recovery || replace });
      if (value.id !== currentJobId)
        throw Error("The active architectural project changed. This design cannot be saved into another project.");
      const { session: saved, durable } = saveArchitectPrimary(currentSession, value, recovery, { prevalidated: true });
      if (saved.error) {
        sessionRef.current = saved;
        setSession(saved);
        throw Error(saved.error);
      }
      void durable.then((res) => {
        if (!res.ok && sessionRef.current.value.id === value.id) {
          const rejected = {
            ...currentSession,
            error: res.error || "Design save could not be verified in IndexedDB. Your open design has been retained.",
          };
          sessionRef.current = rejected;
          setSession(rejected);
          setError(rejected.error);
        }
      });
      sessionRef.current = saved;
      setSession(saved);
      if (history) {
        undo.current.push(currentSession.value);
        if (undo.current.length > MAX_IDB_HISTORY_STEPS) undo.current.shift();
        redo.current = [];
        scheduleArchitectHistorySave();
      }
      if (history && !replace) {
        const detectedPreset = resolveUpdatedWallPresetId(currentSession.value, value);
        if (detectedPreset) {
          setWallPresetId(detectedPreset);
          saveProjectWallPresetId(window.localStorage, value.id, detectedPreset);
        }
        // #155: Remember the last edited or placed column section & size for subsequent placements.
        const prevCols = new Map((currentSession.value.columns ?? []).map((c) => [c.id, c]));
        const changedCol = (value.columns ?? []).find((c) => {
          const prev = prevCols.get(c.id);
          return !prev || prev.shape !== c.shape || prev.widthMm !== c.widthMm || prev.depthMm !== c.depthMm || prev.material !== c.material;
        });
        if (changedCol) {
          saveColumnDefaultsForProject(value.id, {
            shape: changedCol.shape,
            widthMm: changedCol.widthMm,
            depthMm: changedCol.depthMm,
            material: changedCol.material,
          });
        }
      }
      setLevelId((current) =>
        value.levels.some((level) => level.id === current) ? current : value.levels[0].id,
      );
      setError(null);
      setNotice("Saved · revision " + value.revision);
      return true;
    } catch (e) {
      setError(describeDesignError(e, draft));
      return false;
    }
  }
  function apply(fn: (next: ArchitectProject) => void) {
    const next = structuredClone(p);
    fn(next);
    // C-06: what a tool draws goes on the current layer (a door, a window or a dimension on a wall follows its wall).
    return commit(placeOnCurrentLayer(p, next, currentLayerOf(p, currentLayerId)));
  }
  function resetDrawing() {
    setAnchor(null);
    setPoints([]);
    setLength("");
    setSnapKind(null);
  }
  function historyStep(back: boolean) {
    const source = back ? undo.current : redo.current,
      destination = back ? redo.current : undo.current,
      next = source[source.length - 1];
    const action = next
      ? back ? describeArchitectChange(next, p) : describeArchitectChange(p, next)
      : "design change";
    if (next && commit(next, false)) {
      source.pop();
      destination.push(p);
      scheduleArchitectHistorySave();
      setSelected(null);
      resetDrawing();
      setNotice(`${back ? "Undid" : "Redid"}: ${action}`);
    }
  }
  async function deleteSelected() {
    const id = selected;
    if (!id) return;
    const effect = wallDeletionEffects(p, id);
    // C-06: an object on a locked layer (or a wall that hosts one) cannot be deleted: say so before anything is asked.
    let next: ArchitectProject;
    try {
      next = removeEntity(p, id);
    } catch (failure) {
      setError(describeDesignError(failure, p));
      return;
    }
    if (!effect) {
      // C-12: a free dimension follows the element it was picked on, so deleting a line, circle or curve takes the dimensions that follow it: say so first.
      const followers = dimensionsFollowing(p, new Set([id])).length;
      if (followers) {
        const confirmed = await confirmDesign(`Delete this ${entityLabel(p, id).toLowerCase()}? This also removes ${followers} ${followers === 1 ? "dimension that follows" : "dimensions that follow"} it. Undo remains available. Continue?`);
        if (!confirmed) return;
        if (selected !== id) {
          setError("The selection changed while confirming. Select it again before deleting it.");
          return;
        }
      }
    }
    if (effect) {
      const beforeRooms = rooms(p, effect.levelId);
      const afterRooms = rooms(next, effect.levelId);
      const roomBoundaryChanges = roomBoundariesChanged(beforeRooms, afterRooms);
      const removed = [
        effect.doors && `${effect.doors} hosted ${effect.doors === 1 ? "door" : "doors"}`,
        effect.windows && `${effect.windows} hosted ${effect.windows === 1 ? "window" : "windows"}`,
        effect.dimensions && `${effect.dimensions} ${effect.dimensions === 1 ? "dimension" : "dimensions"}`,
      ].filter((item): item is string => !!item);
      const consequences = [];
      if (removed.length) {
        const list = removed.length < 2
          ? removed[0]
          : `${removed.slice(0, -1).join(", ")} and ${removed.at(-1)}`;
        consequences.push(`This also removes ${list}.`);
      }
      if (roomBoundaryChanges) consequences.push("The room boundary or area on this level will also change.");
      if (consequences.length) {
        const confirmed = await confirmDesign(
          `Delete ${effect.wallName}? ${consequences.join(" ")} Undo remains available. Continue?`,
        );
        if (!confirmed) return;
        if (selected !== id) {
          setError("The selection changed while confirming. Select the wall again before deleting it.");
          return;
        }
      }
    }
    if (commit(next)) {
      setSelected(null);
      setNotice(`Deleted ${effect?.wallName ?? "selected item"}. Undo remains available.`);
    }
  }
  function fit() {
    setViewBox(computeProjectionFitViewBox(p, levelId, view));
    setFitToken((n) => n + 1);
  }
  function zoomPlanBy(factor: number, centerPt?: Point) {
    setViewBox((b) => {
      const cx = centerPt ? centerPt[0] : b[0] + b[2] / 2;
      const cy = centerPt ? centerPt[1] : b[1] + b[3] / 2;
      const width = Math.max(500, Math.min(2e6, b[2] * factor));
      const ratio = width / b[2];
      return [cx + (b[0] - cx) * ratio, cy + (b[1] - cy) * ratio, width, b[3] * ratio];
    });
  }
  function triggerZoom2d(factor: number, centerPt?: Point) {
    setActiveViewport("2d");
    zoomPlanBy(factor, centerPt);
    if (zoomLinkedRef.current) {
      setZoom3dCommand((prev) => ({ token: (prev?.token ?? 0) + 1, factor }));
    }
  }
  async function capture2dSnapshot() {
    if (!svg.current) return;
    try {
      const { dataUrl, width, height } = await captureSvgElementToPng(svg.current);
      const lvl = p.levels.find((lv) => lv.id === levelId)?.name ?? "Level";
      await saveProjectSnapshot({
        projectId: jobId,
        title: `${p.name || "Plan"} · 2D ${view} (${lvl})`,
        source: "2d-plan",
        dataUrl,
        width,
        height,
      });
      setNotice("Saved 2D snapshot to Snapshots folder.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not capture 2D snapshot.");
    }
  }
  // Click outside the 2D/3D viewport canvases deactivates scroll-wheel zoom capture so the page scrolls normally.
  useEffect(() => {
    const onDocPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target || !target.closest(".arch-canvases")) {
        setActiveViewport(null);
      }
    };
    document.addEventListener("pointerdown", onDocPointerDown, true);
    return () => document.removeEventListener("pointerdown", onDocPointerDown, true);
  }, []);
  // Non-passive native wheel listener on the 2D SVG: prevents page scroll ONLY when the 2D viewport is active.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (activeViewportRef.current !== "2d") return;
      e.preventDefault();
      e.stopPropagation();
      const center = toPoint(e);
      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      zoomPlanBy(factor, center);
      if (zoomLinkedRef.current) {
        setZoom3dCommand((prev) => ({ token: (prev?.token ?? 0) + 1, factor }));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });
  const drawing = useMemo(() => (levelId ? primitives(p, levelId, view) : []), [p, levelId, view]),
    visibleDrawing = useMemo(
      () =>
        aiDrafting && aiDrafting.levelId === levelId && aiDrafting.hiddenIds.size > 0
          ? drawing.filter((item) => !item.id || !aiDrafting.hiddenIds.has(item.id))
          : drawing,
      [drawing, aiDrafting, levelId],
    ),
    roomList = useMemo(() => (levelId ? rooms(p, levelId) : []), [p, levelId]),
    // #159: Defer full-project material takeoff and assembly breakdown until the Materials & cost tab is active so draw edits on 1,000-element designs stay < 150 ms.
    quantities = useMemo(() => (panel === "materials" ? designQuantities(p) : null), [panel, p]),
    assemblies = useMemo(() => (panel === "materials" ? designAssemblyBreakdown(p) : null), [panel, p]),
    hasStructuralOrSlabs = (p.slabs.length > 0 || (p.columns?.length ?? 0) > 0 || (p.footings?.length ?? 0) > 0),
    engineeringData = useMemo(
      () =>
        panel === "engineering" || showDcrHeatmap || showEgressOverlay || hasStructuralOrSlabs
          ? buildEngineeringOverlayData(p, engineeringOptions)
          : null,
      [p, panel, showDcrHeatmap, showEgressOverlay, hasStructuralOrSlabs, engineeringOptions],
    ),
    [register, setRegister] = useState<ProjectMaterials | null>(null),
    [registerNonce, setRegisterNonce] = useState(0);
  useEffect(() => {
    if (panel !== "materials") return;
    let live = true;
    restoreMaterialDatabase(p.id).then((session) => {
      if (live) setRegister(session.blocked ? null : session.value);
    });
    return () => {
      live = false;
    };
  }, [panel, p.id, p.revision, registerNonce]);
  const toPoint = (e: { clientX: number; clientY: number }): Point => {
    const m = svg.current?.getScreenCTM();
    if (!m) return [0, 0];
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return [pt.x, pt.y];
  };
  function resolved(raw: Point) {
    const scale = svg.current?.getScreenCTM()?.a ?? 0.1,
      // C-06, C-01, C-02, CR-04: snaps see visible objects, wall centrelines, both wall faces, origin, and settable grid.
      result = snapPoint(raw, snapSource(p), levelId, 12 / Math.max(scale, 0.001), snaps, anchor, {
        gridMm: gridSnapMm,
        preferOuterFace: tool === "slab" || tool === "roof",
      });
    let point = result.point;
    if (anchor && (!result.kind || result.kind === "grid")) point = constrainPoint(anchor, point, tracking, angle);
    const direct = Number(length);
    if (anchor && length.trim() && Number.isFinite(direct) && direct > 0)
      point = constrainPoint(anchor, point, tracking, angle, direct);
    return { point: roundPointMm(point), kind: result.kind };
  }
  function completeBoundary() {
    if (points.length < 3) {
      setError("Pick at least three boundary points.");
      return;
    }
    const id = uuid(),
      level = p.levels.find((l) => l.id === levelId)!;
    if (
      apply((q) => {
        const base = {
          id,
          revision: 1,
          levelId,
          name: unusedBoundaryName(q, tool === "roof" ? "roof" : "slab"),
          points,
        };
        if (tool === "roof")
          q.roofs.push({
            ...base,
            offset: level.height,
            eaves: 450,
            fasciaHeight: 140,
            fasciaThickness: 20,
            gutterEnabled: true,
            gutterWidth: 125,
            gutterDepth: 90,
            gutterThickness: 1.2,
            edges: points.map(() => ({ pitch: 22.5, gable: false })),
          });
        else q.slabs.push({ ...base, thickness: 150, offset: 0, material: "Concrete" });
      })
    ) {
      setSelected(id);
      resetDrawing();
      setTool("select");
    }
  }
  /** C-01, C-02: the polyline or spline being drawn is finished with the points picked so far (a polyline may be closed). It goes on the current layer. */
  function completeCurve(closed: boolean) {
    if (tool !== "polyline" && tool !== "spline") return;
    let made: { draft: ArchitectProject; id: string };
    try {
      made = tool === "spline" ? addSpline(p, levelId, points) : addPolyline(p, levelId, points, closed);
    } catch (failure) {
      setError(describeDesignError(failure, p));
      return;
    }
    if (commit(placeOnCurrentLayer(p, made.draft, currentLayerOf(p, currentLayerId)))) {
      setSelected(made.id);
      resetDrawing();
      setTool("select");
    }
  }
  /** C-12 (c): the note being placed is finished at the first click, with a leader to `second` when that is a different spot (none for null: Enter). */
  function finishNote(second: Point | null) {
    if (tool !== "note" || !anchor) return;
    let made: { draft: ArchitectProject; id: string };
    try {
      made = placeNoteFromClicks(p, levelId, noteDraft, anchor, second, currentLayerId);
    } catch (failure) {
      setError(describeDesignError(failure, p));
      return;
    }
    if (commit(made.draft)) {
      setSelected(made.id);
      resetDrawing();
      setTool("select");
    }
  }
  function place(raw: Point, target: string | null, exact = false) {
    if (session.blocked || view !== "plan") return;
    const result = exact
        ? { point: roundPointMm(raw), kind: null }
        : resolved(raw),
      pt = result.point;
    if (tool === "select") {
      setSelected(target);
      return;
    }
    if (tool === "room") {
      const room = roomList.find((r) => {
        let inside = false;
        for (let i = 0, j = r.ring.length - 1; i < r.ring.length; j = i++) {
          const a = r.ring[i],
            b = r.ring[j];
          if (
            a[1] > pt[1] !== b[1] > pt[1] &&
            pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]
          )
            inside = !inside;
        }
        return inside;
      });
      if (!room) {
        setError("Room tags need a closed wall boundary.");
        return;
      }
      const tag = p.roomTags.find((t) => t.id === room.id);
      if (tag) setSelected(tag.id);
      else {
        const id = uuid();
        if (apply((q) => q.roomTags.push({ id, revision: 1, levelId, point: pt, name: room.name })))
          setSelected(id);
      }
      setTool("select");
      return;
    }
    if (tool === "note") {
      // C-12 (c): the first click puts the text (the words typed in the Notes panel), the second the end of its leader; a second click on the same spot places it with no leader.
      if (!anchor) {
        try { checkNoteDraft(noteDraft); } catch (failure) { setError(describeDesignError(failure, p)); return; }
        setError(null);
        setAnchor(pt);
      } else finishNote(pt);
      return;
    }
    if (tool === "door" || tool === "window" || tool === "dimension") {
      const hosts = p.walls
          .filter((w) => w.levelId === levelId)
          .map((w) => ({ w, at: projectPoint(pt, w.a, w.b) }))
          .sort((a, b) => distance(a.at, pt) - distance(b.at, pt)),
        host = hosts[0];
      if (!host || distance(host.at, pt) > 600) {
        setError("Click the wall that should host this " + tool + ".");
        return;
      }
      const id = uuid();
      if (tool === "dimension") {
        if (apply((q) => q.dimensions.push({ id, revision: 1, wallId: host.w.id, offset: 650 })))
          setSelected(id);
      } else {
        const kind = tool;
        const doorPreset = DOOR_TYPE_PRESETS.find((x) => x.type === doorPresetType) ?? DOOR_TYPE_PRESETS[0]!;
        const winPreset = WINDOW_TYPE_PRESETS.find((x) => x.type === windowPresetType) ?? WINDOW_TYPE_PRESETS[0]!;
        const width = kind === "door" ? doorDefaultWidth : windowDefaultWidth;
        const height = kind === "door" ? doorDefaultHeight : windowDefaultHeight;
        const sill = kind === "door" ? 0 : windowDefaultSill;
        const wallLen = distance(host.w.a, host.w.b);
        if (wallLen < width - 0.001) {
          // CR-01 / Defect #27: refuse explicitly AND clear previous selection so stale object is never edited!
          setSelected(null);
          setError(
            `Cannot place ${width} mm ${kind} on "${host.w.name}" (${roundCoordMm(wallLen)} mm long) — wall is too short. Choose a narrower opening width or a longer host wall.`,
          );
          return;
        }
        const offset = roundCoordMm(
          Math.max(
            width / 2,
            Math.min(distance(host.w.a, host.at), wallLen - width / 2),
          ),
        );
        const tag = unusedOpeningTag(p, kind);
        if (
          apply((q) =>
            q.openings.push({
              id,
              revision: 1,
              wallId: host.w.id,
              tag,
              typeMark: tag,
              kind,
              openingType: kind === "door" ? doorPreset.type : winPreset.type,
              panelCount: kind === "door" ? doorDefaultPanels : winPreset.defaultPanels,
              glazed: kind === "door" ? doorPreset.glazed : true,
              offset,
              width,
              height,
              sill,
              hinge: "left",
              swing: "in",
            }),
          )
        ) {
          setSelected(id);
        } else {
          setSelected(null);
        }
      }
      return;
    }
    if (tool === "skylight") {
      const id = uuid();
      const sp = SKYLIGHT_PRESETS.find((x) => x.kind === skylightPresetKind) ?? SKYLIGHT_PRESETS[0]!;
      const count = (p.skylights ?? []).length + 1;
      const tag = `SK${String(count).padStart(2, "0")}`;
      const roof = p.roofs.find((r) => r.levelId === levelId);
      if (
        apply((q) => {
          q.skylights = [
            ...(q.skylights ?? []),
            {
              id,
              revision: 1,
              levelId,
              ...(roof ? { roofId: roof.id } : {}),
              tag,
              typeMark: tag,
              kind: sp.kind,
              center: pt,
              width: skylightDefaultWidth,
              length: skylightDefaultLength,
              angleDeg: 0,
              operable: sp.operable,
            },
          ];
        })
      ) {
        setSelected(id);
        setNotice(`Placed ${sp.label} ${tag} (${skylightDefaultWidth}×${skylightDefaultLength} mm).`);
      }
      return;
    }
    if (tool === "stair") {
      const id = uuid();
      const { riseMm, lengthMm: stairLength, riserCount, riserHeightMm, goingMm, nextLevel, hasUpperLevel } =
        computeStairRiseAndRisers(p, levelId, 3600);
      const cutUpperSlab = hasUpperLevel;
      const insideBuilding = isPointInsideBuilding(p, levelId, pt);
      if (
        apply((q) => {
          q.stairs = [
            ...(q.stairs ?? []),
            {
              id,
              revision: 1,
              levelId,
              ...(nextLevel ? { toLevelId: nextLevel.id } : {}),
              name: `Stair ${(q.stairs?.length ?? 0) + 1}`,
              layout: "straight",
              origin: pt,
              width: 1000,
              length: stairLength,
              riseMm,
              goingMm,
              riserCount,
              angleDeg: stairHeading,
              ...(cutUpperSlab ? { cutUpperSlab: true } : {}),
            },
          ];
        })
      ) {
        setSelected(id);
        setTool("select");
        const warnings: string[] = [];
        if (!hasUpperLevel) {
          warnings.push("Single-level design: stair placed without upper floor slab cutout — add Level 2 to connect.");
        }
        if (!insideBuilding) {
          warnings.push("Stair placed outside enclosed floor/building footprint — verify exterior stair intent.");
        }
        const summary = `Placed Stair (${riseMm} mm rise, ${riserCount} risers @ ${riserHeightMm} mm, ${goingMm} mm going)${cutUpperSlab ? " · cuts any overlapping upper slab" : ""}.`;
        setNotice(warnings.length ? `${warnings.join(" ")} ${summary}` : summary);
      }
      return;
    }
    if (tool === "fire-stair") {
      const sorted = [...p.levels].sort((a, b) => a.elevation - b.elevation);
      const startLv = sorted.find((l) => l.id === levelId) ?? sorted[0]!;
      const span = sorted.filter((l) => l.elevation >= startLv.elevation - 1);
      const firstId = uuid();
      const coreIndex = Math.floor((p.stairs ?? []).filter((s) => s.stairKind === "fire-isolated" || s.stairKind === "scissor-fire").length / Math.max(1, span.length - 1)) + 1;
      const coreLabel = `Fire Escape Stair ${coreIndex}`;
      if (
        apply((q) => {
          const list = [...(q.stairs ?? [])];
          if (span.length >= 2) {
            for (let i = 0; i < span.length - 1; i++) {
              const lower = span[i]!, upper = span[i + 1]!;
              const riseMm = Math.max(500, upper.elevation - lower.elevation);
              const riserCount = Math.min(60, Math.max(4, Math.round(riseMm / 180)));
              const lengthMm = Math.max(4400, (riserCount - 1) * 260);
              const goingMm = Math.round((lengthMm / Math.max(1, riserCount - 1)) * 10) / 10;
              list.push({
                id: i === 0 ? firstId : uuid(),
                revision: 1,
                levelId: lower.id,
                toLevelId: upper.id,
                name: `${coreLabel} (${lower.name} -> ${upper.name})`,
                layout: "U",
                stairKind: "fire-isolated",
                fireRating: "120/120/120",
                enclosureWallThicknessMm: 200,
                doorSide: shaftDoorSide,
                origin: pt,
                width: 1200,
                length: lengthMm,
                riseMm,
                goingMm,
                riserCount,
                angleDeg: stairHeading,
                cutUpperSlab: true,
              });
            }
          } else {
            const { riseMm, lengthMm, riserCount, goingMm } = computeStairRiseAndRisers(p, levelId, 4800);
            list.push({
              id: firstId,
              revision: 1,
              levelId,
              name: coreLabel,
              layout: "U",
              stairKind: "fire-isolated",
              fireRating: "120/120/120",
              enclosureWallThicknessMm: 200,
              doorSide: shaftDoorSide,
              origin: pt,
              width: 1200,
              length: Math.max(4400, lengthMm),
              riseMm,
              goingMm,
              riserCount,
              angleDeg: stairHeading,
              cutUpperSlab: false,
            });
          }
          q.stairs = list;
        })
      ) {
        setSelected(firstId);
        setTool("select");
        setNotice(
          span.length >= 2
            ? `Placed ${coreLabel} (${span.length - 1} stacked fire-isolated concrete flights, FRL 120/120/120, ${startLv.name} to ${span[span.length - 1]!.name}).`
            : `Placed ${coreLabel} (fire-isolated concrete U-stair, FRL 120/120/120).`,
        );
      }
      return;
    }
    if (tool === "elevator") {
      const id = uuid();
      const sorted = [...p.levels].sort((a, b) => a.elevation - b.elevation);
      const topLv = sorted[sorted.length - 1];
      const existingCount = (p.elevators ?? []).length;
      const prefix = elevatorKind === "fire-fighter" ? "FL" : elevatorKind === "stretcher" ? "SL" : elevatorKind === "goods" ? "GL" : "L";
      const tag = `${prefix}${existingCount + 1}`;
      const shaftWidthMm = elevatorKind === "goods" ? 2600 : elevatorKind === "fire-fighter" || elevatorKind === "stretcher" ? 2200 : 2100;
      const shaftDepthMm = elevatorKind === "goods" ? 2800 : elevatorKind === "fire-fighter" || elevatorKind === "stretcher" ? 2600 : 2300;
      const label = elevatorKind === "fire-fighter" ? "Firefighter Lift" : elevatorKind === "stretcher" ? "Stretcher Lift" : elevatorKind === "goods" ? "Goods Lift" : "Passenger Lift";
      if (
        apply((q) => {
          q.elevators = [
            ...(q.elevators ?? []),
            {
              id,
              revision: 1,
              levelId,
              ...(topLv && topLv.id !== levelId ? { toLevelId: topLv.id } : {}),
              tag,
              name: `${label} ${tag}`,
              kind: elevatorKind,
              center: pt,
              shaftWidthMm,
              shaftDepthMm,
              angleDeg: stairHeading,
              wallThicknessMm: 200,
              doorSide: shaftDoorSide,
              doorWidthMm: 1100,
              doorHeightMm: 2100,
              pitDepthMm: 1500,
              overrunMm: 3800,
              fireRating: "120/120/120",
              cutSlabs: true,
            },
          ];
        })
      ) {
        setSelected(id);
        setTool("select");
        setNotice(`Placed ${label} ${tag} (${shaftWidthMm}×${shaftDepthMm} mm, spanning ${sorted.length} storey${sorted.length === 1 ? "" : "s"}, 3.8 m rooftop overrun).`);
      }
      return;
    }
    if (tool === "column") {
      const id = uuid();
      const lvl = p.levels.find((l) => l.id === levelId)!;
      const columnName = `Column ${(p.columns?.length ?? 0) + 1}`;
      const colShape = columnDefaults.shape;
      const colWidth = columnDefaults.widthMm;
      const colDepth = columnDefaults.shape === "round" ? columnDefaults.widthMm : columnDefaults.depthMm;
      const colMaterial = columnDefaults.material.trim() || formatColumnMaterial(colShape, colWidth, colDepth);
      if (
        apply((q) => {
          q.columns = [
            ...(q.columns ?? []),
            {
              id,
              revision: 1,
              levelId,
              name: columnName,
              center: pt,
              shape: colShape,
              widthMm: colWidth,
              depthMm: colDepth,
              heightMm: lvl.height,
              material: colMaterial,
            },
          ];
        })
      ) {
        setSelected(id);
        setNotice(`Placed ${columnName} (${Math.round(colWidth)}×${Math.round(colDepth)} mm) at ${pt[0]}, ${pt[1]} mm.`);
      }
      return;
    }
    if (tool === "grid") {
      const id = uuid();
      if (
        apply((q) =>
          q.grids.push({
            id,
            revision: 1,
            label: unusedGridLabel(q, gridAxis),
            axis: gridAxis,
            position: pt[gridAxis === "x" ? 0 : 1],
          }),
        )
      )
        setSelected(id);
      return;
    }
    if (tool === "slab" || tool === "roof") {
      if (points.length >= 3 && distance(pt, points[0]) < 100) {
        completeBoundary();
        return;
      }
      setPoints((a) => [...a, pt]);
      setAnchor(pt);
      setCursor(pt);
      setLength("");
      return;
    }
    if (tool === "polyline" || tool === "spline") {
      // C-01, C-02: points are picked one after another. A second click on the last point finishes the object (a double click); on the first point of a polyline of three or more it closes it.
      if (points.length >= (tool === "spline" ? 4 : 2) && distance(pt, points[points.length - 1]) < 50) {
        completeCurve(false);
        return;
      }
      if (tool === "polyline" && points.length >= 3 && distance(pt, points[0]) < 100) {
        completeCurve(true);
        return;
      }
      setPoints((a) => [...a, pt]);
      setAnchor(pt);
      setCursor(pt);
      setLength("");
      return;
    }
    if (!anchor) {
      setAnchor(pt);
      setCursor(pt);
      setLength("");
      setNotice(`Start point set at ${pt[0]}, ${pt[1]} mm — type @dx,dy, x,y, or length<angle, then Enter.`);
      return;
    }
    const id = uuid();
    if (distance(anchor, pt) < 1) return;
    if (
      apply((q) => {
        if (tool === "wall") q.walls.push({ ...newWall(q, levelId, anchor, pt, layersForWallPreset(wallPresetId)), id });
        else if (tool === "beam") {
          const lvl = q.levels.find((l) => l.id === levelId)!;
          q.beams = [
            ...(q.beams ?? []),
            {
              id,
              revision: 1,
              levelId,
              name: `Beam ${(q.beams?.length ?? 0) + 1}`,
              a: anchor,
              b: pt,
              elevationMm: Math.max(2000, lvl.height - 250),
              widthMm: 120,
              depthMm: 240,
              material: "240×120 LVL / Steel Beam",
            },
          ];
        } else if (tool === "balustrade") {
          q.balustrades = [
            ...(q.balustrades ?? []),
            {
              id,
              revision: 1,
              levelId,
              name: `Balustrade ${(q.balustrades?.length ?? 0) + 1}`,
              a: anchor,
              b: pt,
              heightMm: 1000,
              style: "glass",
              offsetMm: 0,
            },
          ];
        } else if (tool === "line") q.lines.push({ id, revision: 1, levelId, a: anchor, b: pt });
        else if (tool === "circle")
          q.circles.push({
            id,
            revision: 1,
            levelId,
            center: anchor,
            radius: distance(anchor, pt),
          });
        else if (tool === "freedim") {
          // C-12: an end picked on the end of a wall or line, the centre of a circle or a curve, or the end of a curve follows it, so the reading changes when that geometry does.
          const aRef = anchorAt(q, levelId, anchor), bRef = anchorAt(q, levelId, pt);
          q.freeDimensions = [...(q.freeDimensions ?? []), { id, revision: 1, levelId, a: anchor, b: pt, offset: 650, ...(aRef ? { aRef } : {}), ...(bRef ? { bRef } : {}) }];
        }
        else if (tool === "section") q.section = { a: anchor, b: pt };
      })
    ) {
      setSelected(tool === "section" ? "section" : id);
      setAnchor(tool === "wall" ? pt : null);
      setLength("");
      if (tool === "section") {
        setNotice("Updated Section A–A line; switch to Section view to inspect cut.");
      }
    }
  }
  const pan = useRef<{ x: number; y: number; box: number[] } | null>(null);
  function pointerDown(e: ReactPointerEvent<SVGSVGElement>) {
    svg.current?.focus({ preventScroll: true });
    if (e.button === 1 || e.button === 2) {
      pan.current = { x: e.clientX, y: e.clientY, box: viewBox };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    const target =
      (e.target as Element).closest("[data-entity-id]")?.getAttribute("data-entity-id") ?? null;
    if (tool === "select" && view === "plan" && !session.blocked) {
      gesture.current = { start: toPoint(e), startClient: [e.clientX, e.clientY], target, how: e.shiftKey ? "add" : e.ctrlKey || e.metaKey ? "toggle" : "replace", dragging: false };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    place(toPoint(e), target);
  }
  /**
   * The end of a press in the Select tool. A click on an object selects it (shift adds it, control or command toggles it); a click on the empty plan clears the selection unless shift or control is held.
   * A drag is a marquee: to the right it is a window (what is drawn wholly inside is taken), to the left a crossing (what it touches is taken); shift adds to the selection and control toggles.
   */
  function finishGesture(e: ReactPointerEvent<SVGSVGElement>) {
    const g = gesture.current;
    gesture.current = null;
    setMarquee(null);
    if (!g) return;
    if (!g.dragging) {
      pickAt(g.target, g.how);
      return;
    }
    const mode = e.clientX >= g.startClient[0] ? "window" : "crossing";
    setSelection(combineSelection(selection, selectInRect(p, levelId, rectOf(g.start, toPoint(e)), mode), g.how));
  }
  /** A click in the Select tool, by mouse or by Enter at the keyboard cross-hair: an object is picked (shift adds it, control toggles it); the empty plan clears the selection unless shift or control is held. */
  function pickAt(target: string | null, how: "replace" | "add" | "toggle") {
    if (target) setSelection(combineSelection(selection, [target], how));
    else if (how === "replace") setSelection([]);
  }
  // U-05: keyboard point placement on the Design plan (canvasKeyboard.ts). The cross-hair is a drawing point in millimetres. Enter
  // goes through place(), the function a click calls, so snapping, tracking, typed lengths and every placement rule are the click's
  // own; in Select it picks what is under the cross-hair as a click there would. Window and crossing selection stay pointer drags.
  const keyboardHelpId = useId();
  const [kbPoint, setKbPoint] = useState<Point | null>(null);
  const kbMoved = useRef(false);
  const kbPending = useRef<{ before: DesignPlacementState; tool: Tool; point: Point; anchor: Point | null } | null>(null);
  const [kbTick, setKbTick] = useState(0);
  const [kbAnnouncement, setKbAnnouncement] = useState("");
  const placementState = (): DesignPlacementState => ({
    revision: p.revision, anchor, boundaryPoints: points.length, error, selection: selection.length ? describeSelection(p, selection) : "",
  });
  function planKeyDown(e: ReactKeyboardEvent<SVGSVGElement>) {
    const el = svg.current, m = el?.getScreenCTM();
    if (!el || !m) return;
    const intent = keyboardIntent(e, { cursor: kbPoint ? { x: kbPoint[0], y: kbPoint[1] } : null, movedSincePlace: kbMoved.current, placementActive: view === "plan" && !session.blocked });
    if (intent.kind === "move") {
      e.preventDefault();
      e.stopPropagation();
      const next = stepPlanPoint(kbPoint, intent.dx, intent.dy, m, el.getBoundingClientRect());
      kbMoved.current = true;
      kbPending.current = null;
      setKbPoint(next);
      const r = resolved(next);
      setCursor(r.point);
      setSnapKind(r.kind);
      setKbAnnouncement(describeDesignCursor({ point: r.point, snapKind: r.kind, anchor }));
    } else if (intent.kind === "place" && kbPoint) {
      e.preventDefault();
      e.stopPropagation();
      const at = planToScreen(kbPoint, m), hit = document.elementFromPoint(at.clientX, at.clientY);
      const target = hit && el.contains(hit) ? hit.closest("[data-entity-id]")?.getAttribute("data-entity-id") ?? null : null;
      kbPending.current = { before: placementState(), tool, point: resolved(kbPoint).point, anchor };
      kbMoved.current = false;
      if (tool === "select") pickAt(target, e.shiftKey ? "add" : "replace");
      else place(kbPoint, target);
      setKbTick((n) => n + 1);
    } else if (intent.kind === "cancel") {
      // The cross-hair goes; Escape then reaches the workspace as it always has, which ends the drawing in progress.
      setKbPoint(null);
      kbMoved.current = false;
      kbPending.current = null;
      setKbAnnouncement("Cross-hair removed. Escape also ends the drawing in progress and returns to Select.");
    }
  }
  useEffect(() => {
    // After an Enter, say what it did, read from the state it left (designPlacementHead), and where the point went.
    const pending = kbPending.current;
    if (!pending) return;
    kbPending.current = null;
    const head = designPlacementHead({ name: toolNames[pending.tool], selecting: pending.tool === "select" }, pending.before, placementState(),
      pending.anchor ? distance(pending.anchor, pending.point) : null);
    setKbAnnouncement(describeDesignCursor({ point: pending.point, head }));
  }, [kbTick]);
  function pointerMove(e: ReactPointerEvent<SVGSVGElement>) {
    // A real mouse move takes over from the keyboard cross-hair.
    if (e.nativeEvent.isTrusted && kbPoint) {
      setKbPoint(null);
      kbMoved.current = false;
    }
    if (pan.current) {
      const scale = svg.current?.getScreenCTM()?.a ?? 0.1;
      setViewBox([
        pan.current.box[0] - (e.clientX - pan.current.x) / scale,
        pan.current.box[1] - (e.clientY - pan.current.y) / scale,
        pan.current.box[2],
        pan.current.box[3],
      ]);
      return;
    }
    const g = gesture.current;
    if (g) {
      if (!g.dragging && Math.hypot(e.clientX - g.startClient[0], e.clientY - g.startClient[1]) >= 4) g.dragging = true;
      if (g.dragging) setMarquee({ a: g.start, b: toPoint(e) });
    }
    const r = resolved(toPoint(e));
    setCursor(r.point);
    setSnapKind(r.kind);
  }
  function editOperation(kind: "offset" | "mirror" | "trim" | "extend" | "fillet") {
    try {
      const source =
        p.walls.find((w) => w.id === selected) ?? p.lines.find((l) => l.id === selected);
      if (!source) throw Error("Select a wall or reference line first.");
      const bound =
          p.walls.find((w) => w.id === boundary) ?? p.lines.find((l) => l.id === boundary),
        isWall = "layers" in source;
      const q = structuredClone(p),
        list = isWall ? q.walls : q.lines,
        index = list.findIndex((e) => e.id === source.id);
      if (kind === "offset" || kind === "mirror") {
        const coords =
            kind === "offset"
              ? offsetSegment(source.a, source.b, operationDistance)
              : {
                  a: mirrorPoint(source.a, bound?.a ?? [0, 0], bound?.b ?? [0, 1000]),
                  b: mirrorPoint(source.b, bound?.a ?? [0, 0], bound?.b ?? [0, 1000]),
                },
          copy = { ...structuredClone(source), ...coords, id: uuid(), revision: 1 };
        if (isWall) q.walls.push(copy as (typeof q.walls)[number]);
        else q.lines.push(copy as (typeof q.lines)[number]);
        if (commit(q)) setSelected(copy.id);
        return;
      }
      if (!bound) throw Error("Choose a boundary segment.");
      if (kind === "fillet") {
        if (isWall || "layers" in bound)
          throw Error(
            "Fillet edits reference lines. Curved structural walls need a defined assembly.",
          );
        const f = fillet(source.a, source.b, bound.a, bound.b, operationDistance);
        Object.assign(
          q.lines.find((l) => l.id === source.id)!,
          { a: f.a, b: f.b },
        );
        Object.assign(
          q.lines.find((l) => l.id === bound.id)!,
          { a: f.c, b: f.d },
        );
        q.arcs.push({
          id: uuid(),
          revision: 1,
          levelId,
          // C-06: the fillet arc is on the layer of the line it rounds.
          ...(source.layerId ? { layerId: source.layerId } : {}),
          center: f.center,
          radius: f.radius,
          startAngle: f.startAngle,
          endAngle: f.endAngle,
          clockwise: f.clockwise,
        });
      } else
        Object.assign(
          list[index],
          kind === "trim"
            ? trimSegment(source.a, source.b, bound.a, bound.b, source.a)
            : extendSegment(source.a, source.b, bound.a, bound.b),
        );
      commit(q);
    } catch (e) {
      setError(describeDesignError(e, p));
    }
  }
  const architectController: ArchitectController = {
    read(args) {
      const current = sessionRef.current;
      if (useStudio.getState().job.id !== args.expectedJobId || current.value.id !== args.expectedJobId)
        throw Error("The active architectural project changed. Read project context again.");
      return { project: structuredClone(current.value), ready, blocked: current.blocked, error: current.error || error,
        pendingDraft: !!anchor || points.length > 0 || !!length.trim(), canUndo: undo.current.length > 0 };
    },
    draw(args) {
      const current = sessionRef.current;
      // #254: everything up to the commit is preparation and writes nothing, so a refusal here is a
      // confirmed non-execution. Without that receipt the task record stays blocked for every later action.
      let prepared: ReturnType<typeof prepareArchitectElements>;
      try {
        if (!ready || useStudio.getState().pane !== "sketch" || useStudio.getState().job.id !== args.expectedJobId || current.value.id !== args.expectedJobId)
          throw Error("Open the current project's Architectural workspace before drawing.");
        if (current.blocked || current.error || error) throw Error(current.error || error || "Architectural design recovery must finish before drawing.");
        if (current.value.revision !== args.expectedRevision) throw Error("The design revision changed. Read the design again before drawing.");
        if (current.value !== p) throw Error("The design view is updating. Read the design again after it renders.");
        if (anchor || points.length || length.trim()) throw Error("Finish or cancel the current drawing gesture before applying assistant edits.");
        prepared = prepareArchitectElements(current.value, args);
      } catch (cause) {
        if (cause instanceof ArchitectPreparationRejected) throw cause;
        throw new ArchitectPreparationRejected(cause, current.value.id, current.value.revision);
      }
      if (!commit(prepared.draft)) throw Error(sessionRef.current.error || "The drawing change was not saved. Existing design remains active.");
      setPanel("draw"); setTool("select"); setSelected(prepared.created.at(-1)?.id ?? null);
      resetDrawing();
      setViewBox(computeFitViewBox(prepared.draft));
      setFitToken(value => value + 1);
      const savedDraw = sessionRef.current.value;
      const drawScript = buildDraftingScript(savedDraw, prepared.created.map((item) => item.id), levelId, "draw");
      if (drawScript.steps.length > 0 && useAssistantPointer.getState().visible) {
        setView("plan");
        if (drawScript.levelId && drawScript.levelId !== levelId) setLevelId(drawScript.levelId);
        // Bring both the CAD toolbar and 2D plan canvas cleanly into view so the user watches the AI draft live.
        const toolbarEl = document.querySelector<HTMLElement>(".arch-toolbar");
        const canvasFrame = svg.current?.closest<HTMLElement>(".arch-canvases");
        if (canvasFrame && canvasFrame.getBoundingClientRect().top > window.innerHeight * 0.58) {
          (toolbarEl ?? canvasFrame).scrollIntoView({ behavior: "instant", block: "start" });
        }
        useAssistantPointer.getState().startDraftingPlayback(drawScript);
      }
      return { projectId: savedDraw.id, designRevision: savedDraw.revision, saved: true, readbackVerified: true,
        created: prepared.created, notices: prepared.notices, counts: { walls: savedDraw.walls.length, openings: savedDraw.openings.length, slabs: savedDraw.slabs.length, roofs: savedDraw.roofs.length, stairs: savedDraw.stairs?.length ?? 0, elevators: savedDraw.elevators?.length ?? 0, columns: savedDraw.columns?.length ?? 0, beams: savedDraw.beams?.length ?? 0, balustrades: savedDraw.balustrades?.length ?? 0, skylights: savedDraw.skylights?.length ?? 0, footings: savedDraw.footings?.length ?? 0, trusses: savedDraw.trusses?.length ?? 0, servicePoints: savedDraw.servicePoints?.length ?? 0, lines: savedDraw.lines.length, roomTags: savedDraw.roomTags.length } };
    },
    edit(args) {
      const current = sessionRef.current;
      // #254: as in draw, a refusal before the commit wrote nothing and is a confirmed non-execution.
      let prepared: ReturnType<typeof prepareArchitectEdits>;
      try {
        if (!ready || useStudio.getState().pane !== "sketch" || useStudio.getState().job.id !== args.expectedJobId || current.value.id !== args.expectedJobId)
          throw Error("Open the current project's Architectural workspace before editing.");
        if (current.blocked || current.error || error) throw Error(current.error || error || "Architectural design recovery must finish before editing.");
        if (current.value.revision !== args.expectedRevision) throw Error("The design revision changed. Read the design again before editing.");
        if (current.value !== p) throw Error("The design view is updating. Read the design again after it renders.");
        if (anchor || points.length || length.trim()) throw Error("Finish or cancel the current drawing gesture before applying assistant edits.");
        prepared = prepareArchitectEdits(current.value, args);
      } catch (cause) {
        if (cause instanceof ArchitectPreparationRejected) throw cause;
        throw new ArchitectPreparationRejected(cause, current.value.id, current.value.revision);
      }
      if (!commit(prepared.draft)) throw Error(sessionRef.current.error || "The edit was not saved. Existing design remains active.");
      const saved = sessionRef.current.value;
      const revisionOf = (id: string) => {
        if (id === saved.id) return saved.revision;
        for (const key of ["walls", "openings", "slabs", "roofs", "lines", "circles", "arcs", "grids", "roomTags", "dimensions"] as const) {
          const found = saved[key].find(item => item.id === id);
          if (found) return found.revision;
        }
        return null;
      };
      const present = (id: string) => id !== saved.id && (revisionOf(id) !== null || saved.levels.some(level => level.id === id));
      setPanel("draw"); setTool("select"); setSelected([...prepared.changed].reverse().find(item => present(item.id))?.id ?? null);
      resetDrawing();
      setViewBox(computeFitViewBox(prepared.draft));
      setFitToken(value => value + 1);
      const editScript = buildDraftingScript(saved, prepared.changed.map((item) => item.id), levelId, "edit");
      if (editScript.steps.length > 0 && useAssistantPointer.getState().visible) {
        setView("plan");
        if (editScript.levelId && editScript.levelId !== levelId) setLevelId(editScript.levelId);
        const toolbarEl = document.querySelector<HTMLElement>(".arch-toolbar");
        const canvasFrame = svg.current?.closest<HTMLElement>(".arch-canvases");
        if (canvasFrame && canvasFrame.getBoundingClientRect().top > window.innerHeight * 0.58) {
          (toolbarEl ?? canvasFrame).scrollIntoView({ behavior: "instant", block: "start" });
        }
        useAssistantPointer.getState().startDraftingPlayback(editScript);
      }
      return { projectId: saved.id, designRevision: saved.revision, saved: true, readbackVerified: true,
        changed: prepared.changed.map(item => ({ ...item, revision: revisionOf(item.id) })), removed: prepared.removed, notices: prepared.notices,
        counts: { walls: saved.walls.length, openings: saved.openings.length, lines: saved.lines.length, roomTags: saved.roomTags.length, slabs: saved.slabs.length, roofs: saved.roofs.length, levels: saved.levels.length } };
    },
    replace(args) {
      const current = sessionRef.current;
      try {
        if (!ready || useStudio.getState().pane !== "sketch" || useStudio.getState().job.id !== args.expectedJobId || current.value.id !== args.expectedJobId)
          throw Error("Open the current project's Architectural workspace before updating the design.");
        if (current.blocked || current.error || error) throw Error(current.error || error || "Architectural design recovery must finish first.");
        if (current.value.revision !== args.expectedRevision) throw Error("The design revision changed. Read the design again first.");
      } catch (cause) {
        if (cause instanceof ArchitectPreparationRejected) throw cause;
        throw new ArchitectPreparationRejected(cause, current.value.id, current.value.revision);
      }
      if (!commit(args.draft)) throw Error(sessionRef.current.error || "The design update was not saved.");
      const saved = sessionRef.current.value;
      setPanel("draw"); setTool("select"); setSelected(null);
      resetDrawing();
      const targetLevel =
        (args.focusLevelId && saved.levels.some((l) => l.id === args.focusLevelId) ? args.focusLevelId : null) ??
        saved.levels.find((l) => l.elevation > 0)?.id ??
        saved.levels[0]?.id;
      if (targetLevel) setLevelId(targetLevel);
      setView("plan");
      setViewBox(computeFitViewBox(saved));
      setFitToken((n) => n + 1);
      return {
        projectId: saved.id,
        designRevision: saved.revision,
        saved: true,
        readbackVerified: true,
        counts: {
          levels: saved.levels.length,
          walls: saved.walls.length,
          openings: saved.openings.length,
          slabs: saved.slabs.length,
          roofs: saved.roofs.length,
          elevators: saved.elevators?.length ?? 0,
          stairs: saved.stairs?.length ?? 0,
          columns: saved.columns?.length ?? 0,
          beams: saved.beams?.length ?? 0,
          footings: saved.footings?.length ?? 0,
          servicePoints: saved.servicePoints?.length ?? 0,
        },
      };
    },
    undo(args) {
      const current = sessionRef.current;
      // #254: the refusals before the undo step wrote nothing and are confirmed non-executions.
      try {
        if (!ready || useStudio.getState().pane !== "sketch" || useStudio.getState().job.id !== args.expectedJobId || current.value.id !== args.expectedJobId)
          throw Error("Open the current project's Architectural workspace before undoing.");
        if (current.blocked || current.error || error) throw Error(current.error || error || "Architectural design recovery must finish before undoing.");
        if (current.value.revision !== args.expectedRevision) throw Error("The design revision changed. Read the design again before undoing.");
        if (current.value !== p) throw Error("The design view is updating. Wait for the current revision to render.");
        if (anchor || points.length || length.trim()) throw Error("Finish or cancel the current drawing gesture before undoing.");
        if (!undo.current.length) throw Error("No architectural change is available to undo in this session.");
      } catch (cause) {
        if (cause instanceof ArchitectPreparationRejected) throw cause;
        throw new ArchitectPreparationRejected(cause, current.value.id, current.value.revision);
      }
      historyStep(true);
      const saved = sessionRef.current;
      if (saved.error || saved.blocked || saved.value.revision !== args.expectedRevision + 1) throw Error(saved.error || "Undo was not saved.");
      setPanel("draw");
      return { projectId: saved.value.id, designRevision: saved.value.revision, undone: true, saved: true, readbackVerified: true };
    },
  };
  const architectControllerRef = useRef<ArchitectController>(architectController);
  architectControllerRef.current = architectController;
  useEffect(() => registerArchitectController({
    read: (args) => architectControllerRef.current.read(args),
    draw: (args) => architectControllerRef.current.draw(args),
    edit: (args) => architectControllerRef.current.edit!(args),
    replace: (args) => architectControllerRef.current.replace!(args),
    undo: (args) => architectControllerRef.current.undo(args),
  }), []);
  // Programmatic Agent Automation Interface mounted on window.__xrayArchitect (PDF pp. 13–14)
  const agentHostRef = useRef({
    getProject: () => sessionRef.current.value,
    getLevelId: () => levelId || sessionRef.current.value.levels[0]!.id,
    commitProject: (draft: ArchitectProject, replace = false) => commit(draft, true, false, replace),
    setSelection: (ids: string[]) => setSelection(ids),
    getLastError: () => error || sessionRef.current.error,
  });
  agentHostRef.current = {
    getProject: () => sessionRef.current.value,
    getLevelId: () => levelId || sessionRef.current.value.levels[0]!.id,
    commitProject: (draft: ArchitectProject, replace = false) => commit(draft, true, false, replace),
    setSelection: (ids: string[]) => setSelection(ids),
    getLastError: () => error || sessionRef.current.error,
  };
  useEffect(() => {
    const win = window as unknown as { __xrayArchitect?: ArchitectAgentApi };
    const api = createArchitectAgentApi({
      getProject: () => agentHostRef.current.getProject(),
      getLevelId: () => agentHostRef.current.getLevelId(),
      commitProject: (draft, replace) => agentHostRef.current.commitProject(draft, replace),
      setSelection: (ids) => agentHostRef.current.setSelection(ids),
      getLastError: () => agentHostRef.current.getLastError(),
    });
    win.__xrayArchitect = api;
    return () => {
      if (win.__xrayArchitect === api) delete win.__xrayArchitect;
    };
  }, []);
  if (!ready || !activeSession || !levelId)
    return <div className="architect-loading">Restoring architectural design…</div>;
  return (
    <section
      className="architect-workspace"
      data-design-revision={p.revision}
      data-design-id={p.id}
      tabIndex={-1}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          e.preventDefault();
          resetDrawing();
          setError(null);
          setTool("select");
          gesture.current = null;
          setMarquee(null);
          if (selection.length > 1) setSelection([]);
          return;
        }
        const target = e.target as HTMLInputElement;
        const historyKey = (e.ctrlKey || e.metaKey) && ["z", "y"].includes(e.key.toLowerCase());
        const allowed = historyKey
          ? historyKeyAllowed({ isTextField: target.matches("input,textarea,select"), label: target.getAttribute("aria-label"), value: target.value ?? "" })
          : !target.matches("input,textarea,select");
        if (!allowed) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
          e.preventDefault();
          historyStep(!e.shiftKey);
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
          e.preventDefault();
          historyStep(false);
        } else if (e.key === "Delete" && selected) {
          e.preventDefault();
          void deleteSelected();
        } else if (e.key === "Delete" && selection.length > 1) {
          e.preventDefault();
          setDeleteRequest((n) => n + 1);
        } else if (e.key === "Enter" && tool === "note" && anchor) finishNote(null);
        else if (e.key === "Enter" && (tool === "slab" || tool === "roof")) completeBoundary();
        else if (e.key === "Enter" && (tool === "polyline" || tool === "spline")) completeCurve(false);
        else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "w" && Boolean(target.closest?.('[data-canvas-shortcut-scope="true"], svg.architect-plan'))) {
          setView("plan");
          setTool("wall");
        }
      }}
    >
      <AdjustableTopRow id="design-header" label="Design header" minHeight={48} contains="Load demonstration, Backup, Restore">
      <header className="architect-header">
        <div>
          <span className="kicker">ARCHITECTURAL SKETCH · MILLIMETRES</span>
          <h1>{projectNameLabel(projectName).text}</h1>
          <p className="arch-design-name" data-testid="design-name">Design: {p.name}</p>
          <p data-testid="design-status-counts">
            {p.walls.length} walls · {p.openings.length + (p.skylights?.length ?? 0)} openings{(p.columns?.length ?? 0) > 0 ? ` · ${p.columns!.length} columns` : ""} · {p.levels.length} levels{(p.servicePoints?.length ?? 0) > 0 ? ` · ${p.servicePoints!.length} service points` : ""}{(p.footings?.length ?? 0) > 0 ? ` · ${p.footings!.length} footings` : ""}{(p.trusses?.length ?? 0) > 0 ? ` · ${p.trusses!.length} trusses` : ""}{" "}
            <span className="arch-saved">{notice || "Saved design workspace"}</span>
          </p>
        </div>
        <div className="arch-button-row">
          <button
            type="button"
            data-testid="open-templates-btn"
            onClick={() => setTemplatesOpen(true)}
            disabled={session.blocked}
          >
            Templates
          </button>
          <button
            onClick={async () => {
              if (
                (p.walls.length || p.lines.length) &&
                !(await confirmDesign(
                  "Replace this design with the labelled demonstration? Undo will remain available.",
                ))
              )
                return;
              const q = demonstration(p.id);
              if (commit(q, true, false, true)) {
                setLevelId(q.levels[0].id);
                setSelected(null);
                setNotice("Demonstration design loaded · not your PDF");
                setFitToken((n) => n + 1);
                setViewBox([-1500, -1500, 12000, 9000]);
              }
            }}
            disabled={session.blocked}
          >
            Load demonstration
          </button>
          <button
            type="button"
            data-testid="add-services-kit-btn"
            title="Insert house services kit (downpipes, 2 garden taps, meter box, NBN, gas, hot water, AC) as one undoable step"
            onClick={() => {
              const kit = buildHouseServicesKit(p);
              if (!kit.length) {
                setError("Draw walls or a roof first before inserting a house services kit.");
                return;
              }
              apply((q) => {
                q.servicePoints = [...(q.servicePoints ?? []), ...kit];
              });
              setNotice(`Added ${kit.length} house service points (downpipes, taps, meter box, NBN, gas, HWU, AC).`);
            }}
            disabled={session.blocked}
          >
            + Services kit
          </button>
          <button
            type="button"
            data-testid="add-structural-kit-btn"
            title="Generate structural footings/piers and roof trusses from this design as one undoable step"
            onClick={() => {
              const kit = buildStructuralKit(p);
              if (!kit.footings.length && !kit.trusses.length) {
                setError("Footings and roof trusses are already placed, or draw a slab/walls and roof first.");
                return;
              }
              apply((q) => {
                if (kit.footings.length) q.footings = [...(q.footings ?? []), ...kit.footings];
                if (kit.trusses.length) q.trusses = [...(q.trusses ?? []), ...kit.trusses];
              });
              setNotice(`Added ${kit.footings.length} footing(s)/pier(s) and ${kit.trusses.length} roof truss(es).`);
            }}
            disabled={session.blocked}
          >
            + Footings &amp; trusses
          </button>
          <button
            type="button"
            className="arch-backup-btn"
            data-testid="arch-backup-btn"
            onClick={() => download(JSON.stringify(p, null, 2), "architect-design-backup.json")}
            disabled={session.blocked}
          >
            <Save size={15} /> Backup
          </button>
          <button onClick={() => restore.current?.click()}>
            <Upload size={15} /> Restore
          </button>
          <input
            ref={restore}
            type="file"
            accept=".json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              let rawParsed: Record<string, unknown> | undefined;
              try {
                if (f.size > 8 * 1024 * 1024) throw Error("Design backup exceeds 8 MB.");
                let parsed: unknown;
                try {
                  parsed = JSON.parse(await f.text());
                } catch {
                  throw Error("File is not valid JSON.");
                }
                if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                  rawParsed = parsed as Record<string, unknown>;
                }
                const incoming = validateProject(parsed);
                const preview = designBackupPreview(p, incoming);
                const previewDetails = (
                  <figure className="import-preview" data-design-backup-preview="" aria-label="Design backup contents and replacement">
                    <figcaption>
                      <p className="import-preview-heading">Backup to restore</p>
                      <p data-backup-incoming="">{preview.incoming.name} | revision {preview.incoming.revision}</p>
                      <ul className="import-preview-holds">{preview.incoming.holds.map((item) => <li key={item.label} data-holds={item.label} data-count={item.count}>{item.text}</li>)}</ul>
                      <p className="import-preview-heading">Current design to be replaced</p>
                      <p data-backup-current="">{preview.current.name} | revision {preview.current.revision}</p>
                      <ul className="import-preview-holds">{preview.current.holds.map((item) => <li key={item.label} data-current-holds={item.label} data-count={item.count}>{item.text}</li>)}</ul>
                      <p className="import-preview-replaces">{preview.recovery}</p>
                      <p>{preview.scope}</p>
                    </figcaption>
                  </figure>
                );
                const accepted = await confirmDesign(
                  "Review the design backup before replacing the current design.",
                  previewDetails,
                );
                if (!accepted) return;
                const q = { ...incoming, id: p.id };
                if (commit(q, true, true)) {
                  await flushPendingArchitectWrites();
                  setLevelId(q.levels[0].id);
                  setSelected(null);
                  resetDrawing();
                }
              } catch (err) {
                setError(`Could not restore "${f.name}": ${describeDesignError(err, rawParsed)}`);
                requestAnimationFrame(() => {
                  document.querySelector(".arch-error")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                });
              }
              e.target.value = "";
            }}
          />
        </div>
      </header>
      </AdjustableTopRow>
      {(error || session.error) && (
        <div className="arch-error" role="alert">
          {error || session.error}
          <button onClick={() => setError(null)} aria-label="Dismiss drafting error">
            ×
          </button>
          {session.blocked && (
            <>
              <button
                onClick={() => {
                  void loadArchitectFromIdb(jobId).then((restored) => {
                    sessionRef.current = restored;
                    setSession(restored);
                    setLevelId(restored.value.levels[0].id);
                    setSelected(null);
                    undo.current = [];
                    redo.current = [];
                    setError(null);
                  });
                }}
              >
                Reload saved design
              </button>
              {session.raw !== null && (
                <button onClick={() => download(session.raw!, "unreadable-design-original.json")}>
                  Download preserved original
                </button>
              )}
            </>
          )}
        </div>
      )}
      <nav className="arch-tabs" aria-label="Architectural views">
        {(["draw", "site", "services", "schedule", "materials", "engineering", "sheets", "bcf", "ai"] as const).map((tab) => (
          <button key={tab} aria-pressed={panel === tab} onClick={() => setPanel(tab)}>
            {tab === "draw"
              ? "Drawing studio"
              : tab === "site"
                ? "Site & survey"
              : tab === "services" ? "Coordinate services"
              : tab === "schedule"
                ? "Door & window schedule"
                : tab === "materials"
                  ? "Materials & cost"
                  : tab === "engineering"
                    ? "Engineering & QS"
                  : tab === "ai"
                    ? "AI layout"
                    : tab === "bcf"
                      ? "BCF issues"
                    : "Drawing sheets"}
          </button>
        ))}
        {(() => {
          const orderedLevels = sortLevelsByElevation(p.levels);
          const atLevelCap = p.levels.length >= MAX_ARCHITECT_LEVELS;
          const levelCapTooltip = `Maximum of ${MAX_ARCHITECT_LEVELS} levels reached.`;
          const activeLevel = p.levels.find((l) => l.id === levelId) ?? orderedLevels[0]!;
          const topLevel = orderedLevels[orderedLevels.length - 1]!;
          return (
            <>
              <select
                aria-label="Design level"
                value={levelId}
                onChange={(e) => {
                  setLevelId(e.target.value);
                  setSelected(null);
                  resetDrawing();
                }}
              >
                {orderedLevels.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} · Elev {l.elevation >= 0 ? "+" : ""}{(l.elevation / 1000).toFixed(3)} m
                  </option>
                ))}
              </select>
              <button
                data-testid="add-level-btn"
                disabled={session.blocked || atLevelCap}
                title={atLevelCap ? levelCapTooltip : "Add a new level above the highest level"}
                onClick={() => {
                  if (atLevelCap) return;
                  const id = uuid();
                  const nextNum = p.levels.length;
                  if (
                    apply((q) =>
                      q.levels.push({
                        id,
                        name: "Level " + nextNum,
                        elevation: topLevel.elevation + topLevel.height + 300,
                        height: topLevel.height,
                      }),
                    )
                  )
                    setLevelId(id);
                }}
              >
                <Plus size={14} /> Level
              </button>
              <button
                data-testid="copy-level-btn"
                disabled={session.blocked || atLevelCap}
                title={
                  atLevelCap
                    ? levelCapTooltip
                    : "Create a new level above and copy walls, openings, and slabs from the active level"
                }
                onClick={() => {
                  if (atLevelCap) return;
                  const cur = activeLevel;
                  const newLvlId = uuid();
                  const newLvlName = "Level " + p.levels.length;
                  if (
                    apply((q) => {
                      q.levels.push({
                        id: newLvlId,
                        name: newLvlName,
                        elevation: topLevel.elevation + topLevel.height + 300,
                        height: cur.height,
                      });
                      const wallMap = new Map<string, string>();
                      for (const w of q.walls.filter((x) => x.levelId === cur.id)) {
                        const copy = structuredClone(w);
                        copy.id = uuid();
                        copy.revision = 1;
                        copy.levelId = newLvlId;
                        copy.layers = copy.layers.map((lay) => ({ ...lay, id: uuid() }));
                        wallMap.set(w.id, copy.id);
                        q.walls.push(copy);
                      }
                      for (const o of q.openings.filter((x) => wallMap.has(x.wallId))) {
                        const copy = structuredClone(o);
                        copy.id = uuid();
                        copy.revision = 1;
                        copy.wallId = wallMap.get(o.wallId)!;
                        q.openings.push(copy);
                      }
                      for (const s of q.slabs.filter((x) => x.levelId === cur.id)) {
                        const copy = structuredClone(s);
                        copy.id = uuid();
                        copy.revision = 1;
                        copy.levelId = newLvlId;
                        copy.name = slabCopyName(s.name, newLvlName);
                        q.slabs.push(copy);
                      }
                      const takenColNames = new Set((q.columns ?? []).map((c) => c.name));
                      for (const c of (q.columns ?? []).filter((x) => x.levelId === cur.id)) {
                        const copy = structuredClone(c);
                        copy.id = uuid();
                        copy.revision = 1;
                        copy.levelId = newLvlId;
                        let colIdx = (q.columns?.length ?? 0) + 1;
                        while (takenColNames.has(`Column ${colIdx}`)) colIdx++;
                        copy.name = `Column ${colIdx}`;
                        takenColNames.add(copy.name);
                        (q.columns ??= []).push(copy);
                      }
                    })
                  ) {
                    setLevelId(newLvlId);
                    setNotice(`Copied ${cur.name} to ${newLvlName}. Ground level shows as faded ghost underlay.`);
                  }
                }}
              >
                Copy level
              </button>
              <span
                className="arch-level-count"
                data-testid="level-count-badge"
                style={{
                  fontSize: "0.78rem",
                  color: atLevelCap ? "#991b1b" : "var(--color-muted, #625a4d)",
                  fontWeight: atLevelCap ? 700 : 500,
                  padding: "0 4px",
                  whiteSpace: "nowrap",
                }}
              >
                Levels {p.levels.length} / {MAX_ARCHITECT_LEVELS}
              </span>
              <button
                type="button"
                data-testid="delete-level-btn"
                disabled={session.blocked || p.levels.length <= 1}
                title={
                  p.levels.length <= 1
                    ? "A design must keep at least one level."
                    : `Delete level ${activeLevel.name} and its elements (Undo restores it)`
                }
                onClick={() => {
                  if (p.levels.length <= 1) return;
                  const { total, breakdown } = countElementsOnLevel(p, activeLevel.id);
                  const fflLabel = `FFL ${(activeLevel.elevation / 1000).toFixed(3)} m`;
                  const prompt =
                    total === 0
                      ? `Delete level "${activeLevel.name}" (${fflLabel})? It has 0 elements. One Undo restores it.`
                      : `Delete level "${activeLevel.name}" (${fflLabel})? This will remove ${total} element${total === 1 ? "" : "s"} (${breakdown}). One Undo restores the level and all its elements.`;
                  void (async () => {
                    if (!(await confirmDesign(prompt))) return;
                    const fallbackLevel = fallbackLevelAfterDelete(p.levels, activeLevel.id);
                    const nextDraft = deleteLevel(p, activeLevel.id);
                    if (commit(nextDraft)) {
                      setSelection([]);
                      if (fallbackLevel) setLevelId(fallbackLevel.id);
                      setNotice(
                        `Deleted level ${activeLevel.name} (${total} element${total === 1 ? "" : "s"} removed). Undo restores it.`,
                      );
                    }
                  })();
                }}
              >
                <Trash2 size={14} /> Delete level
              </button>
            </>
          );
        })()}
      </nav>
      <AlterationStagePreview project={p} onChange={commit} />
      {panel === "draw" && (
        <>
          <AdjustableTopRow id="design-tools" label="Drawing tools" minHeight={48} contains="Select, Wall, Door, Window, Slab, Roof, Line, Circle, Polyline, Spline, Dimension, Free dimension, Room tag, Section, Grid, Undo, Redo, Fit, tracking and exact entry">
          <div className="arch-toolbar" data-tour-id="design-tools" aria-label="Architectural drawing tools">
            {(Object.keys(toolNames) as Tool[]).map((t) => (
              <button
                key={t}
                data-tool={t}
                data-ai-active={aiDrafting?.activeTool === t ? "true" : undefined}
                aria-pressed={tool === t || aiDrafting?.activeTool === t}
                onClick={() => {
                  useAssistantPointer.getState().cancelDraftingPlayback();
                  setTool(t);
                  setView("plan");
                  resetDrawing();
                  // The Note tool places what is typed in the Notes panel, so no note is selected while it is chosen (the panel would show that note's own words).
                  if (t === "note") setSelection([]);
                }}
                disabled={session.blocked}
              >
                {t === "select" ? (
                  <MousePointer2 size={14} />
                ) : t === "wall" ? (
                  <PenTool size={14} />
                ) : t === "door" ? (
                  <DoorOpen size={14} />
                ) : t === "window" ? (
                  <AppWindow size={14} />
                ) : t === "slab" ? (
                  <Layers size={14} />
                ) : t === "roof" ? (
                  <Home size={14} />
                ) : null}
                {toolNames[t]}
              </button>
            ))}
            <span className="sr-only" role="status" aria-live="polite">
              Active tool: {toolNames[tool]}
              {aiDrafting?.activeTool && aiDrafting.activeTool in toolNames ? ` · AI: ${toolNames[aiDrafting.activeTool as Tool]}` : ""}
            </span>
            <span className="sr-only" data-testid="active-wall-preset">
              Wall: {wallPresetLabel(wallPresetId)}
            </span>
            {aiDrafting?.activeTool && aiDrafting.activeTool in toolNames && (
              <span className="arch-active-tool" aria-hidden="true">
                AI: {toolNames[aiDrafting.activeTool as Tool]}
              </span>
            )}
            <button
              onClick={() => historyStep(true)}
              disabled={!undo.current.length || session.blocked}
              aria-label={`Undo: ${undoLabel}`}
            >
              <Undo2 size={15} /> <span>Undo: {undoLabel}</span>
            </button>
            <button
              onClick={() => historyStep(false)}
              disabled={!redo.current.length || session.blocked}
              aria-label={`Redo: ${redoLabel}`}
            >
              <Redo2 size={15} /> <span>Redo: {redoLabel}</span>
            </button>
            <button onClick={() => { fit(); revealCanvas(document.querySelector("canvas[aria-label='Live architectural 3D model']")); }}>
              <Maximize size={14} /> Fit
            </button>
          </div>
          <div className="arch-precision">
            <label>
              Tracking
              <select
                value={tracking}
                onChange={(e) => setTracking(e.target.value as typeof tracking)}
              >
                <option value="free">Free angle</option>
                <option value="ortho">Ortho 90°</option>
                <option value="polar">Polar</option>
              </select>
            </label>
            {tracking === "polar" && (
              <NumberField
                label="Polar angle"
                value={angle}
                onCommit={(v) => {
                  if (v > 0 && v <= 180) setAngle(v);
                }}
              />
            )}
            {tool === "door" && (
              <>
                <label>
                  Door type
                  <select
                    aria-label="Pre-placement door type"
                    data-testid="toolbar-door-type"
                    value={doorPresetType}
                    onChange={(e) => {
                      const next = e.target.value as DoorOpeningType;
                      setDoorPresetType(next);
                      const preset = DOOR_TYPE_PRESETS.find((x) => x.type === next);
                      if (preset) {
                        setDoorDefaultWidth(preset.defaultWidth);
                        setDoorDefaultHeight(preset.defaultHeight);
                        setDoorDefaultPanels(preset.defaultPanels);
                      }
                    }}
                  >
                    {DOOR_TYPE_PRESETS.map((dp) => (
                      <option key={dp.type} value={dp.type}>{dp.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  W mm
                  <GuardedToolbarNumberInput
                    value={doorDefaultWidth}
                    min={300}
                    max={12000}
                    step={50}
                    ariaLabel="Door default width mm"
                    testId="toolbar-door-width"
                    errorTestId="toolbar-door-width-error"
                    guard={{ mode: "positive", min: 300, max: 12000, label: "Door width", unit: "mm" }}
                    onCommit={setDoorDefaultWidth}
                  />
                </label>
                <label>
                  H mm
                  <GuardedToolbarNumberInput
                    value={doorDefaultHeight}
                    min={1200}
                    max={4500}
                    step={50}
                    ariaLabel="Door default height mm"
                    testId="toolbar-door-height"
                    errorTestId="toolbar-door-height-error"
                    guard={{ mode: "positive", min: 1200, max: 4500, label: "Door height", unit: "mm" }}
                    onCommit={setDoorDefaultHeight}
                  />
                </label>
              </>
            )}
            {tool === "window" && (
              <>
                <label>
                  Window type
                  <select
                    aria-label="Pre-placement window type"
                    data-testid="toolbar-window-type"
                    value={windowPresetType}
                    onChange={(e) => {
                      const next = e.target.value as WindowOpeningType;
                      setWindowPresetType(next);
                      const preset = WINDOW_TYPE_PRESETS.find((x) => x.type === next);
                      if (preset) {
                        setWindowDefaultWidth(preset.defaultWidth);
                        setWindowDefaultHeight(preset.defaultHeight);
                        setWindowDefaultSill(preset.defaultSill);
                      }
                    }}
                  >
                    {WINDOW_TYPE_PRESETS.map((wp) => (
                      <option key={wp.type} value={wp.type}>{wp.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  W mm
                  <GuardedToolbarNumberInput
                    value={windowDefaultWidth}
                    min={300}
                    max={10000}
                    step={50}
                    ariaLabel="Window default width mm"
                    testId="toolbar-window-width"
                    errorTestId="toolbar-window-width-error"
                    guard={{ mode: "positive", min: 300, max: 10000, label: "Window width", unit: "mm" }}
                    onCommit={setWindowDefaultWidth}
                  />
                </label>
                <label>
                  H mm
                  <GuardedToolbarNumberInput
                    value={windowDefaultHeight}
                    min={300}
                    max={4000}
                    step={50}
                    ariaLabel="Window default height mm"
                    testId="toolbar-window-height"
                    errorTestId="toolbar-window-height-error"
                    guard={{ mode: "positive", min: 300, max: 4000, label: "Window height", unit: "mm" }}
                    onCommit={setWindowDefaultHeight}
                  />
                </label>
                <label>
                  Sill mm
                  <GuardedToolbarNumberInput
                    value={windowDefaultSill}
                    min={0}
                    max={3000}
                    step={50}
                    ariaLabel="Window default sill mm"
                    testId="toolbar-window-sill"
                    errorTestId="toolbar-window-sill-error"
                    guard={{ mode: "nonnegative", min: 0, max: 3000, label: "Window sill", unit: "mm" }}
                    onCommit={setWindowDefaultSill}
                  />
                </label>
              </>
            )}
            {tool === "skylight" && (
              <>
                <label>
                  Skylight / sunroof
                  <select
                    aria-label="Skylight or sunroof type"
                    data-testid="toolbar-skylight-type"
                    value={skylightPresetKind}
                    onChange={(e) => {
                      const next = e.target.value as SkylightKind;
                      setSkylightPresetKind(next);
                      const preset = SKYLIGHT_PRESETS.find((x) => x.kind === next);
                      if (preset) {
                        setSkylightDefaultWidth(preset.defaultWidth);
                        setSkylightDefaultLength(preset.defaultLength);
                      }
                    }}
                  >
                    {SKYLIGHT_PRESETS.map((sp) => (
                      <option key={sp.kind} value={sp.kind}>{sp.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  W mm
                  <GuardedToolbarNumberInput
                    value={skylightDefaultWidth}
                    min={300}
                    max={12000}
                    step={50}
                    ariaLabel="Skylight default width mm"
                    testId="toolbar-skylight-width"
                    errorTestId="toolbar-skylight-width-error"
                    guard={{ mode: "positive", min: 300, max: 12000, label: "Skylight width", unit: "mm" }}
                    onCommit={setSkylightDefaultWidth}
                  />
                </label>
                <label>
                  L mm
                  <GuardedToolbarNumberInput
                    value={skylightDefaultLength}
                    min={300}
                    max={12000}
                    step={50}
                    ariaLabel="Skylight default length mm"
                    testId="toolbar-skylight-length"
                    errorTestId="toolbar-skylight-length-error"
                    guard={{ mode: "positive", min: 300, max: 12000, label: "Skylight length", unit: "mm" }}
                    onCommit={setSkylightDefaultLength}
                  />
                </label>
              </>
            )}
            {(tool === "stair" || tool === "fire-stair") && (
              <>
                <label>
                  Flight direction
                  <select aria-label="Stair direction on plan" value={stairHeading} onChange={e => setStairHeading(Number(e.target.value))}>
                    <option value={0}>→ Right</option>
                    <option value={90}>↓ Down</option>
                    <option value={180}>← Left</option>
                    <option value={270}>↑ Up</option>
                  </select>
                </label>
                {tool === "fire-stair" && (
                  <label>
                    Fire door side
                    <select aria-label="Fire stair door side" value={shaftDoorSide} onChange={e => setShaftDoorSide(e.target.value as typeof shaftDoorSide)}>
                      <option value="south">South</option>
                      <option value="north">North</option>
                      <option value="east">East</option>
                      <option value="west">West</option>
                    </select>
                  </label>
                )}
              </>
            )}
            {tool === "elevator" && (
              <>
                <label>
                  Lift type
                  <select aria-label="Elevator type" value={elevatorKind} onChange={e => setElevatorKind(e.target.value as typeof elevatorKind)}>
                    <option value="passenger">Passenger lift</option>
                    <option value="fire-fighter">Firefighter emergency lift (NCC E3.4)</option>
                    <option value="stretcher">Stretcher lift</option>
                    <option value="goods">Goods / service lift</option>
                  </select>
                </label>
                <label>
                  Door side
                  <select aria-label="Elevator landing door side" value={shaftDoorSide} onChange={e => setShaftDoorSide(e.target.value as typeof shaftDoorSide)}>
                    <option value="south">South</option>
                    <option value="north">North</option>
                    <option value="east">East</option>
                    <option value="west">West</option>
                  </select>
                </label>
              </>
            )}
            {tool === "column" && (
              <>
                <label>
                  Column section
                  <select
                    aria-label="Pre-placement column section"
                    data-testid="toolbar-column-shape"
                    value={columnDefaults.shape}
                    onChange={(e) => {
                      const nextShape = e.target.value as typeof columnDefaults.shape;
                      const nextDepth = nextShape === "round" ? columnDefaults.widthMm : columnDefaults.depthMm;
                      saveColumnDefaultsForProject(jobId, {
                        shape: nextShape,
                        widthMm: columnDefaults.widthMm,
                        depthMm: nextDepth,
                        material: formatColumnMaterial(nextShape, columnDefaults.widthMm, nextDepth),
                      });
                    }}
                  >
                    <option value="steel-shs">Steel SHS post</option>
                    <option value="steel-uc">Steel UC column</option>
                    <option value="square">Square timber / concrete post</option>
                    <option value="round">Round column</option>
                  </select>
                </label>
                <label>
                  W mm
                  <GuardedToolbarNumberInput
                    value={columnDefaults.widthMm}
                    min={40}
                    max={5000}
                    step={10}
                    ariaLabel="Column width mm"
                    testId="toolbar-column-width"
                    errorTestId="toolbar-column-width-error"
                    guard={{ mode: "positive", min: 40, max: 5000, label: "Column width", unit: "mm" }}
                    onCommit={(parsed) => {
                      const d = columnDefaults.shape === "round" ? parsed : columnDefaults.depthMm;
                      saveColumnDefaultsForProject(jobId, {
                        ...columnDefaults,
                        widthMm: parsed,
                        depthMm: d,
                        material: formatColumnMaterial(columnDefaults.shape, parsed, d),
                      });
                    }}
                  />
                </label>
                {columnDefaults.shape !== "round" && (
                  <label>
                    D mm
                    <GuardedToolbarNumberInput
                      value={columnDefaults.depthMm}
                      min={40}
                      max={5000}
                      step={10}
                      ariaLabel="Column depth mm"
                      testId="toolbar-column-depth"
                      errorTestId="toolbar-column-depth-error"
                      guard={{ mode: "positive", min: 40, max: 5000, label: "Column depth", unit: "mm" }}
                      onCommit={(parsed) => {
                        saveColumnDefaultsForProject(jobId, {
                          ...columnDefaults,
                          depthMm: parsed,
                          material: formatColumnMaterial(columnDefaults.shape, columnDefaults.widthMm, parsed),
                        });
                      }}
                    />
                  </label>
                )}
              </>
            )}
            <label>
              Wall type
              <select
                aria-label="Active wall type preset"
                data-testid="toolbar-wall-preset"
                value={wallPresetId}
                onChange={(e) => {
                  const id = e.target.value;
                  setWallPresetId(id);
                  saveProjectWallPresetId(window.localStorage, jobId, id);
                }}
              >
                {WALL_TYPE_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Grid snap mm
              <GuardedToolbarNumberInput
                value={gridSnapMm}
                min={0}
                max={1000}
                step={5}
                width="7ch"
                ariaLabel="Grid snap interval mm"
                testId="grid-snap-mm"
                errorTestId="grid-snap-error"
                guard={{ mode: "nonnegative", integer: true, min: 0, max: 1000, label: "Grid snap", unit: "mm" }}
                onCommit={setGridSnapMm}
              />
            </label>
            <label>
              Exact entry mm / °
              <input
                aria-label="Exact drawing length mm"
                type="text"
                inputMode="text"
                autoComplete="off"
                spellCheck={false}
                style={{ width: "24ch" }}
                title="4500 follows the aim; 4500<30 is a length and angle from the last point (degrees from the X axis toward +Y); 1200,3400 is a point; @4000,0 is an offset from the last point."
                value={length}
                onChange={(e) => {
                  setLength(e.target.value);
                  setLengthError(null);
                  const text = e.target.value.trim();
                  if (text) {
                    try {
                      parseTypedEntry(text, anchor);
                      lastValidLength.current = e.target.value;
                    } catch {
                      /* keep the previous valid text for the revert */
                    }
                  } else lastValidLength.current = "";
                }}
                aria-invalid={lengthError ? true : undefined}
                aria-describedby={lengthError ? "exact-length-error" : undefined}
                onBlur={() => {
                  const text = length.trim();
                  if (!text) return;
                  try {
                    parseTypedEntry(text, anchor);
                  } catch (failure) {
                    const reason = failure instanceof Error ? `${failure.message.split(". ")[0]!.replace(/\.$/, "")}.` : "That entry was not understood.";
                    setLengthError(reason);
                    setLength(lastValidLength.current);
                    setError(null);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  if (!length.trim()) return;
                  try {
                    if (tool === "select") {
                      setError("Choose a drawing tool (e.g. Wall, Line, Slab or Roof) before typing coordinates.");
                      return;
                    }
                    const entry = parseTypedEntry(length, anchor);
                    setLengthError(null);
                    if (entry.kind === "point") {
                      setError(null);
                      place(entry.point, null, true);
                    } else if (anchor) place(cursor, null);
                    else setError("Place the first point (or type x,y such as 10532,12) before typing a length.");
                  } catch (failure) {
                    // #221: say why beside the field and put the last good value back, so a refused entry never lingers.
                    const reason = failure instanceof Error ? `${failure.message.split(". ")[0]!.replace(/\.$/, "")}.` : "That entry was not understood.";
                    setLengthError(reason);
                    setLength(lastValidLength.current);
                    setError(null);
                  }
                }}
                placeholder="10532,12 · @0,10000 · 4500<30"
              />
              {lengthError && (
                <span id="exact-length-error" role="alert" data-testid="exact-length-error" style={{ display: "block", color: "#991b1b", fontSize: "12px" }}>
                  {lengthError}
                </span>
              )}
            </label>
            <details>
              <summary>Object snaps ({snaps.length})</summary>
              {SNAP_KINDS.map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={snaps.includes(k)}
                    onChange={(e) =>
                      setSnaps((s) => (e.target.checked ? [...s, k] : s.filter((a) => a !== k)))
                    }
                  />
                  {k}
                </label>
              ))}
            </details>
            {tool === "grid" && (
              <select
                aria-label="Grid axis"
                value={gridAxis}
                onChange={(e) => setGridAxis(e.target.value as "x" | "y")}
              >
                <option value="x">Vertical / alphabetic</option>
                <option value="y">Horizontal / numeric</option>
              </select>
            )}
            {(tool === "slab" || tool === "roof") && (
              <button onClick={completeBoundary} disabled={points.length < 3}>
                Finish boundary ({points.length})
              </button>
            )}
            {(tool === "polyline" || tool === "spline") && (
              <button onClick={() => completeCurve(false)} disabled={points.length < (tool === "spline" ? 4 : 2)}>
                Finish {toolNames[tool].toLowerCase()} ({points.length})
              </button>
            )}
            {tool === "polyline" && (
              <button onClick={() => completeCurve(true)} disabled={points.length < 3}>
                Close polyline ({points.length})
              </button>
            )}
            <span>
              {tool === "stair"
                ? "Choose the direction of ascent. Click the bottom corner to place the flight."
                : tool === "fire-stair"
                ? "Click to place a concrete fire-isolated escape stair core (stacks automatically across all storeys above this level)."
                : tool === "elevator"
                ? "Click to place an elevator shaft (spans all storeys with pit, stainless landing doors, and 3.8 m rooftop overrun)."
                : tool === "roof" || tool === "slab"
                ? points.length < 3
                  ? "Pick at least three corners. Return to the first corner to close the outline."
                  : "Click the first corner, press Enter or choose Finish boundary to close the outline."
                : tool === "note"
                ? noteToolHint(anchor ? "second" : noteDraft.text.trim() ? "first" : "text")
                : tool === "polyline" || tool === "spline"
                ? anchor
                  ? "Pick the next point · Enter, a second click on the last point or the Finish button ends it · Esc cancels"
                  : "Pick the first point"
                : anchor
                ? "Pick the next point or type an entry, then Enter · Esc finishes"
                : tool === "door" || tool === "window"
                  ? "Click a host wall"
                  : tool === "select"
                    ? "Select an element · wheel zoom · right-drag pan"
                    : "Pick a start point"}
            </span>
          </div>
          </AdjustableTopRow>
          {confirmation}
          <div className="architect-body">
            <div className="arch-drawing-column">
              <div className="arch-viewbar">
                <select
                  aria-label="Drawing projection"
                  value={view}
                  onChange={(e) => {
                    const nextView = e.target.value as View;
                    setView(nextView);
                    resetDrawing();
                    if (nextView === "plan") {
                      fit();
                    } else {
                      setViewBox(computeProjectionFitViewBox(p, levelId, nextView));
                    }
                  }}
                >
                  {["plan", "north", "south", "east", "west", "section"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <label>
                  <input
                    type="checkbox"
                    checked={show3D}
                    onChange={(e) => setShow3D(e.target.checked)}
                  />{" "}
                  Live 3D
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={showRoof}
                    onChange={(e) => setShowRoof(e.target.checked)}
                  />{" "}
                  Roof
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={allLevels}
                    onChange={(e) => setAllLevels(e.target.checked)}
                  />{" "}
                  All levels in 3D
                </label>
                {show3D && currentServices && <label title="Draft service envelopes in the 3D view">
                  <input type="checkbox" checked={hiddenServices !== jobId}
                    onChange={e => setHiddenServices(e.target.checked ? null : jobId)} /> Services ({currentServices.routes.length})
                </label>}
                {hasStructuralOrSlabs && (
                  <>
                    <label
                      data-testid="toggle-dcr-heatmap"
                      title="Color 3D and 2D columns, beams and bored piers by AS/NZS structural DCR utilisation (X-Ray skeleton mode)"
                      style={showDcrHeatmap ? { color: "#15803d", fontWeight: 700 } : undefined}
                    >
                      <input
                        type="checkbox"
                        checked={showDcrHeatmap}
                        onChange={(e) => setShowDcrHeatmap(e.target.checked)}
                      />{" "}
                      DCR Heat-Map
                    </label>
                    <label
                      data-testid="toggle-egress-overlay"
                      title="Overlay the live 2D navigable-grid Dijkstra worst-case egress path to the fire exit"
                      style={showEgressOverlay ? { color: "#0369a1", fontWeight: 700 } : undefined}
                    >
                      <input
                        type="checkbox"
                        checked={showEgressOverlay}
                        onChange={(e) => setShowEgressOverlay(e.target.checked)}
                      />{" "}
                      Egress Path
                    </label>
                    {engineeringData && engineeringData.qs.totals.totalIncGstAud > 0 && (
                      <button
                        type="button"
                        data-testid="live-aiqs-cost-ticker"
                        title="Live AIQS Shell & Core concept cost estimate — click to open Engineering & QS panel"
                        onClick={() => setPanel("engineering")}
                        style={{
                          fontWeight: 600,
                          background: "#f0fdf4",
                          borderColor: "#86efac",
                          color: "#14532d",
                        }}
                      >
                        {Math.round(engineeringData.qs.metrics.gfaM2).toLocaleString()} m² · NLA {engineeringData.qs.metrics.netToGrossPercent.toFixed(0)}% · {formatAudCompact(engineeringData.qs.totals.totalIncGstAud)}
                      </button>
                    )}
                    {engineeringData && engineeringData.structural.failingMembers.length > 0 && (
                      <button
                        type="button"
                        data-testid="quick-autosize-btn"
                        title="Deterministically auto-size failing structural members to pass AS/NZS checks (undoable)"
                        onClick={() => {
                          const beforeStruct = engineeringData.structural;
                          const beforeQs = engineeringData.qs;
                          const resized = autoSizeFailingStructuralMembers(p, engineeringOptions);
                          if (resized.changes.length > 0 && commit(resized.project)) {
                            const afterQs = runAiqsCostPlan(resized.project, { occupancy: engineeringOptions.occupancy });
                            const delta = compareAiqsCostPlans(beforeQs, afterQs);
                            setAutoSizeBanner({
                              changedCount: resized.changes.length,
                              beforeMaxColDcr: beforeStruct.summary.maxColumnDcr,
                              afterMaxColDcr: resized.after.summary.maxColumnDcr,
                              beforeMaxPierDcr: beforeStruct.summary.maxPierDcr,
                              afterMaxPierDcr: resized.after.summary.maxPierDcr,
                              deltaIncGstAud: delta.deltaIncGstAud,
                              summary: resized.changes.slice(0, 2).join("; ") || `Resized ${resized.changes.length} members`,
                            });
                            setNotice(`Auto-sized ${resized.changes.length} structural members (${delta.deltaIncGstAud >= 0 ? "+" : "-"}${formatAudCompact(Math.abs(delta.deltaIncGstAud))} inc GST).`);
                          }
                        }}
                        style={{
                          background: "#dc2626",
                          borderColor: "#b91c1c",
                          color: "#ffffff",
                          fontWeight: 700,
                        }}
                      >
                        Auto-Size ({engineeringData.structural.failingMembers.length})
                      </button>
                    )}
                  </>
                )}
                {savedServices && !currentServices && <button type="button" onClick={() => setPanel("services")}>Review changed services</button>}
                {show3D && (
                  <button
                    type="button"
                    aria-pressed={zoomLinked}
                    data-testid="zoom-link-toggle"
                    title={zoomLinked ? "Zoom is linked across 2D plan and 3D model (click to unlink)" : "Link zoom across both 2D plan and 3D model screens"}
                    onClick={() => setZoomLinked((v) => !v)}
                  >
                    <Link2 size={14} /> {zoomLinked ? "Zoom linked" : "Link 2D+3D zoom"}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="snapshots-folder-btn"
                  title="Open the project Snapshots folder"
                  onClick={() => setSnapshotsOpen(true)}
                >
                  <FolderOpen size={14} /> Snapshots ({projectSnapshots.length})
                </button>
                <button
                  type="button"
                  data-testid="drop-pin-2d-btn"
                  aria-pressed={dropPinMode}
                  title="Drop a numbered staff review or client approval tag anywhere on the 2D plan"
                  onClick={() => {
                    setDropPinMode((v) => !v);
                    setPendingPinPt(null);
                  }}
                >
                  <MapPin size={14} /> {dropPinMode ? "Click plan to drop tag…" : "Drop tag"}
                </button>
                <button
                  type="button"
                  data-testid="open-pins-2d-btn"
                  aria-pressed={pinsDrawerOpen}
                  title="Open project staff & client approval tags"
                  onClick={() => setPinsDrawerOpen((v) => !v)}
                >
                  <MapPin size={14} /> Tags ({collabPins.length})
                </button>
                {/* U-05: right above the plan at every size, so a keyboard user sees where the cross-hair is and what Enter did. */}
                <span id={keyboardHelpId} className="canvas-keyboard-hidden">{KEYBOARD_DESIGN_HELP}</span>
                <span className={kbPoint ? "arch-keyboard-status" : "canvas-keyboard-hidden"} role="status" aria-live="polite" data-keyboard-announcement="">{kbAnnouncement}</span>
              </div>
              <PlanModelSplit plan={
                <div
                  className={`arch-plan-frame ${activeViewport === "2d" ? "arch-viewport-active" : ""}`}
                  data-viewport="2d"
                  data-viewport-active={activeViewport === "2d" ? "true" : "false"}
                  onPointerDown={() => setActiveViewport("2d")}
                >
                <svg
                  ref={svg}
                  className="architect-plan"
                  data-canvas-shortcut-scope="true"
                  role="img"
                  aria-label="Editable architectural plan"
                  tabIndex={0}
                  aria-describedby={keyboardHelpId}
                  onKeyDown={planKeyDown}
                  data-keyboard-cursor={kbPoint ? kbPoint.map((n) => Math.round(n * 10) / 10).join(",") : undefined}
                  viewBox={viewBox.join(" ")}
                  onPointerDown={(e) => {
                    useAssistantPointer.getState().cancelDraftingPlayback();
                    setActiveViewport("2d");
                    if (dropPinMode && e.button === 0) {
                      e.preventDefault();
                      e.stopPropagation();
                      setPendingPinPt(toPoint(e));
                      setDropPinMode(false);
                      return;
                    }
                    pointerDown(e);
                  }}
                  onPointerMove={pointerMove}
                  onPointerUp={(e) => {
                    pan.current = null;
                    finishGesture(e);
                    if (e.currentTarget.hasPointerCapture(e.pointerId))
                      e.currentTarget.releasePointerCapture(e.pointerId);
                  }}
                  onPointerCancel={() => {
                    pan.current = null;
                    gesture.current = null;
                    setMarquee(null);
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <defs>
                    <pattern
                      id="architect-grid"
                      width="100"
                      height="100"
                      patternUnits="userSpaceOnUse"
                    >
                      <circle cx="0" cy="0" r="5" fill="#c8ccce" />
                    </pattern>
                  </defs>
                  <rect
                    x={viewBox[0]}
                    y={viewBox[1]}
                    width={viewBox[2]}
                    height={viewBox[3]}
                    fill="url(#architect-grid)"
                  />
                  {/* CR-09: Per-level trace underlay (PDF page / raster plan scan), calibrated, fadable & lockable */}
                  {(p.underlays ?? []).filter((u) => u.levelId === levelId && u.dataUrl).map((u) => (
                    <image
                      key={u.id}
                      href={u.dataUrl}
                      x={u.origin[0]}
                      y={u.origin[1]}
                      width={u.widthMm}
                      height={u.heightMm}
                      opacity={u.opacity}
                      preserveAspectRatio="none"
                      transform={u.rotationDeg ? `rotate(${u.rotationDeg} ${u.origin[0]} ${u.origin[1]})` : undefined}
                      pointerEvents="none"
                    />
                  ))}
                  <DrawingPrimitives
                    items={visibleDrawing}
                    selected={selectionSet}
                    onPick={view === "plan" ? undefined : setSelected}
                  />
                  {/* EP-08: Live 2D Structural DCR Heat-Map Badges on active storey */}
                  {view === "plan" && showDcrHeatmap && engineeringData && (() => {
                    const badgeScale = Math.max(16, viewBox[2] / 115);
                    const lowestId = [...p.levels].sort((a, b) => a.elevation - b.elevation)[0]?.id;
                    const lvCols = (p.columns ?? []).filter((c) => c.levelId === levelId && c.lifecycle?.status !== "demolished");
                    const lvBeams = (p.beams ?? []).filter((b) => b.levelId === levelId && b.lifecycle?.status !== "demolished");
                    const lvPiers = levelId === lowestId
                      ? (p.footings ?? []).filter((f) => f.lifecycle?.status !== "demolished" && f.center && (f.kind === "pier-footing" || f.kind === "pad-footing"))
                      : [];
                    return (
                      <g className="arch-dcr-overlay-2d" data-testid="arch-2d-dcr-layer">
                        {lvBeams.map((bm) => {
                          const row = engineeringData.dcrById.get(bm.id);
                          if (!row) return null;
                          const mx = (bm.a[0] + bm.b[0]) / 2;
                          const my = (bm.a[1] + bm.b[1]) / 2;
                          return (
                            <g key={`dcr-bm-${bm.id}`} style={{ cursor: "pointer" }} onClick={(ev) => { ev.stopPropagation(); setSelected(bm.id); }}>
                              <line x1={bm.a[0]} y1={bm.a[1]} x2={bm.b[0]} y2={bm.b[1]} stroke={row.color} strokeWidth={Math.max(120, bm.widthMm * 0.6)} strokeOpacity={0.45} />
                              <rect x={mx - badgeScale * 2.2} y={my - badgeScale * 0.95} width={badgeScale * 4.4} height={badgeScale * 1.9} rx={badgeScale * 0.45} fill={row.color} />
                              <text x={mx} y={my + badgeScale * 0.45} textAnchor="middle" fontSize={badgeScale * 1.15} fontWeight={700} fill="#ffffff" fontFamily="system-ui, sans-serif">
                                {row.dcr.toFixed(2)}
                              </text>
                            </g>
                          );
                        })}
                        {lvPiers.map((ft) => {
                          const row = engineeringData.dcrById.get(ft.id);
                          if (!row || !ft.center) return null;
                          return (
                            <g key={`dcr-pr-${ft.id}`} style={{ cursor: "pointer" }} onClick={(ev) => { ev.stopPropagation(); setSelected(ft.id); }}>
                              <circle cx={ft.center[0]} cy={ft.center[1]} r={Math.max(ft.widthMm / 2 + 120, badgeScale * 2.2)} fill="none" stroke={row.color} strokeWidth={badgeScale * 0.35} strokeDasharray={`${badgeScale * 0.9} ${badgeScale * 0.6}`} />
                            </g>
                          );
                        })}
                        {lvCols.map((col) => {
                          const row = engineeringData.dcrById.get(col.id);
                          if (!row) return null;
                          const [cx, cy] = col.center;
                          return (
                            <g key={`dcr-col-${col.id}`} style={{ cursor: "pointer" }} onClick={(ev) => { ev.stopPropagation(); setSelected(col.id); }}>
                              <rect
                                x={cx - col.widthMm / 2 - 80}
                                y={cy - col.depthMm / 2 - 80}
                                width={col.widthMm + 160}
                                height={col.depthMm + 160}
                                fill={row.color}
                                fillOpacity={0.32}
                                stroke={row.color}
                                strokeWidth={badgeScale * 0.32}
                              />
                              <rect
                                x={cx - badgeScale * 2.0}
                                y={cy - col.depthMm / 2 - badgeScale * 2.4}
                                width={badgeScale * 4.0}
                                height={badgeScale * 1.75}
                                rx={badgeScale * 0.4}
                                fill={row.color}
                              />
                              <text
                                x={cx}
                                y={cy - col.depthMm / 2 - badgeScale * 1.1}
                                textAnchor="middle"
                                fontSize={badgeScale * 1.1}
                                fontWeight={700}
                                fill="#ffffff"
                                fontFamily="system-ui, sans-serif"
                              >
                                {row.dcr.toFixed(2)}
                              </text>
                            </g>
                          );
                        })}
                      </g>
                    );
                  })()}
                  {/* EP-08: Live 2D Navigable-Grid Dijkstra Egress Path Polyline Overlay */}
                  {view === "plan" && showEgressOverlay && engineeringData && (() => {
                    const fl = engineeringData.egressByLevelId.get(levelId);
                    if (!fl || fl.worstPathMm.length < 2) return null;
                    const s = Math.max(18, viewBox[2] / 110);
                    const strokeColor = fl.status === "PASS" ? "#0284c7" : "#dc2626";
                    const ptsStr = fl.worstPathMm.map(([x, y]) => `${x},${y}`).join(" ");
                    const startPt = fl.worstPathMm[0]!;
                    const endPt = fl.worstPathMm[fl.worstPathMm.length - 1]!;
                    const midPt = fl.worstPathMm[Math.floor(fl.worstPathMm.length / 2)]!;
                    const labelText = `NCC Egress ${fl.maxTravelDistanceM.toFixed(2)} m / ${fl.travelLimitM.toFixed(0)} m · ${fl.status}`;
                    const boxW = Math.max(s * 14, labelText.length * s * 0.72);
                    return (
                      <g className="arch-egress-overlay-2d" data-testid="arch-2d-egress-layer" pointerEvents="none">
                        <polyline
                          points={ptsStr}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth={s * 1.1}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeOpacity={0.85}
                        />
                        <polyline
                          points={ptsStr}
                          fill="none"
                          stroke={strokeColor}
                          strokeWidth={s * 0.58}
                          strokeDasharray={`${s * 1.6} ${s * 1.0}`}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <circle cx={startPt[0]} cy={startPt[1]} r={s * 1.25} fill={strokeColor} stroke="#ffffff" strokeWidth={s * 0.35} />
                        <circle cx={endPt[0]} cy={endPt[1]} r={s * 1.6} fill="none" stroke={strokeColor} strokeWidth={s * 0.45} />
                        <circle cx={endPt[0]} cy={endPt[1]} r={s * 0.65} fill={strokeColor} />
                        <rect
                          x={midPt[0] - boxW / 2}
                          y={midPt[1] - s * 2.7}
                          width={boxW}
                          height={s * 2.2}
                          rx={s * 0.55}
                          fill={strokeColor}
                          stroke="#ffffff"
                          strokeWidth={s * 0.22}
                        />
                        <text
                          x={midPt[0]}
                          y={midPt[1] - s * 1.15}
                          textAnchor="middle"
                          fontSize={s * 1.2}
                          fontWeight={700}
                          fill="#ffffff"
                          fontFamily="system-ui, sans-serif"
                        >
                          {labelText}
                        </text>
                      </g>
                    );
                  })()}
                  {view === "plan" && collabPins.some((pin) => pin.surface === "2d-plan" && (!pin.levelId || pin.levelId === levelId)) && (() => {
                    const pinScale = Math.max(18, viewBox[2] / 120);
                    return (
                      <g className="arch-collab-pins-layer" data-testid="arch-2d-pins-layer">
                        {collabPins
                          .filter((pin) => pin.surface === "2d-plan" && (!pin.levelId || pin.levelId === levelId))
                          .map((pin) => {
                            const [px, py] = pin.position;
                            const fill = pin.status === "approved" ? "#15803d" : pin.status === "denied" ? "#b91c1c" : "#d97706";
                            const isSel = selectedPinId === pin.id;
                            return (
                              <g
                                key={pin.id}
                                transform={`translate(${px}, ${py})`}
                                data-testid={`arch-2d-pin-${pin.number}`}
                                style={{ cursor: "pointer" }}
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setSelectedPinId(pin.id);
                                  setPinsDrawerOpen(true);
                                }}
                              >
                                {isSel && (
                                  <circle cx={0} cy={0} r={pinScale * 2.5} fill={fill} fillOpacity={0.22} stroke={fill} strokeWidth={pinScale * 0.25} />
                                )}
                                <circle cx={0} cy={0} r={pinScale * 1.65} fill={fill} stroke="#ffffff" strokeWidth={pinScale * 0.35} />
                                <text
                                  x={0}
                                  y={pinScale * 0.55}
                                  textAnchor="middle"
                                  fontSize={pinScale * 1.5}
                                  fontWeight={800}
                                  fill="#ffffff"
                                  fontFamily="system-ui, sans-serif"
                                >
                                  {pin.number}
                                </text>
                              </g>
                            );
                          })}
                      </g>
                    );
                  })()}
                  {view === "plan" && aiDrafting && aiDrafting.levelId === levelId && (() => {
                    const unitScale = Math.max(12, viewBox[2] / 240);
                    const strokeW = unitScale * 0.9;
                    const haloW = unitScale * 2.2;
                    const dotR = unitScale * 1.45;
                    const fontSize = unitScale * 3.1;
                    return (
                      <g className="arch-ai-drafting-overlay" pointerEvents="none" data-testid="ai-drafting-overlay">
                        {aiDrafting.activeStroke && (() => {
                          const { from, tip, currentLengthMm } = aiDrafting.activeStroke;
                          const midX = (from[0] + tip[0]) / 2;
                          const midY = (from[1] + tip[1]) / 2;
                          const label = `${currentLengthMm.toLocaleString("en-AU")} mm`;
                          const pillW = Math.max(fontSize * 5.2, label.length * fontSize * 0.66 + fontSize * 1.1);
                          const pillH = fontSize * 1.65;
                          return (
                            <g data-testid="ai-drafting-stroke">
                              <line
                                x1={from[0]}
                                y1={from[1]}
                                x2={tip[0]}
                                y2={tip[1]}
                                stroke="#f59e0b"
                                strokeOpacity={0.28}
                                strokeWidth={haloW}
                                strokeLinecap="round"
                              />
                              <line
                                x1={from[0]}
                                y1={from[1]}
                                x2={tip[0]}
                                y2={tip[1]}
                                stroke="#d97706"
                                strokeWidth={strokeW}
                                strokeDasharray={`${unitScale * 2.4} ${unitScale * 1.1}`}
                                strokeLinecap="round"
                              />
                              <circle cx={from[0]} cy={from[1]} r={dotR} fill="#fffefa" stroke="#d97706" strokeWidth={strokeW * 0.6} />
                              <circle cx={tip[0]} cy={tip[1]} r={dotR * 1.15} fill="#f59e0b" stroke="#1a1815" strokeWidth={strokeW * 0.5} />
                              {currentLengthMm >= 100 && (
                                <g transform={`translate(${midX}, ${midY - fontSize * 1.35})`}>
                                  <rect
                                    x={-pillW / 2}
                                    y={-pillH / 2}
                                    width={pillW}
                                    height={pillH}
                                    rx={pillH * 0.45}
                                    fill="#1a1815"
                                    fillOpacity={0.92}
                                    stroke="#f59e0b"
                                    strokeWidth={strokeW * 0.45}
                                  />
                                  <text
                                    x={0}
                                    y={fontSize * 0.34}
                                    textAnchor="middle"
                                    fontSize={fontSize}
                                    fontWeight={700}
                                    fill="#fef3c7"
                                    fontFamily="system-ui, sans-serif"
                                  >
                                    {label}
                                  </text>
                                </g>
                              )}
                            </g>
                          );
                        })()}
                        {aiDrafting.activePolygon && (
                          <g data-testid="ai-drafting-polygon">
                            <polygon
                              points={[...aiDrafting.activePolygon.points, aiDrafting.activePolygon.tip]
                                .map((pt) => pt.join(","))
                                .join(" ")}
                              fill="#f59e0b"
                              fillOpacity={0.14}
                              stroke="none"
                            />
                            <polyline
                              points={[...aiDrafting.activePolygon.points, aiDrafting.activePolygon.tip]
                                .map((pt) => pt.join(","))
                                .join(" ")}
                              fill="none"
                              stroke="#d97706"
                              strokeWidth={strokeW}
                              strokeDasharray={`${unitScale * 2.5} ${unitScale * 1.2}`}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                            {aiDrafting.activePolygon.points.map((pt, idx) => (
                              <circle key={idx} cx={pt[0]} cy={pt[1]} r={dotR * 0.9} fill="#fffefa" stroke="#d97706" strokeWidth={strokeW * 0.55} />
                            ))}
                            <circle
                              cx={aiDrafting.activePolygon.tip[0]}
                              cy={aiDrafting.activePolygon.tip[1]}
                              r={dotR * 1.15}
                              fill="#f59e0b"
                              stroke="#1a1815"
                              strokeWidth={strokeW * 0.5}
                            />
                          </g>
                        )}
                        {aiDrafting.activePoint && (
                          <g data-testid="ai-drafting-point">
                            <circle
                              cx={aiDrafting.activePoint.at[0]}
                              cy={aiDrafting.activePoint.at[1]}
                              r={dotR * 3.1}
                              fill="#f59e0b"
                              fillOpacity={0.18}
                              stroke="#d97706"
                              strokeWidth={strokeW * 0.7}
                            />
                            <circle
                              cx={aiDrafting.activePoint.at[0]}
                              cy={aiDrafting.activePoint.at[1]}
                              r={dotR * 1.15}
                              fill="#f59e0b"
                              stroke="#1a1815"
                              strokeWidth={strokeW * 0.5}
                            />
                          </g>
                        )}
                      </g>
                    );
                  })()}
                  {marquee && (
                    <rect
                      className="arch-marquee"
                      data-mode={marquee.b[0] >= marquee.a[0] ? "window" : "crossing"}
                      x={Math.min(marquee.a[0], marquee.b[0])}
                      y={Math.min(marquee.a[1], marquee.b[1])}
                      width={Math.abs(marquee.b[0] - marquee.a[0])}
                      height={Math.abs(marquee.b[1] - marquee.a[1])}
                    />
                  )}
                  {view === "plan" && (tool === "stair" || tool === "fire-stair") && (() => {
                    const { lengthMm } = computeStairRiseAndRisers(p, levelId, tool === "fire-stair" ? 4800 : 3600);
                    const outline = stairFootprint({ origin: cursor, width: tool === "fire-stair" ? 1200 : 1000, length: lengthMm, angleDeg: stairHeading, layout: tool === "fire-stair" ? "U" : "straight" });
                    const stroke = tool === "fire-stair" ? "#991b1b" : "#15647c";
                    return <g pointerEvents="none" stroke={stroke} strokeWidth={24} data-stair-preview={stairHeading}>
                      <polygon points={outline.map(pt => pt.join(",")).join(" ")} fill={stroke} fillOpacity={.12} strokeDasharray="100 45" />
                      <g transform={`translate(${cursor.join(" ")}) rotate(${stairHeading})`}>
                        <path d={`M 180 500 H ${Math.min(lengthMm, 2600) - 180} l -280 -170 m 280 170 l -280 170`} fill="none" strokeWidth={45} />
                      </g>
                    </g>;
                  })()}
                  {view === "plan" && tool === "elevator" && (() => {
                    const w = elevatorKind === "goods" ? 2600 : elevatorKind === "fire-fighter" || elevatorKind === "stretcher" ? 2200 : 2100;
                    const d = elevatorKind === "goods" ? 2800 : elevatorKind === "fire-fighter" || elevatorKind === "stretcher" ? 2600 : 2300;
                    const fp = elevatorFootprint({ center: cursor, shaftWidthMm: w, shaftDepthMm: d, angleDeg: stairHeading });
                    const stroke = elevatorKind === "fire-fighter" ? "#991b1b" : "#0f766e";
                    return <g pointerEvents="none" stroke={stroke} strokeWidth={24} data-elevator-preview={elevatorKind}>
                      <polygon points={fp.map(pt => pt.join(",")).join(" ")} fill={stroke} fillOpacity={.14} strokeDasharray="100 45" />
                      <line x1={fp[0]![0]} y1={fp[0]![1]} x2={fp[2]![0]} y2={fp[2]![1]} strokeWidth={16} />
                      <line x1={fp[1]![0]} y1={fp[1]![1]} x2={fp[3]![0]} y2={fp[3]![1]} strokeWidth={16} />
                    </g>;
                  })()}
                  {(tool === "roof" || tool === "slab") && points.length >= 3 && (
                    <circle cx={points[0][0]} cy={points[0][1]} r={100} pointerEvents="none"
                      fill={distance(cursor, points[0]) < 100 ? "#15647c" : "white"} stroke="#15647c" strokeWidth={26} />
                  )}
                  {points.length > 0 && (
                    <polyline
                      points={[...points, cursor].map((p) => p.join(",")).join(" ")}
                      stroke="#ad553d"
                      strokeWidth="18"
                      fill="none"
                    />
                  )}
                  {anchor && tool !== "slab" && tool !== "roof" && tool !== "polyline" && tool !== "spline" && (
                    <line
                      x1={anchor[0]}
                      y1={anchor[1]}
                      x2={cursor[0]}
                      y2={cursor[1]}
                      stroke={tool === "section" ? "#364449" : "#ad553d"}
                      strokeWidth="15"
                      strokeDasharray="70 35"
                    />
                  )}
                  {anchor && tool === "section" && distance(anchor, cursor) >= 1 && (() => {
                    const secDir = unit(anchor, cursor);
                    const lookDir: Point = [secDir[1], -secDir[0]];
                    return (
                      <g pointerEvents="none" data-section-preview="true">
                        {[anchor, cursor].map((endPt, idx) => {
                          const bubbleAt = add(endPt, mul(lookDir, -200));
                          const tip = add(endPt, mul(lookDir, 300));
                          return (
                            <g key={idx}>
                              <line x1={endPt[0]} y1={endPt[1]} x2={tip[0]} y2={tip[1]} stroke="#364449" strokeWidth="14" />
                              <circle cx={bubbleAt[0]} cy={bubbleAt[1]} r={175} fill="#fffefa" stroke="#364449" strokeWidth="14" />
                              <text x={bubbleAt[0]} y={bubbleAt[1] + 50} textAnchor="middle" fontSize="165" fontWeight="700" fill="#26343d">
                                A
                              </text>
                            </g>
                          );
                        })}
                      </g>
                    );
                  })()}
                  {siteSurvey && (() => {
                    const poly = effectiveBoundaryPolygon(siteSurvey);
                    const hasBoundary = poly.verticesMm.length >= 3;
                    const boundaryPts = poly.verticesMm.map(([x, y]) => `${x},${y}`).join(" ");
                    const minX = hasBoundary ? Math.min(...poly.verticesMm.map(([x]) => x)) : 0;
                    const minY = hasBoundary ? Math.min(...poly.verticesMm.map(([, y]) => y)) : 0;
                    return (
                      <g className="arch-semantic-callouts" data-testid="arch-semantic-callouts" pointerEvents="none">
                        {hasBoundary && (
                          <g>
                            <polygon
                              points={boundaryPts}
                              fill="rgba(45, 90, 76, 0.03)"
                              stroke="#2d5a4c"
                              strokeWidth="45"
                              strokeDasharray="240 160"
                            />
                            <g transform={`translate(${minX + 180}, ${minY - 340})`}>
                              <rect
                                x="0"
                                y="0"
                                width={Math.max(2400, ((siteSurvey.lotPlan || "Lot Boundary").length + 14) * 105)}
                                height="300"
                                rx="60"
                                fill={siteSurvey.surveySigned ? "#2d5a4c" : "#b45309"}
                                fillOpacity="0.92"
                              />
                              <text x="110" y="205" fontSize="155" fontWeight="700" fill="#faf7f2">
                                {`${siteSurvey.lotPlan || "Lot Boundary"} · ${siteSurvey.surveySigned ? "Signed" : "Gate H1 Hold"}`}
                              </text>
                            </g>
                          </g>
                        )}
                        {siteSurvey.tpzZones.map((tpz) => {
                          const labelText = `TPZ ${(tpz.radiusMm / 1000).toFixed(1)}m Zero Works · ${tpz.label}`;
                          const pillW = Math.max(2200, labelText.length * 92);
                          return (
                            <g key={tpz.id} data-callout-kind="tpz">
                              <circle
                                cx={tpz.centerMm[0]}
                                cy={tpz.centerMm[1]}
                                r={tpz.radiusMm}
                                fill="rgba(45, 90, 76, 0.07)"
                                stroke="#2d5a4c"
                                strokeWidth="42"
                                strokeDasharray="220 140"
                              />
                              <g transform={`translate(${tpz.centerMm[0] - pillW / 2}, ${tpz.centerMm[1] - tpz.radiusMm - 320})`}>
                                <rect x="0" y="0" width={pillW} height="280" rx="56" fill="#2d5a4c" fillOpacity="0.92" />
                                <text x="100" y="192" fontSize="145" fontWeight="700" fill="#faf7f2">
                                  {labelText}
                                </text>
                              </g>
                            </g>
                          );
                        })}
                        {siteSurvey.easements.map((easement) => {
                          if (easement.polygonMm.length < 3) return null;
                          const pts = easement.polygonMm.map(([x, y]) => `${x},${y}`).join(" ");
                          const ex = Math.min(...easement.polygonMm.map(([x]) => x));
                          const ey = Math.min(...easement.polygonMm.map(([, y]) => y));
                          const labelText = `${easement.authority ? `${easement.authority} ` : ""}${easement.label} · Zero Works`;
                          const pillW = Math.max(2200, labelText.length * 92);
                          return (
                            <g key={easement.id} data-callout-kind="easement">
                              <polygon
                                points={pts}
                                fill="rgba(180, 83, 9, 0.08)"
                                stroke="#b45309"
                                strokeWidth="42"
                                strokeDasharray="200 130"
                              />
                              <g transform={`translate(${ex + 160}, ${ey - 320})`}>
                                <rect x="0" y="0" width={pillW} height="280" rx="56" fill="#9a3412" fillOpacity="0.92" />
                                <text x="100" y="192" fontSize="145" fontWeight="700" fill="#faf7f2">
                                  {labelText}
                                </text>
                              </g>
                            </g>
                          );
                        })}
                      </g>
                    );
                  })()}
                  {snapKind && (
                    // The snap marker is a mark only: its outline must never take a click (or an Enter) meant for the object under it.
                    <g pointerEvents="none" data-snap-badge={snapKind}>
                      <rect
                        x={cursor[0] - 45}
                        y={cursor[1] - 45}
                        width="90"
                        height="90"
                        fill="none"
                        stroke="#287e75"
                        strokeWidth="14"
                      />
                      <text
                        x={cursor[0] + 65}
                        y={cursor[1] - 55}
                        fontSize="135"
                        fontWeight="700"
                        fill="#1d5f58"
                      >
                        {snapKind === "grid" && gridSnapMm > 0 ? `Grid (${gridSnapMm} mm)` : SNAP_LABELS[snapKind]}
                      </text>
                    </g>
                  )}
                  {kbPoint && (() => {
                    // 16 screen pixels each way, whatever the zoom; never in the way of a pick.
                    const r = 16 / Math.max(svg.current?.getScreenCTM()?.a ?? 0.1, 1e-6);
                    const lines = <><line x1={kbPoint[0] - r} y1={kbPoint[1]} x2={kbPoint[0] + r} y2={kbPoint[1]} /><line x1={kbPoint[0]} y1={kbPoint[1] - r} x2={kbPoint[0]} y2={kbPoint[1] + r} /></>;
                    return <g className="arch-keyboard-crosshair" aria-hidden="true" pointerEvents="none"><g className="halo">{lines}</g><g className="mark">{lines}</g></g>;
                  })()}
                </svg>
                <div className="arch-viewport-overlay-controls" data-testid="viewport-2d-controls" aria-label="2D plan zoom and snapshot controls">
                  <button
                    type="button"
                    data-testid="zoom-out-2d"
                    aria-label="Zoom out 2D plan"
                    title="Zoom out 2D plan"
                    onClick={(e) => { e.stopPropagation(); triggerZoom2d(1.18); }}
                  >−</button>
                  <button
                    type="button"
                    data-testid="zoom-in-2d"
                    aria-label="Zoom in 2D plan"
                    title="Zoom in 2D plan"
                    onClick={(e) => { e.stopPropagation(); triggerZoom2d(0.84); }}
                  >+</button>
                  {show3D && (
                    <button
                      type="button"
                      data-testid="zoom-link-toggle-2d"
                      aria-pressed={zoomLinked}
                      aria-label={zoomLinked ? "Unlink 2D and 3D zoom" : "Link 2D and 3D zoom"}
                      title={zoomLinked ? "Zoom linked across 2D and 3D (click to unlink)" : "Link zoom across 2D and 3D screens"}
                      onClick={(e) => { e.stopPropagation(); setZoomLinked((v) => !v); }}
                    >{zoomLinked ? "Linked" : "Link"}</button>
                  )}
                  <button
                    type="button"
                    data-testid="snapshot-2d-btn"
                    aria-label="Save 2D snapshot to Snapshots folder"
                    title="Save a 2D plan snapshot to the project Snapshots folder"
                    onClick={(e) => { e.stopPropagation(); void capture2dSnapshot(); }}
                  >Snap</button>
                </div>
                <span className="arch-viewport-focus-hint" data-testid="viewport-2d-focus-badge">
                  {activeViewport === "2d" ? "2D active · scroll zooms" : "Click 2D plan to scroll-zoom"}
                </span>
                </div>
                } model={show3D && (
                  <Architect3D
                    serviceStudy={hiddenServices === jobId ? null : currentServices}
                    project={projectFor3D}
                    levelId={allLevels ? "all" : levelId}
                    selected={selected}
                    onSelect={setSelected}
                    roofVisible={showRoof}
                    fitToken={fitToken}
                    active={activeViewport === "3d"}
                    onActivate={() => setActiveViewport("3d")}
                    zoomLinked={zoomLinked}
                    onToggleZoomLink={() => setZoomLinked((v) => !v)}
                    zoomCommand={zoom3dCommand}
                    onUserZoomStep={(factor) => zoomPlanBy(factor)}
                    dcrColors={showDcrHeatmap ? engineeringData?.dcrColorById ?? null : null}
                    dcrCounts={showDcrHeatmap ? engineeringData?.counts ?? null : null}
                    onSnapshotCaptured={(dataUrl, label) => {
                      void saveProjectSnapshot({
                        projectId: jobId,
                        title: `${p.name || "Model"} · ${label}`,
                        source: "3d-model",
                        dataUrl,
                      }).then(() => setNotice("Saved 3D snapshot to Snapshots folder."));
                    }}
                  />
                )} />
              <SnapshotsFolderDrawer
                projectId={jobId}
                open={snapshotsOpen}
                onClose={() => setSnapshotsOpen(false)}
              />
              {pendingPinPt && (
                <PinDropComposerModal
                  surfaceLabel="2D Plan"
                  onCancel={() => setPendingPinPt(null)}
                  onSubmit={(data) => {
                    const created = createCollaborationPin(collabPins, {
                      projectId: jobId,
                      surface: "2d-plan",
                      position: [Math.round(pendingPinPt[0]), Math.round(pendingPinPt[1])],
                      levelId,
                      designRevision: p.revision,
                      ...data,
                    });
                    const next = [...collabPins, created];
                    setPendingPinPt(null);
                    setSelectedPinId(created.id);
                    setPinsDrawerOpen(true);
                    void saveProjectPins(jobId, next).then((res) => {
                      if (res.ok) {
                        setCollabPins(next);
                        setNotice(`Dropped approval tag #${created.number}: ${created.title}`);
                      } else if (res.error) setError(res.error);
                    });
                  }}
                />
              )}
              {pinsDrawerOpen && (
                <CollaborationPinsDrawer
                  projectId={jobId}
                  projectName={p.name || "X-Ray design"}
                  pins={collabPins}
                  selectedPinId={selectedPinId}
                  onSelectPin={setSelectedPinId}
                  onClose={() => setPinsDrawerOpen(false)}
                  onJumpToPin={(pin) => {
                    if (pin.surface === "3d-model") {
                      useStudio.getState().setPane("model");
                      setTimeout(() => emitJumpToPin(pin), 120);
                      return;
                    }
                    emitJumpToPin(pin);
                  }}
                  onSavePins={async (next, msg) => {
                    const res = await saveProjectPins(jobId, next);
                    if (res.ok) {
                      setCollabPins(next);
                      setNotice(msg);
                    } else if (res.error) {
                      setError(res.error);
                    }
                  }}
                />
              )}
              <div className="arch-status">
                <b>{toolNames[tool]}</b>
                <CursorReadout project={p} cursor={cursor} localId={readoutOriginId} />
                <span>{snapKind ? (snapKind === "grid" && gridSnapMm > 0 ? `Snap: Grid ${gridSnapMm} mm` : `Snap: ${SNAP_LABELS[snapKind]}`) : tracking}</span>
                <span>{anchor ? "L " + distance(anchor, cursor).toFixed(1) + " mm" : ""}</span>
                {selection.length > 0 && (
                  <span data-testid="selection-status" role="status">
                    Selected: {describeSelection(p, selection)}
                  </span>
                )}
                <span>{roomList.length} closed rooms</span>
              </div>
              <details className="arch-modify" onToggle={(e) => setModifyOpen(e.currentTarget.open)}>
                <summary>Precision modify · offset / trim / extend / mirror / fillet</summary>
                {modifyOpen && (
                <>
                <div className="arch-button-row">
                  <NumberField
                    label="Offset / fillet radius mm"
                    value={operationDistance}
                    onCommit={setOperationDistance}
                  />
                  <label className="arch-field">
                    Boundary / mirror axis
                    <select
                      aria-label="Boundary / mirror axis"
                      value={boundary}
                      onChange={(e) => setBoundary(e.target.value)}
                    >
                      <option value="">Vertical origin axis for mirror</option>
                      {[...p.walls, ...p.lines]
                        .filter((e) => e.id !== selected)
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {"name" in e ? String(e.name) : "Line " + e.id.slice(0, 6)}
                          </option>
                        ))}
                    </select>
                  </label>
                  {(["offset", "trim", "extend", "mirror", "fillet"] as const).map((k) => (
                    <button
                      key={k}
                      onClick={() => editOperation(k)}
                      disabled={!selected || session.blocked}
                    >
                      {k}
                    </button>
                  ))}
                </div>
                <p className="arch-note">
                  Trim retains the start side of the selected segment. Fillet creates a true
                  circular arc between reference lines. Hosting checks still apply to modified
                  walls.
                </p>
                </>
                )}
              </details>
              {!isUploadDisabled() && (() => {
                const activeUnderlay = (p.underlays ?? []).find((u) => u.levelId === levelId) ?? null;
                return (
                  <details className="arch-modify" data-testid="underlay-panel">
                    <summary>Trace underlay for this level {activeUnderlay ? `(${activeUnderlay.name})` : "(PDF / image)"}</summary>
                    <div className="arch-button-row" style={{ alignItems: "center", gap: "10px" }}>
                      <label className="arch-file-button">
                        Load plan image / scan
                        <input
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                          hidden
                          onChange={async (e) => {
                            const file = e.currentTarget.files?.[0];
                            e.currentTarget.value = "";
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = () => {
                              const dataUrl = typeof reader.result === "string" ? reader.result : "";
                              if (!dataUrl) return;
                              const img = new Image();
                              img.onload = () => {
                                const aspect = img.naturalHeight / Math.max(1, img.naturalWidth);
                                const widthMm = 15000;
                                const heightMm = Math.round(widthMm * aspect);
                                apply((q) => {
                                  const rest = (q.underlays ?? []).filter((u) => u.levelId !== levelId);
                                  q.underlays = [
                                    ...rest,
                                    {
                                      id: uuid(),
                                      levelId,
                                      name: file.name,
                                      widthMm,
                                      heightMm,
                                      origin: [0, 0],
                                      rotationDeg: 0,
                                      opacity: 0.45,
                                      locked: true,
                                      dataUrl,
                                    },
                                  ];
                                });
                              };
                              img.src = dataUrl;
                            };
                            reader.readAsDataURL(file);
                          }}
                        />
                      </label>
                      {activeUnderlay && (
                        <>
                          <NumberField
                            label="Calibrated width mm"
                            value={activeUnderlay.widthMm}
                            guard={{ mode: "positive", unit: "mm" }}
                            onCommit={(w) => {
                              if (w <= 0) return;
                              const scale = w / activeUnderlay.widthMm;
                              apply((q) => {
                                const u = (q.underlays ?? []).find((x) => x.id === activeUnderlay.id);
                                if (u) {
                                  u.widthMm = Math.round(w * 10) / 10;
                                  u.heightMm = Math.round(u.heightMm * scale * 10) / 10;
                                }
                              });
                            }}
                          />
                          <label>
                            Fade ({Math.round(activeUnderlay.opacity * 100)}%)
                            <input
                              type="range"
                              min={0.1}
                              max={1}
                              step={0.05}
                              value={activeUnderlay.opacity}
                              onChange={(e) => {
                                const op = Number(e.target.value);
                                apply((q) => {
                                  const u = (q.underlays ?? []).find((x) => x.id === activeUnderlay.id);
                                  if (u) u.opacity = op;
                                });
                              }}
                            />
                          </label>
                          <label>
                            <input
                              type="checkbox"
                              checked={activeUnderlay.locked}
                              onChange={(e) => {
                                const locked = e.target.checked;
                                apply((q) => {
                                  const u = (q.underlays ?? []).find((x) => x.id === activeUnderlay.id);
                                  if (u) u.locked = locked;
                                });
                              }}
                            />{" "}
                            Lock
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              apply((q) => {
                                q.underlays = (q.underlays ?? []).filter((x) => x.id !== activeUnderlay.id);
                              })
                            }
                          >
                            Remove underlay
                          </button>
                        </>
                      )}
                    </div>
                  </details>
                );
              })()}
              <LayerPanel project={p} selection={selection} currentLayerId={currentLayerId} onCurrentLayer={setCurrentLayerId} onChange={commit} disabled={!ready || session.blocked} />
              <CoordinatesPanel project={p} cursor={cursor} localId={readoutOriginId} onLocalId={setReadoutOriginId} onChange={commit} disabled={!ready || session.blocked} />
              <DraftingInspector project={p} selected={selected} onChange={commit} disabled={!ready || session.blocked} />
            </div>
            <ArchitectInspector
              project={p}
              selected={selected}
              levelId={levelId}
              onChange={commit}
              onSelect={setSelected}
              onDelete={() => { void deleteSelected(); }}
              problem={error || session.error}
              onProblem={setError}
              selection={selection}
              onSelection={setSelection}
              deleteRequest={deleteRequest}
              noteTool={{ armed: tool === "note", onDraft: setNoteDraft }}
            />
          </div>
        </>
      )}
      <div hidden={panel !== "services"}>
        <ServiceRoutingPanel key={p.id} project={p} book={serviceBook} current={!!currentServices}
          viewInDesign={() => { setHiddenServices(null); setShow3D(true); setAllLevels(true); setPanel("draw"); }}
          commit={change => {
            if (useStudio.getState().job.id !== jobId || sessionRef.current !== session ||
                session.value !== p || session.blocked || session.error || !ready)
              throw Error("The architectural project changed or is still loading. Reopen Coordinate services.");
            useStudio.getState().commitRouteChange(p, serviceBook, change);
            setHiddenServices(null);
          }} />
      </div>
      {panel === "schedule" && (() => {
        const schedule = buildOpeningSchedule(p);
        return (
        <div className="arch-table-panel">
          <header>
            <h2>Door, window &amp; skylight schedule</h2>
            <p>Grouped by Type Mark (e.g. D04 × 3) plus per-instance schedule with distance from wall end and operation/swing. Select any row to inspect.</p>
            <button onClick={() => download(tableCsv(openingScheduleTable(p)), "opening-schedule.csv", "text/csv")}>
              Export schedule CSV
            </button>
            <button onClick={() => void downloadXlsx([{ name: "Door and window schedule", table: openingScheduleTable(p) }], "opening-schedule.xlsx")}>
              Export schedule XLSX
            </button>
          </header>
          {schedule.grouped.length > 0 && (
            <>
              <h3>Type summary (grouped by mark)</h3>
              <div className="arch-table-scroll" data-testid="opening-schedule-grouped">
                <table>
                  <thead>
                    <tr>
                      {["Type Mark", "Count", "Category", "Opening Type", "Width mm", "Height / Length mm", "Sill mm", "Operation / Swing", "Instances"].map((s) => (
                        <th key={s}>{s}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {schedule.grouped.map((g) => (
                      <tr key={g.typeMark} data-type-mark={g.typeMark} data-type-count={g.count}>
                        <td><b>{g.summaryLabel}</b></td>
                        <td>{g.count}</td>
                        <td>{g.kind}</td>
                        <td>{g.typeLabel}</td>
                        <td>{g.width}</td>
                        <td>{g.height}</td>
                        <td>{g.sill}</td>
                        <td>{g.operation}</td>
                        <td>{g.instanceMarks.join(", ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <h3>All instances</h3>
          <div className="arch-table-scroll" data-testid="opening-schedule-instances">
            <table>
              <thead>
                <tr>
                  {["Type Mark", "Instance", "Opening Type", "Level / host", "Dist. from end mm", "Width", "Height", "Sill", "Head", "Operation / Swing"].map(
                    (s) => (
                      <th key={s}>{s}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {schedule.instances.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => {
                      setSelected(row.id);
                      const opening = p.openings.find((x) => x.id === row.id);
                      const w = opening ? p.walls.find((x) => x.id === opening.wallId) : null;
                      const sk = (p.skylights ?? []).find((x) => x.id === row.id);
                      if (w) setLevelId(w.levelId);
                      else if (sk) setLevelId(sk.levelId);
                      setPanel("draw");
                    }}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        setSelected(row.id);
                        setPanel("draw");
                      }
                    }}
                  >
                    <td><b>{row.typeMark}</b></td>
                    <td>{row.instanceMark}</td>
                    <td>{row.typeLabel}</td>
                    <td>{row.levelName} / {row.hostName}</td>
                    <td>{row.distFromWallEndMm ?? "—"}</td>
                    <td>{row.width}</td>
                    <td>{row.height}</td>
                    <td>{row.sill}</td>
                    <td>{row.head}</td>
                    <td>{row.operation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {schedule.instances.length === 0 && (
            <p className="arch-empty">Place a door, window, or skylight to begin the schedule.</p>
          )}
          {p.openings.some(o => o.kind === "void") && <section aria-label="Apertures without fixtures">
            <h3>Apertures without fixtures</h3>
            <ul>{p.openings.filter(o => o.kind === "void").map(o => <li key={o.id}>{o.tag}: {o.width} × {o.height} mm; sill {o.sill} mm. No door or window fixture.</li>)}</ul>
          </section>}
          <h2>Room schedule</h2>
          <table>
            <thead>
              <tr>
                <th>Level / room</th>
                <th>Net floor area m²</th>
                <th>Perimeter m</th>
                <th>Ceiling mm</th>
              </tr>
            </thead>
            <tbody>
              {p.levels.flatMap((l) =>
                rooms(p, l.id).map((r) => (
                  <tr key={r.id}>
                    <td>
                      {l.name} / {r.name}
                    </td>
                    <td>{r.areaM2.toFixed(3)}</td>
                    <td>{r.perimeterM.toFixed(3)}</td>
                    <td>{r.height}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
        );
      })()}
      {panel === "engineering" && engineeringData && (
        <EngineeringAnalysisPanel
          data={engineeringData}
          options={engineeringOptions}
          onChangeOptions={(next) => {
            setEngineeringOptions(next);
            setAutoSizeBanner(null);
          }}
          showDcrHeatmap={showDcrHeatmap}
          onToggleDcrHeatmap={() => setShowDcrHeatmap((v) => !v)}
          showEgressOverlay={showEgressOverlay}
          onToggleEgressOverlay={() => setShowEgressOverlay((v) => !v)}
          onAutoSize={() => {
            const beforeStruct = engineeringData.structural;
            const beforeQs = engineeringData.qs;
            const resized = autoSizeFailingStructuralMembers(p, engineeringOptions);
            if (resized.changes.length > 0 && commit(resized.project)) {
              const afterQs = runAiqsCostPlan(resized.project, { occupancy: engineeringOptions.occupancy });
              const delta = compareAiqsCostPlans(beforeQs, afterQs);
              setAutoSizeBanner({
                changedCount: resized.changes.length,
                beforeMaxColDcr: beforeStruct.summary.maxColumnDcr,
                afterMaxColDcr: resized.after.summary.maxColumnDcr,
                beforeMaxPierDcr: beforeStruct.summary.maxPierDcr,
                afterMaxPierDcr: resized.after.summary.maxPierDcr,
                deltaIncGstAud: delta.deltaIncGstAud,
                summary: resized.changes.slice(0, 2).join("; ") || `Resized ${resized.changes.length} members`,
              });
              setNotice(`Auto-sized ${resized.changes.length} structural members (${delta.deltaIncGstAud >= 0 ? "+" : "-"}${formatAudCompact(Math.abs(delta.deltaIncGstAud))} inc GST).`);
            }
          }}
          autoSizeBanner={autoSizeBanner}
          onSelectMember={(member) => {
            if (member.levelId) setLevelId(member.levelId);
            setSelected(member.id);
            setShowDcrHeatmap(true);
            setPanel("draw");
            setView("plan");
          }}
          onExportWorkbook={() => {
            void import("./enterpriseWorkbook").then(({ buildEnterpriseCostPlanWorkbook }) => {
              const wb = buildEnterpriseCostPlanWorkbook(p, engineeringOptions);
              const safeName = (p.name.trim() || "X-Ray-Design").replace(/[^a-zA-Z0-9_-]+/g, "-");
              const fileName = `${safeName}-AIQS-Cost-Engineering-rev${p.revision}.xlsx`;
              saveDownload(wb.bytes, fileName, wb.mimeType);
              logExport("architect-xlsx", p.id, fileName, p.revision, wb.bytes as BlobPart);
              setNotice(`Exported ${fileName} (${wb.sheetNames.length} sheets, ${formatAudCompact(wb.totalIncGstAud)} inc GST).`);
            });
          }}
          onViewInStudio={() => {
            setShow3D(true);
            setPanel("draw");
            setView("plan");
          }}
        />
      )}
      {panel === "materials" && quantities && assemblies && (
        <div className="arch-table-panel">
          <header>
            <h2>Design quantities & cost</h2>
            <SyncDesignMaterials project={p} register={register} onError={setError} onSynced={() => setRegisterNonce((n) => n + 1)} />
            <p>
              Net geometry with openings deducted and wall junction overlaps removed. Authored
              design quantities require review.
            </p>
            <button onClick={() => download(tableCsv(designQuantitiesTable(p, quantities)), "design-materials.csv", "text/csv")}>
              Export quantities CSV
            </button>
            <button onClick={() => void downloadXlsx([{ name: "Design quantities", table: designQuantitiesTable(p, quantities) }], "design-materials.xlsx")}>
              Export quantities XLSX
            </button>
          </header>
          <div className="arch-metrics">
            <div>
              <span>Known material volume</span>
              <strong>{quantities.knownVolumeM3.toFixed(3)} m³</strong>
              <small>{quantities.unknownVolume} unspecified assemblies</small>
            </div>
            <div>
              <span>Known weight</span>
              <strong>{quantities.knownWeightKg.toFixed(1)} kg</strong>
              <small>{quantities.unknownWeight} missing material densities</small>
            </div>
            <div>
              <span>Priced subtotal</span>
              <strong>{quantities.knownCost.toFixed(2)}</strong>
              <small>{quantities.unpriced} unpriced rows · currency per supplier</small>
            </div>
          </div>
          <p className="arch-note">
            Material volume is not packed storage volume. Stud assemblies remain unknown until
            members are specified; roof cover thickness, packing and unspecified densities are not
            invented. Edit wall-layer rates with supplier reference and revision.
          </p>
          {(() => {
            // #229: Group element rows by material name for clean builder/QS roll-ups (with click-to-expand element drill-down).
            type RollupGroup = {
              name: string;
              rows: typeof quantities.rows;
              areaM2: number;
              orderAreaM2: number;
              knownVolumeM3: number;
              hasKnownVolume: boolean;
              unknownVolumeCount: number;
              knownWeightKg: number;
              hasKnownWeight: boolean;
              knownCost: number;
              hasKnownCost: boolean;
            };
            const materialGroupName = (rawName: string): string => {
              const slash = rawName.indexOf(" / ");
              const mat = (slash >= 0 ? rawName.slice(slash + 3) : rawName).trim();
              // Strip per-slab board-length suffix "(90×19 mm · 123.4 lm)" so decks with the same timber group cleanly
              return mat.replace(/\s*\(\d+×\d+\s*mm\s*·[^)]+\)\s*$/, "").trim() || "Unspecified material";
            };
            const byName = new Map<string, RollupGroup>();
            for (const r of quantities.rows) {
              const key = materialGroupName(r.name);
              let grp = byName.get(key);
              if (!grp) {
                grp = {
                  name: key,
                  rows: [],
                  areaM2: 0,
                  orderAreaM2: 0,
                  knownVolumeM3: 0,
                  hasKnownVolume: false,
                  unknownVolumeCount: 0,
                  knownWeightKg: 0,
                  hasKnownWeight: false,
                  knownCost: 0,
                  hasKnownCost: false,
                };
                byName.set(key, grp);
              }
              grp.rows.push(r);
              grp.areaM2 += r.areaM2;
              grp.orderAreaM2 += r.orderAreaM2;
              if (r.materialVolumeM3 !== null) {
                grp.knownVolumeM3 += r.materialVolumeM3;
                grp.hasKnownVolume = true;
              } else {
                grp.unknownVolumeCount += 1;
              }
              if (r.weightKg !== null) {
                grp.knownWeightKg += r.weightKg;
                grp.hasKnownWeight = true;
              }
              if (r.cost !== null) {
                grp.knownCost += r.cost;
                grp.hasKnownCost = true;
              }
            }
            const rollupGroups = [...byName.values()].sort((a, b) => b.areaM2 - a.areaM2 || a.name.localeCompare(b.name));
            return (
              <>
                <div className="flex flex-wrap items-center gap-2 mb-2" role="group" aria-label="Materials view mode">
                  <button
                    type="button"
                    className="pill"
                    data-testid="materials-view-rollup"
                    aria-pressed={materialsView === "rollup"}
                    onClick={() => setMaterialsView("rollup")}
                  >
                    Roll-up by material ({rollupGroups.length})
                  </button>
                  <button
                    type="button"
                    className="pill"
                    data-testid="materials-view-detail"
                    aria-pressed={materialsView === "detail"}
                    onClick={() => setMaterialsView("detail")}
                  >
                    Element detail ({quantities.rows.length} rows)
                  </button>
                </div>
                <div className="arch-table-scroll">
                  {materialsView === "rollup" ? (
                    <table data-testid="materials-rollup-table">
                      <thead>
                        <tr>
                          {[
                            "Material",
                            "Elements",
                            "Total Net m²",
                            "Total Material m³",
                            "Total Weight kg",
                            "Total Order m²",
                            "Subtotal",
                          ].map((s) => (
                            <th key={s}>{s}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rollupGroups.map((g) => {
                          const expanded = Boolean(expandedMaterialGroups[g.name]);
                          return (
                            <Fragment key={`group-${g.name}`}>
                              <tr
                                data-material-rollup-row={g.name}
                                style={{ cursor: "pointer", fontWeight: 600 }}
                                onClick={() =>
                                  setExpandedMaterialGroups((prev) => ({ ...prev, [g.name]: !prev[g.name] }))
                                }
                              >
                                <td>
                                  <span aria-hidden="true" style={{ marginRight: 6 }}>{expanded ? "▾" : "▸"}</span>
                                  {g.name}
                                </td>
                                <td>{g.rows.length}</td>
                                <td>{g.areaM2.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 3 })}</td>
                                <td>
                                  {g.hasKnownVolume
                                    ? g.knownVolumeM3.toLocaleString("en-AU", { minimumFractionDigits: 3, maximumFractionDigits: 3 })
                                    : "Unspecified"}
                                </td>
                                <td>
                                  {g.hasKnownWeight
                                    ? g.knownWeightKg.toLocaleString("en-AU", { minimumFractionDigits: 1, maximumFractionDigits: 1 })
                                    : "Unspecified"}
                                </td>
                                <td>{g.orderAreaM2.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 3 })}</td>
                                <td>{g.hasKnownCost ? g.knownCost.toFixed(2) : "Unpriced"}</td>
                              </tr>
                              {expanded &&
                                g.rows.map((r) => (
                                  <tr
                                    key={r.id}
                                    style={{ opacity: 0.88 }}
                                    onClick={() => {
                                      setSelected(r.wallId);
                                      setPanel("draw");
                                    }}
                                  >
                                    <td style={{ paddingLeft: 26 }}>{r.name} · {r.wallId.slice(0, 12)}</td>
                                    <td>1</td>
                                    <td>{r.areaM2.toFixed(3)}</td>
                                    <td>{r.materialVolumeM3?.toFixed(3) ?? "Unspecified"}</td>
                                    <td>{r.weightKg?.toFixed(1) ?? "Unspecified"}</td>
                                    <td>{r.orderAreaM2.toFixed(3)}</td>
                                    <td>{r.cost?.toFixed(2) ?? "Unpriced"}</td>
                                  </tr>
                                ))}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  ) : (
                    <table data-testid="materials-detail-table">
                      <thead>
                        <tr>
                          {[
                            "Material",
                            "Net m²",
                            "Material m³",
                            "Weight kg",
                            "Order m²",
                            "Cost",
                            "Rate source",
                          ].map((s) => (
                            <th key={s}>{s}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {quantities.rows.map((r) => (
                          <tr
                            key={r.id}
                            onClick={() => {
                              setSelected(r.wallId);
                              setPanel("draw");
                            }}
                          >
                            <td>{r.name}</td>
                            <td>{r.areaM2.toFixed(3)}</td>
                            <td>{r.materialVolumeM3?.toFixed(3) ?? "Unspecified"}</td>
                            <td>{r.weightKg?.toFixed(1) ?? "Unspecified"}</td>
                            <td>{r.orderAreaM2.toFixed(3)}</td>
                            <td>{r.cost?.toFixed(2) ?? "Unpriced"}</td>
                            <td>
                              {r.supplierReference || "—"} {r.rateRevision}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
                {/* S2: Services & fixtures takeoff (counts + exact downpipe metres) */}
                {(() => {
                  const spLines = servicePointTakeoff(p);
                  const spChecks = checkServicePoints(p);
                  return (
                    <div data-testid="services-takeoff-section" style={{ marginTop: "14px" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "6px" }}>
                        <h3 style={{ margin: 0 }}>Services &amp; fixtures takeoff</h3>
                        <button
                          type="button"
                          className="pill"
                          onClick={() => {
                            const kit = buildHouseServicesKit(p);
                            if (!kit.length) return;
                            apply((q) => { q.servicePoints = [...(q.servicePoints ?? []), ...kit]; });
                          }}
                        >
                          + Add house services kit
                        </button>
                      </div>
                      {spLines.length > 0 ? (
                        <table className="arch-table">
                          <thead>
                            <tr>
                              <th>Service / fixture</th>
                              <th>Count</th>
                              <th>Quantity</th>
                              <th>Tags</th>
                              <th>Size / specification</th>
                            </tr>
                          </thead>
                          <tbody>
                            {spLines.map((line) => (
                              <tr key={line.type} data-service-takeoff-row={line.type}>
                                <td><strong>{line.label}</strong></td>
                                <td>{line.count}</td>
                                <td>{line.unit === "m" ? `${line.downpipeTotalM.toFixed(2)} m` : `${line.count} no.`}</td>
                                <td>{line.tags.join(", ")}</td>
                                <td>{line.sizeSpec}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <p className="arch-note">No service points placed yet. Click &quot;+ Add house services kit&quot; to place downpipes, garden taps, meter box, NBN, gas, hot water unit, and AC condenser.</p>
                      )}
                      {spChecks.length > 0 && (
                        <div data-testid="materials-service-checks" style={{ marginTop: "8px", padding: "8px 10px", borderRadius: "6px", background: "#fffbeb", border: "1px solid #d97706", fontSize: "12px" }}>
                          <strong style={{ color: "#92400e" }}>Services checks ({spChecks.length}):</strong>
                          <ul style={{ margin: "4px 0 0", paddingLeft: "18px" }}>
                            {spChecks.map((c) => <li key={c.id} style={{ color: c.severity === "error" ? "#991b1b" : "#92400e" }}>{c.message}</li>)}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })()}
                {/* S3: Derived finishes & linings from drawn rooms, walls, doors & roofs */}
                {(() => {
                  const derived = derivedBuildingQuantities(p);
                  if (!derived.length) return null;
                  return (
                    <div data-testid="derived-finishes-section" style={{ marginTop: "14px" }}>
                      <h3 style={{ margin: "0 0 6px" }}>Derived finishes &amp; linings</h3>
                      <table className="arch-table">
                        <thead>
                          <tr>
                            <th>Finish / lining</th>
                            <th>Derived quantity</th>
                            <th>Geometric basis</th>
                          </tr>
                        </thead>
                        <tbody>
                          {derived.map((row) => (
                            <tr key={row.id} data-derived-row={row.id}>
                              <td><strong>{row.label}</strong></td>
                              <td>{row.quantity.toFixed(2)} {row.unit}</td>
                              <td>{row.basis}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
                {/* S4: Structural footings/piers & roof trusses takeoff */}
                {(() => {
                  const stLines = structuralTakeoff(p);
                  const stChecks = checkStructuralElements(p);
                  return (
                    <div data-testid="structural-takeoff-section" style={{ marginTop: "14px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                        <h3 style={{ margin: 0 }}>Structural footings, piers &amp; roof trusses takeoff</h3>
                        <button
                          type="button"
                          className="pill"
                          onClick={() => {
                            const kit = buildStructuralKit(p);
                            if (!kit.footings.length && !kit.trusses.length) return;
                            apply((q) => {
                              if (kit.footings.length) q.footings = [...(q.footings ?? []), ...kit.footings];
                              if (kit.trusses.length) q.trusses = [...(q.trusses ?? []), ...kit.trusses];
                            });
                            setNotice(`Added ${kit.footings.length} footing(s)/pier(s) and ${kit.trusses.length} roof truss(es).`);
                          }}
                        >
                          + Generate footings &amp; trusses
                        </button>
                      </div>
                      {stLines.length > 0 ? (
                        <table className="arch-table">
                          <thead>
                            <tr>
                              <th>Structural element</th>
                              <th>Count</th>
                              <th>Length (m)</th>
                              <th>Volume (m³)</th>
                              <th>Specification</th>
                            </tr>
                          </thead>
                          <tbody>
                            {stLines.map((line) => (
                              <tr key={line.key} data-structural-row={line.key}>
                                <td><strong>{line.label}</strong></td>
                                <td>{line.count}</td>
                                <td>{line.lengthM.toFixed(2)} m</td>
                                <td>{line.volumeM3 > 0 ? `${line.volumeM3.toFixed(3)} m³` : "—"}</td>
                                <td>{line.spec}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <p className="arch-note">No footings/piers or roof trusses placed yet. Click &quot;+ Generate footings &amp; trusses&quot; to derive edge beams, pads/piers, and roof trusses.</p>
                      )}
                      {stChecks.length > 0 && (
                        <div data-testid="materials-structural-checks" style={{ marginTop: "8px", padding: "8px 10px", borderRadius: "6px", background: "#fffbeb", border: "1px solid #d97706", fontSize: "12px" }}>
                          <strong style={{ color: "#92400e" }}>Structural checks ({stChecks.length}):</strong>
                          <ul style={{ margin: "4px 0 0", paddingLeft: "18px" }}>
                            {stChecks.map((c) => <li key={c.id} style={{ color: "#92400e" }}>{c.message}</li>)}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            );
          })()}
          <section className="arch-assembly" aria-label="Assembly breakdown">
            <h3>Assembly breakdown</h3>
            <p className="arch-note">
              Each element lists its materials with the assumptions behind every quantity. Items
              marked unresolved are not invented: add the missing density, rate or contents to clear
              them.
            </p>
            <p className="arch-note" data-testid="quantity-origin-note">
              Quantity origin: every line here is model-derived from the authored design geometry. It
              was not measured on a source plan or entered by the assistant; those quantities are
              listed with their own origins under Takeoff. Origin is not approval: review happens in
              the material register (Components, Project material takeoff).
            </p>
            <p role="status" data-testid="register-status-summary">
              {(() => {
                const ifcCoverage = ifcViewerCoverageForDesign(p, register);
                if (ifcCoverage) {
                  return `${ifcCoverage.summary} · 0 unsynced duplicates`;
                }
                const counts = modelProvenanceSummary(
                  p,
                  register,
                  assemblies.elements.flatMap((element) => element.lines.map((line) => line.id)),
                );
                return `Register: ${counts["not-synced"]} not synced · ${counts["out-of-date"]} out of date · ${counts["review-pending"]} review pending · ${counts.reviewed} reviewed${counts["register-unavailable"] ? ` · ${counts["register-unavailable"]} status unavailable` : ""}`;
              })()}{" "}
              <button type="button" onClick={() => setRegisterNonce((n) => n + 1)}>
                Refresh register status
              </button>
            </p>
            <p role="status">
              {assemblies.elements.length} elements · {assemblies.lineCount} material lines ·{" "}
              {assemblies.unresolvedCount} unresolved
            </p>
            {assemblies.elements.map((element) => (
              <details key={element.elementId} className="arch-assembly-element">
                <summary>
                  {element.elementName} ({element.kind}) · {element.netAreaM2.toFixed(3)} m² net ·{" "}
                  {element.orderAreaM2.toFixed(3)} m² to order · {element.unresolvedCount} unresolved
                </summary>
                <ul>
                  {element.lines.map((line) => (
                    <li key={line.id}>
                      <strong>{line.material}</strong>
                      <div>
                        {line.thicknessMm === null ? "Thickness unspecified" : `${line.thicknessMm} mm`} ·{" "}
                        {line.netAreaM2.toFixed(3)} m² net · waste {line.wastePercent}% ·{" "}
                        {line.orderAreaM2.toFixed(3)} m² to order
                      </div>
                      <div>
                        Volume {line.materialVolumeM3?.toFixed(3) ?? "unspecified"} m³ · density{" "}
                        {line.densityKgM3 ?? "unspecified"} kg/m³ · weight{" "}
                        {line.weightKg?.toFixed(1) ?? "unspecified"} kg · rate {line.rate}
                      </div>
                      {line.areaBasis && (
                        <div data-testid="line-area-basis">
                          Area basis: sloped surface {line.areaBasis.slopedAreaM2.toFixed(3)} m² (the quantity) · plan
                          (projected) {line.areaBasis.projectedAreaM2.toFixed(3)} m² (not the quantity) · pitch{" "}
                          {line.areaBasis.minPitchDeg === null
                            ? "unspecified"
                            : line.areaBasis.minPitchDeg === line.areaBasis.maxPitchDeg
                              ? `${line.areaBasis.minPitchDeg}°`
                              : `${line.areaBasis.minPitchDeg}° to ${line.areaBasis.maxPitchDeg}°`}{" "}
                          · {line.areaBasis.faceCount} faces
                        </div>
                      )}
                      <div data-testid="line-origin">
                        {(() => {
                          const prov = modelLineProvenance(p, register, line.id);
                          const ifcCoverage = ifcViewerCoverageForDesign(p, register);
                          const statusText = ifcCoverage ? ifcCoverage.summary : registerStatusLabel(prov.status);
                          return `Origin: ${prov.originLabel} · ${statusText}`;
                        })()}
                      </div>
                      <ul aria-label="Assumptions">
                        {line.assumptions.map((text) => (
                          <li key={text}>{text}</li>
                        ))}
                      </ul>
                      {line.unresolved.length > 0 && (
                        <ul aria-label="Unresolved">
                          {line.unresolved.map((text) => (
                            <li key={text} className="arch-unresolved">
                              Unresolved: {text}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </section>
        </div>
      )}
      {panel === "site" && <SiteSurveyPanel project={p} onOpenChecks={() => useStudio.getState().setPane("review")} />}
      {panel === "ai" && <ArchitectAi project={p} levelId={levelId} onChange={commit} />}
      {panel === "sheets" && <ArchitectSheets project={p} onChange={commit} onError={setError} disabled={!ready || session.blocked} />}
      {panel === "bcf" && <BcfIssuesPanel project={p} selectedElementIds={selection} />}
      <div
        data-arch-jurisdiction-aid="true"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "8px 14px",
          padding: "10px 14px",
          borderTop: "1px solid var(--color-line, #d4cbb8)",
          background: "var(--color-paper, #f2ede3)",
          color: "var(--color-ink, #1c1812)",
        }}
      >
        <label className="arch-field" style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 0 }}>
          <span>Jurisdiction reference</span>
          <select
            aria-label="Architectural jurisdiction reference"
            value={jurisdiction}
            onChange={(e) => setJurisdiction(e.target.value === "NZ" ? "NZ" : "AU")}
          >
            <option value="AU">Australia (NCC 2022 Vol 1 &amp; Vol 2 / AS)</option>
            <option value="NZ">New Zealand (NZBC D1/E2/G4/G7/H1 / NZS)</option>
          </select>
        </label>
        <p className="arch-note" style={{ margin: 0, flex: "1 1 320px" }}>
          {jurisdiction === "AU"
            ? "Reference aid only (Australia) — this workspace does not check building-code compliance or replace statutory approval. Criteria: NCC 2022 Vol 1 & Vol 2 + Housing Provisions (Amendment 1 May 2025 & Amendment 2, Australia), AS 1428.1:2021 (Australia), AS ISO 19650.1/.2:2019 (Australia). Authority pathway: Local Council / Registered Building Surveyor / Private Certifier."
            : "Reference aid only (New Zealand) — this workspace does not check building-code compliance or replace statutory consent. Criteria: NZBC Clauses D1, E2/AS1 (4th Edition July 2025), G4, G7 & H1 (New Zealand), NZS 4121:2001 (New Zealand), NZS 4223 (New Zealand). Authority pathway (New Zealand): Territorial Authority / Building Consent Authority (BCA) Building Consent & LBP Design AoP record."}
        </p>
      </div>
      <ClashCheckPanel
        project={p}
        onSelectClash={(ids) => {
          setSelection(ids);
          setPanel("draw");
          const firstWall = p.walls.find((w) => ids.includes(w.id));
          if (firstWall) {
            setLevelId(firstWall.levelId);
            const cx = (firstWall.a[0] + firstWall.b[0]) / 2;
            const cy = (firstWall.a[1] + firstWall.b[1]) / 2;
            setViewBox([cx - 3500, cy - 2500, 7000, 5000]);
          }
        }}
      />
      <ArchitectCadExchange
        project={p}
        confirm={confirmDesign}
        onProjectChange={(next) => commit(next)}
        onError={setError}
        onImport={(result) => {
          if (commit(result.project, true, false, true)) {
            setLevelId(result.project.levels[0].id);
            setNotice(
              result.parametric
                ? "Parametric DXF restored with stable identities"
                : result.warnings.join(" "),
            );
            setSelected(null);
            setFitToken((n) => n + 1);
          }
        }}
      />
      {templatesOpen && (
        <StarterTemplatesModal
          projectId={p.id}
          existingDesign={p}
          onClose={() => setTemplatesOpen(false)}
          onInsert={(design, label, mode, offset) => {
            setTemplatesOpen(false);
            void (async () => {
              const finish = (q: ArchitectProject, notice: string) => {
                if (commit(q, true, false, mode === "replace")) {
                  setLevelId(q.levels.find((lv) => lv.id === levelId)?.id ?? q.levels[0].id);
                  setSelected(null);
                  resetDrawing();
                  setNotice(notice);
                  setFitToken((n) => n + 1);
                }
              };
              if (mode === "add" && !designIsEmpty(p)) {
                const res = addTemplateToDesign(p, { ...design, id: p.id }, offset);
                finish(
                  res.design,
                  `Added template "${label}" beside your design (${res.added} objects${res.newLevels ? `, ${res.newLevels} new level${res.newLevels === 1 ? "" : "s"}` : ""}). Nothing already drawn was changed — 1 undo step removes only the template.`,
                );
                return;
              }
              if (!designIsEmpty(p)) {
                const ok = await confirmDesign(
                  `Replace the whole current design (${p.walls.length} walls, ${p.openings.length} openings, ${p.slabs.length} slabs, ${p.roofs.length} roofs) with the template "${label}"? Undo brings it back.`,
                );
                if (!ok) return;
              }
              const q = { ...design, id: p.id };
              finish(
                q,
                `Inserted template "${label}" (${q.walls.length} walls, ${q.openings.length} openings${(q.servicePoints?.length ?? 0) > 0 ? `, ${q.servicePoints!.length} services` : ""}) — 1 undo step.`,
              );
            })();
          }}
        />
      )}
    </section>
  );
}

function GuardedToolbarNumberInput({
  value,
  onCommit,
  guard,
  min,
  max,
  step = 1,
  width = "8ch",
  ariaLabel,
  testId,
  errorTestId,
}: {
  value: number;
  onCommit: (next: number) => void;
  guard: NumericGuardOptions;
  min?: number;
  max?: number;
  step?: number;
  width?: string;
  ariaLabel?: string;
  testId?: string;
  errorTestId?: string;
}) {
  const alertId = useId();
  const [text, setText] = useState(() => String(value));
  const [fieldError, setFieldError] = useState<string | null>(null);
  useEffect(() => {
    setText(String(value));
    setFieldError(null);
  }, [value]);
  return (
    <>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        style={{ width }}
        aria-label={ariaLabel}
        data-testid={testId}
        value={text}
        aria-invalid={fieldError ? true : undefined}
        aria-describedby={fieldError ? alertId : undefined}
        onChange={(e) => {
          const raw = e.target.value;
          setText(raw);
          setFieldError(null);
          const check = guardNumericInput(raw, guard);
          if (check.ok) onCommit(check.value);
        }}
        onBlur={(e) => {
          const check = guardNumericInput(e.currentTarget.value, guard);
          if (!check.ok) {
            setFieldError(check.error);
            setText(String(value));
            return;
          }
          setFieldError(null);
          setText(String(check.value));
          if (check.value !== value) onCommit(check.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />
      {fieldError && (
        <span id={alertId} role="alert" data-testid={errorTestId} style={{ display: "block", color: "#991b1b", fontSize: "12px" }}>
          {fieldError}
        </span>
      )}
    </>
  );
}
