import { validateProject, type ArchitectProject, type Layer, type Point } from "../architect/model.ts";
import { buildHouseServicesKit } from "../architect/servicePoints.ts";
import { buildStructuralKit } from "../architect/structuralElements.ts";
type RoofEdge = ArchitectProject["roofs"][number]["edges"][number];

export type TemplateCategory = "residential" | "commercial" | "outbuilding" | "outdoor" | "fencing";

export type TemplateParamSpec = {
  name: string;
  label: string;
  unit: string;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
};

export type StarterTemplateSpec = {
  id: string;
  title: string;
  category: TemplateCategory;
  version: string;
  licence: string;
  supportsServicesKit: boolean;
  parameters: readonly TemplateParamSpec[];
  examples: readonly string[];
};

const PACK_VERSION = "0.2.0";
const PACK_LICENCE = "Original work for X-Ray by Looplet. Not derived from any client or designer drawing.";
const PACK_NOTE = "Template from X-Ray starter pack v0.2.0. Concept layout only — not certified; dimensions, structure and compliance require design review.";

type LayerSpec = Omit<Layer, "id">;

const mkLayer = (
  name: string,
  thickness: number,
  kind: Layer["kind"] = "solid",
  hatch: Layer["hatch"] = "none",
  densityKgM3: number | null = null,
): LayerSpec => ({
  name,
  thickness,
  kind,
  hatch,
  densityKgM3,
  rateM2: null,
  supplierReference: "",
  rateRevision: "",
  wastePercent: 0,
});

const WALL_TYPES: Record<string, LayerSpec[]> = {
  "brick-veneer-260": [
    mkLayer("Brickwork", 110, "solid", "brick", 1800),
    mkLayer("Cavity", 50, "void"),
    mkLayer("Timber stud", 90, "assembly"),
    mkLayer("Plasterboard", 10, "solid"),
  ],
  "timber-stud-90": [
    mkLayer("Plasterboard", 10, "solid"),
    mkLayer("Timber stud", 70, "assembly"),
    mkLayer("Plasterboard", 10, "solid"),
  ],
  "blockwork-200": [
    mkLayer("Concrete block", 190, "solid", "concrete", 2000),
    mkLayer("Render", 10, "solid"),
  ],
  "concrete-200": [mkLayer("Concrete", 200, "solid", "concrete", 2400)],
  "steel-shed-wall": [mkLayer("Steel cladding", 1, "solid"), mkLayer("Steel girt", 99, "assembly")],
  "curtain-wall-150": [
    mkLayer("Curtain wall glazing", 24, "solid", "glass"),
    mkLayer("Aluminium mullion frame", 126, "assembly"),
  ],
  "fence-colorbond-1800": [mkLayer("Steel sheet fence (Colorbond type)", 50, "solid")],
  "fence-post-rail": [mkLayer("Timber post and rail fence", 100, "solid")],
  "fence-pool-alu": [mkLayer("Aluminium pool fence", 50, "solid")],
  "balustrade-1000": [mkLayer("Balustrade", 50, "solid")],
  "masonry-pier": [mkLayer("Masonry pier", 300, "solid", "concrete", 2000)],
};

const uid = () => crypto.randomUUID();
const rect = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

function roofEdges(style: "hip" | "gable" | "skillion", pitch: number, n = 4, lowSide = 0): RoofEdge[] {
  if (style === "hip") return Array.from({ length: n }, () => ({ pitch, gable: false }));
  if (style === "gable") return Array.from({ length: n }, (_, i) => ({ pitch: i % 2 === 0 ? pitch : 0, gable: i % 2 === 1 }));
  return Array.from({ length: n }, (_, i) => ({ pitch: i === lowSide ? pitch : 0, gable: i !== lowSide }));
}

class DesignBuilder {
  project: ArchitectProject;
  private doorCount = 0;
  private windowCount = 0;

  constructor(name: string, projectId = "template-preview") {
    this.project = {
      schema: "xray.architect/v1",
      id: projectId,
      revision: 1,
      name,
      address: "",
      designRevision: "A",
      units: "mm",
      levels: [],
      walls: [],
      openings: [],
      slabs: [],
      roofs: [],
      lines: [],
      circles: [],
      arcs: [],
      grids: [],
      roomTags: [],
      dimensions: [],
      section: { a: [0, 1800], b: [9000, 1800] },
      landXml: { alignments: [], surfaces: [] },
      externalReferences: [],
      sheet: { size: "A3", scale: "100", number: "A-101", northAngle: 0, viewports: [] },
      notes: PACK_NOTE,
    };
  }

  level(name: string, elevation: number, height: number): string {
    const id = uid();
    this.project.levels.push({ id, name, elevation: Math.round(elevation), height: Math.round(height) });
    return id;
  }

  wall(levelId: string, a: Point, b: Point, height: number, wallType: string, name: string): string {
    const id = uid();
    const layers = (WALL_TYPES[wallType] ?? WALL_TYPES["timber-stud-90"]).map((l) => ({ ...l, id: uid() }));
    this.project.walls.push({
      id,
      revision: 1,
      levelId,
      name,
      a: [Math.round(a[0]), Math.round(a[1])],
      b: [Math.round(b[0]), Math.round(b[1])],
      height: Math.round(height),
      layers,
    });
    return id;
  }

  opening(
    wallId: string,
    kind: "door" | "window",
    offset: number,
    width: number,
    height: number,
    sill = 0,
    hinge: "left" | "right" = "left",
    swing: "in" | "out" = "in",
    explicitTag?: string,
  ): void {
    const num = kind === "door" ? ++this.doorCount : ++this.windowCount;
    const tag = explicitTag ?? `${kind === "door" ? "D" : "W"}${String(num).padStart(2, "0")}`;
    this.project.openings.push({
      id: uid(),
      revision: 1,
      wallId,
      tag,
      kind,
      offset: Math.round(offset),
      width: Math.round(width),
      height: Math.round(height),
      sill: Math.round(sill),
      hinge,
      swing,
      ...(kind === "door"
        ? { openingType: width >= 1800 ? "sliding" : width > 1200 ? "double" : "hinged" }
        : {}),
    });
  }

  slab(levelId: string, points: Point[], thickness: number, name: string, material = "Concrete", offset = 0): void {
    this.project.slabs.push({
      id: uid(),
      revision: 1,
      levelId,
      name,
      points: points.map(([x, y]) => [Math.round(x), Math.round(y)] as Point),
      thickness: Math.round(thickness),
      offset: Math.round(offset),
      material,
    });
  }

  roof(levelId: string, points: Point[], plate: number, edges: RoofEdge[], name = "Roof", eaves = 600): void {
    this.project.roofs.push({
      id: uid(),
      revision: 1,
      levelId,
      name,
      points: points.map(([x, y]) => [Math.round(x), Math.round(y)] as Point),
      offset: Math.round(plate),
      eaves: Math.round(eaves),
      fasciaHeight: 140,
      fasciaThickness: 20,
      gutterEnabled: true,
      gutterWidth: 125,
      gutterDepth: 90,
      gutterThickness: 1.2,
      edges,
    });
  }

  room(levelId: string, pt: Point, name: string): void {
    this.project.roomTags.push({
      id: uid(),
      revision: 1,
      point: [Math.round(pt[0]), Math.round(pt[1])],
      levelId,
      name,
    });
  }

  dim(wallId: string, offset = -700): void {
    this.project.dimensions.push({ id: uid(), revision: 1, wallId, offset });
  }
}

type Rect4 = [number, number, number, number];
type DoorSpec = [string, string, number] | [string, string, number, number];
type WindowSpec = [string, "N" | "S" | "E" | "W", number, number, number];

function scaleRooms(roomsMap: Record<string, Rect4>, sx: number, sy: number, grid = 10): Record<string, Rect4> {
  const q = (v: number) => Math.round((v / grid)) * grid;
  const out: Record<string, Rect4> = {};
  for (const [k, [a, b, c, d]] of Object.entries(roomsMap)) {
    out[k] = [q(a * sx), q(b * sy), q(c * sx), q(d * sy)];
  }
  return out;
}

function planFromRooms(
  D: DesignBuilder,
  lid: string,
  roomsMap: Record<string, Rect4>,
  extType: string,
  intType: string,
  height: number,
  doors: readonly DoorSpec[] = [],
  windows: readonly WindowSpec[] = [],
  tags = true,
) {
  const xs = [...new Set(Object.values(roomsMap).flatMap((r) => [r[0], r[2]]))].sort((a, b) => a - b);
  const ys = [...new Set(Object.values(roomsMap).flatMap((r) => [r[1], r[3]]))].sort((a, b) => a - b);
  const X0 = xs[0], X1 = xs[xs.length - 1], Y0 = ys[0], Y1 = ys[ys.length - 1];

  const ext = {
    S: D.wall(lid, [X0, Y0], [X1, Y0], height, extType, "External wall south"),
    E: D.wall(lid, [X1, Y0], [X1, Y1], height, extType, "External wall east"),
    N: D.wall(lid, [X1, Y1], [X0, Y1], height, extType, "External wall north"),
    W: D.wall(lid, [X0, Y1], [X0, Y0], height, extType, "External wall west"),
  };
  const walls: Array<[string, Point, Point]> = [
    [ext.S, [X0, Y0], [X1, Y0]],
    [ext.E, [X1, Y0], [X1, Y1]],
    [ext.N, [X1, Y1], [X0, Y1]],
    [ext.W, [X0, Y1], [X0, Y0]],
  ];

  // Elementary internal wall segments
  const segSet = new Set<string>();
  const segs: Array<["v" | "h", number, number, number]> = [];
  const addSeg = (orient: "v" | "h", c: number, a: number, b: number) => {
    const key = `${orient}:${c}:${a}:${b}`;
    if (segSet.has(key)) return;
    segSet.add(key);
    segs.push([orient, c, a, b]);
  };
  for (const [x0, y0, x1, y1] of Object.values(roomsMap)) {
    for (const x of [x0, x1]) {
      if (x === X0 || x === X1) continue;
      for (let i = 0; i < ys.length - 1; i++) {
        if (ys[i] >= y0 && ys[i + 1] <= y1) addSeg("v", x, ys[i], ys[i + 1]);
      }
    }
    for (const y of [y0, y1]) {
      if (y === Y0 || y === Y1) continue;
      for (let i = 0; i < xs.length - 1; i++) {
        if (xs[i] >= x0 && xs[i + 1] <= x1) addSeg("h", y, xs[i], xs[i + 1]);
      }
    }
  }

  // Merge collinear neighbour segments
  const merged: Array<["v" | "h", number, number, number]> = [];
  for (const orient of ["v", "h"] as const) {
    const byCoord = new Map<number, Array<[number, number]>>();
    for (const [o, c, a, b] of segs) {
      if (o !== orient) continue;
      const arr = byCoord.get(c) ?? [];
      arr.push([a, b]);
      byCoord.set(c, arr);
    }
    for (const c of [...byCoord.keys()].sort((a, b) => a - b)) {
      const parts = byCoord.get(c)!.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      let [curA, curB] = parts[0];
      for (let i = 1; i < parts.length; i++) {
        const [a, b] = parts[i];
        if (a === curB) curB = b;
        else {
          merged.push([orient, c, curA, curB]);
          curA = a;
          curB = b;
        }
      }
      merged.push([orient, c, curA, curB]);
    }
  }

  merged.forEach(([o, c, a, b], idx) => {
    const A: Point = o === "v" ? [c, a] : [a, c];
    const B: Point = o === "v" ? [c, b] : [b, c];
    const wid = D.wall(lid, A, B, height, intType, `Internal wall ${idx + 1}`);
    walls.push([wid, A, B]);
  });

  const host = (p: Point, q: Point): [string, number, number, number] => {
    const mx = (p[0] + q[0]) / 2;
    const my = (p[1] + q[1]) / 2;
    for (const [wid, A, B] of walls) {
      if (A[0] === B[0] && A[0] === p[0] && p[0] === q[0] && Math.min(A[1], B[1]) <= Math.min(p[1], q[1]) && Math.max(A[1], B[1]) >= Math.max(p[1], q[1])) {
        const o0 = Math.abs(p[1] - A[1]);
        const o1 = Math.abs(q[1] - A[1]);
        return [wid, Math.abs(my - A[1]), Math.min(o0, o1), Math.max(o0, o1)];
      }
      if (A[1] === B[1] && A[1] === p[1] && p[1] === q[1] && Math.min(A[0], B[0]) <= Math.min(p[0], q[0]) && Math.max(A[0], B[0]) >= Math.max(p[0], q[0])) {
        const o0 = Math.abs(p[0] - A[0]);
        const o1 = Math.abs(q[0] - A[0]);
        return [wid, Math.abs(mx - A[0]), Math.min(o0, o1), Math.max(o0, o1)];
      }
    }
    throw Error(`Template wall host not found for segment ${p.join(",")} - ${q.join(",")}`);
  };

  const sideSeg = (rName: string, side: string): [Point, Point] => {
    const [x0, y0, x1, y1] = roomsMap[rName];
    if (side === "S") return [[x0, y0], [x1, y0]];
    if (side === "N") return [[x0, y1], [x1, y1]];
    if (side === "W") return [[x0, y0], [x0, y1]];
    return [[x1, y0], [x1, y1]];
  };

  const used = new Map<string, Array<[number, number]>>();
  const place = (wid: string, mid: number, lo: number, hi: number, width: number): number | null => {
    const cands: number[] = [mid];
    for (let k = 1; k < 60; k++) cands.push(mid + k * 150, mid - k * 150);
    const prev = used.get(wid) ?? [];
    for (const c of cands) {
      const a0 = c - width / 2;
      const a1 = c + width / 2;
      if (a0 < lo + 100 || a1 > hi - 100) continue;
      if (prev.every(([u0, u1]) => a1 + 200 <= u0 || a0 - 200 >= u1)) {
        prev.push([a0, a1]);
        used.set(wid, prev);
        return c;
      }
    }
    return null;
  };

  for (const d of doors) {
    const [a, b, w] = d;
    const h = d.length > 3 ? d[3]! : 2100;
    let p: Point | null = null;
    let q: Point | null = null;
    if (b.startsWith("OUT:")) {
      [p, q] = sideSeg(a, b.slice(4));
    } else {
      const ra = roomsMap[a], rb = roomsMap[b];
      for (const x of [ra[0], ra[2]]) {
        if (x === rb[0] || x === rb[2]) {
          const lo = Math.max(ra[1], rb[1]);
          const hi = Math.min(ra[3], rb[3]);
          if (hi - lo >= w + 200) { p = [x, lo]; q = [x, hi]; }
        }
      }
      for (const y of [ra[1], ra[3]]) {
        if (y === rb[1] || y === rb[3]) {
          const lo = Math.max(ra[0], rb[0]);
          const hi = Math.min(ra[2], rb[2]);
          if (hi - lo >= w + 200) { p = [lo, y]; q = [hi, y]; }
        }
      }
      if (!p || !q) throw Error(`Rooms ${a} and ${b} share no edge long enough for a ${w} mm door`);
    }
    const [wid, off, lo, hi] = host(p, q);
    const c = place(wid, off, lo, hi, w);
    if (c === null) throw Error(`No clear wall for ${w} mm door between ${a} and ${b}`);
    D.opening(wid, "door", c, w, h, 0, "left", "in");
  }

  for (const [r, side, rawW, h, sill] of windows) {
    const [p, q] = sideSeg(r, side);
    const segLen = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const w = Math.min(rawW, segLen - 400);
    if (w < 400) continue;
    const [wid, off, lo, hi] = host(p, q);
    const c = place(wid, off, lo, hi, w);
    if (c === null) continue;
    D.opening(wid, "window", c, w, h, sill);
  }

  if (tags) {
    for (const [name, [x0, y0, x1, y1]] of Object.entries(roomsMap)) {
      D.room(lid, [(x0 + x1) / 2, (y0 + y1) / 2], name.split("#")[0]);
    }
  }
  D.dim(ext.S);
  D.dim(ext.E);
  return { ext, walls, bbox: [X0, Y0, X1, Y1] as Rect4 };
}

const P = (name: string, label: string, unit: string, defaultValue: number, min: number, max: number, step = 100): TemplateParamSpec => ({
  name,
  label,
  unit,
  defaultValue,
  min,
  max,
  step,
});

export const STARTER_TEMPLATES: readonly StarterTemplateSpec[] = [
  {
    id: "house-single-3bed",
    title: "Single-storey house, 3 bed",
    category: "residential",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: true,
    parameters: [
      P("width", "Width", "mm", 16000, 13000, 22000),
      P("depth", "Depth", "mm", 12000, 10000, 16000),
      P("ceiling", "Ceiling height", "mm", 2700, 2400, 3000),
      P("pitch", "Roof pitch", "deg", 22.5, 5, 35, 0.5),
      P("eaves", "Eaves", "mm", 600, 0, 900),
    ],
    examples: ["3 bedroom house", "simple brick veneer home with hip roof", "starter home 16 by 12"],
  },
  {
    id: "house-single-4bed",
    title: "Single-storey house, 4 bed",
    category: "residential",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: true,
    parameters: [
      P("width", "Width", "mm", 18000, 15000, 24000),
      P("depth", "Depth", "mm", 13000, 11000, 16000),
      P("ceiling", "Ceiling height", "mm", 2700, 2400, 3000),
      P("pitch", "Roof pitch", "deg", 22.5, 5, 35, 0.5),
    ],
    examples: ["4 bedroom single storey", "family home with study converted to bedroom 4"],
  },
  {
    id: "coastal-pavilion-2storey",
    title: "Coastal pavilion residence, 2 storey",
    category: "residential",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: true,
    parameters: [
      P("width", "Width", "mm", 16000, 13000, 22000),
      P("depth", "Depth", "mm", 13000, 11000, 18000),
      P("ceiling", "Ceiling height", "mm", 2850, 2400, 3300),
      P("balcony", "Upper balcony overhang", "mm", 2200, 1200, 3600, 100),
    ],
    examples: [
      "modern coastal two storey house",
      "brick podium with curved rendered upper balcony and timber battens",
      "architectural beach house with cantilevered balcony",
    ],
  },
  {
    id: "house-double-4bed",
    title: "Double-storey house, 4 bed",
    category: "residential",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: true,
    parameters: [
      P("width", "Width", "mm", 12000, 10000, 16000),
      P("depth", "Depth", "mm", 14000, 12000, 20000),
      P("ceiling", "Ceiling height", "mm", 2700, 2400, 3000),
      P("floor", "Floor zone", "mm", 300, 250, 450, 10),
    ],
    examples: ["two storey house with double garage", "narrow lot double storey"],
  },
  {
    id: "granny-flat-1bed",
    title: "Granny flat, 1 bed",
    category: "residential",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: true,
    parameters: [
      P("width", "Width", "mm", 10000, 7000, 12000),
      P("depth", "Depth", "mm", 6000, 5000, 8000),
      P("pitch", "Skillion pitch", "deg", 5, 2, 15, 0.5),
    ],
    examples: ["granny flat", "secondary dwelling 60 square metres", "backyard studio with bathroom"],
  },
  {
    id: "duplex-2x2bed",
    title: "Duplex, two 2-bed units",
    category: "residential",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: true,
    parameters: [
      P("unit_width", "Unit width", "mm", 9000, 8000, 12000),
      P("depth", "Depth", "mm", 12000, 11000, 16000),
    ],
    examples: ["duplex", "dual occupancy side by side", "two units with party wall"],
  },
  {
    id: "warehouse-unit-fitout",
    title: "Warehouse unit with office + amenities",
    category: "commercial",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: false,
    parameters: [
      P("width", "Width", "mm", 24000, 15000, 40000),
      P("depth", "Depth", "mm", 18000, 12000, 40000),
      P("height", "Wall height", "mm", 7000, 4500, 12000),
    ],
    examples: ["warehouse fit-out", "factory unit with office and toilets", "light industrial unit"],
  },
  {
    id: "office-fitout",
    title: "Office fit-out",
    category: "commercial",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: false,
    parameters: [
      P("width", "Width", "mm", 20000, 12000, 40000),
      P("depth", "Depth", "mm", 15000, 10000, 30000),
    ],
    examples: ["office fit-out", "open plan office with meeting rooms", "tenancy layout"],
  },
  {
    id: "retail-tenancy",
    title: "Retail tenancy",
    category: "commercial",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: false,
    parameters: [
      P("width", "Frontage", "mm", 10000, 6000, 20000),
      P("depth", "Depth", "mm", 20000, 12000, 40000),
    ],
    examples: ["shop fit-out", "retail tenancy with store and staff room"],
  },
  {
    id: "office-tower",
    title: "Office tower (core + curtain wall)",
    category: "commercial",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: false,
    parameters: [
      P("storeys", "Storeys", "count", 20, 2, 120, 1),
      P("plate", "Floor plate", "mm", 30000, 20000, 60000),
      P("core", "Core size", "mm", 10000, 6000, 20000),
      P("ff", "Floor to floor", "mm", 3600, 3000, 4500),
    ],
    examples: ["office tower", "high rise", "commercial building 20 storeys"],
  },
  {
    id: "steel-shed",
    title: "Steel shed, gable roof",
    category: "outbuilding",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: false,
    parameters: [
      P("width", "Width", "mm", 9000, 3000, 24000),
      P("depth", "Depth", "mm", 6000, 3000, 18000),
      P("wall_height", "Wall height", "mm", 3000, 2400, 6000),
      P("roller_door", "Roller door width", "mm", 3000, 2400, 6000),
    ],
    examples: ["shed", "garage shed with roller door", "farm shed"],
  },
  {
    id: "carport-double",
    title: "Double carport",
    category: "outbuilding",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: false,
    parameters: [
      P("width", "Width", "mm", 6000, 3000, 9000),
      P("depth", "Depth", "mm", 6000, 5000, 9000),
    ],
    examples: ["carport", "double carport skillion"],
  },
  {
    id: "deck-attached",
    title: "Attached timber deck",
    category: "outdoor",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: false,
    parameters: [
      P("width", "Width", "mm", 6000, 2000, 15000),
      P("depth", "Depth", "mm", 4000, 2000, 8000),
      P("deck_height", "Height above ground", "mm", 600, 150, 4000),
    ],
    examples: ["deck", "timber deck off the living room", "raised deck with balustrade"],
  },
  {
    id: "pool-with-fence",
    title: "Pool with pool fence",
    category: "outdoor",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: false,
    parameters: [
      P("pool_w", "Pool length", "mm", 8000, 4000, 15000),
      P("pool_d", "Pool width", "mm", 4000, 2500, 6000),
      P("margin", "Surround", "mm", 1500, 1000, 3000),
    ],
    examples: ["pool fence", "swimming pool with fencing"],
  },
  {
    id: "fence-colorbond",
    title: "Steel sheet fence run (Colorbond type)",
    category: "fencing",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: false,
    parameters: [
      P("length", "Length", "mm", 30000, 2400, 300000),
      P("height", "Height", "mm", 1800, 1200, 2400),
    ],
    examples: ["colorbond fence", "boundary fence 1.8 m", "82 m colorbond fence"],
  },
  {
    id: "fence-post-rail",
    title: "Timber post and rail fence run",
    category: "fencing",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: false,
    parameters: [
      P("length", "Length", "mm", 30000, 2400, 500000),
      P("height", "Height", "mm", 1200, 900, 1800),
    ],
    examples: ["post and rail fence", "rural fence", "farm boundary fence"],
  },
  {
    id: "entry-gate-set",
    title: "Entry gate set (piers + double gate + wings)",
    category: "fencing",
    version: PACK_VERSION,
    licence: PACK_LICENCE,
    supportsServicesKit: false,
    parameters: [
      P("gate", "Gate opening", "mm", 3600, 2400, 6000),
      P("pier", "Pier width", "mm", 600, 350, 1200, 50),
      P("wing", "Fence wing length", "mm", 4000, 0, 20000),
    ],
    examples: ["driveway entry gate", "double gate between brick piers"],
  },
];

function clampParam(spec: StarterTemplateSpec, params: Record<string, number>, name: string): number {
  const def = spec.parameters.find((p) => p.name === name);
  if (!def) return params[name] ?? 0;
  const raw = Number.isFinite(params[name]) ? params[name] : def.defaultValue;
  return Math.max(def.min, Math.min(def.max, raw));
}

function buildHouseSingle(
  spec: StarterTemplateSpec,
  projectId: string,
  params: Record<string, number>,
  bedrooms: 3 | 4,
): ArchitectProject {
  const width = clampParam(spec, params, "width");
  const depth = clampParam(spec, params, "depth");
  const ceiling = clampParam(spec, params, "ceiling");
  const pitch = clampParam(spec, params, "pitch");
  const eaves = spec.parameters.some((p) => p.name === "eaves") ? clampParam(spec, params, "eaves") : 600;
  const D = new DesignBuilder(`${bedrooms}-bed single-storey house`, projectId);
  const g = D.level("Ground", 0, ceiling);
  const s4 = bedrooms === 4 ? "Bedroom 4" : "Study";
  const base: Record<string, Rect4> = {
    "Living / Kitchen / Dining": [0, 0, 10500, 6300],
    [s4]: [10500, 0, 14200, 3000],
    Laundry: [10500, 3000, 14200, 6300],
    Entry: [14200, 0, 16000, 6300],
    Hall: [0, 6300, 16000, 7500],
    "Bedroom 1": [0, 7500, 4600, 12000],
    Ensuite: [4600, 7500, 6600, 12000],
    "Bedroom 2": [6600, 7500, 10000, 12000],
    Bathroom: [10000, 7500, 12400, 12000],
    "Bedroom 3": [12400, 7500, 16000, 12000],
  };
  const rooms = scaleRooms(base, width / 16000, depth / 12000);
  const doors: DoorSpec[] = [
    ["Entry", "OUT:S", 1020, 2340],
    ["Entry", "Hall", 820],
    ["Living / Kitchen / Dining", "Hall", 1200],
    ["Laundry", "Hall", 820],
    [s4, "Entry", 820],
    ["Bedroom 1", "Hall", 820],
    ["Ensuite", "Bedroom 1", 720],
    ["Bedroom 2", "Hall", 820],
    ["Bathroom", "Hall", 720],
    ["Bedroom 3", "Hall", 820],
    ["Living / Kitchen / Dining", "OUT:W", 2400, 2100],
  ];
  const windows: WindowSpec[] = [
    ["Living / Kitchen / Dining", "S", 3000, 2100, 300],
    [s4, "S", 1500, 1200, 900],
    ["Bedroom 1", "N", 1800, 1200, 900],
    ["Bedroom 2", "N", 1500, 1200, 900],
    ["Bedroom 3", "N", 1500, 1200, 900],
    ["Bathroom", "N", 600, 900, 1500],
    ["Ensuite", "N", 600, 900, 1500],
    ["Bedroom 3", "E", 1500, 1200, 900],
  ];
  const res = planFromRooms(D, g, rooms, "brick-veneer-260", "timber-stud-90", ceiling, doors, windows);
  const [X0, Y0, X1, Y1] = res.bbox;
  D.slab(g, rect(X0, Y0, X1, Y1), 100, "Ground slab");
  D.roof(g, rect(X0, Y0, X1, Y1), ceiling, roofEdges("hip", pitch), "Main roof", eaves);
  return D.project;
}

/**
 * Build a validated parametric xray.architect/v1 design from any starter template.
 * Residential templates optionally include the v0.2 house services kit (downpipes, taps, meter box, NBN, gas, HWU, AC).
 */
export function buildStarterTemplate(
  templateId: string,
  params: Record<string, number> = {},
  options: { projectId?: string; includeServicesKit?: boolean; includeGas?: boolean; includeStructuralKit?: boolean } = {},
): ArchitectProject {
  const spec = STARTER_TEMPLATES.find((t) => t.id === templateId);
  if (!spec) throw Error(`Unknown template "${templateId}".`);
  const projectId = options.projectId || "template-preview";
  let design: ArchitectProject;

  if (templateId === "house-single-3bed") {
    design = buildHouseSingle(spec, projectId, params, 3);
  } else if (templateId === "house-single-4bed") {
    design = buildHouseSingle(spec, projectId, params, 4);
  } else if (templateId === "coastal-pavilion-2storey") {
    const width = clampParam(spec, params, "width");
    const depth = clampParam(spec, params, "depth");
    const ceiling = clampParam(spec, params, "ceiling");
    const balcony = clampParam(spec, params, "balcony");
    const floorZone = 300;
    const ff = ceiling + floorZone;
    const D = new DesignBuilder("Coastal pavilion residence (2 storey)", projectId);
    const g = D.level("Ground podium", 0, ceiling);
    const u = D.level("Upper pavilion", ff, ceiling);
    const sx = width / 16000;
    const sy = depth / 13000;

    const ground = scaleRooms({
      Garage: [0, 0, 6200, 6200],
      "Entry / Stair": [6200, 0, 9600, 6200],
      "Guest / Study": [9600, 0, 16000, 6200],
      "Laundry / Bath": [0, 6200, 5200, 13000],
      "Media / Lounge": [5200, 6200, 16000, 13000],
    }, sx, sy);

    const upper = scaleRooms({
      "Living / Dining": [0, 0, 9600, 6800],
      Kitchen: [9600, 0, 16000, 6800],
      "Bedroom 2": [0, 6800, 5800, 13000],
      "Stair / Hall": [5800, 6800, 9600, 10000],
      "Bedroom 3": [9600, 6800, 16000, 10000],
      "Main Bedroom": [5800, 10000, 12800, 13000],
      "Ensuite / WIR": [12800, 10000, 16000, 13000],
    }, sx, sy);

    const tallDoorH = Math.min(2400, ceiling - 150);
    const livingWinH = Math.min(1800, ceiling - 500);
    const stdWinH = Math.min(1500, ceiling - 1050);

    const pg = planFromRooms(
      D,
      g,
      ground,
      "brick-veneer-260",
      "timber-stud-90",
      ceiling,
      [
        ["Garage", "OUT:S", 4800, Math.min(2100, ceiling - 200)],
        ["Entry / Stair", "OUT:S", 1200, tallDoorH],
        ["Garage", "Entry / Stair", 820],
        ["Guest / Study", "Entry / Stair", 820],
        ["Entry / Stair", "Media / Lounge", 1200],
        ["Laundry / Bath", "Media / Lounge", 820],
        ["Media / Lounge", "OUT:N", 3600, Math.min(2200, ceiling - 150)],
      ],
      [
        ["Guest / Study", "S", 2400, stdWinH, 900],
        ["Guest / Study", "E", 1800, stdWinH, 900],
        ["Laundry / Bath", "W", 900, Math.min(1000, ceiling - 1350), 1200],
        ["Media / Lounge", "E", 2400, stdWinH, 900],
      ],
    );

    planFromRooms(
      D,
      u,
      upper,
      "brick-veneer-260",
      "timber-stud-90",
      ceiling,
      [
        ["Living / Dining", "OUT:S", 3600, tallDoorH],
        ["Living / Dining", "Kitchen", 2400],
        ["Living / Dining", "Stair / Hall", 1200],
        ["Bedroom 2", "Stair / Hall", 820],
        ["Bedroom 3", "Stair / Hall", 820],
        ["Main Bedroom", "Stair / Hall", 920],
        ["Ensuite / WIR", "Main Bedroom", 820],
      ],
      [
        ["Living / Dining", "W", 3000, livingWinH, 450],
        ["Kitchen", "S", 3000, stdWinH, 900],
        ["Kitchen", "E", 2100, stdWinH, 900],
        ["Bedroom 2", "W", 1800, stdWinH, 900],
        ["Bedroom 3", "E", 1800, stdWinH, 900],
        ["Main Bedroom", "N", 2400, Math.min(1650, ceiling - 850), 700],
        ["Ensuite / WIR", "N", 900, Math.min(800, ceiling - 1550), 1400],
      ],
    );

    const [X0, Y0, X1, Y1] = pg.bbox;
    D.slab(g, rect(X0, Y0, X1, Y1), 120, "Ground podium slab", "Concrete");
    // Cantilevered upper floor slab + wrap-around coastal balcony overhang
    const balcY0 = Y0 - balcony;
    D.slab(u, rect(X0, balcY0, X1, Y1), 250, "Upper pavilion + cantilevered balcony slab", "Concrete", -250);
    // Low-pitch architectural flat/skillion roof extending over the balcony overhang
    D.roof(u, rect(X0, balcY0, X1, Y1), ceiling, roofEdges("skillion", 3, 4, 0), "Coastal parapet pavilion roof", 450);

    // Black vertical steel balustrade around the upper front balcony
    D.project.balustrades = [
      { a: [X0, balcY0] as Point, b: [X1, balcY0] as Point, name: "Front balcony balustrade" },
      { a: [X0, Y0] as Point, b: [X0, balcY0] as Point, name: "West balcony balustrade" },
      { a: [X1, balcY0] as Point, b: [X1, Y0] as Point, name: "East balcony balustrade" },
    ].map((seg) => ({
      id: uid(),
      revision: 1,
      levelId: u,
      name: seg.name,
      a: seg.a,
      b: seg.b,
      heightMm: 1050,
      style: "baluster" as const,
      offsetMm: 0,
    }));

    // Internal stair from Entry / Stair up to Stair / Hall
    const [sx0, , , ] = upper["Stair / Hall"];
    const risers = Math.max(12, Math.round(ff / 175));
    D.project.stairs = [
      {
        id: uid(),
        revision: 1,
        levelId: g,
        toLevelId: u,
        name: "Feature entry stair",
        layout: "straight",
        origin: [Math.round(sx0 + 300), Math.round(Y0 + 1200)],
        width: 1150,
        length: Math.max(2600, (risers - 1) * 255),
        riseMm: ff,
        riserCount: risers,
        goingMm: 255,
        cutUpperSlab: false,
      },
    ];
    design = D.project;
  } else if (templateId === "house-double-4bed") {
    const width = clampParam(spec, params, "width");
    const depth = clampParam(spec, params, "depth");
    const ceiling = clampParam(spec, params, "ceiling");
    const floor = clampParam(spec, params, "floor");
    const D = new DesignBuilder("4-bed double-storey house", projectId);
    const ff = ceiling + floor;
    const g = D.level("Ground", 0, ceiling);
    const u = D.level("Upper", ff, ceiling);
    const sx = width / 12000, sy = depth / 14000;
    const ground = scaleRooms({
      Garage: [0, 0, 6000, 6000],
      "Entry / Stair": [6000, 0, 9000, 6000],
      "Powder / Laundry": [9000, 0, 12000, 3000],
      Media: [9000, 3000, 12000, 6000],
      "Living / Kitchen / Dining": [0, 6000, 12000, 14000],
    }, sx, sy);
    const upper = scaleRooms({
      "Bedroom 2": [0, 0, 4000, 4500],
      "Bedroom 3": [4000, 0, 7600, 4500],
      "Stair / Landing": [7600, 0, 10600, 6000],
      Bathroom: [10600, 0, 12000, 6000],
      Hall: [0, 4500, 7600, 6000],
      "Bedroom 4": [0, 6000, 4000, 9000],
      Retreat: [4000, 6000, 10600, 9000],
      "WIR / Ensuite": [10600, 6000, 12000, 9000],
      "Main bedroom": [0, 9000, 12000, 14000],
    }, sx, sy);
    const pg = planFromRooms(D, g, ground, "brick-veneer-260", "timber-stud-90", ceiling,
      [["Garage", "OUT:S", 4800, 2100], ["Entry / Stair", "OUT:S", 1020, 2340], ["Garage", "Entry / Stair", 820],
       ["Powder / Laundry", "Entry / Stair", 820], ["Media", "Entry / Stair", 820], ["Entry / Stair", "Living / Kitchen / Dining", 1200],
       ["Living / Kitchen / Dining", "OUT:N", 3600, 2100]],
      [["Media", "E", 1500, 1200, 900], ["Living / Kitchen / Dining", "E", 2400, 1500, 900], ["Living / Kitchen / Dining", "W", 2400, 1500, 900]]);
    planFromRooms(D, u, upper, "brick-veneer-260", "timber-stud-90", ceiling,
      [["Bedroom 2", "Hall", 820], ["Bedroom 3", "Hall", 820], ["Stair / Landing", "Hall", 1000], ["Bathroom", "Stair / Landing", 720],
       ["Bedroom 4", "Hall", 820], ["Retreat", "Hall", 1200], ["Main bedroom", "Retreat", 820], ["WIR / Ensuite", "Main bedroom", 720]],
      [["Bedroom 2", "S", 1500, 1200, 900], ["Bedroom 3", "S", 1500, 1200, 900], ["Bedroom 4", "W", 1500, 1200, 900],
       ["Main bedroom", "N", 2400, 1500, 900], ["Bathroom", "E", 600, 900, 1500]]);
    const [X0, Y0, X1, Y1] = pg.bbox;
    D.slab(g, rect(X0, Y0, X1, Y1), 100, "Ground slab");
    const [sx0, , sx1, sy1] = upper["Stair / Landing"];
    D.slab(u, [[X0, Y0], [sx0, Y0], [sx0, sy1], [sx1, sy1], [sx1, Y0], [X1, Y0], [X1, Y1], [X0, Y1]], 250, "Upper floor (stair void)", "Concrete", -250);
    D.roof(u, rect(X0, Y0, X1, Y1), ceiling, roofEdges("hip", 22.5), "Main roof", 600);
    // Include real parametric stair matching floor-to-floor rise
    const risers = Math.max(12, Math.round(ff / 176.5));
    D.project.stairs = [{
      id: uid(),
      revision: 1,
      levelId: g,
      toLevelId: u,
      name: "Main stair",
      layout: "straight",
      origin: [Math.round(sx0 + 300), Math.round(Y0 + 800)],
      width: 1100,
      length: Math.max(2400, (risers - 1) * 250),
      riseMm: ff,
      riserCount: risers,
      goingMm: 250,
      cutUpperSlab: false,
    }];
    design = D.project;
  } else if (templateId === "granny-flat-1bed") {
    const width = clampParam(spec, params, "width");
    const depth = clampParam(spec, params, "depth");
    const pitch = clampParam(spec, params, "pitch");
    const D = new DesignBuilder("1-bed granny flat", projectId);
    const g = D.level("Ground", 0, 2700);
    const rooms = scaleRooms({ "Living / Kitchen": [0, 0, 6000, 6000], Bedroom: [6000, 2400, 10000, 6000], "Bathroom / Laundry": [6000, 0, 10000, 2400] }, width / 10000, depth / 6000);
    const res = planFromRooms(D, g, rooms, "brick-veneer-260", "timber-stud-90", 2700,
      [["Living / Kitchen", "OUT:S", 920, 2100], ["Bedroom", "Living / Kitchen", 820], ["Bathroom / Laundry", "Living / Kitchen", 720], ["Living / Kitchen", "OUT:N", 2400, 2100]],
      [["Living / Kitchen", "W", 1800, 1200, 900], ["Bedroom", "N", 1500, 1200, 900], ["Bedroom", "E", 1200, 1200, 900], ["Bathroom / Laundry", "E", 600, 900, 1500]]);
    const [X0, Y0, X1, Y1] = res.bbox;
    D.slab(g, rect(X0, Y0, X1, Y1), 100, "Ground slab");
    D.roof(g, rect(X0, Y0, X1, Y1), 2700, roofEdges("skillion", pitch, 4, 0), "Skillion roof", 450);
    design = D.project;
  } else if (templateId === "duplex-2x2bed") {
    const unitWidth = clampParam(spec, params, "unit_width");
    const depth = clampParam(spec, params, "depth");
    const D = new DesignBuilder("Duplex, 2 x 2-bed", projectId);
    const g = D.level("Ground", 0, 2700);
    const unit: Record<string, Rect4> = {
      "Living / Kitchen": [0, 0, 9000, 5500],
      Hall: [0, 5500, 9000, 6700],
      "Bedroom 1": [0, 6700, 4500, 12000],
      "Bath / Laundry": [4500, 6700, 6300, 12000],
      "Bedroom 2": [6300, 6700, 9000, 12000],
    };
    const scaled = scaleRooms(unit, unitWidth / 9000, depth / 12000);
    const rooms: Record<string, Rect4> = {};
    for (const [k, [a, b, c, d]] of Object.entries(scaled)) {
      rooms[`${k}#A`] = [a, b, c, d];
      rooms[`${k}#B`] = [2 * unitWidth - c, b, 2 * unitWidth - a, d];
    }
    const doors: DoorSpec[] = [];
    const windows: WindowSpec[] = [];
    for (const [s, out] of [["A", "W"], ["B", "E"]] as const) {
      doors.push([`Living / Kitchen#${s}`, "OUT:S", 1020, 2340], [`Living / Kitchen#${s}`, `Hall#${s}`, 1200],
        [`Bedroom 1#${s}`, `Hall#${s}`, 820], [`Bath / Laundry#${s}`, `Hall#${s}`, 720], [`Bedroom 2#${s}`, `Hall#${s}`, 820]);
      windows.push([`Living / Kitchen#${s}`, "S", 2400, 1500, 900], [`Living / Kitchen#${s}`, out, 1800, 1500, 900],
        [`Bedroom 1#${s}`, "N", 1500, 1200, 900], [`Bath / Laundry#${s}`, "N", 600, 900, 1500], [`Bedroom 2#${s}`, "N", 1500, 1200, 900]);
    }
    const res = planFromRooms(D, g, rooms, "brick-veneer-260", "timber-stud-90", 2700, doors, windows);
    for (const w of D.project.walls) {
      if (w.a[0] === w.b[0] && w.a[0] === unitWidth && Math.abs(w.b[1] - w.a[1]) > depth * 0.9) {
        w.name = "Party wall (fire separation)";
        w.layers = WALL_TYPES["blockwork-200"].map((l) => ({ ...l, id: uid() }));
      }
    }
    const [X0, Y0, X1, Y1] = res.bbox;
    D.slab(g, rect(X0, Y0, X1, Y1), 100, "Ground slab");
    D.roof(g, rect(X0, Y0, X1, Y1), 2700, roofEdges("hip", 22.5), "Main roof", 600);
    design = D.project;
  } else if (templateId === "warehouse-unit-fitout") {
    const width = clampParam(spec, params, "width");
    const depth = clampParam(spec, params, "depth");
    const height = clampParam(spec, params, "height");
    const D = new DesignBuilder("Warehouse unit with office and amenities", projectId);
    const g = D.level("Ground", 0, height);
    const rooms = scaleRooms({
      Office: [0, 0, 6000, 5000],
      Reception: [6000, 0, 10000, 5000],
      Kitchenette: [10000, 0, 13000, 5000],
      "WC 1": [13000, 0, 15000, 2500],
      "WC 2 (accessible)": [13000, 2500, 15000, 5000],
      Store: [15000, 0, 24000, 5000],
      "Production / Warehouse": [0, 5000, 24000, 18000],
    }, width / 24000, depth / 18000);
    const res = planFromRooms(D, g, rooms, "blockwork-200", "timber-stud-90", 2700,
      [["Reception", "OUT:S", 1020, 2340], ["Office", "Reception", 920], ["Kitchenette", "Reception", 920],
       ["Reception", "Production / Warehouse", 920], ["WC 1", "Kitchenette", 820], ["WC 2 (accessible)", "Production / Warehouse", 950],
       ["Store", "Production / Warehouse", 2400], ["Production / Warehouse", "OUT:N", 4000, 4200]],
      [["Office", "S", 2400, 1500, 900], ["Reception", "S", 2400, 1500, 900], ["Office", "W", 1800, 1200, 900]]);
    for (const w of D.project.walls) if (w.name.startsWith("External")) w.height = height;
    for (const o of D.project.openings) if (o.width === 4000) o.tag = "RD01";
    const [X0, Y0, X1, Y1] = res.bbox;
    D.slab(g, rect(X0, Y0, X1, Y1), 150, "Warehouse slab");
    D.roof(g, rect(X0, Y0, X1, Y1), height, roofEdges("skillion", 3, 4, 2), "Skillion roof", 300);
    design = D.project;
  } else if (templateId === "office-fitout") {
    const width = clampParam(spec, params, "width");
    const depth = clampParam(spec, params, "depth");
    const D = new DesignBuilder("Office fit-out", projectId);
    const g = D.level("Tenancy", 0, 3200);
    const rooms = scaleRooms({
      Reception: [0, 0, 5000, 4000],
      "Meeting 1": [5000, 0, 9000, 4000],
      "Meeting 2": [9000, 0, 13000, 4000],
      "Lounge / Breakout": [13000, 0, 20000, 4000],
      Corridor: [0, 4000, 20000, 5500],
      "Studio 1": [0, 11000, 4000, 15000],
      "Studio 2": [4000, 11000, 8000, 15000],
      "Office 3": [8000, 11000, 12000, 15000],
      "Office 4": [12000, 11000, 16000, 15000],
      "Comms / Store": [16000, 11000, 20000, 15000],
      "Desks / Open plan": [0, 5500, 20000, 11000],
    }, width / 20000, depth / 15000);
    const doors: DoorSpec[] = [
      ["Reception", "OUT:S", 1800, 2340], ["Reception", "Corridor", 1200], ["Meeting 1", "Corridor", 920],
      ["Meeting 2", "Corridor", 920], ["Lounge / Breakout", "Corridor", 1200], ["Desks / Open plan", "Corridor", 1800],
      ["Studio 1", "Desks / Open plan", 920], ["Studio 2", "Desks / Open plan", 920], ["Office 3", "Desks / Open plan", 920],
      ["Office 4", "Desks / Open plan", 920], ["Comms / Store", "Desks / Open plan", 920],
    ];
    const windows: WindowSpec[] = [
      ["Studio 1", "N", 2400, 1800, 600], ["Studio 2", "N", 2400, 1800, 600],
      ["Office 3", "N", 2400, 1800, 600], ["Office 4", "N", 2400, 1800, 600],
      ["Meeting 1", "S", 2400, 1800, 600], ["Meeting 2", "S", 2400, 1800, 600],
      ["Lounge / Breakout", "E", 2400, 1800, 600], ["Desks / Open plan", "W", 3000, 2000, 500],
    ];
    const res = planFromRooms(D, g, rooms, "blockwork-200", "timber-stud-90", 3200, doors, windows);
    const [X0, Y0, X1, Y1] = res.bbox;
    D.slab(g, rect(X0, Y0, X1, Y1), 150, "Tenancy floor (existing)");
    design = D.project;
  } else if (templateId === "retail-tenancy") {
    const width = clampParam(spec, params, "width");
    const depth = clampParam(spec, params, "depth");
    const D = new DesignBuilder("Retail tenancy", projectId);
    const g = D.level("Ground", 0, 3300);
    const rooms = scaleRooms({
      "Sales floor": [0, 0, 10000, 14000],
      Office: [0, 14000, 4000, 17000],
      "Staff / Kitchenette": [4000, 14000, 7000, 17000],
      "WC (accessible)": [7000, 14000, 10000, 17000],
      "Store / Loading": [0, 17000, 10000, 20000],
    }, width / 10000, depth / 20000);
    const res = planFromRooms(D, g, rooms, "blockwork-200", "timber-stud-90", 3300,
      [["Sales floor", "OUT:S", 2400, 2700], ["Office", "Sales floor", 920], ["Staff / Kitchenette", "Sales floor", 920],
       ["WC (accessible)", "Sales floor", 950], ["Store / Loading", "Office", 920], ["Store / Loading", "OUT:N", 2400, 2700]],
      [["Sales floor", "S", 3000, 2400, 300]]);
    const [X0, Y0, X1, Y1] = res.bbox;
    D.slab(g, rect(X0, Y0, X1, Y1), 150, "Tenancy floor (existing)");
    design = D.project;
  } else if (templateId === "office-tower") {
    const storeys = Math.round(clampParam(spec, params, "storeys"));
    const plate = clampParam(spec, params, "plate");
    const core = Math.min(clampParam(spec, params, "core"), plate - 4000);
    const ff = clampParam(spec, params, "ff");
    const D = new DesignBuilder(`${storeys}-storey office tower`, projectId);
    const outer = rect(0, 0, plate, plate);
    const c0 = (plate - core) / 2, c1 = (plate + core) / 2;
    const inner = rect(c0, c0, c1, c1);
    for (let i = 0; i < storeys; i++) {
      const lid = D.level(i === 0 ? "Ground" : `Level ${i}`, i * ff, ff);
      for (let k = 0; k < 4; k++) D.wall(lid, outer[k], outer[(k + 1) % 4], ff, "curtain-wall-150", `Facade L${i} ${k + 1}`);
      for (let k = 0; k < 4; k++) D.wall(lid, inner[k], inner[(k + 1) % 4], ff, "concrete-200", `Core L${i} ${k + 1}`);
      D.slab(lid, outer, 250, `Floor L${i}`);
      D.room(lid, [plate / 4, plate / 4], "OFFICE");
    }
    D.slab(D.project.levels[D.project.levels.length - 1].id, outer, 300, "Roof slab", "Concrete", ff);
    design = D.project;
  } else if (templateId === "steel-shed") {
    const width = clampParam(spec, params, "width");
    const depth = clampParam(spec, params, "depth");
    const wallHeight = clampParam(spec, params, "wall_height");
    const rollerDoor = Math.min(clampParam(spec, params, "roller_door"), width - 600);
    const D = new DesignBuilder("Steel shed, gable roof", projectId);
    const g = D.level("Ground", 0, wallHeight);
    const S = D.wall(g, [0, 0], [width, 0], wallHeight, "steel-shed-wall", "Front wall");
    const E = D.wall(g, [width, 0], [width, depth], wallHeight, "steel-shed-wall", "Right wall");
    D.wall(g, [width, depth], [0, depth], wallHeight, "steel-shed-wall", "Back wall");
    const W = D.wall(g, [0, depth], [0, 0], wallHeight, "steel-shed-wall", "Left wall");
    D.opening(S, "door", width / 2, rollerDoor, Math.min(wallHeight - 300, 2700), 0, "left", "in", "RD01");
    D.opening(E, "door", depth / 2, 820, Math.min(2040, wallHeight - 100));
    D.opening(W, "window", depth / 2, Math.min(1500, depth - 600), 900, Math.min(1200, wallHeight - 1000));
    D.slab(g, rect(0, 0, width, depth), 100, "Shed slab");
    D.roof(g, rect(0, 0, width, depth), wallHeight, roofEdges("gable", 11), "Gable roof", 150);
    D.room(g, [width / 2, depth / 2], "SHED");
    D.dim(S);
    D.dim(E);
    design = D.project;
  } else if (templateId === "carport-double") {
    const width = clampParam(spec, params, "width");
    const depth = clampParam(spec, params, "depth");
    const D = new DesignBuilder("Double carport", projectId);
    const g = D.level("Ground", 0, 2400);
    D.slab(g, rect(0, 0, width, depth), 100, "Carport slab");
    D.roof(g, rect(0, 0, width, depth), 2400, roofEdges("skillion", 3, 4, 0), "Carport roof", 150);
    D.project.columns = [
      [150, 150], [width - 150, 150], [150, depth - 150], [width - 150, depth - 150],
    ].map(([cx, cy], idx) => ({
      id: uid(),
      revision: 1,
      levelId: g,
      name: `Carport Post P${idx + 1}`,
      center: [cx, cy] as Point,
      shape: "square" as const,
      widthMm: 90,
      depthMm: 90,
      heightMm: 2400,
      material: "90×90 SHS Steel Post",
    }));
    D.room(g, [width / 2, depth / 2], "CARPORT");
    design = D.project;
  } else if (templateId === "deck-attached") {
    const width = clampParam(spec, params, "width");
    const depth = clampParam(spec, params, "depth");
    const deckHeight = clampParam(spec, params, "deck_height");
    const D = new DesignBuilder("Attached timber deck", projectId);
    const g = D.level("Ground", 0, 2700);
    D.slab(g, rect(0, 0, width, depth), 140, "Deck (timber boards on joists)", "Timber decking", deckHeight);
    if (deckHeight >= 1000) {
      D.project.balustrades = [
        { a: [0, 0] as Point, b: [width, 0] as Point, name: "Balustrade south" },
        { a: [width, 0] as Point, b: [width, depth] as Point, name: "Balustrade east" },
        { a: [0, depth] as Point, b: [0, 0] as Point, name: "Balustrade west" },
      ].map((seg) => ({
        id: uid(),
        revision: 1,
        levelId: g,
        name: seg.name,
        a: seg.a,
        b: seg.b,
        heightMm: 1000,
        style: "baluster" as const,
        offsetMm: deckHeight,
      }));
    }
    D.room(g, [width / 2, depth / 2], "DECK");
    design = D.project;
  } else if (templateId === "pool-with-fence") {
    const poolW = clampParam(spec, params, "pool_w");
    const poolD = clampParam(spec, params, "pool_d");
    const margin = clampParam(spec, params, "margin");
    const D = new DesignBuilder("Pool with pool fence", projectId);
    const g = D.level("Ground", 0, 2700);
    const W = poolW + 2 * margin, H = poolD + 2 * margin;
    D.slab(g, rect(margin, margin, margin + poolW, margin + poolD), 300, "Pool (water feature)", "Water");
    D.slab(g, rect(0, 0, W, H), 100, "Pool surround paving", "Pavers");
    const S = D.wall(g, [0, 0], [W, 0], 1200, "fence-pool-alu", "Pool fence south");
    D.wall(g, [W, 0], [W, H], 1200, "fence-pool-alu", "Pool fence east");
    D.wall(g, [W, H], [0, H], 1200, "fence-pool-alu", "Pool fence north");
    D.wall(g, [0, H], [0, 0], 1200, "fence-pool-alu", "Pool fence west");
    D.opening(S, "door", W - margin, 1000, 1150, 0, "left", "out", "G01");
    D.room(g, [W / 2, H / 2], "POOL");
    design = D.project;
  } else if (templateId === "fence-colorbond" || templateId === "fence-post-rail") {
    const length = clampParam(spec, params, "length");
    const height = clampParam(spec, params, "height");
    const kind = templateId === "fence-colorbond" ? "colorbond" : "post-rail";
    const D = new DesignBuilder(`Fence run, ${kind}`, projectId);
    const g = D.level("Ground", 0, height);
    const wt = kind === "colorbond" ? "fence-colorbond-1800" : "fence-post-rail";
    const w = D.wall(g, [0, 0], [length, 0], height, wt, `Fence ${kind}`);
    D.opening(w, "door", length / 2, 1000, height - 50, 0, "left", "out", "G01");
    D.dim(w, -600);
    design = D.project;
  } else {
    // entry-gate-set
    const gate = clampParam(spec, params, "gate");
    const pier = clampParam(spec, params, "pier");
    const wing = clampParam(spec, params, "wing");
    const D = new DesignBuilder("Entry gate set: piers, double gate, fence wings", projectId);
    const g = D.level("Ground", 0, 2100);
    let x = 0;
    if (wing >= 100) {
      D.wall(g, [x, 0], [x + wing, 0], 1800, "fence-colorbond-1800", "Fence wing west");
      x += wing;
    }
    D.wall(g, [x, 0], [x + pier, 0], 2100, "masonry-pier", "Masonry pier west");
    x += pier;
    const gw = D.wall(g, [x, 0], [x + gate + 200, 0], 1800, "fence-colorbond-1800", "Gate line (hinge zones)");
    D.opening(gw, "door", (gate + 200) / 2, gate, 1750, 0, "left", "in", "G01");
    x += gate + 200;
    D.wall(g, [x, 0], [x + pier, 0], 2100, "masonry-pier", "Masonry pier east");
    x += pier;
    if (wing >= 100) {
      D.wall(g, [x, 0], [x + wing, 0], 1800, "fence-colorbond-1800", "Fence wing east");
    }
    design = D.project;
  }

  // v0.2: Attach house services kit on residential templates when enabled (default ON)
  if (spec.supportsServicesKit && options.includeServicesKit !== false) {
    design.servicePoints = buildHouseServicesKit(design, { includeGas: options.includeGas !== false });
  }
  // S4: Attach structural footings/piers and roof trusses on residential house templates (default ON)
  if (spec.supportsServicesKit && options.includeStructuralKit !== false) {
    const struct = buildStructuralKit(design);
    if (struct.footings.length) design.footings = struct.footings;
    if (struct.trusses.length) design.trusses = struct.trusses;
  }

  return validateProject(design);
}
