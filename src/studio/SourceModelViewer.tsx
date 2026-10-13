import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { PresentationModel, PresentationPart } from "./sourceModel";

type Props = { model: PresentationModel | null; planName: string | null };
type InstanceGroup = { mesh: THREE.InstancedMesh; parts: PresentationPart[] };

const TYPE_COLORS = ["#708d8c", "#9b8067", "#7589a0", "#a08d5e", "#7c8f73", "#937e91"];

export function SourceModelViewer({ model, planName }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<string | null>(null);
  const groupsRef = useRef<InstanceGroup[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [rendererError, setRendererError] = useState<string | null>(null);
  const [view, setView] = useState<"plan" | "iso">("iso");
  const [wireframe, setWireframe] = useState(false);
  const viewRef = useRef<"plan" | "iso">("iso");
  const wireframeRef = useRef(false);
  const selected = model?.objects.find((part) => part.nodeId === selectedId) ?? null;
  const matches = useMemo(() => {
    const term = filter.trim().toLowerCase();
    if (!term || !model) return [];
    return model.objects.filter((part) => `${part.type} ${part.nodeId} ${part.source.layer} ${part.trade}`.toLowerCase().includes(term)).slice(0, 100);
  }, [filter, model]);

  useEffect(() => {
    wireframeRef.current = wireframe;
    hostRef.current?.querySelector("canvas")?.dispatchEvent(
      new CustomEvent("xray-wireframe", { detail: wireframe }),
    );
  }, [wireframe]);

  useEffect(() => {
    setSelectedId(null);
    setFilter("");
  }, [model]);

  useEffect(() => {
    selectedRef.current = selectedId;
    for (const group of groupsRef.current) {
      group.parts.forEach((part, index) => {
        group.mesh.setColorAt(index, new THREE.Color(part.nodeId === selectedId ? "#e0a344" : TYPE_COLORS[Math.abs(hash(part.type)) % TYPE_COLORS.length]));
      });
      if (group.mesh.instanceColor) group.mesh.instanceColor.needsUpdate = true;
    }
  }, [selectedId]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !model?.objects.length) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    } catch {
      setRendererError("This browser could not start the interactive 3D view.");
      return;
    }
    setRendererError(null);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.domElement.setAttribute("aria-label", "Interactive source-linked component model. Drag to orbit, scroll to zoom, and click a component to inspect its drawing source.");
    host.replaceChildren(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#ecece6");
    const camera = new THREE.PerspectiveCamera(42, host.clientWidth / Math.max(host.clientHeight, 1), 0.01, 1e14);
    const center = new THREE.Vector3(
      (model.bounds.min[0] + model.bounds.max[0]) / 2,
      (model.bounds.min[2] + model.bounds.max[2]) / 2,
      -(model.bounds.min[1] + model.bounds.max[1]) / 2,
    );
    const spans = [
      model.bounds.max[0] - model.bounds.min[0],
      model.bounds.max[2] - model.bounds.min[2],
      model.bounds.max[1] - model.bounds.min[1],
    ];
    const extent = Math.max(...spans, 1);
    camera.position.set(center.x + extent * 1.5, center.y + extent * 1.1, center.z + extent * 1.7);
    camera.near = Math.max(extent / 10000, 0.001);
    camera.far = extent * 100;
    camera.updateProjectionMatrix();

    scene.add(new THREE.HemisphereLight("#ffffff", "#8c9692", 2.1));
    const key = new THREE.DirectionalLight("#fff6e5", 3.2);
    key.position.set(center.x + extent, center.y + extent * 2, center.z + extent * 1.5);
    scene.add(key);
    const fill = new THREE.DirectionalLight("#b8d4df", 1.4);
    fill.position.set(center.x - extent, center.y + extent * 0.6, center.z - extent);
    scene.add(fill);

    const gridSize = extent * 1.8;
    const grid = new THREE.GridHelper(gridSize, 20, "#aeb4af", "#d1d4ce");
    grid.position.set(center.x, model.bounds.min[2], center.z);
    scene.add(grid);

    const byType = new Map<string, PresentationPart[]>();
    for (const part of model.objects) byType.set(part.type, [...(byType.get(part.type) ?? []), part]);
    const instanceGroups: InstanceGroup[] = [];
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const typeNames = [...byType.keys()].sort();
    for (const type of typeNames) {
      const parts = byType.get(type)!;
      const material = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.76, metalness: 0.04, vertexColors: true });
      material.wireframe = wireframeRef.current;
      const mesh = new THREE.InstancedMesh(unitBox, material, parts.length);
      mesh.name = type;
      mesh.userData.nodeIds = parts.map((part) => part.nodeId);
      const transform = new THREE.Object3D();
      parts.forEach((part, index) => {
        const [x0, y0, z0, x1, y1, z1] = part.box;
        transform.position.set((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2);
        transform.scale.set(x1 - x0, z1 - z0, y1 - y0);
        transform.updateMatrix();
        mesh.setMatrixAt(index, transform.matrix);
        mesh.setColorAt(index, new THREE.Color(part.nodeId === selectedRef.current ? "#e0a344" : TYPE_COLORS[Math.abs(hash(type)) % TYPE_COLORS.length]));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      scene.add(mesh);
      instanceGroups.push({ mesh, parts });
    }
    groupsRef.current = instanceGroups;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(center);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = extent * 0.06;
    controls.maxDistance = extent * 25;
    controls.update();
    let currentView: "plan" | "iso" = viewRef.current;
    const applyView = (nextView: "plan" | "iso") => {
      currentView = nextView;
      if (nextView === "plan") {
        camera.up.set(0, 0, -1);
        camera.position.set(center.x, center.y + extent * 2.8, center.z);
      } else {
        camera.up.set(0, 1, 0);
        camera.position.set(center.x + extent * 1.5, center.y + extent * 1.1, center.z + extent * 1.7);
      }
      camera.lookAt(center);
      controls.target.copy(center);
      controls.update();
    };
    const fitHandler = () => applyView(currentView);
    const viewHandler = (event: Event) => {
      const detail = (event as CustomEvent<"plan" | "iso">).detail;
      applyView(detail === "plan" ? "plan" : "iso");
    };
    const wireframeHandler = (event: Event) => {
      const enabled = Boolean((event as CustomEvent<boolean>).detail);
      for (const group of instanceGroups) {
        const materials = Array.isArray(group.mesh.material) ? group.mesh.material : [group.mesh.material];
        for (const entry of materials) {
          if (entry instanceof THREE.MeshStandardMaterial) entry.wireframe = enabled;
        }
      }
    };
    const exportHandler = () => {
      renderer.domElement.toBlob((blob) => {
        if (!blob) return;
        const downloadUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = downloadUrl;
        link.download = `${(planName ?? "xray-model").replace(/[^a-z0-9-_]+/gi, "-")}-model.png`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      }, "image/png");
    };
    applyView(currentView);
    renderer.domElement.addEventListener("xray-fit", fitHandler);
    renderer.domElement.addEventListener("xray-view", viewHandler);
    renderer.domElement.addEventListener("xray-wireframe", wireframeHandler);
    renderer.domElement.addEventListener("xray-export", exportHandler);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handleClick = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(instanceGroups.map((group) => group.mesh), false)[0];
      if (!hit || hit.instanceId === undefined) return;
      const group = instanceGroups.find((entry) => entry.mesh === hit.object);
      const part = group?.parts[hit.instanceId];
      if (part) setSelectedId(part.nodeId);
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
      renderer.domElement.removeEventListener("xray-export", exportHandler);
      controls.dispose();
      groupsRef.current = [];
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.InstancedMesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        } else if (object instanceof THREE.GridHelper) {
          object.geometry.dispose();
          (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [model]);

  function fit() {
    const canvas = hostRef.current?.querySelector("canvas");
    if (!canvas) return;
    // Re-centering is handled by rebuilding the deterministic camera on reset.
    canvas.dispatchEvent(new CustomEvent("xray-fit"));
  }

  function chooseView(next: "plan" | "iso") {
    viewRef.current = next;
    setView(next);
    hostRef.current?.querySelector("canvas")?.dispatchEvent(new CustomEvent("xray-view", { detail: next }));
  }

  function toggleWireframe() {
    setWireframe((current) => !current);
  }

  function exportPng() {
    hostRef.current?.querySelector("canvas")?.dispatchEvent(new CustomEvent("xray-export"));
  }

  if (!model || model.objects.length === 0) {
    return (
      <section className="flex min-h-[320px] flex-1 flex-col justify-center rounded-[18px] border border-line bg-[#ecece6] px-6 py-10 text-ink">
        <div className="mx-auto max-w-lg text-center">
          <p className="kicker">Interactive model</p>
          <h2 className="mt-3 text-xl font-semibold">No source-linked components to show</h2>
          <p className="mt-2 text-sm text-muted">
            {planName
              ? "This plan produced no placed CAD or IFC components. The model stays empty instead of inventing a building. A PDF can still provide text evidence and measurements."
              : "Open a plan to create a model from its placed CAD or IFC components. No example building is inserted."}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="grid min-h-[360px] flex-1 overflow-hidden rounded-[18px] border border-line bg-[#ecece6] text-ink lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="relative min-h-[340px] lg:min-h-[500px]">
        <div ref={hostRef} className="absolute inset-0" />
        {rendererError && <p role="status" className="absolute inset-x-4 top-4 rounded-xl bg-white/90 p-3 text-sm">{rendererError}</p>}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1 rounded-xl border border-line bg-white/90 p-1.5 shadow-sm">
          <button type="button" className="pill" aria-pressed={view === "iso"} onClick={() => chooseView("iso")}>Isometric</button>
          <button type="button" className="pill" aria-pressed={view === "plan"} onClick={() => chooseView("plan")}>Plan</button>
          <button type="button" className="pill" aria-pressed={wireframe} onClick={toggleWireframe}>{wireframe ? "Solid" : "Wireframe"}</button>
          <button type="button" className="pill" onClick={exportPng}>PNG</button>
        </div>
        <div className="absolute bottom-3 left-3 rounded-lg bg-white/80 px-2.5 py-1.5 text-xs text-muted">Drag to orbit · scroll to zoom · click a part to inspect</div>
        <button type="button" className="absolute right-3 top-3 rounded-full border border-line bg-white px-3 py-1.5 text-xs" onClick={fit}>Fit model</button>
      </div>
      <aside className="flex max-h-[500px] flex-col border-t border-line bg-[#f6f5ef] p-4 lg:border-l lg:border-t-0">
        <div>
          <p className="kicker">Source-linked model</p>
          <h2 className="mt-1 truncate text-sm font-semibold" title={planName ?? model.source.name}>{planName ?? model.source.name}</h2>
          <p className="mt-1 text-xs text-muted">{model.objects.length.toLocaleString()} components · {Object.keys(model.byType).length} types · {model.source.units}</p>
        </div>
        <div className={`mt-3 rounded-lg px-3 py-2 text-xs ${model.roundtrip.ok ? "bg-[#e5ece8] text-[#36564c]" : "bg-[#f4e3dc] text-[#7a3428]"}`}>
          {model.roundtrip.ok ? "Component counts match the takeoff." : "Model counts do not match the takeoff. Review before use."}
        </div>
        <p className="mt-3 text-xs text-muted">{model.heightNote}</p>
        <label className="kicker mt-4" htmlFor="component-search">Find a component</label>
        <input id="component-search" className="mt-1 rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink" placeholder="Type, id, layer, or trade" value={filter} onChange={(event) => setFilter(event.target.value)} />
        {filter.trim() && <div className="mt-2 max-h-32 overflow-auto rounded-lg border border-line bg-white" role="listbox" aria-label="Matching components">
          {matches.map((part) => <button type="button" role="option" aria-selected={part.nodeId === selectedId} key={part.nodeId} className="block w-full border-b border-line px-3 py-2 text-left last:border-0 hover:bg-[#ecece6]" onClick={() => setSelectedId(part.nodeId)}>
            <span className="block truncate text-xs font-medium">{part.type}</span><span className="block truncate font-mono text-[10px] text-muted">{part.nodeId}</span>
          </button>)}
          {matches.length === 0 && <p className="px-3 py-2 text-xs text-muted">No matching parts.</p>}
          {model.objects.filter((part) => `${part.type} ${part.nodeId} ${part.source.layer} ${part.trade}`.toLowerCase().includes(filter.trim().toLowerCase())).length > matches.length && <p className="px-3 py-2 text-[10px] text-muted">Showing first 100 matches. Refine the search.</p>}
        </div>}
        <div className="mt-4 min-h-0 flex-1 overflow-auto border-t border-line pt-3">
          {!selected ? <p className="text-xs text-muted">Select a part in the model or search above to inspect its drawing evidence.</p> : <PartDetails part={selected} />}
        </div>
      </aside>
    </section>
  );
}

function PartDetails({ part }: { part: PresentationPart }) {
  return <>
    <p className="kicker">Selected component</p>
    <h3 className="mt-1 break-all text-sm font-semibold">{part.type}</h3>
    <dl className="mt-3 space-y-2 text-xs">
      <Detail label="Node" value={part.nodeId} />
      <Detail label="Trade" value={part.trade || "Unassigned"} />
      <Detail label="Height" value={part.heightTier === "given" ? "Given by source" : "Assumed for display · needs human review"} />
      <Detail label="Layer" value={part.source.layer || "Unspecified"} />
      <Detail label="Source path" value={part.source.path.join(" / ") || part.source.id} />
      {Object.entries(part.source.attributes).map(([key, value]) => <Detail key={key} label={key} value={typeof value === "string" ? value : JSON.stringify(value)} />)}
    </dl>
  </>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-[10px] uppercase tracking-wide text-muted">{label}</dt><dd className="mt-0.5 break-all">{value}</dd></div>;
}

function hash(value: string) {
  let result = 0;
  for (let index = 0; index < value.length; index++) result = (result * 31 + value.charCodeAt(index)) | 0;
  return result;
}
