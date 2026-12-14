import { STREET_DEFAULTS, type StreetSettings } from "./studyGround";
import { studySurfaces } from "./studySurfaces";
import { studySky } from "./studySky";
import { StudyViewer } from "./StudyViewer";
import { safeErrorText } from "../lib/credentialShapes";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Aperture, ChevronDown, ChevronUp, PanelTopClose, PanelTopOpen, Box, Camera, Download, Expand, Film, Footprints, Layers, MapPin, MousePointer2, Pencil, Plus, Ruler, ScanLine, Scissors, Share2, SlidersHorizontal, Sparkles, Sun, Trash2, Trees, Users, X, ZoomIn, ZoomOut } from "lucide-react";
import { useStudio } from "./store";
import { inspectPlanBytes } from "./documents";
import { activePlanForCurrentProject } from "./activePlanScope";
import {
  BUILDING_CATALOG,
  ROOF_CATEGORIES,
  WALL_CATEGORIES,
  fetchBuildingBytes,
  parseSourceBuilding,
  sourceBytesMatch,
  type SourceBuilding,
} from "./sourceBuilding";
import "./sourceBuilding.css";
import { PresentDock } from "./PresentDock";
import { DocumentPreview } from './DocumentPreview';
import { useLiveAssistant } from './liveAssistantState';
import { AI_OFF_MESSAGE, isProjectAiOff } from "./aiPrivacy";
import { ARCHITECTURAL_RENDER_PRESETS, requestRender, useLatestRender } from "./assistant/renderTool";
import { captureCanvasImage } from "./assistant/appTools";
import { createModelScope, type ModelScopeOptions } from "./ModelScope";
import { BuildingVisualSettings } from "./BuildingVisualSettings";
import { useSiteBackdrop } from "./SiteBackdrop";
import { createSiteScene, type SiteScene } from "./siteScene.ts";
import { createBuildingEnvironment } from "./BuildingEnvironment";
import { createFirstPersonNavigation, walkHoldHandlers } from "./FirstPersonNavigation";
import { bindWalkViewer } from "./walkFromHere";
import { listWalkFloors, recommendWalkStarts, walkStartAtHit, walkSurfaceFromIntersection, type WalkSurfaceHit } from "./walkStartPlacement";
import { classifyPbrSurface, createPresentPbrLibrary, ensureWorldBoxUVs } from "./pbrTextures";
import { computeCreaseNormals } from "./meshNormals";
import { strToU8, zipSync } from "fflate";
import { computeSiteContextLayout, createPresentEnvironment } from "./presentEnvironment";
import {
  PATH_TRACE_UPSTREAM_NOTICE,
  createGeometryLockDiffOverlayDataUrl,
  renderProgressivePathTraceStill,
  renderProgressiveStudioStill,
  type GeometryLockDiffMetrics,
} from "./presentStudioRender";
import { registerPresentController } from "./presentControllerBridge";
import {
  buildGeometryLockPackZip,
  captureGeometryLockPasses,
  setLatestGeometryLockBundle,
  type GeometryLockPassBundle,
} from "./renderPasses";
import {
  PRESENT_TIME_PRESETS,
  buildPresentShareHash,
  createPresentScene,
  getPresentTimePreset,
  interpolateCameraPose,
  loadProjectPresentScenes,
  saveProjectPresentScenes,
  sunOffsetFromPreset,
  type PresentCameraPose,
  type PresentCameraScene,
  type PresentTimePresetId,
} from "./presentMode";
import {
  createCollaborationPin,
  emitJumpToPin,
  loadProjectPins,
  saveProjectPins,
  subscribeJumpToPin,
  subscribePinsUpdated,
  type CollaborationPin,
} from "./collaborationPins";
import { CollaborationPinsDrawer, PinDropComposerModal } from "./CollaborationPinsDrawer";
import { readBrowserPriceBooks } from "./pricing/priceBooks.ts";
import {
  consumePendingQuoteTraceTo3d,
  emitQuoteTraceToEstimate,
  findMatching3dPartId,
  findQuotedLinesFor3dPart,
  hasPendingQuoteTraceTo3d,
  subscribeQuoteTraceTo3d,
} from "./pricing/revisionQuoteDiff.ts";
import { attachOrbitKeyboard, revealCanvas } from "./orbitKeyboard";
import { BLANK_VIEW_MESSAGE, canvasIsBlank } from "./canvasBlank";
import { WalkStartDialog, type WalkStart } from "./WalkStartDialog";
import type { NavigationMode } from "./navigationMovement";
import { createWalkCollisionWorld } from "./walkCollision";
import { createWalkDoors, type WalkDoorState } from "./WalkDoors";
import { WalkDoorPrompt } from "./WalkDoorPrompt";
import { prepareSourceWalkDoors } from "./sourceWalkDoors";
import { createFirstPersonArm } from "./FirstPersonArm";
import { clearViewRestore, markModelShown, pendingViewRestore, publishModelView, recordedViewForExport, viewerSessionOptionsKey, type ModelViewSnapshot } from "./modelViewSnapshot";
import { withRecordedViewNote } from "./recordedViewPng";
import {
  DEFAULT_APPEARANCE,
  MODEL_PALETTES,
  appearanceForCurrentProject,
  appearanceSessionIsCurrent,
  effectiveFrameFinish,
  effectiveGlassStyle,
  loadAppearance,
  saveAppearance,
  type BuildingAppearance,
  type ProjectAppearanceSession,
} from "./buildingAppearance";
import {
  FRAME_FINISHES,
  GLASS_STYLES,
  applyArchitecturalFrameFinish,
  applyArchitecturalGlassStyle,
  createCoastalSkyEnvironment,
  frameFinishFromMaterialKey,
  glassStyleFromMaterialKey,
  type FrameFinishId,
  type GlassStyleId,
} from "./architecturalGlass";
import { createMagicPencilDraftsman, type DraftsmanStatus } from "./MagicPencilDraftsman";
import { DraftsmanControlDock } from "./DraftsmanControlDock";
import { registerDraftsmanController, type DraftsmanScope } from "./assistant/draftsmanBridge";
import { LiveWireframeViewer } from "./LiveWireframeViewer";
import { currentModelKind, MAX_LIVE_TRACE_SOURCE_BYTES, pdfTooBigForTracingText, supportsLiveTraceSource } from "./liveWireframe";
import { AdjustableTopRow } from "./AdjustableTopRow";
import { isDesignedBuildingCurrent } from "./designedBuildingScope";
import { createDesignMeasureLayer, type DesignMeasureState } from "./designMeasureLayer";
import { designMeasurementAccuracyMm, designMeasurementScale } from "./designMeasurement";
import { DesignMeasureControls } from "./DesignMeasureControls";
import { isAuthoredDesignExportName } from "./authoredExport";
import { projectNameLabel } from "./projectIdentity";
import { loadArchitectSyncPreferred } from "./architect/architectIdb";
import { buildDesignedScene } from "./architect/designedScene";
import { designedFacetsFor } from "./designedFacets.ts";
import { isTraceSceneId } from "./traceRecord";
import { ShowDesignButton, useSavedDesignDigest } from "./ShowDesignButton";
import { showDesignOffered } from "./showDesignInViewer";
import { SCALE_NEEDED_MESSAGE } from "./planTraceGate.ts";
import { openingScheduleMatchNote, openingScheduleReconciliationNote, untracedScopeNote } from "./planTraceNotes.ts";
import { measurementScaleForModel } from "./modelMeasurement.ts";
import { ModelVisibilityControls } from "./ModelVisibilityControls.tsx";
import { ModelReviewControls } from "./ModelReviewControls.tsx";
import { collectVisibilityFacets, EMPTY_MODEL_VISIBILITY, visibilityFacet, visibleObjectIds, type ModelVisibility, type VisibilityFacet, type VisibilityObject } from "./modelVisibility.ts";
import { createModelSection, modelSectionPlanes, sectionCapSurfaces, sectionForModelBounds, threeSectionPlanes, type ModelSection } from "./modelSection.ts";
import { ModelSectionControls } from "./ModelSectionControls.tsx";
import { ModelIntegrityControls } from "./ModelIntegrityControls.tsx";
import { ModelFederationControls } from "./ModelFederationControls.tsx";
import { modelExportFooterLines } from "./modelExportFooter.ts";
import type { ModelIntegrityFinding } from "./modelIntegrity.ts";
import { JevStandardsGateCard } from "./engineering/JevStandardsGateCard.tsx";
import type { JurisdictionCode } from "./engineering/standardsLawPack.ts";
import { ModelMeshTakeoffCard } from "./demo/ModelMeshTakeoffCard.tsx";
import { DEMO_TOUR_ACTION_EVENT, isUploadDisabled, type DemoTourAction } from "./demo/engineerDemoMode.ts";

type ViewOptions = {
  wireframe: boolean;
  roof: boolean;
  cutaway: boolean;
  explode: boolean;
  plan: boolean;
  level: string;
  visibility: ModelVisibility;
  section?: ModelSection;
  sectionScope?: string;
};
type SceneApi = {
  site: SiteScene;
  navigate: (mode: "fly" | "walk", start?: WalkStart) => Promise<void>;
  canvas: HTMLCanvasElement;
  walkHit: (x: number, y: number) => WalkSurfaceHit | null;
  rememberOrbit: () => () => void;
  holdWalk: (direction: "KeyW" | "KeyS" | "KeyA" | "KeyD", down: boolean) => void;
  captureNavigation: () => Promise<boolean>;
  stopNavigation: () => void;
  interactDoor: () => void;
  setStudyStreet: (settings: StreetSettings, divider: number) => void;
  setPresentMode: (enabled: boolean, presetId: PresentTimePresetId, showLandscape?: boolean, showEntourage?: boolean) => void;
  setTiltShift: (enabled: boolean) => void;
  renderStudioStill: (opts: {
    width: number;
    height: number;
    samples: number;
    metadataStamp: string;
    onProgress: (completed: number, total: number) => void;
    signal?: AbortSignal;
  }) => Promise<{ dataUrl: string; width: number; height: number; samples: number; elapsedMs: number; ssaoApplied?: boolean } | null>;
  renderPathTraceStill: (opts: {
    width: number;
    height: number;
    samples: number;
    metadataStamp: string;
    onProgress: (completed: number, total: number) => void;
    onPreview?: (dataUrl: string, completed: number, total: number) => void;
    signal?: AbortSignal;
  }) => Promise<{
    dataUrl: string;
    width: number;
    height: number;
    samples: number;
    elapsedMs: number;
    ssaoApplied?: boolean;
    engine: "Path-Trace Accumulation";
    upstreamNotice: string;
  } | null>;
  captureGeometryLockPasses: (projectId: string, projectName: string, width?: number, height?: number) => GeometryLockPassBundle | null;
  getCameraPose: () => PresentCameraPose;
  glideToCamera: (pose: PresentCameraPose, durationMs?: number) => void;
  captureStill4KFrame: (opts?: {
    sceneTitle?: string;
    revision?: number;
    presetLabel?: string;
    engine?: "Three.js Studio" | "Path-Trace Accumulation";
  }) => { dataUrl: string; fileName: string; stamp: string } | null;
  captureStill4K: (
    opts?:
      | string
      | {
          sceneTitle?: string;
          revision?: number;
          presetLabel?: string;
          engine?: "Three.js Studio" | "Path-Trace Accumulation";
        },
  ) => boolean;
  getMemoryStats: () => { geometries: number; textures: number };
  recordWalkthroughVideo: (
    scenes: readonly PresentCameraScene[],
    onProgress: (pct: number) => void,
    signal: AbortSignal,
  ) => Promise<Blob | null>;
  setPinPickMode: (enabled: boolean) => void;
  setPinOverlayRoot: (el: HTMLDivElement | null) => void;
  options: (value: ViewOptions) => void;
  select: (id: string | null) => void;
  isolate: (ids: readonly string[] | null) => void;
  fit: () => void;
  /** R-08: put the camera back where a recorded view had it. False when the projection no longer matches (the display options are applied first). */
  restoreCamera: (camera: ModelViewSnapshot["camera"]) => boolean;
  view: (direction: [number, number, number]) => void;
  zoom: (factor: number) => void;
  png: () => void;
  appearance: (value: BuildingAppearance) => void;
  scope: (value: ModelScopeOptions) => void;
  /** R-09: the two-point measure of an authored design (a no-op on any other model). */
  measure: { start: () => void; cancel: () => void; clear: () => void };
  startDraftsman: () => void;
  stopDraftsman: () => void;
  draftsmanPlay: () => void;
  draftsmanPause: () => void;
  draftsmanReplay: () => void;
  draftsmanSeek: (p: number) => void;
  draftsmanSpeed: (s: number) => void;
  draftsmanFinish: () => void;
  draftsmanToggleOrbit: () => void;
  draftsmanJumpToStorey: (storey: number | string) => void;
  draftsmanCaptureBlueprint: (filename?: string) => unknown;
  draftsmanCapturePlanBook: () => Promise<void>;
  draftsmanSetPencilScale: (scale: number) => void;
  draftsmanSetPencilColor: (color: string) => void;
  draftsmanSetDockPosition: (pos: "bottom-left" | "bottom-center") => void;
  getDraftsmanStatus: () => DraftsmanStatus | null;
  dispose: () => void;
};
const sessionViewOptions = new Map<string, ViewOptions>();
const sessionSectionOptions = new Map<string, ModelSection>();

export type XrayViewerMemoryStats = {
  geometries: number;
  textures: number;
  activeRenderers: number;
  disposedGeometries: number;
  disposedTextures: number;
  lastUpdatedAt: number;
};

const activeRendererMemories = new Set<() => { geometries: number; textures: number }>();
let lastDisposedRendererMemory = { geometries: 0, textures: 0 };

function collectViewerMemoryStats(): XrayViewerMemoryStats {
  let geometries = 0;
  let textures = 0;
  for (const read of activeRendererMemories) {
    const snap = read();
    geometries += snap.geometries;
    textures += snap.textures;
  }
  return {
    geometries: activeRendererMemories.size > 0 ? geometries : lastDisposedRendererMemory.geometries,
    textures: activeRendererMemories.size > 0 ? textures : lastDisposedRendererMemory.textures,
    activeRenderers: activeRendererMemories.size,
    disposedGeometries: lastDisposedRendererMemory.geometries,
    disposedTextures: lastDisposedRendererMemory.textures,
    lastUpdatedAt: Date.now(),
  };
}

function publishViewerStatsHook(): void {
  if (typeof window === "undefined") return;
  const win = window as Window & {
    __xrayViewerStats?: { getMemoryStats: () => XrayViewerMemoryStats } & XrayViewerMemoryStats;
  };
  const snap = collectViewerMemoryStats();
  win.__xrayViewerStats = {
    ...snap,
    getMemoryStats: collectViewerMemoryStats,
  };
}

const categoryLabel = (category: string) => category.replace(/[-_]+/g, " ").replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
function sourceBuildingVisibilityObjects(model: SourceBuilding | null): VisibilityObject[] {
  return (model?.objects ?? []).map((part) => {
    const facets: VisibilityFacet[] = [];
    const kind = visibilityFacet("kind", part.category, categoryLabel(part.category));
    if (kind) facets.push(kind);
    // R-04: an authored design also carries the layers and alteration phase of the object each part belongs to (designedFacets.ts); no other model does.
    facets.push(...designedFacetsFor(model?.source.sha256, part.id));
    return { id: part.id, facets };
  });
}

export function createBuildingScene(
  host: HTMLDivElement,
  model: SourceBuilding,
  onSelect: (id: string | null) => void,
  onError: (message: string) => void,
  onScopeZoom: (zoom: number) => void,
  binding: { projectId: string; documentId: string; sceneId: string; sceneSha256: string },
  onNavigation: (mode: NavigationMode, viewChanged: boolean) => void,
  onCapture: (capture: "locked" | "drag" | null) => void,
  onDoor: (state: WalkDoorState | null) => void,
  onDraftsmanStatus?: (status: DraftsmanStatus | null) => void,
  onMeasure?: (state: DesignMeasureState) => void,
  onPinPicked?: (hit: { point: [number, number, number]; partId: string | null }) => void,
): SceneApi {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;
  renderer.domElement.setAttribute("aria-label", "Interactive source building model");
  renderer.domElement.setAttribute("role", "application");
  // [SC-21 designed model] begin: a designed scene has no source drawing, so it reports no source identity.
  const designedScene = binding.documentId === "designed";
  const studyScene = binding.documentId === "study" && binding.sceneId === "study";
  if (designedScene || studyScene) delete renderer.domElement.dataset.sourceSha256;
  else renderer.domElement.dataset.sourceSha256 = model.source.sha256;
  // [SC-21 designed model] end
  renderer.domElement.dataset.sceneSha256 = binding.sceneSha256;
  renderer.domElement.dataset.displayMode = "solid";
  renderer.domElement.dataset.meshCount = String(model.objects.length);
  const readRendererMemory = () => ({
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
  });
  activeRendererMemories.add(readRendererMemory);
  publishViewerStatsHook();
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const environment = createBuildingEnvironment(scene);
  scene.background = new THREE.Color("#e5e5df");
  const bounds = new THREE.Box3(
      new THREE.Vector3(...model.bounds.min),
      new THREE.Vector3(...model.bounds.max),
    ),
    center = studyScene ? new THREE.Vector3(0, 2, 0) : bounds.getCenter(new THREE.Vector3()),
    size = bounds.getSize(new THREE.Vector3()),
    span = studyScene ? 27 : Math.max(size.x, size.z);
  const perspective = new THREE.PerspectiveCamera(36, 1, 0.05, span * 12),
    orthographic = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, span * 12);
  let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspective;
  let controls: OrbitControls<THREE.PerspectiveCamera | THREE.OrthographicCamera> =
    new OrbitControls(camera, renderer.domElement);
  // R-07: the Visual settings this scene is showing, published with every view so a recorded view keeps them.
  let currentAppearance: BuildingAppearance | undefined;
  let options: ViewOptions = {
    wireframe: false,
    roof: true,
    cutaway: false,
    explode: false,
    plan: false,
    level: "all",
    visibility: EMPTY_MODEL_VISIBILITY,
  };
  let scope: ReturnType<typeof createModelScope> | null = null;
  let viewChanging = false;
  let navigation: ReturnType<typeof createFirstPersonNavigation> | null = null;
  let syncKeyHint = () => {};
  let doors: ReturnType<typeof createWalkDoors> | null = null;
  let arm: ReturnType<typeof createFirstPersonArm> | null = null;
  let currentDoorState: WalkDoorState | null = null;
  let draftsman: ReturnType<typeof createMagicPencilDraftsman> | null = null;
  const pbrLibrary = createPresentPbrLibrary();
  const crossfall = (model.diagnostics?.parameters as { slope?: unknown } | undefined)?.slope;
  const siteLayout = studyScene ? null : computeSiteContextLayout(bounds);
  const surfaces = studyScene
    ? studySurfaces(
        model.objects.some((p) => p.id === "site-canopy"),
        typeof crossfall === "number" && crossfall >= 0 && crossfall <= 0.2 ? crossfall : 0.168,
      )
    : studySurfaces(true, 0, {
        streetOrigin: [
          siteLayout!.cx,
          siteLayout!.cz,
          siteLayout!.driveway.z + siteLayout!.driveway.d * 0.5 + 3.4 - 2.9,
        ],
        lazyGrove: true,
      });
  if (!studyScene) surfaces.setActive(false);
  let streetSky: THREE.Texture | null = null;
  let presentActive = false;
  let presentTimePreset: PresentTimePresetId = "morning";
  let cameraGlide: { from: PresentCameraPose; to: PresentCameraPose; startedAt: number; durationMs: number } | null = null;
  let pinPickMode = false;
  let pinOverlayRoot: HTMLDivElement | null = null;
  let tiltShiftEnabled = false;
  const pinProjVec = new THREE.Vector3();
  let disposed = false,
    studioCaptureBusy = false,
    frame = 0;
  const render = () => {
    frame = 0;
    if (disposed || studioCaptureBusy) return;
    let glideActive = false;
    if (cameraGlide) {
      const elapsed = performance.now() - cameraGlide.startedAt;
      const t = Math.min(1, elapsed / Math.max(1, cameraGlide.durationMs));
      const pose = interpolateCameraPose(cameraGlide.from, cameraGlide.to, t);
      perspective.position.fromArray(pose.position);
      perspective.fov = pose.fov;
      perspective.updateProjectionMatrix();
      controls.target.fromArray(pose.target);
      camera.lookAt(controls.target);
      controls.update();
      if (t >= 1) cameraGlide = null;
      else glideActive = true;
    }
    const changing = navigation && navigation.mode !== "orbit" ? navigation.tick() : controls.update();
    const doorChanging = doors?.tick(navigation?.mode === "walk" && renderer.domElement.dataset.navigationTransition === "idle");
    const draftsmanChanging = draftsman ? draftsman.tick(performance.now()) : false;
    arm?.tick(navigation?.mode === "walk" ? currentDoorState : null);
    // #227 / #232: Scale perspective near/far with orbit distance for crisp 24-bit depth buffer precision on tall glass towers.
    if (camera instanceof THREE.PerspectiveCamera && (!navigation || navigation.mode === "orbit")) {
      const orbitDist = camera.position.distanceTo(controls.target);
      const nextNear = Math.max(0.08, Math.min(2.5, orbitDist * 0.003));
      const nextFar = Math.max(span * 12, orbitDist * 8);
      if (Math.abs(camera.near - nextNear) > 0.02 || Math.abs(camera.far - nextFar) > 50) {
        camera.near = nextNear;
        camera.far = nextFar;
        camera.updateProjectionMatrix();
      }
      // Slice 10: Architectural 24mm Tilt-Shift (two-point perspective keeps vertical wall lines strictly parallel)
      if (tiltShiftEnabled) {
        const levelY = Math.max(bounds.min.y + 1.65, controls.target.y);
        if (Math.abs(camera.position.y - levelY) > 0.002) {
          camera.position.y = levelY;
          camera.lookAt(controls.target.x, levelY, controls.target.z);
        }
        camera.updateProjectionMatrix();
        camera.projectionMatrix.elements[9] = -0.14;
      }
    }
    site.draw(() => renderer.render(scene, camera));
    scope?.render();
    if (pinOverlayRoot) {
      const w = renderer.domElement.clientWidth || host.clientWidth || 1;
      const h = renderer.domElement.clientHeight || host.clientHeight || 1;
      const markers = pinOverlayRoot.querySelectorAll<HTMLElement>("[data-pin-world]");
      for (const el of markers) {
        const raw = el.dataset.pinWorld;
        if (!raw) continue;
        const nums = raw.split(",").map(Number);
        if (nums.length !== 3 || !nums.every(Number.isFinite)) continue;
        pinProjVec.set(nums[0]!, nums[1]!, nums[2]!).project(camera);
        if (pinProjVec.z > 1 || pinProjVec.z < -1) {
          el.style.display = "none";
          continue;
        }
        const sx = (pinProjVec.x * 0.5 + 0.5) * w;
        const sy = (-pinProjVec.y * 0.5 + 0.5) * h;
        el.style.display = "inline-flex";
        el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
      }
    }
    renderer.domElement.dataset.renderCalls = String(renderer.info.render.calls);
    renderer.domElement.dataset.frameCount = String(
      Number(renderer.domElement.dataset.frameCount ?? 0) + 1,
    );
    renderer.domElement.dataset.cameraPosition = camera.position.toArray().join(",");
    renderer.domElement.dataset.cameraTarget = controls.target.toArray().join(",");
    renderer.domElement.dataset.cameraZoom = String(camera.zoom);
    publishViewerStatsHook();
    if (!studyScene) publishModelView({
      ...binding,
      sourceSha256: model.source.sha256,
      view: { wireframe: options.wireframe, roof: options.roof, cutaway: options.cutaway, explode: options.explode, plan: options.plan, level: options.level },
      visibility: options.visibility,
      section: options.section ?? createModelSection(model.bounds),
      selection: selected,
      appearance: currentAppearance,
      camera: {
        projection: camera instanceof THREE.PerspectiveCamera ? "perspective" : "orthographic",
        position: camera.position.toArray() as [number, number, number],
        target: controls.target.toArray() as [number, number, number],
        up: camera.up.toArray() as [number, number, number],
        zoom: camera.zoom,
        near: camera.near,
        far: camera.far,
        projectionMatrix: camera.projectionMatrix.toArray(),
      },
    });
    if (environment.tick() || presentEnv.tick() || changing || doorChanging || draftsmanChanging || glideActive) invalidate();
  };
  const invalidate = () => {
    if (!disposed && !frame) frame = requestAnimationFrame(render);
  };
  // True once the person (pointer, keyboard, zoom buttons, a standard view) or a restored view has set the camera: a resize then keeps it instead of refitting.
  let viewMoved = false;
  const configureControls = () => {
    controls.addEventListener("start", () => { viewMoved = true; });
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.screenSpacePanning = true;
    controls.maxPolarAngle = Math.PI * (studyScene ? 0.54 : 0.48);
    controls.minDistance = 2;
    controls.maxDistance = span * 6;
    controls.target.copy(center);
    controls.addEventListener("change", invalidate);
  };
  configureControls();
  const ambient = new THREE.HemisphereLight("#ffffff", "#8f9083", 2.25);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight("#fff6df", 3.2);
  sun.position.copy(center).add(new THREE.Vector3(-span * 0.5, span * 0.9, span * 0.55));
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -span;
  sun.shadow.camera.right = span;
  sun.shadow.camera.top = span;
  sun.shadow.camera.bottom = -span;
  sun.shadow.camera.near = 0.1;
  sun.shadow.camera.far = span * 4;
  sun.shadow.normalBias = 0.04;
  sun.shadow.bias = -0.00008;
  sun.shadow.radius = 2.4;
  scene.add(sun, sun.target);

  // Present Mode architectural GI rig (enabled only while Present Mode is active):
  // 1) Warm upward ground/soffit bounce light illuminating timber eaves & curved cantilever undersides
  const bounceLight = new THREE.DirectionalLight("#ffdcb0", 0);
  bounceLight.position.set(center.x, bounds.min.y - Math.max(4, span * 0.45), center.z + span * 0.6);
  bounceLight.target.position.copy(center);
  bounceLight.visible = false;
  // 2) Opposite-azimuth cool coastal sky fill preventing dead dark charcoal shadow faces
  const skyFillLight = new THREE.DirectionalLight("#c2dcf7", 0);
  skyFillLight.position.set(center.x - span * 0.65, center.y + span * 0.65, center.z - span * 0.5);
  skyFillLight.target.position.copy(center);
  skyFillLight.visible = false;
  // 3) Warm 2700K architectural interior room glow lights visible through recessed glazing
  const interiorRange = Math.max(10, span * 1.15);
  const interiorLights = [
    new THREE.PointLight("#ffbf73", 0, interiorRange, 1.5),
    new THREE.PointLight("#ffc882", 0, interiorRange, 1.5),
  ];
  interiorLights[0]!.position.set(center.x - size.x * 0.18, bounds.min.y + Math.max(1.5, size.y * 0.38), center.z);
  interiorLights[1]!.position.set(center.x + size.x * 0.18, bounds.min.y + Math.max(2.0, size.y * 0.72), center.z);
  for (const light of interiorLights) {
    light.visible = false;
    scene.add(light);
  }
  scene.add(bounceLight, bounceLight.target, skyFillLight, skyFillLight.target);
  const groundGeometry = new THREE.PlaneGeometry(span * 5, span * 5),
    groundMaterial = new THREE.MeshStandardMaterial({ color: "#d9dbd3", roughness: 1 }),
    ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(center.x, bounds.min.y, center.z);
  const presentEnv = createPresentEnvironment(renderer, scene, bounds, center, span, studyScene ? null : surfaces);
  if (!studyScene) surfaces.attach(groundMaterial, "lawn", { preserveBaseInCompare: true });
  ground.receiveShadow = true;
  scene.add(ground);
  const meshMap = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>(),
    parts = new Map(model.objects.map((p) => [p.id, p])),
    edges: THREE.LineSegments[] = [],
    materials = new Map<string, THREE.MeshStandardMaterial>();
  // Authored scene bounds add a 500 mm framing margin. Use the same grade
  // as Design so the surroundings stay put when moving between viewers.
  const base = bounds.min.y + 0.5;
  const site = createSiteScene({
    scene, renderer, ground, sun, hemi: ambient, materials, invalidate,
    bounds: () => ({
      x: center.x, y: center.z, width: size.x, depth: size.z,
      grade: base < -0.5 ? -0.01 : Math.min(0, base - 0.01),
    }),
  });
  let upperMin = Infinity;
  for (const part of model.objects)
    if (part.level === "upper") {
      for (let i = 1; i < part.positions.length; i += 3)
        upperMin = Math.min(upperMin, part.positions[i]);
    }
  const cutHeight =
    model.floorElevations?.upper ?? (Number.isFinite(upperMin) ? Math.max(upperMin, 0) : 0);
  const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.2),
    edgeMaterial = new THREE.LineBasicMaterial({
      color: "#273735",
      transparent: true,
      opacity: model.presentation?.edgeOpacity ?? 0.26,
    }),
    highlight = new THREE.MeshStandardMaterial({
      color: "#b8d3cb",
      emissive: "#234e43",
      emissiveIntensity: 0.22,
      roughness: 0.7,
      side: THREE.DoubleSide,
    });
  const wireMaterial = new THREE.LineBasicMaterial({
    color: "#315f59",
    transparent: true,
    opacity: 0.72,
    depthTest: false,
  });
  const clippedWireMaterial = wireMaterial.clone(),
    selectedWireMaterial = new THREE.LineBasicMaterial({ color: "#b25b21", depthTest: false }),
    selectedClippedWireMaterial = selectedWireMaterial.clone();
  const defaultSkyEnv = createCoastalSkyEnvironment(THREE, renderer);
  if (defaultSkyEnv) scene.environment = defaultSkyEnv.envMap;
  let presentModeActive = false;
  let activePresentPresetId: PresentTimePresetId = "morning";
  const applyViewerGlazingAndFrames = () => {
    const projectGlass = effectiveGlassStyle(currentAppearance);
    const projectFrame = effectiveFrameFinish(currentAppearance);
    const duskOverride = presentModeActive && activePresentPresetId === "dusk";
    for (const material of materials.values()) {
      const mKey = String(material.userData.materialKey ?? "");
      if (material.userData.siteGlass || mKey === "glass" || mKey.startsWith("glass-")) {
        const override = material.userData.glassStyleOverride as GlassStyleId | null;
        applyArchitecturalGlassStyle(THREE, material, override ?? projectGlass, { duskOverride });
      } else if (mKey === "frame" || mKey.startsWith("frame-") || mKey === "mullion") {
        const override = material.userData.frameFinishOverride as FrameFinishId | null;
        applyArchitecturalFrameFinish(material, override ?? projectFrame);
      }
    }
  };
  for (const part of model.objects) {
    const spec = model.materials[part.material],
      isSlab = part.category === "slab",
      isGlassPart = part.material === "glass" || part.material.startsWith("glass-") || classifyPbrSurface(part.material, studyScene ? "" : part.category) === "glass",
      key = part.material + ":" + (WALL_CATEGORIES.has(part.category) ? "wall" : isSlab ? "slab" : "solid");
    let material = materials.get(key);
    if (!material) {
      material = isGlassPart
        ? new THREE.MeshPhysicalMaterial({
            color: spec.color,
            roughness: spec.roughness ?? 0.03,
            metalness: spec.metalness ?? 0.14,
            opacity: spec.opacity ?? 0.72,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshStandardMaterial({
            color: spec.color,
            roughness: spec.roughness ?? 0.8,
            metalness: spec.metalness ?? 0,
            opacity: spec.opacity ?? 1,
            transparent: (spec.opacity ?? 1) < 1,
            depthWrite: (spec.opacity ?? 1) >= 1,
            side: THREE.DoubleSide,
            polygonOffset: isSlab,
            polygonOffsetFactor: isSlab ? 2 : 0,
            polygonOffsetUnits: isSlab ? 2 : 0,
          });
      if (studyScene) {
        surfaces.attach(material, part.material);
      } else {
        const partTag = `${part.material} ${part.category}`.toLowerCase();
        if (/asphalt|bitumen|roadway|street/.test(partTag)) {
          surfaces.attach(material, "asphalt", { preserveBaseInCompare: true });
        } else if (/terrain|ground|lawn|landscape/.test(partTag)) {
          surfaces.attach(material, "lawn", { preserveBaseInCompare: true });
        } else if (/kerb/.test(partTag)) {
          surfaces.attach(material, "concrete-kerb", { preserveBaseInCompare: true });
        } else if (/driveway|footpath|paving/.test(partTag)) {
          surfaces.attach(material, "concrete-path", { preserveBaseInCompare: true });
        } else if (/planter/.test(partTag)) {
          surfaces.attach(material, "lime", { preserveBaseInCompare: true });
        }
      }
      materials.set(key, material);
      material.userData.materialKey = part.material;
      material.userData.siteGlass = isGlassPart;
      material.userData.glassStyleOverride = glassStyleFromMaterialKey(part.material);
      material.userData.frameFinishOverride = frameFinishFromMaterialKey(part.material);
      material.userData.pbrKind = classifyPbrSurface(part.material, studyScene ? "" : part.category);
      material.userData.sourceAppearance = { color: material.color.clone(), metalness: material.metalness, roughness: material.roughness, opacity: material.opacity };
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(part.positions, 3));
    geometry.setIndex(part.indices);
    computeCreaseNormals(geometry, 32);
    ensureWorldBoxUVs(geometry);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = (spec.opacity ?? 1) > 0.9;
    mesh.receiveShadow = true;
    mesh.userData = { partId: part.id, baseMaterial: material };
    meshMap.set(part.id, mesh);
    scene.add(mesh);
    if (!studyScene) {
      const line = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 38), edgeMaterial);
      line.userData.solidEdge = !["room", "fixture", "solar", "fence"].includes(part.category);
      line.raycast = () => {};
      mesh.add(line);
      edges.push(line);
    }
  }
  applyViewerGlazingAndFrames();
  let selected: string | null = null;
  let integrityIsolate: Set<string> | null = null;
  const modelVisibilityObjects = sourceBuildingVisibilityObjects(model);
  let visibleIdentityIds = visibleObjectIds(modelVisibilityObjects, options.visibility);
  const sectionCaps: THREE.Mesh[] = [];
  const clearSectionCaps = () => {
    for (const cap of sectionCaps) {
      scene.remove(cap);
      cap.geometry.dispose();
      for (const material of Array.isArray(cap.material) ? cap.material : [cap.material]) material.dispose();
    }
    sectionCaps.length = 0;
  };
  const doorGeometry = prepareSourceWalkDoors(model, meshMap);
  const collisionMeshes = [...meshMap.values(), ...doorGeometry.extraMeshes];
  const supportMeshes = model.objects.filter((part) => ["room", "slab", "stair"].includes(part.category))
    .map((part) => meshMap.get(part.id)!);
  const walkWorld = createWalkCollisionWorld({ solids: () => collisionMeshes, supports: () => supportMeshes });
  doors = createWalkDoors({ doors: doorGeometry.doors, camera: perspective, canvas: renderer.domElement,
    solids: () => collisionMeshes, onChange: (state) => { currentDoorState = state; onDoor(state); }, invalidate });
  arm = createFirstPersonArm({ scene, camera: perspective, canvas: renderer.domElement, invalidate });
  const visiblePart = (part: SourceBuilding["objects"][number]) =>
    (!integrityIsolate || integrityIsolate.has(part.id)) &&
    visibleIdentityIds.has(part.id) &&
    !(
      options.wireframe &&
      /^(Clapboard reveal|Shutter louver)$/.test(part.label) &&
      selected !== part.id
    ) &&
    (!ROOF_CATEGORIES.has(part.category) || options.roof) &&
    (options.level === "all" ||
      (model.storeys?.some(storey => storey.id === options.level) ? part.storey === options.level : options.level === "ground"
        ? part.level !== "upper" && part.level !== "roof"
        : part.level !== "ground"));
  const fit = (direction?: [number, number, number]) => {
    viewMoved = direction !== undefined;
    const aspect = Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1);
    perspective.aspect = aspect;
    perspective.updateProjectionMatrix();
    if (studyScene && !direction) {
      // Frame the street elevation independently of road and tree extents.
      const halfHeight = Math.max(6.88, 12.6 / aspect);
      const range = Math.max(36, halfHeight * 1.48);
      perspective.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(halfHeight / range));
      perspective.position.set(-1.34, .48, range);
      controls.target.set(-.14, 2.32, 0);
      perspective.lookAt(controls.target);
      perspective.updateProjectionMatrix();
      controls.update();
      invalidate();
      return;
    }
    const dir = new THREE.Vector3(...(direction ?? model.presentation?.cameraDirection ?? [0.8, 0.67, 1.2] as [number, number, number])).normalize(),
      right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(),
      up = new THREE.Vector3().crossVectors(dir, right),
      tan = Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2));
    let distance = 1;
    const effective = new THREE.Box3();
    const vertex = new THREE.Vector3();
    for (const part of model.objects)
      if (visiblePart(part))
        for (let i = 0; i < part.positions.length; i += 3)
          effective.expandByPoint(
            vertex.set(part.positions[i], part.positions[i + 1], part.positions[i + 2]),
          );
    if (effective.isEmpty()) effective.copy(bounds);
    if (options.explode) effective.max.y += 4;
    const center = effective.getCenter(new THREE.Vector3()),
      size = effective.getSize(new THREE.Vector3());
    for (const x of [effective.min.x, effective.max.x])
      for (const y of [effective.min.y, effective.max.y])
        for (const z of [effective.min.z, effective.max.z]) {
          const delta = new THREE.Vector3(x, y, z).sub(center);
          distance = Math.max(
            distance,
            Math.abs(delta.dot(up)) / tan + delta.dot(dir),
            Math.abs(delta.dot(right)) / (tan * aspect) + delta.dot(dir),
          );
        }
    perspective.position.copy(center).addScaledVector(dir, distance * 1.08);
    perspective.up.set(0, 1, 0);
    perspective.lookAt(center);
    const half = Math.max(size.z / 2, size.x / (2 * aspect)) * 1.25;
    orthographic.left = -half * aspect;
    orthographic.right = half * aspect;
    orthographic.top = half;
    orthographic.bottom = -half;
    orthographic.zoom = 1;
    orthographic.position.copy(center).add(new THREE.Vector3(0, span * 2, 0));
    orthographic.up.fromArray(model.presentation?.planUp ?? [0, 0, -1]);
    orthographic.lookAt(center);
    orthographic.updateProjectionMatrix();
    controls.target.copy(center);
    controls.update();
    invalidate();
  };
  const resize = () => {
    renderer.setSize(Math.max(host.clientWidth, 1), Math.max(host.clientHeight, 1), false);
    if (navigation && navigation.mode !== "orbit") {
      perspective.aspect = Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1);
      perspective.updateProjectionMatrix();
      invalidate();
    } else if (viewMoved) {
      // The view the person set stays; only the frame around it changes shape.
      const aspect = Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1);
      perspective.aspect = aspect;
      perspective.updateProjectionMatrix();
      orthographic.left = -orthographic.top * aspect;
      orthographic.right = orthographic.top * aspect;
      orthographic.updateProjectionMatrix();
      invalidate();
    } else fit();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  const apply = () => {
    const section = options.section ?? createModelSection(model.bounds);
    const activeSectionPlanes = threeSectionPlanes(section);
    const sectionPlaneData = modelSectionPlanes(section);
    const cutawayPlanes = options.cutaway ? [plane] : [];
    plane.constant =
      (options.level === "upper" ? cutHeight : 0) + 1.2 + (options.explode ? 1.5 : 0);
    ground.visible = !options.wireframe && (!studyScene || !parts.has("site-lawn"));
    highlight.visible = !options.wireframe;
    clippedWireMaterial.clippingPlanes = [...cutawayPlanes, ...activeSectionPlanes];
    selectedClippedWireMaterial.clippingPlanes = [...cutawayPlanes, ...activeSectionPlanes];
    clearSectionCaps();
    for (const [id, mesh] of [...meshMap, ...doorGeometry.extraMeshes.map((mesh) => [mesh.userData.partId as string, mesh] as const)]) {
      const part = parts.get(id)!;
      mesh.visible = visiblePart(part);
      if (mesh.matrixAutoUpdate) mesh.position.y = options.explode
        ? ROOF_CATEGORIES.has(part.category)
          ? 4
          : WALL_CATEGORIES.has(part.category) || part.category === "column"
            ? 1.5
            : part.category === "room"
              ? 0.12
              : 0
        : 0;
      const base = mesh.userData.baseMaterial as THREE.MeshStandardMaterial;
      base.visible = !options.wireframe;
      mesh.castShadow = !options.wireframe && (model.materials[part.material].opacity ?? 1) > 0.9;
      base.clipShadows = true;
      const cutawayForPart = options.cutaway && WALL_CATEGORIES.has(part.category) ? [plane] : [];
      base.clippingPlanes = [...cutawayForPart, ...activeSectionPlanes];
      mesh.material = selected === id ? highlight : base;
      if (selected === id) highlight.clippingPlanes = base.clippingPlanes;
      for (const child of mesh.children) {
        const line = child as THREE.LineSegments;
        line.material = options.wireframe
          ? selected === id
            ? WALL_CATEGORIES.has(part.category)
              ? selectedClippedWireMaterial
              : selectedWireMaterial
            : WALL_CATEGORIES.has(part.category)
              ? clippedWireMaterial
              : wireMaterial
          : edgeMaterial;
        (line.material as THREE.LineBasicMaterial).clippingPlanes = [...cutawayForPart, ...activeSectionPlanes];
        line.visible =
          options.wireframe ||
          (!presentModeActive && line.userData.solidEdge && (!options.cutaway || !WALL_CATEGORIES.has(part.category)));
      }
      if (mesh.visible && !options.wireframe && sectionPlaneData.length) {
        const positions = mesh.geometry.getAttribute("position").array as ArrayLike<number>;
        const indices = mesh.geometry.index?.array ? Array.from(mesh.geometry.index.array) : Array.from({ length: mesh.geometry.getAttribute("position").count }, (_, index) => index);
        for (const surface of sectionCapSurfaces(Array.from(positions), indices, sectionPlaneData)) {
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute("position", new THREE.Float32BufferAttribute(surface.positions, 3));
          geometry.setIndex(surface.indices);
          geometry.computeVertexNormals();
          const capMaterial = base.clone();
          capMaterial.side = THREE.DoubleSide;
          capMaterial.depthWrite = true;
          capMaterial.colorWrite = true;
          capMaterial.polygonOffset = true;
          capMaterial.polygonOffsetFactor = -1;
          capMaterial.clippingPlanes = [...cutawayForPart, ...activeSectionPlanes.filter((_, index) => index !== surface.planeIndex)];
          const cap = new THREE.Mesh(geometry, capMaterial);
          cap.name = `section-cap-${id}`;
          cap.userData.sectionCapFor = id;
          cap.frustumCulled = false;
          scene.add(cap);
          sectionCaps.push(cap);
        }
      }
    }
    renderer.domElement.dataset.displayMode = options.wireframe ? "wireframe" : "solid";
    renderer.domElement.dataset.cameraPosition = camera.position.toArray().join(",");
    renderer.domElement.dataset.level = options.level;
    renderer.domElement.dataset.roof = String(options.roof);
    renderer.domElement.dataset.cutaway = String(options.cutaway);
    renderer.domElement.dataset.explode = String(options.explode);
    renderer.domElement.dataset.projection = options.plan ? "orthographic-plan" : "perspective";
    renderer.domElement.dataset.visibleMeshCount = String(
      [...meshMap.values()].filter((m) => m.visible).length,
    );
    renderer.domElement.dataset.sectionCapCount = String(sectionCaps.length);
    renderer.domElement.dataset.visibleObjectIds = JSON.stringify(model.objects.filter(visiblePart).map((part) => part.id).sort());
    invalidate();
  };
  // R-09: an authored design can be measured (its scale is known by construction); a reconstruction cannot be, here.
  const measureLayer = designedScene ? createDesignMeasureLayer({
    scene, camera: () => camera, canvas: renderer.domElement, meshes: () => [...meshMap.values()],
    hitFilter: (h) => !options.cutaway || !WALL_CATEGORIES.has(parts.get(h.object.userData.partId)!.category) || h.point.y <= plane.constant,
    scale: designMeasurementScale(model), accuracyMm: designMeasurementAccuracyMm(model.objects),
    refusal: () => options.explode ? "Turn Explode off to measure: exploded parts are moved away from where the design puts them."
      : navigation && navigation.mode !== "orbit" ? "Leave Fly or Walk to measure." : null,
    invalidate, onChange: (state) => onMeasure?.(state),
  }) : null;
  const pointer = new THREE.Vector2(),
    ray = new THREE.Raycaster();
  let down: { x: number; y: number } | null = null;
  const onDown = (event: PointerEvent) => {
    down = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
  };
  const onUp = (event: PointerEvent) => {
    if (navigation && navigation.mode !== "orbit") return;
    if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) {
      down = null;
      return;
    }
    down = null;
    if (measureLayer?.pick(event.clientX, event.clientY)) return;
    const hit = visibleHit(event.clientX, event.clientY);
    if (pinPickMode && onPinPicked) {
      pinPickMode = false;
      const pt: [number, number, number] = hit
        ? [Math.round(hit.point.x * 1000) / 1000, Math.round(hit.point.y * 1000) / 1000, Math.round(hit.point.z * 1000) / 1000]
        : [Math.round(controls.target.x * 1000) / 1000, Math.round(controls.target.y * 1000) / 1000, Math.round(controls.target.z * 1000) / 1000];
      onPinPicked({ point: pt, partId: hit?.object.userData.partId ?? null });
      return;
    }
    onSelect(hit?.object.userData.partId ?? null);
  };
  function visibleHit(x: number, y: number) {
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointer.set(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2);
    camera.updateMatrixWorld();
    ray.setFromCamera(pointer, camera);
    return ray
      .intersectObjects(
        [...meshMap.values()].filter((m) => m.visible),
        false,
      )
      .find(h => !meshMap.get(h.object.userData.partId)?.material.clippingPlanes?.some(p => p.distanceToPoint(h.point) < 0));
  }
  const lost = (event: Event) => {
    event.preventDefault();
    onError("The 3D graphics context was interrupted. Reopen Model to restore the viewer.");
  };
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointerup", onUp);
  renderer.domElement.addEventListener("webglcontextlost", lost);
  scope = createModelScope({
    host,
    renderer,
    scene,
    getCamera: () => camera,
    onInvalidate: invalidate,
    onZoomChange: onScopeZoom,
  });
  apply();
  navigation = createFirstPersonNavigation({
    canvas: renderer.domElement, camera: perspective, bounds,
    floor: () => model.storeys?.find((s) => s.id === options.level)?.elevation
      ?? model.floorElevations?.[options.level === "upper" ? "upper" : "ground"] ?? bounds.min.y,
    invalidate,
    onCaptureChange: onCapture,
    walkWorld: () => walkWorld,
    onInteract: () => doors?.interact(),
    interactionBusy: () => doors?.busy ?? false,
    onChange(mode) {
      controls.enabled = mode === "orbit";
      syncKeyHint();
      if (mode === "orbit") {
        controls.target.copy(perspective.position).addScaledVector(perspective.getWorldDirection(new THREE.Vector3()), 5);
        controls.update();
      } else if (mode === "walk") {
        // The orbit near plane can reach 2.5 m on a large model, hiding nearby doors and walls.
        perspective.near = 0.05;
        perspective.updateProjectionMatrix();
      }
      onNavigation(mode, viewChanging);
    },
  });
  // R-14: the canvas takes focus, and orbit, pan, zoom and fit work from the keyboard while the orbit controls own the view (not during fly or walk).
  const detachKeyboard = attachOrbitKeyboard({ canvas: renderer.domElement, camera: () => camera, controls: () => controls, fit: () => { navigation?.stop(); fit(); }, invalidate, onMove: () => { viewMoved = true; }, active: () => controls.enabled });
  syncKeyHint = detachKeyboard.sync;
  return {
    site,
    interactDoor: () => doors?.interact(),
    canvas: renderer.domElement,
    walkHit(x, y) {
      const hit = visibleHit(x, y);
      if (!hit) return null;
      const part = parts.get(hit.object.userData.partId);
      return part ? walkSurfaceFromIntersection(part, hit, ray.ray.direction) : null;
    },
    rememberOrbit() {
      const moved = viewMoved;
      const position = camera.position.clone(), target = controls.target.clone(), up = camera.up.clone(), zoom = camera.zoom;
      return () => {
        if (disposed) return;
        viewMoved = moved;
        camera.position.copy(position);
        camera.up.copy(up);
        camera.zoom = zoom;
        controls.target.copy(target);
        camera.lookAt(target);
        camera.updateProjectionMatrix();
        controls.update();
        invalidate();
      };
    },
    holdWalk: (direction, down) => navigation?.holdWalk(direction, down),
    navigate: (mode, start) => navigation!.start(mode, start),
    captureNavigation: () => navigation!.capture(),
    stopNavigation: () => navigation?.stop(),
    setStudyStreet(settings: StreetSettings, divider: number) {
      surfaces.tune(settings, divider);
      invalidate();
    },
    setPresentMode(enabled: boolean, presetId: PresentTimePresetId, showLandscape = true, showEntourage = true) {
      presentActive = enabled;
      presentTimePreset = presetId;
      const preset = getPresentTimePreset(presetId);
      if (enabled) {
        // Orient the study street to the morning sun, independent of project north.
        const sunOffset = sunOffsetFromPreset(studyScene ? { ...preset, sunAzimuthDeg: preset.sunAzimuthDeg - 158 } : preset, Math.max(span * 1.4, 24));
        surfaces.setActive(true);
        surfaces.set(presetId, sunOffset);
        sun.position.set(center.x + sunOffset[0], center.y + sunOffset[1], center.z + sunOffset[2]);
        sun.color.set(preset.sunColor);
        sun.intensity = preset.sunIntensity;
        sun.castShadow = true;
        // High-precision Present Mode shadow map: 4096 on hardware GPUs, crisp 2048 on software WebGL
        const glCtx = renderer.getContext();
        const dbgInfo = glCtx.getExtension("WEBGL_debug_renderer_info");
        const gpuRendererStr = dbgInfo ? String(glCtx.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) ?? "") : "";
        const isSoftwareGl = /swiftshader|llvmpipe|software|mesa/i.test(gpuRendererStr);
        const targetShadowRes = !isSoftwareGl && renderer.capabilities.maxTextureSize >= 4096 ? 4096 : 2048;
        if (sun.shadow.mapSize.x !== targetShadowRes) {
          sun.shadow.map?.dispose();
          sun.shadow.map = null;
          sun.shadow.mapSize.set(targetShadowRes, targetShadowRes);
        }
        const shadowExtent = studyScene ? 18 : Math.max(span * 1.15, 18);
        sun.shadow.camera.left = -shadowExtent;
        sun.shadow.camera.right = shadowExtent;
        sun.shadow.camera.top = shadowExtent;
        sun.shadow.camera.bottom = -shadowExtent;
        sun.shadow.camera.near = 0.5;
        sun.shadow.camera.far = Math.max(span * 5, 95);
        sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.normalBias = studyScene ? .009 : .015;
        sun.shadow.bias = -0.0001;
        sun.shadow.radius = 2.4;
        sun.shadow.needsUpdate = true;

        // Warm upward bounce light & cool sky rim fill for realistic architectural soffits & shadow depth
        bounceLight.visible = true;
        bounceLight.position.set(
          center.x - sunOffset[0] * 0.45,
          bounds.min.y - Math.max(4, span * 0.4),
          center.z - sunOffset[2] * 0.45,
        );
        bounceLight.color.set(presetId === "dusk" ? "#8ca0bf" : presetId === "golden" ? "#ffbe80" : "#ffdfb8");
        bounceLight.intensity = presetId === "dusk" ? 0.25 : presetId === "golden" ? 0.78 : 0.62;

        skyFillLight.visible = true;
        skyFillLight.position.set(
          center.x - sunOffset[0] * 0.75,
          center.y + Math.max(span * 0.65, 12),
          center.z - sunOffset[2] * 0.75,
        );
        skyFillLight.color.set(presetId === "dusk" ? "#5d82ba" : presetId === "golden" ? "#ffd8b8" : "#bdd8f6");
        skyFillLight.intensity = presetId === "dusk" ? 0.55 : presetId === "golden" ? 0.52 : 0.48;

        const interiorIntensity = presetId === "dusk" ? 28 : presetId === "golden" ? 7.5 : 1.8;
        for (const light of interiorLights) {
          light.visible = true;
          light.intensity = studyScene ? 0 : interiorIntensity;
        }

        ambient.color.set(preset.skyColor);
        ambient.groundColor.set(preset.groundBounceColor);
        ambient.intensity = preset.ambientIntensity * (studyScene ? .66 : .86);
        renderer.toneMappingExposure = preset.exposure * (studyScene ? .92 : 1);
        renderer.shadowMap.enabled = true;
        ground.visible = !showLandscape && (!studyScene || !parts.has("site-lawn"));
        presentModeActive = true;
        activePresentPresetId = presetId;
        environment.set({ ...(currentAppearance ?? DEFAULT_APPEARANCE), environment: preset.environment, shadows: true });
        presentEnv.update(enabled, presetId, showLandscape, showEntourage);
        if (studyScene) {
          surfaces.renderPlanterShadow(renderer, scene, parts, meshMap, sunOffset);
        } else if (showLandscape) {
          const planterCtx = presentEnv.getPlanterCasters?.();
          surfaces.renderPlanterShadow(renderer, scene, parts, meshMap, sunOffset, planterCtx ? {
            casterBox: planterCtx.casterBox,
            extraCasters: planterCtx.casters,
          } : undefined);
        } else {
          surfaces.renderPlanterShadow(renderer, scene, parts, meshMap, sunOffset);
        }
        if (studyScene) {
          streetSky?.dispose();
          streetSky = studySky(presetId, parts.has("site-canopy"));
          if (streetSky) scene.background = streetSky;
        }
        // Zero black CAD outlines in Present Mode (still respects explicit Wireframe mode)
        edgeMaterial.opacity = 0;
        for (const line of edges) line.visible = options.wireframe;
        const groundPbr = pbrLibrary.get("ground");
        if (groundPbr) {
          groundMaterial.map = groundPbr.map;
          groundMaterial.normalMap = groundPbr.normalMap;
          groundMaterial.normalScale.set(groundPbr.normalScale, groundPbr.normalScale);
          groundMaterial.roughnessMap = groundPbr.roughnessMap;
          groundMaterial.bumpMap = null;
          groundMaterial.color.set(presetId === "dusk" ? "#5f6865" : "#d8dccf");
          groundMaterial.needsUpdate = true;
        }
        for (const material of materials.values()) {
          const pbrKind = material.userData.pbrKind ?? "render";
          const source = material.userData.sourceAppearance;
          const mKey = String(material.userData.materialKey ?? "");
          if (studyScene && (mKey.startsWith("garden-") || ["bronze", "shadow", "oak", "lining", "opal"].includes(mKey))) continue;
          if (pbrKind === "glass" || material.userData.siteGlass || mKey === "glass" || mKey.startsWith("glass-")) {
            const override = material.userData.glassStyleOverride as GlassStyleId | null;
            applyArchitecturalGlassStyle(THREE, material, override ?? effectiveGlassStyle(currentAppearance), { duskOverride: presetId === "dusk" });
            if (studyScene && mKey === "glass") {
              material.side = THREE.FrontSide;
              material.map = null;
              material.opacity = presetId === "dusk" ? .43 : .68;
              material.needsUpdate = true;
            }
          } else if (mKey === "frame" || mKey.startsWith("frame-") || mKey === "mullion") {
            const override = material.userData.frameFinishOverride as FrameFinishId | null;
            applyArchitecturalFrameFinish(material, override ?? effectiveFrameFinish(currentAppearance));
          } else if (pbrKind === "dark-frame") {
            material.map = null;
            material.normalMap = null;
            material.roughnessMap = null;
            material.bumpMap = null;
            material.roughness = 0.28;
            material.metalness = 0.72;
            material.envMapIntensity = 1.45;
            material.emissive.set("#000000");
            material.emissiveIntensity = 0;
          } else {
            const pair = pbrLibrary.get(pbrKind);
            if (pair) {
              material.map = pair.map;
              material.normalMap = pair.normalMap;
              material.normalScale.set(pair.normalScale, pair.normalScale);
              material.roughnessMap = pair.roughnessMap;
              material.bumpMap = null;
              material.roughness = pair.roughness;
              material.metalness = pair.metalness;
            }
            material.envMapIntensity = 0.92;
            if (source) {
              // Preserve authored surface hue while letting rich PBR texture albedo shine naturally
              const blend = studyScene && pbrKind === "brick" ? .08 : pbrKind === "timber" || pbrKind === "brick" || pbrKind === "breeze-block" ? 0.45 : 0.28;
              material.color.copy(source.color).lerp(new THREE.Color("#ffffff"), blend);
            }
            material.emissive.set("#000000");
            material.emissiveIntensity = 0;
          }
          material.needsUpdate = true;
        }
      } else {
        presentModeActive = false;
        if (!studyScene) surfaces.setActive(false);
        bounceLight.visible = false;
        bounceLight.intensity = 0;
        skyFillLight.visible = false;
        skyFillLight.intensity = 0;
        for (const light of interiorLights) {
          light.visible = false;
          light.intensity = 0;
        }
        presentEnv.update(false, presetId, showLandscape, showEntourage);
        if (defaultSkyEnv) scene.environment = defaultSkyEnv.envMap;
        ground.visible = true;
        sun.position.copy(center).add(new THREE.Vector3(-span * 0.5, span * 0.9, span * 0.55));
        sun.color.set("#fff6df");
        sun.intensity = 3.2 * (currentAppearance?.lighting ?? 1);
        sun.shadow.camera.left = -span;
        sun.shadow.camera.right = span;
        sun.shadow.camera.top = span;
        sun.shadow.camera.bottom = -span;
        sun.shadow.camera.far = span * 4;
        sun.shadow.camera.updateProjectionMatrix();
        sun.shadow.normalBias = 0.04;
        sun.shadow.bias = -0.00008;
        ambient.color.set("#ffffff");
        ambient.groundColor.set("#8f9083");
        ambient.intensity = 2.25 * (currentAppearance?.lighting ?? 1);
        renderer.toneMappingExposure = 1.15;
        edgeMaterial.opacity = model.presentation?.edgeOpacity ?? 0.26;
        groundMaterial.map = null;
        groundMaterial.normalMap = null;
        groundMaterial.roughnessMap = null;
        groundMaterial.bumpMap = null;
        groundMaterial.color.set(currentAppearance?.background ?? "#d9dbd3");
        groundMaterial.needsUpdate = true;
        for (const material of materials.values()) {
          const source = material.userData.sourceAppearance;
          material.map = null;
          material.normalMap = null;
          material.roughnessMap = null;
          material.bumpMap = null;
          material.envMapIntensity = 1;
          material.emissive.set("#000000");
          material.emissiveIntensity = 0;
          if (source) {
            material.color.copy(source.color);
            material.metalness = source.metalness;
            material.roughness = source.roughness;
            if (typeof source.opacity === "number") material.opacity = source.opacity;
          }
          material.needsUpdate = true;
        }
        applyViewerGlazingAndFrames();
        if (currentAppearance) environment.set(currentAppearance);
        apply();
      }
      renderer.domElement.dataset.presentMode = enabled ? presetId : "off";
      renderer.domElement.dataset.presentLandscape = enabled && showLandscape ? "on" : "off";
      invalidate();
    },
    setTiltShift(enabled: boolean) {
      tiltShiftEnabled = enabled;
      if (enabled) {
        perspective.fov = 38;
        const levelY = Math.max(bounds.min.y + 1.65, center.y * 0.65);
        perspective.position.y = levelY;
        controls.target.y = levelY;
        controls.update();
        perspective.updateProjectionMatrix();
        perspective.projectionMatrix.elements[9] = -0.14;
      } else {
        perspective.fov = 40;
        perspective.updateProjectionMatrix();
      }
      renderer.domElement.dataset.tiltShift = enabled ? "on" : "off";
      invalidate();
    },
    async renderStudioStill(opts: {
      width: number;
      height: number;
      samples: number;
      metadataStamp: string;
      onProgress: (completed: number, total: number) => void;
      signal?: AbortSignal;
    }) {
      navigation?.stop();
      if (camera !== perspective) {
        controls.dispose();
        camera = perspective;
        controls = new OrbitControls(camera, renderer.domElement);
        configureControls();
      }
      studioCaptureBusy = true;
      try {
        const res = await renderProgressiveStudioStill({
          renderer,
          scene,
          camera: perspective,
          sun,
          center,
          width: opts.width,
          height: opts.height,
          samples: opts.samples,
          metadataStamp: opts.metadataStamp,
          tiltShift: tiltShiftEnabled,
          onProgress: opts.onProgress,
          signal: opts.signal,
        });
        return res;
      } finally {
        studioCaptureBusy = false;
        invalidate();
      }
    },
    async renderPathTraceStill(opts: {
      width: number;
      height: number;
      samples: number;
      metadataStamp: string;
      onProgress: (completed: number, total: number) => void;
      onPreview?: (dataUrl: string, completed: number, total: number) => void;
      signal?: AbortSignal;
    }) {
      navigation?.stop();
      if (camera !== perspective) {
        controls.dispose();
        camera = perspective;
        controls = new OrbitControls(camera, renderer.domElement);
        configureControls();
      }
      studioCaptureBusy = true;
      try {
        return await renderProgressivePathTraceStill({
          renderer,
          scene,
          camera: perspective,
          sun,
          center,
          width: opts.width,
          height: opts.height,
          samples: opts.samples,
          metadataStamp: opts.metadataStamp,
          tiltShift: tiltShiftEnabled,
          onProgress: opts.onProgress,
          onPreview: opts.onPreview,
          signal: opts.signal,
        });
      } finally {
        studioCaptureBusy = false;
        invalidate();
      }
    },
    captureGeometryLockPasses(projectId: string, projectName: string, width = 1280, height = 720) {
      navigation?.stop();
      if (camera !== perspective) {
        controls.dispose();
        camera = perspective;
        controls = new OrbitControls(camera, renderer.domElement);
        configureControls();
      }
      studioCaptureBusy = true;
      try {
        return captureGeometryLockPasses({
          renderer,
          scene,
          camera: perspective,
          projectId,
          projectName,
          width,
          height,
          cameraMeta: {
            position: [perspective.position.x, perspective.position.y, perspective.position.z],
            target: [controls.target.x, controls.target.y, controls.target.z],
            fov: perspective.fov,
            tiltShift: tiltShiftEnabled,
          },
        });
      } finally {
        studioCaptureBusy = false;
        invalidate();
      }
    },
    getCameraPose(): PresentCameraPose {
      return {
        position: [perspective.position.x, perspective.position.y, perspective.position.z],
        target: [controls.target.x, controls.target.y, controls.target.z],
        fov: perspective.fov,
      };
    },
    glideToCamera(pose: PresentCameraPose, durationMs = 950) {
      navigation?.stop();
      viewMoved = true;
      if (camera !== perspective) {
        controls.dispose();
        camera = perspective;
        controls = new OrbitControls(camera, renderer.domElement);
        configureControls();
      }
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (reduced || durationMs <= 0) {
        cameraGlide = null;
        perspective.position.fromArray(pose.position);
        perspective.fov = pose.fov;
        perspective.updateProjectionMatrix();
        controls.target.fromArray(pose.target);
        camera.lookAt(controls.target);
        controls.update();
        invalidate();
        return;
      }
      cameraGlide = {
        from: {
          position: [perspective.position.x, perspective.position.y, perspective.position.z],
          target: [controls.target.x, controls.target.y, controls.target.z],
          fov: perspective.fov,
        },
        to: pose,
        startedAt: performance.now(),
        durationMs,
      };
      invalidate();
    },
    captureStill4KFrame(opts?: {
      sceneTitle?: string;
      revision?: number;
      presetLabel?: string;
      engine?: "Three.js Studio" | "Path-Trace Accumulation";
    }): { dataUrl: string; fileName: string; stamp: string } | null {
      const prevW = renderer.domElement.clientWidth || host.clientWidth || 1280;
      const prevH = renderer.domElement.clientHeight || host.clientHeight || 720;
      const prevRatio = renderer.getPixelRatio();
      const prevAspect = perspective.aspect;
      try {
        renderer.setPixelRatio(1);
        renderer.setSize(3840, 2160, false);
        perspective.aspect = 3840 / 2160;
        perspective.updateProjectionMatrix();
        site.draw(() => renderer.render(scene, camera));
        if (canvasIsBlank(renderer.domElement)) {
          onError(BLANK_VIEW_MESSAGE);
          return null;
        }
        const out = document.createElement("canvas");
        out.width = 3840;
        out.height = 2160;
        const ctx = out.getContext("2d");
        if (!ctx) return null;
        ctx.drawImage(renderer.domElement, 0, 0, 3840, 2160);

        const sceneTitle = opts?.sceneTitle?.trim() || model.source.name || "Present View";
        const revisionLabel = `Rev ${opts?.revision ?? 1}`;
        const presetLabel = opts?.presetLabel || getPresentTimePreset(activePresentPresetId).label;
        const engineLabel = opts?.engine ?? "Three.js Studio";
        const pos = [perspective.position.x, perspective.position.y, perspective.position.z].map((v) => v.toFixed(2)).join(",");
        const tgt = [controls.target.x, controls.target.y, controls.target.z].map((v) => v.toFixed(2)).join(",");
        const stamp = `${sceneTitle} · ${revisionLabel} · ${presetLabel} · ${engineLabel} · Cam [${pos}] → [${tgt}]`;

        ctx.font = "600 28px system-ui, sans-serif";
        const measuredW = Math.ceil(ctx.measureText(stamp).width);
        const boxW = Math.min(3712, measuredW + 72);
        ctx.fillStyle = "rgba(18, 20, 22, 0.78)";
        ctx.fillRect(64, 2020, boxW, 76);
        ctx.fillStyle = "#faf7f2";
        ctx.textBaseline = "middle";
        ctx.fillText(stamp, 100, 2058, boxW - 72);

        const safeBase = sceneTitle.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "xray-present";
        return {
          dataUrl: out.toDataURL("image/png"),
          fileName: `${safeBase}-4k.png`,
          stamp,
        };
      } finally {
        renderer.setPixelRatio(prevRatio);
        renderer.setSize(prevW, prevH, false);
        perspective.aspect = prevAspect;
        perspective.updateProjectionMatrix();
        site.draw(() => renderer.render(scene, camera));
        invalidate();
      }
    },
    captureStill4K(
      opts?:
        | string
        | {
            sceneTitle?: string;
            revision?: number;
            presetLabel?: string;
            engine?: "Three.js Studio" | "Path-Trace Accumulation";
          },
    ) {
      const normalized = typeof opts === "string" ? { sceneTitle: opts } : opts;
      const frame = this.captureStill4KFrame(normalized);
      if (!frame) return false;
      const anchor = document.createElement("a");
      anchor.download = frame.fileName;
      anchor.href = frame.dataUrl;
      anchor.click();
      return true;
    },
    getMemoryStats() {
      return {
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
      };
    },
    async recordWalkthroughVideo(
      scenes: readonly PresentCameraScene[],
      onProgress: (pct: number) => void,
      signal: AbortSignal,
    ): Promise<Blob | null> {
      if (typeof MediaRecorder === "undefined" || typeof renderer.domElement.captureStream !== "function") {
        onError("Video recording is not supported in this browser.");
        return null;
      }
      navigation?.stop();
      if (camera !== perspective) {
        controls.dispose();
        camera = perspective;
        controls = new OrbitControls(camera, renderer.domElement);
        configureControls();
      }
      const stream = renderer.domElement.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : MediaRecorder.isTypeSupported("video/webm")
          ? "video/webm"
          : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 }) : new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      const donePromise = new Promise<Blob | null>((resolve) => {
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          resolve(signal.aborted ? null : new Blob(chunks, { type: mimeType || "video/webm" }));
        };
      });

      const poses: PresentCameraPose[] =
        scenes.length >= 2
          ? scenes.map((s) => s.camera)
          : (() => {
              const cur = {
                position: [perspective.position.x, perspective.position.y, perspective.position.z] as [number, number, number],
                target: [controls.target.x, controls.target.y, controls.target.z] as [number, number, number],
                fov: perspective.fov,
              };
              const radius = Math.max(8, Math.hypot(cur.position[0] - cur.target[0], cur.position[2] - cur.target[2]));
              const baseAngle = Math.atan2(cur.position[0] - cur.target[0], cur.position[2] - cur.target[2]);
              const h = Math.max(2.2, cur.position[1]);
              return [0, 1, 2, 3].map((step) => {
                const a = baseAngle + step * (Math.PI / 2.2);
                return {
                  position: [cur.target[0] + Math.sin(a) * radius, h, cur.target[2] + Math.cos(a) * radius] as [number, number, number],
                  target: cur.target,
                  fov: cur.fov,
                };
              });
            })();

      const segmentMs = 1800;
      const totalMs = Math.max(1800, (poses.length - 1) * segmentMs);
      recorder.start(250);
      const started = performance.now();

      await new Promise<void>((resolve) => {
        const stepFrame = (now: number) => {
          if (disposed || signal.aborted) {
            resolve();
            return;
          }
          const elapsed = now - started;
          const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
          onProgress(pct);
          if (elapsed >= totalMs) {
            const finalPose = poses[poses.length - 1]!;
            perspective.position.fromArray(finalPose.position);
            controls.target.fromArray(finalPose.target);
            perspective.fov = finalPose.fov;
            perspective.updateProjectionMatrix();
            camera.lookAt(controls.target);
            controls.update();
            site.draw(() => renderer.render(scene, camera));
            resolve();
            return;
          }
          const segFloat = elapsed / segmentMs;
          const segIdx = Math.min(poses.length - 2, Math.floor(segFloat));
          const segT = segFloat - segIdx;
          const pose = interpolateCameraPose(poses[segIdx]!, poses[segIdx + 1]!, segT);
          perspective.position.fromArray(pose.position);
          controls.target.fromArray(pose.target);
          perspective.fov = pose.fov;
          perspective.updateProjectionMatrix();
          camera.lookAt(controls.target);
          controls.update();
          site.draw(() => renderer.render(scene, camera));
          requestAnimationFrame(stepFrame);
        };
        requestAnimationFrame(stepFrame);
      });

      if (recorder.state !== "inactive") recorder.stop();
      onProgress(100);
      return donePromise;
    },
    setPinPickMode(enabled: boolean) {
      pinPickMode = enabled;
      renderer.domElement.style.cursor = enabled ? "crosshair" : "";
    },
    setPinOverlayRoot(el: HTMLDivElement | null) {
      pinOverlayRoot = el;
      invalidate();
    },
    scope(value) {
      scope?.setOptions(value);
      invalidate();
    },
    measure: { start: () => measureLayer?.start(), cancel: () => measureLayer?.cancel(), clear: () => measureLayer?.clear() },
    appearance(value) {
      currentAppearance = value;
      environment.set(value);
      const palette = MODEL_PALETTES.find(p => p.id === value.modelPalette);
      for (const material of materials.values()) {
        const source = material.userData.sourceAppearance;
        if (value.modelPalette === "source") {
          material.color.copy(source.color);
          material.metalness = source.metalness;
          material.roughness = source.roughness;
        } else {
          material.color.set(value.modelColor);
          material.metalness = palette?.metalness ?? 0;
          material.roughness = 0.65;
        }
      }
      if (value.modelPalette === "source") applyViewerGlazingAndFrames();
      groundMaterial.color.set(value.background);
      for (const material of [wireMaterial, clippedWireMaterial]) {
        material.color.set(value.wire);
        material.opacity = value.opacity;
      }
      ambient.intensity = 2.25 * value.lighting;
      sun.intensity = 3.2 * value.lighting;
      renderer.shadowMap.enabled = value.shadows;
      renderer.domElement.dataset.appearance = JSON.stringify(value);
      invalidate();
    },
    options(next) {
      const changed = next.plan !== options.plan,
        exploded = next.explode !== options.explode || next.level !== options.level;
      if (changed || exploded) {
        // A chosen floor or projection takes precedence over the pre-walk orbit.
        viewChanging = true;
        try { navigation?.stop(); doors?.reset(); } finally { viewChanging = false; }
      }
      options = next;
      visibleIdentityIds = visibleObjectIds(modelVisibilityObjects, options.visibility);
      if (changed) {
        controls.dispose();
        camera = options.plan ? orthographic : perspective;
        controls = new OrbitControls(camera, renderer.domElement);
        configureControls();
        controls.enableRotate = !options.plan;
        fit();
      }
      if (exploded) fit();
      apply();
    },
    select(id) {
      selected = id;
      renderer.domElement.dataset.selectedPart = id ?? "";
      apply();
    },
    isolate(ids) {
      integrityIsolate = ids?.length ? new Set(ids) : null;
      apply();
      if (integrityIsolate) fit();
    },
    fit() { navigation?.stop(); fit(); revealCanvas(renderer.domElement); },
    restoreCamera(value) {
      navigation?.stop();
      viewMoved = true;
      if ((camera === orthographic) !== (value.projection === "orthographic")) return false;
      camera.position.fromArray(value.position);
      controls.target.fromArray(value.target);
      camera.up.fromArray(value.up);
      camera.zoom = value.zoom;
      camera.lookAt(controls.target);
      camera.updateProjectionMatrix();
      controls.update();
      invalidate();
      return true;
    },
    view(direction) { navigation?.stop(); fit(direction); },
    zoom(factor) {
      navigation?.stop();
      viewMoved = true;
      if (camera === orthographic) {
        orthographic.zoom = THREE.MathUtils.clamp(orthographic.zoom * factor, 0.25, 12);
        orthographic.updateProjectionMatrix();
      } else {
        const offset = perspective.position.clone().sub(controls.target);
        const distance = THREE.MathUtils.clamp(offset.length() / factor, controls.minDistance, controls.maxDistance);
        perspective.position.copy(controls.target).add(offset.setLength(distance));
      }
      controls.update();
      invalidate();
    },
    png() {
      if (studyScene) return;
      site.draw(() => renderer.render(scene, camera));
      publishModelView({ ...binding, sourceSha256: model.source.sha256, view: { wireframe: options.wireframe, roof: options.roof, cutaway: options.cutaway, explode: options.explode, plan: options.plan, level: options.level }, visibility: options.visibility, section: options.section ?? createModelSection(model.bounds), selection: selected, appearance: currentAppearance,
        camera: { projection: camera instanceof THREE.PerspectiveCamera ? "perspective" : "orthographic",
          position: camera.position.toArray() as [number, number, number], target: controls.target.toArray() as [number, number, number],
          up: camera.up.toArray() as [number, number, number], zoom: camera.zoom, near: camera.near, far: camera.far,
          projectionMatrix: camera.projectionMatrix.toArray() } });
      if (canvasIsBlank(renderer.domElement)) { onError(BLANK_VIEW_MESSAGE); return; }
      const recordedView = recordedViewForExport();
      const anchor = document.createElement("a");
      anchor.download = model.source.name.replace(/\.pdf$/i, "") + (recordedView ? "-recorded-view.png" : "-reconstruction.png");
      const output = document.createElement("canvas"),
        source = renderer.domElement;
      const scale = renderer.getPixelRatio(),
        footer = 66 * scale;
      output.width = source.width;
      output.height = source.height + footer;
      const context = output.getContext("2d");
      if (!context) {
        onError("The image export canvas is unavailable.");
        return;
      }
      context.drawImage(source, 0, 0);
      context.fillStyle = "#f2ede3";
      context.fillRect(0, source.height, output.width, footer);
      context.fillStyle = "#25372f";
      context.font = `${11 * scale}px sans-serif`;
      // A designed model is described as designed, with its model revision; a reconstruction keeps its source wording (modelExportFooter.ts).
      const footerLines = modelExportFooterLines(model.source, { designed: designedScene, sceneSha256: binding.sceneSha256 });
      footerLines.forEach((line, index) => context.fillText(line, 16 * scale, source.height + [20, 38, 54][index]! * scale, output.width - 32 * scale));
      const exported = recordedView ? withRecordedViewNote(output, recordedView.annotation, scale) : output;
      if (!exported) { onError("The recorded-view note could not be added to this image export."); return; }
      anchor.href = exported.toDataURL("image/png");
      anchor.click();
    },
    startDraftsman() {
      navigation?.stop();
      if (!draftsman) {
        draftsman = createMagicPencilDraftsman({
          scene,
          model,
          meshMap,
          domElement: renderer.domElement,
          invalidate,
          renderBeforeCapture: () => site.draw(() => renderer.render(scene, camera)),
          camera,
          controls,
          onStatusChange: (status) => {
            onDraftsmanStatus?.(status);
          },
        });
      }
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) draftsman.seek(0.08);
      else draftsman.play();
      invalidate();
    },
    stopDraftsman() {
      if (draftsman) {
        draftsman.restoreOriginal();
        draftsman.dispose();
        draftsman = null;
      }
      onDraftsmanStatus?.(null);
      apply();
      invalidate();
    },
    draftsmanPlay() {
      draftsman?.play();
      invalidate();
    },
    draftsmanPause() {
      draftsman?.pause();
      invalidate();
    },
    draftsmanReplay() {
      draftsman?.replay();
      invalidate();
    },
    draftsmanSeek(p: number) {
      draftsman?.seek(p);
      invalidate();
    },
    draftsmanSpeed(s: number) {
      draftsman?.setSpeed(s);
      invalidate();
    },
    draftsmanFinish() {
      draftsman?.finish();
      invalidate();
    },
    draftsmanToggleOrbit() {
      draftsman?.toggleCinematicOrbit();
      invalidate();
    },
    draftsmanJumpToStorey(storey: number | string) {
      draftsman?.jumpToStorey(storey);
      invalidate();
    },
    draftsmanCaptureBlueprint(filename?: string) {
      return draftsman?.captureBlueprint(filename ?? "architectural-blueprint.png");
    },
    async draftsmanCapturePlanBook() {
      if (!draftsman) throw Error("Open Magic Pencil before exporting model sheets.");
      const book = draftsman.capturePlanBook();
      await book.downloadPdf();
    },
    draftsmanSetPencilScale(scale: number) {
      draftsman?.setPencilScale(scale);
      invalidate();
    },
    draftsmanSetPencilColor(color: string) {
      draftsman?.setPencilColor(color);
      invalidate();
    },
    draftsmanSetDockPosition(pos: "bottom-left" | "bottom-center") {
      draftsman?.setDockPosition(pos);
      invalidate();
    },
    getDraftsmanStatus() {
      return draftsman?.getStatus() ?? null;
    },
    dispose() {
      measureLayer?.dispose();
      site.dispose();
      presentEnv.dispose();
      defaultSkyEnv?.dispose();
      environment.dispose();
      streetSky?.dispose();
      surfaces?.dispose();
      pbrLibrary.dispose();
      disposed = true;
      if (draftsman) {
        draftsman.dispose();
        draftsman = null;
      }
      detachKeyboard();
      navigation?.dispose();
      doors?.dispose();
      arm?.dispose();
      cancelAnimationFrame(frame);
      scope?.dispose();
      observer.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      for (const mesh of meshMap.values()) mesh.geometry.dispose();
      for (const mesh of doorGeometry.extraMeshes) {
        mesh.geometry.dispose();
        for (const child of mesh.children) if (child instanceof THREE.LineSegments) child.geometry.dispose();
      }
      for (const edge of edges) edge.geometry.dispose();
      for (const material of materials.values()) material.dispose();
      edgeMaterial.dispose();
      wireMaterial.dispose();
      clippedWireMaterial.dispose();
      selectedWireMaterial.dispose();
      selectedClippedWireMaterial.dispose();
      highlight.dispose();
      groundGeometry.dispose();
      groundMaterial.dispose();
      sun.shadow.map?.dispose();
      activeRendererMemories.delete(readRendererMemory);
      lastDisposedRendererMemory = {
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
      };
      publishViewerStatsHook();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export function SourceBuildingViewer({
  initialBuildingId,
  initialJurisdiction,
  inDemoFolder = false,
  onOpenDemoFolder,
  studyRequest,
  onCloseStudy,
}: {
  studyRequest?: number;
  onCloseStudy?: () => void;
  initialBuildingId?: string;
  initialJurisdiction?: JurisdictionCode;
  inDemoFolder?: boolean;
  onOpenDemoFolder?: () => void;
} = {}) {
  const job = useStudio(s => s.job);
  const activePlanProjectId = useStudio(s => s.activePlanProjectId);
  const activePlanBinary = useStudio(s => s.activePlanBinary);
  // A copied project can intentionally have the same source document and
  // SHA-256. Do not let the outgoing project's loaded bytes reach either the
  // live tracer or a prepared-model verification while that handoff settles.
  const binary = activePlanForCurrentProject({ job, activePlanProjectId, activePlanBinary });
  const sheet = useStudio(s => s.sheet), documentError = useStudio(s => s.documentError);
  const hydrated = useStudio(s => s.persistenceHydrated), blocked = useStudio(s => s.persistenceRecoveryBlocked);
  const designed = useStudio(s => s.designedBuilding), scope = useStudio(s => s.designedBuildingScope);
  const boundDesign = !!designed && isDesignedBuildingCurrent(scope, job.id, job.activeDocumentId, binary?.sha256 ?? null);
  const key = `${job.id}:${job.activeDocumentId}:${binary?.sha256 ?? ""}`;
  const [selection, setSelection] = useState<{ key: string; kind: "live" | "catalog" | "designed" } | null>(null);
  const viewKey = `${key}:${designed?.source.sha256 ?? ""}`;
  const catalog = BUILDING_CATALOG.find(c => c.sha256 === binary?.sha256);
  const kind = currentModelKind(binary, job.activeDocumentId, BUILDING_CATALOG.map(c => c.sha256), boundDesign, selection?.key === viewKey ? selection.kind : isAuthoredDesignExportName(binary?.name) ? "designed" : undefined);
  // R-08: the automatic plan trace does not publish a camera, so while it is the model on screen the Render page must not offer to record one.
  useEffect(() => { if (kind === "live") markModelShown(false); }, [kind]);
  useEffect(() => { if (studyRequest) markModelShown(false); }, [studyRequest]);
  const showDesign = kind === "designed";
  // R-08: a recorded view reopens in the model it was taken from, not in whichever model the viewer would open by default.
  useEffect(() => {
    const pending = pendingViewRestore();
    if (pending && pending.projectId === job.id) setSelection({ key: viewKey, kind: pending.documentId === "designed" ? "designed" : isTraceSceneId(pending.sceneId) ? "live" : "catalog" });
  }, [viewKey, job.id]);
  // #233: When show_design_in_model or "Rich 3D viewer" mounts a fresh authored design on top of a project that also has a PDF/PNG, switch the active viewer selection to "designed" immediately.
  const lastAutoDesignedSha = useRef<string | null>(null);
  useEffect(() => {
    const sha = boundDesign ? designed?.source.sha256 ?? null : null;
    if (sha && sha !== lastAutoDesignedSha.current) {
      lastAutoDesignedSha.current = sha;
      setSelection({ key: viewKey, kind: "designed" });
    } else if (!sha) {
      lastAutoDesignedSha.current = null;
    }
  }, [boundDesign, designed?.source.sha256, viewKey]);
  // The open drawing is X-Ray's own export of the person's design: it is shown as the design (the Authored design model), never traced as if someone else had drawn it.
  const authoredExport = isAuthoredDesignExportName(binary?.name);
  useEffect(() => {
    if (!authoredExport || !hydrated || boundDesign || !binary) return;
    try {
      const saved = loadArchitectSyncPreferred(job.id);
      if (!saved.blocked && saved.value.walls.length) useStudio.getState().setDesignedBuilding(buildDesignedScene(saved.value));
    } catch { /* the notice below says the design could not be shown */ }
  }, [authoredExport, hydrated, boundDesign, binary, job.id]);
  useEffect(() => {
    if (!hydrated || boundDesign) return;
    const ensureDesignShown = () => {
      try {
        const saved = loadArchitectSyncPreferred(job.id);
        if (!saved.blocked && saved.value.walls.length) {
          useStudio.getState().setDesignedBuilding(buildDesignedScene(saved.value));
        }
      } catch {
        /* ignore */
      }
    };
    if (hasPendingQuoteTraceTo3d(job.id)) ensureDesignShown();
    return subscribeQuoteTraceTo3d((payload) => {
      if (payload.projectId === job.id) ensureDesignShown();
    });
  }, [hydrated, boundDesign, job.id]);
  const canBuildFromActiveDrawing = !authoredExport && supportsLiveTraceSource(binary, import.meta.env.DEV);
  // R-07/R-08/R-11: the person's design can be shown here with one button (ShowDesignButton.tsx), not only by asking the assistant.
  const boundDesignDigest = boundDesign ? designed!.source.sha256 : null;
  const savedDesign = useSavedDesignDigest(job.id, boundDesignDigest);
  const designOffered = showDesignOffered(savedDesign, boundDesignDigest);
  const [localCatalogId, setLocalCatalogId] = useState<string | undefined>(undefined);
  // #256: choosing a demo model from the viewer's own list while a design is shown must actually open that demo,
  // and the person must be able to come back to the design. The explicit demo choice is remembered here until
  // the design is asked for again.
  const [designPreferred, setDesignPreferred] = useState(false);
  useEffect(() => { setDesignPreferred(false); }, [job.id]);
  const showAuthoredDesign = (sha?: string) => {
    setDesignPreferred(true);
    setLocalCatalogId(undefined);
    setSelection(sha ? { key: `${key}:${sha}`, kind: "designed" } : { key: viewKey, kind: "designed" });
  };
  const urlBuildingId =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("building") ?? undefined
      : undefined;
  const explicitBuildingId = localCatalogId ?? initialBuildingId ?? urlBuildingId;
  const explicitCatalogRequested = !designPreferred && Boolean(
    explicitBuildingId && BUILDING_CATALOG.some((c) => c.id === explicitBuildingId),
  );
  if (studyRequest && onCloseStudy && !isUploadDisabled() && hydrated && !blocked) {
    return <StudyViewer key={key} createScene={createBuildingScene} onClose={onCloseStudy} />;
  }
  if (!hydrated || blocked || (kind === "waiting" && !explicitCatalogRequested)) return <div className="source-building p-5" role="status">
    <strong>{projectNameLabel(job.name).text}</strong><p>{safeErrorText(documentError, "") || (blocked ? "Project recovery is active; model generation is paused." : !hydrated ? "Loading the current project…" : designOffered ? "Your architectural design is ready to explore here with materials, glazing, sky lighting and sun shadows." : "Select a saved plan or import your drawing into this project. No example building is shown as your job.")}</p>
    {hydrated && !blocked && kind === "waiting" && designOffered && (
      <div style={{ marginTop: "12px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
        <ShowDesignButton savedDigest={savedDesign} boundDesignDigest={boundDesignDigest} onShown={(sha) => showAuthoredDesign(sha)} />
      </div>
    )}
    {hydrated && !blocked && kind === "waiting" && (
      inDemoFolder ? (
        <div style={{ marginTop: "14px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
          <span className="text-xs text-muted">Explore a pre-made Reference 3D model in this Demo folder (isolated from customer jobs):</span>
          {BUILDING_CATALOG.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="pill"
              data-explore-catalog-building={entry.id}
              onClick={() => setLocalCatalogId(entry.id)}
            >
              {entry.title}
            </button>
          ))}
        </div>
      ) : (
        <div style={{ marginTop: "14px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px" }}>
          <span className="text-xs text-muted">Pre-made Engineering 3D and Reference 3D examples live in the Demo folder tab so customer jobs stay clean and isolated from sample data.</span>
          {onOpenDemoFolder && (
            <button
              type="button"
              className="pill"
              data-testid="open-demo-folder-btn"
              onClick={onOpenDemoFolder}
            >
              Open Demo folder
            </button>
          )}
        </div>
      )
    )}
  </div>;
  const content = !explicitCatalogRequested && kind === "live" && binary && !authoredExport
    ? <LiveWireframeViewer key={key} source={binary} jobId={job.id} jobName={job.name}
      page={sheet + 1} pageCount={job.documents.find(d => d.id === job.activeDocumentId)?.pageCount ?? 1} />
    : <CatalogBuildingViewer
        key={`${key}:${kind}:${showDesign ? designed?.source.sha256 : ""}:${explicitBuildingId ?? ""}`}
        useDesigned={showDesign && !explicitCatalogRequested}
        initialBuildingId={explicitBuildingId}
        initialJurisdiction={initialJurisdiction}
        onRequestCatalog={(id) => { setDesignPreferred(false); setLocalCatalogId(id); }}
      />;
  return <div className="source-building">
    {/* A selector with one choice is noise: when the live trace is the only model, the row (and its page height) goes. */}
    {authoredExport && !boundDesign && <p role="status" className="live-wireframe-notice" data-testid="authored-export-no-design">This sheet is X-Ray's own export of your design, so it is not traced. The design could not be shown here: open it in Design, then Architectural workspace, which shows it in 3D.</p>}
    {binary && (!canBuildFromActiveDrawing || catalog || boundDesign || designOffered) && <AdjustableTopRow id="model-source-selection" label="Model source selection" minHeight={50}>
      <div className="live-wireframe-controls p-3">
        <strong>Project: {projectNameLabel(job.name).text}</strong>
        {authoredExport && <span className="text-sm text-muted" role="status" data-testid="authored-export-notice">This sheet is X-Ray's own export of your design, so Visualise shows the design itself, not a trace of it.</span>}
        {!authoredExport && canBuildFromActiveDrawing
          ? <button type="button" className="pill" aria-pressed={kind === "live"} onClick={() => setSelection({ key: viewKey, kind: "live" })}>Current drawing · automatic 3D trace</button>
          : !authoredExport && <span className="text-sm text-muted" role="status" data-testid="live-trace-source-unavailable">{binary?.kind === "pdf" && binary.sizeBytes > MAX_LIVE_TRACE_SOURCE_BYTES ? pdfTooBigForTracingText(binary.sizeBytes) : "Live model generation needs a matching PDF up to 30 MB in the local preview."}</span>}
        {catalog && <button type="button" className="pill" aria-pressed={kind === "catalog"} onClick={() => setSelection({ key: viewKey, kind: "catalog" })}>Prepared reconstruction · not a live engine run</button>}
        {boundDesign && <button type="button" className="pill" aria-pressed={showDesign} onClick={() => showAuthoredDesign()}>Authored design · not measured from PDF</button>}
        <ShowDesignButton savedDigest={savedDesign} boundDesignDigest={boundDesignDigest} onShown={(sha) => showAuthoredDesign(sha)} />
      </div>
    </AdjustableTopRow>}
    {!binary && ((!showDesign && boundDesign) || designOffered) && <AdjustableTopRow id="model-source-selection-authored" label="Model source selection" minHeight={50}>
      <div className="live-wireframe-controls p-3">
        <strong>Project: {projectNameLabel(job.name).text}</strong>
        {boundDesign && <button type="button" className="pill" aria-pressed={showDesign} onClick={() => showAuthoredDesign()}>Authored design · materials, glazing &amp; shadows</button>}
        <ShowDesignButton savedDigest={savedDesign} boundDesignDigest={boundDesignDigest} onShown={(sha) => showAuthoredDesign(sha)} />
      </div>
    </AdjustableTopRow>}
    {binary && (kind === "catalog" || kind === "designed") && (
      <div
        className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-card px-4 py-3 text-sm text-ink"
        role="status"
        data-testid="saved-model-framing-settings-notice"
      >
        <span>
          <strong>{kind === "catalog" ? "Prepared reconstruction selected." : "Authored design selected."}</strong>{" "}
          This saved snapshot does not rebuild from settings. Your ribbon-plate, staggered-stud-row and staggered-nogging defaults are saved on this device and apply to a new live build. New 90×45 frames use an inferred plate at least 140 mm wide; 70×35 frames use at least 120 mm. The drawing may not specify that assembly.
        </span>
        {canBuildFromActiveDrawing
          ? <button
              type="button"
              className="pill min-h-11"
              onClick={() => setSelection({ key: viewKey, kind: "live" })}
            >
              Build from active drawing
            </button>
          : <span className="text-sm text-muted">{binary?.kind === "pdf" && binary.sizeBytes > MAX_LIVE_TRACE_SOURCE_BYTES ? pdfTooBigForTracingText(binary.sizeBytes) : "Automatic rebuild requires a matching PDF up to 30 MB in the local preview."}</span>}
      </div>
    )}
    <div className="min-h-0 flex-1">{content}</div>
  </div>;
}

function CatalogBuildingViewer({
  useDesigned,
  initialBuildingId,
  initialJurisdiction,
  onRequestCatalog,
}: {
  useDesigned: boolean;
  initialBuildingId?: string;
  initialJurisdiction?: JurisdictionCode;
  /** #256: a demo model chosen while an authored design is on screen. The design stays mounted until the parent leaves it for that demo. */
  onRequestCatalog?: (id: string) => void;
}) {
  const job = useStudio((s) => s.job);
  const activePlanProjectId = useStudio((s) => s.activePlanProjectId);
  const activePlanBinary = useStudio((s) => s.activePlanBinary);
  const pageIndex = useStudio((s) => s.sheet),
    activeDocument = useStudio((s) => s.job.documents.find((d) => d.id === s.job.activeDocumentId));
  const documentError = useStudio((s) => s.documentError);
  const binary = activePlanForCurrentProject({ job, activePlanProjectId, activePlanBinary });
  const controlDock = useRef<HTMLDivElement>(null);
  const [navigationMode, setNavigationMode] = useState<NavigationMode>("orbit");
  const [manuallyFolded, setToolsFolded] = useState(() => window.matchMedia("(max-width: 1179px)").matches);
  const [topDrawer, setTopDrawer] = useState<null | "parts" | "section" | "scale">(null);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  const [navigationCapture, setNavigationCapture] = useState<"locked" | "drag" | null>(null);
  const [walkPicker, setWalkPicker] = useState<{ floor?: string; reason?: string } | null>(null);
  const walkReturn = useRef<(() => void) | null>(null);
  const [navigationError, setNavigationError] = useState<string | null>(null);
  const [doorState, setDoorState] = useState<WalkDoorState | null>(null);
  const [scopeOptions, setScopeOptions] = useState<ModelScopeOptions>({
    enabled: false,
    zoom: 4,
    diameter: 240,
  });
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setScopeOptions((value) => ({ ...value, enabled: false }));
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, []);
  const [appearanceSession, setAppearanceSession] = useState<ProjectAppearanceSession>(
      () => ({ projectId: job.id, value: { ...DEFAULT_APPEARANCE }, loaded: false }),
    ),
    [appearanceWarning, setAppearanceWarning] = useState<{ projectId: string; value: string | null }>(
      () => ({ projectId: job.id, value: null }),
    ),
    [sceneDigest, setSceneDigest] = useState("");
  // A render for Project B must never briefly reuse Project A's palette while
  // B's local preference record loads. Deriving by the owning project makes
  // the transition fail closed to the neutral baseline.
  const appearance = appearanceForCurrentProject(appearanceSession, job.id);
  const appearanceLoaded = appearanceSessionIsCurrent(appearanceSession, job.id);
  const preferenceWarning = appearanceWarning.projectId === job.id ? appearanceWarning.value : null;
  // R-07: restoring a recorded view applies its Visual settings to the scene at once and makes them the project's settings.
  const restoreAppearance = (value: Readonly<BuildingAppearance>) => { const next = { ...value }; api.current?.appearance(next); setAppearance(next); };
  const setAppearance = (value: BuildingAppearance) => {
    const projectId = job.id;
    setAppearanceSession((current) => current.projectId === projectId
      ? { projectId, value, loaded: true }
      : current);
  };
  useEffect(() => {
    let active = true;
    const projectId = job.id;
    setAppearanceSession({ projectId, value: { ...DEFAULT_APPEARANCE }, loaded: false });
    setAppearanceWarning({ projectId, value: null });
    try {
      const value = loadAppearance(window.localStorage, projectId);
      if (active) setAppearanceSession({ projectId, value, loaded: true });
    } catch {
      if (active)
        setAppearanceWarning({ projectId, value: "Appearance preferences are unavailable in this browser." });
    }
    return () => { active = false; };
  }, [job.id]);
  useEffect(() => {
    if (!appearanceLoaded || appearanceSession.projectId !== job.id) return;
    const projectId = appearanceSession.projectId;
    try {
      saveAppearance(window.localStorage, projectId, appearanceSession.value);
      if (useStudio.getState().job.id === projectId)
        setAppearanceWarning({ projectId, value: null });
    } catch {
      if (useStudio.getState().job.id === projectId)
        setAppearanceWarning({ projectId, value: "Appearance works here, but these settings could not be saved." });
    }
  }, [appearanceSession, appearanceLoaded, job.id]);
  const savedDesignedBuilding = useStudio((s) => s.designedBuilding);
  const designedBuilding = useDesigned ? savedDesignedBuilding : null;
  const designed = designedBuilding !== null;
  const site = useSiteBackdrop(designed ? job.id : null);
  const toolsFolded = manuallyFolded || !!site.focused;
  const urlParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const requestedBuildingId =
    initialBuildingId ?? urlParams?.get("building") ?? undefined;
  const requestedCatalogEntry = requestedBuildingId
    ? BUILDING_CATALOG.find((entry) => entry.id === requestedBuildingId)
    : undefined;
  const initialConfig =
    requestedCatalogEntry ??
    BUILDING_CATALOG.find((entry) => entry.sha256 === binary?.sha256) ??
    BUILDING_CATALOG[0];
  const initialOptionsScope = viewerSessionOptionsKey(
    job.id,
    designed ? "designed" : binary?.documentId ?? `catalog:${initialConfig.id}`,
    designed ? designedBuilding.source.sha256 : binary?.sha256 ?? initialConfig.sha256,
  );
  const
    hydrated = useStudio((s) => s.persistenceHydrated),
    [model, setModel] = useState<SourceBuilding | null>(null),
    [error, setError] = useState<string | null>(null),
    [loading, setLoading] = useState(false),
    [matched, setMatched] = useState(false),
    [checking, setChecking] = useState(false),
    [selected, setSelected] = useState<string | null>(null),
    [integrityIsolationIds, setIntegrityIsolationIds] = useState<string[] | null>(null),
    [sourceIndex, setSourceIndex] = useState(0),
    [compareSource, setCompareSource] = useState(false),
    [options, setOptions] = useState<ViewOptions>(
      () => {
        const base = sessionViewOptions.get(initialOptionsScope) ?? {
          wireframe: false,
          roof: true,
          cutaway: false,
          explode: false,
          plan: false,
          level: "all",
          visibility: EMPTY_MODEL_VISIBILITY,
        };
        if (!urlParams) return base;
        return {
          ...base,
          wireframe: urlParams.get("wireframe") === "1" ? true : base.wireframe,
          cutaway: urlParams.get("cutaway") === "1" ? true : base.cutaway,
          explode: urlParams.get("explode") === "1" ? true : base.explode,
        };
      },
    );
  const [standardsJurisdiction, setStandardsJurisdiction] = useState<JurisdictionCode>(
    () => initialJurisdiction ?? (urlParams?.get("jurisdiction")?.toUpperCase() === "NZ" ? "NZ" : "AU"),
  );
  const visibilityObjects = useMemo(() => sourceBuildingVisibilityObjects(model), [model]);
  const visibilityFacets = useMemo(() => collectVisibilityFacets(visibilityObjects), [visibilityObjects]);
  const [chosen, setChosen] = useState<string>(
    () => requestedCatalogEntry?.id ?? BUILDING_CATALOG.find(c => c.sha256 === binary?.sha256)?.id ?? BUILDING_CATALOG[0].id
  );
  useEffect(() => {
    if (initialBuildingId && BUILDING_CATALOG.some((c) => c.id === initialBuildingId)) {
      setChosen(initialBuildingId);
    }
  }, [initialBuildingId]);
  useEffect(() => {
    const onTourAction = (ev: Event) => {
      const detail = (ev as CustomEvent<DemoTourAction>).detail;
      if (!detail || detail.type !== "building-control") return;
      if (detail.jurisdiction) setStandardsJurisdiction(detail.jurisdiction);
      setOptions((prev) => ({
        ...prev,
        ...(detail.wireframe !== undefined ? { wireframe: detail.wireframe } : {}),
        ...(detail.cutaway !== undefined ? { cutaway: detail.cutaway } : {}),
        ...(detail.explode !== undefined ? { explode: detail.explode } : {}),
        ...(detail.roof !== undefined ? { roof: detail.roof } : {}),
      }));
      if (detail.selectCategory && model) {
        const match =
          model.objects.find((o) => o.category === detail.selectCategory && o.sourceRefs.length > 0) ??
          model.objects[0];
        if (match) setSelected(match.id);
      }
      if (detail.scrollTo === "takeoff") {
        setTimeout(() => {
          document.querySelector('[data-model-mesh-takeoff="true"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 120);
      } else if (detail.scrollTo === "standards") {
        setTimeout(() => {
          document.querySelector('[data-source-building-standards-gate="true"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 120);
      }
    };
    window.addEventListener(DEMO_TOUR_ACTION_EVENT, onTourAction);
    return () => window.removeEventListener(DEMO_TOUR_ACTION_EVENT, onTourAction);
  }, [model]);
  const config = BUILDING_CATALOG.find((c) => c.id === chosen)!;
  const sourceUrl = "sourceUrl" in config ? config.sourceUrl : undefined;
  // [SC-21 designed model] begin
  const modelTitle = designed ? "Designed model" : config.title;
  // [SC-21 designed model] end
  const optionsScope = viewerSessionOptionsKey(
    job.id,
    designed ? "designed" : binary?.documentId ?? `catalog:${config.id}`,
    designed ? designedBuilding.source.sha256 : binary?.sha256 ?? config.sha256,
  );
  useEffect(() => {
    if (!walkReturn.current) sessionViewOptions.set(optionsScope, options);
  }, [optionsScope, options]);
  const [verifiedBytes, setVerifiedBytes] = useState<Uint8Array | null>(null);
  const [draftsmanActive, setDraftsmanActive] = useState(false);
  const [draftsmanStatus, setDraftsmanStatus] = useState<DraftsmanStatus | null>(null);
  const idleMeasure: DesignMeasureState = { phase: "idle", status: "", points: [], result: null };
  const [measureState, setMeasureState] = useState<DesignMeasureState>(idleMeasure);
  const autoPreviewRequested = Boolean(requestedCatalogEntry);
  const [previewMode, setPreviewMode] = useState(autoPreviewRequested);
  const [exportingBook, setExportingBook] = useState(false);
  const [presentMode, setPresentMode] = useState(() => urlParams?.get("present") === "1");
  const [presentTime, setPresentTime] = useState<PresentTimePresetId>(() => {
    const raw = urlParams?.get("time");
    return raw === "midday" || raw === "golden" || raw === "dusk" ? raw : "morning";
  });
  const [presentScenes, setPresentScenes] = useState<PresentCameraScene[]>([]);
  const [presentLandscape, setPresentLandscape] = useState(true);
  const [presentEntourage, setPresentEntourage] = useState(true);
  const [streetSettings, setStreetSettings] = useState<StreetSettings>(() => ({ ...STREET_DEFAULTS }));
  const [streetCompare, setStreetCompare] = useState(false);
  const [studioFullscreen, setStudioFullscreen] = useState(false);
  const [tiltShift, setTiltShift] = useState(false);
  const [studioRender, setStudioRender] = useState<{ completed: number; total: number } | null>(null);
  const studioRenderAbortRef = useRef<AbortController | null>(null);
  const [pathTraceRender, setPathTraceRender] = useState<{
    completed: number;
    total: number;
    previewDataUrl: string | null;
  } | null>(null);
  const pathTraceAbortRef = useRef<AbortController | null>(null);
  const [latestPathTraceStill, setLatestPathTraceStill] = useState<{
    dataUrl: string;
    samples: number;
  } | null>(null);
  const [geometryLockDiff, setGeometryLockDiff] = useState<{
    active: boolean;
    overlayUrl: string | null;
    metrics: GeometryLockDiffMetrics | null;
  }>({ active: false, overlayUrl: null, metrics: null });
  const [batchExport4k, setBatchExport4k] = useState<{ completed: number; total: number } | null>(null);
  const batchExportAbortRef = useRef<AbortController | null>(null);
  const [magazineAiStatus, setMagazineAiStatus] = useState<{ available: boolean; message: string }>({
    available: false,
    message: "Checking AI photo renderer availability…",
  });
  const [magazinePhotoBusy, setMagazinePhotoBusy] = useState(false);
  const magazinePhotoAbortRef = useRef<AbortController | null>(null);
  const [magazinePhotoResult, setMagazinePhotoResult] = useState<{
    photoUrl: string;
    beautyUrl: string;
    mimeType: string;
    model: string;
    presetLabel: string;
  } | null>(null);
  const [magazinePhotoOverlayOpen, setMagazinePhotoOverlayOpen] = useState(false);
  const [magazinePhotoSplit, setMagazinePhotoSplit] = useState(50);
  const latestAiRender = useLatestRender((state) => state.latest);
  const sharedPoseAppliedRef = useRef(false);
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const [sceneNameDraft, setSceneNameDraft] = useState("");
  const [presentStatus, setPresentStatus] = useState<string | null>(null);
  const [recordingVideo, setRecordingVideo] = useState<{ progress: number } | null>(null);
  const videoAbortRef = useRef<AbortController | null>(null);
  const [collabPins, setCollabPins] = useState<CollaborationPin[]>([]);
  const [dropPinMode3d, setDropPinMode3d] = useState(false);
  const [pendingPin3d, setPendingPin3d] = useState<{ point: [number, number, number]; partId: string | null } | null>(null);
  const [pinsDrawerOpen3d, setPinsDrawerOpen3d] = useState(false);
  const [selectedPinId3d, setSelectedPinId3d] = useState<string | null>(null);
  const pinOverlayRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      void loadProjectPins(job.id).then((res) => {
        if (alive) setCollabPins(res.pins);
      });
    };
    refresh();
    const unsub = subscribePinsUpdated(job.id, refresh);
    return () => {
      alive = false;
      unsub();
    };
  }, [job.id]);

  useEffect(() => {
    api.current?.setPinPickMode(dropPinMode3d);
  }, [dropPinMode3d]);

  useEffect(() => subscribeJumpToPin((pin) => {
    if (pin.projectId !== job.id || pin.surface !== "3d-model" || pin.position.length !== 3) return;
    const [x, y, z] = pin.position;
    api.current?.glideToCamera({
      position: [x + 5.5, y + 3.2, z + 5.5],
      target: [x, y, z],
      fov: 38,
    }, 900);
    if (pin.partId) setSelected(pin.partId);
    setSelectedPinId3d(pin.id);
    setPinsDrawerOpen3d(true);
  }), [job.id]);

  useEffect(() => {
    let active = true;
    void loadProjectPresentScenes(job.id).then((res) => {
      if (!active) return;
      setPresentScenes(res.scenes);
      if (res.error) setPresentStatus(res.error);
    });
    return () => { active = false; };
  }, [job.id]);

  useEffect(() => {
    const onOpenPresent = () => setPresentMode(true);
    window.addEventListener("xray:open-present-mode", onOpenPresent);
    return () => window.removeEventListener("xray:open-present-mode", onOpenPresent);
  }, []);

  useEffect(() => () => {
    videoAbortRef.current?.abort();
    studioRenderAbortRef.current?.abort();
    pathTraceAbortRef.current?.abort();
    batchExportAbortRef.current?.abort();
  }, []);

  function stepInsideNow() {
    if (!model) return;
    api.current?.stopNavigation();
    const floors = listWalkFloors(model);
    const chosenFloor = floors.find((f) => f.id === options.level) ?? floors[0];
    if (chosenFloor) {
      const starts = recommendWalkStarts(model, chosenFloor.id);
      if (starts[0]) {
        navigate("walk", starts[0]);
        return;
      }
    }
    setWalkPicker({});
  }

  async function handleSavePresentScene() {
    const sceneApi = api.current;
    if (!sceneApi) return;
    const pose = sceneApi.getCameraPose();
    const label = sceneNameDraft.trim() || `View ${presentScenes.length + 1}`;
    const created = createPresentScene(label, presentTime, pose);
    const next = [...presentScenes, created];
    const res = await saveProjectPresentScenes(job.id, next);
    if (res.ok) {
      setPresentScenes(next);
      setActiveSceneId(created.id);
      setSceneNameDraft("");
      setPresentStatus(`Saved scene "${created.name}" (${getPresentTimePreset(presentTime).label}).`);
    } else if (res.error) {
      setPresentStatus(res.error);
    }
  }

  async function handleDeletePresentScene(sceneId: string) {
    const next = presentScenes.filter((s) => s.id !== sceneId);
    const res = await saveProjectPresentScenes(job.id, next);
    if (res.ok) {
      setPresentScenes(next);
      if (activeSceneId === sceneId) setActiveSceneId(null);
      setPresentStatus("Removed saved scene.");
    }
  }

  function handleSelectPresentScene(sceneItem: PresentCameraScene) {
    setActiveSceneId(sceneItem.id);
    setPresentTime(sceneItem.timePreset);
    api.current?.setPresentMode(true, sceneItem.timePreset, presentLandscape, presentEntourage);
    api.current?.glideToCamera(sceneItem.camera, 950);
    setPresentStatus(`Viewing "${sceneItem.name}" · ${getPresentTimePreset(sceneItem.timePreset).label}`);
  }

  async function handleStudioRenderStill() {
    const sceneApi = api.current;
    if (!sceneApi || studioRender) return;
    const abort = new AbortController();
    studioRenderAbortRef.current = abort;
    const totalSamples = 16;
    setStudioRender({ completed: 0, total: totalSamples });
    setPresentStatus(`Rendering 16-sample PBR studio still (1920×1080)…`);
    try {
      const preset = getPresentTimePreset(presentTime);
      const stamp = `X-Ray Studio PBR · 16× AA · ${preset.label} · ${modelTitle} · Geometry faithful (no AI)`;
      const res = await sceneApi.renderStudioStill({
        width: 1920,
        height: 1080,
        samples: totalSamples,
        metadataStamp: stamp,
        onProgress: (completed, total) => setStudioRender({ completed, total }),
        signal: abort.signal,
      });
      if (res && !abort.signal.aborted) {
        const a = document.createElement("a");
        const safeBase = modelTitle.replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase();
        a.download = `${safeBase}-studio-pbr-16x.png`;
        a.href = res.dataUrl;
        a.click();
        setPresentStatus(`Studio render saved (${res.width}×${res.height}, ${res.samples}× AA${res.ssaoApplied ? " + SSAO" : ""} in ${(res.elapsedMs / 1000).toFixed(1)} s · geometry faithful).`);
      } else if (abort.signal.aborted) {
        setPresentStatus("Studio render cancelled; viewer responsive.");
      }
    } catch (err) {
      setPresentStatus(err instanceof Error ? err.message : "Studio render failed.");
    } finally {
      studioRenderAbortRef.current = null;
      setStudioRender(null);
    }
  }

  function handleExportGeometryLockPasses() {
    const sceneApi = api.current;
    if (!sceneApi) return;
    setPresentStatus("Capturing Geometry-Lock Passes (Beauty + Depth + Edges + Material-ID)…");
    try {
      const bundle = sceneApi.captureGeometryLockPasses(job.id, modelTitle, 1280, 720);
      if (!bundle) {
        setPresentStatus("Could not capture geometry-lock passes in this browser.");
        return;
      }
      setLatestGeometryLockBundle(bundle);
      const { fileName, bytes } = buildGeometryLockPackZip(bundle);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.download = fileName;
      a.href = url;
      a.click();
      URL.revokeObjectURL(url);
      setPresentStatus(`Exported Geometry-Lock Pass Pack (${fileName} · Beauty, Depth, Edges, Material-ID & Contact Sheet).`);
    } catch (err) {
      setPresentStatus(err instanceof Error ? err.message : "Geometry-lock pass export failed.");
    }
  }

  function handleExportStill4K() {
    const activeScene = presentScenes.find((s) => s.id === activeSceneId);
    const title = activeScene ? `${modelTitle} — ${activeScene.name}` : `${modelTitle} — ${getPresentTimePreset(presentTime).label}`;
    const ok = api.current?.captureStill4K({
      sceneTitle: title,
      revision: job.revision,
      presetLabel: getPresentTimePreset(presentTime).label,
      engine: "Three.js Studio",
    });
    if (ok) setPresentStatus(`Downloaded 4K still (3840×2160 PNG): ${title} · Rev ${job.revision}.`);
  }

  async function handlePathTraceRenderStill(samples: 32 | 64) {
    const sceneApi = api.current;
    if (!sceneApi || studioRender || pathTraceRender || batchExport4k) return;
    const abort = new AbortController();
    pathTraceAbortRef.current = abort;
    setPathTraceRender({ completed: 0, total: samples, previewDataUrl: null });
    setPresentStatus(`Path-trace accumulation (${samples}× GI + SSAO, 1920×1080)… ${PATH_TRACE_UPSTREAM_NOTICE}`);
    try {
      const preset = getPresentTimePreset(presentTime);
      const stamp = `Rev ${job.revision} · ${preset.label} · ${modelTitle}`;
      const res = await sceneApi.renderPathTraceStill({
        width: 1920,
        height: 1080,
        samples,
        metadataStamp: stamp,
        onProgress: (completed, total) =>
          setPathTraceRender((prev) => ({
            completed,
            total,
            previewDataUrl: prev?.previewDataUrl ?? null,
          })),
        onPreview: (previewDataUrl, completed, total) =>
          setPathTraceRender({ completed, total, previewDataUrl }),
        signal: abort.signal,
      });
      if (res && !abort.signal.aborted) {
        setLatestPathTraceStill({ dataUrl: res.dataUrl, samples: res.samples });
        const a = document.createElement("a");
        const safeBase = modelTitle.replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase();
        a.download = `${safeBase}-pathtrace-${res.samples}x.png`;
        a.href = res.dataUrl;
        a.click();
        setPresentStatus(
          `Path-trace still saved (${res.width}×${res.height}, ${res.samples}× GI${res.ssaoApplied ? "+SSAO" : ""} in ${(res.elapsedMs / 1000).toFixed(1)} s · ${res.engine}).`,
        );
      } else if (abort.signal.aborted) {
        setPresentStatus("Path-trace render cancelled; viewer responsive.");
      }
    } catch (err) {
      setPresentStatus(err instanceof Error ? err.message : "Path-trace render failed.");
    } finally {
      pathTraceAbortRef.current = null;
      setPathTraceRender(null);
    }
  }

  useEffect(() => {
    if (!presentMode) return;
    let live = true;
    if (isProjectAiOff(job.id)) {
      setMagazineAiStatus({ available: false, message: AI_OFF_MESSAGE });
      return () => { live = false; };
    }
    fetch("/api/render-ai")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!live) return;
        if (data && typeof data.available === "boolean") {
          setMagazineAiStatus({
            available: data.available,
            message: typeof data.message === "string" && data.message.trim()
              ? data.message
              : "AI photo renderer is not configured on this server.",
          });
        } else {
          setMagazineAiStatus({
            available: false,
            message: "AI photo renderer status unavailable. Download Geometry-Lock passes ZIP to render externally.",
          });
        }
      })
      .catch(() => {
        if (live) {
          setMagazineAiStatus({
            available: false,
            message: "AI photo renderer unavailable offline. Studio Render, Path-Trace & Geometry-Lock passes work 100% locally.",
          });
        }
      });
    return () => { live = false; };
  }, [presentMode, job.id]);

  async function handleMagazinePhotoRender() {
    const sceneApi = api.current;
    if (!sceneApi || magazinePhotoBusy || studioRender || pathTraceRender || batchExport4k) return;
    if (isProjectAiOff(job.id)) {
      setPresentStatus(AI_OFF_MESSAGE);
      return;
    }
    if (!magazineAiStatus.available) {
      setPresentStatus(magazineAiStatus.message);
      return;
    }
    magazinePhotoAbortRef.current?.abort();
    const abort = new AbortController();
    magazinePhotoAbortRef.current = abort;
    setMagazinePhotoBusy(true);
    setPresentStatus("Capturing 4 Geometry-Lock passes and generating Magazine Photo Render…");
    try {
      const bundle = sceneApi.captureGeometryLockPasses(job.id, modelTitle, 1280, 720);
      if (bundle) setLatestGeometryLockBundle(bundle);
      const presetIdMap: Record<PresentTimePresetId, string> = {
        morning: "coastal-modern-morning",
        midday: "commercial-crisp-daylight",
        golden: "contemporary-golden-hour",
        dusk: "architectural-dusk",
      };
      const craftPreset =
        ARCHITECTURAL_RENDER_PRESETS.find((p) => p.id === presetIdMap[presentTime]) ??
        ARCHITECTURAL_RENDER_PRESETS[0]!;
      const direction = `${craftPreset.label}: ${craftPreset.materials.lighting}. ${craftPreset.materials.style}. ${craftPreset.materials.direction}`.slice(0, 480);

      await requestRender(
        {
          getState: () => useStudio.getState(),
          capture: (view) => captureCanvasImage(view),
          ensureViewer: async () => {},
        },
        {
          expectedJobId: job.id,
          view: "source-building",
          direction,
        },
        { signal: abort.signal },
      );

      if (abort.signal.aborted) return;
      const produced = useLatestRender.getState().latest;
      if (!produced || produced.projectId !== job.id) {
        setPresentStatus("Magazine Photo Render completed without an active image payload.");
        return;
      }
      setMagazinePhotoResult({
        photoUrl: produced.imageDataUrl,
        beautyUrl: bundle?.beautyDataUrl ?? produced.imageDataUrl,
        mimeType: produced.mimeType,
        model: produced.model,
        presetLabel: craftPreset.label,
      });
      setMagazinePhotoSplit(50);
      setMagazinePhotoOverlayOpen(true);
      setPresentStatus(`Magazine Photo Render ready (${craftPreset.label} · ${produced.model} · AI illustration only).`);
    } catch (err) {
      if (!abort.signal.aborted) {
        setPresentStatus(err instanceof Error ? err.message : "Magazine Photo Render failed.");
      } else {
        setPresentStatus("Magazine Photo Render cancelled.");
      }
    } finally {
      magazinePhotoAbortRef.current = null;
      setMagazinePhotoBusy(false);
    }
  }

  async function handleToggleGeometryLockDiff() {
    if (geometryLockDiff.active) {
      setGeometryLockDiff((prev) => ({ ...prev, active: false }));
      setPresentStatus("Closed Geometry-Lock diff overlay.");
      return;
    }
    const sceneApi = api.current;
    if (!sceneApi) return;
    setPresentStatus("Computing Geometry-Lock edge & depth diff overlay…");
    try {
      const bundle = sceneApi.captureGeometryLockPasses(job.id, modelTitle, 1280, 720);
      if (!bundle) {
        setPresentStatus("Could not capture Geometry-Lock passes for diff comparison.");
        return;
      }
      setLatestGeometryLockBundle(bundle);
      const targetRender =
        (magazinePhotoOverlayOpen && magazinePhotoResult?.photoUrl) ||
        latestPathTraceStill?.dataUrl ||
        bundle.beautyDataUrl;
      const diff = await createGeometryLockDiffOverlayDataUrl(
        targetRender,
        bundle.edgesDataUrl,
        bundle.depthDataUrl,
      );
      if (!diff) {
        setPresentStatus("Could not build Geometry-Lock diff overlay.");
        return;
      }
      setGeometryLockDiff({ active: true, overlayUrl: diff.dataUrl, metrics: diff.metrics });
      const pct = Math.round(diff.metrics.edgeMatchRatio * 100);
      setPresentStatus(
        `Geometry-Lock diff ready: ${pct}% edge alignment (${diff.metrics.matchedEdgeCount}/${diff.metrics.geometryEdgeCount} edges).`,
      );
    } catch (err) {
      setPresentStatus(err instanceof Error ? err.message : "Geometry-Lock diff failed.");
    }
  }

  async function handleBatchExportScenes4K() {
    const sceneApi = api.current;
    if (!sceneApi || batchExport4k || studioRender || pathTraceRender) return;
    if (presentScenes.length === 0) {
      setPresentStatus("Save at least one camera scene before batch exporting 4K ZIP.");
      return;
    }
    const abort = new AbortController();
    batchExportAbortRef.current = abort;
    const total = presentScenes.length;
    setBatchExport4k({ completed: 0, total });
    setPresentStatus(`Batch exporting ${total} saved scene${total === 1 ? "" : "s"} at 4K (3840×2160)…`);

    const prevPose = sceneApi.getCameraPose();
    const prevTime = presentTime;
    const zipEntries: Record<string, Uint8Array> = {};
    const manifestScenes: Array<{
      index: number;
      id: string;
      name: string;
      timePreset: PresentTimePresetId;
      cameraPose: PresentCameraPose;
      fileName: string;
      stamp: string;
    }> = [];

    try {
      for (let i = 0; i < presentScenes.length; i++) {
        if (abort.signal.aborted) break;
        const sc = presentScenes[i]!;
        sceneApi.setPresentMode(true, sc.timePreset, presentLandscape, presentEntourage);
        sceneApi.glideToCamera(sc.camera, 0);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        if (abort.signal.aborted) break;

        const preset = getPresentTimePreset(sc.timePreset);
        const frame = sceneApi.captureStill4KFrame({
          sceneTitle: sc.name,
          revision: job.revision,
          presetLabel: preset.label,
          engine: "Three.js Studio",
        });
        if (frame) {
          const [, b64 = ""] = frame.dataUrl.split(",", 2);
          const bin = atob(b64);
          const pngBytes = new Uint8Array(bin.length);
          for (let j = 0; j < bin.length; j++) pngBytes[j] = bin.charCodeAt(j);
          const safeSlug = sc.name.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || `scene-${i + 1}`;
          const fileName = `${String(i + 1).padStart(2, "0")}-${safeSlug}-4k.png`;
          zipEntries[fileName] = pngBytes;
          manifestScenes.push({
            index: i + 1,
            id: sc.id,
            name: sc.name,
            timePreset: sc.timePreset,
            cameraPose: sc.camera,
            fileName,
            stamp: frame.stamp,
          });
        }
        setBatchExport4k({ completed: i + 1, total });
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }

      if (abort.signal.aborted) {
        setPresentStatus("4K batch ZIP export cancelled.");
        return;
      }

      const safeBase = modelTitle.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "xray-present";
      zipEntries["manifest.json"] = strToU8(
        JSON.stringify(
          {
            schema: "xray.present-batch-4k/v1",
            projectId: job.id,
            projectName: modelTitle,
            revision: job.revision,
            engine: "Three.js Studio",
            exportedAt: new Date().toISOString(),
            scenes: manifestScenes,
          },
          null,
          2,
        ) + "\n",
      );
      const zipBytes = zipSync(zipEntries, { level: 1 });
      const blob = new Blob([zipBytes.buffer as ArrayBuffer], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.download = `${safeBase}-scenes-4k.zip`;
      a.href = url;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setPresentStatus(`Exported ${manifestScenes.length} saved 4K scenes in ${safeBase}-scenes-4k.zip.`);
    } catch (err) {
      setPresentStatus(err instanceof Error ? err.message : "4K batch export failed.");
    } finally {
      sceneApi.setPresentMode(presentMode, prevTime, presentLandscape, presentEntourage);
      sceneApi.glideToCamera(prevPose, 0);
      batchExportAbortRef.current = null;
      setBatchExport4k(null);
    }
  }

  async function handleRecordVideo() {
    const sceneApi = api.current;
    if (!sceneApi || recordingVideo) return;
    const abort = new AbortController();
    videoAbortRef.current = abort;
    setRecordingVideo({ progress: 0 });
    setPresentStatus("Recording client walkthrough video…");
    try {
      const blob = await sceneApi.recordWalkthroughVideo(
        presentScenes,
        (pct) => setRecordingVideo({ progress: pct }),
        abort.signal,
      );
      if (blob && !abort.signal.aborted) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${modelTitle.replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase()}-walkthrough.webm`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        setPresentStatus("Walkthrough video downloaded (.webm).");
      } else if (abort.signal.aborted) {
        setPresentStatus("Walkthrough recording cancelled.");
      }
    } finally {
      videoAbortRef.current = null;
      setRecordingVideo(null);
    }
  }

  async function handleCopyShareLink() {
    const sceneApi = api.current;
    if (!sceneApi) return;
    const activeScene = presentScenes.find((s) => s.id === activeSceneId);
    const hash = buildPresentShareHash(activeScene?.name ?? modelTitle, presentTime, sceneApi.getCameraPose());
    const shareUrl = `${window.location.origin}${window.location.pathname}?${hash}`;
    try {
      await navigator.clipboard?.writeText(shareUrl);
      setPresentStatus("Copied read-only Present Mode share link.");
    } catch {
      setPresentStatus(`Share link ready: ?${hash}`);
    }
  }
  const previousChosenRef = useRef(chosen);
  useEffect(() => {
    if (previousChosenRef.current !== chosen) {
      previousChosenRef.current = chosen;
      setPreviewMode(autoPreviewRequested);
    }
    setDraftsmanActive(false);
    setDraftsmanStatus(null);
  }, [chosen, autoPreviewRequested]);
  const [svgAvailable, setSvgAvailable] = useState(false);
  const svgProjection = options.plan
    ? options.level === "upper"
      ? "upper"
      : "ground"
    : "axonometric";
  const svgUrl = `/models/caroline/wireframe-${svgProjection}.svg`;
  useEffect(() => {
    let active = true;
    setSvgAvailable(false);
    if (config.id !== "caroline") return;
    void fetch(svgUrl, { method: "HEAD" })
      .then((response) => {
        if (active)
          setSvgAvailable(
            response.ok && response.headers.get("content-type")?.includes("image/svg+xml") === true,
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [config, svgUrl]);
  useEffect(() => {
    const entry = BUILDING_CATALOG.find((c) => c.sha256 === binary?.sha256);
    if (entry) setChosen(entry.id);
  }, [binary?.sha256]);
  const host = useRef<HTMLDivElement>(null),
    api = useRef<SceneApi | null>(null);
  const draftsmanScopeRef = useRef<DraftsmanScope | null>(null);
  const draftsmanScope = useMemo<DraftsmanScope | null>(() => sceneDigest ? {
    projectId: job.id,
    documentId: job.activeDocumentId,
    sourceSha256: binary?.sha256 ?? null,
    sceneId: designed ? "designed" : config.id,
    sceneSha256: sceneDigest,
  } : null, [job.id, job.activeDocumentId, binary?.sha256, designed, config.id, sceneDigest]);
  // Update during render so a previous viewer is unavailable through the bridge
  // before React gets to the cleanup/re-registration effect.
  draftsmanScopeRef.current = draftsmanScope;
  const presentBridgeRef = useRef({
    presentMode,
    presentTime,
    presentLandscape,
    presentEntourage,
    tiltShift,
    appearance,
    streetSettings,
    streetCompare,
    presentScenes,
    activeSceneId,
    isDisplayable: false,
  });
  useEffect(() => {
    const abort = new AbortController();
    setModel(null);
    setMatched(false);
    setError(null);
    // [SC-21 designed model] begin: a mounted designed scene replaces the catalog fetch and its SHA gate.
    setDraftsmanActive(false); setDraftsmanStatus(null);
    if (designedBuilding) { setModel(designedBuilding); setSceneDigest(designedBuilding.source.sha256); return; }
    // [SC-21 designed model] end
    // Coalesce mount cleanup/re-entry before starting a large prepared-model request.
    const timer = setTimeout(() => { void fetchBuildingBytes(config.sceneUrl, 20 * 1024 * 1024, abort.signal)
      .then(async (bytes) => {
        const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer);
        if (!abort.signal.aborted)
          setSceneDigest(
            Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join(""),
          );
        return parseSourceBuilding(JSON.parse(new TextDecoder().decode(bytes)));
      })
      .then((value) => {
        if (value.source.sha256 !== config.sha256)
          throw Error("Reconstruction source identity does not match the selected plan.");
        if (!abort.signal.aborted) setModel(value);
      })
      .catch((e) => {
        if (!abort.signal.aborted) setError(e instanceof Error ? e.message : String(e));
      }); }, 0);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [config, designedBuilding]); // [SC-21 designed model]
  useEffect(() => {
    let active = true;
    setMatched(false);
    setVerifiedBytes(null);
    setSelected(null);
    if (!model || !binary) {
      setChecking(false);
      return;
    }
    setChecking(true);
    void sourceBytesMatch(model, binary.bytes, binary.sha256)
      .then((value) => {
        if (active) {
          setMatched(value);
          setVerifiedBytes(value ? binary.bytes : null);
          setChecking(false);
        }
      })
      .catch(() => {
        if (active) {
          setChecking(false);
          setError("The imported original could not be verified.");
        }
      });
    return () => {
      active = false;
    };
  }, [model, binary]);
  useEffect(() => {
    if (!model || (!matched && !previewMode && !designed) || !host.current || !sceneDigest) return; // [SC-21 designed model]
    try {
      api.current = createBuildingScene(
        host.current,
        model,
        setSelected,
        setError,
        (zoom) => setScopeOptions((value) => ({ ...value, zoom })),
        designed ? { projectId: job.id, documentId: "designed", sceneId: "designed", sceneSha256: sceneDigest } : { projectId: job.id, documentId: binary?.documentId ?? config.id, sceneId: config.id, sceneSha256: sceneDigest }, // [SC-21 designed model]
        (mode, viewChanged) => {
          setNavigationMode(mode);
          if (mode === "orbit") {
            const restore = walkReturn.current;
            walkReturn.current = null;
            if (!viewChanged) restore?.();
          }
        },
        setNavigationCapture,
        setDoorState,
        (status) => setDraftsmanStatus(status),
        setMeasureState,
        (hit) => {
          setDropPinMode3d(false);
          setPendingPin3d(hit);
        },
      );
      api.current?.setPinOverlayRoot(pinOverlayRef.current);
      setMeasureState(idleMeasure);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => {
      walkReturn.current = null;
      setWalkPicker(null);
      api.current?.dispose();
      api.current = null;
    };
  }, [model, matched, previewMode, job.id, binary?.documentId, sceneDigest, config.id, designed]); // [SC-21 designed model]
  // R-08: the Render page can ask for a recorded view to be reopened. Once this viewer shows the scene the record was taken from, its display options, selection
  // and camera are put back, in that order (changing the options can refit the camera), and the request is taken.
  useEffect(() => {
    const pending = pendingViewRestore();
    if (!pending || !api.current || !model || !sceneDigest || (!matched && !previewMode && !designed)) return;
    if (pending.projectId !== job.id || pending.sceneSha256 !== sceneDigest || pending.documentId !== (designed ? "designed" : binary?.documentId ?? config.id)) return;
    // R-07: a record that kept Visual settings puts them back too (they are the project's settings again from here), before the camera.
    if (pending.appearance) restoreAppearance(pending.appearance);
    const restoredOptions: ViewOptions = { ...pending.view, visibility: pending.visibility ?? EMPTY_MODEL_VISIBILITY, section: pending.section ? sectionForModelBounds(pending.section, model.bounds) : createModelSection(model.bounds), sectionScope: optionsScope };
    api.current.options(restoredOptions);
    setOptions(restoredOptions);
    setSelected(pending.selection);
    api.current.select(pending.selection);
    api.current.restoreCamera(pending.camera);
    clearViewRestore();
  }, [model, matched, previewMode, job.id, binary?.documentId, sceneDigest, config.id, designed]);
  // [SC-21 designed model] begin: a designed scene mounts without a match, so re-apply view state per model.
  useEffect(() => api.current?.options(options), [options, matched, previewMode, model]);
  useEffect(() => {
    api.current?.site.set(designed ? site.value : null, site.report);
  }, [site.value, site.report, model, matched, previewMode, job.id, binary?.documentId, sceneDigest, config.id, designed]);
  useEffect(() => api.current?.appearance(appearance), [appearance, matched, previewMode, model]);
  useEffect(() => api.current?.scope(scopeOptions), [scopeOptions, matched, previewMode, model]);
  useEffect(() => {
    if (!model) return;
    setOptions((current) => current.sectionScope === optionsScope ? current : {
      ...current,
      section: sessionSectionOptions.get(optionsScope) ?? createModelSection(model.bounds),
      sectionScope: optionsScope,
    });
  }, [model, optionsScope]);
  useEffect(() => {
    if (options.section && options.sectionScope === optionsScope) sessionSectionOptions.set(optionsScope, options.section);
  }, [options.section, options.sectionScope, optionsScope]);
  // [SC-21 designed model] end

  useEffect(() => {
    if (!draftsmanScope) return;
    const registeredScope = draftsmanScope;
    const unregister = registerDraftsmanController(registeredScope, {
      control: async (input) => {
        if (!previewMode && !matched && !designed) { // [SC-21 designed model]
          throw Error("Open the model preview or its matching source before using drawing playback.");
        }
        if (!api.current) throw Error("The model viewer is not ready. Wait for it to finish loading.");
        switch (input.action) {
          case "play":
            if (!draftsmanActive) {
              api.current?.startDraftsman();
              setDraftsmanActive(true);
            }
            api.current?.draftsmanPlay();
            break;
          case "pause":
            api.current?.draftsmanPause();
            break;
          case "replay":
            if (!draftsmanActive) {
              api.current?.startDraftsman();
              setDraftsmanActive(true);
            }
            api.current?.draftsmanReplay();
            break;
          case "seek":
            if (!draftsmanActive) {
              api.current?.startDraftsman();
              setDraftsmanActive(true);
            }
            if (input.progress !== undefined) {
              api.current?.draftsmanSeek(input.progress);
            }
            break;
          case "set_speed":
            if (input.speed !== undefined) {
              api.current?.draftsmanSpeed(input.speed);
            }
            break;
          case "finish":
            if (!draftsmanActive) {
              api.current?.startDraftsman();
              setDraftsmanActive(true);
            }
            api.current?.draftsmanFinish();
            break;
          case "exit":
            api.current?.stopDraftsman();
            setDraftsmanActive(false);
            break;
          case "tour":
            if (!draftsmanActive) {
              api.current?.startDraftsman();
              setDraftsmanActive(true);
            }
            api.current?.draftsmanToggleOrbit();
            break;
          case "jump_storey":
            if (!draftsmanActive) {
              api.current?.startDraftsman();
              setDraftsmanActive(true);
            }
            if (input.storey !== undefined) {
              api.current?.draftsmanJumpToStorey(input.storey);
            }
            break;
          case "blueprint":
            if (!draftsmanActive) {
              api.current?.startDraftsman();
              setDraftsmanActive(true);
            }
            api.current?.draftsmanCaptureBlueprint(input.filename);
            break;
          case "set_pencil_scale":
            if (input.pencilScale !== undefined) {
              api.current?.draftsmanSetPencilScale(input.pencilScale);
            }
            break;
          case "set_pencil_color":
            if (input.pencilColor !== undefined) {
              api.current?.draftsmanSetPencilColor(input.pencilColor);
            }
            break;
          case "set_dock_position":
            if (input.dockPosition !== undefined) {
              api.current?.draftsmanSetDockPosition(input.dockPosition);
            }
            break;
          case "status":
            break;
          default:
            throw Error(`The ${input.action} command is not connected to this viewer yet. No action was performed.`);
        }
        return api.current?.getDraftsmanStatus() ?? null;
      },
      getStatus: () => api.current?.getDraftsmanStatus() ?? null,
      isActive: () => api.current?.getDraftsmanStatus() != null,
      getModelInfo: () => ({
        id: designed ? "designed" : config.id, // [SC-21 designed model]
        title: modelTitle, // [SC-21 designed model]
        meshCount: model?.objects.length ?? 0,
      }),
    }, () => {
      const currentScope = draftsmanScopeRef.current;
      if (!currentScope || currentScope.projectId !== registeredScope.projectId ||
          currentScope.documentId !== registeredScope.documentId ||
          currentScope.sourceSha256 !== registeredScope.sourceSha256 ||
          currentScope.sceneId !== registeredScope.sceneId ||
          currentScope.sceneSha256 !== registeredScope.sceneSha256) return false;
      const current = useStudio.getState();
      if (current.job.id !== registeredScope.projectId || current.job.activeDocumentId !== registeredScope.documentId) return false;
      if (current.activePlanBinary && current.activePlanProjectId !== registeredScope.projectId) return false;
      const sourceSha256 = current.activePlanProjectId === registeredScope.projectId
        ? current.activePlanBinary?.sha256 ?? null
        : null;
      if (sourceSha256 !== registeredScope.sourceSha256) return false;
      return registeredScope.sceneId !== "designed" || Boolean(
        current.designedBuilding && current.designedBuilding.source.sha256 === registeredScope.sceneSha256 &&
        isDesignedBuildingCurrent(current.designedBuildingScope, current.job.id, current.job.activeDocumentId, sourceSha256),
      );
    });
    return unregister;
  }, [previewMode, matched, draftsmanActive, config.id, modelTitle, designed, model?.objects.length, draftsmanScope]); // [SC-21 designed model]

  useEffect(() => {
    if (!draftsmanScope) return;
    const registeredScope = draftsmanScope;
    const isScopeCurrent = () => {
      const currentScope = draftsmanScopeRef.current;
      if (
        !currentScope ||
        currentScope.projectId !== registeredScope.projectId ||
        currentScope.documentId !== registeredScope.documentId ||
        currentScope.sourceSha256 !== registeredScope.sourceSha256 ||
        currentScope.sceneId !== registeredScope.sceneId ||
        currentScope.sceneSha256 !== registeredScope.sceneSha256
      ) {
        return false;
      }
      const current = useStudio.getState();
      if (current.job.id !== registeredScope.projectId || current.job.activeDocumentId !== registeredScope.documentId) return false;
      if (current.activePlanBinary && current.activePlanProjectId !== registeredScope.projectId) return false;
      const sourceSha256 = current.activePlanProjectId === registeredScope.projectId ? current.activePlanBinary?.sha256 ?? null : null;
      if (sourceSha256 !== registeredScope.sourceSha256) return false;
      return (
        registeredScope.sceneId !== "designed" ||
        Boolean(
          current.designedBuilding &&
            current.designedBuilding.source.sha256 === registeredScope.sceneSha256 &&
            isDesignedBuildingCurrent(current.designedBuildingScope, current.job.id, current.job.activeDocumentId, sourceSha256),
        )
      );
    };
    const unregister = registerPresentController(
      registeredScope,
      {
        setPresentMode(input) {
          const snap = presentBridgeRef.current;
          if (!snap.isDisplayable || !api.current) {
            throw Error("Open the 3D model preview or matching source before controlling Present Mode.");
          }
          const nextEnabled = input.enabled ?? true;
          let nextTime = input.timePreset ?? snap.presentTime;
          const nextLandscape = input.landscape ?? snap.presentLandscape;
          const nextEntourage = input.entourage ?? snap.presentEntourage;
          const nextTiltShift = input.tiltShift ?? snap.tiltShift;
          const nextGlass = input.glassStyle ?? effectiveGlassStyle(snap.appearance);
          const nextFrame = input.frameFinish ?? effectiveFrameFinish(snap.appearance);
          let nextActiveSceneId = snap.activeSceneId;
          let nextActiveSceneName = snap.presentScenes.find((s) => s.id === snap.activeSceneId)?.name ?? null;

          if (input.sceneId || input.sceneName) {
            const match = input.sceneId
              ? snap.presentScenes.find((s) => s.id === input.sceneId)
              : snap.presentScenes.find((s) => s.name.toLowerCase() === input.sceneName!.trim().toLowerCase());
            if (!match) {
              throw Error(`Saved Present Mode scene "${input.sceneId ?? input.sceneName}" was not found.`);
            }
            nextActiveSceneId = match.id;
            nextActiveSceneName = match.name;
            nextTime = input.timePreset ?? match.timePreset;
            api.current.glideToCamera(match.camera, 950);
            setActiveSceneId(match.id);
          }

          setPresentMode(nextEnabled);
          setPresentTime(nextTime);
          setPresentLandscape(nextLandscape);
          setPresentEntourage(nextEntourage);
          setTiltShift(nextTiltShift);
          if (input.glassStyle !== undefined || input.frameFinish !== undefined) {
            setAppearance({
              ...snap.appearance,
              glassStyle: nextGlass,
              frameFinish: nextFrame,
            });
          }
          api.current.setPresentMode(nextEnabled, nextTime, nextLandscape, nextEntourage);
          api.current.setTiltShift(nextEnabled && nextTiltShift);
          if (input.reframe) {
            api.current.fit();
          }

          return {
            enabled: nextEnabled,
            timePreset: nextTime,
            glassStyle: nextGlass,
            frameFinish: nextFrame,
            landscape: nextLandscape,
            entourage: nextEntourage,
            tiltShift: nextTiltShift,
            reframed: Boolean(input.reframe),
            activeSceneId: nextActiveSceneId,
            activeSceneName: nextActiveSceneName,
            availableScenes: snap.presentScenes.map((s) => ({
              id: s.id,
              name: s.name,
              timePreset: s.timePreset,
            })),
            viewOnly: true as const,
          };
        },
        setStreetEffects(input) {
          const snap = presentBridgeRef.current;
          if (!snap.isDisplayable || !api.current) {
            throw Error("Open the 3D model preview or matching source before adjusting Street Effects.");
          }
          const nextSettings: StreetSettings = input.reset
            ? { ...STREET_DEFAULTS }
            : {
                shade: input.shade ?? snap.streetSettings.shade,
                gaps: input.gaps ?? snap.streetSettings.gaps,
                aggregate: input.aggregate ?? snap.streetSettings.aggregate,
                wear: input.wear ?? snap.streetSettings.wear,
              };
          const nextCompare = input.compare ?? (input.reset ? false : snap.streetCompare);
          const nextPresent = snap.presentMode || true;
          if (!snap.presentMode) {
            setPresentMode(true);
            api.current.setPresentMode(true, snap.presentTime, snap.presentLandscape, snap.presentEntourage);
          }
          setStreetSettings(nextSettings);
          setStreetCompare(nextCompare);
          api.current.setStudyStreet(nextSettings, nextCompare ? 0.5 : -1);
          return {
            presentModeEnabled: nextPresent,
            settings: nextSettings,
            compare: nextCompare,
            viewOnly: true as const,
          };
        },
      },
      isScopeCurrent,
    );
    return unregister;
  }, [draftsmanScope]);


  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.target instanceof Element && e.target.closest('button, [role="button"], [role="tab"], [contenteditable="true"]'))) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      if (draftsmanActive) {
        if (e.code === "Space") {
          e.preventDefault();
          if (draftsmanStatus?.mode === "drawing") {
            api.current?.draftsmanPause();
          } else {
            api.current?.draftsmanPlay();
          }
        } else if (e.key === "r" || e.key === "R") {
          e.preventDefault();
          api.current?.draftsmanReplay();
        } else if (e.key === "s" || e.key === "S") {
          e.preventDefault();
          api.current?.draftsmanFinish();
        } else if (e.key === "t" || e.key === "T") {
          e.preventDefault();
          api.current?.draftsmanToggleOrbit();
        } else if (e.key === "b" || e.key === "B") {
          e.preventDefault();
          api.current?.draftsmanCaptureBlueprint("architectural-blueprint.png");
        } else if (e.key === "Escape") {
          e.preventDefault();
          api.current?.stopDraftsman();
          setDraftsmanActive(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [draftsmanActive, draftsmanStatus?.mode]);
  useEffect(() => {
    const scene = api.current;
    if (!scene || !model || draftsmanActive || navigationMode !== "orbit" ||
        measureState.phase === "first" || measureState.phase === "second") return;
    return bindWalkViewer(scene.canvas, (x, y) => {
      const hit = scene.walkHit(x, y);
      return () => {
        if (scene !== api.current || useStudio.getState().job.id !== job.id) return;
        const landing = walkStartAtHit(model, hit);
        if (!landing.ok) {
          setNavigationError(null);
          setWalkPicker({ floor: hit?.floor, reason: landing.reason });
          return;
        }
        navigate("walk", landing.placement);
      };
    });
  }, [model, sceneDigest, job.id, binary?.documentId, config.id, matched, previewMode, designed, draftsmanActive, navigationMode, measureState.phase, options]);

  function navigate(mode: "fly" | "walk", start?: WalkStart) {
    const scene = api.current;
    if (!scene) return;
    if (mode === "walk" && navigationMode === "orbit") {
      const restore = scene.rememberOrbit();
      walkReturn.current = () => {
        if (scene !== api.current) return;
        scene.options(options);
        setOptions(options);
        restore();
      };
    }
    const next: ViewOptions = { ...options, plan: false, explode: false, level: mode === "walk" ? "all" : options.level };
    api.current?.options(next);
    setOptions(next);
    setWalkPicker(null);
    setNavigationError(null);
    void scene.navigate(mode, start).catch((e) => {
      if (scene !== api.current) return;
      if (mode === "walk") {
        const restore = walkReturn.current;
        walkReturn.current = null;
        restore?.();
        setWalkPicker({ floor: start?.level, reason: String(e.message) });
      } else setNavigationError(String(e.message));
    });
  }
  useEffect(() => {
    api.current?.select(selected);
    setSourceIndex(0);
  }, [selected, matched]);
  useEffect(() => {
    if (!model) return;
    const applyTrace = (payload: { projectId: string; lineId: string; description: string; materialKey?: string; partId?: string }) => {
      if (payload.projectId !== job.id) return;
      if (!designed) setPreviewMode(true);
      const hitId = findMatching3dPartId(model.objects, payload) ?? model.objects[0]?.id ?? null;
      if (hitId) setSelected(hitId);
    };
    const pending = consumePendingQuoteTraceTo3d(job.id);
    if (pending) applyTrace(pending);
    return subscribeQuoteTraceTo3d(applyTrace);
  }, [job.id, model, designed]);
  useEffect(() => { api.current?.isolate(integrityIsolationIds); }, [integrityIsolationIds, matched]);
  const isolateIntegrityFinding = (finding: ModelIntegrityFinding) => {
    const ids = finding.objectIds.filter(id => model?.objects.some(part => part.id === id));
    if (!ids.length) return;
    setSelected(ids[0]!);
    setIntegrityIsolationIds(ids);
  };
  async function openSource() {
    if (!model) return;
    const previousBinary = binary;
    const previousProjectId = job.id;
    setLoading(true);
    setError(null);
    try {
      if (!sourceUrl) throw Error("This reconstruction needs its matching source drawing attached in the active project.");
      const bytes = await fetchBuildingBytes(sourceUrl, 100 * 1024 * 1024);
      const imported = await inspectPlanBytes({
        name: model.source.name,
        bytes,
        source: "web",
        takeoff: null,
      });
      if (!(await sourceBytesMatch(model, imported.binary.bytes, imported.binary.sha256)))
        throw Error("The original PDF does not match this reconstruction. Nothing was imported.");
      const current = useStudio.getState();
      if (
        current.job.id !== previousProjectId ||
        activePlanForCurrentProject(current) !== previousBinary
      )
        throw Error(
          "The active project changed while this source was loading. The newer project was preserved.",
        );
      await useStudio.getState().importPlan(imported);
      useStudio.getState().setPane("model");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }
  async function exportSvg() {
    try {
      const bytes = await fetchBuildingBytes(svgUrl, 10 * 1024 * 1024),
        text = new TextDecoder().decode(bytes);
      if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error("Unsupported SVG document declaration.");
      const document = new DOMParser().parseFromString(text, "image/svg+xml"),
        provenance = JSON.parse(
          document.querySelector("#source-provenance")?.textContent ?? "null",
        );
      if (
        document.querySelector("parsererror,script,foreignObject,image") ||
        provenance?.source?.sha256 !== model?.source.sha256 ||
        provenance?.sceneSha256 !== sceneDigest
      )
        throw Error("SVG source geometry does not match the current reconstruction.");
      const background = document.querySelector("#drawing-background"),
        edges = document.querySelector("#building-edges");
      if (!background || !edges) throw Error("SVG palette metadata is unavailable.");
      background.setAttribute("fill", appearance.background);
      edges.setAttribute("stroke", appearance.wire);
      edges.setAttribute("stroke-opacity", String(appearance.opacity));
      for (const label of document.querySelectorAll('[data-palette-role="text"]'))
        label.setAttribute("fill", appearance.wire);
      const metadata = document.createElementNS("http://www.w3.org/2000/svg", "metadata");
      metadata.setAttribute("id", "viewer-appearance");
      metadata.textContent = JSON.stringify({
        background: appearance.background,
        wire: appearance.wire,
        opacity: appearance.opacity,
        projection: svgProjection,
        scope:
          "Fixed engine-generated projection; palette adapted in viewer; source paths unchanged.",
      });
      document.documentElement.append(metadata);
      const blob = new Blob([new XMLSerializer().serializeToString(document)], {
          type: "image/svg+xml",
        }),
        url = URL.createObjectURL(blob),
        anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = `caroline-wireframe-${svgProjection}.svg`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  const part = model?.objects.find((p) => p.id === selected) ?? null,
    ref = part?.sourceRefs[sourceIndex],
    sheet = ref
      ? model?.sourceSheets.find((s) => s.page === ref.page)
      : (model?.sourceSheets.find((s) =>
          options.level === "upper"
            ? /upstairs|upper/i.test(s.title)
            : options.level === "ground"
              ? /downstairs|ground plan/i.test(s.title)
              : s.role === "elevation",
        ) ?? model?.sourceSheets[0]),
    ready =
      matched &&
      !!model &&
      verifiedBytes === binary?.bytes &&
      model.source.sha256 === binary?.sha256 &&
      model.source.sha256 === config.sha256,
    isDisplayable = (ready || previewMode || designed) && !!model; // [SC-21 designed model]
  const selectedPartQuoteTrace = useMemo(() => {
    if (!part) return null;
    try {
      const lib = readBrowserPriceBooks(job.id).value;
      return findQuotedLinesFor3dPart(lib, part);
    } catch {
      return null;
    }
  }, [job.id, part]);
  presentBridgeRef.current = {
    presentMode,
    presentTime,
    presentLandscape,
    presentEntourage,
    tiltShift,
    appearance,
    streetSettings,
    streetCompare,
    presentScenes,
    activeSceneId,
    isDisplayable,
  };
  useEffect(() => {
    if (!isDisplayable) return;
    api.current?.setPresentMode(presentMode, presentTime, presentLandscape, presentEntourage);
  }, [presentMode, presentTime, presentLandscape, presentEntourage, isDisplayable, sceneDigest]);
  useEffect(() => {
    if (!isDisplayable) return;
    api.current?.setStudyStreet(streetSettings, presentMode && streetCompare ? 0.5 : -1);
  }, [streetSettings, streetCompare, presentMode, isDisplayable, sceneDigest]);
  useEffect(() => {
    if (!isDisplayable) return;
    api.current?.setTiltShift(presentMode && tiltShift);
  }, [presentMode, tiltShift, isDisplayable, sceneDigest]);
  useEffect(() => {
    if (!isDisplayable || !api.current || sharedPoseAppliedRef.current || !urlParams) return;
    if (urlParams.get("present") !== "1") return;
    sharedPoseAppliedRef.current = true;
    const parseVec = (raw: string | null): [number, number, number] | null => {
      if (!raw) return null;
      const nums = raw.split(",").map(Number);
      return nums.length === 3 && nums.every(Number.isFinite) ? [nums[0]!, nums[1]!, nums[2]!] : null;
    };
    const pos = parseVec(urlParams.get("cam"));
    const tgt = parseVec(urlParams.get("tgt"));
    const rawFov = Number(urlParams.get("fov") ?? 36);
    const fov = Number.isFinite(rawFov) ? Math.max(15, Math.min(110, rawFov)) : 36;
    if (pos && tgt) {
      api.current.glideToCamera({ position: pos, target: tgt, fov }, 0);
      const sharedScene = urlParams.get("scene");
      if (sharedScene) setPresentStatus(`Shared view: ${sharedScene}`);
    }
  }, [isDisplayable, sceneDigest]);
  useEffect(() => {
    if (!studioFullscreen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (!ev.defaultPrevented && ev.key === "Escape") setStudioFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [studioFullscreen]);
  useEffect(() => {
    if (!isDisplayable) return;
    api.current?.setPinOverlayRoot(pinOverlayRef.current);
  }, [collabPins.length, sceneDigest, isDisplayable]);
  const hasMeasurementScale = Boolean(measurementScaleForModel(
    model?.summary.calibration
      ? { ...model.summary.calibration, dimensionCheck: model.summary.dimensionCheck }
      : null,
    model?.units ?? "",
  ));
  useEffect(() => {
    const dock = controlDock.current;
    if (!isDisplayable || !dock) return;
    const root = document.documentElement;
    const stage = dock.parentElement?.querySelector<HTMLElement>(".building-stage");
    const toolbar = stage?.querySelector<HTMLElement>(":scope > .building-toolbar");
    const measure = () => {
      root.style.setProperty("--model-controls-clearance", `${Math.max(34, innerHeight - dock.getBoundingClientRect().top + 8)}px`);
      if (stage && toolbar) stage.style.setProperty("--draftsman-top-clearance", `${Math.max(12, toolbar.getBoundingClientRect().bottom - stage.getBoundingClientRect().top + 12)}px`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(dock);
    if (dock.parentElement) observer.observe(dock.parentElement);
    if (stage) observer.observe(stage);
    if (toolbar) observer.observe(toolbar);
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      root.style.removeProperty("--model-controls-clearance");
      stage?.style.removeProperty("--draftsman-top-clearance");
    };
  }, [isDisplayable]);
  return (
    <div
      className={`source-building${presentMode ? " is-present-mode" : ""}${studioFullscreen ? " is-studio-fullscreen" : ""}`}
      data-present-mode={presentMode ? "true" : "false"}
      data-studio-fullscreen={studioFullscreen ? "true" : "false"}
      data-model-status={ready ? "ready" : designed ? "designed" : previewMode ? "preview" : checking ? "checking" : model ? "unmatched" : "loading"} /* [SC-21 designed model] */
    >
      <div className="building-workspace">
        <nav className="building-left-nav" aria-label="Source sheets and models">
          <h2>MODELS</h2>
          {BUILDING_CATALOG.map((c) => (
            <button
              type="button"
              className={!designed && config.id === c.id ? "active" : ""}
              key={c.id}
              onClick={() => (designed && onRequestCatalog ? onRequestCatalog(c.id) : setChosen(c.id))}
              disabled={loading}
            >
              <Box size={14} />
              {c.title}
            </button>
          ))}
          <h2>
            SHEETS <span>{activeDocument?.pageCount ?? model?.source.pageCount ?? 0}</span>
          </h2>
          <p className="building-nav-file" title={binary?.name ?? model?.source.name}>
            {binary?.name ?? (isUploadDisabled() ? (model?.source.name ?? "Curated architectural sheet set") : "Open a source PDF")}
          </p>
          {binary &&
            Array.from({ length: activeDocument?.pageCount ?? 0 }, (_, i) => {
              const sourceSheet =
                model?.source.sha256 === binary.sha256
                  ? model.sourceSheets.find((p) => p.page === i + 1)
                  : undefined;
              return (
                <button
                  type="button"
                  key={i}
                  className={pageIndex === i ? "active" : ""}
                  aria-label={`Open source page ${i + 1}`}
                  onClick={() => {
                    useStudio.getState().setSheet(i);
                    if (!compareSource) useStudio.getState().setPane("sheets");
                  }}
                >
                  <span className="building-page-number">{String(i + 1).padStart(2, "0")}</span>
                  <span>{sourceSheet?.title ?? `Sheet ${i + 1}`}</span>
                  {sourceSheet?.image && <img src={sourceSheet.image} alt="" loading="lazy" />}
                </button>
              );
            })}
        </nav>
        <div className="building-center-column">
          {!headerCollapsed ? (
            <div className="building-heading">
              <div className="building-heading-left">
                <h1>{ready ? "The drawing, in 3D" : designed ? "Your design, in 3D" : `Explore ${modelTitle}`}</h1>{/* [SC-21 designed model] */}
                <span className="building-source-state" title={designed ? "AUTHORED DESIGN / INFERRED GEOMETRY — Authored design · materials, glazing & shadows" : undefined}>
                  {ready ? (
                    <>
                      <span className="building-dot" />
                      PDF matched · {model.source.pageCount} sheets
                    </>
                  ) : designed ? (
                    "Authored · inferred"
                  ) : config.sample ? (
                    "Prepared sample"
                  ) : (
                    "Curated plans"
                  )}
                </span>
                {!ready && !designed && ( /* [SC-21 designed model] */
                  <select
                    className="building-scene-picker"
                    aria-label="Prepared building"
                    value={config.id}
                    disabled={loading}
                    onChange={(e) => setChosen(e.target.value)}
                  >
                    {BUILDING_CATALOG.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                )}
                <Link to="/floor-lab" className="floor-lab-launch">Floor studio ↗</Link>
                {binary && (
                  <button type="button" className="building-header-pill" aria-pressed={compareSource} onClick={() => setCompareSource(value => !value)}>
                    {compareSource ? "Model only" : "Sheet beside model"}
                  </button>
                )}
              </div>
              <div className="building-header-actions" role="group" aria-label="3D viewer panels">
                {isDisplayable && model && (
                  <button
                    type="button"
                    className="building-header-pill"
                    data-testid="building-parts-toggle"
                    aria-expanded={topDrawer === "parts"}
                    aria-pressed={topDrawer === "parts"}
                    onClick={() => setTopDrawer((d) => (d === "parts" ? null : "parts"))}
                  >
                    <SlidersHorizontal size={13} aria-hidden="true" />
                    Parts{options.visibility.hidden.length > 0 ? ` (${options.visibility.hidden.length} hidden)` : ""}
                  </button>
                )}
                {isDisplayable && model && (
                  <button
                    type="button"
                    className="building-header-pill"
                    data-testid="building-section-toggle"
                    aria-expanded={topDrawer === "section"}
                    aria-pressed={topDrawer === "section" || Boolean(options.section?.box.enabled || options.section?.plane.enabled)}
                    onClick={() => setTopDrawer((d) => (d === "section" ? null : "section"))}
                  >
                    <Scissors size={13} aria-hidden="true" />
                    Section{(options.section?.box.enabled || options.section?.plane.enabled) ? " ●" : ""}
                  </button>
                )}
                {isDisplayable && !hasMeasurementScale && (
                  <button
                    type="button"
                    className="building-header-pill is-muted"
                    data-testid="building-scale-toggle"
                    title={SCALE_NEEDED_MESSAGE}
                    aria-expanded={topDrawer === "scale"}
                    aria-pressed={topDrawer === "scale"}
                    onClick={() => setTopDrawer((d) => (d === "scale" ? null : "scale"))}
                  >
                    <Ruler size={13} aria-hidden="true" />
                    Scale needed
                  </button>
                )}
                <button
                  type="button"
                  className="building-header-pill is-collapse"
                  data-testid="building-header-collapse"
                  title="Collapse top bar for full-height 3D view"
                  aria-label="Collapse top bar"
                  aria-expanded="true"
                  onClick={() => { setTopDrawer(null); setHeaderCollapsed(true); }}
                >
                  <ChevronUp size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <div className="building-header-collapsed-strip">
              <button
                type="button"
                className="building-header-pill"
                data-testid="building-header-collapse"
                title="Expand 3D viewer header, parts & section controls"
                aria-label="Expand top bar"
                aria-expanded="false"
                onClick={() => setHeaderCollapsed(false)}
              >
                <ChevronDown size={14} aria-hidden="true" />
                Header &amp; Filters
              </button>
            </div>
          )}
          {(error || documentError) && (
            <div className="building-error" role="alert">
              {safeErrorText(error || documentError, "")}
              <button
                type="button"
                aria-label="Dismiss model error"
                onClick={() => {
                  setError(null);
                  useStudio.setState({ documentError: null });
                }}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {!headerCollapsed && topDrawer === "scale" && isDisplayable && !hasMeasurementScale && (
            <div className="building-top-drawer" data-testid="building-measurement-needs-scale">
              <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
                <button type="button" className="pill min-h-11" disabled aria-describedby="building-measurement-scale-reason">Measure distance</button>
                <p id="building-measurement-scale-reason" role="status" className="min-w-0 flex-1">{SCALE_NEEDED_MESSAGE}</p>
                <button type="button" className="building-header-pill" aria-label="Close scale notice" onClick={() => setTopDrawer(null)}><X size={13} /></button>
              </div>
            </div>
          )}
          {!headerCollapsed && topDrawer === "parts" && isDisplayable && model && (
            <div className="building-top-drawer" ref={(el) => { const d = el?.querySelector("details"); if (d) d.open = true; }}>
              <ModelVisibilityControls facets={visibilityFacets} value={options.visibility} onChange={(visibility) => setOptions((current) => ({ ...current, visibility }))} />
              {visibilityFacets.some((facet) => facet.group !== "kind") && <p className="px-3 pb-2 text-xs text-muted" data-testid="designed-filters-note">Layer and phase filters come from the tags in your design. A recorded view on the Render page keeps them for this version of the design: after you change the design, show it again and record a new view.</p>}
            </div>
          )}
          {!headerCollapsed && topDrawer === "section" && isDisplayable && model && (
            <div className="building-top-drawer" ref={(el) => { const d = el?.querySelector("details"); if (d) d.open = true; }}>
              <ModelSectionControls value={options.section ?? createModelSection(model.bounds)} bounds={model.bounds} units={model.units} disabled={!isDisplayable} onChange={(section) => setOptions((current) => ({ ...current, section, sectionScope: optionsScope }))} />
            </div>
          )}
          <div className={`building-comparison${!presentMode && compareSource && binary ? ' is-comparing' : ''}`}>
          {!presentMode && compareSource && binary && <section className="building-source-comparison" aria-label="Source sheet beside model">
            <header><strong>Original sheet</strong><label>Sheet <select aria-label="Comparison source sheet" value={pageIndex} onChange={event => useStudio.getState().setSheet(Number(event.target.value))}>{Array.from({length: activeDocument?.pageCount ?? 1}, (_, index) => <option key={index} value={index}>{index + 1}</option>)}</select></label></header>
            <button type="button" onClick={() => useLiveAssistant.setState({open:true, draftProjectId: job.id, draft:`Read the active imported source ${binary.name}, document ID ${binary.documentId}, page ${pageIndex + 1}, using read_assistant_file. Draw an editable draft from that sheet with draw_architect_elements, preserving my existing design. Use a separate named level for the draft. Read the source before drawing; do not substitute a catalog reconstruction. Clearly identify inferred geometry and missing dimensions, then show the result in the wireframe model viewer.`})}>Ask assistant to draw this sheet</button>
            <DocumentPreview binary={binary} pageIndex={pageIndex} pageCount={activeDocument?.pageCount} className="building-comparison-document" />
          </section>}
          <div className="building-stage" data-walking={navigationMode === "walk"}>
          {isDisplayable && (
            <BuildingVisualSettings
              value={appearance}
              onChange={setAppearance}
              warning={preferenceWarning}
              scope={scopeOptions}
              onScopeChange={setScopeOptions}
            />
          )}
          {isDisplayable ? (
            <>
              <div className="building-canvas" ref={host} />
              <div className="collab-3d-pin-layer" ref={pinOverlayRef} data-testid="collab-3d-pin-layer">
                {collabPins
                  .filter((pin) => pin.surface === "3d-model" && pin.position.length === 3)
                  .map((pin) => (
                    <button
                      key={pin.id}
                      type="button"
                      className={`collab-3d-pin-marker is-${pin.status}`}
                      data-pin-world={pin.position.join(",")}
                      data-testid={`collab-3d-pin-${pin.number}`}
                      title={`#${pin.number} ${pin.title} (${pin.status})`}
                      onClick={() => {
                        setSelectedPinId3d(pin.id);
                        setPinsDrawerOpen3d(true);
                      }}
                    >
                      #{pin.number}
                    </button>
                  ))}
              </div>
              <div className="building-toolbar" role="toolbar" aria-label="3D view controls" data-folded={toolsFolded && navigationMode === "orbit"}>
                  <button
                    type="button"
                    data-testid="present-mode-toggle"
                    className="building-present-btn"
                    aria-pressed={presentMode}
                    title="Present Mode: PBR materials, sun/sky presets, saved camera scenes, 4K stills & walkthrough video"
                    onClick={() => setPresentMode((v) => !v)}
                  >
                    <Sparkles size={15} />
                    {presentMode ? "Exit Present" : "Present"}
                  </button>
                {designed && site.button}
                {navigationMode === "orbit" && <button type="button" className="building-fold-tools" aria-expanded={!toolsFolded}
                  title={toolsFolded ? "Show 3D controls" : "Hide 3D controls to pick a walking start"}
                  onClick={() => { site.unfold(); setToolsFolded(!toolsFolded); }}>
                  {toolsFolded ? <PanelTopOpen size={16} /> : <PanelTopClose size={16} />}
                  {toolsFolded ? "Show tools" : "Hide tools"}
                </button>}
                <div className="building-tool-group">
                  <button
                    type="button"
                    aria-pressed={!options.wireframe && !draftsmanActive}
                    onClick={() => {
                      if (draftsmanActive) {
                        api.current?.stopDraftsman();
                        setDraftsmanActive(false);
                      }
                      setOptions((o) => ({ ...o, wireframe: false }));
                    }}
                  >
                    Solid
                  </button>
                  <button
                    type="button"
                    aria-pressed={options.wireframe && !draftsmanActive}
                    onClick={() => {
                      if (draftsmanActive) {
                        api.current?.stopDraftsman();
                        setDraftsmanActive(false);
                      }
                      setOptions((o) => ({ ...o, wireframe: true }));
                    }}
                  >
                    Wireframe
                  </button>
                  <button
                    type="button"
                    className="magic-pencil-btn"
                    aria-pressed={draftsmanActive}
                    title="Animate architectural drafting from ground datum up"
                    onClick={() => {
                      if (draftsmanActive) {
                        api.current?.stopDraftsman();
                        setDraftsmanActive(false);
                      } else {
                        api.current?.startDraftsman();
                        setDraftsmanActive(true);
                      }
                    }}
                  >
                    <Pencil size={14} />
                    Magic Pencil
                  </button>
                </div>
                <div className="building-tool-group">
                  <button
                    type="button"
                    aria-pressed={!options.plan && navigationMode === "orbit"}
                    onClick={() => { api.current?.stopNavigation(); setOptions((o) => ({ ...o, plan: false })); }}
                  >
                    <Box size={15} />
                    Orbit
                  </button>
                  <button type="button" aria-pressed={navigationMode === "fly"} onClick={() => navigate("fly")}>Fly</button>
                  <button
                    type="button"
                    data-testid="step-inside-btn"
                    className="building-step-inside-btn"
                    aria-pressed={navigationMode === "walk"}
                    title="Step inside the building with WASD / Arrow keys, Shift sprint, Free Look, and E to open doors"
                    onClick={stepInsideNow}
                  >
                    <Footprints size={15} />
                    Step inside
                  </button>
                  <button type="button" onClick={() => { api.current?.stopNavigation(); setWalkPicker({}); }}>Pick walk spot</button>

                  <button
                    type="button"
                    data-testid="drop-pin-3d-btn"
                    aria-pressed={dropPinMode3d}
                    title="Click any surface on the 3D model to drop a staff/client approval tag"
                    onClick={() => {
                      setDropPinMode3d((v) => !v);
                      setPendingPin3d(null);
                    }}
                  >
                    <MapPin size={14} />
                    {dropPinMode3d ? "Click 3D model…" : "Drop tag"}
                  </button>
                  <button
                    type="button"
                    data-testid="open-pins-3d-btn"
                    aria-pressed={pinsDrawerOpen3d}
                    title="Open project staff & client approval tags"
                    onClick={() => setPinsDrawerOpen3d((v) => !v)}
                  >
                    <MapPin size={14} />
                    Tags ({collabPins.length})
                  </button>
                  {navigationMode !== "orbit" && navigationCapture === "drag" && <button type="button" onClick={() => { void api.current?.captureNavigation(); }}>Capture mouse</button>}
                  <button
                    type="button"
                    aria-pressed={options.plan}
                    onClick={() => setOptions((o) => ({ ...o, plan: true }))}
                  >
                    <ScanLine size={15} />
                    Plan
                  </button>
                </div>
                <div className="building-tool-group">
                  {model.objects.some((p) => p.level) && (
                    <select
                      aria-label="Building floor"
                      value={options.level}
                      onChange={(e) =>
                        setOptions((o) => ({
                          ...o,
                          level: e.target.value as ViewOptions["level"],
                          roof: e.target.value === "all",
                          cutaway: e.target.value === "all" ? false : o.cutaway,
                        }))
                      }
                    >
                      <option value="all">Whole building</option>
                      {designed && model.storeys?.length ? model.storeys.map(storey => <option key={storey.id} value={storey.id}>{storey.label}</option>) : <><option value="ground">Ground floor</option><option value="upper">Upper floor</option></>}
                    </select>
                  )}
                  <button
                    type="button"
                    aria-pressed={options.roof}
                    onClick={() =>
                      setOptions((o) => ({
                        ...o,
                        roof: !o.roof,
                        level: !o.roof ? "all" : o.level,
                        cutaway: !o.roof ? false : o.cutaway,
                      }))
                    }
                  >
                    Roof {options.roof ? "on" : "off"}
                  </button>
                  <button
                    type="button"
                    aria-pressed={options.cutaway}
                    onClick={() =>
                      setOptions((o) => ({
                        ...o,
                        cutaway: !o.cutaway,
                        level:
                          !o.cutaway && o.level === "all" && model.floorElevations
                            ? "ground"
                            : o.level,
                        roof: o.cutaway ? o.roof : false,
                      }))
                    }
                  >
                    Wall cutaway
                  </button>
                  <button
                    type="button"
                    aria-pressed={options.explode}
                    onClick={() => setOptions((o) => ({ ...o, explode: !o.explode }))}
                  >
                    <Layers size={15} />
                    Explode
                  </button>
                </div>
                  <button type="button" onClick={() => api.current?.fit()}><Expand size={15} />Fit</button>
                <button
                  type="button"
                  aria-label="Download model PNG"
                  onClick={() => api.current?.png()}
                >
                  <Download size={15} />
                  <span>PNG</span>
                </button>
              </div>
              {navigationError && <p className="building-navigation-hint" role="alert">{navigationError}</p>}
              {navigationMode !== "orbit" && <div className="building-walk-overlay">
                {navigationMode === "walk" && <WalkDoorPrompt state={doorState} onInteract={() => api.current?.interactDoor()} />}
                {navigationMode === "walk" && navigationCapture === "drag" && (
                  <div className="walk-touch" role="group" aria-label="Walking controls">
                    {(["KeyW", "KeyS", "KeyA", "KeyD"] as const).map(direction => (
                      <button type="button" key={direction}
                        {...walkHoldHandlers(down => api.current?.holdWalk(direction, down))}
                      >{direction === "KeyW" ? "Forward" : direction === "KeyS" ? "Back" : direction === "KeyA" ? "Left" : "Right"}</button>
                    ))}
                    <button type="button" onClick={() => api.current?.stopNavigation()}>Exit walk</button>
                  </div>
                )}
                <p className="building-navigation-hint">
                  {navigationMode === "fly" ? "Fly · Space/Ctrl altitude" : "Walk · E opens/slides doors · Shift sprint"} · WASD / Arrows to move · {navigationCapture === "locked" ? "Mouse to look" : "Drag to look"} · Esc to exit
                </p>
              </div>}
              {presentMode && (
                <span className="present-evidence" data-testid="present-evidence">
                  {designed ? "Authored · inferred" : config.sample ? config.title : ready ? "PDF matched" : `${config.title} · unverified preview`}
                </span>
              )}
              {presentMode && streetCompare && (
                <div
                  data-testid="present-street-division"
                  aria-hidden="true"
                  style={{
                    position: "absolute",
                    inset: 0,
                    zIndex: 12,
                    pointerEvents: "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "18px",
                    background: "linear-gradient(to right, transparent calc(50% - 1px), rgba(255, 255, 255, 0.92) calc(50% - 1px) calc(50% + 1px), transparent calc(50% + 1px))",
                  }}
                >
                  <span style={{ background: "rgba(18, 35, 38, 0.88)", color: "#fff", border: "1px solid rgba(255, 255, 255, 0.24)", borderRadius: "24px", padding: "5px 12px", fontSize: "13px", fontWeight: 600 }}>Before</span>
                  <span style={{ background: "rgba(18, 35, 38, 0.88)", color: "#fff", border: "1px solid rgba(255, 255, 255, 0.24)", borderRadius: "24px", padding: "5px 12px", fontSize: "13px", fontWeight: 600 }}>After</span>
                </div>
              )}
              {presentMode && pathTraceRender?.previewDataUrl && (
                <div
                  data-testid="present-pathtrace-preview-overlay"
                  style={{
                    position: "absolute",
                    inset: 0,
                    zIndex: 13,
                    pointerEvents: "none",
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "flex-end",
                    padding: "14px",
                  }}
                >
                  <div
                    style={{
                      background: "rgba(15, 23, 42, 0.86)",
                      border: "1px solid rgba(255, 255, 255, 0.24)",
                      borderRadius: "12px",
                      padding: "8px",
                      maxWidth: "240px",
                      color: "#f8fafc",
                      fontSize: "12px",
                    }}
                  >
                    <img
                      src={pathTraceRender.previewDataUrl}
                      alt="Live progressive path-trace sample preview"
                      style={{ width: "100%", borderRadius: "8px", display: "block", marginBottom: "6px" }}
                    />
                    <span>Accumulating {pathTraceRender.completed}/{pathTraceRender.total} GI samples…</span>
                  </div>
                </div>
              )}
              {presentMode && geometryLockDiff.active && geometryLockDiff.overlayUrl && (
                <div
                  data-testid="present-geometry-lock-diff-overlay"
                  role="region"
                  aria-label="Geometry-Lock diff overlay"
                  style={{
                    position: "absolute",
                    inset: 0,
                    zIndex: 14,
                    pointerEvents: "none",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    padding: "14px",
                  }}
                >
                  <img
                    src={geometryLockDiff.overlayUrl}
                    alt="Geometry-Lock edge alignment diff overlay"
                    style={{
                      position: "absolute",
                      inset: 0,
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                      opacity: 0.82,
                      pointerEvents: "none",
                    }}
                  />
                  <div
                    style={{
                      position: "relative",
                      alignSelf: "flex-end",
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: "10px",
                      background: "rgba(15, 23, 42, 0.9)",
                      border: "1px solid rgba(255, 255, 255, 0.28)",
                      borderRadius: "12px",
                      padding: "8px 12px",
                      color: "#f8fafc",
                      fontSize: "12px",
                      pointerEvents: "auto",
                    }}
                  >
                    <strong>
                      Geometry-Lock Diff:{" "}
                      {geometryLockDiff.metrics
                        ? `${Math.round(geometryLockDiff.metrics.edgeMatchRatio * 100)}% aligned (${geometryLockDiff.metrics.matchedEdgeCount}/${geometryLockDiff.metrics.geometryEdgeCount})`
                        : "Ready"}
                    </strong>
                    <span style={{ color: "#86efac" }}>● Locked edge</span>
                    <span style={{ color: "#fcd34d" }}>● Divergence</span>
                    <button
                      type="button"
                      data-testid="present-close-geometry-lock-diff"
                      style={{
                        minHeight: "44px",
                        padding: "6px 12px",
                        borderRadius: "8px",
                        background: "rgba(255, 255, 255, 0.14)",
                        color: "#f8fafc",
                        fontSize: "12px",
                        cursor: "pointer",
                      }}
                      onClick={() => setGeometryLockDiff((prev) => ({ ...prev, active: false }))}
                    >
                      Close diff
                    </button>
                  </div>
                </div>
              )}
              {presentMode && magazinePhotoOverlayOpen && magazinePhotoResult && (
                <div
                  data-testid="present-magazine-photo-overlay"
                  role="region"
                  aria-label="Magazine Photo Render before and after comparison"
                  style={{
                    position: "absolute",
                    inset: 0,
                    zIndex: 15,
                    background: "#0b1116",
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <div style={{ position: "relative", flex: 1, overflow: "hidden" }}>
                    <img
                      src={magazinePhotoResult.beautyUrl}
                      alt="Original live 3D capture"
                      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }}
                    />
                    <img
                      src={magazinePhotoResult.photoUrl}
                      alt="AI Magazine Photo Render illustration"
                      style={{
                        position: "absolute",
                        inset: 0,
                        width: "100%",
                        height: "100%",
                        objectFit: "contain",
                        clipPath: `inset(0 0 0 ${magazinePhotoSplit}%)`,
                      }}
                    />
                    <div
                      aria-hidden="true"
                      style={{
                        position: "absolute",
                        top: 0,
                        bottom: 0,
                        left: `${magazinePhotoSplit}%`,
                        width: "2px",
                        background: "rgba(255, 255, 255, 0.92)",
                        boxShadow: "0 0 12px rgba(0, 0, 0, 0.65)",
                        pointerEvents: "none",
                      }}
                    />
                    <div
                      style={{
                        position: "absolute",
                        top: "14px",
                        left: "14px",
                        right: "14px",
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        pointerEvents: "none",
                      }}
                    >
                      <span style={{ background: "rgba(15, 23, 42, 0.88)", color: "#fff", border: "1px solid rgba(255,255,255,0.22)", borderRadius: "999px", padding: "5px 12px", fontSize: "12px", fontWeight: 600 }}>
                        Live 3D Geometry
                      </span>
                      <span style={{ background: "rgba(15, 23, 42, 0.92)", color: "#a7f3d0", border: "1px solid rgba(110,231,183,0.38)", borderRadius: "999px", padding: "5px 12px", fontSize: "12px", fontWeight: 600 }}>
                        AI Magazine Photo ({magazinePhotoResult.presetLabel}) · Illustration only, not a measurement
                      </span>
                    </div>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: "10px",
                      padding: "10px 14px",
                      background: "rgba(15, 23, 42, 0.95)",
                      borderTop: "1px solid rgba(255, 255, 255, 0.16)",
                      color: "#f8fafc",
                      fontSize: "13px",
                    }}
                  >
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", flex: "1 1 220px" }}>
                      <span>Split</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={magazinePhotoSplit}
                        aria-label="Before and after split slider"
                        data-testid="present-magazine-photo-slider"
                        style={{ flex: 1, minHeight: "44px", accentColor: "#6ee7b7" }}
                        onChange={(e) => setMagazinePhotoSplit(e.currentTarget.valueAsNumber)}
                      />
                      <output style={{ minWidth: "38px", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                        {magazinePhotoSplit}%
                      </output>
                    </label>
                    <button
                      type="button"
                      data-testid="present-magazine-photo-diff"
                      style={{ minHeight: "44px", padding: "6px 12px", borderRadius: "8px", background: "rgba(255,255,255,0.12)", color: "#fff", fontSize: "13px", cursor: "pointer" }}
                      onClick={() => void handleToggleGeometryLockDiff()}
                    >
                      Check Geometry-Lock Diff
                    </button>
                    <button
                      type="button"
                      data-testid="present-magazine-photo-download"
                      style={{ minHeight: "44px", padding: "6px 12px", borderRadius: "8px", background: "rgba(16,185,129,0.28)", border: "1px solid rgba(110,231,183,0.45)", color: "#fff", fontSize: "13px", cursor: "pointer" }}
                      onClick={() => {
                        const a = document.createElement("a");
                        const ext = magazinePhotoResult.mimeType === "image/jpeg" ? "jpg" : magazinePhotoResult.mimeType === "image/webp" ? "webp" : "png";
                        const safeBase = modelTitle.replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase();
                        a.download = `${safeBase}-magazine-photo.${ext}`;
                        a.href = magazinePhotoResult.photoUrl;
                        a.click();
                        setPresentStatus("Downloaded Magazine Photo Render (AI illustration, not a measurement).");
                      }}
                    >
                      Download photo
                    </button>
                    <button
                      type="button"
                      data-testid="present-magazine-photo-close"
                      style={{ minHeight: "44px", padding: "6px 12px", borderRadius: "8px", background: "rgba(255,255,255,0.14)", color: "#fff", fontSize: "13px", cursor: "pointer" }}
                      onClick={() => setMagazinePhotoOverlayOpen(false)}
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}
              {presentMode && navigationMode === "orbit" && (
                <PresentDock
                  fullscreen={studioFullscreen}
                  onToggleFullscreen={() => setStudioFullscreen(value => !value)}
                  onExit={() => { magazinePhotoAbortRef.current?.abort(); setMagazinePhotoOverlayOpen(false); setStudioFullscreen(false); setTiltShift(false); setStreetCompare(false); setGeometryLockDiff((prev) => ({ ...prev, active: false })); setPresentMode(false); }}
                  status={presentStatus}
                  magazinePhoto={{
                    available: magazineAiStatus.available,
                    availabilityMessage: magazineAiStatus.message,
                    rendering: magazinePhotoBusy,
                    busy: Boolean(studioRender || pathTraceRender || recordingVideo || batchExport4k || magazinePhotoBusy),
                    hasResult: Boolean(magazinePhotoResult || (latestAiRender && latestAiRender.projectId === job.id)),
                    overlayOpen: magazinePhotoOverlayOpen,
                    onRender: () => void handleMagazinePhotoRender(),
                    onCancel: () => magazinePhotoAbortRef.current?.abort(),
                    onToggleOverlay: () => {
                      if (!magazinePhotoResult && latestAiRender && latestAiRender.projectId === job.id) {
                        setMagazinePhotoResult({
                          photoUrl: latestAiRender.imageDataUrl,
                          beautyUrl: latestAiRender.imageDataUrl,
                          mimeType: latestAiRender.mimeType,
                          model: latestAiRender.model,
                          presetLabel: getPresentTimePreset(presentTime).label,
                        });
                      }
                      setMagazinePhotoOverlayOpen((v) => !v);
                    },
                  }}
                  pathTrace={{
                    rendering: pathTraceRender ? { completed: pathTraceRender.completed, total: pathTraceRender.total } : null,
                    busy: Boolean(studioRender || pathTraceRender || recordingVideo || batchExport4k || magazinePhotoBusy),
                    onRender32: () => void handlePathTraceRenderStill(32),
                    onRender64: () => void handlePathTraceRenderStill(64),
                    onCancel: () => pathTraceAbortRef.current?.abort(),
                    diffActive: geometryLockDiff.active,
                    diffSummary: geometryLockDiff.metrics
                      ? `${Math.round(geometryLockDiff.metrics.edgeMatchRatio * 100)}%`
                      : null,
                    onToggleDiff: () => void handleToggleGeometryLockDiff(),
                    batchExport: batchExport4k,
                    sceneCount: presentScenes.length,
                    onBatchExport4K: () => void handleBatchExportScenes4K(),
                    onCancelBatchExport4K: () => batchExportAbortRef.current?.abort(),
                  }}
                  streetEffects={{
                    settings: streetSettings,
                    compare: streetCompare,
                    onChange: setStreetSettings,
                    onToggleCompare: () => setStreetCompare((v) => !v),
                    onReset: () => setStreetSettings({ ...STREET_DEFAULTS }),
                  }}
                  panels={{
                    lighting: (
                      <>
                        <div className="present-dock-group" role="group" aria-label="Time of day lighting">
                          {PRESENT_TIME_PRESETS.map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              data-testid={`present-time-${preset.id}`}
                              aria-pressed={presentTime === preset.id}
                              onClick={() => setPresentTime(preset.id)}
                            >
                              <Sun size={16} /> {preset.label} <span>{preset.timeLabel}</span>
                            </button>
                          ))}
                        </div>
                        <div className="present-dock-pair">
                          <button
                            type="button"
                            data-testid="present-toggle-landscape"
                            aria-pressed={presentLandscape}
                            title="Toggle coastal lawn, concrete driveway, eucalyptus canopy trees, and pool (visual context only — excluded from takeoff)"
                            onClick={() => setPresentLandscape((v) => !v)}
                          >
                            <Trees size={16} /> Landscape
                          </button>
                          <button
                            type="button"
                            data-testid="present-toggle-entourage"
                            aria-pressed={presentEntourage}
                            disabled={!presentLandscape}
                            title="Toggle scale figures & driveway vehicle (visual context only — excluded from takeoff)"
                            onClick={() => setPresentEntourage((v) => !v)}
                          >
                            <Users size={16} /> Entourage
                          </button>
                        </div>
                      </>
                    ),
                    materials: (
                      <div className="present-dock-group">
                        <label className="present-dock-select" title="Architectural window glass shader">
                          <span>Glass</span>
                          <select
                            aria-label="Present Mode glass style"
                            data-testid="present-glass-style"
                            value={effectiveGlassStyle(appearance)}
                            onChange={(e) => setAppearance({ ...appearance, glassStyle: e.target.value as GlassStyleId })}
                          >
                            {GLASS_STYLES.map((g) => (
                              <option key={g.id} value={g.id}>{g.shortLabel}</option>
                            ))}
                          </select>
                        </label>
                        <label className="present-dock-select" title="Window & door frame finish">
                          <span>Frame</span>
                          <select
                            aria-label="Present Mode frame finish"
                            data-testid="present-frame-finish"
                            value={effectiveFrameFinish(appearance)}
                            onChange={(e) => setAppearance({ ...appearance, frameFinish: e.target.value as FrameFinishId })}
                          >
                            {FRAME_FINISHES.map((f) => (
                              <option key={f.id} value={f.id}>{f.label}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                    ),
                    scenes: (
                      <>
                        <div className="present-dock-pair">
                          <button type="button" data-testid="present-step-inside" onClick={stepInsideNow}>
                            <Footprints size={16} /> Step inside
                          </button>
                          <button
                            type="button"
                            data-testid="present-tilt-shift"
                            aria-pressed={tiltShift}
                            title="24mm Architectural Tilt-Shift lens — keeps every vertical wall & mullion dead straight"
                            onClick={() => setTiltShift((v) => !v)}
                          >
                            <ScanLine size={16} /> 24mm Tilt-Shift
                          </button>
                        </div>
                        <form
                          className="present-save-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSavePresentScene();
                          }}
                        >
                          <input
                            type="text"
                            data-testid="present-scene-name-input"
                            value={sceneNameDraft}
                            onChange={(e) => setSceneNameDraft(e.target.value)}
                            placeholder="Scene name"
                            aria-label="New camera scene name"
                            maxLength={80}
                          />
                          <button type="submit" data-testid="present-save-scene-btn">
                            <Plus size={16} /> Save scene
                          </button>
                        </form>
                        <div className="present-scene-pills" data-testid="present-scene-list">
                          {presentScenes.length === 0 ? (
                            <span className="present-scene-empty">Save two camera angles to glide between them or record a walkthrough.</span>
                          ) : (
                            presentScenes.map((sc) => (
                              <span key={sc.id} className="present-scene-chip">
                                <button
                                  type="button"
                                  data-testid={`present-scene-btn-${sc.id}`}
                                  aria-pressed={activeSceneId === sc.id}
                                  onClick={() => handleSelectPresentScene(sc)}
                                >
                                  {sc.name}
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete scene ${sc.name}`}
                                  className="present-scene-del"
                                  onClick={() => void handleDeletePresentScene(sc.id)}
                                >
                                  <Trash2 size={12} />
                                </button>
                              </span>
                            ))
                          )}
                        </div>
                      </>
                    ),
                    export: (
                      <div className="present-dock-group">
                        {studioRender ? (
                          <button
                            type="button"
                            data-testid="present-cancel-studio-render"
                            onClick={() => studioRenderAbortRef.current?.abort()}
                          >
                            Cancel render ({studioRender.completed}/{studioRender.total})
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid="present-studio-render"
                            title="Render progressive 16-sample anti-aliased soft-shadow studio still (100% geometry faithful, zero AI)"
                            onClick={() => void handleStudioRenderStill()}
                          >
                            <Aperture size={16} /> Studio Render (16×)
                          </button>
                        )}
                        <button type="button" data-testid="present-export-4k" onClick={handleExportStill4K}>
                          <Camera size={16} /> 4K Still
                        </button>
                        <button
                          type="button"
                          data-testid="present-export-passes"
                          title="Export pixel-aligned Geometry-Lock Passes ZIP (Beauty + Linear Depth + Architectural Edges + Material-ID Mask + 2×2 Contact Sheet)"
                          onClick={handleExportGeometryLockPasses}
                        >
                          <Layers size={16} /> Passes (ZIP)
                        </button>
                        {recordingVideo ? (
                          <button
                            type="button"
                            data-testid="present-cancel-video"
                            onClick={() => videoAbortRef.current?.abort()}
                          >
                            Cancel video ({recordingVideo.progress}%)
                          </button>
                        ) : (
                          <button type="button" data-testid="present-record-video" onClick={() => void handleRecordVideo()}>
                            <Film size={16} /> Record video
                          </button>
                        )}
                        <button type="button" data-testid="present-share-link" onClick={() => void handleCopyShareLink()}>
                          <Share2 size={16} /> Share view
                        </button>
                      </div>
                    ),
                  }}
                />
              )}
              {designed && site.value?.enabled && site.value.mode === "address-map" && site.value.mapSite?.engine === "google-3d-tiles" && (
                <div className="building-google-attribution" data-testid="google-3d-attribution">
                  {api.current?.canvas.dataset.siteGoogleAttribution || "Google Photorealistic 3D Tiles"}
                </div>
              )}
              {walkPicker && <WalkStartDialog model={model} initialFloor={walkPicker.floor ?? options.level} reason={walkPicker.reason} onClose={() => setWalkPicker(null)} onStart={(_floor, point) => navigate("walk", point)} />}
              {pendingPin3d && (
                <PinDropComposerModal
                  surfaceLabel="3D Model"
                  defaultTitle={pendingPin3d.partId ? `Review ${model?.objects.find((o) => o.id === pendingPin3d.partId)?.label ?? pendingPin3d.partId}` : ""}
                  onCancel={() => setPendingPin3d(null)}
                  onSubmit={(data) => {
                    const created = createCollaborationPin(collabPins, {
                      projectId: job.id,
                      surface: "3d-model",
                      position: pendingPin3d.point,
                      ...(pendingPin3d.partId ? { partId: pendingPin3d.partId } : {}),
                      ...data,
                    });
                    const next = [...collabPins, created];
                    setPendingPin3d(null);
                    setSelectedPinId3d(created.id);
                    setPinsDrawerOpen3d(true);
                    void saveProjectPins(job.id, next).then((res) => {
                      if (res.ok) setCollabPins(next);
                      else if (res.error) setError(res.error);
                    });
                  }}
                />
              )}
              {pinsDrawerOpen3d && (
                <CollaborationPinsDrawer
                  projectId={job.id}
                  projectName={job.name || modelTitle}
                  pins={collabPins}
                  selectedPinId={selectedPinId3d}
                  onSelectPin={setSelectedPinId3d}
                  onClose={() => setPinsDrawerOpen3d(false)}
                  onJumpToPin={(pin) => {
                    if (pin.surface === "2d-plan") {
                      useStudio.getState().setPane("sketch");
                      setTimeout(() => emitJumpToPin(pin), 120);
                      return;
                    }
                    emitJumpToPin(pin);
                  }}
                  onSavePins={async (next) => {
                    const res = await saveProjectPins(job.id, next);
                    if (res.ok) setCollabPins(next);
                    else if (res.error) setError(res.error);
                  }}
                />
              )}
              {config.id === "caroline" && (
                <div className="building-svg-export">
                  {svgAvailable ? (
                    <button type="button" onClick={() => void exportSvg()}>
                      <Download size={13} /> SVG /{" "}
                      {options.plan
                        ? options.level === "upper"
                          ? "upper plan"
                          : "ground plan"
                        : "fixed axonometric"}
                    </button>
                  ) : (
                    <span>SVG export preparing</span>
                  )}
                </div>
              )}
              <div className="building-canvas-note">
                <MousePointer2 size={13} /> Drag to orbit · wheel to zoom · right-drag to pan · right-click to walk
              </div>
              <div
                className="building-view-label"
                style={{ color: appearance.wire, background: appearance.background }}
              >
                {options.wireframe
                  ? "X-RAY EDGES / DECORATIVE REPEATS OMITTED"
                  : options.plan
                    ? "ORTHOGRAPHIC PLAN"
                    : "PERSPECTIVE"}
                <span>{model.objects.length} {ready ? "source-linked parts" : "preview parts · source unverified"}</span>
              </div>
              {draftsmanActive && draftsmanStatus && (
                <DraftsmanControlDock
                  status={draftsmanStatus}
                  onPlay={() => api.current?.draftsmanPlay()}
                  onPause={() => api.current?.draftsmanPause()}
                  onReplay={() => api.current?.draftsmanReplay()}
                  onSeek={(p) => api.current?.draftsmanSeek(p)}
                  onSpeed={(s) => api.current?.draftsmanSpeed(s)}
                  onFinish={() => api.current?.draftsmanFinish()}
                  onClose={() => {
                    api.current?.stopDraftsman();
                    setDraftsmanActive(false);
                  }}
                  onToggleTour={() => api.current?.draftsmanToggleOrbit()}
                  onJumpStorey={(st) => api.current?.draftsmanJumpToStorey(st)}
                  onCaptureBlueprint={() => api.current?.draftsmanCaptureBlueprint("architectural-blueprint.png")}
                  exportingBook={exportingBook}
                  onCapturePlanBook={async () => {
                    if (exportingBook || !api.current) return;
                    setExportingBook(true);
                    try { await api.current.draftsmanCapturePlanBook(); }
                    catch (error) { setError(error instanceof Error ? error.message : "Model sheet export failed."); }
                    finally { setExportingBook(false); }
                  }}
                  onPencilScale={(scale) => api.current?.draftsmanSetPencilScale(scale)}
                  onPencilColor={(color) => api.current?.draftsmanSetPencilColor(color)}
                  onDockPositionChange={(pos) => api.current?.draftsmanSetDockPosition(pos)}
                />
              )}
            </>
          ) : (
            <div className="building-empty">
              {model?.sourceSheets.find((s) => s.role.includes("elev"))?.image && (
                <img
                  src={
                    model.sourceSheets.find((s) => s.role.includes("elev"))?.image ??
                    model.sourceSheets[0]?.image
                  }
                  alt={`Original ${config.title} drawing`}
                />
              )}
              <div className="building-empty-content">
                <label className="building-part-picker">
                  Prepared reconstruction
                  <select
                    value={config.id}
                    disabled={loading}
                    onChange={(e) => setChosen(e.target.value)}
                  >
                    {BUILDING_CATALOG.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="building-eyebrow">ONE REAL PLAN. ITS OWN BUILDING.</span>
                <h2>
                  {checking
                    ? "Checking original drawing bytes…"
                    : binary
                      ? "This plan has no prepared 3D reconstruction"
                      : "A real home, traced from its source"}
                </h2>
                <p>
                  {binary && !checking
                    ? `${binary.name} is kept separate from the ${config.title} model. Import the matching original to see this reconstruction.`
                    : sourceUrl
                      ? `Open the ${model?.source.pageCount ?? "original"}-sheet ${config.title} PDF to explore its documented walls, openings, roof and rooms.`
                      : `Attach the matching ${model?.source.pageCount ?? "source"}-sheet PDF to verify this reconstruction against its drawing evidence.`}
                </p>
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "6px" }}>
                  <button
                    type="button"
                    className="building-primary"
                    disabled={!model || !sourceUrl || loading || !hydrated || checking}
                    onClick={() => void openSource()}
                  >
                    {loading ? "Importing and verifying PDF…" : `Open ${config.title} plan in 3D`}
                    <Box size={17} />
                  </button>
                  <button
                    type="button"
                    className="building-preview-cta"
                    disabled={!model || loading}
                    onClick={() => setPreviewMode(true)}
                    title="Inspect 3D wireframe and drafting animation immediately"
                  >
                    <Pencil size={15} />
                    Explore & Draw 3D Model
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        </div>
        {isDisplayable && (
              <div ref={controlDock} className="building-toolbar building-control-dock" role="toolbar" aria-label="Model navigation">
                <div className="building-tool-group" role="group" aria-label="Zoom and standard views">
                  <button type="button" aria-label="Zoom out model" onClick={() => api.current?.zoom(1 / 1.25)}><ZoomOut size={16} /></button>
                  <button type="button" aria-label="Zoom in model" onClick={() => api.current?.zoom(1.25)}><ZoomIn size={16} /></button>
                  <button type="button" onClick={() => api.current?.fit()}><Expand size={15} />Reset model view</button>
                  <button type="button" onClick={() => {
                    const next = { ...options, plan: false };
                    api.current?.options(next); setOptions(next); api.current?.view([0.12, 0.34, -1]);
                  }}>Front</button>
                  <button type="button" onClick={() => {
                    const next = { ...options, plan: false };
                    api.current?.options(next); setOptions(next); api.current?.view([0.12, 0.34, 1]);
                  }}>Rear</button>
                </div>

              </div>
        )}
        </div>
        <aside className="building-inspector" aria-label="Building source evidence">
          <div className="building-inspector-title">
            <span className="building-eyebrow">DRAWING EVIDENCE</span>
            {part && (
              <button
                type="button"
                aria-label="Clear part selection"
                onClick={() => setSelected(null)}
              >
                <X size={15} />
              </button>
            )}
          </div>
          <h2>{part?.label ?? (designed ? "Authored design" : "Every part has a source")}</h2>
          <p className="building-evidence-state">
            {part
              ? `${part.category} · ${part.evidenceState}`
              : designed ? "Inferred geometry. Compare it against the original sheet before relying on it." : "Select geometry to inspect the original sheet."}
          </p>
          {isDisplayable && designed && <DesignMeasureControls state={measureState}
            onStart={() => api.current?.measure.start()} onCancel={() => api.current?.measure.cancel()} onClear={() => api.current?.measure.clear()} />}
          {isDisplayable && (
            <label className="building-part-picker">
              Building part
              <select value={selected ?? ""} onChange={(e) => setSelected(e.target.value || null)}>
                <option value="">Choose a part…</option>
                {model.objects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} · {p.id}
                  </option>
                ))}
              </select>
            </label>
          )}
          {sheet && !designed && (
            <>
              {sheet.image ? (
                <a
                  className="building-source-image"
                  href={sheet.image}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open original source page ${sheet.page}`}
                >
                  <img src={sheet.image} alt={`${sheet.title}, original page ${sheet.page}`} />
                  {ref && (
                    <span
                      className="building-source-region"
                      style={{
                        left: `${(ref.region[0] / sheet.width) * 100}%`,
                        top: `${(ref.region[1] / sheet.height) * 100}%`,
                        width: `${((ref.region[2] - ref.region[0]) / sheet.width) * 100}%`,
                        height: `${((ref.region[3] - ref.region[1]) / sheet.height) * 100}%`,
                      }}
                    />
                  )}
                </a>
              ) : binary?.sha256 === model?.source.sha256 ? (
                <DocumentPreview
                  binary={binary}
                  pageIndex={sheet.page - 1}
                  pageCount={activeDocument?.pageCount}
                  className="building-source-document"
                />
              ) : (
                <p className="building-source-unavailable">Attach the matching source PDF to view this drawing sheet.</p>
              )}
              <div className="building-sheet-label">
                <b>Page {sheet.page}</b>
                <span>{sheet.title}</span>
              </div>
            </>
          )}
          {part && (
            designed ? (
              <section className="building-part-evidence" aria-label="Designed element parameters" data-testid="designed-element-parameters">
                <b>Designed element parameters</b>
                <dl>
                  <dt>Element ID</dt><dd>{part.id}</dd>
                  <dt>Category</dt><dd>{part.category}</dd>
                  <dt>Level</dt><dd>{part.storey ?? part.level ?? "Unassigned"}</dd>
                  <dt>Display material</dt><dd>{part.material}</dd>
                </dl>
                {part.note && <p>{part.note}</p>}
                <p data-testid="designed-scene-inferred">{ref?.note} This is authored design input. There is no source drawing or surveyed evidence for this element.</p>
              </section>
            ) : (
              <section className="building-part-evidence" aria-label="Catalogued source evidence" data-testid="catalog-source-evidence">
                <label>
                  Evidence reference
                  <select
                    value={sourceIndex}
                    onChange={(e) => setSourceIndex(Number(e.target.value))}
                  >
                    {part.sourceRefs.map((r, i) => (
                      <option value={i} key={i}>
                        Page {r.page} · {r.evidenceState}
                      </option>
                    ))}
                  </select>
                </label>
                {ref?.dimension && (
                  <p>
                    <b>
                      {ref.dimension.value} {ref.dimension.unit}
                    </b>
                    <span>Source annotation: {ref.dimension.text}</span>
                  </p>
                )}
                <p>{ref?.note}</p>
                {part.note && <p>{part.note}</p>}
              </section>
            )
          )}
          {part && selectedPartQuoteTrace && (
            <section className="building-part-evidence" aria-label="Linked takeoff and quoted value" data-testid="model-linked-quote-card">
              <b>Linked Takeoff &amp; Quoted Value</b>
              {selectedPartQuoteTrace.lines.length > 0 ? (
                <>
                  <p style={{ margin: "4px 0", fontSize: 13 }}>
                    <strong>{selectedPartQuoteTrace.currency} {selectedPartQuoteTrace.totalExGst.toFixed(2)}</strong> ex GST across {selectedPartQuoteTrace.lines.length} quoted line{selectedPartQuoteTrace.lines.length === 1 ? "" : "s"}
                  </p>
                  <ul style={{ margin: "4px 0 8px", paddingLeft: 16, fontSize: 12 }}>
                    {selectedPartQuoteTrace.lines.slice(0, 5).map((ql) => (
                      <li key={ql.id} style={{ marginBottom: 4 }}>
                        <span>{ql.description} ({ql.quantity} {ql.unit} = {ql.currency} {ql.amount})</span>{" "}
                        <button
                          type="button"
                          className="pill"
                          data-testid="model-open-in-estimate-btn"
                          style={{ padding: "2px 8px", fontSize: 11, marginLeft: 4 }}
                          onClick={() => {
                            emitQuoteTraceToEstimate({ projectId: job.id, lineId: ql.id });
                            useStudio.getState().setPane("cost");
                          }}
                        >
                          Open in Estimate
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p style={{ margin: "4px 0", fontSize: 12 }}>
                  No priced worksheet line linked to this element yet.{" "}
                  <button
                    type="button"
                    className="pill"
                    style={{ padding: "2px 8px", fontSize: 11 }}
                    onClick={() => useStudio.getState().setPane("cost")}
                  >
                    Price in Estimate
                  </button>
                </p>
              )}
            </section>
          )}
          {!designed && model && (() => {
            const scopeNote = untracedScopeNote(model);
            const openingMismatch = openingScheduleReconciliationNote(model.summary);
            const openingMatched = openingScheduleMatchNote(model.summary);
            return (
              <div className="building-trace-disclosures" aria-label="2D plan trace scope and opening reconciliation">
                {scopeNote && (
                  <p className="building-scope-disclosure" role="note" data-testid="source-building-untraced-scope">
                    {scopeNote}
                  </p>
                )}
                {openingMismatch ? (
                  <p className="building-opening-reconciliation" role="alert" data-testid="source-building-opening-reconciliation">
                    {openingMismatch}
                  </p>
                ) : openingMatched ? (
                  <p className="building-opening-reconciliation is-matched" role="status" data-testid="source-building-opening-reconciliation">
                    {openingMatched}
                  </p>
                ) : null}
              </div>
            );
          })()}
          <div className="building-boundary">
            <b>{designed ? 'Authored design · unverified' : 'Curated reconstruction'}</b>
            {model?.source.author && (
              <p>
                {model.source.title}
                <br />
                {model.source.author}
                <br />
                {model.source.licenseUrl ? (
                  <a href={model.source.licenseUrl} target="_blank" rel="noreferrer">
                    {model.source.license}
                  </a>
                ) : (
                  model.source.license
                )}
                <br />
                Adaptation: source drawings reconstructed in 3D.
              </p>
            )}
            <p>
              Preliminary, approximate geometry. Not for construction or verified quantities.
              {config.sample
                ? "Undisclosed interiors are left unpartitioned."
                : "The disclosed floor layouts are reconstructed; source assumptions remain explicit."}
            </p>
            <details>
              <summary>Source and assumptions</summary>
              <p className="building-hash">
                {designed ? 'Design SHA-256' : 'PDF SHA-256'}
                <br />
                {model?.source.sha256}
              </p>
              {model?.assumptions.map((text, i) => (
                <p key={i}>{text}</p>
              ))}
            </details>
          </div>
          {isDisplayable && model && sceneDigest && <ModelReviewControls projectId={job.id}
            identity={{ projectId: job.id, documentId: designed ? "designed" : binary?.documentId ?? config.id,
              sourceSha256: model.source.sha256, sceneId: designed ? "designed" : config.id, sceneSha256: sceneDigest }}
            objectIds={model.objects.map(item => item.id)}
            modelObjects={model.objects.map(item => ({ id: item.id, label: item.label, role: item.category,
              properties: [item.material, item.evidenceState, item.note ?? ""], vertices: item.positions, indices: item.indices }))}
            selectedObjectId={selected} onSelectObject={id => { setSelected(id); api.current?.select(id); }} />}
          {isDisplayable && model && <ModelIntegrityControls meshes={model.objects.map(part => ({ id: part.id, label: part.label, positions: part.positions, indices: part.indices }))}
            units={model.units} isolated={!!integrityIsolationIds}
            onIsolate={isolateIntegrityFinding} onClearIsolation={() => setIntegrityIsolationIds(null)} />}
          {isDisplayable && model && <ModelFederationControls projectId={job.id} currentId={designed ? "designed" : config.id} current={model} />}
          {isDisplayable && model && <ModelMeshTakeoffCard model={model} jurisdiction={standardsJurisdiction} designed={designed} projectId={job.id} />}
          {isDisplayable && model && !designed && (
            <section
              aria-label="On-screen AU/NZ standards reference check"
              data-source-building-standards-gate="true"
              style={{ marginTop: "12px", display: "flex", flexDirection: "column", gap: "8px" }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" }}>
                <b style={{ fontSize: "12px", letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--color-muted, #6b6256)" }}>
                  Standards Reference Check
                </b>
                <div role="group" aria-label="Model standards jurisdiction" style={{ display: "inline-flex", gap: "4px" }}>
                  {(["AU", "NZ"] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      data-building-jurisdiction={code}
                      aria-pressed={standardsJurisdiction === code}
                      onClick={() => setStandardsJurisdiction(code)}
                      style={{
                        padding: "2px 8px",
                        borderRadius: "5px",
                        border: "1px solid var(--color-line, #d4cbb8)",
                        background: standardsJurisdiction === code ? "var(--color-ink, #1c1812)" : "var(--color-card, #ffffff)",
                        color: standardsJurisdiction === code ? "var(--color-context-surface, #faf8f3)" : "var(--color-ink, #1c1812)",
                        fontSize: "12px",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>
              <JevStandardsGateCard
                jurisdiction={standardsJurisdiction}
                auditInput={
                  config.id === "crown-wharf"
                    ? {
                        discipline: "highrise",
                        jurisdiction: standardsJurisdiction,
                        storeys: Math.max(20, model.storeys?.length ?? 28),
                        effectiveHeightM: Math.max(60, Math.round((model.bounds.max[2] - model.bounds.min[2]) * 10) / 10),
                        hasSprinklers: true,
                        hasDualFireStairs: true,
                        spandrelMm: 950,
                        driftDenominator: 560,
                      }
                    : {
                        discipline: "roofs",
                        jurisdiction: standardsJurisdiction,
                        battenProfile: "bluescope-tophat-40mm",
                        battenSpacingMm: 900,
                        eavesOverhangMm: 450,
                        pitchDeg: 22.5,
                        hasTopRidgeBatten: true,
                        hasDiagonalSpeedbrace: true,
                        speedbraceAngleDeg: 38,
                        hasCycloneStrapReturnToStud: true,
                        birdsmouthNotchPct: 31,
                        crestScrewLengthMm: 50,
                        hasAnticonBlanket: true,
                        hasValley: true,
                      }
                }
              />
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
