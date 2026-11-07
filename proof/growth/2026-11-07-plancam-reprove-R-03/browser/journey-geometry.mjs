// The independent half of the R-03 cap proof: the synthetic design as plain numbers, a pinhole camera written from the textbook, and a small
// ray caster over convex solids. Nothing here imports the app. It predicts, for a given camera and section, which solid every pixel should show
// (wall, slab, door part, ground) and whether the surface hit is a cap (the cut face) or an original face of the solid. The journey compares that
// prediction with the pixels the WebGL canvas really drew.
//
// Units: the design is in millimetres on the plan (x, y). World metres: X = plan x, Y = height, Z = plan y (the viewer's own convention, which the
// journey re-checks from the camera position the viewer reports and from the uncut render).

export const DESIGN = {
  projectId: "r03-section-fixture",
  name: "R-03 section fixture (synthetic)",
  levelId: "level-ground",
  levelHeightMm: 2700,
  wallThicknessMm: 200,
  walls: [
    { id: "wall-south", name: "South wall", a: [0, 0], b: [6000, 0] },
    { id: "wall-east", name: "East wall", a: [6000, 0], b: [6000, 4000] },
    { id: "wall-north", name: "North wall", a: [6000, 4000], b: [0, 4000] },
    { id: "wall-west", name: "West wall", a: [0, 4000], b: [0, 0] },
  ],
  openings: [
    { id: "door-d01", tag: "D01", wallId: "wall-south", kind: "door", offsetMm: 1500, widthMm: 900, heightMm: 2100, sillMm: 0 },
    { id: "void-v01", tag: "V01", wallId: "wall-north", kind: "void", offsetMm: 3000, widthMm: 1200, heightMm: 1200, sillMm: 800 },
  ],
  // One concave slab: a terrace apron round the building with a planter notch open to the south edge (x 2000..3000, z -1500..-800).
  slab: {
    id: "slab-terrace", thicknessMm: 150,
    points: [[-300, -1500], [2000, -1500], [2000, -800], [3000, -800], [3000, -1500], [6300, -1500], [6300, 4300], [-300, 4300]],
  },
};

const mm = (v) => v / 1000;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };

/** The camera, from three numbers the page reports (position, canvas pixels) and two the journey derives (target) and reads from the source (field of view 38 degrees). */
export function makeCamera({ position, target, fovDeg = 38, width, height }) {
  const zc = norm(sub(position, target)), xc = norm(cross([0, 1, 0], zc)), yc = cross(zc, xc);
  const tanHalf = Math.tan((fovDeg * Math.PI) / 360), aspect = width / height;
  return {
    position, target, width, height, fovDeg, zc, xc, yc, tanHalf, aspect,
    /** World ray for a pixel centre (i, j), i to the right, j down. */
    ray(i, j) {
      const nx = ((i + 0.5) / width) * 2 - 1, ny = 1 - ((j + 0.5) / height) * 2;
      const d = add(add(mul(xc, nx * tanHalf * aspect), mul(yc, ny * tanHalf)), mul(zc, -1));
      return { o: position, d: norm(d) };
    },
    /** Pixel (fractional) of a world point, or null behind the camera. */
    project(p) {
      const v = sub(p, position), x = dot(v, xc), y = dot(v, yc), z = dot(v, zc);
      if (z >= -1e-9) return null;
      return [((x / (-z) / (tanHalf * aspect)) * 0.5 + 0.5) * width - 0.5, (0.5 - (y / (-z) / tanHalf) * 0.5) * height - 0.5];
    },
  };
}

/** Convex polytope from (outward normal, offset) planes: inside is n.p <= d. Planes carry an optional tag ("cap" for a section plane). */
function polytope(id, cls, planes) { return { id, cls, planes }; }
function prism(id, cls, polygon, y0, y1) {
  // polygon: convex, plan metres [[x, z]...], any winding
  const area = polygon.reduce((s, p, i) => { const q = polygon[(i + 1) % polygon.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const ccw = area > 0, planes = [{ n: [0, 1, 0], d: y1 }, { n: [0, -1, 0], d: -y0 }];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const ex = b[0] - a[0], ez = b[1] - a[1];
    // For a counter-clockwise polygon in (x, z), the outward normal of an edge is (ez, -ex)
    const n = ccw ? [ez, 0, -ex] : [-ez, 0, ex], l = Math.hypot(n[0], n[2]);
    if (l < 1e-12) continue;
    const nn = [n[0] / l, 0, n[2] / l];
    planes.push({ n: nn, d: nn[0] * a[0] + nn[2] * a[1] });
  }
  return polytope(id, cls, planes);
}
function clipPolygon(polygon, keep) { // Sutherland-Hodgman against one half-plane: keep(p) >= 0
  const out = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length], va = keep(a), vb = keep(b);
    if (va >= 0) out.push(a);
    if ((va >= 0) !== (vb >= 0)) { const t = va / (va - vb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}

/** The ring of mitred walls as the plan polygons a person would draw them (outer rectangle, inner rectangle, joined on the diagonals), in metres. */
function wallPlanPolygons() {
  const t = mm(DESIGN.wallThicknessMm) / 2, W = mm(6000), D = mm(4000);
  const o0 = [-t, -t], o1 = [W + t, -t], o2 = [W + t, D + t], o3 = [-t, D + t], i0 = [t, t], i1 = [W - t, t], i2 = [W - t, D - t], i3 = [t, D - t];
  return { "wall-south": [o0, o1, i1, i0], "wall-east": [o1, o2, i2, i1], "wall-north": [o2, o3, i3, i2], "wall-west": [o3, o0, i0, i3] };
}

/** Every solid of the design as convex pieces: walls (split round their openings), the door's frame and leaf, and the three boxes the concave slab tiles into. */
export function designSolids() {
  const solids = [], H = mm(DESIGN.levelHeightMm), polys = wallPlanPolygons();
  for (const wall of DESIGN.walls) {
    const a = wall.a.map(mm), b = wall.b.map(mm), len = Math.hypot(b[0] - a[0], b[1] - a[1]), dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const along = (p) => (p[0] - a[0]) * dir[0] + (p[1] - a[1]) * dir[1];
    const openings = DESIGN.openings.filter((o) => o.wallId === wall.id);
    const pieces = [{ poly: polys[wall.id], y0: 0, y1: H, tag: "whole" }];
    let current = pieces;
    for (const o of openings) {
      const u0 = mm(o.offsetMm - o.widthMm / 2), u1 = mm(o.offsetMm + o.widthMm / 2), y0 = mm(o.sillMm), y1 = mm(o.sillMm + o.heightMm), next = [];
      for (const piece of current) {
        const lo = clipPolygon(piece.poly, (p) => u0 - along(p)), hi = clipPolygon(piece.poly, (p) => along(p) - u1), mid = clipPolygon(clipPolygon(piece.poly, (p) => along(p) - u0), (p) => u1 - along(p));
        if (lo.length >= 3) next.push({ poly: lo, y0: piece.y0, y1: piece.y1, tag: piece.tag + "+lo" });
        if (hi.length >= 3) next.push({ poly: hi, y0: piece.y0, y1: piece.y1, tag: piece.tag + "+hi" });
        if (mid.length >= 3) {
          if (y0 > piece.y0 + 1e-9) next.push({ poly: mid, y0: piece.y0, y1: Math.min(y0, piece.y1), tag: piece.tag + "+below" });
          if (y1 < piece.y1 - 1e-9) next.push({ poly: mid, y0: Math.max(y1, piece.y0), y1: piece.y1, tag: piece.tag + "+above" });
        }
      }
      current = next;
    }
    for (const piece of current) solids.push(prism(`${wall.id}:${piece.tag}`, "wall", piece.poly, piece.y0, piece.y1));
    // Door fixtures: jambs and head are 40 mm members the full wall thickness; the leaf is 40 mm thick, 40 mm inside each jamb, 5 mm above the floor and 45 mm short of the head.
    for (const o of openings.filter((x) => x.kind === "door")) {
      const t = mm(DESIGN.wallThicknessMm) / 2, c0 = mm(o.offsetMm - o.widthMm / 2), c1 = mm(o.offsetMm + o.widthMm / 2), top = mm(o.sillMm + o.heightMm), sill = mm(o.sillMm);
      const box = (id, u0, u1, y0, y1, half) => {
        const p0 = [a[0] + dir[0] * u0, a[1] + dir[1] * u0], p1 = [a[0] + dir[0] * u1, a[1] + dir[1] * u1], nrm = [-dir[1], dir[0]];
        return prism(id, "door", [[p0[0] - nrm[0] * half, p0[1] - nrm[1] * half], [p1[0] - nrm[0] * half, p1[1] - nrm[1] * half], [p1[0] + nrm[0] * half, p1[1] + nrm[1] * half], [p0[0] + nrm[0] * half, p0[1] + nrm[1] * half]], y0, y1);
      };
      solids.push(box(o.id + ":jamb-a", c0, c0 + 0.04, sill, top, t), box(o.id + ":jamb-b", c1 - 0.04, c1, sill, top, t), box(o.id + ":head", c0, c1, top - 0.04, top, t), box(o.id + ":leaf", c0 + 0.04, c1 - 0.04, sill + 0.005, top - 0.04, 0.02));
    }
  }
  const sy1 = 0, sy0 = -mm(DESIGN.slab.thicknessMm);
  const S = DESIGN.slab.points.map((p) => p.map(mm));
  const xs = [...new Set(S.map((p) => p[0]))].sort((x, y) => x - y);
  // The U-shaped slab tiles into three boxes: west of the notch, the strip beside the notch's back, east of the notch.
  const zmin = Math.min(...S.map((p) => p[1])), zmax = Math.max(...S.map((p) => p[1]));
  const notch = { x0: mm(2000), x1: mm(3000), zBack: mm(-800) };
  solids.push(
    prism("slab:west", "slab", [[xs[0], zmin], [notch.x0, zmin], [notch.x0, zmax], [xs[0], zmax]], sy0, sy1),
    prism("slab:notch-back", "slab", [[notch.x0, notch.zBack], [notch.x1, notch.zBack], [notch.x1, zmax], [notch.x0, zmax]], sy0, sy1),
    prism("slab:east", "slab", [[notch.x1, zmin], [xs[xs.length - 1], zmin], [xs[xs.length - 1], zmax], [notch.x1, zmax]], sy0, sy1),
  );
  return solids;
}

/** Group bounding box centre of the design, the point the viewer's Fit looks at (walls, door members, slab; no roof in this design). */
export function designCentre() {
  const S = DESIGN.slab.points.map((p) => p.map(mm)), t = mm(DESIGN.wallThicknessMm) / 2;
  const x0 = Math.min(...S.map((p) => p[0]), -t), x1 = Math.max(...S.map((p) => p[0]), mm(6000) + t);
  const z0 = Math.min(...S.map((p) => p[1]), -t), z1 = Math.max(...S.map((p) => p[1]), mm(4000) + t);
  const y0 = -mm(DESIGN.slab.thicknessMm), y1 = mm(DESIGN.levelHeightMm);
  return { centre: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [x1 - x0, y1 - y0, z1 - z0], groundY: y0 - 0.01 };
}

/**
 * Keep region of a section: the six-face box and/or one plane, as inside-planes (n.p <= d). `box` = { min:[x,y,z], max:[x,y,z] } in metres or null;
 * `plane` = { axis: 0|1|2, offset, keep: "positive"|"negative" } or null.
 */
export function keepPlanes(section) {
  const planes = [];
  if (section?.box) for (let k = 0; k < 3; k++) {
    const lo = [0, 0, 0], hi = [0, 0, 0]; lo[k] = -1; hi[k] = 1;
    planes.push({ n: lo, d: -section.box.min[k], cap: `box-min-${"xyz"[k]}` }, { n: hi, d: section.box.max[k], cap: `box-max-${"xyz"[k]}` });
  }
  if (section?.plane) {
    const n = [0, 0, 0]; n[section.plane.axis] = section.plane.keep === "positive" ? -1 : 1;
    planes.push({ n, d: section.plane.keep === "positive" ? -section.plane.offset : section.plane.offset, cap: "plane" });
  }
  return planes;
}

/** First surface a ray meets in the solids clipped by the keep region (the clipped solid is the solid intersected with the keep planes). */
export function castRay(solids, keep, ray, groundY) {
  let best = null;
  for (const s of solids) {
    let tIn = -Infinity, tOut = Infinity, inPlane = null;
    const all = keep.length ? [...s.planes, ...keep] : s.planes;
    let miss = false;
    for (const pl of all) {
      const nd = dot(pl.n, ray.d), no = dot(pl.n, ray.o) - pl.d;
      if (Math.abs(nd) < 1e-12) { if (no > 0) { miss = true; break; } continue; }
      const t = -no / nd;
      if (nd < 0) { if (t > tIn) { tIn = t; inPlane = pl; } } else if (t < tOut) tOut = t;
      if (tIn > tOut) { miss = true; break; }
    }
    if (miss || tOut < 0 || tIn < 0) continue;
    if (!best || tIn < best.t) best = { t: tIn, cls: s.cls, id: s.id, n: inPlane.n, cap: inPlane.cap ?? null, point: add(ray.o, mul(ray.d, tIn)) };
  }
  // Ground: the viewer's own plane a hair under the lowest geometry
  if (ray.d[1] < -1e-9) { const t = (groundY - ray.o[1]) / ray.d[1]; if (t > 0 && (!best || t < best.t)) best = { t, cls: "ground", id: "ground", n: [0, 1, 0], cap: null, point: add(ray.o, mul(ray.d, t)) }; }
  return best ?? { t: Infinity, cls: "sky", id: "sky", n: [0, 0, 0], cap: null, point: null };
}

/** Class of an observed RGB triple. Lifecycle colours the viewer paints by default: Existing #3b6f91 (walls), New #287a62 (slab), Repaired #a66d17 (door members). Everything pale is ground or sky. */
export function classifyRgb([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), sat = max === 0 ? 0 : (max - min) / max;
  if (sat < 0.16) return "light";
  let h;
  const d = max - min;
  if (max === r) h = ((g - b) / d) * 60; else if (max === g) h = (2 + (b - r) / d) * 60; else h = (4 + (r - g) / d) * 60;
  if (h < 0) h += 360;
  if (h >= 15 && h < 70) return "door";      // amber
  if (h >= 135 && h < 185) return "slab";    // teal green
  if (h >= 185 && h < 245) return "wall";    // blue
  return "other";
}
/** The class the ray caster expects the pixel to be painted with. */
export const expectedClass = (hit) => (hit.cls === "ground" || hit.cls === "sky" ? "light" : hit.cls);

/** The viewer's sun (Architect3D: DirectionalLight at (-12, 22, 15)). True when nothing in the clipped design stands between a surface point and the sun. */
export function sunVisible(solids, keep, point, n) {
  const L = norm([-12, 22, 15]);
  for (const [dx, dz] of [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) {
    const o = add(add(point, [dx, 0, dz]), mul(n, 0.004));
    const hit = castRay(solids, keep, { o, d: L }, -1e9);
    if (hit.t !== Infinity) return false;
  }
  return true;
}
