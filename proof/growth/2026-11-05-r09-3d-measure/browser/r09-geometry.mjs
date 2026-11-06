// The independent half of the R-09 proof: the synthetic designs as plain millimetre numbers, a textbook pinhole camera, and a convex-solid ray caster.
// Nothing here imports the app. The house (6000 x 4000 mm ring, door, aperture, terrace slab) comes from journey-geometry.mjs, a byte-for-byte copy
// of the R-03 package's file; the three rings (irregular, tiny, huge) are defined here. World metres: X = plan x, Y = height (up), Z = plan y, the
// viewer's own convention for a designed model ("Designed project metres, Y up"), which the journey re-checks from the pictures it reads.
import { DESIGN, castRay, designCentre, designSolids, makeCamera } from "./journey-geometry.mjs";

export { DESIGN, castRay, designCentre, designSolids, makeCamera };
const mm = (v) => v / 1000;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The three rings. Millimetres, centre lines of four walls round (0,0), (W,0), (W,D), (0,D); a wall layer `thicknessMm` thick; mitred corners. */
export const RINGS = {
  irregular: { name: "R-09 irregular ring (synthetic)", widthMm: 6123.456, depthMm: 4087.634, thicknessMm: 187.37, heightMm: 2713.77 },
  tiny: { name: "R-09 tiny ring (synthetic)", widthMm: 300, depthMm: 200, thicknessMm: 20, heightMm: 150 },
  huge: { name: "R-09 huge ring (synthetic)", widthMm: 900000, depthMm: 600000, thicknessMm: 20000, heightMm: 30000 },
};

/** Outer and inner plan corners and the two heights, in metres, exactly as the design's numbers give them (no rounding). */
export function ringNumbers(ring) {
  const h = mm(ring.thicknessMm) / 2, W = mm(ring.widthMm), D = mm(ring.depthMm), H = mm(ring.heightMm);
  return { h, W, D, H, outer: { x0: -h, x1: W + h, z0: -h, z1: D + h }, inner: { x0: h, x1: W - h, z0: h, z1: D - h } };
}

function prism(id, polygon, y0, y1) {
  const area = polygon.reduce((s, p, i) => { const q = polygon[(i + 1) % polygon.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), ccw = area > 0;
  const planes = [{ n: [0, 1, 0], d: y1 }, { n: [0, -1, 0], d: -y0 }];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length], ex = b[0] - a[0], ez = b[1] - a[1];
    const n = ccw ? [ez, 0, -ex] : [-ez, 0, ex], l = Math.hypot(n[0], n[2]), nn = [n[0] / l, 0, n[2] / l];
    planes.push({ n: nn, d: nn[0] * a[0] + nn[2] * a[1] });
  }
  return { id, cls: "wall", planes };
}

/** The four mitred wall solids of a ring (the plan polygons a person would draw: outer rectangle, inner rectangle, joined on the diagonals). */
export function ringSolids(ring) {
  const { outer: o, inner: i, H } = ringNumbers(ring);
  const o0 = [o.x0, o.z0], o1 = [o.x1, o.z0], o2 = [o.x1, o.z1], o3 = [o.x0, o.z1], i0 = [i.x0, i.z0], i1 = [i.x1, i.z0], i2 = [i.x1, i.z1], i3 = [i.x0, i.z1];
  return [prism("wall-1", [o0, o1, i1, i0], 0, H), prism("wall-2", [o1, o2, i2, i1], 0, H), prism("wall-3", [o2, o3, i3, i2], 0, H), prism("wall-4", [o3, o0, i0, i3], 0, H)];
}

/** Group bounding box of the ring (the box the viewer fits the camera to when no roof is in the design). */
export function ringBox(ring) { const n = ringNumbers(ring); return { min: [n.outer.x0, 0, n.outer.z0], max: [n.outer.x1, n.H, n.outer.z1] }; }
export function houseBox() {
  const S = DESIGN.slab.points.map((p) => p.map(mm)), t = mm(DESIGN.wallThicknessMm) / 2;
  return { min: [Math.min(...S.map((p) => p[0]), -t), -mm(DESIGN.slab.thicknessMm), Math.min(...S.map((p) => p[1]), -t)], max: [Math.max(...S.map((p) => p[0]), mm(6000) + t), mm(DESIGN.levelHeightMm), Math.max(...S.map((p) => p[1]), mm(4000) + t)] };
}

/**
 * The camera the Visualise 3D viewer's Fit gives a model, written from SourceBuildingViewer.tsx `fit()`: a 36 degree vertical field of view, the look
 * direction (0.85, 0.85, 1.15) the designed scene asks for, the target at the centre of the box of the parts shown, and a distance that puts all eight
 * box corners inside the picture, times 1.08. (The viewer will not come closer than 2 m to its target: `minDistance`.)
 */
export const FIT = { fovDeg: 36, direction: [0.85, 0.85, 1.15], factor: 1.08, minDistance: 2 };
export function fitCamera(box, width, height) {
  const dir = norm(FIT.direction), right = norm([dir[2], 0, -dir[0]]), up = [dir[1] * right[2] - dir[2] * right[1], dir[2] * right[0] - dir[0] * right[2], dir[0] * right[1] - dir[1] * right[0]];
  const tan = Math.tan((FIT.fovDeg * Math.PI) / 360), aspect = width / height;
  const centre = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2];
  let distance = 1;
  for (const x of [box.min[0], box.max[0]]) for (const y of [box.min[1], box.max[1]]) for (const z of [box.min[2], box.max[2]]) {
    const delta = sub([x, y, z], centre);
    distance = Math.max(distance, Math.abs(dot(delta, up)) / tan + dot(delta, dir), Math.abs(dot(delta, right)) / (tan * aspect) + dot(delta, dir));
  }
  distance *= FIT.factor;
  const clamped = Math.max(distance, FIT.minDistance);
  return { centre, distance: clamped, unclamped: distance, position: add(centre, mul(dir, clamped)) };
}

/** A camera for the click maths: position and target as given, the 36 degree field, the canvas size in CSS pixels. */
export const cameraFor = ({ position, target, width, height }) => makeCamera({ position, target, fovDeg: FIT.fovDeg, width, height });

/** The world ray through a CLIENT position inside a canvas whose box is `rect` (what a click at (clientX, clientY) means: NDC = (client - left) / width * 2 - 1). */
export function rayAtClient(cam, rect, clientX, clientY) {
  const nx = ((clientX - rect.left) / rect.width) * 2 - 1, ny = 1 - ((clientY - rect.top) / rect.height) * 2;
  const d = add(add(mul(cam.xc, nx * cam.tanHalf * cam.aspect), mul(cam.yc, ny * cam.tanHalf)), mul(cam.zc, -1));
  return { o: cam.position, d: norm(d) };
}
/** The client position a world point is drawn at (the inverse of rayAtClient), or null behind the camera. */
export function clientOf(cam, rect, p) {
  const v = sub(p, cam.position), x = dot(v, cam.xc), y = dot(v, cam.yc), z = dot(v, cam.zc);
  if (z >= -1e-9) return null;
  return { x: rect.left + ((x / -z / (cam.tanHalf * cam.aspect)) * 0.5 + 0.5) * rect.width, y: rect.top + (0.5 - (y / -z / cam.tanHalf) * 0.5) * rect.height };
}
/** The first surface of the solids on the ray through a client position: { point, id, n, t } or null when the ray meets nothing. */
export function firstSurface(solids, cam, rect, clientX, clientY) {
  const hit = castRay(solids, [], rayAtClient(cam, rect, clientX, clientY), -1e12);
  return hit.cls === "sky" || hit.cls === "ground" ? null : hit;
}
/** True when nothing in the solids stands in front of the world point on the camera's own line to it (a ray that only touches the point's corner counts as clear). */
export function visibleFromCamera(solids, cam, p, slack = 1e-4) {
  const d = sub(p, cam.position), len = Math.hypot(...d), ray = { o: cam.position, d: mul(d, 1 / len) };
  const hit = castRay(solids, [], ray, -1e12);
  return hit.cls === "sky" || hit.cls === "ground" || hit.t >= len * (1 - slack);
}

/** Every corner of a set of convex solids (a triple of its planes meeting inside all the others), de-duplicated, in metres. */
export function solidVertices(solids) {
  const out = new Map();
  const det3 = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  for (const s of solids) {
    const P = s.planes;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) for (let k = j + 1; k < P.length; k++) {
      const D = det3(P[i].n, P[j].n, P[k].n);
      if (Math.abs(D) < 1e-9) continue;
      const di = P[i].d, dj = P[j].d, dk = P[k].d;
      const x = det3([di, P[i].n[1], P[i].n[2]], [dj, P[j].n[1], P[j].n[2]], [dk, P[k].n[1], P[k].n[2]]) / D;
      const y = det3([P[i].n[0], di, P[i].n[2]], [P[j].n[0], dj, P[j].n[2]], [P[k].n[0], dk, P[k].n[2]]) / D;
      const z = det3([P[i].n[0], P[i].n[1], di], [P[j].n[0], P[j].n[1], dj], [P[k].n[0], P[k].n[1], dk]) / D;
      if (P.every((pl) => pl.n[0] * x + pl.n[1] * y + pl.n[2] * z <= pl.d + 1e-9)) out.set([x, y, z].map((v) => v.toFixed(6)).join(","), [x, y, z]);
    }
  }
  return [...out.values()];
}
/**
 * Every point the displayed model can offer as a snap corner: the corners of its solids plus, because the viewer builds its walls as stacked slices cut
 * at every height where the design changes (0, each wall height, each opening's sill and head), the plan corners of the walls at each of those heights.
 */
export function snapCandidates(solids, cutHeights) {
  const all = new Map(solidVertices(solids).map((v) => [v.map((c) => c.toFixed(6)).join(","), v]));
  const plan = new Map();
  for (const v of solidVertices(solids.filter((s) => s.cls === "wall"))) plan.set(v[0].toFixed(6) + "," + v[2].toFixed(6), [v[0], v[2]]);
  for (const [x, z] of plan.values()) for (const y of cutHeights) all.set([x, y, z].map((c) => c.toFixed(6)).join(","), [x, y, z]);
  return [...all.values()];
}
