import { safeErrorText } from "../lib/credentialShapes";
import { McpConnectionButton } from './McpConnectionButton';
import { VideoCallHeaderButton } from './videoCall/VideoCallStudioModal';
import { startNativeMcpHttpBridge } from './assistant/mcpHttpBridge';
import { createHydrationPaneGuard } from './hydrationNavigation';
import { PrintedScaleAction } from './PrintedScaleAction';
import { isRasterConvertedDocument } from "./formats/rasterPlanToPdf";
import { measureNotice } from "./measureNotice";
import { showScaleCard } from "./scaleCardLink";
import { measuringBlockedReason } from "./measureGate";
import { CadViewScaleAction } from './CadViewScaleAction';
import { CadEngineQuantities } from './CadEngineQuantities';
import { EvidenceHighlightNotice } from './CadSheetProvider';
import { CLOSE_SETTINGS_EVENT } from "./railLayout";
import { WorkspaceRails } from "./WorkspaceRails";
import { WorkflowNavigation } from "./WorkflowNavigation";
import { WorkspaceDialog } from "./WorkspaceDialog";
import { DrawingRevisionImport, DrawingRevisionCaption } from "./DrawingRevisionImport";
import type { PdfRevisionRequest } from "./pdfRevision.ts";
import { AdjustableTopRow } from "./AdjustableTopRow";
import { LoopletMark } from "./LoopletMark";
import { useAnyBusy, useReportBusy } from "./busyIndicator";
import { SourceComponentsProvider, SourceComponentsList, SourceComponentsInspector, useSourceComponents } from "./SourceComponents";
import { SourceModelPartsProvider } from "./SourceModelPartsContext.tsx";
import { CapabilitiesChecklist } from "./CapabilitiesChecklist";
import { SettingsRail, AccountButton, type SettingsSection } from "./SettingsRail";
import "./workspacePanels.css";
import "./surfaceContrast.css";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { summarizeProfessionalCoverage, type ProfessionalCoverageSummary } from "./professionalCoverageSummary";
import { AlertTriangle, ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronDown, ChevronRight, ChevronUp, Download, ExternalLink, FileUp, FolderOpen, HelpCircle, Info, Menu, Pencil, Ruler, ScanLine, Search, X } from "lucide-react";
import { useReadOnlyWindow } from "./persistence/readOnlyWindow";
import { HOUSE } from "./geometry";
import { IsoCanvas, PlanCanvas } from "./IsoCanvas";
import { detectHost, importIfcModelFile, importPlanFiles, pickAndImportPlans, PlanImportCancelledError, splitIfcPlanFiles } from "./engine";
import { inspectPlanBytes, isRevitFileName, RVT_MIGRATION_NOTE } from "./documents";
import { useStudio, type Pane } from "./store";
import { hasPendingQuoteTraceTo3d, subscribeQuoteTraceTo3d } from "./pricing/revisionQuoteDiff.ts";
import { EmptyStateActionCards, GettingStarted } from "./GettingStarted";
import { NextSteps } from "./NextStepsCard";
import { currentUnitSystem, formatLength, useUnitSystem } from "./units";
import { installPageKeyScroll } from "./pageKeyScroll";
import { getImportState, importStatusText, setImportState, useImportState } from "./importProgress";
import { readLastPane, writeLastPane } from "./lastPane";
import { requestWorksheet, INDUSTRY_WORKSHEETS } from "./industries/industryChoice";
import { TRADE_DEFINITIONS, readSelectedTrade, subscribeSelectedTrade, writeSelectedTrade, type TradeId } from "./industries/tradeFilter";
import { EVIDENCE_LAYERS_HINT, GLOSSARY, MODEL_VIEWS_HINT } from "./glossary";
import { initialDesignMode, readDesignMode, writeDesignMode } from "./designMode";
import { isAuthoredDesignExportName } from "./authoredExport";
import { displayProjectName, projectNameLabel } from "./projectIdentity";
import { headerSaveState, saveChipFocusProps, SaveChipDetails } from "./saveChip";
import { currentBomIssues, REVIEWER_NEEDED_TO_ACCEPT } from "./bomCurrentIssues";
import "./saveChip.css";
import { useModuleSaveFailures } from "./persistence/moduleSaveStatus";
import { ExportLogPanel } from "./ExportLogPanel";
import { ModelCheckPanel, type ModelCheckOtherIssueCounts } from "./ModelCheckPanel";
import { logExport } from "./exportLogBrowser";
import { CommandPalette } from "./CommandPalette";
import { landingPane, loadRolePreset } from "./rolePreset";
import { isPaletteShortcut } from "./paletteCommands";
import { handleStudioKeyDown, isPlanCanvasFocused, isSingleCharShortcutEvent, shouldIgnoreShortcuts } from "./shortcuts";
import { WorkspaceDiagnostics } from "./WorkspaceDiagnostics.tsx";
import { BillableHoursWidget } from "./billing/BillableHoursWidget";
import { ProjectPlanSwitcher } from "./ProjectPlanSwitcher";
import { ProjectLibrary } from "./ProjectLibrary";
import { ProjectBackups } from "./ProjectBackups";
import { loadArchitectFromIdb, migrateAllLegacyArchitectKeysToIdb } from "./architect/architectIdb";
import { guardNumericInput } from "./numericInputGuard";
import { ProjectDetails } from "./ProjectDetails";
import { SourceDrawingRegister } from "./SourceDrawingRegister";
import { SupportingDocumentRegister } from "./SupportingDocumentRegister";
import { ProjectRecoveryNotice, ProjectSaveFailure } from "./ProjectRecoveryNotice";
import { SheetManager } from "./SheetManager";
import { ResizableMeasurePlan, ResizablePlan } from "./SheetsResize";
import { useSheetLifecycle } from "./useSheetLifecycle.ts";
import { bomLineKey } from "./pricing/bomPricing";
import { sheetDisplayName } from "./sourceSheetTitles";
import type { PriceBookSession } from "./pricing/priceBooks";
import { readIndustryDraftLibrary } from "./industries/draftStorage.ts";
import { electricalFormSchema, evaluateElectricalForm } from "./industries/electrical/electricalForm.ts";
import { buildElectricalSummary, localElectricalSummaryDate } from "./industries/electrical/electricalSummary.ts";
import { QS_HIGHLIGHT_EVENT, qsHighlightRequestSchema } from "./industries/quantity-surveying/qsEntityHighlight";
import { QsMeasuredGeometryScope } from "./industries/quantity-surveying/QsMeasuredGeometryScope";
import { qsMeasuredGeometry } from "./industries/quantity-surveying/qsMeasuredGeometry";
import { SourceAreaEditor } from "./SourceAreaEditor";
import { measureSourceArea, measureSourcePerimeter } from "./sourceAreaMeasurement";
import { listTakeoffMeasurements } from "./takeoffItems.ts";
import { MarkupAreaBasis } from "./takeoffAreaBasis.ts";
import { drawingTakeoffOffers } from "./pricing/drawingTakeoff.ts";
import { MarkupQuantity, markupQuantityMeasurements } from "./MarkupQuantity.tsx";
import { invalidateModelViews, markModelShown } from "./modelViewSnapshot";
import type { EngineeringDisciplineId } from "./engineering/EngineeringStudio3D";
import {
  DEMO_TOUR_ACTION_EVENT,
  OPEN_TAKEOFF_PACK_EVENT,
  dispatchDemoTourAction,
  dispatchOpenTakeoffPack,
  isEngineerDemoMode,
  isUploadDisabled,
  type DemoTourAction,
} from "./demo/engineerDemoMode";
import "./demo/engineerDemo.css";
import { useCadViewFor } from "./useCadView";
import { SourceTakeoffPanel } from "./SourceTakeoffPanel";
import { ConnectionTrialPanel, OpenConnectionTrial } from "./ConnectionTrialPanel";
import { ProjectMaterialsPanel } from "./ProjectMaterialsPanel";
import { assistantReviewForProject, useLiveAssistant } from "./liveAssistantState";
import { isProjectActivityBusy, PROJECT_ACTIVITY_BUSY_MESSAGE, useProjectActivity } from "./projectActivity.ts";
import { CONNECTION_SOURCE } from "./construction/connectionTrial";
import { ALTITUDE_SHA } from "./construction/altitudeTakeoff";
import { CalibrationPanel, checkKnownDistance } from "./CalibrationPanel";
import { calibrationLineageForSheet } from "./calibrationRevision.ts";
import type { CalibrationLineage } from "./calibrationRevision.ts";
import { DocumentPreview, SourcePageRotationContext } from "./DocumentPreview";
import { SheetBookmarks } from "./SourceSheetBookmarks";
import { PhotoEvidencePanel } from "./PhotoEvidencePanel";
import { SpecificationPanel } from "./SpecificationPanel";
import { constructionRunQuantity } from "./construction/runQuantity";
import { TraceEditorPanel, type TraceEditMode, type TraceMergeEndpoint } from "./TraceEditorPanel";
import { getQuoteReadiness } from "./quoteReadiness";
import type { CalibrationInputUnit } from "./calibration";
import type { GateRecord } from "./domain";
import type { EditableFenceRun, PlacedGate } from "./tracing";
import { BomPanel, type BomEvidenceRef, type BomTransportStatus } from "./BomPanel";
import { compileBomRequest } from "./bomCompiler";
import type { BomIssue, BomRecipeSet, BomBuildRequest } from "./bomContract";
import { acceptRecipeAssumption, changeRecipeBayLayout, createCandidateFencingRecipeSet, reopenRecipeAssumption } from "./fencingRecipes";
import { createTauriBomAdapter } from "./bomTauriAdapter";
import { runBomTransport, sameBomSourceBinding } from "./bomTransport";
import { loadFencingRecipeSet, saveFencingRecipeSet } from "./fencingRecipePersistence";
import { storeFailureText } from "../lib/storageFailure";
// [PROVENANCE] Header "New" button: starts a genuinely empty project.
import { resolveTabs, switchProject } from "./assistant/projectSwitch";
import { closeTab, emptyRegistry, nextTabAfterClose, openTab, readRegistry, readTabs, writeTabs } from "./projectRegistry";
import { PROJECT_LIBRARY_CHANGED } from "./projectArchive";
import { XRayGuidedTour } from "./tour/XRayGuidedTour";
import { useGuidedTour } from "./tour/tourState";
import { installUniversalFileDrop } from "./universalFileDrop";
import { saveFencingJob } from "./persistence";
import { LineworkStatus } from "./LineworkStatus";
import { selectionIds } from "./store";
import { POLAR_STEPS } from "./linework.ts";
import { isShapeTool, SHAPE_CLICKS } from "./shapes.ts";
import { activePlanForCurrentProject } from "./activePlanScope.ts";
import { defaultModelPaneMode, type ModelPaneMode } from "./modelPaneMode.ts";
import { setActivePrivacyProjectId } from "./aiPrivacy";
import {
  DEMO_FOLDER_GATE_COPY,
  DEMO_FOLDER_ISOLATION_NOTE,
  DEMO_REFERENCE_MODELS,
  readDemoFolderDismissed,
  writeDemoFolderDismissed,
} from "./demoFolder";

const PANE_HISTORY_LABELS: Record<Pane, string> = {
  overview: "Project overview",
  sheets: "Drawings",
  measure: "Takeoff > Measure",
  components: "Takeoff > Quantities",
  sketch: "Design",
  model: "Visualise > 3D viewer",
  render: "Visualise > Renders",
  cost: "Estimate",
  review: "Checks > Review",
  proof: "Checks > Evidence",
};

const ArchitectWorkspace = lazy(() => import("./architect/ArchitectWorkspace").then((m) => ({ default: m.ArchitectWorkspace })));
const SourceBuildingViewer = lazy(() => import("./SourceBuildingViewer").then((m) => ({ default: m.SourceBuildingViewer })));
const SourceModelViewer = lazy(() => import("./SourceModelViewer").then((m) => ({ default: m.SourceModelViewer })));
const EngineeringStudio3D = lazy(() => import("./engineering/EngineeringStudio3D").then((m) => ({ default: m.EngineeringStudio3D })));
const RenderStudio = lazy(() => import("./RenderStudio").then((m) => ({ default: m.RenderStudio })));
const PriceBookPanel = lazy(() => import("./pricing/PriceBookPanel").then((m) => ({ default: m.PriceBookPanel })));
const IndustryDraftWorkbench = lazy(() => import("./industries/IndustryDraftWorkbench").then((m) => ({ default: m.IndustryDraftWorkbench })));
const UniversalModelImportPanel = lazy(() => import("./formats/UniversalModelImportPanel").then((m) => ({ default: m.UniversalModelImportPanel })));
const EngineerDemoTour = lazy(() => import("./demo/EngineerDemoTour").then((m) => ({ default: m.EngineerDemoTour })));
const EngineerTakeoffPackDrawer = lazy(() => import("./demo/EngineerTakeoffPackDrawer").then((m) => ({ default: m.EngineerTakeoffPackDrawer })));
const TakeoffItemsPanel = lazy(() => import("./TakeoffItemsPanel").then((m) => ({ default: m.TakeoffItemsPanel })));
const QsMeasuredGeometryPreview = lazy(() =>
  import("./industries/quantity-surveying/QsMeasuredGeometryPreview").then((m) => ({ default: m.QsMeasuredGeometryPreview })),
);

function LazyPaneFallback({ label = "Loading workspace…" }: { label?: string }) {
  return <div className="workbench-loading" role="status">{label}</div>;
}

const PANES: { id: Pane; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "sheets", label: "Sheets" },
  { id: "measure", label: "Measure" },
  { id: "sketch", label: "Sketch" },
  { id: "components", label: "Components" },
  { id: "model", label: "Model" },
  { id: "render", label: "Render" },
  { id: "review", label: "Review" },
  { id: "cost", label: "Cost" },
  { id: "proof", label: "Proof" },
];

export function Studio() {
  const pane = useStudio(s => s.pane);
  useEffect(() => startNativeMcpHttpBridge(), []);
  return <WorkspaceRails pane={pane}><SourceComponentsProvider><SourceModelPartsProvider><StudioContent /></SourceModelPartsProvider></SourceComponentsProvider></WorkspaceRails>;
}

/** Keep keyboard focus in the studio when an open disclosure is dismissed. */
function useStudioMenu<T extends HTMLElement>() {
  const root = useRef<T>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    window.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      window.removeEventListener("keydown", escape, true);
    };
  }, [open]);
  return { root, trigger, open, setOpen };
}

function StudioContent() {
  const s = useStudio();
  // B-02: module records of the open project whose last write did not land; the save chip names them instead of saying "Saved".
  const moduleSaveFailures = useModuleSaveFailures(s.job.id);
  const projectActivityBusy = useProjectActivity(state => state.activeActivities > 0 || state.switching);
  const hydrating = (!s.persistenceHydrated && s.hydrationStatus !== "error") || s.hydrationStatus === "loading";
  const busy = useAnyBusy() || projectActivityBusy || hydrating;
  const tourOpen = useGuidedTour((t) => t.open);
  const openTour = useGuidedTour((t) => t.openTour);
  const closeTour = useGuidedTour((t) => t.closeTour);
  const [selectedTrade, setSelectedTrade] = useState<TradeId>(() => readSelectedTrade());
  const [headerTabs, setHeaderTabs] = useState<string[]>([]);
  const [headerRegistry, setHeaderRegistry] = useState(() => {
    try {
      return typeof localStorage === "undefined" ? emptyRegistry() : readRegistry(localStorage);
    } catch {
      return emptyRegistry();
    }
  });
  const [tabLibraryVersion, setTabLibraryVersion] = useState(0);
  const [switchingTab, setSwitchingTab] = useState(false);
  useEffect(() => {
    setSelectedTrade(readSelectedTrade());
    return subscribeSelectedTrade((next) => setSelectedTrade(next));
  }, []);
  useEffect(() => {
    const bump = () => setTabLibraryVersion((v) => v + 1);
    window.addEventListener(PROJECT_LIBRARY_CHANGED, bump);
    window.addEventListener("xray:project-tabs-changed", bump);
    window.addEventListener("storage", bump);
    return () => {
      window.removeEventListener(PROJECT_LIBRARY_CHANGED, bump);
      window.removeEventListener("xray:project-tabs-changed", bump);
      window.removeEventListener("storage", bump);
    };
  }, []);
  useEffect(() => {
    if (typeof localStorage === "undefined") return;
    try {
      const storedRegistry = readRegistry(localStorage);
      const storedTabs = readTabs(localStorage);
      const kept = resolveTabs(storedTabs, storedRegistry, { id: s.job.id, name: s.job.name }).map((t) => t.id);
      const ensured = kept.includes(s.job.id) ? kept : openTab(kept, s.job.id);
      setHeaderRegistry(storedRegistry);
      setHeaderTabs(ensured.length === storedTabs.length && ensured.every((id, i) => storedTabs[i] === id) ? storedTabs : writeTabs(localStorage, ensured));
    } catch {
      // Storage blocked; keep single active tab in memory
    }
  }, [s.job.id, s.job.name, tabLibraryVersion]);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [renameOnOpen, setRenameOnOpen] = useState(false);
  const { root: header, trigger: menuTrigger, open: phoneMenuOpen, setOpen: setPhoneMenuOpen } = useStudioMenu<HTMLElement>();
  const [modelRibbon, setModelRibbon] = useState<HTMLDivElement | null>(null);
  const [demoFolderOpen, setDemoFolderOpen] = useState(false);
  const [demoFolderDismissed, setDemoFolderDismissed] = useState<boolean>(() =>
    readDemoFolderDismissed(typeof localStorage === "undefined" ? null : localStorage),
  );
  const readOnlyWindow = useReadOnlyWindow();
  // Leaving Visualise returns focus cleanly to the active real project tab.
  useEffect(() => {
    if (demoFolderOpen && s.pane !== "model" && !isEngineerDemoMode()) {
      setDemoFolderOpen(false);
    }
  }, [demoFolderOpen, s.pane]);
  // Keep per-project AI-off enforcement bound to the active hydrated project.
  useEffect(() => {
    if (s.persistenceHydrated) setActivePrivacyProjectId(s.job.id);
  }, [s.persistenceHydrated, s.job.id]);
  // Mirror active theme skin onto <html> so portaled panels (Live Assistant, dialogs) share softened dark mode.
  useEffect(() => {
    document.documentElement.dataset.skin = s.skin;
    return () => {
      delete document.documentElement.dataset.skin;
    };
  }, [s.skin]);
  // U-13: the page never scrolls, the main panel does, so page keys with nothing focused go to it.
  useEffect(() => installPageKeyScroll(document, () => document.querySelector(".workspace-central-content")), []);
  useEffect(() => installUniversalFileDrop(), []);
  // The screen the person was on is remembered per project, so reopening the app lands there and not on Drawings.
  // The first run after loading only lets the opening screen be chosen (below); every later change of screen is remembered.
  const paneOpened = useRef(false);
  useEffect(() => {
    if (s.hydrationStatus !== "ready") return;
    if (!paneOpened.current) { paneOpened.current = true; return; }
    writeLastPane(window.localStorage, s.job.id, s.pane);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.hydrationStatus, s.pane, s.job.id]);
  // Workspace Back / Forward navigation history across panes (Alt+Left / Alt+Right).
  const [navHistory, setNavHistory] = useState<{ stack: Pane[]; index: number }>(() => ({
    stack: [s.pane],
    index: 0,
  }));
  const navigatingHistoryRef = useRef(false);
  useEffect(() => {
    if (navigatingHistoryRef.current) {
      navigatingHistoryRef.current = false;
      return;
    }
    setNavHistory((prev) => {
      if (prev.stack[prev.index] === s.pane) return prev;
      const truncated = prev.stack.slice(0, prev.index + 1);
      const nextStack = [...truncated, s.pane].slice(-40);
      return { stack: nextStack, index: nextStack.length - 1 };
    });
  }, [s.pane]);
  const canGoBack = navHistory.index > 0;
  const canGoForward = navHistory.index < navHistory.stack.length - 1;
  const prevPaneLabel = canGoBack ? PANE_HISTORY_LABELS[navHistory.stack[navHistory.index - 1]!] : null;
  const nextPaneLabel = canGoForward ? PANE_HISTORY_LABELS[navHistory.stack[navHistory.index + 1]!] : null;
  const goBackPane = () => {
    if (!canGoBack) return;
    const targetPane = navHistory.stack[navHistory.index - 1]!;
    navigatingHistoryRef.current = true;
    setNavHistory((prev) => ({ ...prev, index: Math.max(0, prev.index - 1) }));
    s.setPane(targetPane);
  };
  const goForwardPane = () => {
    if (!canGoForward) return;
    const targetPane = navHistory.stack[navHistory.index + 1]!;
    navigatingHistoryRef.current = true;
    setNavHistory((prev) => ({ ...prev, index: Math.min(prev.stack.length - 1, prev.index + 1) }));
    s.setPane(targetPane);
  };
  useEffect(() => {
    const onAltNav = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (event.key === "ArrowLeft" && canGoBack) {
        event.preventDefault();
        goBackPane();
      } else if (event.key === "ArrowRight" && canGoForward) {
        event.preventDefault();
        goForwardPane();
      }
    };
    window.addEventListener("keydown", onAltNav);
    return () => window.removeEventListener("keydown", onAltNav);
  });
  // Other screens (the Takeoff and Sketch notices) open the Project dialog, which is where the source drawing register is.
  useEffect(() => {
    const open = () => setProjectMenuOpen(true);
    window.addEventListener("xray:open-project-menu", open);
    return () => window.removeEventListener("xray:open-project-menu", open);
  }, []);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [creatingProject, setCreatingProject] = useState(false);
  const [projectTabError, setProjectTabError] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  useEffect(() => {
    const close = () => setSettingsOpen(false);
    window.addEventListener(CLOSE_SETTINGS_EVENT, close);
    return () => window.removeEventListener(CLOSE_SETTINGS_EVENT, close);
  }, []);
  useEffect(() => {
    if (settingsOpen) {
      useStudio.setState({ rightCollapsed: false });
      useLiveAssistant.setState({ open: false });
    }
  }, [settingsOpen]);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("Appearance");
  useEffect(() => {
    const inspect = () => setSettingsOpen(false);
    window.addEventListener("xray:inspect-component", inspect);
    return () => window.removeEventListener("xray:inspect-component", inspect);
  }, []);
  const activeDocument = s.job.documents.find((document) => document.id === s.job.activeDocumentId && document.source !== "sample");
  const pageCount = activeDocument?.pageCount ?? 1;
  const { value: sheetOrganisation } = useSheetLifecycle(s.job.id, activeDocument);
  const navigationSheets = sheetOrganisation ? sheetOrganisation.pages.filter(page => !page.archived)
    : Array.from({ length: pageCount }, (_, pageIndex) => ({ pageIndex, name: activeDocument ? `Sheet ${pageIndex + 1}` : "No source plan" }));
  const archivedSheetCount = sheetOrganisation?.pages.filter(page => page.archived).length ?? 0;
  const sourceTakeoffActive = s.pane === "components" && (activeDocument?.sha256 === ALTITUDE_SHA || activeDocument?.sha256 === CONNECTION_SOURCE.sha256);
  const scopedPlan = activePlanForCurrentProject(s);
  useEffect(() => {
    invalidateModelViews(s.job.id, scopedPlan?.documentId, scopedPlan?.sha256);
    void loadArchitectFromIdb(s.job.id).catch(() => undefined);
  }, [s.job.id, scopedPlan?.documentId, scopedPlan?.sha256]);

  useEffect(() => {
    void migrateAllLegacyArchitectKeysToIdb().then(() => {
      void loadArchitectFromIdb(useStudio.getState().job.id).catch(() => undefined);
    });
  }, []);

  useEffect(() => {
    const paneGuard = createHydrationPaneGuard(
      () => useStudio.getState().pane,
      (listener) => useStudio.subscribe((state) => listener(state.pane)),
    );
    void s.hydratePersistence().then(() => {
      paneGuard.dispose();
      const qs = new URLSearchParams(window.location.search);
      const paneParam = qs.get("pane");
      const discParam = qs.get("discipline");
      const buildingParam = qs.get("building");
      const jurParam = qs.get("jurisdiction")?.toUpperCase();
      const subParam = qs.get("sub")?.toUpperCase();
      const wsParam = qs.get("worksheet");
      const designParam = qs.get("design");

      const validDisciplines: ReadonlyArray<EngineeringDisciplineId> = [
        "highrise",
        "roofs",
        "structural",
        "geospatial",
        "civil",
        "corridor",
        "cam",
        "commercial",
      ];
      const matchedDiscipline = validDisciplines.find((d) => d === discParam);
      const matchedJurisdiction: "AU" | "NZ" | undefined =
        jurParam === "NZ" ? "NZ" : jurParam === "AU" ? "AU" : undefined;
      const matchedSub: "J" | "W" | "O" | undefined =
        subParam === "J" || subParam === "W" || subParam === "O" ? subParam : undefined;

      if (buildingParam && ["crown-wharf", "caroline", "ruffles"].includes(buildingParam)) {
        setDemoFolderDismissed(false);
        setDemoFolderOpen(true);
        setBuildingLaunch((prev) => ({
          buildingId: buildingParam,
          jurisdiction: matchedJurisdiction,
          seq: (prev?.seq ?? 0) + 1,
        }));
        s.setPane("model");
        return;
      }

      if (matchedDiscipline) {
        setDemoFolderDismissed(false);
        setDemoFolderOpen(true);
        setEngineeringLaunch((prev) => ({
          discipline: matchedDiscipline,
          jurisdiction: matchedJurisdiction,
          commercialSub: matchedSub,
          seq: (prev?.seq ?? 0) + 1,
        }));
        s.setPane("model");
        return;
      }

      if (wsParam) {
        const matchedWs = INDUSTRY_WORKSHEETS.find((w) => w.id === wsParam);
        if (matchedWs) {
          requestWorksheet(matchedWs.id, window.localStorage, window);
          s.setPane("cost");
          return;
        }
      }

      if (designParam === "architect" || designParam === "source") {
        writeDesignMode(window.localStorage, useStudio.getState().job.id, designParam);
        s.setPane("sketch");
        return;
      }

      const validPane = PANES.find((p) => p.id === paneParam)?.id;
      if (qs.get("tour") === "takeoffs") {
        setTakeoffPackState({ open: true, jurisdiction: matchedJurisdiction ?? "AU" });
      }
      if (validPane) {
        s.setPane(validPane);
      } else if (!paneParam && !paneGuard.userNavigated()) {
        // Where the app opens: an explicit link first, then the screen the person was last on in this project, then demo showcase (first visit) / role preset / Drawings.
        const last = readLastPane(window.localStorage, useStudio.getState().job.id);
        if (last) { if (last !== useStudio.getState().pane) s.setPane(last); }
        else if (isEngineerDemoMode()) {
          setEngineeringLaunch((prev) => ({
            discipline: "highrise",
            jurisdiction: matchedJurisdiction ?? "AU",
            seq: (prev?.seq ?? 0) + 1,
          }));
          s.setPane("model");
          return;
        } else { const preset = loadRolePreset(); if (preset !== "everyone") s.setPane(landingPane(preset)); }
      }
    }).finally(() => {
      paneGuard.dispose();
    });
    return () => { paneGuard.dispose(); };
  }, [s.hydratePersistence, s.setPane]);

  // #35, #36: Trigger open-plan, starter-templates, and prepared sample hubs/commands cleanly across panes.
  useEffect(() => {
    const runWhenReady = (selector: string, onFound: (el: HTMLElement) => void, attemptsLeft = 40) => {
      const el = document.querySelector<HTMLElement>(selector);
      if (el) { onFound(el); return; }
      if (attemptsLeft > 0) window.setTimeout(() => runWhenReady(selector, onFound, attemptsLeft - 1), 50);
    };
    const onTriggerOpenPlan = () => { void openPlan(); };
    const onOpenStarterTemplates = (ev: Event) => {
      const templateId = (ev as CustomEvent<{ templateId?: string | null }>).detail?.templateId ?? null;
      useStudio.getState().setPane("sketch");
      window.dispatchEvent(new CustomEvent("xray:open-architect-workspace"));
      runWhenReady('[data-testid="open-templates-btn"]', (btn) => {
        if (!(btn as HTMLButtonElement).disabled) btn.click();
        if (templateId) {
          runWhenReady(`[data-template-option="${CSS.escape(templateId)}"]`, (opt) => opt.click(), 20);
        }
      });
    };
    const onOpenPreparedSample = () => {
      openDemoFolder({ view: "building" });
    };
    const onPopState = () => {
      setPaletteOpen(false);
      setProjectMenuOpen(false);
      setNewProjectOpen(false);
      setProjectTabError("");
      setSettingsOpen(false);
    };
    window.addEventListener("xray:trigger-open-plan", onTriggerOpenPlan);
    window.addEventListener("xray:open-starter-templates", onOpenStarterTemplates);
    window.addEventListener("xray:open-prepared-sample", onOpenPreparedSample);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("xray:trigger-open-plan", onTriggerOpenPlan);
      window.removeEventListener("xray:open-starter-templates", onOpenStarterTemplates);
      window.removeEventListener("xray:open-prepared-sample", onOpenPreparedSample);
      window.removeEventListener("popstate", onPopState);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global keyboard shortcuts for tool switching and navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (s.persistenceRecoveryBlocked) return;
      const openDialog = Boolean(document.querySelector('dialog[open], [role="dialog"], [aria-modal="true"]'));
      // Ctrl+K (Cmd+K) opens the command list from anywhere, including while typing; it is not a drawing shortcut.
      if (isPaletteShortcut(e) && !document.pointerLockElement && !openDialog) { e.preventDefault(); setPaletteOpen(true); return; }
      if (e.key === "Escape" && !openDialog) {
        const activeImport = getImportState();
        if (activeImport?.phase === "working") {
          e.preventDefault();
          activeImport.stop();
          return;
        }
        if (s.calibrationCapture) {
          e.preventDefault();
          s.cancelCalibrationCapture();
          return;
        }
      }
      if (document.pointerLockElement || openDialog || shouldIgnoreShortcuts(document.activeElement)) {
        return;
      }
      // #220: Never fire single-letter or digit shortcuts when typing outside the plan canvas (for example on the page body or a panel).
      if (isSingleCharShortcutEvent(e) && !isPlanCanvasFocused(document.activeElement)) {
        return;
      }
      handleStudioKeyDown(
        e,
        {
          setPane: s.setPane,
          setTool: s.setTool,
          projectId: s.job.id,
          toggleSnapping: (projectId) => s.toggleSnapping(projectId),
          cycleAngleLock: s.cycleAngleLock,
          clearPending: s.clearPending,
          commitPending: s.commitPending,
          pendingLength: s.pending.length,
          // Undo, redo and Delete act on drawn measurements, so only where they are drawn and edited.
          ...(s.pane === "measure" || s.pane === "sketch"
            ? {
                undo: s.undoTrace,
                redo: s.redoTrace,
                undoLastPoint: s.undoLastPoint,
                deleteSelection: s.removeSelection,
                hasSelection: selectionIds(s).length > 0,
              }
            : {}),
          clearSelection: s.clearSelection,
          suppressShapeKeys: s.pane === "model",
          measuringBlocked: measuringBlockedReason(s.currentCalibration.locked, calibrationLineageForSheet(s.job, s.sheet).measurementIssue),
        },
        PANES
      );
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [s]);

  // Reset vertical scroll position on pane switches so Takeoff/Checks never open partway down.
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    const main = document.querySelector<HTMLElement>(".studio-main");
    if (main) main.scrollTop = 0;
  }, [s.pane]);

  const [engineeringLaunch, setEngineeringLaunch] = useState<{
    discipline: EngineeringDisciplineId;
    jurisdiction?: "AU" | "NZ";
    commercialSub?: "J" | "W" | "O";
    seq: number;
  } | null>(null);
  const [buildingLaunch, setBuildingLaunch] = useState<{
    buildingId: string;
    jurisdiction?: "AU" | "NZ";
    seq: number;
  } | null>(null);
  const [takeoffPackState, setTakeoffPackState] = useState<{
    open: boolean;
    jurisdiction: "AU" | "NZ";
    section?: string;
  }>({ open: false, jurisdiction: "AU" });
  useEffect(() => {
    const onOpenEngineering3D = (ev: Event) => {
      const detail = (ev as CustomEvent<{ discipline?: EngineeringDisciplineId }>).detail;
      const discipline = detail?.discipline ?? "roofs";
      setSettingsOpen(false);
      setDemoFolderDismissed(false);
      setDemoFolderOpen(true);
      setEngineeringLaunch((prev) => ({ discipline, seq: (prev?.seq ?? 0) + 1 }));
      useStudio.getState().setPane("model");
    };
    const onOpenSourceBuilding = (ev: Event) => {
      const detail = (ev as CustomEvent<{ buildingId?: string; jurisdiction?: "AU" | "NZ" }>).detail;
      const buildingId = detail?.buildingId ?? "crown-wharf";
      setSettingsOpen(false);
      setDemoFolderDismissed(false);
      setDemoFolderOpen(true);
      setBuildingLaunch((prev) => ({
        buildingId,
        jurisdiction: detail?.jurisdiction,
        seq: (prev?.seq ?? 0) + 1,
      }));
      useStudio.getState().setPane("model");
    };
    const onOpenTakeoffPack = (ev: Event) => {
      const detail = (ev as CustomEvent<{ jurisdiction?: "AU" | "NZ"; section?: string }>).detail;
      setTakeoffPackState({
        open: true,
        jurisdiction: detail?.jurisdiction ?? "AU",
        section: detail?.section,
      });
    };
    const onDemoTourAction = (ev: Event) => {
      const detail = (ev as CustomEvent<DemoTourAction>).detail;
      if (!detail) return;
      if (detail.type === "navigate-building") {
        setSettingsOpen(false);
        setDemoFolderDismissed(false);
        setDemoFolderOpen(true);
        setBuildingLaunch((prev) => ({
          buildingId: detail.buildingId,
          jurisdiction: detail.jurisdiction,
          seq: (prev?.seq ?? 0) + 1,
        }));
        useStudio.getState().setPane("model");
      } else if (detail.type === "navigate-discipline") {
        setSettingsOpen(false);
        setDemoFolderDismissed(false);
        setDemoFolderOpen(true);
        setEngineeringLaunch((prev) => ({
          discipline: detail.discipline,
          jurisdiction: detail.jurisdiction,
          commercialSub: detail.commercialSub,
          seq: (prev?.seq ?? 0) + 1,
        }));
        useStudio.getState().setPane("model");
      } else if (detail.type === "navigate-worksheet") {
        setSettingsOpen(false);
        requestWorksheet(detail.worksheet, window.localStorage, window);
        useStudio.getState().setPane("cost");
      } else if (detail.type === "open-takeoff-pack") {
        setTakeoffPackState({
          open: true,
          jurisdiction: detail.jurisdiction ?? "AU",
          section: detail.section,
        });
      }
    };
    window.addEventListener("xray:open-engineering-3d", onOpenEngineering3D);
    window.addEventListener("xray:open-source-building", onOpenSourceBuilding);
    window.addEventListener(OPEN_TAKEOFF_PACK_EVENT, onOpenTakeoffPack);
    window.addEventListener(DEMO_TOUR_ACTION_EVENT, onDemoTourAction);
    return () => {
      window.removeEventListener("xray:open-engineering-3d", onOpenEngineering3D);
      window.removeEventListener("xray:open-source-building", onOpenSourceBuilding);
      window.removeEventListener(OPEN_TAKEOFF_PACK_EVENT, onOpenTakeoffPack);
      window.removeEventListener(DEMO_TOUR_ACTION_EVENT, onDemoTourAction);
    };
  }, []);

  function showProjectTabError(message: string) {
    setNewProjectOpen(false);
    setProjectTabError(safeErrorText(message, "The project change could not be completed."));
    return false;
  }

  async function switchToProjectTab(targetId: string | null) {
    const state = useStudio.getState();
    if (state.persistenceRecoveryBlocked || creatingProject || switchingTab) return false;
    if (targetId === state.job.id) { setDemoFolderOpen(false); return true; }
    if (isProjectActivityBusy()) return showProjectTabError(PROJECT_ACTIVITY_BUSY_MESSAGE);
    if (targetId === null) setCreatingProject(true);
    else setSwitchingTab(true);
    setProjectTabError("");
    try {
      const storage = typeof localStorage === "undefined" ? null : localStorage;
      if (!storage) return showProjectTabError("Browser storage is unavailable. Allow site storage before changing projects.");
      const result = await switchProject(targetId, {
        store: { getState: () => useStudio.getState(), setState: (patch) => useStudio.setState(patch) },
        storage,
        saveJob: (job, options) => saveFencingJob(job, undefined, options),
        busy: projectActivityBusy,
      });
      if (!result.ok) return showProjectTabError(result.error);
      setHeaderTabs(result.tabs);
      setHeaderRegistry(result.registry);
      window.dispatchEvent(new Event("xray:project-tabs-changed"));
      setDemoFolderOpen(false);
      setNewProjectOpen(false);
      return true;
    } catch (error) {
      return showProjectTabError(error instanceof Error && error.name !== "SecurityError" ? error.message
        : "Browser storage is unavailable. Allow site storage before changing projects.");
    } finally {
      if (targetId === null) setCreatingProject(false);
      else setSwitchingTab(false);
    }
  }

  async function closeProjectHeaderTab(id: string) {
    if (typeof localStorage === "undefined") return;
    const currentTabs = headerTabs.includes(s.job.id) ? headerTabs : openTab(headerTabs, s.job.id);
    if (id === s.job.id) {
      const nextId = nextTabAfterClose(currentTabs, id);
      if (!nextId) return;
      if (!(await switchToProjectTab(nextId))) return;
      const after = closeTab(readTabs(localStorage), id);
      setHeaderTabs(writeTabs(localStorage, after));
      window.dispatchEvent(new Event("xray:project-tabs-changed"));
      return;
    }
    const nextTabs = closeTab(currentTabs, id);
    setHeaderTabs(writeTabs(localStorage, nextTabs));
    window.dispatchEvent(new Event("xray:project-tabs-changed"));
  }

  /**
   * [PROVENANCE] Header "New" button: starts a genuinely empty project.
   *
   * Confirms first, because this switches the workspace away from the open job. The open project is
   * saved through the same compare-and-swap path a normal save uses, and the switch rolls back if
   * any write fails, so a refused save can never lose the current work.
   */
  function openDemoFolder(options: { view?: "engineering" | "building"; buildingId?: string } = {}) {
    if (!readOnlyWindow && typeof localStorage !== "undefined") {
      writeDemoFolderDismissed(false, localStorage);
    }
    setDemoFolderDismissed(false);
    setDemoFolderOpen(true);
    setSettingsOpen(false);
    if (options.view === "building") {
      setBuildingLaunch((prev) => ({
        buildingId: options.buildingId ?? prev?.buildingId ?? "crown-wharf",
        jurisdiction: prev?.jurisdiction ?? "AU",
        seq: (prev?.seq ?? 0) + 1,
      }));
    } else {
      setEngineeringLaunch((prev) => ({
        discipline: prev?.discipline ?? "roofs",
        jurisdiction: prev?.jurisdiction ?? "AU",
        commercialSub: prev?.commercialSub,
        seq: (prev?.seq ?? 0) + 1,
      }));
    }
    useStudio.getState().setPane("model");
  }

  function closeDemoFolderTab() {
    if (readOnlyWindow) return;
    if (typeof localStorage !== "undefined") {
      writeDemoFolderDismissed(true, localStorage);
    }
    setDemoFolderDismissed(true);
    setDemoFolderOpen(false);
  }

  async function startNewProject() {
    await switchToProjectTab(null);
  }

  async function openPlanFiles(files: readonly File[], revision?: PdfRevisionRequest) {
    if (isUploadDisabled() || files.length === 0) return;
    const initial = useStudio.getState();
    if (initial.persistenceRecoveryBlocked) return;
    if (revision && (files.length !== 1 || !/\.pdf$/i.test(files[0].name))) {
      useStudio.setState({ documentError: "Choose one PDF for the new revision." });
      return;
    }
    const projectId = initial.job.id;
    if (getImportState()?.phase === "working" || getImportState()?.phase === "saving") return;

    const revitFiles = files.filter((file) => isRevitFileName(file.name));
    const nonRevitFiles = files.filter((file) => !isRevitFileName(file.name));
    const universalFiles = nonRevitFiles.filter((file) => isUniversalDropFileName(file.name));
    const remainingFiles = nonRevitFiles.filter((file) => !isUniversalDropFileName(file.name));
    if (universalFiles.length > 0 && remainingFiles.length === 0 && revitFiles.length === 0) {
      const target = universalFiles[0]!;
      pendingUniversalTabOpen = true;
      useStudio.setState({ documentError: null });
      useStudio.getState().setPane("model");
      window.dispatchEvent(new CustomEvent(OPEN_UNIVERSAL_TAB_EVENT));
      void import("./formats/UniversalModelImportPanel").then((m) => m.queueUniversalModelFile(target));
      return;
    }
    if (revitFiles.length > 0 && remainingFiles.length === 0 && universalFiles.length === 0) {
      // #185: Open .rvt/.rfa/.rte in the native browser OLE2 Revit inspector (version, central path, links, embedded 3D thumbnail & IFC export guide)
      const target = revitFiles[0]!;
      pendingUniversalTabOpen = true;
      useStudio.setState({ documentError: null });
      useStudio.getState().setPane("model");
      window.dispatchEvent(new CustomEvent(OPEN_UNIVERSAL_TAB_EVENT));
      void import("./formats/UniversalModelImportPanel").then((m) => m.queueUniversalModelFile(target));
      return;
    }

    const { ifcFiles, planFiles } = splitIfcPlanFiles(remainingFiles);
    const controller = new AbortController();
    setImportState(null);
    try {
      if (ifcFiles.length > 0) {
        let lastIfcScene = null as Awaited<ReturnType<typeof importIfcModelFile>>["scene"] | null;
        for (const [index, ifcFile] of ifcFiles.entries()) {
          setImportState({
            phase: "working",
            progress: {
              fileName: ifcFile.name,
              index: index + 1,
              count: ifcFiles.length,
              sizeBytes: ifcFile.size,
              step: "reading",
            },
            stop: () => controller.abort(),
          });
          const importedIfc = await importIfcModelFile(ifcFile, projectId);
          if (useStudio.getState().job.id !== projectId) {
            throw new Error("The active project changed while the IFC model was being imported. No model was loaded.");
          }
          lastIfcScene = importedIfc.scene;
        }
        if (lastIfcScene) {
          useStudio.getState().setDesignedBuilding(lastIfcScene);
          useStudio.setState({ documentError: revitFiles.length > 0 ? RVT_MIGRATION_NOTE : null });
          if (planFiles.length === 0) {
            const firstIfc = ifcFiles[0];
            if (firstIfc) {
              pendingUniversalTabOpen = true;
              useStudio.getState().setPane("model");
              window.dispatchEvent(new CustomEvent(OPEN_UNIVERSAL_TAB_EVENT));
              void import("./formats/UniversalModelImportPanel").then((m) => m.queueUniversalModelFile(firstIfc));
            } else {
              useStudio.getState().setPane("model");
            }
            setImportState(null);
            return;
          }
        }
      }

      if (planFiles.length === 0) {
        if (revitFiles.length > 0) useStudio.setState({ documentError: RVT_MIGRATION_NOTE });
        setImportState(null);
        return;
      }

      const importedPlans = await importPlanFiles(planFiles, {
        signal: controller.signal,
        onProgress: (progress) => setImportState({ phase: "working", progress, stop: () => controller.abort() }),
      });
      setImportState({ phase: "saving", fileNames: importedPlans.map((plan) => plan.revision.name) });
      const current = useStudio.getState();
      if (current.job.id !== projectId) {
        throw new Error("The active project changed while the files were being checked. No selected plans were imported; open them again in the intended project.");
      }
      if (current.persistenceRecoveryBlocked) {
        throw new Error("Project recovery needs attention before plans can be imported. No selected plans were saved.");
      }
      await current.importPlans(importedPlans, revision);
      if (revitFiles.length > 0) {
        useStudio.setState({ documentError: RVT_MIGRATION_NOTE });
      }
      setImportState(null);
    } catch (err) {
      if (err instanceof PlanImportCancelledError) { setImportState(controller.signal.aborted ? { phase: "stopped" } : null); return; }
      setImportState(null);
      if (useStudio.getState().job.id === projectId) {
        useStudio.setState({
          documentError: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  function pickWebPlanFilesWithAccept(accept: string): Promise<File[]> {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = true;
      input.accept = accept;
      let settled = false;
      const done = (files: File[]) => {
        if (settled) return;
        settled = true;
        resolve(files);
      };
      input.onchange = () => done(Array.from(input.files ?? []));
      input.addEventListener("cancel", () => done([]));
      window.addEventListener("focus", () => window.setTimeout(() => done([]), 600), { once: true });
      input.click();
    });
  }

  async function openPlan() {
    if (isUploadDisabled()) return;
    const initial = useStudio.getState();
    if (initial.persistenceRecoveryBlocked) return;
    const projectId = initial.job.id;
    // U-08: one import at a time, said in words, and stoppable until saving starts.
    if (getImportState()?.phase === "working" || getImportState()?.phase === "saving") return;
    if (detectHost() === "web") {
      const chosen = await pickWebPlanFilesWithAccept(DRAWINGS_FILE_ACCEPT);
      if (chosen.length > 0) await openPlanFiles(chosen);
      return;
    }
    const controller = new AbortController();
    setImportState(null);
    try {
      const importedPlans = await pickAndImportPlans({
        signal: controller.signal,
        onProgress: (progress) => setImportState({ phase: "working", progress, stop: () => controller.abort() }),
      });
      setImportState({ phase: "saving", fileNames: importedPlans.map((plan) => plan.revision.name) });
      const current = useStudio.getState();
      if (current.job.id !== projectId) {
        throw new Error("The active project changed while the files were being checked. No selected plans were imported; open them again in the intended project.");
      }
      if (current.persistenceRecoveryBlocked) {
        throw new Error("Project recovery needs attention before plans can be imported. No selected plans were saved.");
      }

      // The store owns the transaction so selected source bytes and document
      // revisions become visible together or not at all.
      await current.importPlans(importedPlans);
      setImportState(null);
    } catch (err) {
      if (err instanceof PlanImportCancelledError) { setImportState(controller.signal.aborted ? { phase: "stopped" } : null); return; }
      setImportState(null);
      if (useStudio.getState().job.id === projectId) {
        useStudio.setState({
          documentError: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  const sourcePageRotationControls = {
    getRotation: (sheet: number) => s.job.calibrations.find((entry) => entry.sheet === sheet)?.pageRotationDeg ?? 0,
    canRotate: (sheet: number) => {
      if (readOnlyWindow) return false;
      const active = s.job.documents.find((entry) => entry.id === s.job.activeDocumentId);
      const calibration = s.job.calibrations.find((entry) => entry.sheet === sheet);
      return Boolean(active && active.source !== "sample" && active.kind === "pdf" &&
        !calibration?.locked && !calibration?.candidates.length &&
        !s.job.runs.some((run) => run.sheet === sheet) &&
        !s.job.gates.some((gate) => gate.sheet === sheet) &&
        !(s.job.annotations ?? []).some((annotation) => annotation.sheet === sheet));
    },
    rotate: (sheet: number, direction: "clockwise" | "counterclockwise") => {
      if (readOnlyWindow) return;
      s.rotateSourcePage(sheet, direction);
    },
  };

  return (
    <SourcePageRotationContext.Provider value={sourcePageRotationControls}>
    <div className="workbench flex h-dvh flex-col bg-bg text-ink" data-hydration-status={s.hydrationStatus} data-skin={s.skin} data-settings-open={settingsOpen}>
      <AdjustableTopRow id="header" label="Header" minHeight={54}>
      <header className="studio-header flex flex-wrap items-center gap-2.5 border-b border-line bg-header px-3 py-2"
        ref={header} data-phone-menu-open={phoneMenuOpen ? "true" : undefined}
        onClick={event => {
          if (phoneMenuOpen && event.target instanceof Element && event.target.closest("button:not(.phone-header-menu-toggle)")) setPhoneMenuOpen(false);
        }}>
        <div className="studio-brand flex min-w-0 items-center gap-2 font-mono text-xs tracking-[0.12em]">
          <LoopletMark size={42} spinning={busy} />
          <span className="truncate font-semibold">X-RAY BY LOOPLET</span>
        </div>
        <button type="button" className="pill project-menu-trigger" aria-haspopup="dialog" aria-expanded={projectMenuOpen} onClick={() => setProjectMenuOpen(true)}>Project <ChevronDown size={13} /></button>
        <div className="project-identity">
          <button type="button" className="project-name" disabled={readOnlyWindow} data-untitled={projectNameLabel(s.job.name).untitled ? "true" : undefined} title="Rename this project" aria-label={`Project name: ${displayProjectName(s.job.name)}. Click to rename.`} onClick={() => { setRenameOnOpen(true); setProjectMenuOpen(true); }}>
            <span>{displayProjectName(s.job.name)}</span><Pencil size={12} aria-hidden="true" />
          </button>
          {(() => { const save = headerSaveState({ hydrated: s.persistenceHydrated, error: Boolean(s.persistenceError), savedRevision: s.lastSavedJobRevision, revision: s.job.revision, moduleFailures: moduleSaveFailures }); return <><small className="save-chip" role="status" data-save-state={save.state} title={save.title} {...saveChipFocusProps(save)}>{save.label}</small><SaveChipDetails save={save} /></>; })()}
        </div>
        <button
          type="button"
          className="pill phone-header-menu-toggle"
          ref={menuTrigger}
          data-testid="phone-header-menu-toggle"
          aria-expanded={phoneMenuOpen}
          aria-label={phoneMenuOpen ? "Close workspace menu" : "Open workspace menu"}
          onClick={() => setPhoneMenuOpen((open) => !open)}
        >
          {phoneMenuOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
          <span>{phoneMenuOpen ? "Close" : "Menu"}</span>
        </button>
        {(() => {
          const tabIds = headerTabs.includes(s.job.id) ? headerTabs : [s.job.id, ...headerTabs];
          const resolvedTabs = resolveTabs(tabIds, headerRegistry, { id: s.job.id, name: s.job.name });
          return (
            <nav className="project-tabs-bar" data-tour-id="project-tabs" aria-label="Open project tabs">
              {resolvedTabs.map((tab) => {
                const isActive = !demoFolderOpen && tab.id === s.job.id;
                const labelInfo = projectNameLabel(tab.name);
                const canClose = resolvedTabs.length > 1 || tab.id !== s.job.id;
                return (
                  <div key={tab.id} className={`project-tab ${isActive ? "is-active" : ""}`}>
                    <button
                      type="button"
                      aria-current={isActive ? "page" : undefined}
                      className="project-tab-switch"
                      disabled={switchingTab || creatingProject}
                      title={displayProjectName(tab.name)}
                      onClick={() => { void switchToProjectTab(tab.id); }}
                    >
                      <span className="project-tab-label" data-untitled={labelInfo.untitled ? "true" : undefined}>
                        {labelInfo.text}
                      </span>
                    </button>
                    {canClose && (
                      <button
                        type="button"
                        className="project-tab-close"
                        aria-label={`Close project tab ${labelInfo.text}`}
                        title={readOnlyWindow ? "Read-only view — click Switch editing here to manage tabs" : "Close tab (keeps project saved in library)"}
                        disabled={readOnlyWindow || switchingTab || creatingProject}
                        onClick={() => { if (!readOnlyWindow) void closeProjectHeaderTab(tab.id); }}
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })}
              {!demoFolderDismissed && (
                <div
                  className={`project-tab project-tab-demo ${demoFolderOpen ? "is-active" : ""}`}
                  data-testid="demo-folder-tab-wrap"
                >
                  <button
                    type="button"
                    aria-current={demoFolderOpen ? "page" : undefined}
                    className="project-tab-switch"
                    data-demo-folder-tab="true"
                    data-testid="demo-folder-tab"
                    title="Open pre-made Engineering 3D and Reference 3D examples (isolated from customer projects)"
                    onClick={() => openDemoFolder({ view: "engineering" })}
                  >
                    <span className="project-tab-label">Demo</span>
                    <span className="project-tab-demo-badge">DEMO</span>
                  </button>
                  <button
                    type="button"
                    className="project-tab-close"
                    data-testid="demo-folder-tab-close"
                    aria-label="Close Demo folder tab"
                    title={readOnlyWindow ? "Read-only view — click Switch editing here to manage tabs" : "Close Demo tab (reopen anytime from Project menu)"}
                    disabled={readOnlyWindow}
                    onClick={closeDemoFolderTab}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                </div>
              )}
              <button
                type="button"
                className="project-tab-add"
                aria-label="New project tab"
                title={readOnlyWindow ? "Read-only view — click Switch editing here to create a project" : "Open a new project tab"}
                disabled={readOnlyWindow || creatingProject || switchingTab || projectActivityBusy || s.persistenceRecoveryBlocked}
                onClick={() => { if (!readOnlyWindow) void startNewProject(); }}
              >
                +
              </button>
            </nav>
          );
        })()}
        <div className="studio-header-actions ml-auto flex flex-wrap items-center gap-2">
          <label className="trade-selector-pill" data-tour-id="trade-selector">
            <span className="sr-only">Industry or trade filter</span>
            <select
              className="trade-selector-select"
              aria-label="Industry or trade"
              value={selectedTrade}
              onChange={(e) => setSelectedTrade(writeSelectedTrade(e.target.value as TradeId))}
            >
              {TRADE_DEFINITIONS.map((def) => (
                <option key={def.id} value={def.id}>
                  {def.shortLabel}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="tour-help-button"
            data-tour-id="help-tour-trigger"
            onClick={() => openTour()}
            title="Open step-by-step guided tour for your trade"
          >
            <HelpCircle size={15} aria-hidden="true" />
            <span>Help?</span>
          </button>
          {isEngineerDemoMode() ? (
            <>
              <button
                type="button"
                className="pill"
                data-header-takeoff-pack="true"
                onClick={() => dispatchOpenTakeoffPack("AU")}
              >
                All Takeoffs &amp; Calculations
              </button>
              <button
                type="button"
                className="pill"
                onClick={() => dispatchDemoTourAction({ type: "navigate-building", buildingId: "crown-wharf", jurisdiction: "AU" })}
              >
                Illustrative 28F Tower Demo
              </button>
              <button
                type="button"
                className="pill"
                onClick={() => dispatchDemoTourAction({ type: "navigate-discipline", discipline: "highrise", jurisdiction: "AU" })}
              >
                High-Rise 3D
              </button>
            </>
          ) : (
            <>
              <VideoCallHeaderButton />
              <McpConnectionButton />
            </>
          )}
          <button type="button" className="pill" aria-haspopup="dialog" title="Find a screen or action (Ctrl+K)" onClick={() => setPaletteOpen(true)}>Commands <kbd>Ctrl+K</kbd></button>
          <button type="button" className="pill" aria-pressed={settingsOpen} onClick={() => setSettingsOpen(v=>!v)}>Settings</button>
          {!isEngineerDemoMode() && <AccountButton onClick={()=>{setSettingsSection("Account");setSettingsOpen(true);}} />}
        </div>
      </header>
      </AdjustableTopRow>
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} onRun={(action) => {
        const runPresentSelector = (drawerTestId: string | null, buttonTestId: string | null, attemptsLeft = 40) => {
          const dock = document.querySelector<HTMLElement>('[data-testid="present-mode-dock"]');
          if (!dock) {
            if (attemptsLeft > 0) window.setTimeout(() => runPresentSelector(drawerTestId, buttonTestId, attemptsLeft - 1), 50);
            return;
          }
          if (drawerTestId) {
            const drawerBtn = document.querySelector<HTMLButtonElement>(`[data-testid="${drawerTestId}"]`);
            if (drawerBtn && drawerBtn.getAttribute("aria-expanded") !== "true") drawerBtn.click();
          }
          if (buttonTestId) {
            window.setTimeout(() => {
              document.querySelector<HTMLButtonElement>(`[data-testid="${buttonTestId}"]`)?.click();
            }, 30);
          }
        };
        if (action.type === "pane") s.setPane(action.pane);
        else if (action.type === "worksheet") { requestWorksheet(action.industry, window.localStorage, window); s.setPane("cost"); }
        else if (action.type === "export") {
          // #218: Route export commands directly to the screen and section that owns that export.
          if (action.target === "dxf" || action.target === "ifc" || action.target === "drawing-pdf" || action.target === "bcf") {
            s.setPane("sketch");
            window.dispatchEvent(new CustomEvent("xray:open-architect-workspace"));
            setTimeout(() => window.dispatchEvent(new CustomEvent("xray-focus-export", { detail: { target: action.target } })), 80);
          } else if (action.target === "takeoff-csv" || action.target === "takeoff-xlsx") {
            s.setPane("measure");
          } else if (action.target === "quote-pdf") {
            s.setPane("cost");
          } else if (action.target === "evidence-manifest") {
            s.setPane("proof");
          }
        }
        else if (action.type === "present") {
          s.setPane("model");
          window.dispatchEvent(new CustomEvent("xray:open-present-mode"));
          if (action.present.command === "time") {
            runPresentSelector("present-drawer-lighting", `present-time-${action.present.preset}`);
          } else if (action.present.command === "studio-render") {
            runPresentSelector("present-drawer-export", "present-studio-render");
          } else if (action.present.command === "export-4k") {
            runPresentSelector("present-drawer-export", "present-export-4k");
          } else if (action.present.command === "record-video") {
            runPresentSelector("present-drawer-export", "present-record-video");
          }
        }
        else if (action.type === "template") {
          window.dispatchEvent(new CustomEvent("xray:open-starter-templates", { detail: { templateId: action.templateId } }));
        }
        else if (action.type === "view") {
          if (action.target === "architect-workspace") {
            s.setPane("sketch");
            window.dispatchEvent(new CustomEvent("xray:open-architect-workspace"));
          } else if (action.target === "source-annotations") {
            writeDesignMode(window.localStorage, s.job.id, "source");
            s.setPane("sketch");
          } else if (action.target === "demo-folder") {
            openDemoFolder({ view: "building" });
          } else if (action.target === "import-bim") {
            pendingUniversalTabOpen = true;
            s.setPane("model");
            window.dispatchEvent(new CustomEvent(OPEN_UNIVERSAL_TAB_EVENT));
          } else {
            s.setPane("model");
            window.dispatchEvent(new CustomEvent("xray:open-model-view", { detail: { target: action.target } }));
          }
        }
        else if (action.type === "openPlan") void openPlan();
        else if (action.type === "settings") setSettingsOpen(true);
      }} />}
      {projectMenuOpen && <WorkspaceDialog title="Project" onClose={() => { setProjectMenuOpen(false); setRenameOnOpen(false); }}>
        <div className="project-menu-content">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="pill" onClick={() => { s.setPane("overview"); setProjectMenuOpen(false); setRenameOnOpen(false); }}>Open project overview</button>
            <button type="button" className="pill" data-testid="project-menu-open-demo-folder" onClick={() => { openDemoFolder({ view: "engineering" }); setProjectMenuOpen(false); setRenameOnOpen(false); }}>Open Demo folder</button>
          </div>
          <ProjectDetails autoRename={renameOnOpen} />
          <ProjectPlanSwitcher onSelect={async id => { await s.selectDocument(id); setProjectMenuOpen(false); }} onOpenPlan={async () => { await openPlan(); setProjectMenuOpen(false); }} onNewProject={async () => { setNewProjectOpen(true); setProjectMenuOpen(false); }} />
          <SourceDrawingRegister
            job={s.job}
            onCommand={(command, expectedJobId, expectedJobRevision) =>
              s.updateSourceDrawingRegister(command, expectedJobId, expectedJobRevision)}
            onReviewRevision={async documentId => {
              await useStudio.getState().selectDocument(documentId);
              useStudio.getState().setPane("measure");
              setProjectMenuOpen(false);
            }}
          />
          <details className="project-supporting-documents">
            <summary>
              <span className="project-supporting-documents-title">
                <strong>Supporting documents</strong>
                <small>Site records and required evidence</small>
              </span>
              <span className="project-supporting-documents-count" aria-label={`${s.job.supportingDocumentRegister?.entries.length ?? 0} supporting documents and ${s.job.supportingDocumentRegister?.requirements.length ?? 0} required-document checks`}>
                {s.job.supportingDocumentRegister?.entries.length ?? 0} documents · {s.job.supportingDocumentRegister?.requirements.length ?? 0} checks
              </span>
            </summary>
            <SupportingDocumentRegister
              job={s.job}
              onCommand={(command, expectedJobId, expectedJobRevision) =>
                s.updateSupportingDocumentRegister(command, expectedJobId, expectedJobRevision)}
            />
          </details>
          <ProjectBackups />
          <ProjectLibrary />
        </div>
      </WorkspaceDialog>}
      {projectTabError && <WorkspaceDialog title="Project tabs" onClose={() => setProjectTabError("")}>
        <div className="project-menu-content">
          <p role="alert">{projectTabError}</p>
          <button type="button" className="pill" onClick={() => { setProjectTabError(""); setProjectMenuOpen(true); }}>Open Project menu</button>
        </div>
      </WorkspaceDialog>}
      {newProjectOpen && <WorkspaceDialog title="Start a new project" onClose={() => { if (!creatingProject) setNewProjectOpen(false); }}>
        <div className="project-menu-content">
          <p><strong>{s.job.name}</strong> will be saved to the project library before the new workspace opens. You can return to it from Project library.</p>
          {projectActivityBusy && <p role="status">Wait for assistant or file activity to finish before starting a new project.</p>}
          <div className="flex gap-2"><button type="button" className="pill" disabled={creatingProject} onClick={() => setNewProjectOpen(false)}>Keep current project</button><button type="button" className="pill" disabled={creatingProject || projectActivityBusy || s.persistenceRecoveryBlocked} title={s.persistenceRecoveryBlocked ? "Resolve project recovery notice first." : projectActivityBusy ? PROJECT_ACTIVITY_BUSY_MESSAGE : undefined} onClick={() => void startNewProject()}>{creatingProject ? "Saving current project…" : "Save and start new project"}</button></div>
        </div>
      </WorkspaceDialog>}
      <WorkflowNavigation
        pane={s.pane}
        onSelect={s.setPane}
        modelRibbonRef={setModelRibbon}
        leading={
          <div className="studio-nav-history" role="group" aria-label="Workspace navigation history">
            <button
              type="button"
              className="pill studio-nav-history-btn"
              disabled={!canGoBack}
              onClick={goBackPane}
              aria-label={prevPaneLabel ? `Back to ${prevPaneLabel}` : "Back"}
              title={prevPaneLabel ? `Back to ${prevPaneLabel} (Alt+Left)` : "No previous screen"}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Back</span>
            </button>
            <button
              type="button"
              className="pill studio-nav-history-btn studio-nav-history-forward"
              disabled={!canGoForward}
              onClick={goForwardPane}
              aria-label={nextPaneLabel ? `Forward to ${nextPaneLabel}` : "Forward"}
              title={nextPaneLabel ? `Forward to ${nextPaneLabel} (Alt+Right)` : "No next screen"}
            >
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        }
      />
      {(() => {
        const hasRightRail = !sourceTakeoffActive && ["review", "proof", "cost", "components"].includes(s.pane);
        const gridCols = s.lifted || s.pane === "model"
          ? "grid-cols-1"
          : !hasRightRail || s.rightCollapsed
            ? "grid-cols-[168px_minmax(0,1fr)]"
            : "grid-cols-[168px_minmax(620px,1fr)_320px]";
        return (
      <div className={`studio-layout grid min-h-0 flex-1 ${s.pane === "model" ? "source-model-layout" : ""} ${gridCols}`}>
        {!s.lifted && s.pane !== "model" && s.pane !== "render" && (s.pane !== "sheets" || !!activeDocument) && (
          <aside className="studio-left-rail overflow-auto border-r border-line p-3">
            {isUploadDisabled() ? (
              <>
                <h2 className="kicker mb-2">Engineer Demo Projects</h2>
                <div className="flex flex-col gap-1.5">
                  <button type="button" className="sheet-btn" onClick={() => dispatchDemoTourAction({ type: "navigate-discipline", discipline: "highrise", jurisdiction: "AU" })}>
                    High-Rise 3D Cutaway
                  </button>
                  <button type="button" className="sheet-btn" onClick={() => dispatchDemoTourAction({ type: "navigate-building", buildingId: "crown-wharf", jurisdiction: "AU" })}>
                    Illustrative 28F Tower Demo
                  </button>
                  <button type="button" className="sheet-btn" onClick={() => dispatchDemoTourAction({ type: "navigate-building", buildingId: "caroline", jurisdiction: "AU" })}>
                    Caroline Wireframe (2F)
                  </button>
                  <button type="button" className="sheet-btn" onClick={() => dispatchDemoTourAction({ type: "navigate-building", buildingId: "ruffles", jurisdiction: "AU" })}>
                    Ruffles AU Residence (prepared sample)
                  </button>
                </div>
                <h2 className="kicker mt-4 mb-2">Live Calculations</h2>
                <div className="flex flex-col gap-1.5">
                  <button type="button" className="sheet-btn" onClick={() => dispatchDemoTourAction({ type: "navigate-worksheet", worksheet: "electrical" })}>
                    Electrical (AS/NZS 3008.1.1:2017, Australia)
                  </button>
                  <button type="button" className="sheet-btn" onClick={() => dispatchDemoTourAction({ type: "navigate-worksheet", worksheet: "fire" })}>
                    Fire Sprinklers (OH2)
                  </button>
                  <button type="button" className="sheet-btn" onClick={() => dispatchDemoTourAction({ type: "navigate-worksheet", worksheet: "structural" })}>
                    Structural Steel &amp; Loads
                  </button>
                  <button type="button" className="sheet-btn" onClick={() => dispatchDemoTourAction({ type: "navigate-worksheet", worksheet: "plumbing" })}>
                    Plumbing &amp; Drainage
                  </button>
                  <button type="button" className="sheet-btn" onClick={() => dispatchDemoTourAction({ type: "navigate-worksheet", worksheet: "hvac" })}>
                    HVAC Duct &amp; Wrap
                  </button>
                  <button type="button" className="sheet-btn" onClick={() => dispatchDemoTourAction({ type: "navigate-worksheet", worksheet: "roofing" })}>
                    Roofing Takeoffs
                  </button>
                  <button type="button" className="pill mt-2" onClick={() => dispatchOpenTakeoffPack("AU")}>
                    All Takeoffs &amp; CSV ↗
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className="kicker mb-2">
                  Project sheets <span className="float-right">{navigationSheets.length}</span>
                </h2>
                <div className="mb-2 flex gap-1">
                  <button type="button" className="pill" onClick={() => void openPlan()}>
                    Open plans
                  </button>
                  <button type="button" className="pill" onClick={() => s.fit()}>
                    Fit sheet
                  </button>
                </div>
                {navigationSheets.map(({ pageIndex: index, name }) => (
                  <button
                    key={index}
                    type="button"
                    className={`sheet-btn ${s.sheet === index ? "active" : ""}`}
                    aria-label={`Open source page ${index + 1}`}
                    title={activeDocument?.name ?? "No source plan"}
                    onClick={() => s.setSheet(index)}
                  >
                    {String(index + 1).padStart(2, "0")} {sheetDisplayName(name, index, activeDocument?.sha256)}
                  </button>
                ))}
                {archivedSheetCount > 0 && <button className="pill" onClick={() => s.setPane("sheets")}>Sheet register · {archivedSheetCount} archived</button>}
                {s.pane !== "sheets" && <><h2 className="kicker mt-4" title={GLOSSARY.evidenceLayers}>
                  Evidence layers <span className="float-right">Live</span>
                </h2>
                <p className="mt-1 text-muted" data-testid="evidence-layers-hint">{EVIDENCE_LAYERS_HINT}</p>
                <p className="mt-2 flex justify-between text-muted">
                  Measurements <b className="text-ink">{s.markups.filter((m) => m.kind !== "sketch").length}</b>
                </p>
                <p className="flex justify-between text-muted">
                  Takeoff evidence <b className="text-ink">{s.markups.length}</b>
                </p>
                <p className="flex justify-between text-muted">
                  Review flags <b className="text-ink">{s.scaleM === 1 && s.markups.length ? 1 : 0}</b>
                </p>
                </>}
              </>
            )}
          </aside>
        )}

        <main className={`studio-main flex min-w-0 flex-col gap-2.5 ${s.pane === "model" ? "source-model-main" : ""} ${s.lifted ? "overflow-hidden p-0" : "overflow-auto p-3"}`}>
          <div className="workspace-central-content">
          {!s.persistenceHydrated ? <HydrationState /> : s.persistenceRecoveryBlocked ? <ProjectRecoveryNotice /> : (
            <>
              <ProjectSaveFailure />
              {s.pane === "overview" && <Overview />}
              {s.pane === "sheets" && <SheetsPane onOpenPlan={() => void openPlan()} onOpenPlanFiles={(files, revision) => void openPlanFiles(files, revision)} />}
              {s.pane === "measure" && <MeasurePane />}
              {s.pane === "sketch" && <SketchPane />}
              {s.pane === "components" && <ComponentsPane />}
              {s.pane === "model" && (
                <ModelPane
                  ribbonHost={modelRibbon}
                  engineeringLaunch={engineeringLaunch}
                  buildingLaunch={buildingLaunch}
                  inDemoFolder={demoFolderOpen}
                  onOpenDemoFolder={openDemoFolder}
                  onExitDemoFolder={() => setDemoFolderOpen(false)}
                />
              )}
              {s.pane === "render" && (
                <div data-tour-id="render-studio" className="flex min-h-0 flex-1 flex-col">
                  <Suspense fallback={<LazyPaneFallback label="Loading render studio…" />}>
                    <RenderStudio />
                  </Suspense>
                </div>
              )}
              {s.pane === "review" && <ReviewPane />}
              {s.pane === "cost" && <CostPane />}
              {s.pane === "proof" && <ProofPane />}
            </>
          )}
          </div>
          <div className="xray-workbench-footer-bar">
            <div className="min-w-0 flex-1">
              <WorkspaceDiagnostics />
            </div>
            <BillableHoursWidget />
          </div>
        </main>

        {!sourceTakeoffActive && ["review", "proof", "cost", "components"].includes(s.pane) && <RightRail />}
        {settingsOpen && <SettingsRail section={settingsSection} setSection={setSettingsSection} onClose={()=>setSettingsOpen(false)} onOpenPlan={()=>void openPlan()} />}
      </div>
        );
      })()}

      {s.capsOpen && <CapabilitiesChecklist onClose={() => s.toggle("capsOpen")} />}
      {isEngineerDemoMode() && (
        <Suspense fallback={null}>
          <EngineerDemoTour defaultOpen={true} />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <EngineerTakeoffPackDrawer
          open={takeoffPackState.open}
          initialJurisdiction={takeoffPackState.jurisdiction}
          initialSection={takeoffPackState.section}
          onClose={() => setTakeoffPackState((prev) => ({ ...prev, open: false }))}
        />
      </Suspense>
      <XRayGuidedTour
        open={tourOpen}
        onClose={closeTour}
        trade={selectedTrade}
        onTradeChange={(next) => setSelectedTrade(writeSelectedTrade(next))}
        activePane={s.pane}
        onNavigatePane={s.setPane}
        onPlayStageVideo={(videoId) => {
          window.dispatchEvent(new CustomEvent("xray:play-walkthrough-video", { detail: { videoId } }));
        }}
      />
    </div>
    </SourcePageRotationContext.Provider>
  );
}

function HydrationState() {
  const status = useStudio((state) => state.hydrationStatus);
  return <div className="workbench-loading" role="status"><span className="kicker">Restoring workbench</span><strong>{status === "error" ? "Saved work could not be restored" : "Checking saved evidence and original files"}</strong><p>Editing becomes available after document and photo integrity checks finish.</p></div>;
}

function IntegrityNotice({ title, message }: { title: string; message: string }) {
  return <div className="integrity-notice" role="alert"><AlertTriangle className="size-4" aria-hidden="true" /><div><strong>{title}</strong><span>{safeErrorText(message, "")}</span></div></div>;
}

function Stat({ k, v, n }: { k: string; v: string; n: string }) {
  return (
    <div className="rounded-2xl bg-card px-3.5 py-3">
      <div className="kicker">{k}</div>
      <b className="mt-1 block text-[28px] tracking-tight">{v}</b>
      <small className="text-muted">{n}</small>
    </div>
  );
}

function Overview() {
  const s = useStudio();
  const source = activePlanForCurrentProject(s);
  const document = s.job.documents.find((item) => item.id === s.job.activeDocumentId);
  return (
    <>
      <div className="pane-heading-row">
        <div><span className="kicker">Project overview</span><h1>{source?.name ?? "Start with your source drawing"}</h1></div>
        <span className={`asset-state ${s.assetReadiness.document.state}`}>{s.assetReadiness.document.state}</span>
      </div>
      <p className="max-w-prose text-muted">Inspect the original sheets, establish their scale, then record your measurements and drawing evidence.</p>
      <div className="grid grid-cols-4 gap-2.5">
        <Stat k="Original sheets" v={String(source ? document?.pageCount ?? 1 : 0)} n={source ? "From the attached source" : "No source attached"} />
        <Stat k="Measured runs" v={String(s.job.runs.length)} n="Saved measurement paths" />
        <Stat k="Sketch traces" v={String(s.markups.filter((item) => item.kind === "sketch").length)} n="Saved drawing annotations" />
        <Stat k="Photo evidence" v={String(s.job.photos.length)} n="Attached evidence records" />
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="Project next actions">
        <button type="button" className="pill" onClick={() => s.setPane("sheets")}>{source ? "Inspect source sheets" : "Open source sheets"}</button>
        <button type="button" className="pill" disabled={!source} title={!source ? "Upload or open a drawing in Drawings first to calibrate and measure." : undefined} aria-describedby={!source ? "overview-measure-disabled-reason" : undefined} onClick={() => s.setPane("measure")}>Calibrate and measure</button>
        <button type="button" className="pill" onClick={() => s.setPane("model")}>Model workspace</button>
        <button type="button" className="pill" onClick={() => s.setPane("proof")}>Review evidence</button>
      </nav>
      {!source && (
        <p id="overview-measure-disabled-reason" className="text-xs text-muted">
          Calibrate and measure is disabled until a drawing is attached.{" "}
          <button type="button" className="pill" onClick={() => s.setPane("sheets")}>Fix: Open Drawings</button>
        </p>
      )}
      {!source && !isUploadDisabled() && <EmptyStateActionCards onGo={s.setPane} compact />}
      {s.documentError && <IntegrityNotice title="Source needs attention" message={s.documentError} />}
      <DocumentPreview binary={source} pageIndex={s.sheet} pageCount={document?.pageCount} className="sheets-document-preview" />
    </>
  );
}

function ImportStatus() {
  const current = useImportState();
  useReportBusy("plan-import", current?.phase === "working" || current?.phase === "saving");
  const text = importStatusText(current);
  if (!text) return null;
  return <p className="import-status" role="status" aria-live="polite" data-import-phase={current!.phase}>
    <span>{text}</span>
    {current!.phase === "working" && <button type="button" className="pill" onClick={current!.stop}>Stop opening</button>}
  </p>;
}

const OPEN_UNIVERSAL_TAB_EVENT = "xray:open-universal-model-tab";
let pendingUniversalTabOpen = false;
const UNIVERSAL_DROP_EXT_RE = /\.(ifczip|zip|e57|laz|las|step|stp|iges|igs|3dm|skp|kml|kmz|shp|tif|tiff|glb|gltf|fbx|obj|stl|ply|dae|3ds|3mf|amf|usdz|wrl|gcode|pcd|xyz|pts)$/i;

function isUniversalDropFileName(name: string): boolean {
  return UNIVERSAL_DROP_EXT_RE.test(name.trim());
}

const DRAWINGS_FILE_ACCEPT =
  ".pdf,.dxf,.dwg,.svg,.ifc,.ifczip,.zip,.rvt,.skp,.step,.stp,.iges,.igs,.3dm,.e57,.laz,.las,.kml,.kmz,.shp,.tif,.tiff,.glb,.gltf,.obj,.stl,.fbx,.dae,.png,.jpg,.jpeg,.webp,.bmp,.gif,application/pdf,application/zip,image/svg+xml,image/png,image/jpeg,image/webp";

function SheetsPane({ onOpenPlan, onOpenPlanFiles }: { onOpenPlan: () => void; onOpenPlanFiles: (files: File[], revision?: PdfRevisionRequest) => void }) {
  const s = useStudio();
  const source = activePlanForCurrentProject(s);
  const activeDocument = s.job.documents.find((document) => document.id === s.job.activeDocumentId && document.source !== "sample");
  const { value: organisation } = useSheetLifecycle(s.job.id, activeDocument);
  const pageName = organisation?.pages.find(page => page.pageIndex === s.sheet)?.name ?? `Sheet ${s.sheet + 1}`;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const triggerOpen = () => {
    if (isUploadDisabled() || !s.persistenceHydrated) return;
    if (detectHost() === "web" && fileInputRef.current) {
      fileInputRef.current.click();
      return;
    }
    onOpenPlan();
  };
  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    if (isUploadDisabled() || !s.persistenceHydrated) return;
    const dropped = Array.from(event.dataTransfer?.files ?? []);
    if (dropped.length > 0) onOpenPlanFiles(dropped);
  };
  const handleDragOver = (event: React.DragEvent) => {
    if (isUploadDisabled()) return;
    event.preventDefault();
    event.stopPropagation();
    if (!dragActive) setDragActive(true);
  };
  const handleDragLeave = (event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget === event.target) setDragActive(false);
  };
  // The plan comes first, so the sheet controls (rename, archive, recover, group) are one tap away: this opens them and brings them to the top.
  const openSheetControls = () => {
    const register = document.querySelector<HTMLDetailsElement>("details.drawing-sheet-manager");
    if (!register) return;
    register.open = true;
    register.scrollIntoView({ block: "start" });
    register.querySelector<HTMLElement>("summary")?.focus({ preventScroll: true });
  };
  return (
    <div
      data-testid="drawings-dropzone"
      data-dropzone-native="true"
      data-drag-active={dragActive ? "true" : "false"}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={dragActive ? { outline: "2px dashed #0b5f86", outlineOffset: "-4px", borderRadius: "10px" } : undefined}
    >
      {!isUploadDisabled() && (
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={DRAWINGS_FILE_ACCEPT}
          data-testid="drawings-file-input"
          aria-label="Open drawing files"
          className="sr-only"
          disabled={!s.persistenceHydrated}
          onChange={(event) => {
            const chosen = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            if (chosen.length > 0) onOpenPlanFiles(chosen);
          }}
        />
      )}
      <ImportStatus />
      {source && <div className="pane-heading-row">
          <div><span className="kicker">Source drawings</span><h1>{pageName}</h1>{source.kind === "pdf" && <DrawingRevisionCaption />}</div>
          <div className="pane-heading-actions" style={{ flexWrap: "wrap" }}>
            {!isUploadDisabled() && <button type="button" className="pill" data-tour-id="open-drawing" onClick={triggerOpen} disabled={!s.persistenceHydrated} title="Add another drawing or plan set to this project (or drag and drop files anywhere here)">Add drawing</button>}
            {!isUploadDisabled() && source.kind === "pdf" && <DrawingRevisionImport key={JSON.stringify([s.job.id, source.documentId, s.job.revision])} onImport={onOpenPlanFiles} />}
            <button type="button" className="pill" onClick={openSheetControls} title="Jump to Manage sheets: rename, archive, recover, group">Sheet controls</button>
            {source ? <span className={`asset-state ${s.assetReadiness.document.state}`}>{s.assetReadiness.document.state}</span> : null}
          </div>
        </div>}
      {s.documentError ? <IntegrityNotice title="Plan source needs attention" message={s.documentError} /> : null}
      {source ? (
        <>
        <NextSteps onGo={s.setPane} />
        <ResizablePlan><DocumentPreview binary={source} pageIndex={s.sheet} className="sheets-document-preview" /></ResizablePlan>
        <details className="drawing-sheet-manager" open={(activeDocument?.pageCount ?? 1) > 1}><summary>Manage sheets: rename, archive, recover, group</summary><SheetManager /></details>
        </>
      ) : isUploadDisabled() ? (
        <section className="source-ingest" aria-labelledby="demo-showcase-title" data-demo-no-upload-landing="true">
          <div className="source-ingest-content" style={{ maxWidth: "680px" }}>
            <span className="kicker">X-RAY ENGINE · INTERACTIVE ENGINEER DEMO</span>
            <h2 id="demo-showcase-title">Explore Source-Linked 3D Models, Live Calculations &amp; AU/NZ Takeoffs</h2>
            <p>
              File uploads are disabled in this live engineering preview. Jump straight into any reconstructed 3D model, parametric engineering cutaway, live electrical/structural/fire calculation sheet, or the full multi-discipline takeoff export below.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", justifyContent: "center", marginTop: "8px" }}>
              <button type="button" className="source-ingest-action" onClick={() => dispatchDemoTourAction({ type: "navigate-discipline", discipline: "highrise", jurisdiction: "AU" })}>
                High-Rise 3D Cutaway
              </button>
              <button type="button" className="pill" onClick={() => dispatchDemoTourAction({ type: "navigate-building", buildingId: "crown-wharf", jurisdiction: "AU" })}>
                Illustrative 28F Tower Demo
              </button>
              <button type="button" className="pill" onClick={() => dispatchDemoTourAction({ type: "navigate-worksheet", worksheet: "electrical" })}>
                Electrical Calculations
              </button>
              <button type="button" className="pill" onClick={() => dispatchOpenTakeoffPack("AU")}>
                All Takeoffs &amp; CSV ↗
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="first-screen-pair">
        <section className="source-ingest" aria-labelledby="source-ingest-title">
          <div className="source-ingest-content">
            <span className="source-ingest-icon"><FileUp aria-hidden="true" /></span>
            <h2 id="source-ingest-title">Open a drawing</h2>
            <p>Drop a plan file here or choose from your device to view sheets, set the scale and start measuring.</p>
            <button type="button" className="source-ingest-action" data-tour-id="open-drawing" onClick={triggerOpen} disabled={!s.persistenceHydrated}><FolderOpen size={18} aria-hidden="true" />Open drawing</button>
            <span className="source-ingest-formats">PDF, DXF, DWG, IFC, IFCZIP, ZIP, STEP, 3DM, E57, LAZ, KML, SHP, GeoTIFF, SVG, PNG or JPG <span aria-hidden="true">·</span> Up to 500 MB</span>
            <p className="source-ingest-alt" data-testid="draw-it-yourself">No plan file? <button type="button" className="getting-started-link" onClick={() => s.setPane("sketch")}>Draw it yourself in Design</button>.</p>
          </div>
        </section>
        <GettingStarted onGo={s.setPane} />
        </div>
      )}
      {source ? <dl className="source-metadata">
        <div><dt>File</dt><dd>{activeDocument?.name ?? "No source imported"}</dd></div>
        <div><dt>Pages</dt><dd>{activeDocument?.pageCount ?? 0}</dd></div>
        <div><dt>SHA-256</dt><dd>{activeDocument?.sha256 ?? "Unavailable"}</dd></div>
      </dl> : null}
    </div>
  );
}

function MeasurePane() {
  const s = useStudio();
  const source = activePlanForCurrentProject(s);
  const [editMode, setEditMode] = useState<TraceEditMode>("select");
  const [sourceReady,setSourceReady]=useState(false);
  const calibration=s.currentCalibration;
  const calibrationLineage = calibrationLineageForSheet(s.job, s.sheet);
  const legacyReadOnly=calibration.coordinateSpace !== "source-page-v1" && (calibration.candidates.length>0 || calibration.locked || s.job.runs.some(run=>run.sheet===s.sheet) || s.job.gates.some(gate=>gate.sheet===s.sheet));
  const selectedRunRecord = s.selectedRunId ? s.job.runs.find((run) => run.id === s.selectedRunId) ?? null : null;
  const selectedRun = selectedRunRecord ? editableRun(selectedRunRecord) : null;
  const activeDocument = s.job.documents.find((document) => document.id === s.job.activeDocumentId) ?? null;
  const sourceIdentityReady = Boolean(
    source && (activeDocument?.source === "sample" || s.assetReadiness.document.state === "ready"),
  );
  const takeoffMeasurements = listTakeoffMeasurements(s.job, { sourceReady: sourceReady && sourceIdentityReady });
  const selectedRunMeasurement = selectedRunRecord
    ? takeoffMeasurements.find((measurement) => measurement.entityType === "run" && measurement.entityId === selectedRunRecord.id)
    : null;
  const notice = measureNotice(calibrationLineage.measurementIssue, !calibration.locked, { measured: takeoffMeasurements.length, assigned: takeoffMeasurements.filter((m) => m.itemId).length });
  // Locking the scale on this sheet opens the tool row (it starts collapsed while the tools are disabled). Moving between sheets does not.
  const lockWatch = useRef({ locked: calibration.locked, sheet: s.sheet });
  useEffect(() => {
    const before = lockWatch.current;
    if (calibration.locked && !before.locked && s.sheet === before.sheet) window.dispatchEvent(new CustomEvent("xray:expand-top-row", { detail: "measure-tools" }));
    lockWatch.current = { locked: calibration.locked, sheet: s.sheet };
  }, [calibration.locked, s.sheet]);
  return (
    <div className="measure-workspace">
      <div className="measure-main-column">
        <PrintedScaleAction part="ready" />
        <CadViewScaleAction />
        <EvidenceHighlightNotice />
        <LineworkStatus />
        {s.historyNote ? <p className="linework-status text-muted" role="status" data-state="history">{s.historyNote}</p> : null}
        <AdjustableTopRow id="measure-tools" label="Measurement tools" minHeight={34} defaultCollapsed={!calibration.locked} contains="Run, Area, Gate, Marker, Rectangle, Circle, Arc, Angle, Snap">
          <fieldset className="measure-tools" aria-label="Measurement tools" title={measuringBlockedReason(calibration.locked, calibrationLineage.measurementIssue) ?? undefined} disabled={!sourceReady || !sourceIdentityReady || legacyReadOnly || !calibration.locked || Boolean(calibrationLineage.measurementIssue)} data-tour-id="measure-tools">
            <button type="button" className="pill" aria-pressed={s.tool === "length"} title={GLOSSARY.run} onClick={() => s.setTool("length")}>Run <kbd>L</kbd></button>
            <button type="button" className="pill" aria-pressed={s.tool === "area"} onClick={() => s.setTool("area")}>Area <kbd>A</kbd></button>
            <button type="button" className="pill" aria-pressed={s.tool === "count"} title={GLOSSARY.gate} onClick={() => s.setTool("count")}>Gate <kbd>C</kbd></button>
            <button type="button" className="pill" aria-pressed={s.tool === "marker"} title={GLOSSARY.marker} onClick={() => s.setTool("marker")}>Marker <kbd>K</kbd></button>
            <button type="button" className="pill" aria-pressed={s.tool === "rect"} onClick={() => s.setTool("rect")} title="Click two opposite corners">Rectangle <kbd>R</kbd></button>
            <button type="button" className="pill" aria-pressed={s.tool === "circle"} onClick={() => s.setTool("circle")} title="Click the centre, then a point on the edge">Circle <kbd>E</kbd></button>
            <button type="button" className="pill" aria-pressed={s.tool === "arc"} onClick={() => s.setTool("arc")} title="Click the start, a point on the curve, then the end">Arc <kbd>B</kbd></button>
            <button type="button" className="pill" aria-pressed={s.tool === "angle"} onClick={() => s.setTool("angle")} title="Click the end of one arm, the corner, then the end of the other arm">Angle <kbd>N</kbd></button>
            <button type="button" className="pill" aria-pressed={s.snappingEnabled} onClick={() => s.toggleSnapping(s.job.id)}>Snap <kbd>S</kbd></button>
            <button type="button" className="pill" aria-pressed={s.angleLock !== "off"} onClick={s.cycleAngleLock}
              title="Hold a trace on an axis (Ortho) or on set angles (Polar). Press O to change.">
              {s.angleLock === "off" ? "Angle free" : s.angleLock === "ortho" ? "Ortho" : "Polar"} <kbd>O</kbd>
            </button>
            {s.angleLock === "polar" && (
              <label className="measure-polar-step">
                <span className="sr-only">Polar angle step</span>
                <select aria-label="Polar angle step" value={s.polarStepDeg} onChange={(e) => s.setPolarStepDeg(Number(e.target.value))}>
                  {POLAR_STEPS.map((step) => <option key={step} value={step}>{step}°</option>)}
                </select>
              </label>
            )}
            <span className="measure-tools-spacer" />
            <button type="button" className="pill" onClick={() => s.commitPending()} disabled={s.pending.length < (isShapeTool(s.tool) ? SHAPE_CLICKS[s.tool] : s.tool === "area" ? 3 : 2)} title={s.tool === "none" ? "Pick a measurement tool (Run, Area, Gate, etc.) first." : `Click at least ${isShapeTool(s.tool) ? SHAPE_CLICKS[s.tool] : s.tool === "area" ? 3 : 2} points on the plan before finishing.`}>Finish trace</button>
            <button type="button" className="pill" onClick={() => { s.clearPending(); s.setTool("none"); }}>Cancel</button>
          </fieldset>
        </AdjustableTopRow>
        {!source && !isUploadDisabled() && <EmptyStateActionCards onGo={s.setPane} compact />}
        {legacyReadOnly ? <div className="integrity-notice" role="status"><strong>Saved measurements need source-coordinate recovery</strong><span>These older coordinates are preserved read-only. They cannot prove alignment to this source or authorize quantities. Export the current manifest in Proof before a reviewed retrace; automatic conversion is unavailable.</span><button type="button" className="pill" onClick={()=>s.setPane("proof")}>Open Proof for export</button></div> : null}
        {!legacyReadOnly && notice ? <div className="integrity-notice" role={notice.alert ? "alert" : "status"}><strong>{notice.title}</strong><span>{notice.body}</span>{notice.needsScale && source?.kind === "pdf" ? (() => { const convertedImage = isRasterConvertedDocument(activeDocument, source); return <button type="button" className="pill" data-testid="notice-scale-link" disabled={convertedImage} title={convertedImage ? "Printed scale is unavailable for an image you imported (its paper size is unknown). Use two-point calibration instead." : undefined} onClick={() => showScaleCard()}>{convertedImage ? "Use two-point calibration" : "Apply printed scale"}</button>; })() : null}{notice.needsScale && source ? <button type="button" className="pill" data-testid="measure-fix-calibration-btn" onClick={() => { const el = document.querySelector<HTMLInputElement>(".calibration-panel input[type='text']"); el?.scrollIntoView({ block: "center" }); el?.focus({ preventScroll: true }); }}>Fix: Enter known distance</button> : null}{notice.review ? <button type="button" className="pill" onClick={() => window.dispatchEvent(new CustomEvent("xray:open-project-menu"))}>Review drawing register</button> : null}</div> : null}
        {s.calibrationError ? <IntegrityNotice title="Calibration needs attention" message={s.calibrationError} /> : null}
        {s.traceError ? <IntegrityNotice title="Trace needs attention" message={s.traceError} /> : null}
        {s.documentError ? <IntegrityNotice title="Plan source needs attention" message={s.documentError} /> : null}
        <SheetBookmarks />
        <ResizableMeasurePlan>
        <DocumentPreview binary={source} pageIndex={s.sheet} className="measure-document-preview" zoom={s.zoom2d} pan={s.pan2d} showSource={s.showSrc} onSourceReady={setSourceReady}>
          {(page)=><PlanCanvas
            interactive
            sourceMode="overlay"
            sourceBounds={page?.bounds ?? null}
            legacyReadOnly={legacyReadOnly}
            calibrationCaptureActive={Boolean(s.calibrationCapture)}
            calibrationPoints={s.calibrationCapture?.points ?? []}
            onCalibrationPoint={s.addCalibrationPoint}
            selectedRunId={s.selectedRunId}
            selectedAreaId={s.selectedAreaId}
            selectedGateId={s.selectedGateId}
            selectedVertexIndex={s.selectedVertexIndex}
            editMode={editMode}
            onSelectRun={s.selectRun}
            onSelectVertex={s.selectVertex}
            onMoveVertex={s.moveRunVertex}
            onSelectArea={s.selectSourceArea}
            onMoveAreaVertex={(id, ringIndex, vertexIndex, point, revision) => s.updateSourceArea(id, revision, { kind: "vertex", ringIndex, vertexIndex, point })}
          />}
        </DocumentPreview>
        </ResizableMeasurePlan>
        <MarkupList />
        <SourceAreaEditor sourceReady={sourceReady && sourceIdentityReady && !legacyReadOnly} editing={editMode === "move"} onEdit={() => { s.setTool("none"); setEditMode("move"); }} />
        <div data-tour-id="quantities-panel">
          <Suspense fallback={<LazyPaneFallback label="Loading quantities…" />}>
            <TakeoffItemsPanel />
          </Suspense>
        </div>
      </div>
      <fieldset className="measure-inspector-boundary" disabled={!sourceReady || !sourceIdentityReady || legacyReadOnly}><MeasureInspector selectedRun={selectedRun} sourceReady={sourceReady && sourceIdentityReady} legacyReadOnly={legacyReadOnly} lineage={calibrationLineage} editMode={editMode} onEditModeChange={(mode) => { s.setTool("none"); setEditMode(mode); }} verifiedRunQuantity={selectedRunMeasurement?.quantity ?? null} historicalRun={selectedRunMeasurement?.historicalRun} runQuantityReason={selectedRunMeasurement?.reason ?? null} /></fieldset>
    </div>
  );
}

function editableRun(run: ReturnType<typeof useStudio.getState>["job"]["runs"][number]): EditableFenceRun {
  return { ...run, revision: run.revision ?? 1, grossLengthM: run.grossLengthM ?? run.lengthM, gateDeductionM: run.gateDeductionM ?? 0, netLengthM: run.netLengthM ?? run.lengthM };
}

function placedGate(gate: GateRecord): PlacedGate {
  return { ...gate, revision: gate.revision ?? 1, segmentIndex: gate.segmentIndex ?? null, segmentT: gate.segmentT ?? null };
}

function MeasureInspector({ selectedRun, sourceReady = false, legacyReadOnly = false, lineage, editMode, onEditModeChange, verifiedRunQuantity, historicalRun, runQuantityReason }: { selectedRun: EditableFenceRun | null; sourceReady?: boolean; legacyReadOnly?: boolean; lineage: CalibrationLineage; editMode: TraceEditMode; onEditModeChange: (mode: TraceEditMode) => void; verifiedRunQuantity?: number | null; historicalRun?: import("./tracing.ts").RunLengthSummary; runQuantityReason?: string | null }) {
  const s = useStudio();
  const [distanceValue, setDistanceValue] = useState("");
  // U-11 delivery 3: the known distance starts in feet when imperial is chosen, and follows the choice while the default is untouched.
  const [unit, setUnit] = useState<CalibrationInputUnit>(() => currentUnitSystem() === "imperial" ? "ft" : "m");
  const unitSystem = useUnitSystem();
  useEffect(() => { setUnit((current) => unitSystem === "imperial" && current === "m" ? "ft" : unitSystem === "metric" && current === "ft" ? "m" : current); }, [unitSystem]);
  const [mergeTargetRunId, setMergeTargetRunId] = useState<string | null>(null);
  const [mergeFirstEndpoint, setMergeFirstEndpoint] = useState<TraceMergeEndpoint>("end");
  const [mergeSecondEndpoint, setMergeSecondEndpoint] = useState<TraceMergeEndpoint>("start");
  const selectedGateRecord = s.selectedGateId ? s.job.gates.find((gate) => gate.id === s.selectedGateId) ?? null : null;
  const selectedGate = selectedGateRecord ? placedGate(selectedGateRecord) : null;
  const sheetRuns = s.job.runs.filter((run) => run.sheet === s.sheet).map(editableRun);
  const sheetGates = s.job.gates.filter((gate) => gate.sheet === s.sheet);

  function createCalibrationCandidate() {
    if (s.calibrationCapture?.points.length !== 2) return;
    s.upsertManualCalibrationCandidate({
      // U-11 delivery 3: feet and inches (13' 1 1/2") are read by the same check that guards the box; a plain number reads as before.
      distance: { value: (() => { const read = checkKnownDistance(distanceValue, unit); return read.ok ? read.value : Number(distanceValue); })(), unit },
      coordinateSpace: "source-page-v1",
      provenance: { method: "two-point", evidence: `Sheet ${s.sheet + 1} manual known distance`, documentId: s.job.activeDocumentId },
    });
  }

  useEffect(() => {
    if (s.calibrationCapture?.points.length === 2) createCalibrationCandidate();
  }, [s.calibrationCapture?.points.length]);

  function insertAfterSelected() {
    if (!selectedRun || s.selectedVertexIndex === null) return;
    const segmentIndex = Math.min(s.selectedVertexIndex, selectedRun.points.length - 2);
    const first = selectedRun.points[segmentIndex];
    const second = selectedRun.points[segmentIndex + 1];
    if (!first || !second) return;
    s.insertRunVertex(selectedRun.id, segmentIndex, { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 });
  }

  return (
    <aside className="measure-inspector" data-tour-id="calibration-panel" aria-label="Measure inspector">
      <CalibrationPanel
        disabled={!sourceReady || legacyReadOnly}
        compatibilityBlocked={legacyReadOnly}
        lineage={lineage}
        sheetNumber={s.sheet + 1}
        calibration={s.currentCalibration}
        captureActive={Boolean(s.calibrationCapture)}
        capturedPoints={s.calibrationCapture?.points.length ?? 0}
        distanceValue={distanceValue}
        unit={unit}
        onDistanceValueChange={setDistanceValue}
        onUnitChange={setUnit}
        onStartCapture={s.startCalibrationCapture}
        onCancelCapture={s.cancelCalibrationCapture}
        onSelectCandidate={s.resolveCalibrationCandidate}
        onLock={() => s.lockCurrentCalibration()}
        onUnlock={s.unlockCurrentCalibration}
        onUnlockAndClearSheet={s.unlockAndClearSheetMeasurements}
        onLockAxes={s.lockCalibrationAxes}
        onRemoveScaleZone={(zoneId) => { s.removeScaleZone(zoneId); }}
        error={s.calibrationError}
      />
      <PrintedScaleAction part="apply" />
      {s.tool !== "none" ? <p className="text-xs text-muted" role="status">Drawing tool active; choose an edit mode to leave drawing.</p> : null}
      <TraceEditorPanel
        selectedRun={selectedRun}
        verifiedRunQuantity={verifiedRunQuantity}
        historicalRun={historicalRun}
        runQuantityReason={runQuantityReason}
        selectedGate={selectedGate}
        selectedVertexIndex={s.selectedVertexIndex}
        editMode={editMode}
        canUndo={s.traceUndoStack.length > 0}
        canRedo={s.traceRedoStack.length > 0}
        mergeRunOptions={sheetRuns}
        mergeTargetRunId={mergeTargetRunId}
        mergeFirstEndpoint={mergeFirstEndpoint}
        mergeSecondEndpoint={mergeSecondEndpoint}
        gateRunOptions={sheetRuns}
        onUndo={s.undoTrace}
        onRedo={s.redoTrace}
        onEditModeChange={onEditModeChange}
        onSelectVertex={(vertexIndex) => selectedRun && s.selectVertex(selectedRun.id, vertexIndex)}
        onInsertAfterSelectedVertex={insertAfterSelected}
        onRemoveSelectedVertex={() => selectedRun && s.selectedVertexIndex !== null && s.removeRunVertex(selectedRun.id, s.selectedVertexIndex)}
        onSplitAtSelectedVertex={() => selectedRun && s.selectedVertexIndex !== null && s.splitRun(selectedRun.id, s.selectedVertexIndex)}
        onMergeTargetRunChange={setMergeTargetRunId}
        onMergeFirstEndpointChange={setMergeFirstEndpoint}
        onMergeSecondEndpointChange={setMergeSecondEndpoint}
        onMergeRuns={() => selectedRun && mergeTargetRunId && s.mergeRuns({ firstRunId: selectedRun.id, firstEndpoint: mergeFirstEndpoint, secondRunId: mergeTargetRunId, secondEndpoint: mergeSecondEndpoint })}
        onGateSpecificationChange={s.updateGateSpecification}
        onGateRunChange={(gateId, _expectedRevision, runId) => {
          const gate = sheetGates.find((entry) => entry.id === gateId);
          if (gate && runId) s.upsertGate({ ...gate, id: gate.id, runId, widthM: gate.widthM ?? 1, point: gate.point });
        }}
        onRemoveGate={(gateId) => s.removeGate(gateId)}
      />
      {editMode === "insert" && s.tool === "none" ? <p className="text-xs text-muted">Select a vertex, then use Insert after to add a midpoint next to it.</p> : null}
      {selectedRun ? <SpecificationPanel run={selectedRun} onUpdate={s.updateRunSpecification} error={s.photoError} quantity={constructionRunQuantity(s.job, selectedRun, hasVerifiedActivePlanIdentity(s))} /> : (
        <section className="inspector-empty"><span className="eyebrow">Run specification</span><strong>Select a run</strong><p>Choose a measured run on the plan to record the construction evidence required for review.</p></section>
      )}
      <section className="measure-photo-summary">
        <span className="eyebrow">Photo evidence</span>
        <strong>{s.job.photos.length} attached</strong>
        <p>{safeErrorText(s.photoError, "Full captions, links, hashes and ordering are managed in Proof.")}</p>
        <button type="button" className="button button-secondary" onClick={() => s.setPane("proof")}>Open Proof</button>
      </section>
    </aside>
  );
}

function SketchPane() {
  // Design opens on the part the person was last in; with no source plan to annotate, or only X-Ray's own export of the design, it opens on the architectural workspace.
  const s = useStudio();
  const plan = activePlanForCurrentProject(s);
  const startMode = () => initialDesignMode(readDesignMode(window.localStorage, s.job.id), Boolean(plan), isAuthoredDesignExportName(plan?.name));
  const [architect, setArchitectMode] = useState(() => startMode() === "architect");
  const modeFor = useRef(s.job.id);
  useEffect(() => { if (modeFor.current !== s.job.id) { modeFor.current = s.job.id; setArchitectMode(startMode() === "architect"); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.job.id]);
  const setArchitect = (next: boolean) => { setArchitectMode(next); writeDesignMode(window.localStorage, s.job.id, next ? "architect" : "source"); };
  useEffect(() => {
    const openArchitect = () => setArchitect(true);
    window.addEventListener("xray:open-architect-workspace", openArchitect);
    return () => window.removeEventListener("xray:open-architect-workspace", openArchitect);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.job.id]);
  return <><nav className="takeoff-filters" aria-label="Sketch workspaces"><button className="pill" data-sketch-tab="architect" aria-pressed={architect} onClick={()=>setArchitect(true)}>Architectural workspace</button><button className="pill" data-sketch-tab="source" aria-pressed={!architect} onClick={()=>setArchitect(false)}>Source annotations</button></nav>{architect?<Suspense fallback={<LazyPaneFallback label="Loading architectural workspace…" />}><ArchitectWorkspace/></Suspense>:<SourceSketchPane/>}</>;
}

function SourceSketchPane() {
  const s = useStudio();
  const source = activePlanForCurrentProject(s);
  const [sourceReady, setSourceReady] = useState(false);
  const scopedSourceReady = sourceReady && Boolean(source);
  const calibration = s.currentCalibration;
  const calibrationLineage = calibrationLineageForSheet(s.job, s.sheet);
  const legacyReadOnly = calibration.coordinateSpace !== "source-page-v1" && (calibration.candidates.length > 0 || calibration.locked || s.job.runs.some(run => run.sheet === s.sheet));
  const sketchBlockedReason = !scopedSourceReady
    ? "Open a drawing in Drawings first to draw source-linked annotations."
    : legacyReadOnly
      ? "Legacy measurements are read-only; export the current manifest in Proof."
      : !calibration.locked
        ? "Lock the sheet scale in Takeoff > Measure before drawing annotations."
        : calibrationLineage.measurementIssue ?? null;
  return (
    <>
      {!source && !isUploadDisabled() && <EmptyStateActionCards onGo={s.setPane} compact />}
      <div className="flex gap-2">
        <button type="button" className="pill" disabled={!scopedSourceReady || legacyReadOnly || !calibration.locked || Boolean(calibrationLineage.measurementIssue)} title={sketchBlockedReason ?? undefined} aria-pressed={s.tool === "sketch"} onClick={() => s.setTool("sketch")}>
          Manual layer
        </button>
        <button type="button" className="pill" disabled={!scopedSourceReady || legacyReadOnly || !calibration.locked || Boolean(calibrationLineage.measurementIssue)} title={sketchBlockedReason ?? undefined} onClick={() => s.commitPending()}>
          Commit trace <kbd className="ml-1 text-xs opacity-70 font-mono bg-white/10 px-1 py-0.5 rounded">Enter</kbd>
        </button>
        <button type="button" className="pill" onClick={() => s.clearPending()}>
          Cancel <kbd className="ml-1 text-xs opacity-70 font-mono bg-white/10 px-1 py-0.5 rounded">Esc</kbd>
        </button>
      </div>
      <p className="text-muted">Draw source-linked annotation paths on the original plan, then commit the trace.</p>
      <PrintedScaleAction />
        <CadViewScaleAction />
        <EvidenceHighlightNotice />
      {(!calibration.locked || legacyReadOnly) && <div className="integrity-notice" role="status"><strong>Calibrate this source before drawing</strong><span>Sketch points use the original page coordinates and its locked scale.</span><button type="button" className="pill" onClick={() => s.setPane("measure")}>Open Measure to calibrate</button></div>}
      {calibrationLineage.measurementIssue && !legacyReadOnly && <div className="integrity-notice" role="alert"><strong>Sketching paused · drawing lineage needs attention</strong><span>{calibrationLineage.measurementIssue}</span><button type="button" className="pill" onClick={() => window.dispatchEvent(new CustomEvent("xray:open-project-menu"))}>Review drawing register</button></div>}
      {s.calibrationError && <IntegrityNotice title="Calibration needs attention" message={s.calibrationError} />}
      <SheetBookmarks />
      <DocumentPreview binary={source} pageIndex={s.sheet} className="measure-document-preview" zoom={s.zoom2d} pan={s.pan2d} showSource={s.showSrc} onSourceReady={setSourceReady}>
        {(page) => <PlanCanvas interactive sourceMode="overlay" sourceBounds={page?.bounds ?? null} legacyReadOnly={legacyReadOnly} />}
      </DocumentPreview>
      <MarkupList />
    </>
  );
}

function ComponentsPane() {
  const s = useStudio();
  const projectId = useStudio((state) => state.job.id);
  const active = s.job.documents.find(d => d.id === s.job.activeDocumentId);
  // Default to Project material takeoff (quantities) rather than the synthetic structural bolt/connection trial, unless the user explicitly opened the connection trial source.
  const [projectMaterials, setProjectMaterials] = useState(() => active?.sha256 !== CONNECTION_SOURCE.sha256);
  const assistantReview = useLiveAssistant((state) =>
    assistantReviewForProject(state.review, projectId),
  );
  useEffect(() => { if (assistantReview) setProjectMaterials(true); }, [assistantReview]);
  const source = useSourceComponents();
  const switcher=<nav className="takeoff-filters" aria-label="Component workspaces"><button className="pill" aria-pressed={projectMaterials} onClick={()=>setProjectMaterials(true)}>Project material takeoff</button><button className="pill" aria-pressed={!projectMaterials} onClick={()=>setProjectMaterials(false)}>Components & source trials</button></nav>;
  if(projectMaterials)return <>{switcher}<div data-tour-id="quantities-panel"><ProjectMaterialsPanel key={s.job.id}/></div></>;
  if (active?.sha256 === CONNECTION_SOURCE.sha256) return <>{switcher}<ConnectionTrialPanel key={`${s.job.id}:${active.id}`} /></>;
  if (active?.sha256 === ALTITUDE_SHA) return <>{switcher}<OpenConnectionTrial /><SourceTakeoffPanel key={`${s.job.id}:${active.id}`} /></>;
  if (active?.cadView) return <>{switcher}<CadEngineQuantities key={`${s.job.id}:${active.id}`} /></>;
  if (source.available) return <>{switcher}<OpenConnectionTrial /><SourceComponentsList /></>;
  return <>{switcher}<OpenConnectionTrial /><ComponentInventoryPane /></>;
}

function ComponentInventoryPane() {
  const s = useStudio();
  const [expandedConnections, setExpandedConnections] = useState<Record<string, boolean>>({});
  const [tradeInput, setTradeInput] = useState("");

  const inventory = s.componentInventory;
  const typesMap = useMemo(() => new Map(inventory.types.map((t) => [t.id, t])), [inventory.types]);
  const evidenceMap = useMemo(() => new Map(inventory.evidence.map((e) => [e.id, e])), [inventory.evidence]);

  const toggleConnection = (id: string) => {
    setExpandedConnections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const connections = useMemo(
    () => inventory.instances.filter((inst) => inst.parentAssemblyInstanceId === null),
    [inventory.instances],
  );

  const fasteners = useMemo(
    () => inventory.instances.filter((inst) => inst.parentAssemblyInstanceId !== null),
    [inventory.instances],
  );

  const childBoltsByParent = useMemo(() => {
    const map = new Map<string, typeof inventory.instances>();
    for (const inst of inventory.instances) {
      if (inst.parentAssemblyInstanceId) {
        const list = map.get(inst.parentAssemblyInstanceId) ?? [];
        list.push(inst);
        map.set(inst.parentAssemblyInstanceId, list);
      }
    }
    return map;
  }, [inventory.instances]);

  // Total unresolved properties across all inventory instances
  const totalUnresolved = useMemo(() => {
    return inventory.instances.reduce((sum, inst) => sum + inst.unresolvedProperties.length, 0);
  }, [inventory.instances]);

  const unresolvedInstancesCount = useMemo(() => {
    return inventory.instances.filter((inst) => inst.unresolvedProperties.length > 0).length;
  }, [inventory.instances]);

  // Filter logic: hierarchical so fastener filtering retains parent connections with child fasteners
  const filteredConnections = useMemo(() => {
    return connections.filter((conn) => {
      const compType = typesMap.get(conn.typeId);
      const children = childBoltsByParent.get(conn.id) ?? [];

      // Discipline check: matches if parent matches OR any child matches
      if (s.componentFilterDiscipline !== "all") {
        const parentMatches = compType?.discipline === s.componentFilterDiscipline;
        const childMatches = children.some(
          (c) => typesMap.get(c.typeId)?.discipline === s.componentFilterDiscipline,
        );
        if (!parentMatches && !childMatches) return false;
      }

      // Category check: matches if parent matches OR any child matches
      if (s.componentFilterCategory !== "all") {
        const parentMatches = compType?.category === s.componentFilterCategory;
        const childMatches = children.some(
          (c) => typesMap.get(c.typeId)?.category === s.componentFilterCategory,
        );
        if (!parentMatches && !childMatches) return false;
      }

      if (s.componentSearchQuery.trim()) {
        const q = s.componentSearchQuery.toLowerCase().trim();
        const markMatch = conn.displayMark.toLowerCase().includes(q);
        const nameMatch = compType?.standardName.toLowerCase().includes(q) ?? false;
        const gridMatch = conn.spatial.nearestGrid?.toLowerCase().includes(q) ?? false;
        const childMatch = children.some(
          (c) =>
            c.displayMark.toLowerCase().includes(q) ||
            (typesMap.get(c.typeId)?.standardName.toLowerCase().includes(q) ?? false),
        );
        if (!markMatch && !nameMatch && !gridMatch && !childMatch) return false;
      }
      return true;
    });
  }, [connections, typesMap, s.componentFilterDiscipline, s.componentFilterCategory, s.componentSearchQuery, childBoltsByParent]);

  return (
    <div className="components-workspace flex flex-col gap-3">
      {/* Persistence Error Recovery Banner */}
      {s.inventoryPersistenceError && (
        <div className="rounded-2xl border border-amber-500/50 bg-amber-500/15 p-3 text-xs flex flex-wrap items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-4 text-amber-500 shrink-0" />
            <div>
              <p className="font-semibold">{s.inventoryPersistenceError}</p>
              <p className="text-xs text-muted">
                {s.inventoryRecoveryBlocked
                  ? "Saved data is protected. Restore it, or explicitly replace this project's inventory with an empty one."
                  : "Your latest edits are still in this session. Retry saving to keep them after reload."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="pill text-xs bg-paper hover:bg-paper/80 font-medium"
              onClick={() => s.inventoryRecoveryBlocked ? s.loadCurrentInventory() : s.saveCurrentInventory()}
            >
              {s.inventoryRecoveryBlocked ? "Retry restore" : "Retry save"}
            </button>
            <button
              type="button"
              className="pill text-xs bg-amber-600 text-white hover:bg-amber-700 font-medium"
              onClick={() => {
                if (window.confirm("Replace this project's saved component inventory with an empty inventory? Other project files and inventories will not be changed.")) {
                  s.replaceInventoryWithEmpty();
                }
              }}
            >
              Replace with empty inventory
            </button>
          </div>
        </div>
      )}

      {/* Active project inventory heading */}
      <div className="rounded-2xl border border-line bg-card p-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">Component inventory</span>
            <span className="rounded bg-navy/10 px-1.5 py-0.5 text-xs font-medium text-ink">{displayProjectName(s.job.name)}</span>
          </div>
          <p className="mt-1 text-xs text-muted">
            Project-bound records only. Add components from this project's reviewed source evidence.
          </p>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div className="rounded-2xl bg-card p-3">
          <span className="kicker">Total instances</span>
          <b className="mt-1 block text-2xl tracking-tight">{inventory.instances.length}</b>
          <span className="text-xs text-muted">spatial entities</span>
        </div>
        <div className="rounded-2xl bg-card p-3">
          <span className="kicker">Root components</span>
          <b className="mt-1 block text-2xl tracking-tight">{connections.length}</b>
          <span className="text-xs text-muted">Recorded in this project</span>
        </div>
        <div className="rounded-2xl bg-card p-3">
          <span className="kicker">Assembly children</span>
          <b className="mt-1 block text-2xl tracking-tight">{fasteners.length}</b>
          <span className="text-xs text-muted">Recorded in this project</span>
        </div>
        <div className="rounded-2xl bg-card p-3">
          <span className="kicker">Evidence bindings</span>
          <b className="mt-1 block text-2xl tracking-tight">{inventory.evidence.length}</b>
          <span className="text-xs text-muted">Source references attached</span>
        </div>
        <div className={`rounded-2xl p-3 border transition-colors ${
          totalUnresolved > 0 ? "bg-amber-500/10 border-amber-500/30" : "bg-card border-line"
        }`}>
          <span className="kicker">Unresolved RFIs</span>
          <b className={`mt-1 block text-2xl tracking-tight ${totalUnresolved > 0 ? "text-amber-600 dark:text-amber-400" : ""}`}>
            {totalUnresolved}
          </b>
          <span className={`text-xs ${totalUnresolved > 0 ? "text-amber-700 dark:text-amber-300 font-medium" : "text-muted"}`}>
            {totalUnresolved === 0 ? "No unresolved fields recorded" : `${unresolvedInstancesCount} item${unresolvedInstancesCount > 1 ? "s" : ""} pending`}
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-card px-3 py-2 border border-line">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="kicker mr-1">Discipline:</span>
          {(["all", "structural", "architectural", "mechanical"] as const).map((d) => (
            <button
              key={d}
              type="button"
              className={`pill text-xs capitalize ${s.componentFilterDiscipline === d ? "bg-navy text-on-navy font-semibold" : ""}`}
              onClick={() => s.setComponentFilterDiscipline(d)}
            >
              {d}
            </button>
          ))}
          <span className="kicker mx-1">|</span>
          <span className="kicker mr-1">Category:</span>
          {(["all", "connection", "fastener"] as const).map((c) => (
            <button
              key={c}
              type="button"
              className={`pill text-xs capitalize ${s.componentFilterCategory === c ? "bg-navy text-on-navy font-semibold" : ""}`}
              onClick={() => s.setComponentFilterCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted pointer-events-none" />
            <input
              className="rounded-full border border-line bg-paper pl-8 pr-3 py-1.5 text-xs text-ink placeholder:text-muted focus:outline-none focus:border-cyan"
              placeholder="Search marks, types, grids..."
              value={s.componentSearchQuery}
              onChange={(e) => s.setComponentSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Hierarchical Component Tree */}
      <div className="space-y-2">
        {connections.length === 0 ? (
          <div className="rounded-2xl bg-card p-6 text-center text-muted">
            <strong className="block text-ink">No components recorded for this project.</strong>
            <span className="mt-1 block text-xs">Add components after reviewing this project's source evidence. The inventory starts empty.</span>
          </div>
        ) : filteredConnections.length === 0 ? (
          <div className="rounded-2xl bg-card p-6 text-center text-muted">
            No components match the selected discipline or search filter.
          </div>
        ) : (
          filteredConnections.map((conn) => {
            const compType = typesMap.get(conn.typeId);
            const childBolts = childBoltsByParent.get(conn.id) ?? [];
            const appliedRuleIds = new Set(childBolts.flatMap((child) =>
              child.quantityBasis.method === "detail-rule" ? [child.quantityBasis.ruleId] : [],
            ));
            const ruleSummary = inventory.assemblyRules
              .filter((rule) => appliedRuleIds.has(rule.id))
              .flatMap((rule) => rule.childQuotas.map((quota) =>
                `${quota.count}× ${typesMap.get(quota.typeId)?.standardName ?? quota.typeId}`,
              ))
              .join("; ");
            const isAutoExpanded = s.componentFilterCategory === "fastener" || Boolean(s.componentSearchQuery.trim());
            const isExpanded = expandedConnections[conn.id] ?? isAutoExpanded;
            const isSelected = s.selectedComponentId === conn.id;

            const displayedChildBolts = childBolts.filter((c) => {
              const cType = typesMap.get(c.typeId);
              if (s.componentFilterDiscipline !== "all" && cType?.discipline !== s.componentFilterDiscipline) return false;
              if (s.componentFilterCategory !== "all" && cType?.category !== s.componentFilterCategory) return false;
              if (s.componentSearchQuery.trim()) {
                const q = s.componentSearchQuery.toLowerCase().trim();
                const markMatch = c.displayMark.toLowerCase().includes(q);
                const nameMatch = cType?.standardName.toLowerCase().includes(q) ?? false;
                const parentMarkMatch = conn.displayMark.toLowerCase().includes(q);
                if (!markMatch && !nameMatch && !parentMarkMatch) return false;
              }
              return true;
            });

            const connUnresolved = conn.unresolvedProperties.length;
            const childUnresolved = childBolts.reduce((sum, c) => sum + c.unresolvedProperties.length, 0);
            const branchUnresolved = connUnresolved + childUnresolved;

            return (
              <div
                key={conn.id}
                className={`rounded-2xl border transition-colors ${
                  isSelected ? "border-cyan bg-card/80 shadow-plane" : "border-line bg-card"
                }`}
              >
                {/* Connection Row */}
                <div
                  className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between p-3.5 cursor-pointer hover:bg-paper/40 rounded-t-2xl"
                  onClick={() => s.selectComponent(conn.id)}
                >
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="p-1 text-muted hover:text-ink rounded"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleConnection(conn.id);
                      }}
                      aria-label={isExpanded ? "Collapse bolts" : "Expand bolts"}
                    >
                      {isExpanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                    </button>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <b className="font-mono text-sm tracking-tight">{conn.displayMark}</b>
                        <span className="rounded bg-navy/10 dark:bg-white/10 px-2 py-0.5 text-xs font-medium">
                          {compType?.standardName ?? "Column Connection"}
                        </span>
                        <span className="text-xs font-mono text-muted">
                          Grid {conn.spatial.nearestGrid ?? "B-?"} &bull; EL +12.00m
                        </span>
                        {branchUnresolved > 0 && (
                          <span className="rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-xs font-medium flex items-center gap-1">
                            <AlertTriangle className="size-3 text-amber-500" />
                            {branchUnresolved} RFI{branchUnresolved > 1 ? "s" : ""}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <span>{compType?.materialGrade}</span>
                        <span>&bull;</span>
                        <span>{ruleSummary ? `Detail Rule: ${ruleSummary}` : "Direct component count"}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {conn.evidenceIds.map((eId) => {
                      const ev = evidenceMap.get(eId);
                      if (!ev) return null;
                      return (
                        <span
                          key={eId}
                          className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-mono text-muted"
                          title={ev.notes}
                        >
                          {ev.viewKind === "detail"
                            ? `Detail${ev.detailTag ? ` · ${ev.detailTag}` : ""} · p${ev.pageIndex + 1}`
                            : `${ev.viewKind === "plan" ? "Plan" : "Section"} · p${ev.pageIndex + 1}`}
                        </span>
                      );
                    })}
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      conn.review.status === "verified"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/15 text-amber-800 dark:text-amber-200"
                    }`}>
                      {conn.review.status === "stale_revision" ? "Needs re-review" : conn.review.status}
                    </span>
                  </div>
                </div>

                {/* Child Bolts (1:N Expansion) */}
                {isExpanded && (displayedChildBolts.length > 0 || (s.componentFilterCategory === "all" && childBolts.length > 0)) && (
                  <div className="border-t border-line/60 bg-paper/30 px-4 py-2.5 rounded-b-2xl">
                    <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted flex items-center justify-between">
                      <span>
                        {s.componentFilterCategory === "fastener"
                          ? `Filtered fasteners (${displayedChildBolts.length})`
                          : `Expanded assembly children (${childBolts.length})`}
                      </span>
                      <span className="font-mono text-xs text-muted">Quantity Basis: DETAIL_RULE (1:N)</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {(displayedChildBolts.length > 0 ? displayedChildBolts : childBolts).map((bolt) => {
                        const boltType = typesMap.get(bolt.typeId);
                        const isBoltSelected = s.selectedComponentId === bolt.id;
                        return (
                          <div
                            key={bolt.id}
                            className={`flex items-center justify-between rounded-xl px-3 py-2 cursor-pointer transition-colors border ${
                              isBoltSelected ? "border-cyan bg-card font-medium" : "border-line/60 bg-card/60 hover:bg-card"
                            }`}
                            onClick={(e) => {
                              e.stopPropagation();
                              s.selectComponent(bolt.id);
                            }}
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-ink">{bolt.displayMark}</span>
                              <span className="text-xs text-muted">{boltType?.standardName ?? "Unspecified component type"}</span>
                              {bolt.unresolvedProperties.length > 0 && (
                                <span className="rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 text-xs font-medium flex items-center gap-0.5">
                                  <AlertTriangle className="size-2.5" />
                                  {bolt.unresolvedProperties.length} RFI
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="rounded bg-navy/10 dark:bg-white/10 px-2 py-0.5 text-xs font-mono text-muted">
                                Assembly child
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Ad-hoc Trades & Specifications (Preserving backward compatibility) */}
      <div className="mt-4 rounded-2xl border border-line bg-card p-4">
        <h3 className="kicker mb-1">Ad-hoc Trade & Assembly Notes</h3>
        <p className="text-muted text-xs mb-3">
          Custom trades from job evidence. Retained for job notes and manual component registries.
        </p>
        <form
          className="flex gap-2 mb-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (tradeInput.trim()) {
              s.addTrade(tradeInput.trim());
              setTradeInput("");
            }
          }}
        >
          <input
            className="flex-1 rounded-full border border-line bg-paper px-3 py-1.5 text-xs"
            placeholder="Add trade or specification note"
            value={tradeInput}
            onChange={(e) => setTradeInput(e.target.value)}
          />
          <button type="submit" className="pill-dark text-xs">
            Add note
          </button>
        </form>
        {s.trades.length > 0 && (
          <ul className="space-y-1.5">
            {s.trades.map((t) => (
              <li key={t.id} className="flex items-center justify-between rounded-xl bg-paper px-3 py-2 text-xs">
                <div>
                  <b>{t.name}</b>
                  <p className="text-muted text-xs">{t.note}</p>
                </div>
                <button type="button" className="pill text-xs" onClick={() => s.removeTrade(t.id)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ModelPane({
  ribbonHost,
  engineeringLaunch,
  buildingLaunch,
  inDemoFolder,
  onOpenDemoFolder,
  onExitDemoFolder,
}: {
  ribbonHost: HTMLDivElement | null;
  engineeringLaunch: {
    discipline: EngineeringDisciplineId;
    jurisdiction?: "AU" | "NZ";
    commercialSub?: "J" | "W" | "O";
    seq: number;
  } | null;
  buildingLaunch: {
    buildingId: string;
    jurisdiction?: "AU" | "NZ";
    seq: number;
  } | null;
  inDemoFolder: boolean;
  onOpenDemoFolder: (options?: { view?: "engineering" | "building"; buildingId?: string }) => void;
  onExitDemoFolder: () => void;
}) {
  const s = useStudio();
  const binary = activePlanForCurrentProject(s);
  const cad = useCadViewFor(binary);
  useReportBusy("source-model", cad.status === "loading");
  const [chosenMode, setChosenMode] = useState<ModelPaneMode | null>(
    pendingUniversalTabOpen ? "universal" : buildingLaunch ? "building" : engineeringLaunch ? "engineering" : null
  );
  const [studyScope, setStudyScope] = useState<string | null>(null);
  const currentScope = JSON.stringify([s.job.id, s.job.activeDocumentId, inDemoFolder, buildingLaunch?.seq]);
  const studyOpen = studyScope === currentScope && !isUploadDisabled();
  const setMode = useCallback((next: ModelPaneMode) => {
    setStudyScope(null);
    setChosenMode(next);
  }, []);
  // A file picker or an async import must never follow a project or source switch.
  useEffect(() => { setStudyScope(null); }, [currentScope]);
  useEffect(() => {
    if (pendingUniversalTabOpen) {
      pendingUniversalTabOpen = false;
      setMode("universal");
    }
    const onOpenUniversal = () => {
      pendingUniversalTabOpen = false;
      setMode("universal");
    };
    window.addEventListener(OPEN_UNIVERSAL_TAB_EVENT, onOpenUniversal);
    return () => window.removeEventListener(OPEN_UNIVERSAL_TAB_EVENT, onOpenUniversal);
  }, [setMode]);
  useEffect(() => {
    if (engineeringLaunch) setMode("engineering");
  }, [engineeringLaunch, setMode]);
  useEffect(() => {
    if (buildingLaunch) setMode("building");
  }, [buildingLaunch, setMode]);
  useEffect(() => {
    const onPresentMode = () => setMode("building");
    const onModelView = (ev: Event) => {
      const target = (ev as CustomEvent<{ target?: string }>).detail?.target;
      if (target === "source-model") setMode("source");
      else if (target === "building-viewer") setMode("building");
      else if (target === "local-study") {
        setChosenMode("building");
        setStudyScope(currentScope);
      }
    };
    window.addEventListener("xray:open-present-mode", onPresentMode);
    window.addEventListener("xray:open-model-view", onModelView);
    return () => {
      window.removeEventListener("xray:open-present-mode", onPresentMode);
      window.removeEventListener("xray:open-model-view", onModelView);
    };
  }, [setMode, currentScope]);
  useEffect(() => {
    if (hasPendingQuoteTraceTo3d(s.job.id)) setMode("building");
    return subscribeQuoteTraceTo3d((payload) => {
      if (payload.projectId === s.job.id) setMode("building");
    });
  }, [s.job.id, setMode]);
  const effectiveDemoFolder = inDemoFolder || isEngineerDemoMode();
  const rawMode = defaultModelPaneMode(binary?.kind, chosenMode);
  const mode = !effectiveDemoFolder && rawMode === "engineering" ? "building" : rawMode;
  // R-08: Source-linked components (and engineering/universal viewers) publish no building camera either.
  useEffect(() => {
    if (mode === "source") markModelShown(false);
    else if (mode !== "building") markModelShown(false);
  }, [mode]);
  const document = s.job.documents.find((item) => item.id === s.job.activeDocumentId);
  const drawingName = document?.name ?? displayProjectName(s.job.name);
  const emptySourceMessage = !document || document.source === "sample"
    ? "No source drawing is open in this project. Import a drawing to see its sheets and build a source-linked model."
    : cad.view?.presentationModelError ?? (binary?.kind === "dxf" && cad.status === "none"
      ? "This CAD sheet has no saved engine view yet. Re-import it to generate a source-linked model from its own components."
      : null);

  return <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5" data-tour-id="model-viewer">
    {inDemoFolder && (
      <div className="demo-folder-banner" data-testid="demo-folder-banner" role="status">
        <div className="demo-folder-banner-copy">
          <span className="demo-folder-badge">DEMO FOLDER</span>
          <span>{DEMO_FOLDER_ISOLATION_NOTE}</span>
        </div>
        <div className="demo-folder-banner-actions">
          <button
            type="button"
            className={`pill ${mode === "engineering" ? "on" : ""}`}
            onClick={() => onOpenDemoFolder({ view: "engineering" })}
          >
            Engineering 3D
          </button>
          {DEMO_REFERENCE_MODELS.map((refModel) => (
            <button
              key={refModel.id}
              type="button"
              className={`pill ${mode === "building" && buildingLaunch?.buildingId === refModel.id ? "on" : ""}`}
              data-demo-reference-model={refModel.id}
              onClick={() => onOpenDemoFolder({ view: "building", buildingId: refModel.id })}
            >
              {refModel.label}
            </button>
          ))}
          <button
            type="button"
            className="pill"
            data-testid="exit-demo-folder-btn"
            onClick={onExitDemoFolder}
          >
            Back to {displayProjectName(s.job.name)}
          </button>
        </div>
      </div>
    )}
    {ribbonHost && createPortal(
      <ModelViewMenu mode={mode} demo={effectiveDemoFolder} onMode={setMode} studyOpen={studyOpen}
        onStudy={() => { setChosenMode("building"); setStudyScope(studyOpen ? null : currentScope); }} />,
      ribbonHost,
    )}
    {mode === "universal" && !isUploadDisabled() ? (
      <Suspense fallback={<LazyPaneFallback label="Loading BIM importer…" />}>
        <UniversalModelImportPanel />
      </Suspense>
    ) : mode === "engineering" ? (
      <div data-tour-id="engineering-studio" className="flex min-h-0 flex-1 flex-col">
        {effectiveDemoFolder ? (
          <Suspense fallback={<LazyPaneFallback label="Loading Engineering 3D…" />}>
            <EngineeringStudio3D
              key={
                engineeringLaunch
                  ? `${engineeringLaunch.discipline}-${engineeringLaunch.jurisdiction ?? "AU"}-${engineeringLaunch.commercialSub ?? "J"}-${engineeringLaunch.seq}`
                  : "default"
              }
              initialDiscipline={engineeringLaunch?.discipline ?? "roofs"}
              initialJurisdiction={engineeringLaunch?.jurisdiction ?? "AU"}
              initialCommercialSub={engineeringLaunch?.commercialSub ?? "J"}
            />
          </Suspense>
        ) : (
          <section className="demo-folder-gate-card" data-testid="engineering-demo-gate-card">
            <span className="kicker">Sample isolation</span>
            <h2>Engineering 3D &amp; Reference 3D examples</h2>
            <p>{DEMO_FOLDER_GATE_COPY}</p>
            <button
              type="button"
              className="pill"
              data-testid="open-demo-folder-btn"
              onClick={() => onOpenDemoFolder({ view: "engineering" })}
            >
              Open Demo folder
            </button>
          </section>
        )}
      </div>
    ) : mode === "building" ? (
      <Suspense fallback={<LazyPaneFallback label="Loading 3D building viewer…" />}>
        <SourceBuildingViewer
          studyRequest={studyOpen ? 1 : 0}
          onCloseStudy={() => setStudyScope(null)}
          key={buildingLaunch ? `${buildingLaunch.buildingId}-${buildingLaunch.seq}` : "default-building"}
          initialBuildingId={effectiveDemoFolder ? buildingLaunch?.buildingId : undefined}
          initialJurisdiction={effectiveDemoFolder ? buildingLaunch?.jurisdiction : undefined}
          inDemoFolder={effectiveDemoFolder}
          onOpenDemoFolder={() => onOpenDemoFolder({ view: "building" })}
        />
      </Suspense>
    ) : cad.status === "loading" ? (
      <section className="flex min-h-96 flex-1 items-center justify-center rounded-panel border border-line bg-paper p-8 text-center" role="status">
        <div><p className="kicker">Source model</p><h2 className="mt-3 text-lg font-semibold">Reading components from {drawingName}</h2><p className="mt-2 text-sm text-muted">The drawing is checked against its saved source identity before display.</p></div>
      </section>
    ) : cad.status === "error" ? (
      <section className="flex min-h-96 flex-1 flex-col items-center justify-center rounded-panel border border-line bg-paper p-8 text-center" role="alert">
        <p className="kicker">Source model unavailable</p><h2 className="mt-3 text-lg font-semibold">The drawing could not be verified for this view</h2><p className="mt-2 max-w-xl text-sm text-muted">{cad.error}</p>
      </section>
    ) : (
      <Suspense fallback={<LazyPaneFallback label="Loading source 3D model…" />}>
        <SourceModelViewer
          model={cad.view?.presentationModel ?? null}
          planName={drawingName}
          message={emptySourceMessage}
        />
      </Suspense>
    )}
  </div>;
}

function ModelViewMenu({ mode, demo, onMode, studyOpen, onStudy }: {
  mode: ModelPaneMode;
  demo: boolean;
  onMode: (mode: ModelPaneMode) => void;
  studyOpen: boolean;
  onStudy: () => void;
}) {
  const menu = useStudioMenu<HTMLDivElement>();
  const label = { building: "Building", source: "Components", engineering: "Engineering", universal: "3D / BIM" }[mode];
  const choose = (next: ModelPaneMode) => {
    menu.setOpen(false);
    menu.trigger.current?.focus();
    onMode(next);
  };
  return <>
    <div className="model-view-menu" ref={menu.root}>
      <button type="button" data-testid="model-view-menu-toggle" ref={menu.trigger}
        aria-expanded={menu.open} aria-controls="model-view-options" aria-label={`Model views, ${label}`}
        onClick={() => menu.setOpen(value => !value)}>
        <span>{label}</span><ChevronDown size={14} aria-hidden="true" />
      </button>
      <div id="model-view-options" hidden={!menu.open}>
        <nav role="tablist" aria-label="Model views" aria-orientation="vertical" onKeyDown={event => {
          const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
          const index = tabs.indexOf(event.target as HTMLButtonElement);
          if (index < 0 || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : -1) + tabs.length) % tabs.length;
          tabs[next]?.focus();
        }}>
          <button type="button" className="pill" role="tab" aria-selected={mode === "source"} title={GLOSSARY.sourceLinked} onClick={() => choose("source")}>
            Source-linked components
          </button>
          <button type="button" className="pill" role="tab" aria-selected={mode === "building"} title={GLOSSARY.existingBuilding} onClick={() => choose("building")}>
            Existing building visualisation
          </button>
          {demo && (
            <button type="button" className="pill" role="tab" aria-selected={mode === "engineering"} data-engineering-studio-tab="true" onClick={() => choose("engineering")}>
              Engineering 3D
            </button>
          )}
          {!isUploadDisabled() && (
            <button type="button" className="pill" role="tab" aria-selected={mode === "universal"} data-universal-model-tab="true" onClick={() => choose("universal")}>
              Import 3D / BIM
            </button>
          )}
        </nav>
        <div className="model-view-explanation">
          <Info size={16} aria-hidden="true" />
          <p className="text-xs text-muted" data-testid="model-views-hint">{MODEL_VIEWS_HINT}</p>
        </div>
      </div>
    </div>
    <button type="button" data-testid="open-study" onClick={onStudy} disabled={isUploadDisabled()} aria-pressed={studyOpen}
      title={isUploadDisabled() ? "Local file imports are disabled" : studyOpen ? "Close local study" : "Open a local Python facade study"}>
      <FolderOpen size={15} aria-hidden="true" /> Local study
    </button>
  </>;
}

function Stage() {
  const s = useStudio();
  const canvasRef = useRef<HTMLDivElement>(null);
  const [heightText, setHeightText] = useState(() => String(s.height));
  const [heightError, setHeightError] = useState<string | null>(null);
  useEffect(() => {
    setHeightText(String(s.height));
    setHeightError(null);
  }, [s.height]);

  function saveStill() {
    const canvas = canvasRef.current?.querySelector("canvas");
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `xray-sheet-${s.sheet + 1}.png`;
    a.click();
  }

  return (
    <div
      ref={canvasRef}
      className={`stage relative h-full min-h-[320px] overflow-hidden rounded-[18px] ${s.skin === "paper" ? "paper bg-paper text-ink" : "bg-navy text-paper"}`}
    >
      {!s.chromeHidden && (
        <div className="absolute inset-x-0 top-0 z-10 flex flex-wrap items-center gap-1.5 bg-gradient-to-b from-navy/90 to-transparent px-3 py-2 font-mono text-xs uppercase tracking-[0.12em]">
          <span className="text-cbar">Local presentation geometry</span>
          <span className="text-cbar">Presentation height (m)</span>
          <input
            aria-label="Presentation height (m)"
            data-testid="stage-height-input"
            className="w-16 rounded-full bg-navy px-2.5 py-1.5 text-paper"
            type="number"
            min={0}
            max={1000}
            step={0.1}
            value={heightText}
            aria-invalid={heightError ? true : undefined}
            aria-describedby={heightError ? "stage-height-error" : undefined}
            onChange={(e) => {
              const raw = e.target.value;
              setHeightText(raw);
              setHeightError(null);
              const check = guardNumericInput(raw, { mode: "nonnegative", max: 1000, label: "Presentation height", unit: "m" });
              if (check.ok) s.setHeight(check.value);
            }}
            onBlur={(e) => {
              const check = guardNumericInput(e.currentTarget.value, { mode: "nonnegative", max: 1000, label: "Presentation height", unit: "m" });
              if (!check.ok) {
                setHeightError(check.error);
                setHeightText(String(s.height));
                return;
              }
              setHeightError(null);
              setHeightText(String(check.value));
              if (check.value !== s.height) s.setHeight(check.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
          />
          {heightError && (
            <span id="stage-height-error" role="alert" data-testid="stage-height-error" className="text-xs text-paper" style={{ background: "#991b1b", padding: "2px 8px", borderRadius: "999px", fontSize: "12px" }}>
              {heightError}
            </span>
          )}
          <button type="button" className="stage-btn" aria-pressed={s.showSrc} onClick={() => s.toggle("showSrc", s.job.id)}>
            Reference lines
          </button>
          <button type="button" className="stage-btn" aria-pressed={s.showBld} onClick={() => s.toggle("showBld")}>
            Building
          </button>
          <button type="button" className="stage-btn" aria-pressed={s.showRoof} onClick={() => s.toggle("showRoof")}>
            Roof
          </button>
          <button type="button" className="stage-btn" aria-pressed={s.showSurfaces} onClick={() => s.toggleSurfaces()}>
            Shaded Surfaces
          </button>
          <button type="button" className="stage-btn" aria-pressed={s.showMan} onClick={() => s.toggle("showMan", s.job.id)}>
            Manual layer
          </button>
          <span className="text-cbar ml-1">Storeys</span>
          <select
            className="rounded-full bg-navy px-2 py-1 text-paper"
            value={s.floors}
            onChange={(e) => s.setFloors(Number(e.target.value))}
          >
            <option value={1}>1 Storey</option>
            <option value={2}>2 Storeys</option>
            <option value={3}>3 Storeys</option>
            <option value={4}>4 Storeys</option>
            <option value={8}>8 Storeys</option>
            <option value={16}>16 Storeys</option>
            <option value={25}>25 Storeys</option>
            <option value={40}>40 Storeys</option>
          </select>
          {s.floors > 1 && (
            <>
              <button
                type="button"
                className="stage-btn"
                aria-pressed={s.explodeFloors > 0}
                onClick={() => s.setExplodeFloors(s.explodeFloors > 0 ? 0 : 1.2)}
                title="Explode storeys vertically"
              >
                Explode {s.explodeFloors > 0 ? "ON" : "OFF"}
              </button>
              <select
                className="rounded-full bg-navy px-2 py-1 text-paper"
                value={s.activeFloor === null ? "all" : String(s.activeFloor)}
                onChange={(e) => s.setActiveFloor(e.target.value === "all" ? null : Number(e.target.value))}
                title="Isolate specific storey level"
              >
                <option value="all">All Levels</option>
                {Array.from({ length: s.floors }, (_, i) => (
                  <option key={i} value={i}>
                    {i === 0 ? "Ground (L0)" : `Level ${i} (L${i})`}
                  </option>
                ))}
              </select>
            </>
          )}
          <button type="button" className="stage-btn" aria-pressed={s.pose === "standing"} onClick={() => s.stand()}>
            Stand 3D
          </button>
          <button type="button" className="stage-btn" aria-pressed={s.pose === "laid"} onClick={() => s.lay()}>
            Lay Flat
          </button>
          <span className="flex-1" />
          <button type="button" className="stage-btn" aria-pressed={s.cam === "plan"} onClick={() => s.setCam("plan")}>
            Plan
          </button>
          <button type="button" className="stage-btn" aria-pressed={s.cam === "iso"} onClick={() => s.setCam("iso")}>
            Isometric
          </button>
          <button type="button" className="stage-btn" onClick={() => s.fit()}>
            Fit
          </button>
          <button type="button" className="stage-btn" onClick={saveStill}>
            Save still
          </button>
          <span className="flex items-center gap-1" title="Canvas colour">
            <button
              type="button"
              className={`size-3.5 rounded-full border-2 bg-navy ${s.skin === "navy" ? "border-cyan" : "border-transparent"}`}
              aria-label="Charcoal canvas"
              onClick={() => s.setSkin("navy", s.job.id)}
            />
            <button
              type="button"
              className={`size-3.5 rounded-full border-2 bg-paper ${s.skin === "paper" ? "border-cyan" : "border-transparent"}`}
              aria-label="Paper canvas"
              onClick={() => s.setSkin("paper", s.job.id)}
            />
          </span>
          <button type="button" className="stage-btn grid size-7 place-items-center p-0" title="Lift menu — full canvas" onClick={() => s.lift()}>
            <ChevronUp className="size-3.5" />
          </button>
        </div>
      )}
      {s.chromeHidden && (
        <button
          type="button"
          className="stage-btn absolute top-2 right-2 z-10 grid size-7 place-items-center p-0"
          title="Restore menu"
          onClick={() => s.lift()}
        >
          <ChevronUp className="size-3.5 rotate-180" />
        </button>
      )}
      {!s.chromeHidden && (
        <>
          <p className="pointer-events-none absolute top-16 left-3.5 z-[2] font-mono text-xs tracking-wider text-cbar">
            Presentation controls affect only this local wireframe. They never create quantities or source evidence.
          </p>
          <div className="pointer-events-none absolute top-[86px] left-3.5 z-[2] font-mono text-xs uppercase tracking-[0.16em] text-cbar">
            <div>Local presentation geometry</div>
            <div>{s.pose === "standing" ? "3D wireframe · standing" : "Wireframe · laid flat"}</div>
            <div className="pointer-events-auto mt-2 flex gap-3 text-paper">
              <Swatch on={s.showSrc} onClick={() => s.toggle("showSrc", s.job.id)} color="bg-cyan" label="reference lines" />
              <Swatch on={s.showBld} onClick={() => s.toggle("showBld")} color="bg-cyan" label="building" />
              <Swatch on={s.showRoof} onClick={() => s.toggle("showRoof")} color="bg-roof" label="roof" />
              <Swatch on={s.showMan} onClick={() => s.toggle("showMan", s.job.id)} color="bg-manual" label="manual" />
              <span className={s.height > 0 && s.showMan ? "" : "opacity-35"}>
                <i className="mr-1.5 inline-block size-2 bg-extrude" />
                extruded
              </span>
            </div>
          </div>
        </>
      )}
      <IsoCanvas />
    </div>
  );
}

function Swatch({ on, onClick, color, label }: { on: boolean; onClick: () => void; color: string; label: string }) {
  return (
    <button type="button" className={`bg-transparent p-0 tracking-inherit ${on ? "" : "opacity-35"}`} onClick={onClick}>
      <i className={`mr-1.5 inline-block size-2 ${color}`} />
      {label}
    </button>
  );
}

function RightRail() {
  const s = useStudio();
  const plan = activePlanForCurrentProject(s);
  const source = useSourceComponents();
  if (s.pane === "proof") return <ProofRightRail />;
  if (s.pane === "cost") return <CostRightRail />;
  if (s.pane === "components") {
    if (!s.persistenceHydrated || s.persistenceRecoveryBlocked || s.componentInventory.projectId !== s.job.id) {
      return (
        <aside className="studio-right-rail overflow-auto border-l border-line p-3" aria-label="Component inspector">
          <span className="kicker">Component Inspector</span>
          <p className="mt-2 text-xs text-muted">
            {!s.persistenceHydrated
              ? "Waiting for the active project to finish restoring."
              : "Project inventory is unavailable until its saved data is restored."}
          </p>
        </aside>
      );
    }
    return source.available ? <SourceComponentsInspector /> : <ComponentsRightRail />;
  }
  return (
    <aside className="studio-right-rail overflow-auto border-l border-line p-3">
      <div className="mb-2 flex items-start justify-between">
        <h2 className="kicker">Model readiness</h2>
        <button type="button" className="pill" onClick={() => s.toggle("rightCollapsed")}>
          Collapse
        </button>
      </div>
      <p className="text-muted">Track what the current pane can prove.</p>
      <div className="mt-2.5 rounded-[14px] bg-card p-3">
        <Row a="Verified plan bytes" b={plan ? "Ready" : "Missing"} />
        <Row a="Source verification" b={plan ? "SHA-256" : "Pending"} />
        <Row a="Semantic graph" b="Not evidenced" />
      </div>
      <div className="mt-2.5 rounded-[14px] bg-card p-3">
        <div className="kicker">Current boundary</div>
        <p className="mt-2">
          The local presentation viewer is available. It does not prove that plan bytes, vector identities, or semantic
          solids are verified; those require the source-integrity and CAD/IFC contracts.
        </p>
        <div className="kicker mt-2.5">On this sheet</div>
        <p className="mt-2">
          {plan
            ? `Source page ${s.sheet + 1}. Drawing type and material quantities require review of this source.`
            : "Open a source drawing to inspect its pages and evidence."}
        </p>
        {s.trades.length > 0 && (
          <>
            <div className="kicker mt-2.5">Trades on this job</div>
            <ul className="mt-1">
              {s.trades.map((t) => (
                <li key={t.id}>{t.name}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </aside>
  );
}

function ComponentsRightRail() {
  const s = useStudio();
  const inventory = s.componentInventory;
  const typesMap = useMemo(() => new Map(inventory.types.map((t) => [t.id, t])), [inventory.types]);
  const evidenceMap = useMemo(() => new Map(inventory.evidence.map((e) => [e.id, e])), [inventory.evidence]);

  const selected = useMemo(
    () => inventory.instances.find((i) => i.id === s.selectedComponentId) ?? null,
    [inventory.instances, s.selectedComponentId],
  );

  const selectedType = selected ? typesMap.get(selected.typeId) : null;

  return (
    <aside className="studio-right-rail overflow-auto border-l border-line p-3" aria-label="Component inspector">
      <div className="mb-2 flex items-start justify-between">
        <div>
          <span className="kicker">Component Inspector</span>
          <h2 className="text-sm font-semibold">{selected ? selected.displayMark : "No selection"}</h2>
        </div>
        <button type="button" className="pill text-xs" onClick={() => s.toggle("rightCollapsed")}>
          Collapse
        </button>
      </div>

      {!selected ? (
        <div className="rounded-2xl bg-card p-4 text-center text-muted text-xs">
          Select any connection or bolt in the component tree to inspect its engineering properties and multi-view drawing provenance.
        </div>
      ) : (
        <div className="space-y-3 text-xs">
          {/* Status and Identification Card */}
          <div className="rounded-2xl bg-card p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-ink">{selected.displayMark}</span>
              <div className="flex items-center gap-1.5">
                {selected.unresolvedProperties.length > 0 && (
                  <span className="rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-xs font-medium flex items-center gap-1">
                    <AlertTriangle className="size-2.5" />
                    {selected.unresolvedProperties.length} RFI
                  </span>
                )}
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
                  selected.review.status === "verified"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                }`}>
                  {selected.review.status === "stale_revision" ? "Needs re-review" : selected.review.status}
                </span>
              </div>
            </div>
            <Row a="Type Name" b={selectedType?.standardName ?? selected.typeId} />
            <Row a="Category" b={selectedType?.category ?? "Structural"} />
            <Row a="Material" b={selectedType?.materialGrade ?? "Grade 350"} />
            <Row a="Revision" b={`Rev ${selected.revision}`} />
            <Row a="Stable ID" b={selected.stableIdentifier} />
            <Row
              a="RFI Status"
              b={
                selected.unresolvedProperties.length > 0
                  ? `${selected.unresolvedProperties.length} unresolved property requirement${selected.unresolvedProperties.length > 1 ? "s" : ""}`
                  : "Fully parameterized (0 RFIs)"
              }
            />
          </div>

          {/* Unresolved Engineering Properties / RFIs Alert Card */}
          {selected.unresolvedProperties.length > 0 && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2 text-amber-900 dark:text-amber-200">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-xs flex items-center gap-1.5">
                  <AlertTriangle className="size-3.5 text-amber-500" />
                  Unresolved Properties ({selected.unresolvedProperties.length})
                </span>
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-xs font-mono font-medium">RFI Required</span>
              </div>
              <p className="text-xs text-muted">
                This component has unresolved engineering parameters that require clarification:
              </p>
              <ul className="space-y-1">
                {selected.unresolvedProperties.map((prop) => (
                  <li key={prop} className="flex items-center gap-2 text-xs font-mono bg-paper/70 dark:bg-black/30 rounded-lg px-2.5 py-1.5 border border-amber-500/20">
                    <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
                    <span className="break-all">{prop}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Spatial Coordinates Card */}
          <div className="rounded-2xl bg-card p-3 space-y-1.5">
            <span className="kicker">Spatial Location</span>
            <Row a="Building" b="Main Hospital Building" />
            <Row a="Storey" b="Level 03 (Storey-Lvl3)" />
            <Row a="Elevation" b={selected.spatial.position ? `+${selected.spatial.position.z.toFixed(2)}m` : "+12.00m"} />
            <Row a="Nearest Grid" b={selected.spatial.nearestGrid ?? "B-Line"} />
            {selected.spatial.position && (
              <Row
                a="Coordinates (X,Y,Z)"
                b={`${selected.spatial.position.x.toFixed(1)}, ${selected.spatial.position.y.toFixed(1)}, ${selected.spatial.position.z.toFixed(1)}`}
              />
            )}
          </div>

          {/* Quantity & Rule Topology */}
          <div className="rounded-2xl bg-card p-3 space-y-1.5">
            <span className="kicker">Quantity Basis</span>
            <Row
              a="Method"
              b={selected.quantityBasis.method === "detail-rule" ? "Detail Assembly Rule (1:N)" : "Direct Drawing Count"}
            />
            {selected.quantityBasis.method === "detail-rule" && (
              <>
                <Row a="Assembly Rule" b={selected.quantityBasis.ruleId} />
                <Row a="Parent Connection" b={selected.parentAssemblyInstanceId ?? "None"} />
              </>
            )}
          </div>

          {/* Multi-View Drawing Evidence */}
          <div className="rounded-2xl bg-card p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="kicker">Drawing Evidence ({selected.evidenceIds.length})</span>
              <span className="text-xs text-muted">Multi-view linked</span>
            </div>
            {selected.evidenceIds.map((eId) => {
              const ev = evidenceMap.get(eId);
              if (!ev) return null;
              const targetDoc = s.job.documents.find((d) => d.id === ev.documentId);
              const isCurrentDoc = s.job.activeDocumentId === ev.documentId;
              const hashMatch = !targetDoc?.sha256 || !ev.sha256 || targetDoc.sha256 === ev.sha256;
              const canNavigate = Boolean(targetDoc && hashMatch);

              return (
                <div key={eId} className="rounded-xl border border-line/70 bg-paper/60 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-ink">
                      {ev.viewKind === "detail"
                        ? `Detail${ev.detailTag ? ` · ${ev.detailTag}` : ""} · page ${ev.pageIndex + 1}`
                        : `${ev.viewKind === "plan" ? "Plan" : "Section"} · page ${ev.pageIndex + 1}`}
                    </span>
                    <button
                      type="button"
                      disabled={!canNavigate}
                      title={
                        !targetDoc
                          ? `Document '${ev.documentId}' is not imported in this project workspace.`
                          : !hashMatch
                            ? `Document hash mismatch. Expected: ${ev.sha256}`
                            : isCurrentDoc
                              ? `Navigate to page ${ev.pageIndex + 1}`
                              : `Switch to '${targetDoc.name}' and open page ${ev.pageIndex + 1}`
                      }
                      className={`pill text-xs flex items-center gap-1 ${
                        canNavigate
                          ? "text-cyan hover:underline cursor-pointer"
                          : "text-muted/60 cursor-not-allowed opacity-60"
                      }`}
                      onClick={async () => {
                        if (!canNavigate) return;
                        if (!isCurrentDoc && targetDoc) {
                          try {
                            await s.selectDocument(ev.documentId);
                          } catch {
                            return;
                          }
                        }
                        s.setSheet(ev.pageIndex);
                        s.setPane("sheets");
                      }}
                    >
                      <ExternalLink className="size-3" />
                      {!targetDoc ? "Doc not imported" : !hashMatch ? "Hash mismatch" : "View in Sheets"}
                    </button>
                  </div>
                  <p className="text-xs text-muted">{ev.notes}</p>
                  <div className="text-xs font-mono text-muted/80 flex items-center justify-between">
                    <span>Page index: {ev.pageIndex + 1}</span>
                    <span>View: {ev.viewKind}</span>
                  </div>
                  <div className="text-xs font-mono text-muted/60 truncate" title={`Document ID: ${ev.documentId}`}>
                    Doc ID: {ev.documentId} {ev.sha256 ? `(${ev.sha256.slice(0, 8)}...)` : ""}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}

function CostRightRail() {
  const s = useStudio();
  const snapshot = s.bomState.snapshot;
  const document = s.job.documents.find((entry) => entry.id === s.job.activeDocumentId && entry.source !== "sample");
  const generalRuns = s.job.runs.filter((run) => run.specification.construction && run.specification.constructionEnabled !== false);
  if (!s.job.runs.length) return <aside className="studio-right-rail overflow-auto border-l border-line p-3">
    {isUploadDisabled() ? (
      <>
        <h2 className="kicker">Live High-Rise Takeoff Summary</h2>
        <p className="text-xs text-muted">Curated engineering numbers synced across 3D models &amp; worksheets (uploads disabled in demo mode).</p>
        <div className="rail-register mt-2.5">
          <Row a="Tower GFA (10F)" b="4,050 m²" />
          <Row a="Total Concrete" b="1,737 m³" />
          <Row a="Reinforcing Steel" b="234.5 t" />
          <Row a="Curtain Wall" b="2,835 m²" />
          <Row a="Connected Elec." b="142.8 kW" />
          <Row a="Diversified Elec." b="109.7 kW" />
          <Row a="Max V-Drop (88m)" b="2.84% (< 5%)" />
          <Row a="Fire OH2 Demand" b="1,330 L/min" />
        </div>
        <div className="mt-3 flex flex-col gap-2">
          <button type="button" className="pill" onClick={() => dispatchOpenTakeoffPack("AU")}>
            Open Full Takeoff Pack &amp; CSV ↗
          </button>
          <button type="button" className="pill" onClick={() => dispatchDemoTourAction({ type: "navigate-discipline", discipline: "highrise", jurisdiction: "AU" })}>
            Open High-Rise 3D Cutaway
          </button>
          <button type="button" className="pill" onClick={() => dispatchDemoTourAction({ type: "navigate-building", buildingId: "crown-wharf", jurisdiction: "AU" })}>
            Open Illustrative 28F Tower Demo
          </button>
        </div>
      </>
    ) : (
      <>
        <h2 className="kicker">Project pricing</h2>
        <p>Import supplier rates, review their units and commercial basis, then apply selected rates to a priced worksheet.</p>
        <p>Enter quantities explicitly. Each worksheet line retains its supplier and price-book revision. Drawing measurements and assembly calculations remain separate until reviewed.</p>
        <div className="rail-register mt-2.5"><Row a="Project" b={displayProjectName(s.job.name)} /><Row a="Source" b={document?.name ?? "No drawing required for a price book"} /></div>
        <MeasuredGeometryEvidence />
      </>
    )}
  </aside>;
  if (generalRuns.length) return <aside className="studio-right-rail overflow-auto border-l border-line p-3">
    <h2 className="kicker">Quantity scope</h2>
    <p>General runs report gross measured geometry. Material assemblies, waste, package dimensions and specified weights require separate inputs.</p>
    <div className="rail-register mt-2.5">
      <Row a="General runs" b={String(generalRuns.length)} />
      <Row a="Approved runs" b={String(generalRuns.filter((run) => run.review.status === "approved").length)} />
      <Row a="Assembly quantities" b="Require reviewed rules" />
    </div>
    <p>{document?.name ?? "Import a source drawing."}</p>
    <MeasuredGeometryEvidence />
  </aside>;
  return (
    <aside className="studio-right-rail overflow-auto border-l border-line p-3">
      <div className="mb-2 flex items-start justify-between">
        <h2 className="kicker">BOM readiness</h2>
        <button type="button" className="pill" onClick={() => s.toggle("rightCollapsed")}>Collapse</button>
      </div>
      <p className="text-muted">The current quantity result stays bound to its evidence and recipe revisions.</p>
      <div className="rail-register mt-2.5">
        <Row a="Verified plan" b={document?.sha256 ? "SHA-256" : "Missing"} />
        <Row a="Job revision" b={snapshot ? String(snapshot.binding.jobRevision) : String(s.job.revision)} />
        <Row a="Ruleset" b={snapshot ? `${snapshot.binding.ruleset.id}@${snapshot.binding.ruleset.version}` : "Not run"} />
        <Row a="Quantity state" b={snapshot ? (s.bomState.invalidation ? "Stale" : "Current") : "Not built"} />
      </div>
      <div className="rail-register mt-2.5">
        <div className="kicker">Commercial boundary</div>
        <p className="mt-2">This mode proves material quantities and their calculation lineage. It does not apply supplier rates, tax, margins, or send anything externally.</p>
        <div className="kicker mt-2.5">Source</div>
        <p className="mt-2">{document?.name ?? "Import and verify a source plan before preparing quantities."}</p>
      </div>
      <MeasuredGeometryEvidence />
    </aside>
  );
}

/** Coordinated source geometry; selecting a shape never grants evidence authority. */
function MeasuredGeometryEvidence() {
  const s = useStudio();
  const source = activePlanForCurrentProject(s);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const sourceReady = Boolean(source && hasVerifiedActivePlanIdentity(s));
  const entities = useMemo(() => qsMeasuredGeometry(s.job, s.sheet, sourceReady), [s.job, s.sheet, sourceReady]);
  const visibleRuns = useMemo(() => s.job.runs.filter(run => run.sheet === s.sheet), [s.job.runs, s.sheet]);
  const areas = useMemo(() => entities.filter(entity => entity.areaGeometry), [entities]);
  const selected = entities.find(entity => entity.entityId === highlighted);
  const present = Boolean(selected);
  const chooseEntity = (id: string) => {
    if (!entities.some(entity => entity.entityId === id)) return;
    setHighlighted(id);
    if (areas.some(area => area.entityId === id)) s.selectSourceArea(id);
    else s.selectRun(id);
  };

  useEffect(() => {
    const onHighlight = (event: Event) => {
      const request = qsHighlightRequestSchema.safeParse((event as CustomEvent).detail);
      if (!request.success) return;
      const current = useStudio.getState();
      const area = current.job.annotations?.find(area => area.id === request.data.entityId && area.kind === "area" && area.measurement && area.sheet === current.sheet && area.documentId === current.job.activeDocumentId);
      if (!area && !current.job.runs.some(run => run.id === request.data.entityId && run.sheet === current.sheet)) return;
      setHighlighted(request.data.entityId);
      if (area) current.selectSourceArea(area.id);
      else current.selectRun(request.data.entityId);
    };
    window.addEventListener(QS_HIGHLIGHT_EVENT, onHighlight);
    return () => window.removeEventListener(QS_HIGHLIGHT_EVENT, onHighlight);
  }, []);

  const [planHeight, setPlanHeight] = useState<number>(() => readStoredSurfaceHeight("xray:evidence-plan-height", 400));
  const [modelHeight, setModelHeight] = useState<number>(() => readStoredSurfaceHeight("xray:evidence-model-height", 360));

  const startSurfaceDrag = (
    storageKey: string,
    currentHeight: number,
    setHeight: (next: number) => void,
  ) => (event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startY = event.clientY;
    const startH = currentHeight;
    let latest = startH;
    const onMove = (moveEvent: PointerEvent) => {
      latest = Math.max(200, Math.min(900, Math.round(startH + (moveEvent.clientY - startY))));
      setHeight(latest);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      writeStoredSurfaceHeight(storageKey, latest);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const nudgeSurfaceHeight = (
    storageKey: string,
    currentHeight: number,
    setHeight: (next: number) => void,
    delta: number,
  ) => {
    const next = Math.max(200, Math.min(900, currentHeight + delta));
    setHeight(next);
    writeStoredSurfaceHeight(storageKey, next);
  };

  return (
    <section className="evidence-geometry-preview" data-testid="qs-evidence-preview">
      <div className="kicker">Measured geometry</div>
      <p className="mt-2">{present
        ? `Showing ${selected?.label ?? highlighted} in plan and 3D. Selection is not verification.`
        : highlighted === null
          ? "Activate a measured item to highlight the geometry it was measured from."
          : "That entity is not present in this project's geometry."}</p>
      {selected?.areaGeometry && <button type="button" className="pill" onClick={() => { s.selectSourceArea(selected.entityId); s.setPane("measure"); }}>Edit highlighted source area</button>}
      <div className="evidence-geometry-surfaces">
        <div>
          <div className="evidence-surface-header">
            <span className="evidence-surface-label">2D measured plan</span>
            <span className="evidence-surface-height-hint">{planHeight} px · drag bottom edge to resize</span>
          </div>
          <div
            className="evidence-surface-frame"
            data-qs-highlight-surface="plan-2d"
            data-testid="qs-evidence-plan"
            data-highlighted-entity={present ? highlighted : undefined}
            style={{ height: `${planHeight}px` }}
          >
            <DocumentPreview binary={source} pageIndex={s.sheet} zoom={s.zoom2d} pan={s.pan2d}>
              {(page) => <PlanCanvas interactive={false} sourceMode="overlay" sourceBounds={page?.bounds ?? null}
                selectedRunId={present && !selected?.areaGeometry ? highlighted : null} selectedAreaId={present && selected?.areaGeometry ? highlighted : null} />}
            </DocumentPreview>
          </div>
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize 2D measured plan height"
            aria-valuenow={planHeight}
            aria-valuemin={200}
            aria-valuemax={900}
            tabIndex={0}
            data-testid="qs-evidence-plan-resizer"
            className="evidence-resize-handle"
            title="Drag up or down to adjust 2D plan height (double-click to reset)"
            onPointerDown={startSurfaceDrag("xray:evidence-plan-height", planHeight, setPlanHeight)}
            onDoubleClick={() => { setPlanHeight(400); writeStoredSurfaceHeight("xray:evidence-plan-height", 400); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); nudgeSurfaceHeight("xray:evidence-plan-height", planHeight, setPlanHeight, 40); }
              else if (e.key === "ArrowUp") { e.preventDefault(); nudgeSurfaceHeight("xray:evidence-plan-height", planHeight, setPlanHeight, -40); }
            }}
          >
            <span className="evidence-resize-grip" aria-hidden="true" />
          </div>
        </div>
        <div>
          <div className="evidence-surface-header">
            <span className="evidence-surface-label">3D measured model</span>
            <span className="evidence-surface-height-hint">{modelHeight} px · drag bottom edge to resize</span>
          </div>
          <div className="evidence-surface-frame" data-testid="qs-evidence-model" style={{ height: `${modelHeight}px` }}>
            <Suspense fallback={<LazyPaneFallback label="Loading 3D preview…" />}>
              <QsMeasuredGeometryPreview runs={visibleRuns} areas={areas} selectedRunId={present ? highlighted : null} onSelectEntity={chooseEntity} />
            </Suspense>
          </div>
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize 3D measured model height"
            aria-valuenow={modelHeight}
            aria-valuemin={200}
            aria-valuemax={900}
            tabIndex={0}
            data-testid="qs-evidence-model-resizer"
            className="evidence-resize-handle"
            title="Drag up or down to adjust 3D model height (double-click to reset)"
            onPointerDown={startSurfaceDrag("xray:evidence-model-height", modelHeight, setModelHeight)}
            onDoubleClick={() => { setModelHeight(360); writeStoredSurfaceHeight("xray:evidence-model-height", 360); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); nudgeSurfaceHeight("xray:evidence-model-height", modelHeight, setModelHeight, 40); }
              else if (e.key === "ArrowUp") { e.preventDefault(); nudgeSurfaceHeight("xray:evidence-model-height", modelHeight, setModelHeight, -40); }
            }}
          >
            <span className="evidence-resize-grip" aria-hidden="true" />
          </div>
        </div>
      </div>
    </section>
  );
}

function readStoredSurfaceHeight(key: string, fallback: number): number {
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
    const n = raw ? Number(raw) : NaN;
    if (Number.isFinite(n) && n >= 200 && n <= 900) return Math.round(n);
  } catch { /* ignore */ }
  return fallback;
}

function writeStoredSurfaceHeight(key: string, value: number): void {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(key, String(Math.round(value)));
  } catch { /* ignore */ }
}

function ProofRightRail() {
  const s = useStudio();
  const document = s.job.documents.find((entry) => entry.id === s.job.activeDocumentId && entry.source !== "sample");
  return (
    <aside className="studio-right-rail proof-right-rail overflow-auto border-l border-line p-3">
      <div className="rail-heading">
        <div><span className="kicker">Proof inspector</span><h2>Asset integrity</h2></div>
        <button type="button" className="technical-button" onClick={() => s.toggle("rightCollapsed")}>Collapse</button>
      </div>
      <dl className="proof-rail-metrics">
        <Row a="Document" b={s.assetReadiness.document.state} />
        <Row a="Plan hash" b={document?.sha256 ? "Recorded" : "Missing"} />
        <Row a="Photos" b={String(s.job.photos.length)} />
        <Row a="Revisions" b={String(s.job.revisionHistory.length)} />
      </dl>
      <section className="proof-rail-section">
        <span className="kicker">Current blockers</span>
        {s.quoteReadiness.blockers.length ? <ol>{s.quoteReadiness.blockers.slice(0, 8).map((blocker, index) => <li key={`${blocker.code}-${blocker.entityId ?? index}`}>{blocker.message}</li>)}</ol> : <p>Canonical job and original asset checks currently pass.</p>}
      </section>
      <section className="proof-rail-section">
        <span className="kicker">Export boundary</span>
        <p>The manifest records current evidence and blockers. It is not a priced quote or external handoff receipt.</p>
      </section>
    </aside>
  );
}

function Row({ a, b }: { a: string; b: string }) {
  return (
    <div className="flex justify-between border-b border-line py-1.5 last:border-0">
      <span>{a}</span>
      <b>{b}</b>
    </div>
  );
}

function hasVerifiedActivePlanIdentity(state: ReturnType<typeof useStudio.getState>): boolean {
  const document = state.job.documents.find((entry) => entry.id === state.job.activeDocumentId);
  return Boolean(
    state.persistenceHydrated && document && document.source !== "sample" && document.sha256 &&
    state.activePlanProjectId === state.job.id &&
    state.activePlanBinary?.documentId === document.id &&
    state.activePlanBinary.sha256 === document.sha256 &&
    state.assetReadiness.document.state === "ready",
  );
}

function MarkupList() {
  const units = useUnitSystem();
  const s = useStudio();
  const activeDocument = s.job.documents.find((document) => document.id === s.job.activeDocumentId) ?? null;
  const sourceReady = activeDocument?.source === "sample" || Boolean(
    activeDocument?.sha256 && s.activePlanProjectId === s.job.id &&
    s.activePlanBinary?.documentId === activeDocument.id &&
    s.activePlanBinary.sha256 === activeDocument.sha256 && s.assetReadiness.document.state === "ready",
  );
  const takeoffMeasurements = listTakeoffMeasurements(s.job, { sourceReady });
  if (!s.markups.length) return <p className="text-muted">No markups yet.</p>;
  return (
    <ul className="space-y-1">
      {s.markups.map((m) => {
        const area = m.kind === "area" ? s.job.annotations?.find(entry => entry.id === m.id && entry.measurement) : null;
        const quantity = area ? measureSourceArea(s.job, area, sourceReady) : null;
        const outline = m.kind === "area" ? s.job.annotations?.find(entry => entry.id === m.id) : undefined;
        const edge = outline ? measureSourcePerimeter(s.job, outline, sourceReady) : null;
        const measuredQuantities = markupQuantityMeasurements(m, takeoffMeasurements);
        return (
        <li key={m.id} className="flex flex-col gap-1 rounded-xl bg-card px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <span>
            {m.label} · sheet {m.sheet + 1}
            {edge?.value != null ? <span className="text-muted"> · perimeter {formatLength(edge.value, units)}</span> : null}
            <MarkupAreaBasis markupId={m.id} measurements={takeoffMeasurements} />
          </span>
          <span className="flex items-center justify-between gap-2">
            <MarkupQuantity
              markup={m}
              sourceReady={sourceReady}
              lengthQuantity={measuredQuantities.lengthQuantity}
              historicalRun={measuredQuantities.historicalRun}
              areaQuantity={quantity?.value ?? null}
              countQuantity={measuredQuantities.countQuantity}
            />
            <button type="button" className="pill ml-2" aria-label={`Remove ${m.label}`} title={`Remove ${m.label}`}
              onClick={() => { if (window.confirm(`Remove ${m.label} from sheet ${m.sheet + 1}? Its measurement and any linked gate or review decision go with it.`)) s.removeMarkup(m.id); }}>
              ×
            </button>
          </span>
        </li>
      ); })}
    </ul>
  );
}

function ReviewPane() {
  const s = useStudio();
  const [actor, setActor] = useState("");
  const [note, setNote] = useState("");
  const selectedRun = s.selectedRunId ? s.job.runs.find((run) => run.id === s.selectedRunId) ?? null : null;
  const selectedGate = s.selectedGateId ? s.job.gates.find((gate) => gate.id === s.selectedGateId) ?? null : null;
  const canDecide = actor.trim().length > 0;
  // A job with no drawing has nothing for the drawing checks to check: say so instead of listing blockers for steps that cannot have happened yet.
  const reviewedDocument = s.job.documents.find((document) => document.id === s.job.activeDocumentId);
  const noDrawing = !reviewedDocument || reviewedDocument.source === "sample";
  const [titleBlockIssueCount, setTitleBlockIssueCount] = useState(0);
  // #257: every finding group the Checks panel renders is counted, not only the three the overview used to sum.
  const [otherIssueCounts, setOtherIssueCounts] = useState<ModelCheckOtherIssueCounts>({ geometry: 0, services: 0, structural: 0, informationRequirements: 0, hasDesign: false });
  const geometryCheckCount = otherIssueCounts.geometry;
  const servicesIssueCount = otherIssueCounts.services;
  const structuralIssueCount = otherIssueCounts.structural;
  const informationIssueCount = otherIssueCounts.informationRequirements;
  const readinessBlockerCount = noDrawing ? 0 : s.quoteReadiness.blockers.length;
  const combinedBlockerCount = geometryCheckCount + titleBlockIssueCount + readinessBlockerCount + servicesIssueCount + structuralIssueCount + informationIssueCount;
  const nothingCheckedYet = noDrawing && otherIssueCounts.hasDesign === false && combinedBlockerCount === 0;
  const jumpToBlocker = (blocker: (typeof s.quoteReadiness.blockers)[number]) => {
    const run = blocker.entityId && s.job.runs.find((entry) => entry.id === blocker.entityId);
    const gate = blocker.entityId && s.job.gates.find((entry) => entry.id === blocker.entityId);
    if (run) { s.selectRun(run.id); s.setSheet(run.sheet); s.setPane("measure"); return; }
    if (gate) { s.selectGate(gate.id); s.setSheet(gate.sheet); s.setPane("measure"); return; }
    if (blocker.code === "document-original" || blocker.code === "document") { s.setPane("sheets"); return; }
    if (blocker.code === "photo-original") { s.setPane("proof"); return; }
    if (blocker.code === "calibration" || blocker.code === "runs" || blocker.code === "run-specification") { s.setPane("measure"); return; }
    s.setPane("cost");
  };
  return (
    <div className="review-workspace" data-tour-id="review-checks">
      <section className="review-summary-banner rounded-2xl border border-line bg-card p-3" aria-label="Checks summary">
        <div className="pane-heading-row">
          <div>
            <span className="kicker">Unified checks overview</span>
            <h1>{combinedBlockerCount} total check {combinedBlockerCount === 1 ? "issue" : "issues"}</h1>
          </div>
          <span className={`asset-state ${nothingCheckedYet ? "" : combinedBlockerCount === 0 ? "ready" : "unverified"}`}>
            {nothingCheckedYet ? "not checked yet" : combinedBlockerCount === 0 ? "all clear" : `${combinedBlockerCount} to review`}
          </span>
        </div>
        <p className="text-xs text-muted">
          (1) Design geometry check: <strong>{geometryCheckCount}</strong> · (2) Drawing-set title blocks: <strong>{titleBlockIssueCount}</strong> · (3) Takeoff &amp; quote evidence readiness: <strong>{noDrawing ? "No drawing" : readinessBlockerCount}</strong> · (4) Services &amp; downpipes: <strong>{servicesIssueCount}</strong> · (5) Footings, trusses &amp; columns: <strong>{structuralIssueCount}</strong> · (6) Information requirements: <strong>{informationIssueCount}</strong>
        </p>
        <p className="text-xs text-muted">
          Scope prompts are not added to this total: they repeat the services and structure findings already counted.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="pill" onClick={() => s.setPane("sketch")}>Open Design geometry</button>
          <button type="button" className="pill" onClick={() => s.setPane(noDrawing ? "sheets" : "measure")}>
            {noDrawing ? "Open Drawings" : "Open Measure & takeoff"}
          </button>
          <button type="button" className="pill" onClick={() => s.setPane("cost")}>Open Estimate &amp; quote</button>
        </div>
      </section>
      <div className="review-check-group" data-check-group="design-geometry">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="kicker">1. Design geometry check</span>
          <button type="button" className="pill" onClick={() => s.setPane("sketch")}>Fix in Design</button>
        </div>
        <ModelCheckPanel onTitleBlockIssuesCount={setTitleBlockIssueCount} onOtherIssueCounts={setOtherIssueCounts} />
      </div>
      {noDrawing ? <section className="review-blockers" data-testid="review-no-drawing" data-check-group="takeoff-readiness">
        <div className="pane-heading-row"><div><span className="kicker">2. Takeoff &amp; quote evidence readiness</span><h1>No drawing yet</h1></div><span className="asset-state">not applicable</span></div>
        <p>No drawing yet, so the drawing checks do not apply. Open a drawing and the checks start. Prices and other worksheets are checked where you enter them.</p>
        <button type="button" className="pill" onClick={() => s.setPane("sheets")}>Go to Drawings to open one</button>
      </section> : <section className="review-blockers" data-check-group="takeoff-readiness">
        <div className="pane-heading-row"><div><span className="kicker">2. Takeoff &amp; quote evidence readiness</span><h1>{s.quoteReadiness.blockers.length} blockers</h1></div><span className={`asset-state ${s.quoteReadiness.ready ? "ready" : "unverified"}`}>{s.quoteReadiness.ready ? "ready" : "blocked"}</span></div>
        <p>Every issue below comes from the saved job plus runtime verification of the original document and photo bytes.</p>
        <ul>
          {s.quoteReadiness.blockers.map((blocker, index) => (
            <li key={`${blocker.code}-${blocker.entityId ?? index}`}>
              <button type="button" onClick={() => jumpToBlocker(blocker)}>
                <span>{blocker.code}</span><strong>{blocker.message}</strong>
              </button>
            </li>
          ))}
          {s.quoteReadiness.blockers.length === 0 ? <li className="review-clear"><Check className="size-4" aria-hidden="true" /> All current evidence checks pass.</li> : null}
        </ul>
      </section>}
      <section className="review-decisions">
        <div><span className="kicker">Entity decisions</span><h2>Takeoff runs and openings</h2></div>
        <label className="field"><span>Reviewer</span><input data-testid="review-actor-input" value={actor} onChange={(event) => setActor(event.currentTarget.value)} placeholder="Required for approve or reject" /></label>
        <label className="field"><span>Decision note</span><textarea rows={2} value={note} onChange={(event) => setNote(event.currentTarget.value)} placeholder="Evidence checked, exception or reason" /></label>
        {!canDecide && (s.job.runs.length + s.job.gates.length > 0) && (
          <p className="text-xs text-muted" role="status" data-testid="review-actor-disabled-reason">
            Enter a Reviewer name above to enable Approve and Reject.{" "}
            <button type="button" className="pill" data-testid="fix-review-actor-btn" onClick={() => document.querySelector<HTMLInputElement>('[data-testid="review-actor-input"]')?.focus({ preventScroll: true })}>
              Fix: Enter reviewer name
            </button>
          </p>
        )}
        <div className="review-entity-list">
          {[...s.job.runs, ...s.job.gates].map((entity) => {
            const isRun = "specification" in entity;
            const selected = isRun ? selectedRun?.id === entity.id : selectedGate?.id === entity.id;
            return <article key={entity.id} className={selected ? "selected" : ""}>
              <button type="button" className="review-entity-select" onClick={() => isRun ? s.selectRun(entity.id) : s.selectGate(entity.id)}><strong>{entity.label}</strong><span>Rev {entity.revision} · {entity.review.status}</span></button>
              <div><button type="button" disabled={!canDecide || entity.review.status === "approved"} title={!canDecide ? "Enter a Reviewer name above to enable Approve." : entity.review.status === "approved" ? "Already approved at this revision" : undefined} onClick={() => isRun ? s.approveRun(entity.id, entity.revision ?? 1, actor.trim(), note) : s.approveGate(entity.id, entity.revision ?? 1, actor.trim(), note)}>Approve</button><button type="button" disabled={!canDecide} title={!canDecide ? "Enter a Reviewer name above to enable Reject." : undefined} onClick={() => isRun ? s.rejectRun(entity.id, entity.revision ?? 1, actor.trim(), note) : s.rejectGate(entity.id, entity.revision ?? 1, actor.trim(), note)}>Reject</button></div>
            </article>;
          })}
          {s.job.runs.length + s.job.gates.length === 0 ? <p>No measured runs or openings are available for review.</p> : null}
        </div>
      </section>
    </div>
  );
}

function CostPane() {
  const s = useStudio();
  const [priceBookSession, setPriceBookSession] = useState<PriceBookSession | null>(null);
  const generalRuns = s.job.runs.filter((run) => run.specification.construction && run.specification.constructionEnabled !== false);
  const hasGeneralRuns = generalRuns.length > 0;
  const hasRecipeRuns = !hasGeneralRuns && s.job.runs.length > 0;
  const [recipeSet, setRecipeSet] = useState<BomRecipeSet | null>(null);
  const [compileIssues, setCompileIssues] = useState<readonly BomIssue[]>([]);
  const [transportStatus, setTransportStatus] = useState<BomTransportStatus>({ phase: "idle" });
  const [recipePersistenceError, setRecipePersistenceError] = useState<string | null>(null);
  /** True when the last refusal was because another window saved newer decisions: the notice then offers to reload them. */
  const [recipeStale, setRecipeStale] = useState(false);
  const [reviewer, setReviewer] = useState("");
  const [layoutSaving, setLayoutSaving] = useState(false);
  const [stockRequest, setStockRequest] = useState<BomBuildRequest | null>(null);
  const buildToken = useRef(0);
  const buildAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!hasRecipeRuns) {
      setRecipeSet(null);
      setRecipePersistenceError(null);
      return;
    }
    let current = true;
    void (async () => {
      const loaded = await loadFencingRecipeSet(s.job.id);
      const value = loaded.ok ? loaded.recipeSet : await createCandidateFencingRecipeSet();
      if (!current) return;
      if (!loaded.ok && loaded.reason !== "not-found") {
        setRecipePersistenceError(`Saved recipe decisions could not be restored (${loaded.reason}).`);
      } else {
        setRecipePersistenceError(null);
      }
      if (!loaded.ok) {
        const saved = await saveFencingRecipeSet(s.job.id, value);
        if (!saved.ok && current) setRecipePersistenceError(storeFailureText("The recipe decisions", saved));
      }
      if (current) {
        setRecipeSet(value);
        useStudio.getState().reconcileBomRecipeSet(value);
      }
    })();
    return () => {
      current = false;
      buildToken.current += 1;
      buildAbort.current?.abort();
    };
  }, [s.job.id, hasRecipeRuns]);

  const activeRecipes = useMemo(() => {
    if (!recipeSet || s.job.runs.length === 0) return [];
    const ids = new Set(
      s.job.runs.flatMap((run) =>
        recipeSet.recipes
          .filter((recipe) => recipe.system === run.specification.system && recipe.profile === run.specification.profile)
          .map((recipe) => recipe.id),
      ),
    );
    return recipeSet.recipes.filter((recipe) => ids.has(recipe.id));
  }, [recipeSet, s.job.runs]);
  const recipeAssumptions = activeRecipes.length > 0 ? activeRecipes.flatMap((recipe) => recipe.assumptions) : null;
  const bomHost = detectHost();

  async function chooseBayLayout(recipeId: string, layout: "equal" | "full-bays-terminal-cut") {
    if (!recipeSet || layoutSaving) return;
    const recipe = recipeSet.recipes.find(r => r.id === recipeId);
    if (!recipe) return;
    const jobId = s.job.id;
    setLayoutSaving(true);
    try {
      const next = await changeRecipeBayLayout(recipeSet, { recipeId, layout,
        expectedSetRevision: recipeSet.revision, expectedRecipeRevision: recipe.revision,
        actor: reviewer, at: new Date().toISOString() });
      const saved = await saveFencingRecipeSet(jobId, next, undefined, { baseRevision: recipeSet.revision });
      if (!saved.ok) throw new RecipeNotSaved("The bay layout", saved);
      if (useStudio.getState().job.id !== jobId) return;
      setRecipeSet(next);
      useStudio.getState().reconcileBomRecipeSet(next);
      setRecipePersistenceError(null);
      setRecipeStale(false);
    } catch (error) {
      setRecipePersistenceError(error instanceof Error ? error.message : "Bay layout could not be saved.");
      setRecipeStale(error instanceof RecipeNotSaved && error.stale);
    } finally { setLayoutSaving(false); }
  }

  async function generateBom() {
    if (!recipeSet) return;
    const token = ++buildToken.current;
    setCompileIssues([]);
    setTransportStatus({ phase: "pending", message: "Checking evidence and applying the local versioned takeoff rules." });
    const compiled = await compileBomRequest({
      job: s.job,
      runtimeAssets: s.assetReadiness,
      hydrationSettled: s.persistenceHydrated,
      recipeSet,
      requestId: crypto.randomUUID(),
    });
    if (token !== buildToken.current) return;
    if (!compiled.ok) {
      setCompileIssues(compiled.issues);
      setTransportStatus({ phase: "idle" });
      return;
    }
    s.beginBomGeneration(compiled.request);
    try {
      let response;
      if (bomHost === "tauri") {
        const source = useStudio.getState().activePlanBinary;
        if (!source || source.sha256 !== compiled.request.document.sha256) {
          throw new Error("The verified source bytes no longer match this BOM request.");
        }
        const { invoke } = await import("@tauri-apps/api/core");
        const controller = new AbortController();
        buildAbort.current = controller;
        const result = await runBomTransport(
          compiled.request,
          createTauriBomAdapter(invoke, source.bytes),
          {
            signal: controller.signal,
            isCurrent: (binding) => {
              const current = useStudio.getState();
              const pendingBinding = current.bomState.pending?.binding;
              return pendingBinding !== undefined &&
                sameBomSourceBinding(pendingBinding, binding) &&
                current.job.id === binding.jobId &&
                current.job.revision === binding.jobRevision &&
                current.activePlanBinary?.sha256 === binding.documentSha256;
            },
          },
        );
        if (!result.ok) throw new Error(result.error.safeMessage);
        response = result.response;
      } else throw new Error("BOM generation requires the X-Ray desktop quantity engine.");
      if (token !== buildToken.current) return;
      s.completeBomGeneration(response);
      setTransportStatus({ phase: "idle" });
    } catch (error) {
      if (token !== buildToken.current) return;
      const message = error instanceof Error ? error.message : "The local quantity build was interrupted.";
      s.failBomGeneration(message);
      setTransportStatus({ phase: "failed", message });
    } finally {
      buildAbort.current = null;
    }
  }

  async function acceptAssumption(assumptionId: string) {
    if (!recipeSet) return;
    const actor = reviewer.trim();
    if (!actor) {
      setRecipePersistenceError(REVIEWER_NEEDED_TO_ACCEPT); setRecipeStale(false);
      return;
    }
    const recipe = activeRecipes.find((entry) => entry.assumptions.some((assumption) => assumption.id === assumptionId));
    if (!recipe) return;
    try {
      const transition = await acceptRecipeAssumption(recipeSet, {
        recipeId: recipe.id,
        assumptionId,
        expectedSetRevision: recipeSet.revision,
        expectedRecipeRevision: recipe.revision,
        actor,
        at: new Date().toISOString(),
      });
      const saved = await saveFencingRecipeSet(s.job.id, transition.recipeSet, undefined, { baseRevision: recipeSet.revision });
      if (!saved.ok) throw new RecipeNotSaved("The recipe decision", saved);
      setRecipeSet(transition.recipeSet);
      useStudio.getState().reconcileBomRecipeSet(transition.recipeSet);
      setRecipePersistenceError(null);
      setRecipeStale(false);
      setTransportStatus({ phase: "idle" });
    } catch (error) {
      // A decision that could not be stored is a storage problem, not a failed quantity build: it belongs in the recipe notice, with its own way forward.
      if (error instanceof RecipeNotSaved) { setRecipePersistenceError(error.message); setRecipeStale(error.stale); }
      else setTransportStatus({ phase: "failed", message: error instanceof Error ? error.message : "The assumption decision could not be recorded." });
    }
  }

  async function reopenAssumption(assumptionId: string) {
    if (!recipeSet) return;
    const actor = reviewer.trim();
    if (!actor) {
      setRecipePersistenceError("Enter the reviewer responsible for reopening this project assumption.");
      return;
    }
    const recipe = activeRecipes.find((entry) => entry.assumptions.some((assumption) => assumption.id === assumptionId));
    if (!recipe) return;
    try {
      const transition = await reopenRecipeAssumption(recipeSet, {
        recipeId: recipe.id,
        assumptionId,
        expectedSetRevision: recipeSet.revision,
        expectedRecipeRevision: recipe.revision,
        actor,
        at: new Date().toISOString(),
      });
      const saved = await saveFencingRecipeSet(s.job.id, transition.recipeSet, undefined, { baseRevision: recipeSet.revision });
      if (!saved.ok) throw new RecipeNotSaved("The recipe decision", saved);
      setRecipeSet(transition.recipeSet);
      useStudio.getState().reconcileBomRecipeSet(transition.recipeSet);
      setRecipePersistenceError(null);
      setRecipeStale(false);
    } catch (error) {
      setRecipePersistenceError(error instanceof Error ? error.message : "The assumption decision could not be reopened.");
      setRecipeStale(error instanceof RecipeNotSaved && error.stale);
    }
  }

  /** After another window saved newer decisions: read the saved ones again so this window carries on from them. */
  async function reloadRecipeDecisions() {
    const jobId = s.job.id;
    const loaded = await loadFencingRecipeSet(jobId);
    if (!loaded.ok) { setRecipePersistenceError(`Saved recipe decisions could not be restored (${loaded.reason}).`); return; }
    if (useStudio.getState().job.id !== jobId) return;
    setRecipeSet(loaded.recipeSet);
    useStudio.getState().reconcileBomRecipeSet(loaded.recipeSet);
    setRecipePersistenceError(null);
    setRecipeStale(false);
  }

  function cancelBom() {
    buildToken.current += 1;
    buildAbort.current?.abort();
    buildAbort.current = null;
    if (s.bomState.pending) s.failBomGeneration("Quantity build cancelled by the estimator.");
    setTransportStatus({ phase: "idle" });
  }

  function openBomEvidence(reference: BomEvidenceRef) {
    if (reference.kind === "run") {
      s.selectRun(reference.id);
      s.setPane("measure");
    } else if (reference.kind === "gate") {
      s.selectGate(reference.id);
      s.setPane("measure");
    } else if (reference.kind === "photo") {
      s.setPane("proof");
    } else if (reference.kind === "calibration") {
      s.setPane("measure");
    } else if (reference.kind === "document") {
      s.setPane("sheets");
    } else if (reference.kind === "approval") {
      s.setPane("review");
    }
  }

  const bomSnapshot = s.bomState.snapshot;
  const pricingBom = useMemo(() => bomSnapshot && bomSnapshot.binding.jobId === s.job.id ? {
    commitRevision: bomSnapshot.commitRevision,
    current: !s.bomState.invalidation && !s.bomState.pending,
    lines: bomSnapshot.response.bom.lines.map(line => ({ key: bomLineKey(line), description: line.description, quantity: line.quantity.value, unit: line.quantity.unit })),
  } : null, [bomSnapshot, s.bomState.invalidation, s.bomState.pending, s.job.id]);
  // The takeoff items the priced worksheet can start from, and what its linked lines are checked against. Null while the drawing is not verified: the takeoff is unknown then, so no warning is raised from it.
  const takeoffOffers = useMemo(() => {
    const document = s.job.documents.find((entry) => entry.id === s.job.activeDocumentId);
    const ready = s.persistenceHydrated && Boolean(document && (document.source === "sample" || (document.sha256 && s.activePlanProjectId === s.job.id
      && s.activePlanBinary?.documentId === document.id && s.activePlanBinary.sha256 === document.sha256 && s.assetReadiness.document.state === "ready")));
    return ready ? drawingTakeoffOffers(s.job) : null;
  }, [s.job, s.persistenceHydrated, s.activePlanProjectId, s.activePlanBinary, s.assetReadiness.document.state]);
  useEffect(() => {
    let active = true;
    setStockRequest(null);
    if (pricingBom?.current && bomSnapshot && recipeSet && hasRecipeRuns) {
      void compileBomRequest({ job: s.job, runtimeAssets: s.assetReadiness, hydrationSettled: s.persistenceHydrated, recipeSet, requestId: crypto.randomUUID() })
        .then(result => { if (active && result.ok && result.request.inputDigest === bomSnapshot.binding.inputDigest) setStockRequest(result.request); })
        .catch(error => { if (active) setRecipePersistenceError(`Stock source check failed: ${error instanceof Error ? error.message : String(error)}`); });
    }
    return () => { active = false; };
  }, [s.job, s.assetReadiness, s.persistenceHydrated, recipeSet, pricingBom, bomSnapshot, hasRecipeRuns]);
  return (
    <div className="cost-workspace">
      {s.persistenceHydrated && !s.persistenceError && <QsMeasuredGeometryScope job={s.job} activeSheet={s.sheet} priceBookSession={priceBookSession} sourceReady={hasVerifiedActivePlanIdentity(s)}>
        <div data-tour-id="industry-worksheets">
          <Suspense fallback={<LazyPaneFallback label="Loading industry worksheets…" />}>
            <IndustryDraftWorkbench key={s.job.id} projectId={s.job.id} projectName={displayProjectName(s.job.name)} documents={s.job.documents} activeDocumentId={s.job.activeDocumentId ?? null} activeSheet={s.sheet} calibrations={s.job.calibrations} />
          </Suspense>
        </div>
      </QsMeasuredGeometryScope>}
      {s.persistenceHydrated && !s.persistenceError ? (
        <div data-tour-id="price-book-panel">
          <Suspense fallback={<LazyPaneFallback label="Loading price book & quotes…" />}>
            <PriceBookPanel key={s.job.id} jobId={s.job.id} onSessionChange={setPriceBookSession} bom={pricingBom} stockRequest={stockRequest} takeoffOffers={takeoffOffers} />
          </Suspense>
        </div>
      ) : <IntegrityNotice title="Project storage needs attention" message={s.persistenceError ?? "Restoring the project before opening its price books."} />}
      {generalRuns.length && s.job.runs.some(run => !(run.specification.construction && run.specification.constructionEnabled !== false)) ? <IntegrityNotice title="Fence materials are paused"
        message={`Fence materials, bay layout and recipe review are built only when every run is a fence run. ${generalRuns.map(run => run.label).join(", ")} ${generalRuns.length === 1 ? "is a" : "are"} general construction ${generalRuns.length === 1 ? "run" : "runs"}; change ${generalRuns.length === 1 ? "it" : "them"} to fencing or remove ${generalRuns.length === 1 ? "it" : "them"} in Takeoff to build fence materials.`} /> : null}
      {generalRuns.length ? <section className="specification-panel" aria-label="General construction quantities">
        <header className="specification-heading-row"><div><span className="eyebrow">Measured geometry</span><h2>General construction quantities</h2></div></header>
        <p>Gross quantities by run. Openings, overlap and waste are not deducted. Review assembly rules, material specifications and unit conversions before ordering.</p>
        {generalRuns.map((run) => {
          const quantity = constructionRunQuantity(s.job, run, hasVerifiedActivePlanIdentity(s));
          return <div className="specification-group" key={run.id}>
            <strong>{run.label}: {quantity.value === null ? "Quantity unavailable" : `${Number(quantity.value.toPrecision(10))} ${quantity.unit}`}</strong>
            <p>{quantity.reason ?? quantity.formula}</p>
            <p>{run.specification.construction!.trade} · {run.specification.construction!.reference}</p>
            <small>Revision {run.revision} · {run.review.status}</small>
            <button className="button button-secondary" onClick={() => { s.selectRun(run.id); s.setPane("measure"); }}>Edit {run.label}</button>
          </div>;
        })}
      </section> : null}
      {recipePersistenceError ? <IntegrityNotice title="Recipe decisions need attention" message={recipePersistenceError} /> : null}
      {s.bomPersistenceError ? <IntegrityNotice title="Quantity state needs attention" message={s.bomPersistenceError} /> : null}
      {recipePersistenceError && recipeStale ? <button type="button" className="pill" onClick={() => void reloadRecipeDecisions()}>Reload saved recipe decisions</button> : null}
      {recipeAssumptions?.length ? (
        <div className="cost-controlbar">
          <span className="kicker">Recipe review</span>
          <label className="field cost-reviewer-field">
            <span>Responsible estimator</span>
            <input data-testid="cost-reviewer-input" value={reviewer} onChange={(event) => setReviewer(event.currentTarget.value)} placeholder="Name required to accept or reopen assumptions" />
          </label>
          <span className="cost-control-note">Every accepted input is revisioned and remains visible in the calculation trace.</span>
        </div>
      ) : null}
      {activeRecipes.length > 0 && <section className="specification-panel" aria-label="Fencing bay layout">
        <h2>Fencing bay layout</h2>
        <p>Full bays keep the declared spacing and put one cut bay at the end of each span between corners or gates. Equal bays share the remainder across the span.</p>
        {activeRecipes.map(recipe => <label className="field" key={recipe.id}>
          <span>{recipe.profile} · bay division</span>
          <select aria-label={`${recipe.profile} bay division`} value={recipe.bayLayout ?? "equal"}
            disabled={!reviewer.trim() || layoutSaving || transportStatus.phase === "pending"}
            title={!reviewer.trim() ? "Enter the responsible estimator above to change the bay rule." : layoutSaving ? "Saving bay layout…" : transportStatus.phase === "pending" ? "Wait for the quantity build to finish." : undefined}
            onChange={event => void chooseBayLayout(recipe.id, event.currentTarget.value as "equal" | "full-bays-terminal-cut")}>
            <option value="full-bays-terminal-cut">Full bays + terminal cut</option>
            <option value="equal">Equal bays within maximum spacing</option>
          </select>
          <small>{recipe.bayLayout === undefined ? "Saved legacy rule: equal bays. " : ""}Changing this rule requires the recipe assumptions to be reviewed again.</small>
        </label>)}
        {!reviewer.trim() && (
          <p>
            Enter the responsible estimator above to change the bay rule.{" "}
            <button type="button" className="pill" data-testid="fix-cost-reviewer-btn" onClick={() => document.querySelector<HTMLInputElement>('[data-testid="cost-reviewer-input"]')?.focus({ preventScroll: true })}>
              Fix: Enter estimator
            </button>
          </p>
        )}
      </section>}
      {hasRecipeRuns ? <BomPanel
        state={s.bomState}
        compileIssues={currentBomIssues(compileIssues, activeRecipes)}
        transportStatus={transportStatus}
        recipeAssumptions={recipeAssumptions}
        generationAvailable={bomHost === "tauri" && generalRuns.length === 0}
        onGenerate={() => void generateBom()}
        onCancel={cancelBom}
        onRetry={() => void generateBom()}
        onAcceptAssumption={(assumptionId) => void acceptAssumption(assumptionId)}
        onReopenAssumption={(assumptionId) => void reopenAssumption(assumptionId)}
        onOpenEvidence={openBomEvidence}
      /> : null}
    </div>
  );
}

/** A recipe decision the store refused, already in words; `stale` means another window saved newer decisions. */
class RecipeNotSaved extends Error {
  readonly stale: boolean;
  constructor(what: string, saved: { reason: string; full?: boolean }) {
    super(storeFailureText(what, saved));
    this.name = "RecipeNotSaved";
    this.stale = saved.reason === "stale";
  }
}

function ProofPane() {
  const s = useStudio();
  const activeDocument = s.job.documents.find((document) => document.id === s.job.activeDocumentId && document.source !== "sample");
  const [coverageSummary, setCoverageSummary] = useState<ProfessionalCoverageSummary | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/industry-coverage/catalogue.json", { cache: "no-cache", signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Coverage catalogue is unavailable");
        return response.json() as Promise<unknown>;
      })
      .then((catalogue) => {
        if (!controller.signal.aborted) setCoverageSummary(summarizeProfessionalCoverage(catalogue));
      })
      .catch(() => {
        if (!controller.signal.aborted) setCoverageSummary(null);
      });
    return () => {
      controller.abort();
    };
  }, []);
  function download() {
    const current = useStudio.getState();
    const readiness = getQuoteReadiness(current.job, current.assetReadiness, current.persistenceHydrated);
    const exportedAt = new Date().toISOString();
    let electricalHandover: { status: string; draftRevision: number | null; summary: ReturnType<typeof buildElectricalSummary> | null; note: string } = {
      status: "not-saved", draftRevision: null, summary: null, note: "No electrical worksheet has been saved for this project.",
    };
    try {
      const draft = readIndustryDraftLibrary(current.job.id)?.drafts.electrical;
      if (draft) {
        electricalHandover = { status: "not-calculated", draftRevision: draft.revision, summary: null, note: "The saved electrical worksheet has not been calculated." };
        const parsed = electricalFormSchema.safeParse(draft.form);
        if (!parsed.success) {
          electricalHandover = { status: "unavailable", draftRevision: draft.revision, summary: null, note: "The saved electrical worksheet could not be read as a current worksheet." };
        } else if (parsed.data.calculated) {
          const evaluation = evaluateElectricalForm(parsed.data);
          if (evaluation.result) {
            const summary = buildElectricalSummary({ jobName: current.job.name, date: localElectricalSummaryDate(), generatedAt: exportedAt, draftRevision: draft.revision, form: parsed.data, result: evaluation.result });
            electricalHandover = { status: "draft-unverified", draftRevision: draft.revision, summary, note: summary.limitsStatement };
          } else {
            electricalHandover = { status: "unavailable", draftRevision: draft.revision, summary: null, note: "The saved electrical worksheet could not be calculated for this manifest." };
          }
        }
      }
    } catch {
      electricalHandover = { status: "unavailable", draftRevision: null, summary: null, note: "The saved electrical worksheet could not be read for this manifest." };
    }
    const manifestText = JSON.stringify(
          {
            schema: "xray-evidence-manifest/v1",
            product: "xray-by-looplet",
            exportedAt,
            job: { ...current.job, name: displayProjectName(current.job.name) },
            assetReadiness: current.assetReadiness,
            readiness,
            handover: { electrical: electricalHandover },
            note: "This manifest records canonical evidence and current blockers. It is not a priced quote.",
          },
          null,
          2,
        );
    const blob = new Blob([manifestText], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "xray-evidence.json";
    a.click();
    logExport("evidence-manifest", current.job.id, "xray-evidence.json", current.job.revision, manifestText);
    if (electricalHandover.summary && electricalHandover.draftRevision !== null) {
      logExport("electrical-summary-manifest", current.job.id, "xray-evidence.json", electricalHandover.draftRevision, JSON.stringify(electricalHandover));
    }
  }
  return (
    <div className="proof-workspace" data-tour-id="evidence-exports">
      <div className="proof-heading pane-heading-row"><div><span className="kicker">Revisioned evidence</span><h1>Proof manifest</h1><p>Original availability, SHA-256 metadata, links and revision history stay visible with every export.</p></div><button type="button" className="pill-dark inline-flex items-center gap-2" onClick={download}><Download className="size-4" /> Export current manifest</button></div>
      <details className="proof-revisions">
        <summary>
          Professional A–Z delivery checklist
          {coverageSummary ? ` · ${coverageSummary.requirements} requirements across ${coverageSummary.profiles} industry profiles` : ""}
        </summary>
        {coverageSummary?.revision ? (
          <iframe
            key={coverageSummary.revision}
            title="Professional A to Z requirements and proof"
            src={`/industry-coverage/index.html?v=${encodeURIComponent(coverageSummary.revision)}`}
            loading="lazy"
            style={{ width: "100%", height: "75vh", border: "1px solid var(--border, #ccd4c8)", marginTop: 12 }}
          />
        ) : (
          <p role="status" className="text-muted" style={{ marginTop: 12 }}>
            Loading the current A–Z catalogue before opening its checklist.
          </p>
        )}
      </details>
      <ExportLogPanel />
      <div className="proof-artifact-grid">
        <section className="proof-source-artifact">
          <span className="kicker">Source artifact</span>
          <strong>{activeDocument?.name ?? "No verified plan attached"}</strong>
          <dl><Row a="Original bytes" b={s.assetReadiness.document.state} /><Row a="Pages" b={String(activeDocument?.pageCount ?? 0)} /><Row a="SHA-256" b={activeDocument?.sha256 ? `${activeDocument.sha256.slice(0, 16)}…` : "Unavailable"} /></dl>
        </section>
        <section className="proof-summary">
          <Row a="Job revision" b={String(s.job.revision)} />
          <Row a="Photo originals" b={`${Object.values(s.assetReadiness.photos).filter((entry) => entry.state === "ready").length} / ${s.job.photos.length} ready`} />
          <Row a="Measured runs" b={String(s.job.runs.length)} />
          <Row a="Readiness blockers" b={String(s.quoteReadiness.blockers.length)} />
        </section>
      </div>
      <PhotoEvidencePanel photos={s.job.photos} photoPreviewUrls={s.photoPreviewUrls} runs={s.job.runs} gates={s.job.gates} error={s.photoError} onAddPhotos={s.addPhotos} onUpdatePhoto={s.updatePhotoEvidence} onReorderPhoto={s.reorderPhoto} onRemovePhoto={s.removePhoto} />
      <details className="proof-revisions"><summary>Revision history <span>{s.job.revisionHistory.length}</span></summary><ol>{[...s.job.revisionHistory].reverse().map((event) => <li key={event.id}><span>#{event.sequence}</span><strong>{event.summary}</strong><time>{new Date(event.occurredAt).toLocaleString()}</time></li>)}</ol></details>
    </div>
  );
}
