import {SiteImport} from "./SiteImport";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Bot, Camera, Download, Image as ImageIcon, Shield, Sliders } from "lucide-react";
import { renderMaterialsForProject, useStudio } from "./store";
import { latestModelView, loadRecordedModelView, recordedModelView, recordedViewIsSaved, matchingModelView, recordModelView, requestViewRestore, subscribeModelViews, ANNOTATION_MAX, annotationLength, annotationProblem, pruneStoredModelViews, recordBlockedReason, storedViewIsUnreadable, type ModelViewSnapshot } from "./modelViewSnapshot";
import { McpChatDialog } from "./McpChatDialog";
import { activePlanForCurrentProject } from "./activePlanScope";
import { renderDesignSha256, renderViewTarget } from "./renderViewTarget";
import { ARCHITECTURAL_RENDER_PRESETS, clearLatestRender, currentRenderDisplayScope, latestRenderMatchesScope, requestRender, storedArchitectDesignRevision, useLatestRender } from "./assistant/renderTool";
import { captureCanvasImage } from "./assistant/appTools";
import { useLiveAssistant } from "./liveAssistantState";
import { loadArchitectSyncPreferred } from "./architect/architectIdb";
import { BUILDING_CATALOG, fetchBuildingBytes, parseSourceBuilding, type SourceBuilding } from "./sourceBuilding";
import { getLastPlanTrace } from "./planTrace";
import { canvasIsBlank } from "./canvasBlank";
import { AI_OFF_MESSAGE, isProjectAiOff, subscribeAiPrivacy } from "./aiPrivacy";
import { classifyPbrSurface, createPresentPbrLibrary, ensureWorldBoxUVs } from "./pbrTextures";
import { computeCreaseNormals } from "./meshNormals";
import {
  buildGeometryLockPackZip,
  captureGeometryLockPasses,
  getLatestGeometryLockBundle,
  setLatestGeometryLockBundle,
  subscribeGeometryLockBundle,
} from "./renderPasses";
import {
  applyArchitecturalFrameFinish,
  applyArchitecturalGlassStyle,
  createCoastalSkyEnvironment,
  frameFinishFromMaterialKey,
  glassStyleFromMaterialKey,
} from "./architecturalGlass";
import { effectiveFrameFinish, effectiveGlassStyle, loadAppearance } from "./buildingAppearance";

type RenderAiStatusProbe = { provider: string; model: string; configured: boolean; available: boolean; message: string };

const emptyView = () => null;
const cameraSummary = (snapshot: ModelViewSnapshot) => `${snapshot.camera.projection} · position ${snapshot.camera.position.map(value => value.toFixed(2)).join(", ")} · zoom ${snapshot.camera.zoom.toFixed(2)}`;

function fallbackStageMassing(sourceSha256: string | null, planName: string): SourceBuilding {
  // Simple gable massing (10 x 7 x 3 m) in metres for when an uploaded plan has no authored walls or catalog scene yet.
  const positions = [
    -5, 0, -3.5,  5, 0, -3.5,  5, 3, -3.5,  -5, 3, -3.5,
    -5, 0, 3.5,   5, 0, 3.5,   5, 3, 3.5,   -5, 3, 3.5,
    0, 4.4, -3.5, 0, 4.4, 3.5,
  ];
  const wallIndices = [
    0, 1, 2, 0, 2, 3,
    5, 4, 7, 5, 7, 6,
    4, 0, 3, 4, 3, 7,
    1, 5, 6, 1, 6, 2,
  ];
  const roofIndices = [
    3, 2, 8, 2, 6, 9, 2, 9, 8,
    7, 3, 8, 7, 8, 9, 6, 7, 9,
  ];
  const ref = { page: 1, region: [0, 0, 1, 1] as [number, number, number, number], evidenceState: "inferred" as const, note: "Fallback render stage massing" };
  return {
    schema: "xray.source-building/v1",
    source: {
      name: planName || "Active source",
      sha256: sourceSha256 ?? "0".repeat(64),
      pageCount: 1,
      title: planName || "Building massing",
    },
    units: "m",
    coordinateSystem: "right-handed Y-up metres",
    bounds: { min: [-5, 0, -3.5], max: [5, 4.4, 3.5] },
    materials: {
      walls: { color: "#d5d0c5", roughness: 0.8 },
      roof: { color: "#6c767a", roughness: 0.65 },
    },
    objects: [
      {
        id: "stage-walls",
        label: "Envelope walls",
        category: "wall",
        level: "ground",
        material: "walls",
        positions,
        indices: wallIndices,
        evidenceState: "inferred",
        sourceRefs: [ref],
      },
      {
        id: "stage-roof",
        label: "Envelope roof",
        category: "roof",
        level: "roof",
        material: "roof",
        positions,
        indices: roofIndices,
        evidenceState: "inferred",
        sourceRefs: [ref],
      },
    ],
    assumptions: ["Illustrative massing stage only when no authored design or catalog scene is mounted."],
    sourceSheets: [
      {
        page: 1,
        title: planName || "Active source",
        width: 841,
        height: 594,
        role: "plan",
      },
    ],
    summary: {
      floors: 1,
      wallRuns: 4,
      openings: 0,
      roofFaces: 2,
      objects: 2,
      visibleNamedRooms: 0,
      method: "render-stage-fallback",
      status: "inferred",
    },
  };
}

export function RenderStudio() {
  const s = useStudio();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [generatingRender, setGeneratingRender] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [snapshotNote, setSnapshotNote] = useState("");
  const [unreadable, setUnreadable] = useState(false);
  const [discarded, setDiscarded] = useState(false);
  const [renderAi, setRenderAi] = useState<RenderAiStatusProbe | null>(null);
  const [stageReady, setStageReady] = useState(false);
  const renderRegionRef = useRef<HTMLElement>(null);
  const captureStageRef = useRef<HTMLDivElement>(null);
  const stageCapturePassesRef = useRef<(() => ReturnType<typeof captureGeometryLockPasses>) | null>(null);
  const renderAbortRef = useRef<AbortController | null>(null);
  const latestPassBundle = useSyncExternalStore(
    subscribeGeometryLockBundle,
    getLatestGeometryLockBundle,
    () => null,
  );
  const projectPassBundle = latestPassBundle && latestPassBundle.projectId === s.job.id ? latestPassBundle : null;
  const aiOff = useSyncExternalStore(
    subscribeAiPrivacy,
    () => isProjectAiOff(s.job.id),
    () => false,
  );
  useEffect(() => {
    let active = true;
    if (aiOff) {
      setRenderAi({
        provider: "Gemini",
        model: "",
        configured: false,
        available: false,
        message: AI_OFF_MESSAGE,
      });
      return () => { active = false; };
    }
    fetch("/api/render-ai")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.available === "boolean") setRenderAi(data as RenderAiStatusProbe);
      })
      .catch(() => { /* Keep fallback status when server status probe is unreachable */ });
    return () => { active = false; };
  }, [s.job.id, aiOff]);
  const materials = renderMaterialsForProject(s);
  const latest = useSyncExternalStore(subscribeModelViews, latestModelView, emptyView);
  const saved = useSyncExternalStore(subscribeModelViews, recordedModelView, emptyView);
  const source = activePlanForCurrentProject(s);
  // R-07/R-08: the open drawing's model, or the authored design while it is the model last shown in Model (renderViewTarget.ts).
  const target = renderViewTarget({ projectId: s.job.id, activeDocumentId: s.job.activeDocumentId, source, design: s.designedBuilding, designScope: s.designedBuildingScope, latest });
  const blockedReason = useSyncExternalStore(subscribeModelViews, recordBlockedReason, recordBlockedReason);
  const noteProblem = annotationProblem(snapshotNote);
  const available = !blockedReason && matchingModelView(latest, s.job.id, target?.documentId, target?.sha256);
  const captured = matchingModelView(saved, s.job.id, target?.documentId, target?.sha256);
  // Why Record camera is off, in words on the page (a hover title does not exist on a tablet), whatever the cause.
  const offReason = blockedReason ?? noteProblem ?? (!target ? "Open a drawing first. Then show its model in Model, adjust the view and come back to record it." : !available ? "The model on screen in Model is not this drawing's. Show this drawing's model in Model (Visualise > 3D viewer), adjust the view, then come back to record it." : null);
  // R-08: a view recorded earlier for this project and source is read back from this device (a reload empties the session).
  // A stored record that cannot be read is said on the page and left in storage (it is replaced only when a new view is recorded).
  useEffect(() => {
    if (!target) { setUnreadable(false); return; }
    const loaded = loadRecordedModelView(s.job.id, target.documentId, target.sha256);
    setUnreadable(!loaded && storedViewIsUnreadable(s.job.id, target.documentId, target.sha256));
  }, [s.job.id, target?.documentId, target?.sha256]);
  // A record is dropped only when its own drawing is no longer in this project or its source bytes changed; never on a switch of drawing or project, and never before the project has loaded.
  // R-07/R-08: while a design is shown with this drawing, a record of an earlier revision of it is dropped too (its view can no longer be restored).
  const boundDesignSha = renderDesignSha256({ projectId: s.job.id, activeDocumentId: s.job.activeDocumentId, source, design: s.designedBuilding, designScope: s.designedBuildingScope });
  useEffect(() => { if (s.persistenceHydrated) pruneStoredModelViews(s.job.id, s.job.documents.map((d) => ({ id: d.id, sha256: d.sha256 })), boundDesignSha); }, [s.persistenceHydrated, s.job.id, s.job.documents, boundDesignSha]);
  const latestRender = useLatestRender((state) => state.latest);
  const renderScope = currentRenderDisplayScope(s, storedArchitectDesignRevision(s.job.id));
  const renderMatches = renderScope !== null && latestRenderMatchesScope(latestRender, renderScope);
  // Discard: the focused button leaves with the render, so focus moves to the named region and the empty panel says what happened (a new render clears the sentence).
  useEffect(() => { if (latestRender) setDiscarded(false); }, [latestRender]);
  useEffect(() => { if (discarded) renderRegionRef.current?.focus(); }, [discarded]);
  const handleDiscard = () => { clearLatestRender(); setStatusMsg("AI render discarded from session memory."); setDiscarded(true); };

  const storedDesignRevision = storedArchitectDesignRevision(s.job.id);
  const preferredCaptureTarget: "architect" | "source-building" =
    (target?.designed || (!source && storedDesignRevision !== null)) ? "architect" : "source-building";

  // Mount an offscreen live 3D WebGL stage inside RenderStudio so captures work without manual pane juggling.
  useEffect(() => {
    const host = captureStageRef.current;
    if (!host || typeof window === "undefined") return;
    let active = true;
    const abort = new AbortController();
    let disposeRenderer: (() => void) | null = null;
    setStageReady(false);

    const mountStage = async () => {
      try {
        let stageModel: SourceBuilding | null = null;
        let stageTarget: "architect" | "source-building" = preferredCaptureTarget;
        let revision: number | null = storedDesignRevision;

        {
          const session = loadArchitectSyncPreferred(s.job.id);
          if (!session.blocked && session.raw !== null && session.value.walls.length > 0) {
            revision = session.value.revision;
            if (target?.designed || !source) {
              const { buildDesignedScene } = await import("./architect/designedScene");
              stageModel = buildDesignedScene(session.value);
              stageTarget = "architect";
            }
          }
        }
        if (!stageModel && s.designedBuilding && target?.designed) {
          stageModel = s.designedBuilding;
          stageTarget = revision !== null ? "architect" : "source-building";
        }
        if (!stageModel && source && stageTarget === "source-building") {
          const traced = getLastPlanTrace(source.sha256);
          if (traced?.scene) {
            stageModel = traced.scene;
            stageTarget = "source-building";
          }
        }
        if (!stageModel && source) {
          const catalogEntry = BUILDING_CATALOG.find((entry) => entry.sha256 === source.sha256);
          if (catalogEntry) {
            const bytes = await fetchBuildingBytes(catalogEntry.sceneUrl, 20 * 1024 * 1024, abort.signal);
            stageModel = parseSourceBuilding(JSON.parse(new TextDecoder().decode(bytes)));
            stageTarget = "source-building";
          }
        }
        // #145: Never mix unrelated Design workspace objects (e.g. test stairs or walls) into a source-building render stage.
        if (!stageModel && stageTarget === "architect") {
          const session = loadArchitectSyncPreferred(s.job.id);
          if (!session.blocked && session.raw !== null && session.value.walls.length > 0) {
            revision = session.value.revision;
            const { buildDesignedScene } = await import("./architect/designedScene");
            stageModel = buildDesignedScene(session.value);
          }
        }
        if (!stageModel) {
          stageModel = fallbackStageMassing(source?.sha256 ?? null, source?.name ?? s.job.name);
        }
        if (!active || !host) return;

        const THREE = await import("three");
        if (!active || !host) return;

        const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        renderer.setPixelRatio(1);
        renderer.setSize(1280, 720, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.16;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        const canvas = renderer.domElement;
        canvas.style.width = "1280px";
        canvas.style.height = "720px";
        canvas.style.display = "block";
        canvas.dataset.renderCaptureCanvas = "true";
        canvas.dataset.captureTarget = stageTarget;
        canvas.dataset.modelReady = "false";
        canvas.dataset.frameCount = "0";
        if (revision !== null) canvas.dataset.projectRevision = String(revision);
        if (source?.sha256) canvas.dataset.sourceSha256 = source.sha256;

        host.innerHTML = "";
        host.appendChild(canvas);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color("#b8d7f2");
        const skyEnv = createCoastalSkyEnvironment(THREE, renderer);
        if (skyEnv) scene.environment = skyEnv.envMap;
        const pbrLib = createPresentPbrLibrary();
        const savedAppearance = loadAppearance(window.localStorage, s.job.id);
        const projectGlass = effectiveGlassStyle(savedAppearance);
        const projectFrame = effectiveFrameFinish(savedAppearance);

        const bounds = new THREE.Box3(
          new THREE.Vector3(...stageModel.bounds.min),
          new THREE.Vector3(...stageModel.bounds.max),
        );
        const center = bounds.getCenter(new THREE.Vector3());
        const size = bounds.getSize(new THREE.Vector3());
        const span = Math.max(4, size.x, size.y, size.z);

        const hemi = new THREE.HemisphereLight("#e6f2fc", "#8a8679", 2.05);
        const sun = new THREE.DirectionalLight("#fff5e2", 3.4);
        sun.position.set(center.x + span * 0.9, center.y + span * 1.1, center.z + span * 0.85);
        sun.target.position.copy(center);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        sun.shadow.camera.left = -span * 1.4;
        sun.shadow.camera.right = span * 1.4;
        sun.shadow.camera.top = span * 1.4;
        sun.shadow.camera.bottom = -span * 1.4;
        sun.shadow.camera.near = 0.5;
        sun.shadow.camera.far = span * 6;
        sun.shadow.normalBias = 0.025;
        scene.add(hemi, sun, sun.target);

        const ground = new THREE.Mesh(
          new THREE.PlaneGeometry(500, 500),
          new THREE.MeshStandardMaterial({ color: "#7f9460", roughness: 0.94 }),
        );
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = bounds.min.y - 0.03;
        ground.receiveShadow = true;
        scene.add(ground);

        const disposables: Array<{ dispose(): void }> = [ground.geometry, ground.material, pbrLib];
        if (skyEnv) disposables.push(skyEnv);
        for (const obj of stageModel.objects) {
          const geom = new THREE.BufferGeometry();
          geom.setAttribute("position", new THREE.Float32BufferAttribute(obj.positions, 3));
          geom.setIndex(obj.indices);
          computeCreaseNormals(geom, 32);
          ensureWorldBoxUVs(geom);
          const matSpec = stageModel.materials[obj.material] ?? { color: "#c9c4b8", roughness: 0.75 };
          const pbrKind = classifyPbrSurface(obj.material, obj.category);
          const isGlass = pbrKind === "glass" || obj.material === "glass" || obj.material.startsWith("glass-");
          const isFrame = obj.material === "frame" || obj.material.startsWith("frame-") || obj.material === "mullion";
          const mat = isGlass
            ? new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide })
            : new THREE.MeshStandardMaterial({
                color: matSpec.color ?? "#c9c4b8",
                roughness: matSpec.roughness ?? 0.75,
                metalness: matSpec.metalness ?? 0.05,
                transparent: (matSpec.opacity ?? 1) < 1,
                opacity: matSpec.opacity ?? 1,
                side: THREE.DoubleSide,
              });
          if (isGlass) {
            applyArchitecturalGlassStyle(THREE, mat, glassStyleFromMaterialKey(obj.material) ?? projectGlass);
          } else if (isFrame) {
            applyArchitecturalFrameFinish(mat, frameFinishFromMaterialKey(obj.material) ?? projectFrame);
          } else {
            const pair = pbrLib.get(pbrKind);
            if (pair) {
              mat.map = pair.map;
              mat.normalMap = pair.normalMap;
              mat.normalScale.set(pair.normalScale, pair.normalScale);
              mat.roughnessMap = pair.roughnessMap;
              mat.bumpMap = null;
              mat.roughness = pair.roughness;
              mat.metalness = pair.metalness;
            }
          }
          const mesh = new THREE.Mesh(geom, mat);
          mesh.castShadow = !isGlass;
          mesh.receiveShadow = true;
          disposables.push(geom, mat);
          scene.add(mesh);
        }

        const camera = new THREE.PerspectiveCamera(38, 1280 / 720, 0.05, span * 20);
        if (captured?.camera) {
          camera.position.set(...captured.camera.position);
          camera.lookAt(...captured.camera.target);
          camera.zoom = captured.camera.zoom || 1;
          camera.updateProjectionMatrix();
        } else {
          camera.position.set(center.x + span * 0.95, center.y + span * 0.65, center.z + span * 1.05);
          camera.lookAt(center);
        }

        renderer.render(scene, camera);
        canvas.dataset.frameCount = "1";
        stageCapturePassesRef.current = () =>
          captureGeometryLockPasses({
            renderer,
            scene,
            camera,
            projectId: s.job.id,
            projectName: target?.name || s.job.name || "Untitled project",
            width: 1280,
            height: 720,
            cameraMeta: {
              position: [camera.position.x, camera.position.y, camera.position.z],
              target: captured?.camera?.target
                ? ([captured.camera.target[0], captured.camera.target[1], captured.camera.target[2]] as [number, number, number])
                : [center.x, center.y, center.z],
              fov: camera.fov,
              tiltShift: false,
            },
          });
        if (!canvasIsBlank(canvas)) {
          canvas.dataset.modelReady = "true";
          setStageReady(true);
          const readyDetail = { target: stageTarget, frameCount: 1 };
          canvas.dispatchEvent(new CustomEvent("model-ready", { detail: readyDetail }));
          window.dispatchEvent(new CustomEvent("model-ready", { detail: readyDetail }));
        }

        disposeRenderer = () => {
          stageCapturePassesRef.current = null;
          for (const d of disposables) d.dispose();
          renderer.dispose();
          if (canvas.parentElement === host) host.removeChild(canvas);
        };
      } catch {
        // Offscreen capture stage is optional enrichment; RenderStudio stays usable if WebGL is unavailable.
      }
    };

    void mountStage();
    return () => {
      active = false;
      abort.abort();
      disposeRenderer?.();
    };
  }, [s.job.id, s.job.name, source?.sha256, source?.name, target?.designed, s.designedBuilding, storedDesignRevision, preferredCaptureTarget, captured?.capturedAt]);

  useEffect(() => () => renderAbortRef.current?.abort(), []);

  const handleGenerateAiRender = async () => {
    if (isProjectAiOff(s.job.id)) {
      setRenderError(AI_OFF_MESSAGE);
      setStatusMsg(null);
      return;
    }
    if (!renderAi?.available || generatingRender) return;
    renderAbortRef.current?.abort();
    const controller = new AbortController();
    renderAbortRef.current = controller;
    setGeneratingRender(true);
    setRenderError(null);
    setStatusMsg("Capturing 3D view and generating AI render…");
    try {
      const stageCanvas = captureStageRef.current?.querySelector<HTMLCanvasElement>('canvas[data-render-capture-canvas="true"]');
      const viewTarget = (stageCanvas?.dataset.captureTarget === "architect" || stageCanvas?.dataset.captureTarget === "source-building")
        ? stageCanvas.dataset.captureTarget
        : preferredCaptureTarget;
      await requestRender(
        {
          getState: () => useStudio.getState(),
          capture: (view) => captureCanvasImage(view),
          ensureViewer: async () => {
            const findReady = () => captureStageRef.current?.querySelector<HTMLCanvasElement>('canvas[data-render-capture-canvas="true"][data-model-ready="true"]');
            if (findReady()) return;
            await new Promise<void>((resolve) => {
              const timer = setTimeout(resolve, 4000);
              const onReady = () => { clearTimeout(timer); window.removeEventListener("model-ready", onReady); resolve(); };
              window.addEventListener("model-ready", onReady, { once: true });
            });
          },
        },
        { expectedJobId: s.job.id, view: viewTarget },
        { signal: controller.signal },
      );
      setStatusMsg("AI render generated (illustration only, session memory).");
    } catch (error) {
      if (!controller.signal.aborted) {
        const msg = error instanceof Error ? error.message : String(error);
        setRenderError(msg);
        setStatusMsg(null);
      }
    } finally {
      setGeneratingRender(false);
    }
  };

  const handleCaptureCamera = () => {
    if (!target || !available) return;
    if (noteProblem) { setStatusMsg(noteProblem); return; }
    try {
      const view = recordModelView(s.job.id, target.documentId, target.sha256, snapshotNote);
      setUnreadable(false);
      setStatusMsg(`Model camera recorded: ${cameraSummary(view)}`);
    } catch (error) {
      setStatusMsg(error instanceof Error ? error.message : "The camera could not be recorded.");
    }
  };

  const handleRestoreCamera = () => {
    if (!captured) return;
    requestViewRestore(captured);
    s.setPane("model");
  };

  const handleExportBrief = () => {
    if (!target || !captured) return;
    const brief = {
      kind: "xray-local-render-brief",
      planName: target.name,
      sourceDocumentId: target.documentId,
      sourceSha256: target.sha256,
      sheet: s.sheet + 1,
      camera: captured.camera,
      modelView: captured,
      appearanceDirection: materials,
      provider: null,
      renderStatus: "unavailable",
      note: "This local brief contains no generated image and makes no geometry-verification claim.",
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(brief, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `xray-render-brief-sheet-${s.sheet + 1}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatusMsg("Local camera/reference brief downloaded.");
  };

  const handleDownloadRender = () => {
    if (!latestRender || !renderMatches) return;
    const [, base64 = ""] = latestRender.imageDataUrl.split(",", 2);
    const binary = atob(base64), bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    const url = URL.createObjectURL(new Blob([bytes], { type: latestRender.mimeType }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `xray-ai-render-sheet-${latestRender.view.sheet}.${latestRender.mimeType === "image/jpeg" ? "jpg" : latestRender.mimeType === "image/webp" ? "webp" : "png"}`;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatusMsg("AI render image downloaded. It is an illustration, not evidence.");
  };

  const handleCaptureStagePasses = () => {
    const fn = stageCapturePassesRef.current;
    if (!fn) {
      setStatusMsg("3D render stage is still initialising; try again in a moment.");
      return;
    }
    const bundle = fn();
    if (!bundle) {
      setStatusMsg("Could not generate geometry-lock passes from the 3D stage.");
      return;
    }
    setLatestGeometryLockBundle(bundle);
    setStatusMsg(`Captured 4 pixel-aligned geometry-lock passes (${bundle.width}×${bundle.height}: Beauty, Depth, Edges & Material-ID).`);
  };

  const handleDownloadPassesZip = () => {
    if (!projectPassBundle) return;
    const { fileName, bytes } = buildGeometryLockPackZip(projectPassBundle);
    const url = URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer], { type: "application/zip" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatusMsg(`Downloaded Geometry-Lock Pass Pack (${fileName}).`);
  };

  return (
    <div className="render-workspace flex flex-1 flex-col gap-3 overflow-y-auto pr-1">
      <div
        ref={captureStageRef}
        data-render-capture-stage="true"
        data-stage-ready={stageReady ? "true" : "false"}
        aria-hidden="true"
        style={{
          position: "fixed",
          left: "-9999px",
          top: 0,
          width: "1280px",
          height: "720px",
          pointerEvents: "none",
          opacity: 0.001,
        }}
      />
      <SiteImport key={s.job.id} projectId={s.job.id} />
      <div>
        <div className="kicker">Camera / reference brief</div>
        <h1 className="mt-0.5 text-2xl font-semibold tracking-tight">Render</h1>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted">
          Record the last source-matched Model camera and an appearance direction, export a local browser{" "}
          <strong>4K viewport image (3840×2160 PNG)</strong> in Design → 3D View, or generate an AI visualisation
          directly (or via the Live Assistant) when the operator has enabled the Gemini image renderer. Visualisations are
          illustrations, not verified geometry.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatusCard label="Verified plan bytes" value={source ? "Ready" : "Missing"} note={source?.name ?? "Open a plan first"} />
        <StatusCard label="Selected sheet" value={`Sheet ${s.sheet + 1}`} note="Local workbench selection" />
        <StatusCard label="Camera brief" value={captured ? "Recorded" : "Not recorded"} note={(target?.designed ? "Authored design · " : "") + (captured ? cameraSummary(captured) : "Visit Model with this source, then record its camera")} />
        <StatusCard
          label="Image renderer"
          value={
            renderMatches && latestRender
              ? "AI visualisation via assistant"
              : renderAi?.available
                ? "AI ready + 4K local"
                : "4K local (Design 3D)"
          }
          note={
            renderMatches && latestRender
              ? `${latestRender.model} · ${new Date(latestRender.at).toLocaleTimeString()} · session memory only`
              : renderAi?.available
                ? `${renderAi.model} enabled · 3D capture stage ${stageReady ? "ready" : "initializing"}`
                : `Local 3840×2160 PNG in Design → 3D View · AI render: ${renderAi?.message ?? "disabled"}`
          }
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="pill inline-flex items-center gap-1.5" onClick={() => s.setPane("model")}>
          <Sliders className="size-3.5 text-blue" /> Adjust Model camera
        </button>
        <label className="flex items-center gap-1.5 text-xs text-muted">Snapshot note
          <input type="text" className="w-64 rounded border border-line bg-paper px-2 py-1 text-xs text-ink" value={snapshotNote} aria-invalid={noteProblem ? true : undefined} aria-describedby="snapshot-note-count" onChange={(e) => setSnapshotNote(e.target.value)} placeholder="Optional, kept with the recorded view" />
        </label>
        <button type="button" className="pill inline-flex items-center gap-1.5" onClick={handleCaptureCamera} disabled={!available || !!noteProblem} title={blockedReason ?? noteProblem ?? (available ? "Record the last source-matched Model camera" : "Open this source in Model first")}>
          <Camera className="size-3.5 text-blue" /> Record camera
        </button>
        <span id="snapshot-note-count" data-testid="snapshot-note-count" className={`font-mono text-xs ${noteProblem ? "text-red-700" : "text-muted"}`} aria-live="polite">{annotationLength(snapshotNote)} / {ANNOTATION_MAX}</span>
        {target?.designed && <p className="basis-full text-xs text-muted" data-testid="render-view-target">The model in Model is your authored design, {target.name}: its view is recorded and restored here, and kept on this device (one per project).</p>}
        {offReason && <p className="basis-full text-xs text-red-700" role="status" data-testid="record-blocked-reason">{offReason}</p>}
        {unreadable && !captured && <p className="basis-full text-xs text-red-700" role="status" data-testid="record-unreadable">The saved view for this drawing could not be read and was left in place. Recording a new view replaces it.</p>}
        <button type="button" className="pill inline-flex items-center gap-1.5" onClick={handleRestoreCamera} disabled={!captured} title={captured ? "Reopen the recorded camera, selection and display options in Model" : "Record a camera first"}>
          <Sliders className="size-3.5 text-blue" /> Restore camera in Model
        </button>
        {captured && <p className="basis-full text-xs text-muted" data-testid="recorded-view-export-help">To export this record, restore it in Model and choose PNG. Its image includes the saved note while the displayed camera, selection and options still match.</p>}
        <button type="button" className="pill inline-flex items-center gap-1.5" onClick={handleExportBrief} disabled={!captured}>
          <Download className="size-3.5 text-blue" /> Download local brief
        </button>
        {statusMsg && (captured || latestRender !== null || generatingRender) && <span className="ml-2 font-mono text-xs text-blue" role="status">{statusMsg}</span>}
        {renderError && <p className="basis-full text-xs text-red-700" role="alert" data-testid="render-ai-error">{renderError}</p>}
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <section className="flex min-h-[260px] flex-col rounded-2xl border border-line bg-card p-3.5">
          <div className="flex items-center justify-between border-b border-line pb-2 font-mono text-xs">
            <span className="uppercase tracking-wider text-muted">Model camera snapshot</span>
            <span className="text-blue">{captured ? "RECORDED" : available ? "AVAILABLE" : "UNAVAILABLE"}</span>
          </div>
          <div className="mt-2 flex flex-1 flex-col items-center justify-center rounded-xl border border-line bg-paper p-6 text-center">
            <Camera className="mb-2 size-10 text-blue" />
            <div className="text-sm font-medium text-ink">{captured ? "Model camera recorded" : "No camera recorded"}</div>
            <p className="mt-1 max-w-xs text-xs text-muted">{captured ? cameraSummary(captured) : available ? "The last Model view matches this source. Record it to include its exact camera in the brief." : "Open this source in Model, adjust the view, then return here to record it."}</p>
            {captured && <p className="mt-2 text-xs text-muted" data-snapshot-selection={captured.selection ?? ""}>Selected part: {captured.selection ?? "none"}{captured.annotation ? ` · Note: ${captured.annotation}` : " · No note"}</p>}
            {captured && <p className="mt-2 text-xs text-muted">Scene {captured.sceneId} · {new Date(captured.capturedAt).toLocaleTimeString()} · {recordedViewIsSaved() ? "saved with this project on this device" : "session snapshot, not saved"}</p>}
          </div>
        </section>

        <section ref={renderRegionRef} tabIndex={-1} className="flex min-h-[260px] flex-col rounded-2xl border border-line bg-card p-3.5" aria-label="Latest AI render">
          <div className="flex items-center justify-between border-b border-line pb-2 font-mono text-xs">
            <span className="uppercase tracking-wider text-muted">Latest AI illustration</span>
            <span className={renderMatches ? "text-blue" : "text-muted"}>{renderMatches ? "AI ILLUSTRATION (NOT MEASURED GEOMETRY)" : latestRender ? "STALE SCOPE" : "NONE"}</span>
          </div>
          {latestRender && renderMatches ? (
            <div className="mt-2 flex flex-1 flex-col gap-2">
              <img className="max-h-[420px] w-full rounded-xl border border-line bg-paper object-contain" src={latestRender.imageDataUrl} alt="AI-generated visualisation of the captured 3D view" />
              {latestRender.view.target === "source-building" && (
                <p
                  data-testid="render-2d-trace-scope-note"
                  role="note"
                  className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs leading-relaxed text-ink"
                >
                  <strong>2D plan-trace scope:</strong> Generated from a 2D plan trace — under-floor posts, subfloor framing, and site slope are not shown. Import a 3D IFC or site terrain model for full sloped-site elevation.
                </p>
              )}
              <p className="text-xs leading-relaxed text-muted">{latestRender.provenance}</p>
              <p className="font-mono text-xs text-muted">
                Model {latestRender.model} · captured {latestRender.view.target} {latestRender.width}×{latestRender.height} frame {latestRender.view.frame} · sheet {latestRender.view.sheet}
                {" · "}{latestRender.sourceSha256 ? `source ${latestRender.sourceSha256.slice(0, 12)}` : latestRender.designRevision !== null ? `design revision ${latestRender.designRevision}` : "no source link"}
                {" · "}{new Date(latestRender.at).toLocaleTimeString()} · session memory only
              </p>
              <details className="text-xs text-muted">
                <summary className="cursor-pointer">Prompt sent{latestRender.text ? " and model note" : ""}</summary>
                <p className="mt-1 whitespace-pre-wrap break-words font-mono">{latestRender.promptUsed}</p>
                {latestRender.text && <p className="mt-1 whitespace-pre-wrap break-words">{latestRender.text}</p>}
              </details>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="pill inline-flex items-center gap-1.5" onClick={handleDownloadRender} title="Download the AI render image; it is an illustration, not evidence">
                  <Download className="size-3.5 text-blue" /> Download image
                </button>
                <button type="button" className="pill" onClick={handleDiscard}>Discard</button>
              </div>
            </div>
          ) : (
            <div className="mt-2 flex flex-1 flex-col items-center justify-center rounded-xl border border-line bg-paper p-6 text-center">
              <Shield className="mb-2 size-9 text-muted" />
              <div className="text-sm font-medium text-ink">{latestRender ? "Last render is from another project, drawing, sheet or design revision" : "No AI render in this session"}</div>
              <p className="mt-1 max-w-sm text-xs text-muted">{latestRender ? "It is kept in session memory only. Discard it or restore the exact project, drawing, sheet and design revision that produced it." : "Click Generate AI render below to capture the 3D stage and generate an illustration, or use the Live Assistant when the Gemini image model is enabled."}</p>
              {discarded && !latestRender && <p role="status" className="mt-2 text-xs font-medium text-ink">AI render discarded from session memory.</p>}
              {latestRender && <button type="button" className="pill mt-3" onClick={handleDiscard}>Discard</button>}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-line bg-card p-3.5" data-testid="geometry-lock-passes-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
          <div>
            <div className="kicker">Geometry-lock multi-pass studio pipeline</div>
            <p className="mt-0.5 text-xs text-muted">
              Export pixel-aligned <strong>Beauty</strong>, <strong>Linear Depth</strong>, <strong>Architectural Edges</strong>, and <strong>Material-ID</strong> masks from your exact X-Ray camera. Any downstream AI render using these guides is strictly an <strong>Illustration — geometry locked to X-Ray camera</strong> (not measured geometry).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="pill inline-flex items-center gap-1.5 border-blue/50 text-blue hover:border-blue hover:bg-cyan/10 transition"
              data-testid="capture-geometry-lock-passes-btn"
              disabled={!stageReady}
              onClick={handleCaptureStagePasses}
            >
              <Camera className="size-3.5 text-blue" /> Capture 4-Pass Pack
            </button>
            {projectPassBundle && (
              <button
                type="button"
                className="pill inline-flex items-center gap-1.5"
                data-testid="download-geometry-lock-passes-zip"
                onClick={handleDownloadPassesZip}
              >
                <Download className="size-3.5 text-blue" /> Download Passes ZIP
              </button>
            )}
          </div>
        </div>
        {projectPassBundle ? (
          <div className="mt-3 flex flex-col gap-2.5">
            <img
              className="max-h-[420px] w-full rounded-xl border border-line bg-paper object-contain"
              src={projectPassBundle.contactSheetDataUrl}
              alt="2x2 contact sheet showing Beauty, Linear Depth, Architectural Edges, and Material-ID segmentation passes"
              data-testid="geometry-lock-contact-sheet-img"
            />
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
              {projectPassBundle.legend.map((entry) => (
                <span key={entry.kind} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 py-0.5 font-mono text-xs text-ink">
                  <span className="inline-block size-2.5 rounded-full border border-black/20" style={{ backgroundColor: entry.hex }} />
                  {entry.label}
                </span>
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-2.5 text-xs text-muted">
            Click <strong>Capture 4-Pass Pack</strong> here or <strong>Passes (ZIP)</strong> inside Present Mode to generate a pixel-aligned Depth, Edge, and Material-ID mask set locked to your exact building geometry.
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-line bg-card p-3.5" data-testid="editorial-render-presets">
        <div className="kicker">Editorial architectural photo presets</div>
        <p className="mt-1 text-xs text-muted">
          Apply a magazine-grade architectural photography direction (28mm tilt-shift verticals, tactile render/brick/timber/glazing detail, natural sunlight and dappled tree shadows) while strictly preserving your 3D geometry.
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {ARCHITECTURAL_RENDER_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`render-preset-${preset.id}`}
              className="pill min-h-11 inline-flex flex-col items-start gap-0.5 px-3 py-2 text-left transition hover:border-blue hover:bg-cyan/10"
              title={preset.summary}
              onClick={() => {
                (Object.entries(preset.materials) as Array<[keyof typeof preset.materials, string]>).forEach(([k, v]) => {
                  s.setRenderMaterial(k, v);
                });
                setStatusMsg(`Applied "${preset.label}" architectural photography direction.`);
              }}
            >
              <span className="text-xs font-semibold text-ink">{preset.label}</span>
              <span className="max-w-[260px] truncate text-[11px] text-muted">{preset.summary}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-card p-3.5">
        <div className="kicker">Appearance direction</div>
        <p className="mt-1 text-xs text-muted">These notes are saved only in the local brief. They do not change or verify geometry.</p>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <BriefField label="Roof" value={materials.roof} onChange={(value) => s.setRenderMaterial("roof", value)} />
          <BriefField label="Walls" value={materials.walls} onChange={(value) => s.setRenderMaterial("walls", value)} />
          <BriefField label="Windows" value={materials.windows} onChange={(value) => s.setRenderMaterial("windows", value)} />
          <BriefField label="Landscape" value={materials.landscaping} onChange={(value) => s.setRenderMaterial("landscaping", value)} />
          <BriefField label="Lighting" value={materials.lighting} onChange={(value) => s.setRenderMaterial("lighting", value)} />
          <BriefField label="Style" value={materials.style} onChange={(value) => s.setRenderMaterial("style", value)} />
        </div>
        <div className="mt-2">
          <BriefField label="Additional direction" value={materials.direction} onChange={(value) => s.setRenderMaterial("direction", value)} />
        </div>
      </section>

      <div className="flex flex-wrap gap-2" aria-label="Render actions and assistant tools">
        <button
          type="button"
          className="pill inline-flex items-center gap-1.5 border-blue/50 text-blue hover:border-blue hover:bg-cyan/10 transition"
          data-testid="open-present-mode-from-render"
          onClick={() => {
            s.setPane("model");
            window.dispatchEvent(new CustomEvent("xray:open-present-mode"));
          }}
          title="Open 3D Present Mode with PBR materials, sun/sky time presets, saved camera scenes, 4K stills and walkthrough video"
        >
          <Camera className="size-3.5 text-blue" /> Open 3D Present Mode (4K & Video)
        </button>
        <button
          type="button"
          className="pill inline-flex items-center gap-1.5 border-blue/50 text-blue hover:border-blue hover:bg-cyan/10 transition"
          onClick={() => s.setPane("sketch")}
          title="Open Design → 3D View to export a local 3840×2160 4K PNG render with sun/sky lighting"
        >
          <Camera className="size-3.5 text-blue" /> Open 4K Render (Design 3D)
        </button>
        <button
          type="button"
          className="pill inline-flex items-center gap-1.5 border-blue/50 text-blue hover:border-blue hover:bg-cyan/10 transition"
          data-testid="generate-ai-render-btn"
          disabled={aiOff || !renderAi?.available || generatingRender}
          onClick={() => void handleGenerateAiRender()}
          title={aiOff ? AI_OFF_MESSAGE : renderAi?.available ? `Capture 3D view and generate AI visualisation with ${renderAi.model}` : (renderAi?.message ?? "AI rendering is disabled on this workspace")}
        >
          <ImageIcon className="size-3.5 text-blue" /> {generatingRender ? "Generating AI render…" : aiOff ? "AI off for project" : renderAi?.available ? "Generate AI render" : "AI render disabled"}
        </button>
        <button
          type="button"
          className="pill inline-flex items-center gap-1.5"
          disabled={aiOff || !renderAi?.available}
          onClick={() => {
            if (isProjectAiOff(s.job.id)) {
              setRenderError(AI_OFF_MESSAGE);
              return;
            }
            useLiveAssistant.setState({
              open: true,
              draft: "Generate a photorealistic AI render of the current 3D view using the recorded camera and appearance brief.",
              draftProjectId: s.job.id,
            });
          }}
          title={aiOff ? AI_OFF_MESSAGE : renderAi?.available ? `Generate an AI visualisation with ${renderAi.model} via Live Assistant` : (renderAi?.message ?? "AI rendering is disabled on this workspace")}
        >
          <ImageIcon className="size-3.5 text-blue" /> {aiOff ? "AI off for project" : renderAi?.available ? "Generate AI render via assistant" : "Assistant render disabled"}
        </button>
        <button
          type="button"
          className="pill inline-flex items-center gap-1.5 border-blue/50 text-blue hover:border-blue hover:bg-cyan/10 transition"
          onClick={() => setMcpOpen(true)}
          title="Open AI drawing tools and provider status"
        >
          <Bot className="size-3.5 text-blue" />
          <span>AI drawing tools</span>
        </button>
      </div>

      <McpChatDialog isOpen={mcpOpen} onClose={() => setMcpOpen(false)} />
    </div>
  );
}

function StatusCard({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-xl border border-line bg-card p-3">
      <div className="kicker">{label}</div>
      <div className="mt-1 text-lg font-medium">{value}</div>
      <div className="truncate text-xs text-muted" title={note}>{note}</div>
    </div>
  );
}

function BriefField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block text-xs font-mono uppercase text-muted">
      {label}
      <input className="mt-0.5 w-full rounded border border-line bg-paper px-2.5 py-2 text-xs text-ink outline-none focus:border-blue" type="text" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
