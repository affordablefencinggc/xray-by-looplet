import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Upload, Download, Layers, Box, AlertTriangle, CheckCircle2, FileCode2, Eye, FolderOpen, Camera } from "lucide-react";
import {
  UNIVERSAL_ACCEPT_STRING,
  UNIVERSAL_MODEL_FORMATS,
  loadUniversalModelFile,
  type UniversalLoadedModel,
} from "./universalModelLoader.ts";
import { formatIfcImportSummary, ifcToArchitectProject } from "./ifcImport.ts";
import {
  buildIfcProjectMaterials,
  retireBuildingModelMaterials,
  sha256HexFromFile,
  tagArchitectProjectWithIfcSource,
} from "./ifcMaterialBridge.ts";
import {
  checkIfcTakeoffSanity,
  runTakeoffSanityCheck,
  type TakeoffSanityReport,
} from "../takeoffSanityCheck.ts";
import { loadArchitect, saveArchitect } from "../architect/persistence.ts";
import { writeDesignMode } from "../designMode.ts";
import { saveProjectSnapshot } from "../snapshots/snapshotStore.ts";
import { SnapshotsFolderDrawer, useProjectSnapshots } from "../snapshots/SnapshotsFolderPanel.tsx";
import { restoreMaterialDatabase, saveMaterialDatabase } from "../projectMaterialsPersistence.ts";
import { inspectPlanBytes } from "../documents.ts";
import { auditPdfTitleBlocks, type DrawingSetAuditResult } from "../drawingTitleBlockAudit.ts";
import { useStudio } from "../store.ts";

type RenderStyle = "solid" | "xray" | "wireframe";

let pendingUniversalFile: File | null = null;
const UNIVERSAL_FILE_EVENT = "xray:open-universal-model-file";

interface CachedUniversalSession {
  loaded: UniversalLoadedModel;
  notice: string | null;
  sanity: TakeoffSanityReport | null;
  syncedMaterialCount: number;
  retiredMaterialCount: number;
  ifcSourceSha256: string | null;
  style: RenderStyle;
  selectedStorey: string;
  showGround: boolean;
  includeEntourage: boolean;
}

/** #173: Persist loaded 3D/BIM model across tab switches (e.g. Visualise -> Design -> Visualise) per project. */
const universalModelCache = new Map<string, CachedUniversalSession>();

export function getCachedUniversalModel(projectId: string): UniversalLoadedModel | null {
  return universalModelCache.get(projectId)?.loaded ?? null;
}

export function queueUniversalModelFile(file: File): void {
  pendingUniversalFile = file;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(UNIVERSAL_FILE_EVENT, { detail: file }));
  }
}

export function UniversalModelImportPanel() {
  const projectId = useStudio((s) => s.job.id);
  const setPane = useStudio((s) => s.setPane);
  const activePlanBinary = useStudio((s) => s.activePlanBinary);
  const activePlanProjectId = useStudio((s) => s.activePlanProjectId);
  const [pdfAreaAudit, setPdfAreaAudit] = useState<DrawingSetAuditResult | null>(null);

  const initialCache = universalModelCache.get(projectId);
  const [loaded, setLoaded] = useState<UniversalLoadedModel | null>(() => initialCache?.loaded ?? null);
  const [busy, setBusy] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(() => initialCache?.notice ?? null);
  const [sanity, setSanity] = useState<TakeoffSanityReport | null>(() => initialCache?.sanity ?? null);
  const [syncedMaterialCount, setSyncedMaterialCount] = useState<number>(() => initialCache?.syncedMaterialCount ?? 0);
  const [retiredMaterialCount, setRetiredMaterialCount] = useState<number>(() => initialCache?.retiredMaterialCount ?? 0);
  const [ifcSourceSha256, setIfcSourceSha256] = useState<string | null>(() => initialCache?.ifcSourceSha256 ?? null);
  const [style, setStyle] = useState<RenderStyle>(() => initialCache?.style ?? "solid");
  const [selectedStorey, setSelectedStorey] = useState<string>(() => initialCache?.selectedStorey ?? "all");
  const [showGround, setShowGround] = useState<boolean>(() => initialCache?.showGround ?? true);
  const [includeEntourage, setIncludeEntourage] = useState<boolean>(() => initialCache?.includeEntourage ?? false);
  const [selectedPart, setSelectedPart] = useState<{ name: string; category: string; storey?: string; ifcType?: string; globalId?: string } | null>(null);
  const [rvtServerStatus, setRvtServerStatus] = useState<{ apsConfigured: boolean; localRevitAvailable: boolean; reason: string | null } | null>(null);
  const [viewportActive, setViewportActive] = useState(false);
  const [snapshotsOpen, setSnapshotsOpen] = useState(false);
  const [overrideReasonDraft, setOverrideReasonDraft] = useState("");
  const projectSnapshots = useProjectSnapshots(projectId);
  const viewportActiveRef = useRef(viewportActive);
  viewportActiveRef.current = viewportActive;

  // Sync cached model state when switching projects or view toggles (#173)
  useEffect(() => {
    const cached = universalModelCache.get(projectId);
    setLoaded(cached?.loaded ?? null);
    setNotice(cached?.notice ?? null);
    setSanity(cached?.sanity ?? null);
    setSyncedMaterialCount(cached?.syncedMaterialCount ?? 0);
    setRetiredMaterialCount(cached?.retiredMaterialCount ?? 0);
    setIfcSourceSha256(cached?.ifcSourceSha256 ?? null);
    setStyle(cached?.style ?? "solid");
    setSelectedStorey(cached?.selectedStorey ?? "all");
    setShowGround(cached?.showGround ?? true);
    setIncludeEntourage(cached?.includeEntourage ?? false);
    setSelectedPart(null);
    setError(null);
  }, [projectId]);

  useEffect(() => {
    if (!loaded) return;
    universalModelCache.set(projectId, {
      loaded,
      notice,
      sanity,
      syncedMaterialCount,
      retiredMaterialCount,
      ifcSourceSha256,
      style,
      selectedStorey,
      showGround,
      includeEntourage,
    });
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("xray:universal-model-changed", { detail: { projectId } }));
    }
  }, [projectId, loaded, notice, sanity, syncedMaterialCount, retiredMaterialCount, ifcSourceSha256, style, selectedStorey, showGround, includeEntourage]);

  const viewportRef = useRef<HTMLDivElement>(null);
  const lastFileRef = useRef<File | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const modelCenterRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const modelRadiusRef = useRef<number>(10);

  useEffect(() => {
    let cancelled = false;
    if (!loaded?.ifc || !activePlanBinary || activePlanBinary.kind !== "pdf" || activePlanProjectId !== projectId) {
      setPdfAreaAudit(null);
      return;
    }
    void auditPdfTitleBlocks(activePlanBinary.bytes, activePlanBinary.name)
      .then((res) => {
        if (!cancelled) setPdfAreaAudit(res);
      })
      .catch(() => {
        if (!cancelled) setPdfAreaAudit(null);
      });
    return () => {
      cancelled = true;
    };
  }, [loaded?.ifc, activePlanBinary, activePlanProjectId, projectId]);

  const ifcVsPdfCrossCheck = (() => {
    if (!loaded?.ifc || !pdfAreaAudit) return null;
    const pickPrinted = (metricKey: "floor-area" | "deck-area" | "total-building-area") => {
      const vals = pdfAreaAudit.areas
        .filter((a) => a.metricKey === metricKey && a.value > 0)
        .map((a) => a.value);
      return vals.length > 0 ? Math.max(...vals) : null;
    };
    const pdfFloor = pickPrinted("floor-area");
    const pdfDeck = pickPrinted("deck-area");
    const pdfTotal = pickPrinted("total-building-area");
    if (pdfFloor === null && pdfDeck === null && pdfTotal === null) return null;

    const ifcFloor = loaded.ifc.typeQuantities
      .filter((t) => t.ifcClass === "IfcSlab" && /timber|wood|living|habitable|internal\s*floor/i.test(t.typeName))
      .reduce((acc, t) => acc + t.areaM2, 0);
    const ifcDeck = loaded.ifc.typeQuantities
      .filter((t) => t.ifcClass === "IfcSlab" && /deck|verandah|alfresco|patio/i.test(t.typeName))
      .reduce((acc, t) => acc + t.areaM2, 0);

    const rows: Array<{
      label: string;
      ifcM2: number | null;
      pdfM2: number | null;
      diffM2: number | null;
      diffPct: number | null;
      flagged: boolean;
    }> = [];

    const addRow = (label: string, ifcVal: number | null, pdfVal: number | null) => {
      if (ifcVal === null && pdfVal === null) return;
      const diffM2 = ifcVal !== null && pdfVal !== null ? Math.round((ifcVal - pdfVal) * 100) / 100 : null;
      const diffPct = diffM2 !== null && pdfVal && pdfVal > 0 ? Math.round((diffM2 / pdfVal) * 1000) / 10 : null;
      const flagged = diffPct !== null && Math.abs(diffPct) > 5;
      rows.push({
        label,
        ifcM2: ifcVal !== null ? Math.round(ifcVal * 100) / 100 : null,
        pdfM2: pdfVal !== null ? Math.round(pdfVal * 100) / 100 : null,
        diffM2,
        diffPct,
        flagged,
      });
    };

    if (pdfFloor !== null) addRow("Floor area", ifcFloor > 0 ? ifcFloor : null, pdfFloor);
    if (pdfDeck !== null) addRow("Decking area", ifcDeck > 0 ? ifcDeck : null, pdfDeck);
    if (pdfTotal !== null && (ifcFloor > 0 || ifcDeck > 0)) {
      addRow("Floor + deck total", ifcFloor + ifcDeck, pdfTotal);
    }
    if (rows.length === 0) return null;
    return {
      pdfName: activePlanBinary?.name ?? "Active PDF",
      rows,
      hasDiscrepancy: rows.some((r) => r.flagged),
    };
  })();

  useEffect(() => {
    fetch("/api/cad-rvt")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setRvtServerStatus(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (pendingUniversalFile) {
      const f = pendingUniversalFile;
      pendingUniversalFile = null;
      void handleFile(f);
    }
    const onQueued = (ev: Event) => {
      const f = (ev as CustomEvent<File>).detail ?? pendingUniversalFile;
      pendingUniversalFile = null;
      if (f) void handleFile(f);
    };
    window.addEventListener(UNIVERSAL_FILE_EVENT, onQueued);
    return () => window.removeEventListener(UNIVERSAL_FILE_EVENT, onQueued);
  }, []);

  async function openCurrentInDrawings() {
    const file = loaded?.vector2d?.drawingFile ?? lastFileRef.current;
    if (!file) {
      setPane("sheets");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const inspected = await inspectPlanBytes({ name: file.name, bytes, source: "web" });
      await useStudio.getState().importPlan(inspected);
      setPane("sheets");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open this drawing in Drawings.");
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    lastFileRef.current = file;
    setBusy(true);
    setError(null);
    setNotice(null);
    setSanity(null);
    setSyncedMaterialCount(0);
    setRetiredMaterialCount(0);
    setIfcSourceSha256(null);
    setSelectedPart(null);
    setSelectedStorey("all");
    try {
      const result = await loadUniversalModelFile(file);
      setLoaded(result);
      let syncSuffix = "";
      if (result.ifc) {
        const sha256 = await sha256HexFromFile(file);
        setIfcSourceSha256(sha256);
        const report = checkIfcTakeoffSanity(result.ifc);
        setSanity(report);
        if (report.ok) {
          try {
            const activeProjectId = useStudio.getState().job.id;
            const session = await restoreMaterialDatabase(activeProjectId);
            if (!session.blocked && session.value.projectId === activeProjectId) {
              const source = {
                sha256,
                name: file.name,
                pageCount: Math.max(1, result.ifc.storeys.length),
                discipline: "Architectural" as const,
              };
              try {
                const built = buildIfcProjectMaterials(result.ifc, session.value, source);
                const saved = await saveMaterialDatabase(session, built.next);
                if (!saved.error) {
                  const count = built.added + built.updated;
                  setSyncedMaterialCount(count);
                  setRetiredMaterialCount(built.retired);
                  setSanity(built.registerSanity);
                  const retiredNote =
                    built.retired > 0
                      ? ` (replaced ${built.retired} prior building-model line${built.retired === 1 ? "" : "s"})`
                      : "";
                  syncSuffix = ` Synced ${count} assemblies to Takeoff -> Project material takeoff${retiredNote}.`;
                }
              } catch {
                // Whole-register sanity check blocked after syncing against existing register lines.
                const wholeRegisterReport = runTakeoffSanityCheck(session.value);
                if (!wholeRegisterReport.ok) {
                  setSanity(wholeRegisterReport);
                  syncSuffix = ` Sync blocked by whole-register sanity check: ${wholeRegisterReport.summary}`;
                }
              }
            }
          } catch {
            // Non-fatal: 3D viewer and CSV export still work if IndexedDB is unavailable in headless environments
          }
        }
      }
      setNotice(
        result.kind === "rvt-inspection"
          ? `Inspected Autodesk Revit file ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB).`
          : result.kind === "skp-inspection"
            ? `Inspected SketchUp file ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB).`
            : result.kind === "vector-2d-redirect"
              ? result.vector2d?.reason ?? `${file.name} is a drawing, not a 3D model — open it in Drawings.`
              : result.ifc
                ? `${formatIfcImportSummary(result.ifc, file.name)}${syncSuffix}`
                : result.stats.pointCount > 0 && result.stats.meshCount === 0
                  ? `Loaded ${file.name} (${result.stats.formatLabel}): ${result.stats.pointCount.toLocaleString()} points (${result.stats.dimensionsM.width} × ${result.stats.dimensionsM.depth} × ${result.stats.dimensionsM.height} m).`
                  : `Loaded ${file.name} (${result.stats.formatLabel}): ${result.stats.meshCount} meshes, ${result.stats.triangleCount.toLocaleString()} triangles${result.stats.pointCount > 0 ? `, ${result.stats.pointCount.toLocaleString()} points` : ""}.`,
      );
    } catch (err) {
      setLoaded(null);
      setError(err instanceof Error ? err.message : "Could not load this model file.");
    } finally {
      setBusy(false);
    }
  }

  // Mount & render interactive Three.js viewport whenever a 3D scene is loaded
  useEffect(() => {
    const host = viewportRef.current;
    if (!host || !loaded || loaded.kind !== "three-scene" || !loaded.root) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdceaf6); // Clean architectural daylight sky
    scene.fog = new THREE.Fog(0xdceaf6, 120, 420);
    sceneRef.current = scene;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.innerHTML = "";
    host.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const modelGroup = loaded.root.clone(true);
    modelGroupRef.current = modelGroup;
    scene.add(modelGroup);

    // Frame camera around building meshes, point clouds, and CAD linework (never zoomed out by wide site terrain!)
    const buildingBox = new THREE.Box3();
    modelGroup.traverse((obj) => {
      if (
        (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.LineSegments || obj instanceof THREE.Line) &&
        obj.userData?.role !== "terrain" &&
        obj.userData?.role !== "entourage"
      ) {
        buildingBox.expandByObject(obj);
      }
    });
    const box = buildingBox.isEmpty() ? new THREE.Box3().setFromObject(modelGroup) : buildingBox;
    const center = box.isEmpty() ? new THREE.Vector3(0, 0, 0) : box.getCenter(new THREE.Vector3());
    const size = box.isEmpty() ? new THREE.Vector3(10, 10, 10) : box.getSize(new THREE.Vector3());
    const radius = Math.max(1, size.length() * 0.62);
    modelCenterRef.current.copy(center);
    modelRadiusRef.current = radius;

    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x7d7a69, 1.15);
    const sun = new THREE.DirectionalLight(0xfff7e6, 1.65);
    sun.position.set(center.x + radius * 1.4, center.y + radius * 2.1, center.z + radius * 1.2);
    sun.target.position.copy(center);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sd = Math.max(18, radius * 1.8);
    sun.shadow.camera.left = -sd;
    sun.shadow.camera.right = sd;
    sun.shadow.camera.top = sd;
    sun.shadow.camera.bottom = -sd;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = sd * 6;
    sun.shadow.bias = -0.0005;
    const fill = new THREE.DirectionalLight(0xcbe0f5, 0.55);
    fill.position.set(center.x - radius * 1.3, center.y + radius * 0.9, center.z - radius * 1.1);
    scene.add(hemi, sun, sun.target, fill);

    const hasTerrain = Boolean(loaded.ifc?.terrainParts && loaded.ifc.terrainParts.length > 0);
    if (!hasTerrain) {
      const gridSize = Math.max(10, Math.ceil(Math.max(size.x, size.z) * 1.6));
      const grid = new THREE.GridHelper(gridSize, 20, 0xbab19f, 0xd9d1c2);
      grid.position.set(center.x, box.isEmpty() ? 0 : box.min.y - 0.01, center.z);
      scene.add(grid);
    }

    const camera = new THREE.PerspectiveCamera(45, 16 / 9, Math.max(0.01, radius / 1000), Math.max(500, radius * 40));
    camera.position.set(center.x + radius * 1.15, center.y + radius * 0.85, center.z + radius * 1.15);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(center);
    controls.enableDamping = true;
    controls.enableZoom = false;
    controls.update();
    controlsRef.current = controls;

    // Click-to-activate wheel zoom: wheel zooms the 3D model only when viewport is active; otherwise scrolls the page normally.
    const onWheel = (e: WheelEvent) => {
      if (!viewportActiveRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      const offset = camera.position.clone().sub(controls.target);
      const nextLen = Math.min(Math.max(10, modelRadiusRef.current * 14), Math.max(0.25, offset.length() * factor));
      offset.setLength(nextLen);
      camera.position.copy(controls.target).add(offset);
      controls.update();
    };
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    // Raycast click-to-inspect
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(modelGroup.children, true).filter((h) => h.object.visible);
      if (hits.length > 0) {
        const obj = hits[0]!.object;
        setSelectedPart({
          name: obj.name || "Unnamed part",
          category: (obj.userData?.category as string) || "Mesh",
          storey: obj.userData?.storey as string | undefined,
          ifcType: obj.userData?.ifcType as string | undefined,
          globalId: obj.userData?.globalId as string | undefined,
        });
      }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);

    let animId = 0;
    const renderFrame = () => {
      animId = requestAnimationFrame(renderFrame);
      controls.update();
      renderer.render(scene, camera);
    };

    const resize = () => {
      const w = Math.max(280, host.clientWidth);
      const h = Math.max(360, host.clientHeight || 460);
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();
    renderFrame();

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      renderer.domElement.removeEventListener("wheel", onWheel);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      modelGroupRef.current = null;
      controls.dispose();
      renderer.dispose();
    };
  }, [loaded]);

  // Lightweight visual style, storey, terrain ground & entourage visibility updates (avoids cloning 125k+ triangles)
  useEffect(() => {
    const modelGroup = modelGroupRef.current;
    if (!modelGroup) return;
    modelGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const role = obj.userData?.role as "building" | "terrain" | "entourage" | undefined;
        if (role === "terrain") {
          obj.visible = showGround;
        } else if (role === "entourage") {
          obj.visible = includeEntourage;
        } else {
          const storey = obj.userData?.storey as string | undefined;
          obj.visible = selectedStorey === "all" || !storey || storey === selectedStorey;
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if ("wireframe" in mat) (mat as THREE.MeshStandardMaterial).wireframe = style === "wireframe";
          if (style === "xray" && role !== "terrain") {
            mat.transparent = true;
            mat.opacity = 0.28;
            mat.depthWrite = false;
          } else if (role === "entourage") {
            mat.transparent = true;
            mat.opacity = 0.72;
            mat.depthWrite = true;
          } else {
            const isGlass = obj.userData?.category === "Windows" || obj.userData?.category === "Curtain Walls";
            mat.transparent = isGlass;
            mat.opacity = isGlass ? 0.46 : 1;
            mat.depthWrite = !isGlass;
          }
          mat.needsUpdate = true;
        }
      }
    });
  }, [loaded, style, selectedStorey, showGround, includeEntourage]);

  function zoomModelBy(factor: number) {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    setViewportActive(true);
    const offset = cam.position.clone().sub(ctrl.target);
    const nextLen = Math.min(Math.max(10, modelRadiusRef.current * 14), Math.max(0.25, offset.length() * factor));
    offset.setLength(nextLen);
    cam.position.copy(ctrl.target).add(offset);
    ctrl.update();
  }

  function setCameraPreset(preset: "iso" | "plan" | "front" | "side") {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const c = modelCenterRef.current;
    const r = modelRadiusRef.current;
    if (preset === "iso") cam.position.set(c.x + r * 1.15, c.y + r * 0.85, c.z + r * 1.15);
    else if (preset === "plan") cam.position.set(c.x, c.y + r * 2.1, c.z + 0.01);
    else if (preset === "front") cam.position.set(c.x, c.y + r * 0.2, c.z + r * 1.85);
    else cam.position.set(c.x + r * 1.85, c.y + r * 0.2, c.z);
    ctrl.target.copy(c);
    ctrl.update();
  }

  function downloadSnapshot() {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const cam = cameraRef.current;
    if (!renderer || !scene || !cam) return;
    renderer.render(scene, cam);
    const dataUrl = renderer.domElement.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${(loaded?.stats.fileName ?? "xray-model").replace(/\.[^.]+$/, "")}-3d.png`;
    a.click();
  }

  async function saveViewerSnapshotToFolder() {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const cam = cameraRef.current;
    if (!renderer || !scene || !cam) return;
    renderer.render(scene, cam);
    const dataUrl = renderer.domElement.toDataURL("image/png");
    await saveProjectSnapshot({
      projectId,
      title: `${(loaded?.stats.fileName ?? "3D Model").replace(/\.[^.]+$/, "")} · 3D View`,
      source: "bim-3d",
      dataUrl,
    });
    setNotice("Saved 3D/BIM snapshot to Project Snapshots folder.");
  }

  function downloadTakeoffCsv() {
    if (!loaded) return;
    const lines: string[] = [];
    if (loaded.ifc) {
      lines.push("Section,IFC Class,Type / Category,Count,Length (m),Takeoff Area (m2),Volume (m3)");
      for (const c of loaded.ifc.classQuantities) {
        lines.push(`"Class Summary","${c.ifcClass}","${c.category.replace(/"/g, '""')}",${c.count},${c.lengthM.toFixed(2)},${c.areaM2.toFixed(2)},${c.volumeM3.toFixed(2)}`);
      }
      for (const t of loaded.ifc.typeQuantities) {
        lines.push(`"By Type / Assembly","${t.ifcClass}","${t.typeName.replace(/"/g, '""')}",${t.count},${t.lengthM.toFixed(2)},${t.areaM2.toFixed(2)},${t.volumeM3.toFixed(2)}`);
      }
    } else {
      lines.push("Category,Parts,Triangles,Surface Area (m2),Volume (m3)");
      for (const c of loaded.stats.categories) {
        lines.push(`"${c.category.replace(/"/g, '""')}",${c.count},${c.triangles},${c.surfaceAreaM2},${c.volumeM3}`);
      }
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${loaded.stats.fileName.replace(/\.[^.]+$/, "")}-takeoff.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function retireStaleAndResyncIfc() {
    if (!loaded?.ifc || !ifcSourceSha256) return;
    setBusy(true);
    setError(null);
    try {
      const activeProjectId = useStudio.getState().job.id;
      const session = await restoreMaterialDatabase(activeProjectId);
      if (session.blocked || session.value.projectId !== activeProjectId) {
        throw new Error(session.error ?? "Project material register requires recovery before replacing lines.");
      }
      const retired = retireBuildingModelMaterials(session.value);
      const built = buildIfcProjectMaterials(loaded.ifc, retired.next, {
        sha256: ifcSourceSha256,
        name: loaded.stats.fileName,
        pageCount: Math.max(1, loaded.ifc.storeys.length),
        discipline: "Architectural",
      });
      const saved = await saveMaterialDatabase(session, built.next);
      if (saved.error) throw new Error(saved.error);
      const count = built.added + built.updated;
      const totalRetired = retired.retired + built.retired;
      setSyncedMaterialCount(count);
      setRetiredMaterialCount(totalRetired);
      setSanity(built.registerSanity);
      setNotice(
        `Retired ${totalRetired} stale building-model line${totalRetired === 1 ? "" : "s"} and synced ${count} assemblies to Takeoff -> Project material takeoff.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not retire stale lines and re-sync IFC takeoff.");
    } finally {
      setBusy(false);
    }
  }

  async function overrideSanityAndSyncIfc() {
    const reason = overrideReasonDraft.trim();
    if (!loaded?.ifc || !ifcSourceSha256 || reason.length < 8) return;
    setBusy(true);
    setError(null);
    try {
      const activeProjectId = useStudio.getState().job.id;
      const session = await restoreMaterialDatabase(activeProjectId);
      if (session.blocked || session.value.projectId !== activeProjectId) {
        throw new Error(session.error ?? "Project material register requires recovery before syncing.");
      }
      const built = buildIfcProjectMaterials(
        loaded.ifc,
        session.value,
        {
          sha256: ifcSourceSha256,
          name: loaded.stats.fileName,
          pageCount: Math.max(1, loaded.ifc.storeys.length),
          discipline: "Architectural",
        },
        { overrideReason: reason },
      );
      const saved = await saveMaterialDatabase(session, built.next);
      if (saved.error) throw new Error(saved.error);
      const count = built.added + built.updated;
      setSyncedMaterialCount(count);
      setRetiredMaterialCount(built.retired);
      setSanity(built.registerSanity);
      setNotice(`Override recorded ("${reason}") and synced ${count} assemblies to Takeoff -> Project material takeoff.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not apply sanity override.");
    } finally {
      setBusy(false);
    }
  }

  function sendIfcToArchitect() {
    if (!loaded?.ifc) return;
    try {
      const baseProject = ifcToArchitectProject(loaded.ifc, projectId);
      const archProject = ifcSourceSha256
        ? tagArchitectProjectWithIfcSource(baseProject, {
            sha256: ifcSourceSha256,
            fileName: loaded.stats.fileName,
          })
        : baseProject;
      const currentSession = loadArchitect(projectId, window.localStorage);
      const saved = saveArchitect(currentSession, archProject, window.localStorage, true);
      if (saved.error) throw new Error(saved.error);
      const skippedPads = loaded.ifc.parts.filter((p) => p.ifcClass === "IfcSlab (Site Pad)").length;
      const padNote = skippedPads > 0 ? ` · Skipped ${skippedPads} site pad excavation marker${skippedPads === 1 ? "" : "s"}` : "";
      setNotice(
        `Transferred ${archProject.levels.length} levels, ${archProject.walls.length} walls, ${archProject.openings.length} openings${archProject.skylights?.length ? `, ${archProject.skylights.length} skylight` : ""}, ${archProject.columns?.length ?? 0} columns, ${archProject.slabs.length} slabs, and ${archProject.roofs.length} roofs to Architect CAD${padNote}.`,
      );
      // #200: Switch Design directly to Architectural workspace (even when a PDF is loaded) so the imported 3D model is visible with zero extra clicks.
      writeDesignMode(window.localStorage, projectId, "architect");
      setPane("sketch");
      window.dispatchEvent(new CustomEvent("xray:open-architect-workspace"));
      window.setTimeout(() => window.dispatchEvent(new CustomEvent("xray:open-architect-workspace")), 40);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not transfer IFC model to Architect CAD.");
    }
  }

  const groups = ["BIM", "3D CAD & Mesh", "Point Cloud / LiDAR", "GIS & Survey", "2D Vector CAD"] as const;

  return (
    <section
      className={`flex min-h-0 flex-1 flex-col gap-3 rounded-panel border bg-paper p-4 transition ${dragActive ? "border-blue ring-2 ring-blue/30 bg-blue/5" : "border-line"}`}
      data-testid="universal-model-import-panel"
      data-dropzone-native="true"
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
        if (!dragActive) setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        const f = e.dataTransfer.files?.[0];
        if (f && !busy) void handleFile(f);
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="kicker">UNIVERSAL 3D · BIM · CAD · LIDAR IMPORTER (UP TO 500 MB · .IFC / .IFCZIP / .ZIP)</span>
          <h2 className="mt-0.5 text-lg font-semibold">Drop or open any architectural, BIM, 3D mesh, or point-cloud file</h2>
        </div>
        <label className="pill on inline-flex cursor-pointer items-center gap-2" data-testid="universal-model-upload-btn">
          <Upload className="size-4" />
          {busy ? "Reading model…" : "Choose 3D / BIM file"}
          <input
            type="file"
            accept={UNIVERSAL_ACCEPT_STRING}
            disabled={busy}
            className="sr-only"
            data-testid="universal-model-file-input"
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              void handleFile(f);
            }}
          />
        </label>
      </div>

      {/* Prominent visible drag-and-drop zone before a model is loaded (whole panel also accepts drops anytime) */}
      {!loaded && (
        <div
          className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
            dragActive ? "border-blue bg-blue/10" : "border-line bg-cream/35 hover:border-blue/60"
          }`}
          data-testid="universal-model-dropzone"
        >
          <Upload className={`size-8 ${dragActive ? "text-blue" : "text-muted"}`} />
          <p className="text-sm font-semibold text-ink">
            {busy ? "Reading & building 3D model…" : dragActive ? "Release to open 3D / BIM file" : "Drag & drop your 3D, BIM, CAD, LiDAR, or ZIP file here"}
          </p>
          <p className="max-w-xl text-xs text-muted">
            Supports <strong>.ifc</strong>, <strong>.ifczip</strong>, <strong>.zip</strong> (auto-unwraps zipped IFC/3D/SHP), .rvt, .skp, .step, .3dm, .e57, .laz, .glb, .obj, .fbx, .stl, .kml, .shp &amp; GeoTIFF · <strong>Up to 500 MB</strong> · 100% local in browser.
          </p>
          <label className="pill on mt-1 inline-flex cursor-pointer items-center gap-2">
            <Upload className="size-4" />
            {busy ? "Reading model…" : "Or browse from your computer"}
            <input
              type="file"
              accept={UNIVERSAL_ACCEPT_STRING}
              disabled={busy}
              className="sr-only"
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                e.currentTarget.value = "";
                void handleFile(f);
              }}
            />
          </label>
        </div>
      )}

      {notice && (
        <p className="flex items-center gap-2 rounded-lg border border-line bg-cream/60 px-3 py-2 text-xs text-ink" role="status">
          <CheckCircle2 className="size-4 shrink-0 text-emerald-700" />
          {notice}
        </p>
      )}
      {error && (
        <p className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-900" role="alert">
          <AlertTriangle className="size-4 shrink-0" />
          {error}
        </p>
      )}

      {/* Revit (.rvt / .rfa / .rte) Native OLE2 Inspection Card */}
      {loaded?.kind === "rvt-inspection" && loaded.rvt && (
        <div className="grid gap-4 rounded-xl border border-line bg-cream/40 p-4 md:grid-cols-[260px_1fr]" data-testid="rvt-inspection-card">
          <div className="flex flex-col items-center justify-center rounded-lg border border-line bg-paper p-3">
            {loaded.rvt.previewPngDataUrl ? (
              <>
                <img
                  src={loaded.rvt.previewPngDataUrl}
                  alt={`Embedded 3D preview from ${loaded.rvt.fileName}`}
                  width={240}
                  height={224}
                  className="max-h-56 w-full rounded object-contain"
                />
                <span className="mt-2 text-xs text-muted">Embedded RevitPreview4.0 PNG extracted directly from file</span>
              </>
            ) : (
              <div className="py-8 text-center text-xs text-muted">
                <FileCode2 className="mx-auto mb-2 size-8 opacity-60" />
                No embedded PNG preview thumbnail in this {loaded.rvt.fileKind.toUpperCase()} container.
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-sm">{loaded.rvt.fileName}</strong>
              <span className="pill">{loaded.rvt.revitVersion ?? "Autodesk Revit OLE2"}</span>
              <span className="pill">{(loaded.rvt.sizeBytes / (1024 * 1024)).toFixed(2)} MB</span>
            </div>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
              <div><dt className="font-semibold text-muted">OLE2 Container</dt><dd>{loaded.rvt.ole2Version} · {loaded.rvt.streams.length} streams</dd></div>
              <div><dt className="font-semibold text-muted">SHA-256</dt><dd className="font-mono">{loaded.rvt.sha256.slice(0, 20)}…</dd></div>
              {loaded.rvt.revitBuild && <div><dt className="font-semibold text-muted">Revit Build</dt><dd>{loaded.rvt.revitBuild}</dd></div>}
              {loaded.rvt.worksharing && <div><dt className="font-semibold text-muted">Worksharing</dt><dd>{loaded.rvt.worksharing}</dd></div>}
              {loaded.rvt.username && <div><dt className="font-semibold text-muted">Last Saved By</dt><dd>{loaded.rvt.username}</dd></div>}
              {loaded.rvt.centralModelPath && <div className="sm:col-span-2"><dt className="font-semibold text-muted">Central Model Path</dt><dd className="break-all font-mono">{loaded.rvt.centralModelPath}</dd></div>}
            </dl>
            {loaded.rvt.linkedFiles.length > 0 && (
              <div>
                <p className="font-semibold text-muted">Linked External References ({loaded.rvt.linkedFiles.length})</p>
                <ul className="mt-1 list-disc pl-4 font-mono text-xs">
                  {loaded.rvt.linkedFiles.map((l) => <li key={l}>{l}</li>)}
                </ul>
              </div>
            )}
            <div className="rounded-lg border border-amber-300 bg-amber-50/90 p-3 text-amber-950">
              <p className="font-semibold">About proprietary .rvt geometry &amp; instant 3D workflow</p>
              <p className="mt-1">{loaded.rvt.geometryNote}</p>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                {loaded.rvt.exportGuide.map((step) => <li key={step}>{step}</li>)}
              </ul>
              {rvtServerStatus && (
                <p className="mt-2 font-mono text-xs opacity-80">
                  Host converter status: APS {rvtServerStatus.apsConfigured ? "configured" : "not configured"} · Local Revit {rvtServerStatus.localRevitAvailable ? "detected" : "not installed"}.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SketchUp (.skp) Native Binary Inspection Card */}
      {loaded?.kind === "skp-inspection" && loaded.skp && (
        <div className="grid gap-4 rounded-xl border border-line bg-cream/40 p-4 md:grid-cols-[260px_1fr]" data-testid="skp-inspection-card">
          <div className="flex flex-col items-center justify-center rounded-lg border border-line bg-paper p-3">
            {loaded.skp.previewImageDataUrl ? (
              <>
                <img
                  src={loaded.skp.previewImageDataUrl}
                  alt={`Embedded preview from ${loaded.skp.fileName}`}
                  width={240}
                  height={224}
                  className="max-h-56 w-full rounded object-contain"
                />
                <span className="mt-2 text-xs text-muted">Embedded preview thumbnail extracted directly from .skp binary</span>
              </>
            ) : (
              <div className="py-8 text-center text-xs text-muted">
                <FileCode2 className="mx-auto mb-2 size-8 opacity-60" />
                No embedded PNG/JPEG preview thumbnail in this SketchUp file.
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-sm">{loaded.skp.fileName}</strong>
              <span className="pill">{loaded.skp.sketchUpYear ?? "SketchUp Model"}</span>
              {loaded.skp.sketchUpVersion && <span className="pill font-mono">v{loaded.skp.sketchUpVersion}</span>}
              <span className="pill">{(loaded.skp.sizeBytes / (1024 * 1024)).toFixed(2)} MB</span>
            </div>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
              <div><dt className="font-semibold text-muted">Binary Signature</dt><dd>{loaded.skp.validSignature ? "Verified SketchUp UTF-16LE header" : "Unverified / non-standard header"}</dd></div>
              <div><dt className="font-semibold text-muted">SHA-256</dt><dd className="font-mono">{loaded.skp.sha256.slice(0, 20)}…</dd></div>
            </dl>
            <div className="rounded-lg border border-amber-300 bg-amber-50/90 p-3 text-amber-950">
              <p className="font-semibold">Open-format SketchUp workflow (zero Trimble lock-in)</p>
              <p className="mt-1">{loaded.skp.geometryNote}</p>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                {loaded.skp.exportGuide.map((step) => <li key={step}>{step}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* #188: 2D CAD drawing handoff card ("Open in Drawings") */}
      {loaded?.kind === "vector-2d-redirect" && loaded.vector2d && (
        <div
          className="flex flex-col items-start gap-3 rounded-xl border border-line bg-cream/40 p-5 text-xs"
          data-testid="vector-2d-redirect-card"
        >
          <strong className="text-sm">{loaded.vector2d.fileName}</strong>
          <p className="text-xs text-ink">{loaded.vector2d.reason}</p>
          <button
            type="button"
            className="pill on"
            data-testid="universal-open-in-drawings"
            onClick={() => void openCurrentInDrawings()}
            disabled={busy}
          >
            Open in Drawings
          </button>
        </div>
      )}

      {/* Interactive 3D Viewport + Live Takeoff */}
      {loaded?.kind === "three-scene" && (
        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[1fr_320px]">
          <div className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-line bg-paper">
            <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-cream/50 px-3 py-2 text-xs">
              {(["solid", "xray", "wireframe"] as const).map((s) => (
                <button key={s} type="button" className={`pill ${style === s ? "on" : ""}`} onClick={() => setStyle(s)}>
                  {s === "solid" ? "Solid" : s === "xray" ? "X-Ray" : "Wireframe"}
                </button>
              ))}
              <span className="mx-1 h-4 w-px bg-line" />
              {(["iso", "plan", "front", "side"] as const).map((v) => (
                <button key={v} type="button" className="pill" onClick={() => setCameraPreset(v)}>
                  {v.toUpperCase()}
                </button>
              ))}
              {loaded.ifc && loaded.ifc.storeys.length > 0 && (
                <>
                  <span className="mx-1 h-4 w-px bg-line" />
                  <label className="inline-flex items-center gap-1">
                    <Layers className="size-3.5" />
                    <select
                      className="rounded border border-line bg-paper px-2 py-1 text-xs"
                      value={selectedStorey}
                      onChange={(e) => setSelectedStorey(e.target.value)}
                    >
                      <option value="all">All levels ({loaded.ifc.storeys.length})</option>
                      {loaded.ifc.storeys.map((st) => (
                        <option key={st.id} value={st.name}>
                          {st.name} ({st.elevationMm} mm)
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              {loaded.ifc && loaded.ifc.terrainParts.length > 0 && (
                <button
                  type="button"
                  className={`pill ${showGround ? "on" : ""}`}
                  data-testid="ifc-toggle-ground"
                  onClick={() => setShowGround((v) => !v)}
                  title="Show or hide sloping site terrain mesh from the IFC file"
                >
                  Ground {showGround ? "ON" : "OFF"}
                </button>
              )}
              {loaded.ifc && loaded.ifc.entourageParts.length > 0 && (
                <button
                  type="button"
                  className={`pill ${includeEntourage ? "on" : ""}`}
                  data-testid="ifc-toggle-entourage"
                  onClick={() => setIncludeEntourage((v) => !v)}
                  title="Toggle excluded entourage objects (furniture, vehicles, people) visually — always 0 in takeoff quantities"
                >
                  {includeEntourage ? "Hide" : "Include"} entourage ({loaded.ifc.entourageParts.length})
                </button>
              )}
              <div className="ml-auto flex items-center gap-1.5">
                {(loaded.stats.extension === ".dxf" || loaded.stats.extension === ".dwg" || loaded.stats.extension === ".svg") && (
                  <button
                    type="button"
                    className="pill on"
                    onClick={() => void openCurrentInDrawings()}
                    data-testid="universal-open-in-drawings"
                  >
                    Open in Drawings
                  </button>
                )}
                {loaded.ifc && (
                  <>
                    <button
                      type="button"
                      className="pill"
                      onClick={() => setPane("components")}
                      data-testid="ifc-open-in-takeoff"
                      title="Open synced IFC assemblies in Takeoff -> Project material takeoff"
                    >
                      Open in Takeoff{syncedMaterialCount > 0 ? ` (${syncedMaterialCount})` : ""}
                    </button>
                    <button type="button" className="pill on" onClick={sendIfcToArchitect} data-testid="ifc-send-to-architect">
                      Open in Architect CAD
                    </button>
                  </>
                )}
                <button type="button" className="pill" data-testid="universal-zoom-out" aria-label="Zoom out 3D model" onClick={() => zoomModelBy(1.18)}>
                  −
                </button>
                <button type="button" className="pill" data-testid="universal-zoom-in" aria-label="Zoom in 3D model" onClick={() => zoomModelBy(0.84)}>
                  +
                </button>
                <button
                  type="button"
                  className="pill inline-flex items-center gap-1"
                  data-testid="universal-snapshot-btn"
                  title="Save snapshot to the project Snapshots folder"
                  onClick={() => void saveViewerSnapshotToFolder()}
                >
                  <Camera className="size-3.5" /> Snap
                </button>
                <button
                  type="button"
                  className="pill inline-flex items-center gap-1"
                  data-testid="universal-snapshots-folder-btn"
                  onClick={() => setSnapshotsOpen(true)}
                >
                  <FolderOpen className="size-3.5" /> Snapshots ({projectSnapshots.length})
                </button>
                <button type="button" className="pill inline-flex items-center gap-1" onClick={downloadSnapshot}>
                  <Eye className="size-3.5" /> PNG
                </button>
              </div>
            </div>
            <div
              className={`relative min-h-[380px] flex-1 border-2 transition ${viewportActive ? "border-[#3f7a6e] ring-2 ring-[#3f7a6e]/30" : "border-transparent"}`}
              data-viewport-active={viewportActive ? "true" : "false"}
              onPointerDown={() => setViewportActive(true)}
              onPointerLeave={() => setViewportActive(false)}
            >
              <div ref={viewportRef} className="h-full min-h-[380px] w-full" data-testid="universal-3d-canvas" />
              <span className="pointer-events-none absolute bottom-2 left-2 rounded-full border border-line bg-paper/90 px-2.5 py-0.5 text-xs text-ink">
                {viewportActive ? "3D active · scroll zooms" : "Click 3D model to scroll-zoom"}
              </span>
            </div>
            {selectedPart && (
              <div className="flex flex-wrap items-center gap-3 border-t border-line bg-cream/40 px-3 py-1.5 text-xs">
                <strong>Selected:</strong> {selectedPart.name}
                <span className="pill">{selectedPart.category}</span>
                {selectedPart.storey && <span>Level: {selectedPart.storey}</span>}
                {selectedPart.ifcType && <span className="font-mono text-muted">{selectedPart.ifcType}</span>}
                {selectedPart.globalId && <span className="font-mono text-muted">GUID {selectedPart.globalId}</span>}
              </div>
            )}
          </div>

          <aside className="flex flex-col gap-3 overflow-y-auto rounded-xl border border-line bg-cream/30 p-3 text-xs">
            <div className="flex items-center justify-between">
              <strong className="flex items-center gap-1.5 text-sm">
                <Box className="size-4" /> Model Takeoff
              </strong>
              <button type="button" className="pill inline-flex items-center gap-1" onClick={downloadTakeoffCsv}>
                <Download className="size-3.5" /> CSV
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-line bg-paper p-2">
                <div className="text-xs uppercase text-muted">Format</div>
                <div className="font-semibold">{loaded.stats.formatLabel}</div>
              </div>
              <div className="rounded-lg border border-line bg-paper p-2">
                <div className="text-xs uppercase text-muted">Envelope (L×D×H)</div>
                <div className="font-semibold" data-testid="universal-model-dimensions">
                  {loaded.stats.dimensionsM.width} × {loaded.stats.dimensionsM.depth} × {loaded.stats.dimensionsM.height} m
                </div>
                {loaded.stats.siteDimensionsM && (
                  <div className="mt-0.5 text-xs text-muted" data-testid="universal-model-site-dimensions">
                    Site/terrain: {loaded.stats.siteDimensionsM.width} × {loaded.stats.siteDimensionsM.depth} × {loaded.stats.siteDimensionsM.height} m
                  </div>
                )}
              </div>
              {loaded.stats.pointCount > 0 && loaded.stats.meshCount === 0 ? (
                <div className="col-span-2 rounded-lg border border-line bg-paper p-2">
                  <div className="text-xs uppercase text-muted">Scan Points</div>
                  <div className="font-semibold" data-testid="universal-model-point-count">
                    {loaded.stats.pointCount.toLocaleString()} points
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-lg border border-line bg-paper p-2">
                    <div className="text-xs uppercase text-muted">{loaded.ifc ? "Takeoff Area" : "Surface Area"}</div>
                    <div className="font-semibold">{loaded.stats.surfaceAreaM2.toLocaleString()} m²</div>
                  </div>
                  <div className="rounded-lg border border-line bg-paper p-2">
                    <div className="text-xs uppercase text-muted">{loaded.ifc ? "Takeoff Volume" : "Enclosed Volume"}</div>
                    <div className="font-semibold">{loaded.stats.volumeM3.toLocaleString()} m³</div>
                  </div>
                </>
              )}
            </div>
            <p className="text-xs text-muted">
              {loaded.stats.pointCount > 0 && loaded.stats.meshCount === 0
                ? loaded.stats.vertexCount < loaded.stats.pointCount
                  ? `Showing ${loaded.stats.vertexCount.toLocaleString()} of ${loaded.stats.pointCount.toLocaleString()} scan points`
                  : `Drawing all ${loaded.stats.pointCount.toLocaleString()} scan points`
                : `${loaded.stats.meshCount} meshes · ${loaded.stats.triangleCount.toLocaleString()} triangles · ${loaded.stats.vertexCount.toLocaleString()} vertices${loaded.stats.pointCount > 0 ? ` · ${loaded.stats.pointCount.toLocaleString()} scan points` : ""}`}
            </p>
            {sanity && (
              <div
                className={`rounded-lg border px-2.5 py-2 text-xs ${
                  sanity.ok
                    ? "border-emerald-300 bg-emerald-50/80 text-emerald-950"
                    : "border-red-300 bg-red-50 text-red-950"
                }`}
                data-testid="ifc-sanity-badge"
              >
                <div className="font-semibold">
                  {sanity.ok ? "✓ Takeoff sanity check passed" : "✕ Takeoff sanity check blocked"}
                </div>
                <div className="mt-0.5 text-xs">
                  {sanity.summary}
                  {sanity.ok && syncedMaterialCount > 0
                    ? ` · ${syncedMaterialCount} assemblies synced to Takeoff${retiredMaterialCount > 0 ? ` (replaced ${retiredMaterialCount} prior model lines)` : ""}.`
                    : ""}
                </div>
                {!sanity.ok && sanity.blockers.length > 1 && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                    {sanity.blockers.slice(1).map((b, idx) => (
                      <li key={`${b.code}-${idx}`}>{b.message}</li>
                    ))}
                  </ul>
                )}
                {!sanity.ok && loaded.ifc && ifcSourceSha256 && (
                  <div className="mt-2 flex flex-col gap-1.5">
                    <button
                      type="button"
                      className="pill self-start"
                      data-testid="ifc-retire-resync-btn"
                      disabled={busy}
                      onClick={() => void retireStaleAndResyncIfc()}
                    >
                      Retire stale model lines &amp; re-sync
                    </button>
                    <details className="rounded border border-red-200 bg-white/60 p-2 text-xs">
                      <summary className="cursor-pointer font-semibold">Override sanity check with a reason</summary>
                      <div className="mt-1.5 flex flex-col gap-1.5">
                        <input
                          type="text"
                          className="w-full rounded border border-line bg-paper px-2 py-1 text-xs text-ink"
                          placeholder="Reason (min 8 chars, e.g. 12-storey concrete transfer slab)"
                          value={overrideReasonDraft}
                          data-testid="ifc-sanity-override-input"
                          onChange={(e) => setOverrideReasonDraft(e.target.value)}
                        />
                        <button
                          type="button"
                          className="pill self-start"
                          data-testid="ifc-sanity-override-btn"
                          disabled={busy || overrideReasonDraft.trim().length < 8}
                          onClick={() => void overrideSanityAndSyncIfc()}
                        >
                          Record override &amp; sync
                        </button>
                      </div>
                    </details>
                  </div>
                )}
              </div>
            )}
            {ifcVsPdfCrossCheck && (
              <div
                className={`rounded-lg border px-2.5 py-2 text-xs ${
                  ifcVsPdfCrossCheck.hasDiscrepancy
                    ? "border-amber-400 bg-amber-50/90 text-amber-950"
                    : "border-line bg-paper text-ink"
                }`}
                data-testid="ifc-vs-pdf-area-crosscheck"
              >
                <div className="font-semibold">
                  {ifcVsPdfCrossCheck.hasDiscrepancy
                    ? "⚠ IFC vs PDF printed area discrepancy flagged"
                    : "IFC vs PDF printed area cross-check"}
                </div>
                <ul className="mt-1 space-y-0.5">
                  {ifcVsPdfCrossCheck.rows.map((row) => (
                    <li key={row.label}>
                      <strong>{row.label}:</strong>{" "}
                      {row.ifcM2 !== null ? `IFC ${row.ifcM2} m²` : "IFC n/a"} vs{" "}
                      {row.pdfM2 !== null ? `PDF printed ${row.pdfM2} m²` : "PDF n/a"}
                      {row.diffM2 !== null && row.diffPct !== null ? (
                        <>
                          {" "}
                          ({row.diffM2 >= 0 ? "+" : ""}
                          {row.diffM2} m², {row.diffPct >= 0 ? "+" : ""}
                          {row.diffPct}%{row.flagged ? " — review before quoting" : ""})
                        </>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {ifcVsPdfCrossCheck.hasDiscrepancy && (
                  <p className="mt-1 text-xs">
                    Both figures are kept visible from {ifcVsPdfCrossCheck.pdfName} and this IFC — confirm which governs instead of picking one silently.
                  </p>
                )}
              </div>
            )}
            {loaded.ifc && (
              <div className="rounded-lg border border-line bg-paper p-2.5 text-xs" data-testid="ifc-element-summary">
                <div className="mb-1 font-semibold">
                  Levels ({loaded.ifc.elementCounts.levels}) &amp; Building Element Counts
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="pill">{loaded.ifc.elementCounts.levels} levels</span>
                  <span className="pill">{loaded.ifc.elementCounts.walls} walls</span>
                  <span className="pill">{loaded.ifc.elementCounts.doors} doors</span>
                  <span className="pill">{loaded.ifc.elementCounts.windows} windows</span>
                  <span className="pill">{loaded.ifc.elementCounts.slabs} slabs</span>
                  <span className="pill">{loaded.ifc.elementCounts.roofs} roofs</span>
                  {loaded.ifc.elementCounts.columns > 0 && <span className="pill">{loaded.ifc.elementCounts.columns} posts/cols</span>}
                  {loaded.ifc.elementCounts.footings > 0 && <span className="pill">{loaded.ifc.elementCounts.footings} footings</span>}
                  {loaded.ifc.elementCounts.railings > 0 && <span className="pill">{loaded.ifc.elementCounts.railings} railings</span>}
                </div>
                <p className="mt-1.5 text-xs text-muted" data-testid="ifc-non-building-excluded">
                  Takeoff excludes non-building objects: <strong>0 furniture</strong> in quantities
                  {loaded.ifc.excludedNonBuilding.total > 0
                    ? ` (${loaded.ifc.excludedNonBuilding.furnitureCount} furniture, ${loaded.ifc.excludedNonBuilding.proxyAndOtherCount} proxy/other excluded)`
                    : ""}.
                </p>
              </div>
            )}
            {loaded.stats.categories.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-line bg-paper">
                <table className="w-full text-left text-xs" data-testid="ifc-quantities-table">
                  <thead className="border-b border-line bg-cream/50">
                    <tr>
                      <th className="px-2 py-1.5">Class / Category</th>
                      <th className="px-2 py-1.5 text-right">Qty</th>
                      {loaded.ifc && <th className="px-2 py-1.5 text-right">Len m</th>}
                      <th className="px-2 py-1.5 text-right">Area m²</th>
                      <th className="px-2 py-1.5 text-right">Vol m³</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loaded.stats.categories.map((cat) => (
                      <tr key={cat.ifcClass ?? cat.category} className="border-b border-line/50 last:border-0">
                        <td className="px-2 py-1 font-medium">
                          {cat.category}
                          {cat.ifcClass && <span className="ml-1 font-mono text-xs text-muted">({cat.ifcClass})</span>}
                        </td>
                        <td className="px-2 py-1 text-right">{cat.count}</td>
                        {loaded.ifc && <td className="px-2 py-1 text-right">{(cat.lengthM ?? 0) > 0 ? (cat.lengthM ?? 0).toFixed(2) : "—"}</td>}
                        <td className="px-2 py-1 text-right">{(cat.areaM2 ?? cat.surfaceAreaM2).toFixed(2)}</td>
                        <td className="px-2 py-1 text-right">{cat.volumeM3.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {loaded.ifc && loaded.ifc.typeQuantities.length > 0 && (
              <details open className="rounded-lg border border-line bg-paper" data-testid="ifc-type-breakdown">
                <summary className="cursor-pointer border-b border-line bg-cream/50 px-2.5 py-1.5 text-xs font-semibold">
                  Breakdown by Type / Assembly ({loaded.ifc.typeQuantities.length})
                </summary>
                <div className="max-h-64 overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 border-b border-line bg-cream/90">
                      <tr>
                        <th className="px-2 py-1">Type / Assembly</th>
                        <th className="px-1.5 py-1 text-right">Qty</th>
                        <th className="px-1.5 py-1 text-right">Len m</th>
                        <th className="px-1.5 py-1 text-right">Area m²</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loaded.ifc.typeQuantities.map((t) => (
                        <tr key={`${t.ifcClass}::${t.typeName}`} className="border-b border-line/50 last:border-0">
                          <td className="max-w-[140px] truncate px-2 py-1" title={`${t.typeName} (${t.ifcClass})`}>
                            {t.typeName}
                          </td>
                          <td className="px-1.5 py-1 text-right">{t.count}</td>
                          <td className="px-1.5 py-1 text-right">{t.lengthM > 0 ? t.lengthM.toFixed(2) : "—"}</td>
                          <td className="px-1.5 py-1 text-right">{t.areaM2 > 0 ? t.areaM2.toFixed(2) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
            {loaded.stats.warnings.length > 0 && (
              <ul className="list-disc space-y-1 pl-4 text-xs text-muted">
                {loaded.stats.warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            )}
          </aside>
        </div>
      )}

      {/* Format Support Matrix */}
      <details open={!loaded} className="rounded-xl border border-line bg-cream/25 p-3 text-xs">
        <summary className="cursor-pointer font-semibold">
          Supported file formats ({UNIVERSAL_MODEL_FORMATS.length} 3D / BIM / CAD / LiDAR + PDF &amp; raster plan scans)
        </summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {groups.map((grp) => (
            <div key={grp} className="rounded-lg border border-line bg-paper p-2.5">
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">{grp}</div>
              <ul className="space-y-1">
                {UNIVERSAL_MODEL_FORMATS.filter((f) => f.group === grp).map((f) => (
                  <li key={f.ext} className="flex items-baseline justify-between gap-2">
                    <span className="font-mono font-semibold text-ink">{f.ext}</span>
                    <span className="truncate text-xs text-muted" title={f.notes}>{f.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
      <SnapshotsFolderDrawer
        projectId={projectId}
        open={snapshotsOpen}
        onClose={() => setSnapshotsOpen(false)}
      />
    </section>
  );
}
