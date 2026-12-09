import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Upload, Download, Layers, Box, AlertTriangle, CheckCircle2, FileCode2, Eye } from "lucide-react";
import {
  UNIVERSAL_ACCEPT_STRING,
  UNIVERSAL_MODEL_FORMATS,
  loadUniversalModelFile,
  type UniversalLoadedModel,
} from "./universalModelLoader.ts";
import { formatIfcImportSummary, ifcToArchitectProject } from "./ifcImport.ts";
import { loadArchitect, saveArchitect } from "../architect/persistence.ts";
import { useStudio } from "../store.ts";

type RenderStyle = "solid" | "xray" | "wireframe";

let pendingUniversalFile: File | null = null;
const UNIVERSAL_FILE_EVENT = "xray:open-universal-model-file";

export function queueUniversalModelFile(file: File): void {
  pendingUniversalFile = file;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(UNIVERSAL_FILE_EVENT, { detail: file }));
  }
}

export function UniversalModelImportPanel() {
  const projectId = useStudio((s) => s.job.id);
  const setPane = useStudio((s) => s.setPane);

  const [loaded, setLoaded] = useState<UniversalLoadedModel | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [style, setStyle] = useState<RenderStyle>("solid");
  const [selectedStorey, setSelectedStorey] = useState<string>("all");
  const [selectedPart, setSelectedPart] = useState<{ name: string; category: string; storey?: string; ifcType?: string; globalId?: string } | null>(null);
  const [rvtServerStatus, setRvtServerStatus] = useState<{ apsConfigured: boolean; localRevitAvailable: boolean; reason: string | null } | null>(null);

  const viewportRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const modelCenterRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const modelRadiusRef = useRef<number>(10);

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

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setSelectedPart(null);
    setSelectedStorey("all");
    try {
      const result = await loadUniversalModelFile(file);
      setLoaded(result);
      setNotice(
        result.kind === "rvt-inspection"
          ? `Inspected Autodesk Revit file ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB).`
          : result.kind === "skp-inspection"
            ? `Inspected SketchUp file ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB).`
            : result.ifc
              ? formatIfcImportSummary(result.ifc, file.name)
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
    scene.background = new THREE.Color(0xf3eee3);
    sceneRef.current = scene;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    host.innerHTML = "";
    host.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const hemi = new THREE.HemisphereLight(0xffffff, 0x8b8373, 1.35);
    const sun = new THREE.DirectionalLight(0xfff8eb, 1.55);
    sun.position.set(24, 42, 22);
    const fill = new THREE.DirectionalLight(0xcfe0ef, 0.55);
    fill.position.set(-20, 18, -18);
    scene.add(hemi, sun, fill);

    const modelGroup = loaded.root.clone(true);
    modelGroupRef.current = modelGroup;
    scene.add(modelGroup);

    const box = new THREE.Box3().setFromObject(modelGroup);
    const center = box.isEmpty() ? new THREE.Vector3(0, 0, 0) : box.getCenter(new THREE.Vector3());
    const size = box.isEmpty() ? new THREE.Vector3(10, 10, 10) : box.getSize(new THREE.Vector3());
    const radius = Math.max(1, size.length() * 0.65);
    modelCenterRef.current.copy(center);
    modelRadiusRef.current = radius;

    const gridSize = Math.max(10, Math.ceil(Math.max(size.x, size.z) * 1.6));
    const grid = new THREE.GridHelper(gridSize, 20, 0xbab19f, 0xd9d1c2);
    grid.position.set(center.x, box.isEmpty() ? 0 : box.min.y - 0.01, center.z);
    scene.add(grid);

    const camera = new THREE.PerspectiveCamera(45, 16 / 9, Math.max(0.01, radius / 1000), Math.max(500, radius * 40));
    camera.position.set(center.x + radius * 1.15, center.y + radius * 0.85, center.z + radius * 1.15);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(center);
    controls.enableDamping = true;
    controls.update();
    controlsRef.current = controls;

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
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      modelGroupRef.current = null;
      controls.dispose();
      renderer.dispose();
    };
  }, [loaded]);

  // Lightweight visual style & storey filter update (avoids cloning 125k+ triangles on toggle)
  useEffect(() => {
    const modelGroup = modelGroupRef.current;
    if (!modelGroup) return;
    modelGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const storey = obj.userData?.storey as string | undefined;
        obj.visible = selectedStorey === "all" || !storey || storey === selectedStorey;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if ("wireframe" in mat) (mat as THREE.MeshStandardMaterial).wireframe = style === "wireframe";
          if (style === "xray") {
            mat.transparent = true;
            mat.opacity = 0.28;
            mat.depthWrite = false;
          } else {
            const isGlass = obj.userData?.category === "Windows" || obj.userData?.category === "Curtain Walls";
            mat.transparent = isGlass;
            mat.opacity = isGlass ? 0.42 : 1;
            mat.depthWrite = !isGlass;
          }
          mat.needsUpdate = true;
        }
      }
    });
  }, [loaded, style, selectedStorey]);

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
    const a = document.createElement("a");
    a.href = renderer.domElement.toDataURL("image/png");
    a.download = `${(loaded?.stats.fileName ?? "xray-model").replace(/\.[^.]+$/, "")}-3d.png`;
    a.click();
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

  function sendIfcToArchitect() {
    if (!loaded?.ifc) return;
    try {
      const archProject = ifcToArchitectProject(loaded.ifc, projectId);
      const currentSession = loadArchitect(projectId, window.localStorage);
      const saved = saveArchitect(currentSession, archProject, window.localStorage, true);
      if (saved.error) throw new Error(saved.error);
      setNotice(
        `Transferred ${archProject.levels.length} levels, ${archProject.walls.length} walls, ${archProject.openings.length} openings${archProject.skylights?.length ? `, ${archProject.skylights.length} skylight` : ""}, ${archProject.columns?.length ?? 0} columns, ${archProject.slabs.length} slabs, and ${archProject.roofs.length} roofs to Architect CAD.`,
      );
      setPane("sketch");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not transfer IFC model to Architect CAD.");
    }
  }

  const groups = ["BIM", "3D CAD & Mesh", "Point Cloud / LiDAR", "GIS & Survey", "2D Vector CAD"] as const;

  return (
    <section
      className={`flex min-h-0 flex-1 flex-col gap-3 rounded-panel border bg-paper p-4 transition ${dragActive ? "border-blue ring-2 ring-blue/30" : "border-line"}`}
      data-testid="universal-model-import-panel"
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragActive) setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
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
                <span className="mt-2 text-[11px] text-muted">Embedded RevitPreview4.0 PNG extracted directly from file</span>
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
                <ul className="mt-1 list-disc pl-4 font-mono text-[11px]">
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
                <p className="mt-2 font-mono text-[11px] opacity-80">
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
                <span className="mt-2 text-[11px] text-muted">Embedded preview thumbnail extracted directly from .skp binary</span>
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
              <div className="ml-auto flex items-center gap-1.5">
                {loaded.ifc && (
                  <button type="button" className="pill on" onClick={sendIfcToArchitect} data-testid="ifc-send-to-architect">
                    Open in Architect CAD
                  </button>
                )}
                <button type="button" className="pill inline-flex items-center gap-1" onClick={downloadSnapshot}>
                  <Eye className="size-3.5" /> PNG
                </button>
              </div>
            </div>
            <div ref={viewportRef} className="relative min-h-[380px] flex-1" data-testid="universal-3d-canvas" />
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
                <div className="text-[10px] uppercase text-muted">Format</div>
                <div className="font-semibold">{loaded.stats.formatLabel}</div>
              </div>
              <div className="rounded-lg border border-line bg-paper p-2">
                <div className="text-[10px] uppercase text-muted">Envelope (L×D×H)</div>
                <div className="font-semibold">
                  {loaded.stats.dimensionsM.width} × {loaded.stats.dimensionsM.depth} × {loaded.stats.dimensionsM.height} m
                </div>
              </div>
              <div className="rounded-lg border border-line bg-paper p-2">
                <div className="text-[10px] uppercase text-muted">{loaded.ifc ? "Takeoff Area" : "Surface Area"}</div>
                <div className="font-semibold">{loaded.stats.surfaceAreaM2.toLocaleString()} m²</div>
              </div>
              <div className="rounded-lg border border-line bg-paper p-2">
                <div className="text-[10px] uppercase text-muted">{loaded.ifc ? "Takeoff Volume" : "Enclosed Volume"}</div>
                <div className="font-semibold">{loaded.stats.volumeM3.toLocaleString()} m³</div>
              </div>
            </div>
            <p className="text-[11px] text-muted">
              {loaded.stats.meshCount} meshes · {loaded.stats.triangleCount.toLocaleString()} triangles · {loaded.stats.vertexCount.toLocaleString()} vertices
              {loaded.stats.pointCount > 0 ? ` · ${loaded.stats.pointCount.toLocaleString()} scan points` : ""}
            </p>
            {loaded.ifc && (
              <div className="rounded-lg border border-line bg-paper p-2.5 text-[11px]" data-testid="ifc-element-summary">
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
                <p className="mt-1.5 text-[10px] text-muted" data-testid="ifc-non-building-excluded">
                  Takeoff excludes non-building objects: <strong>0 furniture</strong> in quantities
                  {loaded.ifc.excludedNonBuilding.total > 0
                    ? ` (${loaded.ifc.excludedNonBuilding.furnitureCount} furniture, ${loaded.ifc.excludedNonBuilding.proxyAndOtherCount} proxy/other excluded)`
                    : ""}.
                </p>
              </div>
            )}
            {loaded.stats.categories.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-line bg-paper">
                <table className="w-full text-left text-[11px]" data-testid="ifc-quantities-table">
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
                          {cat.ifcClass && <span className="ml-1 font-mono text-[10px] text-muted">({cat.ifcClass})</span>}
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
                <summary className="cursor-pointer border-b border-line bg-cream/50 px-2.5 py-1.5 text-[11px] font-semibold">
                  Breakdown by Type / Assembly ({loaded.ifc.typeQuantities.length})
                </summary>
                <div className="max-h-64 overflow-auto">
                  <table className="w-full text-left text-[11px]">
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
              <ul className="list-disc space-y-1 pl-4 text-[11px] text-muted">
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
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">{grp}</div>
              <ul className="space-y-1">
                {UNIVERSAL_MODEL_FORMATS.filter((f) => f.group === grp).map((f) => (
                  <li key={f.ext} className="flex items-baseline justify-between gap-2">
                    <span className="font-mono font-semibold text-ink">{f.ext}</span>
                    <span className="truncate text-[11px] text-muted" title={f.notes}>{f.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
