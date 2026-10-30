import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { attachOrbitKeyboard } from "./orbitKeyboard.ts";
import { federatedMeshData, nearestPlacedVertex } from "./federatedScene.ts";
import type { FederationBounds, FederationMember, FederationPoint } from "./modelFederation.ts";

export type FederatedViewMember = { key: string; label: string; color: string; model: { objects: readonly { positions: readonly number[]; indices: readonly number[] }[] }; placement: FederationMember };
/** A checked point: where a point given in one model's own coordinates lands in the shared frame (metres). */
export type FederatedProbe = { memberKey: string; memberLabel: string; point: FederationPoint };

const round = (value: number) => Math.round(value * 1000) / 1000;
const boundsText = (bounds: FederationBounds) => JSON.stringify({ min: bounds.min.map(round), max: bounds.max.map(round) });
const metres = (value: number) => `${(round(value) || 0).toFixed(3)} m`;
export const PROBE_MARKER_COLOR = "#c8177d";

/** A ring with a centre dot, drawn at a fixed size on screen and always on top, so the checked point is visible wherever it lands. */
function markerTexture(): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.strokeStyle = "#ffffff"; context.lineWidth = 12;
  context.beginPath(); context.arc(32, 32, 24, 0, Math.PI * 2); context.stroke();
  context.strokeStyle = PROBE_MARKER_COLOR; context.lineWidth = 7;
  context.beginPath(); context.arc(32, 32, 24, 0, Math.PI * 2); context.stroke();
  context.fillStyle = PROBE_MARKER_COLOR;
  context.beginPath(); context.arc(32, 32, 9, 0, Math.PI * 2); context.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

type ViewHandle = {
  scene: THREE.Scene;
  render: () => void;
  placed: Map<string, Float32Array>;
  probe: { point: FederationPoint; memberKey: string; distance: number; vertex: [number, number, number] } | null;
  /** False once the scene is torn down, so a marker removed afterwards does not draw with a disposed renderer. */
  alive: boolean;
};

/**
 * R-12: both models' meshes drawn together in the shared metre frame, each placed by its own stated units, rotation and origin, in its own
 * colour. The canvas reports, per model, how many vertices it drew and the bounds of those placed vertices, so what is drawn can be checked
 * against the stated extents. A checked point is drawn as a marker, with the distance from it to the nearest drawn vertex of its model; the
 * canvas reports the marker's point, that vertex and the marker's pixel. It is a review view: nothing is merged, edited or saved from here.
 */
export function FederatedModelView({ members, probe = null }: { members: readonly FederatedViewMember[]; probe?: FederatedProbe | null }) {
  const host = useRef<HTMLDivElement>(null);
  const fitRef = useRef<(() => void) | null>(null);
  const viewRef = useRef<ViewHandle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [probeReport, setProbeReport] = useState<{ distance: number; memberLabel: string } | null>(null);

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
    const handle: ViewHandle = { scene, render: () => {}, placed: new Map(), probe: null, alive: true };
    // The checked point's pixel on the canvas (device pixels from the top left), written after every render so it follows the camera.
    const writeProbe = () => {
      const probeState = handle.probe;
      if (!probeState) { delete canvas.dataset.federatedProbe; return; }
      const projected = new THREE.Vector3(...probeState.point).project(camera);
      canvas.dataset.federatedProbe = JSON.stringify({
        member: probeState.memberKey, point: probeState.point, nearestVertex: probeState.vertex, distance: probeState.distance,
        pixel: [Math.round((projected.x + 1) / 2 * canvas.width), Math.round((1 - projected.y) / 2 * canvas.height)],
      });
    };
    const render = () => { renderer.render(scene, camera); writeProbe(); };
    handle.render = render;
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
        handle.placed.set(member.key, data.positions);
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
    viewRef.current = handle;
    const detachKeyboard = attachOrbitKeyboard({ canvas, camera: () => camera, controls: () => controls, fit, invalidate: render });
    fit();

    return () => {
      handle.alive = false;
      detachKeyboard();
      controls.removeEventListener("change", render);
      controls.dispose();
      for (const item of disposables) item.dispose();
      renderer.dispose();
      canvas.remove();
      fitRef.current = null;
      viewRef.current = null;
    };
  }, [members]);

  // The checked point: a marker where it lands and the nearest drawn vertex of its own model. Declared after the scene effect above, so when
  // the models change the new scene is drawn before the marker is placed in it.
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !probe) { setProbeReport(null); return; }
    const positions = view.placed.get(probe.memberKey);
    if (!positions) { setProbeReport(null); return; }
    const nearest = nearestPlacedVertex(positions, probe.point);
    const texture = markerTexture();
    const material = new THREE.SpriteMaterial({ color: texture ? "#ffffff" : PROBE_MARKER_COLOR, map: texture, depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true });
    const marker = new THREE.Sprite(material);
    marker.name = "federated-probe";
    marker.scale.set(0.05, 0.05, 1);
    marker.position.set(...probe.point);
    marker.renderOrder = 10;
    view.scene.add(marker);
    view.probe = { point: probe.point, memberKey: probe.memberKey, distance: nearest.distance, vertex: nearest.vertex };
    setProbeReport({ distance: nearest.distance, memberLabel: probe.memberLabel });
    view.render();
    return () => {
      view.scene.remove(marker);
      material.dispose(); texture?.dispose();
      view.probe = null;
      if (view.alive) view.render();
    };
  }, [probe, members]);

  return <div className="grid gap-2" data-testid="federated-model-view">
    <div ref={host} className="relative w-full overflow-hidden rounded border border-line" />
    <div className="flex flex-wrap items-center gap-3 text-xs">
      {members.map(member => <span key={member.key} className="inline-flex items-center gap-1"><span aria-hidden="true" style={{ display: "inline-block", width: 12, height: 12, background: member.color, borderRadius: 2 }} />{member.label}</span>)}
      {probe && <span className="inline-flex items-center gap-1"><span aria-hidden="true" style={{ display: "inline-block", width: 12, height: 12, border: `3px solid ${PROBE_MARKER_COLOR}`, borderRadius: 999 }} />Checked point</span>}
      <button type="button" className="pill" onClick={() => fitRef.current?.()}>Fit both models</button>
    </div>
    {probe && probeReport && <p className="text-xs" data-testid="federated-probe-text" data-federated-probe-distance={probeReport.distance}>
      The nearest drawn vertex of {probeReport.memberLabel} is {metres(probeReport.distance)} from the checked point{probeReport.distance < 0.0005 ? ": the point is drawn on the model where its stated placement puts it." : ": the drawing does not put the point where its stated placement does."}
    </p>}
    {error && <p role="alert" className="text-sm">{error}</p>}
  </div>;
}
