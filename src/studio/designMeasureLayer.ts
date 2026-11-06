import * as THREE from "three";
import { measureModelSegment, type MeasurementPoint, type MeasurementScaleEvidence, type ModelMeasurementResult } from "./modelMeasurement.ts";
import { snapVertexOnScreen } from "./designMeasurement.ts";
import { formatMetres } from "./designMeasureFormat.ts";

/**
 * R-09 on an authored design: the two-point measure for the design viewer. While it is active a click is a measure pick, not a selection: the
 * click is raycast against the displayed parts (the parts the cut-away and the section box have not clipped away), snaps to the nearest corner of
 * the face it hit when one is within a few pixels, and the second pick ends the measure with a result in the design's own metres. Everything the
 * measure shows is the displayed design's geometry; nothing here is a survey or a statement about the built work.
 */
export type DesignMeasurePick = { point: MeasurementPoint; corner: boolean };
export type DesignMeasureState = {
  phase: "idle" | "first" | "second" | "done";
  status: string;
  points: DesignMeasurePick[];
  result: ModelMeasurementResult | null;
};
export const SNAP_PIXELS = 14;
export const NEEDS_DESIGN_MESSAGE = "A distance is measured on an authored design, whose own scale is known. This model has no such scale.";
const MARKER_COLOR = "#c8177d";

export type DesignMeasureLayer = {
  /** True while the next click is a measure pick. */
  active: () => boolean;
  start: () => void;
  cancel: () => void;
  /** Drops the points and any result. */
  clear: () => void;
  /** Takes a click at client coordinates when the measure is active (returns true), otherwise leaves it to selection (false). */
  pick: (clientX: number, clientY: number) => boolean;
  dispose: () => void;
};

export function createDesignMeasureLayer(options: {
  scene: THREE.Scene;
  camera: () => THREE.Camera;
  canvas: HTMLCanvasElement;
  meshes: () => readonly THREE.Mesh[];
  /** Extra hit filter (the viewer's cut-away rule). */
  hitFilter?: (hit: THREE.Intersection) => boolean;
  scale: MeasurementScaleEvidence | null;
  accuracyMm: number | null;
  /** A reason the measure cannot run now (a display that moves parts), or null. */
  refusal: () => string | null;
  invalidate: () => void;
  onChange: (state: DesignMeasureState) => void;
}): DesignMeasureLayer {
  const { scene, canvas } = options;
  const ray = new THREE.Raycaster();
  const markers: THREE.Object3D[] = [];
  let line: THREE.Line | null = null;
  let state: DesignMeasureState = { phase: "idle", status: "", points: [], result: null };
  let listening = false;

  const markerTexture = (): THREE.Texture | null => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"); if (!g) return null;
    g.strokeStyle = "#ffffff"; g.lineWidth = 12; g.beginPath(); g.arc(32, 32, 24, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = MARKER_COLOR; g.lineWidth = 7; g.beginPath(); g.arc(32, 32, 24, 0, Math.PI * 2); g.stroke();
    g.fillStyle = MARKER_COLOR; g.beginPath(); g.arc(32, 32, 9, 0, Math.PI * 2); g.fill();
    const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; return texture;
  };
  const clearGraphics = () => {
    for (const marker of markers) {
      scene.remove(marker);
      const sprite = marker as THREE.Sprite; sprite.material.map?.dispose(); sprite.material.dispose();
    }
    markers.length = 0;
    if (line) { scene.remove(line); line.geometry.dispose(); (line.material as THREE.Material).dispose(); line = null; }
  };
  const drawGraphics = () => {
    clearGraphics();
    for (const { point } of state.points) {
      const texture = markerTexture();
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ color: texture ? "#ffffff" : MARKER_COLOR, map: texture, depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true }));
      sprite.name = "design-measure-marker"; sprite.scale.set(0.045, 0.045, 1); sprite.position.set(...point); sprite.renderOrder = 20; sprite.raycast = () => {};
      scene.add(sprite); markers.push(sprite);
    }
    if (state.points.length === 2) {
      line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(state.points.map(({ point }) => new THREE.Vector3(...point))), new THREE.LineBasicMaterial({ color: MARKER_COLOR, depthTest: false, transparent: true }));
      line.name = "design-measure-line"; line.renderOrder = 19; line.raycast = () => {};
      scene.add(line);
    }
  };
  const publish = (next: DesignMeasureState) => {
    state = next;
    canvas.dataset.designMeasure = JSON.stringify({
      phase: state.phase, points: state.points.map((p) => p.point), corners: state.points.map((p) => p.corner),
      distance: state.result?.distance ?? null, accuracyMm: state.result?.accuracyMm ?? null, units: state.result?.units ?? null,
    });
    drawGraphics();
    options.invalidate();
    options.onChange(state);
  };
  const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && (state.phase === "first" || state.phase === "second")) layer.cancel(); };
  const listen = (on: boolean) => {
    if (on === listening || typeof document === "undefined") return;
    listening = on;
    if (on) document.addEventListener("keydown", onKey); else document.removeEventListener("keydown", onKey);
  };

  const hitAt = (clientX: number, clientY: number): DesignMeasurePick | null => {
    const rect = canvas.getBoundingClientRect(), camera = options.camera();
    camera.updateMatrixWorld();
    ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, (-(clientY - rect.top) / rect.height) * 2 + 1), camera);
    const hit = ray.intersectObjects([...options.meshes()].filter((m) => m.visible), false).find((h) => {
      const material = (h.object as THREE.Mesh).material as THREE.Material | THREE.Material[];
      const planes = (Array.isArray(material) ? material : [material]).flatMap((m) => m.clippingPlanes ?? []);
      return planes.every((plane) => plane.distanceToPoint(h.point) >= 0) && (options.hitFilter?.(h) ?? true);
    });
    if (!hit?.face) return null;
    const mesh = hit.object as THREE.Mesh, position = mesh.geometry.getAttribute("position");
    mesh.updateMatrixWorld();
    const corners = [hit.face.a, hit.face.b, hit.face.c].map((index) => new THREE.Vector3().fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld));
    const snapped = snapVertexOnScreen(corners.map((v) => [v.x, v.y, v.z] as [number, number, number]), (v) => {
      const p = new THREE.Vector3(v[0], v[1], v[2]).project(camera);
      return [rect.left + ((p.x + 1) / 2) * rect.width, rect.top + ((1 - p.y) / 2) * rect.height];
    }, [clientX, clientY], SNAP_PIXELS);
    // x + 0 turns a negative zero into zero, so a coordinate never reads -0.
    const clean = (v: readonly number[]): MeasurementPoint => [v[0]! + 0, v[1]! + 0, v[2]! + 0];
    return snapped ? { point: clean(snapped.vertex), corner: true } : { point: clean([hit.point.x, hit.point.y, hit.point.z]), corner: false };
  };

  const layer: DesignMeasureLayer = {
    active: () => state.phase === "first" || state.phase === "second",
    start() {
      const blocked = options.refusal();
      if (blocked) { listen(false); publish({ phase: "idle", status: blocked, points: [], result: null }); return; }
      if (!options.scale) { listen(false); publish({ phase: "idle", status: NEEDS_DESIGN_MESSAGE, points: [], result: null }); return; }
      if (options.accuracyMm === null) { listen(false); publish({ phase: "idle", status: "Measurement is unavailable because this design has no readable mesh coordinates for an accuracy bound.", points: [], result: null }); return; }
      listen(true);
      publish({ phase: "first", status: "Click a corner or a point on the design for the first point. A click within a few pixels of a corner snaps to it. Y is the vertical axis.", points: [], result: null });
    },
    cancel() { listen(false); publish({ phase: "idle", status: "Measurement cancelled.", points: [], result: null }); },
    clear() { listen(false); publish({ phase: "idle", status: "", points: [], result: null }); },
    pick(clientX, clientY) {
      if (!layer.active()) return false;
      const hit = hitAt(clientX, clientY);
      if (!hit) { publish({ ...state, status: "No visible model surface was hit. Click a visible part of the design." }); return true; }
      if (state.phase === "first") {
        publish({ phase: "second", points: [hit], result: null,
          status: `First point ${hit.corner ? "snapped to a corner" : "picked on a surface"} at X ${formatMetres(hit.point[0])}, Y ${formatMetres(hit.point[1])}, Z ${formatMetres(hit.point[2])}. Pick the second point.` });
        return true;
      }
      const result = options.scale && options.accuracyMm !== null ? measureModelSegment(state.points[0]!.point, hit.point, options.scale, options.accuracyMm) : null;
      listen(false);
      if (!result) { publish({ phase: "idle", status: NEEDS_DESIGN_MESSAGE, points: [], result: null }); return true; }
      publish({ phase: "done", points: [state.points[0]!, hit], result, status: "Measurement complete. This is the distance in the design as drawn in X-Ray." });
      return true;
    },
    dispose() { listen(false); clearGraphics(); delete canvas.dataset.designMeasure; },
  };
  return layer;
}
