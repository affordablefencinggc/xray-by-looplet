import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { attachOrbitKeyboard } from "./orbitKeyboard.ts";
import { federatedMeshData } from "./federatedScene.ts";
import type { FederationBounds, FederationMember } from "./modelFederation.ts";
import type { SourceBuilding } from "./sourceBuilding.ts";

export type FederatedViewMember = { key: string; label: string; color: string; model: SourceBuilding; placement: FederationMember };

const round = (value: number) => Math.round(value * 1000) / 1000;
const boundsText = (bounds: FederationBounds) => JSON.stringify({ min: bounds.min.map(round), max: bounds.max.map(round) });

/**
 * R-12: both models' meshes drawn together in the shared metre frame, each placed by its own stated units, rotation and origin, in its own
 * colour. The canvas reports, per model, how many vertices it drew and the bounds of those placed vertices, so what is drawn can be checked
 * against the stated extents. It is a review view: nothing is merged, edited or saved from here.
 */
export function FederatedModelView({ members }: { members: readonly FederatedViewMember[] }) {
  const host = useRef<HTMLDivElement>(null);
  const fitRef = useRef<(() => void) | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); }
    catch { setError("This browser could not start a 3D view for the federated models."); return; }
    setError(null);
    const width = Math.max(240, element.clientWidth), height = 320;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const canvas = renderer.domElement;
    canvas.setAttribute("aria-label", "Federated model view: both models in the shared coordinate frame");
    canvas.setAttribute("role", "img");
    canvas.dataset.testid = "federated-model-canvas";
    element.appendChild(canvas);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#eef0ec");
    scene.add(new THREE.HemisphereLight("#ffffff", "#7d847c", 1.6));
    const sun = new THREE.DirectionalLight("#ffffff", 1.4); sun.position.set(30, 60, 40); scene.add(sun);
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 20000);
    const controls = new OrbitControls(camera, canvas);
    const render = () => renderer.render(scene, camera);
    controls.addEventListener("change", render);

    const union = new THREE.Box3();
    const drawn: Record<string, { vertices: number; bounds: string }> = {};
    const disposables: { dispose: () => void }[] = [];
    try {
      for (const member of members) {
        const data = federatedMeshData(member.model, member.placement);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
        geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
        geometry.computeVertexNormals();
        const material = new THREE.MeshLambertMaterial({ color: member.color, side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = member.key;
        scene.add(mesh);
        disposables.push(geometry, material);
        union.expandByPoint(new THREE.Vector3(...data.bounds.min)).expandByPoint(new THREE.Vector3(...data.bounds.max));
        drawn[member.key] = { vertices: data.vertexCount, bounds: boundsText(data.bounds) };
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The federated models could not be drawn.");
    }
    canvas.dataset.federatedMembers = String(Object.keys(drawn).length);
    canvas.dataset.federatedDrawn = JSON.stringify(drawn);

    const grid = new THREE.GridHelper(1, 1, "#9aa39b", "#c9cec8");
    const fit = () => {
      if (union.isEmpty()) return;
      const size = union.getSize(new THREE.Vector3()), centre = union.getCenter(new THREE.Vector3());
      const span = Math.max(size.x, size.y, size.z, 1);
      grid.scale.setScalar(Math.ceil(Math.max(size.x, size.z) * 1.3));
      grid.position.set(centre.x, union.min.y, centre.z);
      const distance = span / (2 * Math.tan((camera.fov * Math.PI) / 360)) * 1.35;
      camera.position.set(centre.x + distance * 0.7, centre.y + distance * 0.6, centre.z + distance * 0.7);
      camera.near = Math.max(0.05, distance / 500); camera.far = distance * 20; camera.updateProjectionMatrix();
      controls.target.copy(centre); controls.update();
      render();
    };
    scene.add(grid);
    fitRef.current = fit;
    const detachKeyboard = attachOrbitKeyboard({ canvas, camera: () => camera, controls: () => controls, fit, invalidate: render });
    fit();

    return () => {
      detachKeyboard();
      controls.removeEventListener("change", render);
      controls.dispose();
      for (const item of disposables) item.dispose();
      renderer.dispose();
      canvas.remove();
      fitRef.current = null;
    };
  }, [members]);

  return <div className="grid gap-2" data-testid="federated-model-view">
    <div ref={host} className="relative w-full overflow-hidden rounded border border-line" />
    <div className="flex flex-wrap items-center gap-3 text-xs">
      {members.map(member => <span key={member.key} className="inline-flex items-center gap-1"><span aria-hidden="true" style={{ display: "inline-block", width: 12, height: 12, background: member.color, borderRadius: 2 }} />{member.label}</span>)}
      <button type="button" className="pill" onClick={() => fitRef.current?.()}>Fit both models</button>
    </div>
    {error && <p role="alert" className="text-sm">{error}</p>}
  </div>;
}
