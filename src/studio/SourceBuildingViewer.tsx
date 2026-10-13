import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { ModelSelection } from "./store";
import type { SourceBuildingData, SourceBuildingObject } from "./sourceBuilding";

type Props = {
  building: SourceBuildingData;
  planName: string | null;
  selectedId: string | null;
  showRoof: boolean;
  onToggleRoof: () => void;
  onSelect: (part: ModelSelection) => void;
};

type ModelMesh = { mesh: THREE.Mesh; source: SourceBuildingObject; baseColor: THREE.Color; baseOpacity: number };

export function SourceBuildingViewer({ building, planName, selectedId, showRoof, onToggleRoof, onSelect }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"orbit" | "plan">("orbit");
  const [wireframe, setWireframe] = useState(false);
  const [cutaway, setCutaway] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [rendererError, setRendererError] = useState<string | null>(null);
  const selectedRef = useRef(selectedId);
  const selectRef = useRef(onSelect);
  const viewRef = useRef<"orbit" | "plan">("orbit");
  const roofRef = useRef(showRoof);
  const wireframeRef = useRef(wireframe);
  const cutawayRef = useRef(cutaway);
  const explodedRef = useRef(exploded);
  const meshRef = useRef<ModelMesh[]>([]);

  useEffect(() => { selectedRef.current = selectedId; }, [selectedId]);
  useEffect(() => { selectRef.current = onSelect; }, [onSelect]);
  useEffect(() => { roofRef.current = showRoof; }, [showRoof]);
  useEffect(() => { wireframeRef.current = wireframe; }, [wireframe]);
  useEffect(() => { cutawayRef.current = cutaway; }, [cutaway]);
  useEffect(() => { explodedRef.current = exploded; }, [exploded]);

  useEffect(() => {
    for (const entry of meshRef.current) {
      const material = entry.mesh.material as THREE.MeshStandardMaterial;
      material.color.copy(entry.source.id === selectedRef.current ? entry.baseColor.clone().lerp(new THREE.Color("#e0a344"), 0.48) : entry.baseColor);
    }
  }, [selectedId]);

  useEffect(() => {
    const canvas = hostRef.current?.querySelector("canvas");
    canvas?.dispatchEvent(new CustomEvent("xray-roof", { detail: showRoof }));
  }, [showRoof]);

  useEffect(() => {
    const canvas = hostRef.current?.querySelector("canvas");
    canvas?.dispatchEvent(new CustomEvent("xray-wireframe", { detail: wireframe }));
  }, [wireframe]);

  useEffect(() => {
    const canvas = hostRef.current?.querySelector("canvas");
    canvas?.dispatchEvent(new CustomEvent("xray-cutaway", { detail: cutaway }));
  }, [cutaway]);

  useEffect(() => {
    const canvas = hostRef.current?.querySelector("canvas");
    canvas?.dispatchEvent(new CustomEvent("xray-explode", { detail: exploded }));
  }, [exploded]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
    } catch {
      setRendererError("This browser could not start the interactive 3D view.");
      return;
    }
    setRendererError(null);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.setAttribute("aria-label", "Interactive source-bound building reconstruction. Drag to orbit, scroll to zoom, and select a part to see its drawing evidence in the right rail.");
    host.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#e9e8e1");
    const camera = new THREE.PerspectiveCamera(37, host.clientWidth / Math.max(host.clientHeight, 1), 0.01, 10_000);
    const center = new THREE.Vector3(
      (building.bounds.min[0] + building.bounds.max[0]) / 2,
      (building.bounds.min[1] + building.bounds.max[1]) / 2,
      -(building.bounds.min[2] + building.bounds.max[2]) / 2,
    );
    const size = new THREE.Vector3(
      building.bounds.max[0] - building.bounds.min[0],
      building.bounds.max[1] - building.bounds.min[1],
      building.bounds.max[2] - building.bounds.min[2],
    );
    const extent = Math.max(size.x, size.y, size.z, 1);
    camera.near = Math.max(extent / 10_000, 0.001);
    camera.far = extent * 80;
    camera.updateProjectionMatrix();

    scene.add(new THREE.HemisphereLight("#ffffff", "#797e79", 2.05));
    const key = new THREE.DirectionalLight("#fff5e4", 3.0);
    key.position.set(center.x + extent, center.y + extent * 2, center.z + extent * 1.3);
    scene.add(key);
    const fill = new THREE.DirectionalLight("#c7d7d8", 1.35);
    fill.position.set(center.x - extent, center.y + extent * 0.7, center.z - extent);
    scene.add(fill);
    const grid = new THREE.GridHelper(extent * 1.7, 24, "#aeb3ad", "#d1d3cc");
    grid.position.set(center.x, building.bounds.min[1], center.z);
    scene.add(grid);

    const buildingGroup = new THREE.Group();
    buildingGroup.name = "source-bound-building";
    scene.add(buildingGroup);
    const entries: ModelMesh[] = [];
    for (const source of building.objects) {
      const geometry = new THREE.BufferGeometry();
      const positions = new Float32Array(source.positions.length);
      for (let index = 0; index < source.positions.length; index += 3) {
        positions[index] = source.positions[index];
        positions[index + 1] = source.positions[index + 1];
        positions[index + 2] = -source.positions[index + 2];
      }
      geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geometry.setIndex(source.indices);
      geometry.computeVertexNormals();
      const sourceMaterial = building.materials[source.material];
      const baseOpacity = sourceMaterial.opacity ?? 1;
      const baseColor = new THREE.Color(sourceMaterial.color);
      const material = new THREE.MeshStandardMaterial({
        color: source.id === selectedRef.current ? baseColor.clone().lerp(new THREE.Color("#e0a344"), 0.48) : baseColor,
        roughness: sourceMaterial.roughness ?? 0.82,
        metalness: sourceMaterial.metalness ?? 0.02,
        opacity: baseOpacity,
        transparent: baseOpacity < 1,
        depthWrite: baseOpacity >= 1,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = source.label;
      mesh.userData.sourcePart = source;
      buildingGroup.add(mesh);
      entries.push({ mesh, source, baseColor, baseOpacity });
    }
    meshRef.current = entries;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(center);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.minDistance = extent * 0.08;
    controls.maxDistance = extent * 20;
    const applyView = (next: "orbit" | "plan") => {
      if (next === "plan") {
        camera.up.set(0, 0, -1);
        camera.position.set(center.x, center.y + extent * 2.3, center.z);
      } else {
        camera.up.set(0, 1, 0);
        camera.position.set(center.x + extent * 0.95, center.y + extent * 0.82, center.z + extent * 1.05);
      }
      camera.lookAt(center);
      controls.target.copy(center);
      controls.update();
    };

    const fitHandler = () => applyView(viewRef.current);
    const viewHandler = (event: Event) => applyView((event as CustomEvent<"orbit" | "plan">).detail === "plan" ? "plan" : "orbit");
    const wireframeHandler = (event: Event) => {
      const enabled = Boolean((event as CustomEvent<boolean>).detail);
      entries.forEach(({ mesh }) => { (mesh.material as THREE.MeshStandardMaterial).wireframe = enabled; });
    };
    const roofHandler = (event: Event) => {
      const visible = Boolean((event as CustomEvent<boolean>).detail);
      for (const entry of entries) entry.mesh.visible = visible || (entry.source.category !== "roof" && entry.source.category !== "roof-trim");
    };
    const cutawayHandler = (event: Event) => {
      const enabled = Boolean((event as CustomEvent<boolean>).detail);
      for (const entry of entries) {
        const material = entry.mesh.material as THREE.MeshStandardMaterial;
        const isWall = entry.source.category === "wall" || entry.source.category === "trim";
        material.opacity = enabled && isWall ? Math.min(entry.baseOpacity, 0.2) : entry.baseOpacity;
        material.transparent = material.opacity < 1;
        material.depthWrite = material.opacity >= 1;
        material.needsUpdate = true;
      }
    };
    const explodeHandler = (event: Event) => {
      const enabled = Boolean((event as CustomEvent<boolean>).detail);
      for (const entry of entries) {
        if (!enabled) {
          entry.mesh.position.set(0, 0, 0);
          continue;
        }
        const point = new THREE.Vector3();
        entry.mesh.geometry.computeBoundingBox();
        entry.mesh.geometry.boundingBox?.getCenter(point);
        point.add(entry.mesh.position);
        const direction = point.sub(center);
        if (direction.lengthSq() < 0.0001) direction.set(0, 1, 0);
        direction.normalize().multiplyScalar(extent * 0.18);
        entry.mesh.position.copy(direction);
      }
    };
    const exportHandler = () => {
      renderer.domElement.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${(planName ?? "xray-model").replace(/[^a-z0-9-_]+/gi, "-")}-interactive-model.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, "image/png");
    };
    renderer.domElement.addEventListener("xray-fit", fitHandler);
    renderer.domElement.addEventListener("xray-view", viewHandler);
    renderer.domElement.addEventListener("xray-wireframe", wireframeHandler);
    renderer.domElement.addEventListener("xray-roof", roofHandler);
    renderer.domElement.addEventListener("xray-cutaway", cutawayHandler);
    renderer.domElement.addEventListener("xray-explode", explodeHandler);
    renderer.domElement.addEventListener("xray-export", exportHandler);
    applyView(viewRef.current);
    roofHandler(new CustomEvent("xray-roof", { detail: roofRef.current }));
    wireframeHandler(new CustomEvent("xray-wireframe", { detail: wireframeRef.current }));
    cutawayHandler(new CustomEvent("xray-cutaway", { detail: cutawayRef.current }));
    explodeHandler(new CustomEvent("xray-explode", { detail: explodedRef.current }));

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handleClick = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(entries.map((entry) => entry.mesh), false)[0];
      const source = hit?.object.userData.sourcePart as SourceBuildingObject | undefined;
      if (source) selectRef.current(selectionFor(source));
    };
    renderer.domElement.addEventListener("click", handleClick);
    const observer = new ResizeObserver(() => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    });
    observer.observe(host);
    renderer.setAnimationLoop(() => {
      controls.update();
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      renderer.domElement.removeEventListener("click", handleClick);
      renderer.domElement.removeEventListener("xray-fit", fitHandler);
      renderer.domElement.removeEventListener("xray-view", viewHandler);
      renderer.domElement.removeEventListener("xray-wireframe", wireframeHandler);
      renderer.domElement.removeEventListener("xray-roof", roofHandler);
      renderer.domElement.removeEventListener("xray-cutaway", cutawayHandler);
      renderer.domElement.removeEventListener("xray-explode", explodeHandler);
      renderer.domElement.removeEventListener("xray-export", exportHandler);
      controls.dispose();
      meshRef.current = [];
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => material.dispose());
        } else if (object instanceof THREE.GridHelper) {
          object.geometry.dispose();
          (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [building, planName]);

  function dispatch(name: string, detail?: unknown) {
    hostRef.current?.querySelector("canvas")?.dispatchEvent(new CustomEvent(name, { detail }));
  }

  function changeView(next: "orbit" | "plan") {
    viewRef.current = next;
    setView(next);
    dispatch("xray-view", next);
  }

  function toggleWireframe() {
    setWireframe((current) => !current);
    dispatch("xray-wireframe", !wireframe);
  }

  function toggleCutaway() {
    setCutaway((current) => !current);
    dispatch("xray-cutaway", !cutaway);
  }

  function toggleExploded() {
    setExploded((current) => !current);
    dispatch("xray-explode", !exploded);
  }

  function exportPng() { dispatch("xray-export"); }

  return (
    <section className="source-building-stage flex min-h-[380px] flex-1 flex-col overflow-hidden rounded-[18px] border border-line bg-[#e9e8e1] text-ink lg:min-h-[500px]" aria-label="Interactive source-bound building reconstruction">
      <div className="source-building-toolbar flex flex-wrap items-center gap-1.5 border-b border-line bg-card/90 px-2.5 py-2">
        <div className="mr-auto min-w-0 px-1">
          <p className="truncate text-xs font-semibold">{building.source.title}</p>
          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-muted">Source-bound visual reconstruction · approximate</p>
        </div>
        <button type="button" className="pill" aria-pressed={wireframe} onClick={toggleWireframe}>{wireframe ? "Solid" : "Wireframe"}</button>
        <button type="button" className="pill" aria-pressed={view === "orbit"} onClick={() => changeView("orbit")}>Orbit</button>
        <button type="button" className="pill" aria-pressed={view === "plan"} onClick={() => changeView("plan")}>Plan</button>
        <button type="button" className="pill" onClick={() => dispatch("xray-fit")}>Fit</button>
        <button type="button" className="pill" aria-pressed={showRoof} onClick={onToggleRoof}>{showRoof ? "Roof on" : "Roof off"}</button>
        <button type="button" className="pill" aria-pressed={cutaway} onClick={toggleCutaway}>Wall cutaway</button>
        <button type="button" className="pill" aria-pressed={exploded} onClick={toggleExploded}>{exploded ? "Assemble" : "Explode"}</button>
        <button type="button" className="pill" onClick={exportPng}>PNG</button>
      </div>
      <div className="relative min-h-0 flex-1">
        <div ref={hostRef} className="absolute inset-0" />
        {rendererError && <p role="status" className="absolute inset-x-4 top-4 rounded-xl bg-white/90 p-3 text-sm">{rendererError}</p>}
        <div className="absolute bottom-3 left-3 max-w-[min(90%,560px)] rounded-lg bg-white/85 px-2.5 py-1.5 text-[10px] leading-relaxed text-muted">
          Drag to orbit · wheel to zoom · select any part to see drawing evidence in the right rail · {building.objects.length} source-linked model parts
        </div>
      </div>
    </section>
  );
}

function selectionFor(source: SourceBuildingObject): ModelSelection {
  return {
    id: source.id,
    name: source.label,
    category: source.category,
    details: [
      { label: "Material", value: source.material },
      { label: "Evidence", value: source.evidenceState },
      { label: "Vertices", value: String(source.positions.length / 3) },
      { label: "Triangles", value: String(source.indices.length / 3) },
    ],
    evidence: source.sourceRefs.map((reference) => ({
      page: reference.page,
      evidenceState: reference.evidenceState,
      note: reference.note,
    })),
  };
}
