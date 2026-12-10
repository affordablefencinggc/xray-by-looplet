import { planHighlightFor, type PlanHighlight } from "./planTraceHighlight.ts";
import { traceKindLabel } from "./planTraceVisibility.ts";
import { firstVisible, movedLikeADrag, pickWithAssist } from "./pickAssist.ts";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { levelRecordedCamera, planCameraPose } from "./planCameraPose.ts";
import type { PresentationModel, PresentationPart } from "./sourceModel.ts";
import { FRAMING_ROLE_COLORS, FRAMING_ROLE_LEGEND, framingRoleColor } from "./framingPalette.ts";
import { useSourceModelParts } from "./SourceModelPartsContext.tsx";
import { attachOrbitKeyboard, revealCanvas } from "./orbitKeyboard.ts";
import { BLANK_VIEW_MESSAGE, canvasIsBlank } from "./canvasBlank.ts";
import { clearViewRestore, pendingViewRestore, publishModelView, recordedViewForExport } from "./modelViewSnapshot.ts";
import { withRecordedViewNote } from "./recordedViewPng.ts";
import { TRACE_RESTORE_STALE, traceRestoreAction, traceSceneDigest, traceSceneId, traceViewInput, type TraceBinding, type TraceMode } from "./traceRecord.ts";
import { digestHeldFor, traceDigestKey, type HeldDigest } from "./traceDigestState.ts";
import { componentsModelRevision, componentsRecordBinding } from "./componentsRecord.ts";
import { viewerSectionBounds } from "./viewerSectionBounds.ts";
import { useStudio } from "./store.ts";
import { GLOSSARY } from "./glossary.ts";
import { setMaterialTransparency } from "./materialTransparency.ts";
import { SCALE_NEEDED_MESSAGE } from "./planTraceGate.ts";
import {
  measureModelSegment,
  measurementCalibrationIdentity,
  measurementScaleForModel,
  modelMeshPrecisionMm,
  type MeasurementPoint,
  type ModelMeasurementCalibration,
  type ModelMeasurementResult,
} from "./modelMeasurement.ts";
import { ModelVisibilityControls } from "./ModelVisibilityControls.tsx";
import { collectVisibilityFacets, EMPTY_MODEL_VISIBILITY, visibilityFacet, visibleObjectIds, type ModelVisibility, type VisibilityFacet, type VisibilityObject } from "./modelVisibility.ts";
import { createModelSection, modelSectionPlanes, sectionCapSurfaces, sectionForModelBounds, threeSectionPlanes, type ModelSection } from "./modelSection.ts";
import { ModelSectionControls } from "./ModelSectionControls.tsx";
import { ModelReviewControls } from "./ModelReviewControls.tsx";
import { ModelIntegrityControls } from "./ModelIntegrityControls.tsx";
import type { ModelIntegrityFinding } from "./modelIntegrity.ts";

type Props = {
  model: PresentationModel | null;
  planName: string;
  message?: string | null;
  mode?: "components" | "plan-trace" | "framing";
  modelRevision?: string | number;
  /** When supplied, only these part identities are visible and selectable. */
  visibleNodeIds?: readonly string[];
  /** Plan trace and framing views: open the picked object's source page region on the plan. */
  onShowOnPlan?: (target: PlanHighlight) => void;
  /** The picked object survives the viewer being replaced (for example by the plan view and back). */
  initialSelectedId?: string | null;
  onSelectedChange?: (id: string | null) => void;
  /** The plan trace only: the project, drawing and source this trace belongs to. With it the viewer publishes its camera, so the Render page can record it and put it back. */
  recordBinding?: TraceBinding;
  /** Only a verified printed or locked Takeoff scale can authorize 3D measurement. */
  measurementCalibration?: ModelMeasurementCalibration | null;
  /** Optional scope/reconciliation disclosure displayed beside the 3D viewport on desktop (and below on small viewports). */
  sideDisclosure?: ReactNode;
};

type InstanceGroup = { mesh: THREE.InstancedMesh; edges: THREE.LineSegments; parts: PresentationPart[]; edgePositions: Float32Array; color: string; selectedColor: string };
type DirectMeshGroup = { meshes: THREE.Mesh[]; edges: THREE.LineSegments[]; parts: PresentationPart[]; color: string; selectedColor: string };
type SceneControls = {
  setView: (view: "plan" | "iso") => void;
  fit: () => void;
  setWireframe: (enabled: boolean) => void;
  setSection: (section: ModelSection) => void;
  render: () => void;
  restoreCamera: (camera: { position: readonly number[]; target: readonly number[]; up: readonly number[]; zoom: number; near: number; far: number }) => void;
};

const TYPE_COLOR_TOKENS = ["--color-model-part-one", "--color-model-part-two", "--color-model-part-three"];

/** Interactive, source-bound CAD component view; it does not invent missing parts. */
export function SourceModelViewer({ model, planName, message, mode = "components", modelRevision, visibleNodeIds, onShowOnPlan, initialSelectedId = null, onSelectedChange, recordBinding, measurementCalibration, sideDisclosure }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const { publish: publishSourceModelParts, clear: clearSourceModelParts } = useSourceModelParts();
  const controlsRef = useRef<SceneControls | null>(null);
  const selectedRef = useRef<string | null>(null);
  const visibleNodeIdsRef = useRef<Set<string> | null>(null);
  const groupsRef = useRef<InstanceGroup[]>([]);
  const directGroupsRef = useRef<DirectMeshGroup[]>([]);
  const viewRef = useRef<"plan" | "iso">("iso");
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [integrityIsolationIds, setIntegrityIsolationIds] = useState<Set<string> | null>(null);
  useEffect(() => { onSelectedChange?.(selectedId); }, [selectedId, onSelectedChange]);
  const [view, setView] = useState<"plan" | "iso">("iso");
  const [wireframe, setWireframe] = useState(mode === "plan-trace");
  const wireframeRef = useRef(wireframe);
  const [rendererError, setRendererError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const isPlanTrace = mode === "plan-trace";
  const isFraming = mode === "framing";
  const [visibility, setVisibility] = useState<ModelVisibility>(EMPTY_MODEL_VISIBILITY);
  // A flat or empty model has no section box (viewerSectionBounds.ts), so it never takes the page down.
  const sectionBounds = useMemo(() => viewerSectionBounds(model), [model]);
  const [section, setSection] = useState<ModelSection | null>(null);
  const sectionRef = useRef<ModelSection | null>(section);
  sectionRef.current = section;
  useEffect(() => { if (section) controlsRef.current?.setSection(section); }, [section]);
  // R-08: the plan trace publishes its camera. The scene effect reads these, so a draw always publishes the options on screen.
  const visibilityRef = useRef<ModelVisibility>(visibility);
  visibilityRef.current = visibility;
  const [digestHeld, setDigestHeld] = useState<HeldDigest | null>(null);
  // R-07/R-08: the source-linked components (no recordBinding prop) record under the open CAD drawing, when the model on screen is that drawing's (componentsRecord.ts).
  const projectId = useStudio((s) => s.job.id), activeDocumentId = useStudio((s) => s.job.activeDocumentId), documents = useStudio((s) => s.job.documents);
  const activePlanProjectId = useStudio((s) => s.activePlanProjectId), activePlanBinary = useStudio((s) => s.activePlanBinary);
  const componentsBinding = useMemo(() => mode === "components" ? componentsRecordBinding({ job: { id: projectId, activeDocumentId, documents }, activePlanProjectId, activePlanBinary }, model) : undefined,
    [mode, projectId, activeDocumentId, documents, activePlanProjectId, activePlanBinary, model]);
  const binding = recordBinding ?? componentsBinding;
  const recordRevision = useMemo(() => mode === "components" && model ? componentsModelRevision(model) : modelRevision, [mode, model, modelRevision]);
  const recordRef = useRef<{ binding: TraceBinding | undefined; digest: string | null; mode: TraceMode }>({ binding, digest: null, mode: "plan-trace" });
  const [sceneVersion, setSceneVersion] = useState(0);
  const [restoreNote, setRestoreNote] = useState<string | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [measurementPoints, setMeasurementPoints] = useState<MeasurementPoint[]>([]);
  const [measurementResult, setMeasurementResult] = useState<ModelMeasurementResult | null>(null);
  const [measurementStatus, setMeasurementStatus] = useState<string | null>(null);
  const measurementCalibrationKey = measurementCalibrationIdentity(measurementCalibration);
  const measurementScale = useMemo(
    () => measurementScaleForModel(measurementCalibration, model?.source.units ?? ""),
    [measurementCalibrationKey, model?.source.units],
  );
  const measurementPrecisionMm = useMemo(() => {
    if (!measurementScale || !model) return null;
    const meshes = model.objects.flatMap((part) => part.mesh ? [{ positions: part.mesh.positions }] : []);
    return modelMeshPrecisionMm(meshes, measurementScale.millimetresPerModelUnit);
  }, [measurementScale, model]);
  const measurementStateRef = useRef({
    active: false,
    points: [] as MeasurementPoint[],
    scale: measurementScale,
    accuracyMm: measurementPrecisionMm,
  });
  measurementStateRef.current = {
    active: measuring,
    points: measurementPoints,
    scale: measurementScale,
    accuracyMm: measurementPrecisionMm,
  };
  useEffect(() => {
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !measurementStateRef.current.active) return;
      event.preventDefault();
      setMeasuring(false);
      setMeasurementPoints([]);
      setMeasurementStatus("Measurement cancelled.");
    };
    window.addEventListener("keydown", cancelOnEscape);
    return () => window.removeEventListener("keydown", cancelOnEscape);
  }, []);
  const visibilityObjects = useMemo<VisibilityObject[]>(() => (model?.objects ?? []).map((part) => {
    const facets: VisibilityFacet[] = [];
    const kind = visibilityFacet("kind", part.type, traceKindLabel(part.type));
    if (kind) facets.push(kind);
    const layer = part.source.layer.trim();
    const layerFacet = layer ? visibilityFacet("layer", layer, layer) : null;
    if (layerFacet) facets.push(layerFacet);
    const stage = part.source.attributes.alterationStage;
    if (stage === "before" || stage === "proposed") {
      const phase = visibilityFacet("phase", stage, stage === "before" ? "Before" : "Proposed");
      if (phase) facets.push(phase);
    }
    return { id: part.nodeId, facets };
  }), [model]);
  const visibilityFacets = useMemo(() => collectVisibilityFacets(visibilityObjects), [visibilityObjects]);
  const visibleByVisibility = useMemo(() => visibleObjectIds(visibilityObjects, visibility), [visibilityObjects, visibility]);
  const visibleIdSet = useMemo(() => {
    const allowed = visibleNodeIds === undefined ? null : new Set(visibleNodeIds);
    return new Set([...visibleByVisibility].filter((id) => (!allowed || allowed.has(id)) && (!integrityIsolationIds || integrityIsolationIds.has(id))));
  }, [visibleByVisibility, visibleNodeIds, integrityIsolationIds]);
  visibleNodeIdsRef.current = visibleIdSet;
  const visibleObjects = useMemo(
    () => model?.objects.filter((part) => !visibleIdSet || visibleIdSet.has(part.nodeId)) ?? [],
    [model, visibleIdSet],
  );

  const selectedPart = useMemo(
    () => visibleObjects.find((part) => part.nodeId === selectedId) ?? null,
    [visibleObjects, selectedId],
  );
  const integrityMeshes = useMemo(() => (model?.objects ?? []).flatMap(part => part.mesh ? [{
    id: part.nodeId,
    label: typeof part.source.attributes.sourceLabel === "string" ? part.source.attributes.sourceLabel : part.type,
    positions: part.mesh.positions,
    indices: part.mesh.indices,
  }] : []), [model]);
  const isolateIntegrityFinding = (finding: ModelIntegrityFinding) => {
    const ids = finding.objectIds.filter(id => model?.objects.some(part => part.nodeId === id));
    if (!ids.length) return;
    setIntegrityIsolationIds(new Set(ids));
    setSelectedId(ids[0]!);
  };
  const startMeasurement = () => {
    setMeasurementResult(null);
    setMeasurementPoints([]);
    if (!measurementScale) {
      setMeasuring(false);
      setMeasurementStatus(SCALE_NEEDED_MESSAGE);
      return;
    }
    if (measurementPrecisionMm === null) {
      setMeasuring(false);
      setMeasurementStatus("Measurement is unavailable because this model has no readable mesh coordinates for a precision bound.");
      return;
    }
    setMeasurementStatus("Click two points on visible model surfaces. Coordinates use the model's X/Y plan axes and Z vertical axis.");
    setMeasuring(true);
  };
  const planTarget = useMemo(() => {
    if (!selectedPart || !onShowOnPlan) return null;
    const label = typeof selectedPart.source.attributes.sourceLabel === "string" ? selectedPart.source.attributes.sourceLabel : selectedPart.type;
    return planHighlightFor(selectedPart.source.attributes, label);
  }, [selectedPart, onShowOnPlan]);
  const outlineSummary = useMemo(() => {
    if (!model || (!isPlanTrace && !isFraming)) return null;
    const unitToMm = model.source.units === "m" ? 1000 : model.source.units === "cm" ? 10 : 1;
    const walls = model.objects.filter((part) => part.type === "wall");
    const targetParts = walls.length > 0 ? walls : model.objects;
    if (targetParts.length === 0) return null;
    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    const vPerps: number[] = [];
    const hPerps: number[] = [];
    for (const part of targetParts) {
      const [x0, y0, , x1, y1] = part.box;
      if (x0 < minX) minX = x0;
      if (x1 > maxX) maxX = x1;
      if (y0 < minY) minY = y0;
      if (y1 > maxY) maxY = y1;
      if (part.type === "wall") {
        const dx = Math.abs(x1 - x0);
        const dy = Math.abs(y1 - y0);
        if (dx >= dy) hPerps.push((y0 + y1) / 2);
        else vPerps.push((x0 + x1) / 2);
      }
    }
    if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;
    const calibExtra = measurementCalibration as
      | {
          dimensionCheck?: { agree?: Array<{ axis?: string; sheetMm?: number; statedMm?: number; modelMm?: number }> };
          outlineMetadata?: {
            outlineBasis?: "outside-face" | "centreline";
            outsideSizeMm?: { width: number; depth: number };
            centrelineSizeMm?: { width: number; depth: number };
          };
        }
      | null
      | undefined;
    const dimCheck = calibExtra?.dimensionCheck;
    const agreedW = dimCheck?.agree?.find((e) => e.axis === "width" || e.axis === "x");
    const agreedD = dimCheck?.agree?.find((e) => e.axis === "depth" || e.axis === "y");
    const outsideWidthMm =
      calibExtra?.outlineMetadata?.outsideSizeMm?.width ??
      (typeof agreedW?.modelMm === "number" ? agreedW.modelMm : Math.round((maxX - minX) * unitToMm * 10) / 10);
    const outsideDepthMm =
      calibExtra?.outlineMetadata?.outsideSizeMm?.depth ??
      (typeof agreedD?.modelMm === "number" ? agreedD.modelMm : Math.round((maxY - minY) * unitToMm * 10) / 10);
    const centrelineWidthMm =
      calibExtra?.outlineMetadata?.centrelineSizeMm?.width ??
      (vPerps.length >= 2
        ? Math.round((Math.max(...vPerps) - Math.min(...vPerps)) * unitToMm * 10) / 10
        : outsideWidthMm);
    const centrelineDepthMm =
      calibExtra?.outlineMetadata?.centrelineSizeMm?.depth ??
      (hPerps.length >= 2
        ? Math.round((Math.max(...hPerps) - Math.min(...hPerps)) * unitToMm * 10) / 10
        : outsideDepthMm);
    const comparisons = (dimCheck?.agree ?? [])
      .map((entry) => {
        const statedMm = Number(entry.sheetMm ?? entry.statedMm);
        if (!Number.isFinite(statedMm) || statedMm <= 0) return null;
        const axis = entry.axis === "width" || entry.axis === "x" ? ("width" as const) : ("depth" as const);
        const modelMm =
          typeof entry.modelMm === "number"
            ? entry.modelMm
            : axis === "width"
              ? outsideWidthMm
              : outsideDepthMm;
        const diffMm = Math.round((modelMm - statedMm) * 10) / 10;
        const diffPct = Math.round((Math.abs(diffMm) / statedMm) * 10000) / 100;
        const allowedMm = Math.max(10, statedMm * 0.001);
        return {
          axis,
          statedMm,
          modelMm,
          diffMm,
          diffPct,
          withinTarget: Math.abs(diffMm) <= allowedMm,
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
    return {
      outlineBasis: "outside-face" as const,
      outsideWidthMm,
      outsideDepthMm,
      centrelineWidthMm,
      centrelineDepthMm,
      comparisons,
      withinTarget: comparisons.length > 0 ? comparisons.every((c) => c.withinTarget) : null,
      tolerancesText: "±3.0° axis · 45 mm collinear · 25 mm corner snap · ±10 mm / 0.1% target",
    };
  }, [model, isPlanTrace, isFraming, measurementCalibration]);
  const typeSummary = useMemo(() => {
    if (!model) return "";
    const visibleByType = new Map<string, number>();
    for (const part of visibleObjects) visibleByType.set(part.type, (visibleByType.get(part.type) ?? 0) + 1);
    return [...visibleByType.entries()]
      .filter(([type]) => !isFraming || type.startsWith("frame-"))
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([type, count]) => `${isFraming ? framingPartLabel(type) : type} ${count}`)
      .join(" · ");
  }, [model, visibleObjects, isFraming]);
  const displayPartCount = useMemo(() => {
    if (!model) return 0;
    if (!isFraming) return visibleObjects.length;
    return visibleObjects.filter((part) => part.type.startsWith("frame-")).length;
  }, [model, visibleObjects, isFraming]);
  const searchResults = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    if (!term || !model) return [];
    return visibleObjects.filter((part) =>
      `${part.type} ${part.nodeId} ${part.source.id} ${part.source.layer}`.toLocaleLowerCase().includes(term),
    ).slice(0, 20);
  }, [model, visibleObjects, search]);

  const syncVisibleParts = useCallback(() => {
    const isVisible = (id: string) => !visibleNodeIdsRef.current || visibleNodeIdsRef.current.has(id);
    for (const group of groupsRef.current) {
      const transform = new THREE.Object3D();
      const positions = group.edges.geometry.getAttribute("position").array as Float32Array;
      group.parts.forEach((part, index) => {
        const visible = isVisible(part.nodeId);
        const [x0, y0, z0, x1, y1, z1] = part.box;
        transform.position.set((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2);
        transform.scale.set(visible ? x1 - x0 : 0, visible ? z1 - z0 : 0, visible ? y1 - y0 : 0);
        transform.updateMatrix();
        group.mesh.setMatrixAt(index, transform.matrix);
        const start = index * 72;
        if (visible) positions.set(group.edgePositions.subarray(start, start + 72), start);
        else positions.fill(0, start, start + 72);
      });
      group.mesh.instanceMatrix.needsUpdate = true;
      group.mesh.computeBoundingSphere();
      group.edges.geometry.getAttribute("position").needsUpdate = true;
    }
    for (const group of directGroupsRef.current) {
      group.parts.forEach((part, index) => {
        const visible = isVisible(part.nodeId);
        group.meshes[index]!.visible = visible;
        group.edges[index]!.visible = wireframeRef.current && visible;
      });
    }
    const visibleIds = [
      ...groupsRef.current.flatMap((group) => group.parts.filter((part) => isVisible(part.nodeId)).map((part) => part.nodeId)),
      ...directGroupsRef.current.flatMap((group) => group.parts.filter((part) => isVisible(part.nodeId)).map((part) => part.nodeId)),
    ];
    const canvas = hostRef.current?.querySelector("canvas");
    if (canvas) {
      canvas.dataset.visiblePartCount = String(visibleIds.length);
      canvas.dataset.uniqueVisiblePartCount = String(new Set(visibleIds).size);
      canvas.dataset.visibleObjectIds = JSON.stringify([...new Set(visibleIds)].sort());
    }
    controlsRef.current?.render();
  }, []);

  useEffect(() => {
    syncVisibleParts();
    if (selectedId && visibleIdSet && !visibleIdSet.has(selectedId)) setSelectedId(null);
  }, [visibleIdSet, selectedId, syncVisibleParts]);

  useEffect(() => { selectedRef.current = selectedId; }, [selectedId]);
  useEffect(() => {
    wireframeRef.current = wireframe;
    controlsRef.current?.setWireframe(wireframe);
    controlsRef.current?.render();
  }, [wireframe]);
  useEffect(() => { setWireframe(isPlanTrace); }, [isPlanTrace]);
  // A new model or revision clears the pick and the search, except that a pick handed in when the viewer is first shown is kept (the plan view and back),
  // and the effect running twice for the same model (React development mode) does nothing the second time.
  const seenModelKey = useRef<string | null>(null);
  useEffect(() => {
    const key = `${model?.source.sha256 ?? ""}:${modelRevision ?? ""}`;
    if (seenModelKey.current === key) return;
    const first = seenModelKey.current === null;
    seenModelKey.current = key;
    if (first && initialSelectedId) return;
    setSelectedId(null);
    setSearch("");
    setVisibility(EMPTY_MODEL_VISIBILITY);
    setSection(model && sectionBounds ? createModelSection(sectionBounds) : null);
    setMeasuring(false);
    setMeasurementPoints([]);
    setMeasurementResult(null);
    setMeasurementStatus(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model?.source.sha256, modelRevision, measurementCalibrationKey]);
  useEffect(() => {
    if (model) publishSourceModelParts(model, mode, modelRevision);
    else clearSourceModelParts();
  }, [model, mode, modelRevision, publishSourceModelParts, clearSourceModelParts]);

  // R-08: the same digest means the same trace; the camera is published (and a saved view restored) only against it.
  const traceMode: TraceMode = isFraming ? "framing" : isPlanTrace ? "plan-trace" : "components";
  // The digest is handed on only while it is the digest of what is shown now: in the commit where the mode or revision changes (the framing outcome arrives), the one held is still the previous view's.
  const sceneDigest = digestHeldFor(digestHeld, traceDigestKey(binding?.sourceSha256, recordRevision, traceMode));
  useEffect(() => {
    recordRef.current = { binding, digest: null, mode: traceMode };
    setDigestHeld(null);
    if (!binding || !model) return;
    let live = true;
    const forKey = traceDigestKey(binding.sourceSha256, recordRevision, traceMode);
    void traceSceneDigest(binding.sourceSha256, recordRevision, traceMode).then((digest) => {
      if (!live) return;
      recordRef.current = { binding, digest, mode: traceMode };
      setDigestHeld({ digest, key: forKey });
      controlsRef.current?.render();
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [binding?.projectId, binding?.documentId, binding?.sourceSha256, model, recordRevision, traceMode]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !model || model.objects.length === 0) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: true });
    } catch {
      setRendererError("This browser could not start the interactive 3D view. The source component list and evidence remain available below.");
      return;
    }
    setRendererError(null);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(Math.max(host.clientWidth, 1), Math.max(host.clientHeight, 1));
    renderer.localClippingEnabled = true;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.setAttribute(
      "aria-label",
      isPlanTrace
        ? "Interactive automatic plan trace. Drag to orbit, Ctrl and scroll to zoom, and select an object to inspect its drawing source."
        : isFraming
          ? "Interactive generated wall framing. Drag to orbit, Ctrl and scroll to zoom, and select an individually tagged timber part to inspect its source wall."
          : "Interactive CAD component model. Drag to orbit, scroll to zoom, and select a component to inspect its drawing source.",
    );
    renderer.domElement.setAttribute("role", "application");
    renderer.domElement.dataset.sourceSha256 = model.source.sha256;
    renderer.domElement.dataset.captureTarget = "source-building";
    renderer.domElement.dataset.modelReady = "false";
    renderer.domElement.dataset.frameCount = "0";
    host.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    const initialWireframe = wireframeRef.current;
    scene.background = new THREE.Color(colorToken(host, "--color-model-canvas"));
    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1),
      0.001,
      1e14,
    );
    const center = new THREE.Vector3(
      (model.bounds.min[0] + model.bounds.max[0]) / 2,
      (model.bounds.min[2] + model.bounds.max[2]) / 2,
      -(model.bounds.min[1] + model.bounds.max[1]) / 2,
    );
    const extent = Math.max(
      model.bounds.max[0] - model.bounds.min[0],
      model.bounds.max[1] - model.bounds.min[1],
      model.bounds.max[2] - model.bounds.min[2],
      1,
    );
    const positionCamera = (next: "plan" | "iso") => {
      if (next === "plan") {
        const pose = planCameraPose(center, extent);
        camera.up.set(...pose.up);
        camera.position.set(...pose.position);
      } else {
        camera.up.set(0, 1, 0);
        camera.position.set(center.x + extent * 1.55, center.y + extent * 1.15, center.z + extent * 1.7);
      }
      camera.lookAt(center);
      camera.updateProjectionMatrix();
    };
    // Fit puts the camera back AND the orbit target back on the model: a pan moves the target, and a camera reset that left it behind could not bring a panned-away model back.
    const fit = () => { positionCamera(viewRef.current); orbit.target.copy(center); };

    scene.add(new THREE.HemisphereLight(colorToken(host, "--color-card"), colorToken(host, "--color-muted"), 2.0));
    const key = new THREE.DirectionalLight(colorToken(host, "--color-card"), 3.0);
    key.position.set(center.x + extent, center.y + extent * 2, center.z + extent * 1.5);
    scene.add(key);
    const fill = new THREE.DirectionalLight(colorToken(host, "--color-model-part-two"), 1.2);
    fill.position.set(center.x - extent, center.y + extent * 0.7, center.z - extent);
    scene.add(fill);

    const grid = new THREE.GridHelper(extent * 1.8, 20, colorToken(host, "--color-heading-line"), colorToken(host, "--color-line"));
    grid.position.set(center.x, model.bounds.min[2], center.z);
    scene.add(grid);

    const partsByType = new Map<string, PresentationPart[]>();
    for (const part of model.objects) {
      const parts = partsByType.get(part.type) ?? [];
      parts.push(part);
      partsByType.set(part.type, parts);
    }
    const instanceGroups: InstanceGroup[] = [];
    const directGroups: DirectMeshGroup[] = [];
    const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
    const typeNames = [...partsByType.keys()].sort((left, right) => left.localeCompare(right));
    typeNames.forEach((type, typeIndex) => {
      const parts = partsByType.get(type)!;
      const isFrameMember = isFraming && type.startsWith("frame-");
      const isGhostWall = isFraming && type === "wall";
      const groupColor = isFrameMember
        ? framingPartColor(host, type, typeIndex)
        : isGhostWall
          ? colorToken(host, "--color-model-canvas")
          : colorToken(host, TYPE_COLOR_TOKENS[typeIndex % TYPE_COLOR_TOKENS.length]);
      if (parts.every((part) => part.mesh)) {
        const meshes: THREE.Mesh[] = [], edges: THREE.LineSegments[] = [];
        parts.forEach((part) => {
          const sourceMesh = part.mesh!;
          const positions = new Float32Array(sourceMesh.positions.length);
          for (let offset = 0; offset < sourceMesh.positions.length; offset += 3) {
            positions[offset] = sourceMesh.positions[offset]!;
            positions[offset + 1] = sourceMesh.positions[offset + 2]!;
            positions[offset + 2] = -sourceMesh.positions[offset + 1]!;
          }
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
          geometry.setIndex(sourceMesh.indices);
          geometry.computeVertexNormals();
          geometry.computeBoundingSphere();
          // Keep framing roles legible under the viewer lights. Basic material
          // preserves the role palette for generated timber; imported CAD and
          // traced source geometry retain their shaded architectural material.
          const material = isFrameMember
            ? new THREE.MeshBasicMaterial({
              color: groupColor,
              side: THREE.DoubleSide,
              transparent: initialWireframe,
              opacity: initialWireframe ? 0 : 1,
              colorWrite: !initialWireframe,
              depthWrite: !initialWireframe,
              toneMapped: false,
            })
            : new THREE.MeshStandardMaterial({
              color: isGhostWall ? groupColor : colorToken(host, "--color-card"),
              roughness: 0.78,
              metalness: 0.02,
              side: THREE.DoubleSide,
              transparent: initialWireframe || isGhostWall,
              opacity: initialWireframe ? 0 : isGhostWall ? 0.12 : 1,
              colorWrite: !initialWireframe,
              depthWrite: !initialWireframe && !isGhostWall,
            });
          const mesh = new THREE.Mesh(geometry, material);
          mesh.name = part.type;
          mesh.userData.sourceNodeId = part.nodeId;
          mesh.visible = !visibleNodeIdsRef.current || visibleNodeIdsRef.current.has(part.nodeId);
          scene.add(mesh);
          const edgeGeometry = new THREE.EdgesGeometry(geometry);
          const edge = new THREE.LineSegments(edgeGeometry, new THREE.LineBasicMaterial({ color: groupColor }));
          edge.userData.sourceNodeId = part.nodeId;
          edge.visible = initialWireframe && mesh.visible;
          edge.frustumCulled = false;
          scene.add(edge);
          meshes.push(mesh);
          edges.push(edge);
        });
        directGroups.push({ meshes, edges, parts, color: groupColor, selectedColor: colorToken(host, "--color-action") });
        return;
      }
      const material = new THREE.MeshStandardMaterial({
        color: colorToken(host, "--color-card"),
        roughness: 0.78,
        metalness: 0.02,
        transparent: initialWireframe,
        opacity: initialWireframe ? 0 : 1,
        colorWrite: !initialWireframe,
        depthWrite: !initialWireframe,
      });
      const mesh = new THREE.InstancedMesh(boxGeometry, material, parts.length);
      mesh.name = type;
      const transform = new THREE.Object3D();
      const normalColor = new THREE.Color(groupColor);
      parts.forEach((part, index) => {
        const [x0, y0, z0, x1, y1, z1] = part.box;
        const visible = !visibleNodeIdsRef.current || visibleNodeIdsRef.current.has(part.nodeId);
        transform.position.set((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2);
        transform.scale.set(visible ? x1 - x0 : 0, visible ? z1 - z0 : 0, visible ? y1 - y0 : 0);
        transform.updateMatrix();
        mesh.setMatrixAt(index, transform.matrix);
        mesh.setColorAt(index, part.nodeId === selectedRef.current ? new THREE.Color(colorToken(host, "--color-action")) : normalColor);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      scene.add(mesh);

      const edgePositions: number[] = [], edgeColors: number[] = [];
      const edgePairs = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]] as const;
      parts.forEach(part => {
        const [x0, y0, z0, x1, y1, z1] = part.box;
        const corners = [
          [x0, z0, -y0], [x1, z0, -y0], [x1, z1, -y0], [x0, z1, -y0],
          [x0, z0, -y1], [x1, z0, -y1], [x1, z1, -y1], [x0, z1, -y1],
        ];
        for (const [start, end] of edgePairs) {
          edgePositions.push(...corners[start]!, ...corners[end]!);
          edgeColors.push(normalColor.r, normalColor.g, normalColor.b, normalColor.r, normalColor.g, normalColor.b);
        }
      });
      const edgeGeometry = new THREE.BufferGeometry();
      edgeGeometry.setAttribute("position", new THREE.Float32BufferAttribute(edgePositions, 3));
      edgeGeometry.setAttribute("color", new THREE.Float32BufferAttribute(edgeColors, 3));
      edgeGeometry.computeBoundingSphere();
      const edges = new THREE.LineSegments(edgeGeometry, new THREE.LineBasicMaterial({ vertexColors: true }));
      edges.visible = initialWireframe;
      edges.frustumCulled = false;
      scene.add(edges);
      instanceGroups.push({ mesh, edges, parts, edgePositions: new Float32Array(edgePositions), color: groupColor, selectedColor: colorToken(host, "--color-action") });
    });
    groupsRef.current = instanceGroups;
    directGroupsRef.current = directGroups;

    const orbit = new OrbitControls(camera, renderer.domElement);
    // In the plan trace and framing views the canvas sits inside a scrolling page and fills its width, so a plain wheel would zoom the model instead of
    // scrolling and the person could not scroll past it. There the wheel only zooms with Ctrl (or Cmd, or a trackpad pinch, which arrives as Ctrl+wheel).
    const wheelNeedsCtrl = isPlanTrace || isFraming;
    const guardWheel = (event: WheelEvent) => { if (wheelNeedsCtrl && !event.ctrlKey && !event.metaKey) event.stopImmediatePropagation(); };
    host.addEventListener("wheel", guardWheel, { capture: true, passive: true });
    orbit.target.copy(center);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.075;
    orbit.minDistance = Math.max(extent * 0.04, 0.001);
    orbit.maxDistance = extent * 25;
    positionCamera(viewRef.current);
    orbit.update();

    const setView = (next: "plan" | "iso") => {
      viewRef.current = next;
      positionCamera(next);
      orbit.target.copy(center);
      orbit.update();
    };
    const setWireframeMode = (enabled: boolean) => {
      for (const group of instanceGroups) {
        if (group.mesh.material instanceof THREE.MeshStandardMaterial) {
          setMaterialTransparency(group.mesh.material, enabled);
          group.mesh.material.opacity = enabled ? 0 : 1;
          group.mesh.material.colorWrite = !enabled;
          group.mesh.material.depthWrite = !enabled;
        }
        group.edges.visible = enabled;
      }
      for (const group of directGroups) {
        group.meshes.forEach((mesh, index) => {
          const material = mesh.material as THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
          const isGhostWall = isFraming && group.parts[index]?.type === "wall";
          setMaterialTransparency(material, enabled || isGhostWall);
          material.opacity = enabled ? 0 : isGhostWall ? 0.12 : 1;
          material.colorWrite = !enabled;
          material.depthWrite = !enabled && !isGhostWall;
        });
        for (const [index, edge] of group.edges.entries()) edge.visible = enabled && Boolean(visibleNodeIdsRef.current?.has(group.parts[index]!.nodeId) ?? true);
      }
    };
    const sectionCaps: THREE.Mesh[] = [];
    const clearSectionCaps = () => {
      for (const cap of sectionCaps) {
        scene.remove(cap);
        cap.geometry.dispose();
        const materials = Array.isArray(cap.material) ? cap.material : [cap.material];
        materials.forEach((material) => material.dispose());
      }
      sectionCaps.length = 0;
    };
    let sectionSignature = "";
    const applySections = (next = sectionRef.current ?? (sectionBounds ? createModelSection(sectionBounds) : null)) => {
      if (!next) return;
      const sectionData = modelSectionPlanes(next);
      const clipping = threeSectionPlanes(next);
      const visibleIds = [...(visibleNodeIdsRef.current ?? [])].sort();
      const signature = JSON.stringify([next, visibleIds, wireframeRef.current]);
      if (signature === sectionSignature) return;
      sectionSignature = signature;
      const setPlanes = (material: THREE.Material) => { material.clippingPlanes = clipping; material.needsUpdate = true; };
      for (const group of instanceGroups) {
        for (const material of Array.isArray(group.mesh.material) ? group.mesh.material : [group.mesh.material]) setPlanes(material);
        for (const material of Array.isArray(group.edges.material) ? group.edges.material : [group.edges.material]) setPlanes(material);
      }
      for (const group of directGroups) {
        for (const mesh of group.meshes) for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) setPlanes(material);
        for (const edge of group.edges) for (const material of Array.isArray(edge.material) ? edge.material : [edge.material]) setPlanes(material);
      }
      clearSectionCaps();
      renderer.domElement.dataset.sectionCapCount = "0";
      if (!sectionData.length || wireframeRef.current) return;
      const addCaps = (positions: number[], indices: number[], sourceMaterial: THREE.Material, ownerId: string) => {
        for (const surface of sectionCapSurfaces(positions, indices, sectionData)) {
          const geometry = new THREE.BufferGeometry();
          geometry.setAttribute("position", new THREE.Float32BufferAttribute(surface.positions, 3));
          geometry.setIndex(surface.indices);
          geometry.computeVertexNormals();
          const material = sourceMaterial.clone();
          material.side = THREE.DoubleSide;
          material.clippingPlanes = clipping.filter((_, index) => index !== surface.planeIndex);
          material.needsUpdate = true;
          const cap = new THREE.Mesh(geometry, material);
          cap.userData.sectionCapFor = ownerId;
          cap.frustumCulled = false;
          cap.renderOrder = 1;
          scene.add(cap);
          sectionCaps.push(cap);
        }
      };
      for (const group of directGroups) group.parts.forEach((part, index) => {
        const mesh = group.meshes[index]!;
        if (!mesh.visible) return;
        const position = mesh.geometry.getAttribute("position");
        const positions = Array.from(position.array as ArrayLike<number>);
        const indices = mesh.geometry.index?.array ? Array.from(mesh.geometry.index.array) : Array.from({ length: position.count }, (_, vertex) => vertex);
        const material = Array.isArray(mesh.material) ? mesh.material[0]! : mesh.material;
        addCaps(positions, indices, material, part.nodeId);
      });
      for (const group of instanceGroups) {
        const position = group.mesh.geometry.getAttribute("position");
        const sourcePositions = Array.from(position.array as ArrayLike<number>);
        const indices = group.mesh.geometry.index?.array ? Array.from(group.mesh.geometry.index.array) : Array.from({ length: position.count }, (_, vertex) => vertex);
        const matrix = new THREE.Matrix4();
        group.mesh.updateMatrixWorld(true);
        group.parts.forEach((part, index) => {
          if (!visibleNodeIdsRef.current?.has(part.nodeId)) return;
          group.mesh.getMatrixAt(index, matrix);
          matrix.premultiply(group.mesh.matrixWorld);
          const transformed = sourcePositions.slice();
          const point = new THREE.Vector3();
          for (let offset = 0; offset < transformed.length; offset += 3) {
            point.set(transformed[offset]!, transformed[offset + 1]!, transformed[offset + 2]!).applyMatrix4(matrix);
            transformed[offset] = point.x; transformed[offset + 1] = point.y; transformed[offset + 2] = point.z;
          }
          addCaps(transformed, indices, Array.isArray(group.mesh.material) ? group.mesh.material[0]! : group.mesh.material, part.nodeId);
        });
      }
      renderer.domElement.dataset.sectionCapCount = String(sectionCaps.length);
    };
    let requestDraw: () => void = () => {};
    const setSection = (next: ModelSection) => { sectionRef.current = next; applySections(next); requestDraw(); };
    // The plan trace publishes the camera it is showing, so Record camera on the Render page can keep it (and Restore camera put it back).
    const publishTraceView = () => {
      const record = recordRef.current;
      if (!record.binding || !record.digest) return;
      try {
        publishModelView(traceViewInput({
          binding: record.binding, mode: record.mode, sceneSha256: record.digest, wireframe: wireframeRef.current, roofVisible: !visibilityRef.current.hidden.includes("kind:roof"), plan: viewRef.current === "plan", visibility: visibilityRef.current,
          section: sectionRef.current ?? (sectionBounds ? createModelSection(sectionBounds) : undefined),
          selection: selectedRef.current,
          camera: { position: camera.position.toArray() as [number, number, number], target: orbit.target.toArray() as [number, number, number], up: camera.up.toArray() as [number, number, number], zoom: camera.zoom, near: camera.near, far: camera.far, projectionMatrix: camera.projectionMatrix.toArray() },
        }));
      } catch { /* a view that fails the bounds is simply not offered for recording */ }
    };
    let pendingFrame = 0;
    const draw = () => {
      if (pendingFrame) return;
      pendingFrame = requestAnimationFrame(() => {
        pendingFrame = 0;
        const moving = orbit.update();
        applySections();
        renderer.render(scene, camera);
        renderer.domElement.dataset.frameCount = String(Number(renderer.domElement.dataset.frameCount ?? 0) + 1);
        renderer.domElement.dataset.modelReady = "true";
        publishTraceView();
        if (moving) draw();
      });
    };
    requestDraw = draw;
    orbit.addEventListener("change", draw);
    const restoreCamera: SceneControls["restoreCamera"] = (c) => {
      const level = levelRecordedCamera(c);
      camera.position.fromArray([...level.position]); orbit.target.fromArray([...c.target]); camera.up.fromArray([...level.up]);
      camera.zoom = c.zoom; camera.updateProjectionMatrix(); camera.lookAt(orbit.target); orbit.update(); draw();
    };
    controlsRef.current = { setView, fit, setWireframe: setWireframeMode, setSection, render: draw, restoreCamera };
    setSceneVersion((n) => n + 1);
    // R-14: the canvas takes focus and the orbit, pan, zoom and fit controls work from the keyboard as well as the pointer.
    const detachKeyboard = attachOrbitKeyboard({ canvas: renderer.domElement, camera: () => camera, controls: () => orbit, fit: () => { fit(); orbit.update(); draw(); }, invalidate: draw });
    syncVisibleParts();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    // The id of the nearest VISIBLE part a ray through this client point hits, or null. Hidden parts are passed over: a hidden roof still sits above the walls and openings.
    const meshObjects = [
      ...instanceGroups.map((group) => group.mesh),
      ...directGroups.flatMap((group) => group.meshes),
    ];
    const nodeIdForHit = (hit: THREE.Intersection): string | null => {
      if (hit.instanceId === undefined) {
        const nodeId = hit.object.userData.sourceNodeId;
        return typeof nodeId === "string" ? nodeId : null;
      }
      return instanceGroups.find((entry) => entry.mesh === hit.object)?.parts[hit.instanceId]?.nodeId ?? null;
    };
    const setRay = (clientX: number, clientY: number): boolean => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      pointer.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      return true;
    };
    const partAt = (clientX: number, clientY: number): string | null => {
      if (!setRay(clientX, clientY)) return null;
      const hits = raycaster.intersectObjects(meshObjects, false);
      return firstVisible(hits, nodeIdForHit, (nodeId) => !visibleNodeIdsRef.current || visibleNodeIdsRef.current.has(nodeId));
    };
    const pointAt = (clientX: number, clientY: number): { nodeId: string; point: MeasurementPoint } | null => {
      if (!setRay(clientX, clientY)) return null;
      const hits = raycaster.intersectObjects(meshObjects, false);
      const hit = hits.find((entry) => {
        const nodeId = nodeIdForHit(entry);
        return nodeId !== null && (!visibleNodeIdsRef.current || visibleNodeIdsRef.current.has(nodeId));
      });
      if (!hit) return null;
      const nodeId = nodeIdForHit(hit);
      if (!nodeId) return null;
      // The viewer maps model (X,Y,Z-up) to Three.js (X,Z-up,-Y). Convert the
      // hit back into the model's project coordinates before measuring.
      return { nodeId, point: [hit.point.x, -hit.point.z, hit.point.y] };
    };
    // A click that just misses (an opening is a box about 25 x 8 px) picks the nearest object within a few pixels; a click that hits is never changed.
    // An orbit or pan drag ends with a click on the canvas too: a press that travelled further than a click is not a pick.
    let pressedAt: { x: number; y: number } | null = null;
    const notePress = (event: PointerEvent) => { pressedAt = { x: event.clientX, y: event.clientY }; };
    const selectPart = (event: MouseEvent) => {
      const dragged = movedLikeADrag(pressedAt, { x: event.clientX, y: event.clientY });
      pressedAt = null;
      if (dragged) return;
      const measurement = measurementStateRef.current;
      if (measurement.active) {
        const hit = pointAt(event.clientX, event.clientY);
        if (!hit) {
          setMeasurementStatus("No visible model surface was hit. Click a visible wall, opening or roof face.");
          return;
        }
        setSelectedId(hit.nodeId);
        const points = measurement.points;
        if (points.length === 0) {
          setMeasurementPoints([hit.point]);
          const pointLabel = model.objects.find((part) => part.nodeId === hit.nodeId)?.type ?? "model surface";
          setMeasurementStatus(`First point picked on ${pointLabel} at ${formatPoint(hit.point, measurement.scale?.units ?? "m")}. Pick the second point.`);
          return;
        }
        const scale = measurement.scale;
        const accuracyMm = measurement.accuracyMm;
        const result = scale && accuracyMm !== null
          ? measureModelSegment(points[0]!, hit.point, scale, accuracyMm)
          : null;
        if (!result) {
          setMeasuring(false);
          setMeasurementStatus(SCALE_NEEDED_MESSAGE);
          return;
        }
        setMeasurementPoints([points[0]!, hit.point]);
        setMeasurementResult(result);
        setMeasuring(false);
        setMeasurementStatus("Measurement complete. This describes the displayed mesh only.");
        return;
      }
      const id = pickWithAssist((dx, dy) => partAt(event.clientX + dx, event.clientY + dy));
      if (id) setSelectedId(id);
    };
    renderer.domElement.addEventListener("pointerdown", notePress);
    renderer.domElement.addEventListener("click", selectPart);

    const resize = new ResizeObserver(() => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (width < 1 || height < 1) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      draw();
    });
    resize.observe(host);
    draw();

    return () => {
      if (pendingFrame) cancelAnimationFrame(pendingFrame);
      resize.disconnect();
      orbit.removeEventListener("change", draw);
      detachKeyboard();
      host.removeEventListener("wheel", guardWheel, true);
      renderer.domElement.removeEventListener("pointerdown", notePress);
      renderer.domElement.removeEventListener("click", selectPart);
      orbit.dispose();
      controlsRef.current = null;
      groupsRef.current = [];
      directGroupsRef.current = [];
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.InstancedMesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((entry) => entry.dispose());
        } else if (object instanceof THREE.LineSegments || object instanceof THREE.GridHelper) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((entry) => entry.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [model, mode, isFraming, isPlanTrace, syncVisibleParts]);

  // R-08: a saved view of this drawing's trace is put back once this is the trace it was taken of: options, selection, then the exact camera.
  useEffect(() => {
    const pending = pendingViewRestore(), action = traceRestoreAction(pending, binding, traceMode, sceneDigest);
    if (action === "stale") { clearViewRestore(); setRestoreNote(TRACE_RESTORE_STALE); return; }
    if (action !== "apply" || !pending || !controlsRef.current) return;
    setRestoreNote(null);
    wireframeRef.current = pending.view.wireframe;
    setWireframe(pending.view.wireframe);
    controlsRef.current.setWireframe(pending.view.wireframe);
    const restoredVisibility = pending.visibility ?? EMPTY_MODEL_VISIBILITY;
    setVisibility(restoredVisibility.hidden.length || pending.view.roof ? restoredVisibility : { hidden: ["kind:roof"] });
    const restoredSection = pending.section && sectionBounds ? sectionForModelBounds(pending.section, sectionBounds) : (sectionBounds ? createModelSection(sectionBounds) : null);
    if (restoredSection) { setSection(restoredSection); controlsRef.current.setSection(restoredSection); }
    changeView(pending.view.plan ? "plan" : "iso");
    setSelectedId(pending.selection);
    controlsRef.current.restoreCamera(pending.camera);
    clearViewRestore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneDigest, sceneVersion, binding?.projectId, binding?.documentId, binding?.sourceSha256, traceMode]);

  useEffect(() => {
    for (const group of groupsRef.current) {
      group.parts.forEach((part, index) => {
        const color = part.nodeId === selectedId
          ? new THREE.Color(group.selectedColor)
          : new THREE.Color(group.color);
        group.mesh.setColorAt(index, color);
        const attribute = group.edges.geometry.getAttribute("color");
        const firstVertex = index * 24;
        for (let vertex = firstVertex; vertex < firstVertex + 24; vertex++) attribute.setXYZ(vertex, color.r, color.g, color.b);
      });
      if (group.mesh.instanceColor) group.mesh.instanceColor.needsUpdate = true;
      group.edges.geometry.getAttribute("color").needsUpdate = true;
    }
    for (const group of directGroupsRef.current) {
      group.parts.forEach((part, index) => {
        const color = part.nodeId === selectedId ? group.selectedColor : group.color;
        const material = group.meshes[index]!.material as THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;
        material.color.set(color);
        if (material instanceof THREE.MeshStandardMaterial) material.emissive.set("#000000");
        (group.edges[index]!.material as THREE.LineBasicMaterial).color.set(color);
      });
    }
    selectedRef.current = selectedId;
    controlsRef.current?.render();
  }, [model, selectedId]);

  function changeView(next: "plan" | "iso") {
    viewRef.current = next;
    setView(next);
    controlsRef.current?.setView(next);
  }

  function changeWireframe() {
    setWireframe((current) => !current);
  }

  function exportPng() {
    const canvas = hostRef.current?.querySelector("canvas");
    if (!canvas) return;
    controlsRef.current?.render();
    requestAnimationFrame(() => {
      if (canvasIsBlank(canvas)) { setRendererError(BLANK_VIEW_MESSAGE); return; }
      setRendererError(null);
      const recordedView = recordedViewForExport();
      const exported = recordedView ? withRecordedViewNote(canvas, recordedView.annotation) : canvas;
      if (!exported) { setRendererError("The recorded-view note could not be added to this image export."); return; }
      exported.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${planName.replace(/[^a-z0-9-_]+/gi, "-")}-${recordedView ? "recorded-view" : "source-model"}.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, "image/png");
    });
  }

  if (!model || model.objects.length === 0) {
    return <section className="flex min-h-96 flex-col items-center justify-center rounded-panel border border-line bg-paper p-8 text-center text-ink">
      <p className="kicker">Source model</p>
      <h2 className="mt-3 text-xl font-semibold">No placed CAD components to show</h2>
      <p className="mt-2 max-w-xl text-sm text-muted">
        {message ?? "This drawing contains no source-linked placed components. The model stays empty instead of inventing a building; its sheets and measurements remain available."}
      </p>
    </section>;
  }

  return <section className="flex min-h-96 min-w-0 flex-1 flex-col overflow-hidden rounded-panel border border-line bg-paper text-ink" aria-label={isPlanTrace ? "Automatic plan trace 3D model" : isFraming ? "Generated wall framing 3D model" : "Source-linked 3D model"}>
    <header className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
      <div className="min-w-0 basis-full flex-1 sm:basis-auto">
        <h2 className="kicker">{isPlanTrace ? "Automatic plan trace" : isFraming ? "Generated wall framing" : "Source-linked model"} · {displayPartCount.toLocaleString()} parts</h2>
        <p className="truncate text-xs text-muted" title={typeSummary}>{typeSummary || "No component types"}</p>
      </div>
      <button type="button" className="pill" aria-pressed={view === "iso"} title={GLOSSARY.isometric} onClick={() => changeView("iso")}>Isometric</button>
      <button type="button" className="pill" aria-pressed={view === "plan"} onClick={() => changeView("plan")}>Plan</button>
      <button type="button" className="pill" aria-pressed={wireframe} onClick={changeWireframe}>{wireframe ? "Solid" : "Wireframe"}</button>
      <button type="button" className="pill" onClick={() => { controlsRef.current?.fit(); controlsRef.current?.render(); revealCanvas(hostRef.current?.querySelector("canvas")); }}>Fit</button>
      <button type="button" className="pill" onClick={exportPng} title="Downloads this view; a restored recorded view includes its saved note">PNG</button>
      {isFraming && <ul className="flex basis-full flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[0.7rem]" aria-label="Framing role colour key" data-testid="framing-role-legend">
        {FRAMING_ROLE_LEGEND.map((role) => <li key={role.type} className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="size-2 rounded-full border border-ink/30" style={{ backgroundColor: FRAMING_ROLE_COLORS[role.type] }} aria-hidden="true" />
          <span>{role.label} · {visibleObjects.filter((part) => part.type === role.type).length}</span>
        </li>)}
      </ul>}
    </header>
    <div className={sideDisclosure ? "flex flex-1 flex-col lg:flex-row" : "flex flex-1 flex-col"}>
      <div className="relative min-h-[clamp(20rem,60vh,48rem)] min-w-0 flex-1">
        <div ref={hostRef} className="absolute inset-0" />
        {rendererError && <p role="status" className="absolute inset-x-3 top-3 rounded-panel bg-card/95 p-3 text-sm">{rendererError}</p>}
        {restoreNote && <p role="status" data-testid="trace-restore-stale" className="absolute inset-x-3 top-3 rounded-panel bg-card/95 p-3 text-sm">{restoreNote}</p>}
        <p className="pointer-events-none absolute bottom-2 left-2 rounded-panel bg-card/90 px-2 py-1 text-xs text-muted">Drag to orbit · {isPlanTrace || isFraming ? "Ctrl + scroll to zoom" : "scroll to zoom"} · select a {isPlanTrace ? "traced object" : isFraming ? "framing part" : "part"} to inspect its source</p>
      </div>
      {sideDisclosure && (
        <aside
          className="flex flex-col gap-2.5 border-t border-line bg-card/60 p-3 text-xs lg:w-72 lg:shrink-0 lg:border-l lg:border-t-0"
          aria-label="2D plan trace scope and schedule reconciliation"
          data-testid="trace-side-disclosure"
        >
          {sideDisclosure}
        </aside>
      )}
    </div>
    {/* The two closed rows sit under the model, not over it: over it they cost the model 76 px of its first screen (on 27 Oct it was the first thing on screen; the rows arrived with R-03 and R-04 on 28 Oct). */}
    {model && <ModelVisibilityControls facets={visibilityFacets} value={visibility} onChange={setVisibility} />}
    {model && section && sectionBounds && <ModelSectionControls value={section} bounds={sectionBounds} units={model.source.units} disabled={!controlsRef.current} onChange={(next) => { setSection(next); controlsRef.current?.setSection(next); }} />}
    <footer className="grid gap-2 border-t border-line px-3 py-2.5 text-xs sm:grid-cols-2">
      <div><span className="kicker">Drawing</span><p className="truncate" title={planName}>{planName}</p></div>
      <div><span className="kicker">{isPlanTrace ? "Traced object" : isFraming ? "Generated part" : "Component"}</span><p>{selectedPart ? `${typeof selectedPart.source.attributes.sourceLabel === "string" ? selectedPart.source.attributes.sourceLabel : selectedPart.type} · ${selectedPart.source.layer || "unlayered"} · ${selectedPart.source.id}` : `Select a ${isPlanTrace ? "traced object" : isFraming ? "framing part" : "component"} to inspect its source link.`}</p></div>
      {selectedPart && <p className="text-muted sm:col-span-2">
        {isPlanTrace ? "Wall/opening heights and any estimated roof form or pitch are display assumptions." : isFraming ? "Timber members are inferred from traced walls and saved framing rules; the drawing does not show these parts. This is not an engineered design." : `Height: ${selectedPart.heightTier === "given" ? "supplied by the drawing" : "display assumption"}.`} Geometry is for viewing and does not change takeoff quantities.
      </p>}
      {selectedPart && typeof selectedPart.source.attributes.note === "string" && <p className="text-muted sm:col-span-2">{selectedPart.source.attributes.note}</p>}
      <div className="sm:col-span-2 rounded-panel border border-line bg-card/50 p-2" data-testid="model-measurement">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="pill" data-testid="model-measurement-start" aria-pressed={measuring} onClick={startMeasurement}>
            {measuring ? "Picking measurement points…" : "Measure distance"}
          </button>
          {measuring && <button type="button" className="pill" data-testid="model-measurement-cancel" onClick={() => { setMeasuring(false); setMeasurementPoints([]); setMeasurementStatus("Measurement cancelled."); }}>Cancel measurement</button>}
          {measurementStatus && <p role="status" data-testid="model-measurement-status" className="min-w-0 flex-1">{measurementStatus}</p>}
        </div>
        {measurementResult && <div className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2" data-testid="model-measurement-result" aria-label="Measured distance result">
          <p><strong>Point A</strong> · X/Y/Z {formatPoint(measurementResult.start, measurementResult.units)} {measurementResult.units}</p>
          <p><strong>Point B</strong> · X/Y/Z {formatPoint(measurementResult.end, measurementResult.units)} {measurementResult.units}</p>
          <p><strong>Components</strong> · ΔX {formatCoordinate(measurementResult.components[0], measurementResult.units)} · ΔY {formatCoordinate(measurementResult.components[1], measurementResult.units)} · ΔZ {formatCoordinate(measurementResult.components[2], measurementResult.units)} {measurementResult.units}</p>
          <p><strong>Distance</strong> · {formatCoordinate(measurementResult.distance, measurementResult.units)} {measurementResult.units}</p>
          <p className="sm:col-span-2" data-testid="model-measurement-accuracy">
            <strong>Accuracy basis</strong> · Float32 mesh rounding bound ±{formatAccuracyMm(measurementResult.accuracyMm)} mm. Scale {measurementResult.scaleLabel} from {measurementScaleSourceLabel(measurementResult.scaleSource)} applied ({measurementScale?.mmPerPt.toPrecision(6)} mm/PDF point). {measurementResult.scaleAccuracyEvidence} Source drawing and calibration uncertainty are not included in the mesh bound.
          </p>
        </div>}
      </div>
      {outlineSummary && <div className="sm:col-span-2 rounded-panel border border-line bg-card/50 p-2 text-xs" data-testid="plan-outline-tolerance">
        <p>
          <strong>Outline basis</strong> · Outside face of wall band ({Math.round(outlineSummary.outsideWidthMm)} × {Math.round(outlineSummary.outsideDepthMm)} mm; centreline {Math.round(outlineSummary.centrelineWidthMm)} × {Math.round(outlineSummary.centrelineDepthMm)} mm)
        </p>
        {outlineSummary.comparisons.length > 0 && <p>
          <strong>Measured size difference</strong> · {outlineSummary.comparisons.map((c) => `${c.axis === "width" ? "W" : "D"} ${c.diffMm >= 0 ? "+" : ""}${c.diffMm} mm (${c.diffPct}%) vs sheet ${Math.round(c.statedMm)} mm`).join(" · ")} · {outlineSummary.withinTarget ? "Within ±10 mm / 0.1% target" : "Exceeds ±10 mm / 0.1% target"}
        </p>}
        <p className="text-muted">
          <strong>Tolerance used</strong> · {outlineSummary.tolerancesText}
        </p>
      </div>}
      {planTarget && onShowOnPlan && <div className="sm:col-span-2"><button type="button" className="pill" data-testid="show-on-plan" onClick={() => onShowOnPlan(planTarget)}>Show on the plan · sheet {planTarget.page}</button></div>}
      <div className="sm:col-span-2">
        <label className="flex flex-wrap items-center gap-2">
          <span className="kicker">Find a source {isPlanTrace ? "element" : isFraming ? "framing part" : "component"}</span>
          <input className="min-w-48 flex-1 rounded-panel border border-line bg-field px-2 py-1.5 text-field-ink" type="search" maxLength={120} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Type a type, id, or layer" />
        </label>
        {search.trim().length >= 1 && <div className="mt-2 flex max-h-24 flex-wrap gap-1 overflow-auto" aria-label="Matching source components">
          {searchResults.length > 0 ? searchResults.map((part) => <button key={part.nodeId} type="button" className="pill" aria-pressed={selectedId === part.nodeId} onClick={() => setSelectedId(part.nodeId)}>
            {part.type} · {typeof part.source.attributes.sourceLabel === "string" && part.source.attributes.sourceLabel ? part.source.attributes.sourceLabel : part.source.layer || part.source.id}
          </button>) : <span className="text-muted">No matching source component.</span>}
          {searchResults.length === 20 && <span className="self-center text-muted">Showing up to 20 matches.</span>}
        </div>}
      </div>
      {model && binding && sceneDigest && <ModelReviewControls projectId={binding.projectId}
        identity={{ projectId: binding.projectId, documentId: binding.documentId, sourceSha256: binding.sourceSha256,
          sceneId: traceSceneId(traceMode), sceneSha256: sceneDigest }}
        objectIds={model.objects.map(part => part.nodeId)}
        modelObjects={model.objects.map(part => ({
          id: part.nodeId,
          label: `${part.type} · ${part.source.layer || part.source.id}`,
          role: part.type,
          properties: [part.trade, part.heightTier, part.source.id, part.source.layer, part.box.map(String).join(",")],
          vertices: part.mesh?.positions,
          indices: part.mesh?.indices,
        }))}
        selectedObjectId={selectedId} onSelectObject={id => setSelectedId(id)} />}
      {model && <ModelIntegrityControls meshes={integrityMeshes} units={model.source.units} isolated={!!integrityIsolationIds}
        onIsolate={isolateIntegrityFinding} onClearIsolation={() => setIntegrityIsolationIds(null)} />}
      {message && <p role="status" className="text-muted sm:col-span-2">{message}</p>}
    </footer>
  </section>;
}

function colorToken(element: HTMLElement, name: string): string {
  return getComputedStyle(element).getPropertyValue(name).trim() || "white";
}

function formatPoint(point: MeasurementPoint, units: string): string {
  return point.map((value) => formatCoordinate(value, units)).join(", ");
}

function formatCoordinate(value: number, units: string): string {
  const digits = units === "m" ? 6 : units === "cm" ? 4 : 3;
  return value.toFixed(digits);
}

function formatAccuracyMm(value: number): string {
  if (value > 0 && value < 0.0001) return "<0.0001";
  return value < 0.01 ? value.toFixed(4) : value.toFixed(2);
}

function measurementScaleSourceLabel(source: ModelMeasurementResult["scaleSource"]): string {
  switch (source) {
    case "xray-engine": return "engine-verified printed scale";
    case "takeoff-locked": return "locked Takeoff scale";
    case "calibration": return "verified calibration";
    case "manual-calibration": return "user calibration";
    case "authored-design": return "the authored design's own scale";
  }
}

function framingPartLabel(type: string): string {
  const labels: Record<string, string> = {
    "frame-bottom-plate": "Bottom plates",
    "frame-top-plate": "Top plates",
    "frame-ribbon-plate": "Ribbon plates",
    "frame-noggin": "Staggered noggings",
    "frame-stud": "Studs",
    "frame-corner": "Corner studs",
    "frame-junction": "Junction studs",
    "frame-king": "King studs",
    "frame-jack": "Jack studs",
    "frame-crip_over": "Cripple studs above openings",
    "frame-crip_under": "Cripple studs below windows",
    "frame-sill": "Sill trimmers",
    "frame-lintel": "Lintels",
    "frame-plate": "Legacy plate parts",
  };
  return labels[type] ?? type.replace(/^frame-/, "").replaceAll("_", " ");
}

function framingPartColor(element: HTMLElement, type: string, index: number): string {
  return framingRoleColor(type) ?? colorToken(element, TYPE_COLOR_TOKENS[index % TYPE_COLOR_TOKENS.length]);
}
