// R-04 independent half: the synthetic design as plain numbers, a textbook pinhole camera and a small convex-solid ray caster. Nothing here imports the app.
// It says, for a camera and a canvas size, which design object (wall, door, window, slab, roof) owns every pixel of an all-visible render, and it states
// the object sets that the visibility rules imply (kind, layer, phase) from the typed design alone. The journey reads the canvas back and compares.
//
// Units: the design is millimetres on the plan (x, y). World metres: X = plan x, Y = height, Z = plan y (the viewers' own convention; the journey
// re-checks it, because every pixel prediction fails if the camera or the axes are wrong).

export const DESIGN = {
  projectId: "r04-saved-views-fixture",
  name: "R-04 saved views fixture (synthetic)",
  levelId: "level-ground",
  levelHeightMm: 2700,
  wallThicknessMm: 200,
  // status: lifecycle tag of the object (null = no tag, shown as Unassigned). layer: the wall's one material layer (the name the viewers list as a layer).
  walls: [
    { id: "wall-a", name: "Brick wall A", a: [-1200, 0], b: [1200, 0], status: "existing", layer: { name: "Brickwork", hatch: "brick" } },
    { id: "wall-b", name: "Brick wall B", a: [2400, -3000], b: [2400, -600], status: "new", layer: { name: "Brickwork", hatch: "brick" } },
    { id: "wall-c", name: "Timber wall C", a: [3600, -3600], b: [6000, -3600], status: "new", layer: { name: "Timber cladding", hatch: "timber" } },
    { id: "wall-d", name: "Brick wall D", a: [7200, -6600], b: [7200, -4200], status: "demolished", layer: { name: "Brickwork", hatch: "brick" } },
    { id: "wall-e", name: "Face brick wall E", a: [8400, -7200], b: [10800, -7200], status: "repaired", layer: { name: "Face brick", hatch: "brick" } },
    { id: "wall-f", name: "Face brick wall F", a: [5700, 3900], b: [5700, 6300], status: null, layer: { name: "Face brick", hatch: "brick" } },
  ],
  openings: [
    { id: "door-d1", tag: "D1", wallId: "wall-a", kind: "door", offsetMm: 1200, widthMm: 1000, heightMm: 2100, sillMm: 0, status: "existing" },
    { id: "window-w1", tag: "W1", wallId: "wall-c", kind: "window", offsetMm: 1200, widthMm: 1600, heightMm: 1200, sillMm: 800, status: "new" },
  ],
  slabs: [
    { id: "slab-new", name: "New slab", points: [[7100, 2300], [9100, 2300], [9100, 4300], [7100, 4300]], thicknessMm: 150, status: "new", material: "Planting" },
    { id: "slab-old", name: "Existing slab", points: [[9500, 500], [11500, 500], [11500, 2500], [9500, 2500]], thicknessMm: 150, status: "existing", material: "Soil" },
  ],
  // A mono-pitch roof: the first edge (bottom, along x) is pitched, the other three are gables, so the roof is one plane rising from edge 0 inwards.
  roofs: [
    { id: "roof-main", name: "Carport roof", points: [[11900, -1300], [13900, -1300], [13900, 700], [11900, 700]], offsetMm: 2700, pitchDeg: 15, status: "new" },
  ],
};

/** The same design after the edit a person would make: the demolished wall D is deleted and a new timber wall G is drawn. */
export const EDITED = {
  ...DESIGN,
  walls: [
    ...DESIGN.walls.filter((w) => w.id !== "wall-d"),
    { id: "wall-g", name: "Timber wall G", a: [14100, -2100], b: [16500, -2100], status: "new", layer: { name: "Timber cladding", hatch: "timber" } },
  ],
};

const mm = (v) => v / 1000;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };

// ------------------------------------------------------------------------------------------------ the object sets the visibility rules imply
const phasesOf = (status) => (status === "new" ? ["proposed"] : status === "demolished" ? ["before"] : status === "existing" || status === "repaired" ? ["before", "proposed"] : ["unassigned"]);

/**
 * The kind, layers and phases each object belongs to, from the design alone. `viewer` picks the kind names the viewer lists: the design workspace has
 * Walls / Openings / Slabs / Roofs (doors and windows are both openings); the Model viewer has Wall / Door / Window / Slab / Roof.
 */
export function objectFacts(design, viewer) {
  return [
    ...design.walls.map((w) => ({ id: w.id, kind: "wall", layers: [w.layer.name], phases: phasesOf(w.status) })),
    ...design.openings.map((o) => ({ id: o.id, kind: viewer === "design" ? "opening" : o.kind, layers: [], phases: phasesOf(o.status) })),
    ...design.slabs.map((s) => ({ id: s.id, kind: "slab", layers: [], phases: phasesOf(s.status) })),
    ...design.roofs.map((r) => ({ id: r.id, kind: "roof", layers: [], phases: phasesOf(r.status) })),
  ];
}
/**
 * The ids left visible when the facets in `hidden` ("kind:wall", "layer:Brickwork", "phase:proposed") are switched off. Written from the sentence in the
 * viewer's own note, not from its code: an object goes if its kind or any of its layers is off, or if every phase it belongs to is off.
 */
export function expectedVisible(design, viewer, hidden) {
  const off = new Set(hidden);
  return objectFacts(design, viewer).filter((f) => !(off.has("kind:" + f.kind) || f.layers.some((l) => off.has("layer:" + l)) || f.phases.every((p) => off.has("phase:" + p)))).map((f) => f.id).sort();
}
/** The facet keys a viewer should list for this design, by group, from the typed design alone (sorted as plain strings; the journey compares as sets). */
export function expectedFacetKeys(design, viewer) {
  const facts = objectFacts(design, viewer), uniq = (xs) => [...new Set(xs)].sort();
  return {
    kind: uniq(facts.map((f) => "kind:" + f.kind)),
    layer: uniq(facts.flatMap((f) => f.layers.map((l) => "layer:" + l))),
    phase: uniq(facts.flatMap((f) => f.phases.map((p) => "phase:" + p))),
  };
}

// ------------------------------------------------------------------------------------------------ the camera (textbook pinhole)
/** position and the direction it looks along are known; fov in degrees (vertical); width, height in pixels. */
export function makeCamera({ position, look, fovDeg, width, height }) {
  const zc = norm(mul(look, -1)), xc = norm(cross([0, 1, 0], zc)), yc = cross(zc, xc);
  const tanHalf = Math.tan((fovDeg * Math.PI) / 360), aspect = width / height;
  return {
    position, width, height, fovDeg, zc, xc, yc, tanHalf, aspect,
    ray(i, j) {
      const nx = ((i + 0.5) / width) * 2 - 1, ny = 1 - ((j + 0.5) / height) * 2;
      return { o: position, d: norm(add(add(mul(xc, nx * tanHalf * aspect), mul(yc, ny * tanHalf)), mul(zc, -1))) };
    },
    project(p) {
      const v = sub(p, position), x = dot(v, xc), y = dot(v, yc), z = dot(v, zc);
      if (z >= -1e-9) return null;
      return [((x / -z / (tanHalf * aspect)) * 0.5 + 0.5) * width - 0.5, (0.5 - (y / -z / tanHalf) * 0.5) * height - 0.5];
    },
  };
}
/** The design workspace's first Fit looks along this fixed direction (0.85, 0.85, 1.15) from the position it reports; keyboard zoom moves along the same line. */
export const FIT_DIRECTION = norm([0.85, 0.85, 1.15]);

// ------------------------------------------------------------------------------------------------ solids: convex polytopes n.p <= d
const polytope = (id, planes) => ({ id, planes });
function box(id, lo, hi) {
  return polytope(id, [
    { n: [1, 0, 0], d: hi[0] }, { n: [-1, 0, 0], d: -lo[0] }, { n: [0, 1, 0], d: hi[1] }, { n: [0, -1, 0], d: -lo[1] }, { n: [0, 0, 1], d: hi[2] }, { n: [0, 0, -1], d: -lo[2] },
  ]);
}
/** A beam along the plan direction u (unit [ux, uz]) from distance u0 to u1 from the point a, thickness t centred on the line, from y0 to y1 (metres). Axis-aligned walls only. */
function beamBox(id, a, u, u0, u1, t, y0, y1) {
  const p0 = [a[0] + u[0] * u0, a[1] + u[1] * u0], p1 = [a[0] + u[0] * u1, a[1] + u[1] * u1];
  const lo = [Math.min(p0[0], p1[0]), y0, Math.min(p0[1], p1[1])], hi = [Math.max(p0[0], p1[0]), y1, Math.max(p0[1], p1[1])];
  const perp = [-u[1], u[0]]; // widen across the line by t / 2 each side
  for (const axis of [0, 2]) { const k = axis === 0 ? 0 : 1; const w = Math.abs(perp[k]) * t / 2; lo[axis] -= w; hi[axis] += w; }
  return box(id, lo, hi);
}

/** Every solid of the design as convex pieces tagged with the owning object id, in metres. */
export function designSolids(design) {
  const solids = [], H = mm(design.levelHeightMm), T = mm(design.wallThicknessMm);
  for (const wall of design.walls) {
    const a = wall.a.map(mm), b = wall.b.map(mm), len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const own = design.openings.filter((o) => o.wallId === wall.id);
    const cuts = own.map((o) => ({ id: o.id, u0: mm(o.offsetMm - o.widthMm / 2), u1: mm(o.offsetMm + o.widthMm / 2), y0: mm(o.sillMm), y1: mm(o.sillMm + o.heightMm) })).sort((p, q) => p.u0 - q.u0);
    let at = 0, n = 0;
    const piece = (u0, u1, y0, y1) => { if (u1 - u0 > 1e-9 && y1 - y0 > 1e-9) solids.push({ ...beamBox(`${wall.id}#${n++}`, a, u, u0, u1, T, y0, y1), owner: wall.id, kind: "wall" }); };
    for (const c of cuts) { piece(at, c.u0, 0, H); piece(c.u0, c.u1, 0, c.y0); piece(c.u0, c.u1, c.y1, H); at = c.u1; }
    piece(at, len, 0, H);
    for (const o of own) {
      const c = cuts.find((x) => x.id === o.id), jamb = 0.04, head = 0.04;
      const part = (u0, u1, t, y0, y1, tag) => solids.push({ ...beamBox(`${o.id}#${tag}`, a, u, u0, u1, t, y0, y1), owner: o.id, kind: "opening" });
      part(c.u0, c.u0 + jamb, T, c.y0, c.y1, "jamb-a"); part(c.u1 - jamb, c.u1, T, c.y0, c.y1, "jamb-b"); part(c.u0, c.u1, T, c.y1 - head, c.y1, "head");
      if (o.kind === "window") { part(c.u0, c.u1, T, c.y0, c.y0 + head, "sill"); part(c.u0, c.u1, 0.012, c.y0 + head, c.y1 - head, "glass"); }
      else part(c.u0 + jamb, c.u1 - jamb, 0.04, c.y0 + 0.005, c.y1 - 0.04, "leaf");
    }
  }
  for (const s of design.slabs) {
    const xs = s.points.map((p) => mm(p[0])), zs = s.points.map((p) => mm(p[1]));
    solids.push({ ...box(s.id, [Math.min(...xs), -mm(s.thicknessMm), Math.min(...zs)], [Math.max(...xs), 0, Math.max(...zs)]), owner: s.id, kind: "slab" });
  }
  for (const r of design.roofs) {
    const xs = r.points.map((p) => mm(p[0])), zs = r.points.map((p) => mm(p[1])), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const k = Math.tan((r.pitchDeg * Math.PI) / 180), y0 = mm(r.offsetMm);
    // the plane rises from the z0 edge: y = y0 + k (z - z0); a 12 mm sheet below it
    const nT = norm([0, 1, -k]), top = { n: nT, d: dot(nT, [x0, y0, z0]) }, bottom = { n: mul(nT, -1), d: -dot(nT, [x0, y0 - 0.012, z0]) };
    solids.push({ ...polytope(r.id, [top, bottom, { n: [1, 0, 0], d: x1 }, { n: [-1, 0, 0], d: -x0 }, { n: [0, 0, 1], d: z1 }, { n: [0, 0, -1], d: -z0 }]), owner: r.id, kind: "roof" });
  }
  return solids;
}

/** First hit of a ray on the solids and the ground plane (y = groundY): { owner, kind, t, n, solid }. */
export function castRay(solids, ray, groundY) {
  let best = { owner: null, kind: "sky", t: Infinity, n: [0, 1, 0], solid: null };
  if (ray.d[1] < -1e-12) { const t = (groundY - ray.o[1]) / ray.d[1]; if (t > 0) best = { owner: null, kind: "ground", t, n: [0, 1, 0], solid: null }; }
  for (const s of solids) {
    let tIn = -Infinity, tOut = Infinity, nIn = null, ok = true;
    for (const p of s.planes) {
      const den = dot(p.n, ray.d), dist = p.d - dot(p.n, ray.o);
      if (Math.abs(den) < 1e-12) { if (dist < 0) { ok = false; break; } continue; }
      const t = dist / den;
      if (den < 0) { if (t > tIn) { tIn = t; nIn = p.n; } } else if (t < tOut) tOut = t;
      if (tIn > tOut) { ok = false; break; }
    }
    if (ok && tOut > 0 && tIn > 1e-9 && tIn < best.t) best = { owner: s.owner, kind: s.kind, t: tIn, n: nIn, solid: s.id };
  }
  return best;
}

const faceOf = (n) => (n[0] > 0.99 ? 1 : n[0] < -0.99 ? 2 : n[1] > 0.99 ? 3 : n[1] < -0.99 ? 4 : n[2] > 0.99 ? 5 : n[2] < -0.99 ? 6 : 7);
/**
 * Which object owns each pixel of the all-visible picture for this camera and canvas: `owner` (index into `ids`, -1 for ground or sky) and `inner`, 1 where the
 * same solid piece and face own the pixel and its four neighbours two pixels away (so antialiasing at an edge never counts). `idx` lists the inner pixels.
 */
export function ownerMap(camera, solids, groundY) {
  const { width: w, height: h } = camera, ids = [...new Set(solids.map((s) => s.owner))], index = new Map(ids.map((id, k) => [id, k]));
  const owner = new Int16Array(w * h).fill(-1), piece = new Map(), pieceIds = new Int32Array(w * h).fill(-1);
  solids.forEach((s, k) => piece.set(s.id, k));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const hit = castRay(solids, camera.ray(i, j), groundY);
    if (hit.owner) { owner[j * w + i] = index.get(hit.owner); pieceIds[j * w + i] = piece.get(hit.solid) * 8 + faceOf(hit.n); }
  }
  const inner = new Uint8Array(w * h), idx = [];
  for (let j = 2; j < h - 2; j++) for (let i = 2; i < w - 2; i++) {
    const k = j * w + i, v = pieceIds[k];
    if (v >= 0 && pieceIds[k - 2] === v && pieceIds[k + 2] === v && pieceIds[k - 2 * w] === v && pieceIds[k + 2 * w] === v) { inner[k] = 1; idx.push(k); }
  }
  return { w, h, ids, owner, inner, idx };
}
