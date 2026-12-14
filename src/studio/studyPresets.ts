import { parseStudyModel, type LocalStudy } from "./studyModel.ts";
import type { SourceBuilding } from "./sourceBuilding.ts";

export type StudyBackdropMode = "garden" | "street" | "none";

export type StudyParameters = {
  slope: number;
  depth: number;
  corner_radius: number;
  fin_pitch: number;
  clump_spread: number;
  overhang: number;
  seed_density: number;
  seed: number;
  backdrop: StudyBackdropMode;
};

export const STUDY_DEFAULT_PARAMETERS: StudyParameters = {
  slope: 0.168,
  depth: 9,
  corner_radius: 1.32,
  fin_pitch: 0.145,
  clump_spread: 1.0,
  overhang: 1.0,
  seed_density: 1.0,
  seed: 42,
  backdrop: "garden",
};

export type StudyPresetDefinition = {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  parameters: StudyParameters;
};

export const STUDY_PRESETS: readonly StudyPresetDefinition[] = [
  {
    id: "hillside-curved-lime",
    title: "Hillside Curved Lime (Garden)",
    subtitle: "Two-storey lime curve, bronze fins, dappled canopy & sloped verge",
    badge: "Garden + Street",
    parameters: { ...STUDY_DEFAULT_PARAMETERS },
  },
  {
    id: "hillside-street-verge",
    title: "Hillside Street & Verge",
    subtitle: "Clear street elevation, driveway crossfall, kerb & stepped entry",
    badge: "Streetscape",
    parameters: {
      slope: 0.14,
      depth: 9.5,
      corner_radius: 1.15,
      fin_pitch: 0.16,
      clump_spread: 0.9,
      overhang: 0.85,
      seed_density: 0.5,
      seed: 108,
      backdrop: "street",
    },
  },
  {
    id: "compact-corner-fin",
    title: "Compact Corner Fin Study",
    subtitle: "Tighter 7.5 m depth, crisp 0.65 m radius & close-pitch sun blades",
    badge: "Compact Study",
    parameters: {
      slope: 0.08,
      depth: 7.5,
      corner_radius: 0.65,
      fin_pitch: 0.095,
      clump_spread: 0.85,
      overhang: 0.8,
      seed_density: 0.75,
      seed: 24,
      backdrop: "garden",
    },
  },
];

const KIND = "xray.facade-study/v1";
const NOTE = "Authored exterior study. Inferred, uncalibrated, display only.";

const STUDY_MATERIALS: SourceBuilding["materials"] = {
  lime: { color: "#eee5da", roughness: 0.84 },
  opal: { color: "#ffdfa4", roughness: 0.55 },
  lining: { color: "#79684d", roughness: 0.95 },
  brick: { color: "#c89988", roughness: 0.78 },
  oak: { color: "#82451f", roughness: 0.63 },
  soffit: { color: "#b8844d", roughness: 0.66 },
  concrete: { color: "#dbd5cb", roughness: 0.89 },
  steel: { color: "#242421", roughness: 0.46, metalness: 0.32 },
  bronze: { color: "#504135", roughness: 0.56, metalness: 0.25 },
  frame: { color: "#24211c", roughness: 0.4, metalness: 0.36 },
  glass: { color: "#213338", roughness: 0.04, opacity: 0.68 },
  shadow: { color: "#191817", roughness: 0.97 },
  lawn: { color: "#c8bd74", roughness: 0.92 },
  asphalt: { color: "#716973", roughness: 0.89 },
  "concrete-path": { color: "#cec6be", roughness: 0.82 },
  "concrete-kerb": { color: "#9d9a99", roughness: 0.79 },
  "garden-mulch": { color: "#493425", roughness: 1 },
  "garden-bark": { color: "#4b3e2d", roughness: 0.94 },
  "garden-fern": { color: "#374421", roughness: 0.85 },
  "garden-canopy": { color: "#43532b", roughness: 0.78 },
  "garden-olive": { color: "#606c36", roughness: 0.8 },
  "garden-sage": { color: "#68784d", roughness: 0.84 },
  "garden-lime": { color: "#899447", roughness: 0.8 },
};

function clampStudyParams(raw: StudyParameters): StudyParameters {
  const clamp = (v: number, lo: number, hi: number, fallback: number) =>
    Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
  return {
    slope: clamp(raw.slope, 0, 0.2, STUDY_DEFAULT_PARAMETERS.slope),
    depth: clamp(raw.depth, 6, 12, STUDY_DEFAULT_PARAMETERS.depth),
    corner_radius: clamp(raw.corner_radius, 0.45, 1.8, STUDY_DEFAULT_PARAMETERS.corner_radius),
    fin_pitch: clamp(raw.fin_pitch, 0.085, 0.28, STUDY_DEFAULT_PARAMETERS.fin_pitch),
    clump_spread: clamp(raw.clump_spread, 0.6, 1.5, STUDY_DEFAULT_PARAMETERS.clump_spread),
    overhang: clamp(raw.overhang, 0.5, 1.5, STUDY_DEFAULT_PARAMETERS.overhang),
    seed_density: clamp(raw.seed_density, 0, 1.5, STUDY_DEFAULT_PARAMETERS.seed_density),
    seed: Number.isFinite(raw.seed) ? Math.max(0, Math.min(999_999, Math.round(raw.seed))) : 42,
    backdrop: raw.backdrop === "street" || raw.backdrop === "none" ? raw.backdrop : "garden",
  };
}

function siteGrade(x: number, z: number, slope: number): number {
  const verge = Math.min(1, Math.max(0, (z - 1.65) / 4.55));
  return slope * (x - 0.34 * verge * (x + 8.75)) - 0.65 - 0.062 * z;
}

function siteSurface(x: number, z: number, slope: number): number {
  const offset = Math.abs(x + 8.75) - 1.75;
  const across = Math.min(1, Math.max(0, offset / 0.5));
  const along = Math.min(1, Math.max(0, (z - 1.65) / 4.55, (1.5 - z) / 1.5));
  const crossfall = slope * (-8.75 - x) * (1 - across) * (1 - along);
  const ripples = 0.033 * Math.sin(1.15 * x + z) + 0.014 * Math.sin(2.6 * x - z * 1.4);
  return siteGrade(x, z, slope) + crossfall + ripples * across * Math.min(1, Math.max(0, z - 1.65), 6.2 - z);
}

class MeshAccumulator {
  points: [number, number, number][] = [];
  faces: number[] = [];

  box(left: number, right: number, lo: number, hi: number, back: number, front: number): this {
    if (!(left < right && lo < hi && back < front)) return this;
    return this.slab(
      [
        [left, back],
        [left, front],
        [right, front],
        [right, back],
      ],
      lo,
      hi,
    );
  }

  slab(rawRing: readonly [number, number][], lo: number, hi: number): this {
    if (rawRing.length < 3 || !(lo < hi)) return this;
    let ring = [...rawRing];
    let area = 0;
    for (let i = 0; i < ring.length; i++) {
      const [ax, az] = ring[i]!;
      const [bx, bz] = ring[(i + 1) % ring.length]!;
      area += ax * bz - az * bx;
    }
    if (area > 0) ring = ring.reverse();

    const base = this.points.length;
    const n = ring.length;
    for (const [x, z] of ring) this.points.push([x, lo, z]);
    for (const [x, z] of ring) this.points.push([x, hi, z]);

    // Ear-clipping / fan triangulation for simple convex/arc rings
    const cap = earClipXZ(ring);
    for (let i = 0; i < cap.length; i += 3) {
      const a = base + cap[i]!;
      const b = base + cap[i + 1]!;
      const c = base + cap[i + 2]!;
      this.faces.push(a, c, b, a + n, b + n, c + n);
    }
    for (let i = 0; i < n; i++) {
      const a = base + i;
      const b = base + ((i + 1) % n);
      this.faces.push(a, b, b + n, a, b + n, a + n);
    }
    return this;
  }

  grid(xs: readonly number[], zs: readonly number[], heightFn: (x: number, z: number) => number): this {
    if (xs.length < 2 || zs.length < 2) return this;
    let n = this.points.length;
    const w = xs.length;
    for (const z of zs) {
      for (const x of xs) {
        this.points.push([x, heightFn(x, z), z]);
      }
    }
    for (let r = 0; r < zs.length - 1; r++) {
      for (let i = n; i < n + w - 1; i++) {
        this.faces.push(i, i + w, i + 1, i + 1, i + w, i + w + 1);
      }
      n += w;
    }
    return this;
  }

  /** Gracefully arching 4-segment tapered ornamental fountain-grass blade ribbon. */
  archedBlade(
    ox: number,
    oy: number,
    oz: number,
    yaw: number,
    reach: number,
    height: number,
    baseWidth = 0.028,
    droop = 0.24,
  ): this {
    const segs = 4;
    const ca = Math.cos(yaw);
    const sa = Math.sin(yaw);
    const tx = -sa;
    const tz = ca;
    const base = this.points.length;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const w = baseWidth * (1 - t * 0.9);
      const r = reach * Math.pow(t, 1.18);
      const y = oy + Math.sin(t * Math.PI * 0.72) * height - droop * height * t * t;
      const cx = ox + ca * r;
      const cz = oz + sa * r;
      this.points.push(
        [cx - tx * w * 0.5, y, cz - tz * w * 0.5],
        [cx + tx * w * 0.5, y, cz + tz * w * 0.5],
      );
    }
    for (let i = 0; i < segs; i++) {
      const a = base + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      this.faces.push(a, b, d, a, d, c, a, d, b, a, c, d);
    }
    return this;
  }

  /** Tapered 6-sided organic trunk or forked eucalyptus limb segment. */
  branch(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    r0: number,
    r1: number,
  ): this {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return this;
    const nx = dx / len;
    const ny = dy / len;
    const nz = dz / len;
    const refX = Math.abs(ny) < 0.9 ? 0 : 1;
    const refY = Math.abs(ny) < 0.9 ? 1 : 0;
    let ux = ny * 0 - nz * refY;
    let uy = nz * refX - nx * 0;
    let uz = nx * refY - ny * refX;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    ux /= uLen;
    uy /= uLen;
    uz /= uLen;
    const vx = ny * uz - nz * uy;
    const vy = nz * ux - nx * uz;
    const vz = nx * uy - ny * ux;

    const sides = 6;
    const base = this.points.length;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      this.points.push([
        x0 + (ux * c + vx * s) * r0,
        y0 + (uy * c + vy * s) * r0,
        z0 + (uz * c + vz * s) * r0,
      ]);
    }
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      this.points.push([
        x1 + (ux * c + vx * s) * r1,
        y1 + (uy * c + vy * s) * r1,
        z1 + (uz * c + vz * s) * r1,
      ]);
    }
    for (let i = 0; i < sides; i++) {
      const ni = (i + 1) % sides;
      const a = base + i;
      const b = base + ni;
      const c = base + sides + i;
      const d = base + sides + ni;
      this.faces.push(a, b, d, a, d, c);
    }
    return this;
  }

  /** Airy crossed slender eucalyptus leaf-sprig blades (eliminates blocky diamond octahedrons). */
  leafSprig(
    cx: number,
    cy: number,
    cz: number,
    yaw: number,
    pitch: number,
    length: number,
    width: number,
  ): this {
    const cyaw = Math.cos(yaw);
    const syaw = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const fx = cyaw * cp;
    const fy = sp;
    const fz = syaw * cp;
    const rx = -syaw;
    const rz = cyaw;
    const base = this.points.length;
    this.points.push(
      [cx - fx * length * 0.45, cy - fy * length * 0.45, cz - fz * length * 0.45],
      [cx + rx * width * 0.5, cy + 0.015, cz + rz * width * 0.5],
      [cx + fx * length * 0.55, cy + fy * length * 0.55, cz + fz * length * 0.55],
      [cx - rx * width * 0.5, cy + 0.015, cz - rz * width * 0.5],
    );
    this.faces.push(
      base + 0, base + 1, base + 2,
      base + 0, base + 2, base + 3,
      base + 0, base + 2, base + 1,
      base + 0, base + 3, base + 2,
    );
    return this;
  }
}

function earClipXZ(ring: readonly [number, number][]): number[] {
  const n = ring.length;
  if (n === 3) return [0, 1, 2];
  if (n === 4) return [0, 1, 2, 0, 2, 3];
  const indices = Array.from({ length: n }, (_, i) => i);
  const out: number[] = [];
  let guard = n * n;
  while (indices.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let i = 0; i < indices.length; i++) {
      const i0 = indices[(i - 1 + indices.length) % indices.length]!;
      const i1 = indices[i]!;
      const i2 = indices[(i + 1) % indices.length]!;
      const a = ring[i0]!;
      const b = ring[i1]!;
      const c = ring[i2]!;
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross >= -1e-9) continue;
      let contains = false;
      for (let k = 0; k < indices.length; k++) {
        const idx = indices[k]!;
        if (idx === i0 || idx === i1 || idx === i2) continue;
        const p = ring[idx]!;
        if (pointInTriangle(p, a, b, c)) {
          contains = true;
          break;
        }
      }
      if (!contains) {
        out.push(i0, i1, i2);
        indices.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) break;
  }
  if (indices.length === 3) out.push(indices[0]!, indices[1]!, indices[2]!);
  return out;
}

function pointInTriangle(
  p: readonly [number, number],
  a: readonly [number, number],
  b: readonly [number, number],
  c: readonly [number, number],
): boolean {
  const s1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const s2 = (c[0] - b[0]) * (p[1] - b[1]) - (c[1] - b[1]) * (p[0] - b[0]);
  const s3 = (a[0] - c[0]) * (p[1] - c[1]) - (a[1] - c[1]) * (p[0] - c[0]);
  return s1 <= 0 && s2 <= 0 && s3 <= 0;
}

function arcPoints(
  cx: number,
  cz: number,
  r: number,
  start: number,
  end: number,
  segments = 24,
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const a = start + ((end - start) * i) / segments;
    pts.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
  }
  return pts;
}

function outlineRing(
  left: number,
  right: number,
  back: number,
  front: number,
  r: number,
  other = 0.34,
): [number, number][] {
  return [
    [left, back],
    ...arcPoints(left + r, front - r, r, Math.PI, Math.PI / 2, 20),
    ...arcPoints(right - other, front - other, other, Math.PI / 2, 0, 8),
    [right, back],
  ];
}

function mulberry32(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fnv1aHex64(text: string): string {
  // Deterministic 64-hex digest for synchronous preset construction (replaced by SHA-256 in async wrapper).
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  const chunk = `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
  return chunk.repeat(4);
}

/**
 * Synchronously generates a deterministic, inferred-only `xray.facade-study/v1` scene
 * matching the Python `xray.facade_study` parameters and validated through `parseStudyModel`.
 */
export function buildParametricStudyModel(rawParams: StudyParameters): SourceBuilding {
  const spec = clampStudyParams(rawParams);
  const objects: SourceBuilding["objects"] = [];
  let windowsCount = 0;

  const pushPart = (
    id: string,
    category: SourceBuilding["objects"][number]["category"],
    label: string,
    mesh: MeshAccumulator,
    material: string,
    level: "ground" | "upper" | "roof" = "ground",
    zOffset = 0,
  ) => {
    if (!mesh.points.length || !mesh.faces.length) return;
    const positions: number[] = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [px, rawY, pz] of mesh.points) {
      const py = level === "upper" || level === "roof" ? rawY - 0.085 * Math.max(0, rawY - 2.56) : rawY;
      const x = Math.round(px * 10000) / 10000;
      const y = Math.round(py * 10000) / 10000;
      const z = Math.round((pz + zOffset) * 10000) / 10000;
      positions.push(x, y, z);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const region: [number, number, number, number] = [
      Math.max(0, Math.round((594 + minX * 24 - 1) * 100) / 100),
      Math.max(0, Math.round((550 - maxY * 24 - 1) * 100) / 100),
      Math.min(1191, Math.round((594 + maxX * 24 + 1) * 100) / 100),
      Math.min(842, Math.round((550 - minY * 24 + 1) * 100) / 100),
    ];
    if (region[2] <= region[0]) region[2] = Math.min(1191, region[0] + 1);
    if (region[3] <= region[1]) region[3] = Math.min(842, region[1] + 1);

    objects.push({
      id,
      label,
      category,
      level,
      material,
      positions,
      indices: [...mesh.faces],
      evidenceState: "inferred",
      note: NOTE,
      sourceRefs: [
        {
          page: 1,
          region,
          evidenceState: "inferred",
          note: NOTE,
        },
      ],
    });
  };

  const addFins = (
    id: string,
    mat: string,
    left: number,
    right: number,
    lo: number,
    hi: number,
    z: number,
    depth: number,
    width: number,
    pitch: number,
    level: "ground" | "upper" = "upper",
    zOffset = 0,
  ) => {
    const m = new MeshAccumulator();
    const count = Math.max(2, Math.round((right - left - width) / pitch) + 1);
    for (let i = 0; i < count; i++) {
      const x = left + ((right - left - width) * i) / (count - 1);
      m.box(x, x + width, lo, hi, z, z + depth);
    }
    pushPart(id, "trim", id.replace(/-/g, " "), m, mat, level, zOffset);
  };

  const addWall = (
    id: string,
    left: number,
    right: number,
    bottom: number,
    top: number,
    material: string,
    level: "ground" | "upper",
    openings: Array<[string, number, number, number, number, number]>,
    front = 0,
  ) => {
    const piers = new MeshAccumulator();
    let x = left;
    for (const [name, a, b, sill, head, panels] of openings) {
      if (x < a) piers.box(x, a, bottom, top, -0.28, 0);
      if (sill > bottom) piers.box(a, b, bottom, sill, -0.28, 0);
      if (head < top) piers.box(a, b, head, top, -0.28, 0);
      x = b;
      if (panels === 0) {
        pushPart(name, "door", "Entrance", new MeshAccumulator().box(a, b, sill, head, -0.17, -0.105), "oak", level, front);
        addFins("entry-flutes", "oak", a + 0.01, b - 0.01, sill, head, -0.105, 0.037, 0.059, 0.072, level, front);
        pushPart("entry-pull", "trim", "Entry pull", new MeshAccumulator().box(a + 0.095, a + 0.117, 0.65, 1.36, -0.08, -0.015), "steel", level, front);
        continue;
      }
      windowsCount += 1;
      pushPart(`${name}-sill`, "trim", `${name} sill`, new MeshAccumulator().box(a - 0.03, b + 0.03, sill - 0.036, sill, -0.07, 0.055), "bronze", level, front);
      const frame = new MeshAccumulator();
      const t = 0.052;
      frame.box(a, b, sill, sill + t, -0.19, -0.065);
      frame.box(a, b, head - t, head, -0.19, -0.065);
      for (let i = 0; i <= panels; i++) {
        const jamb = a + ((b - a - t) * i) / panels;
        frame.box(jamb, jamb + t, sill + t, head - t, -0.19, -0.065);
      }
      pushPart(`${name}-reveal`, "trim", `${name} reveal`, frame, "frame", level, front);
      pushPart(name, "window", `${name} glazing`, new MeshAccumulator().box(a + t, b - t, sill + t, head - t, -0.148, -0.134), "glass", level, front);
      pushPart(`${name}-return`, "fixture", `${name} return`, new MeshAccumulator().box(a - 0.03, b + 0.03, sill, head, -0.82, -0.79), "shadow", level, front);
    }
    if (x < right) piers.box(x, right, bottom, top, -0.28, 0);
    pushPart(id, "wall", id.replace(/-/g, " "), piers, material, level, front);
  };

  // 1. Structural shell & curved lime upper form
  const d = spec.depth;
  const r = spec.corner_radius;
  for (const [level, bottom, top, mat] of [
    ["ground", -3.15, 2.16, "brick"],
    ["upper", 2.56, 5.25, "lime"],
  ] as const) {
    const west = level === "upper" ? -8.53 : -8.68;
    const retWest = level === "upper" ? -2.15 : -1.35;
    pushPart(`${level}-west`, "wall", `${level} west wall`, new MeshAccumulator().box(west, west + 0.23, bottom, top, -d + 0.23, retWest), mat, level);
    pushPart(`${level}-east`, "wall", `${level} east wall`, new MeshAccumulator().box(9.77, 10, bottom, top, -d + 0.23, -0.28), mat, level);
    pushPart(`${level}-rear`, "wall", `${level} rear wall`, new MeshAccumulator().box(west, 10, bottom, top, -d, -d + 0.23), mat, level);
  }
  pushPart("entry-floor", "slab", "Entry floor", new MeshAccumulator().box(-8.45, 9.77, -0.19, 0, -d + 0.23, -0.28), "concrete", "ground");

  addWall("west-recess", -8.68, -7.16, -3.15, 2.16, "brick", "ground", [["porch-light", -8.61, -7.23, 0.14, 2.09, 2]], -1.07);
  pushPart("porch-return", "wall", "Porch return", new MeshAccumulator().box(-7.35, -7.16, -3.15, 2.16, -1.07, 0), "brick", "ground");
  addWall("garden-masonry", -7.16, 4.15, -3.15, 2.16, "brick", "ground", [
    ["entrance", -3.39, -2.1, 0, 2.12, 0],
    ["living-west", -0.55, 0.62, 0.49, 2.13, 1],
    ["living-east", 1.14, 1.94, 0.49, 2.13, 1],
    ["study", 3.1, 4.02, 0.49, 2.13, 1],
  ]);
  addWall("garden-render", 4.15, 10, -3.15, 2.16, "lime", "ground", [["library", 4.65, 6.36, 0.89, 1.82, 2]]);
  addWall("terrace-recess", -8.53, -5.09, 2.56, 5.25, "shadow", "upper", [["terrace", -8.39, -5.18, 2.56, 5.2, 3]], -1.87);
  pushPart("terrace-jamb", "wall", "Terrace jamb", new MeshAccumulator().box(-5.09, -4.92, 2.56, 5.25, -2.15, -0.28), "bronze", "upper");
  addWall("west-facade", -5.09, -0.14, 2.56, 5.25, "lime", "upper", [["west-suite", -1.96, -0.2, 2.97, 5.19, 2]]);
  addWall(
    "east-facade",
    -0.14,
    8,
    2.56,
    5.25,
    "lime",
    "upper",
    [
      ["east-suite", 2.42, 4.26, 2.97, 5.19, 2],
      ["clerestory", 5.64, 7.4, 4.12, 4.88, 2],
    ],
    1.01,
  );
  pushPart("west-cheek", "wall", "West cheek", new MeshAccumulator().box(-0.14, 0.02, 2.56, 5.21, -0.28, 0.73), "lime", "upper");
  pushPart("east-cheek", "wall", "East cheek", new MeshAccumulator().box(7.84, 8.0, 2.56, 5.21, -0.28, 0.73), "lime", "upper");
  addWall("upper-screened", 8, 10, 2.56, 5.25, "lime", "upper", [["stairwell", 8.13, 9.86, 2.62, 4.87, 2]]);

  const slabRing = outlineRing(-10.04, 10.04, -d, 1.01, r);
  const roofRing = outlineRing(-10.14, 10.14, -d - 0.24, 1.13, r + 0.1);
  pushPart("terrace-deck", "slab", "Terrace deck", new MeshAccumulator().slab(slabRing, 2.16, 2.56), "lime", "upper");
  pushPart("terrace-lining", "trim", "Terrace lining", new MeshAccumulator().slab(slabRing, 2.13, 2.16), "soffit", "upper");
  pushPart("roof-band", "roof", "Roof band", new MeshAccumulator().slab(roofRing, 5.25, 5.95), "lime", "roof");
  pushPart("roof-soffit", "trim", "Roof soffit", new MeshAccumulator().slab(roofRing, 5.21, 5.25), "soffit", "roof");
  pushPart("coping", "roof-trim", "Roof coping", new MeshAccumulator().slab(roofRing, 5.95, 5.978), "bronze", "roof");

  const edgeRing = (inset: number): [number, number][] => [
    [-10.04 + inset, -d + inset],
    ...arcPoints(-10.04 + r, 1.01 - r, r - inset, Math.PI, Math.PI / 2, 16),
    [-0.14, 1.01 - inset],
  ];
  pushPart(
    "balcony-upstand",
    "wall",
    "Balcony upstand",
    new MeshAccumulator().slab([...edgeRing(0), ...edgeRing(0.16).reverse()], 2.56, 2.96),
    "lime",
    "upper",
  );
  pushPart("balcony-end", "wall", "Balcony end", new MeshAccumulator().box(-9.88, -8.53, 2.56, 2.96, -d, -d + 0.16), "lime", "upper");
  pushPart("terrace-pier", "trim", "Terrace pier", new MeshAccumulator().box(-8.34, -7.12, 2.56, 5.2, -1.84, -0.46), "bronze", "upper");
  pushPart("balcony-post", "column", "Balcony post", new MeshAccumulator().box(-8.66, -8.6, 2.56, 5.21, 0.76, 0.82), "steel", "upper");

  // 2. Parametric sun fins
  addFins("west-sun-fins", "steel", -2.06, -0.13, 2.99, 5.175, 0.082, 0.34, 0.039, spec.fin_pitch, "upper");
  addFins("east-sun-fins", "steel", 2.32, 4.35, 2.99, 5.175, 0.082, 0.34, 0.039, spec.fin_pitch, "upper", 1.01);
  addFins("terrace-screen", "steel", -8.21, -6.87, 2.96, 5.21, 0.51, 0.22, 0.052, spec.fin_pitch, "upper");
  addFins("tower-screen", "steel", 8, 9.98, 2.56, 4.93, 0.12, 0.3, 0.051, spec.fin_pitch * 0.72, "upper");
  addFins("porch-screen", "steel", -8.8, -7.19, 0.15, 2.13, 0.03, 0.19, 0.047, spec.fin_pitch, "ground");
  addFins("living-panel", "bronze", 0.62, 1.14, 0.49, 2.13, 0, 0.043, 0.039, 0.046, "ground");
  addFins("east-fence", "steel", 10, 14, -0.07, 3.42, -1.3, 0.15, 0.06, 0.084, "ground");
  pushPart("fence-backing", "fence", "Fence backing", new MeshAccumulator().box(10, 14, -0.07, 3.4, -1.35, -1.3), "shadow", "ground");

  // 3. Entry canopy, steps, garage & planter responding to slope
  const canopyRing = (rad: number): [number, number][] => [
    [-2.78 + rad, 0.02],
    ...arcPoints(-2.78, 0.94, rad, 0, Math.PI, 28),
    [-2.78 - rad, 0.02],
  ];
  pushPart("canopy", "trim", "Entry canopy", new MeshAccumulator().slab(canopyRing(1.02), 2.12, 2.35), "bronze", "ground");
  pushPart("canopy-lining", "trim", "Canopy lining", new MeshAccumulator().slab(canopyRing(0.99), 2.09, 2.12), "soffit", "ground");
  pushPart("threshold", "trim", "Threshold", new MeshAccumulator().box(-3.66, -2.08, -0.055, 0.01, 0, 1.54), "concrete", "ground");
  pushPart("landing", "slab", "Entry landing", new MeshAccumulator().box(-3.64, -2.08, -2, -0.055, 0, 1.52), "brick", "ground");
  pushPart("entry-pier", "wall", "Entry pier", new MeshAccumulator().box(-2.08, -1.84, -2, 2.09, 0, 1.52), "brick", "ground");

  const stairStart = -6.5;
  const stairEnd = -3.64;
  const rise = Math.max(0.18, -siteGrade(stairStart, 1.52, spec.slope));
  const treadCount = Math.max(2, Math.ceil(rise / 0.177));
  const treadRun = (stairEnd - stairStart) / treadCount;
  const treadRiser = rise / treadCount;
  for (let i = 0; i < treadCount; i++) {
    const x0 = stairStart + treadRun * i;
    pushPart(
      `tread-${String(i + 1).padStart(2, "0")}`,
      "stair",
      `Entry step ${i + 1}`,
      new MeshAccumulator().box(x0, x0 + treadRun, -rise - 0.23, -rise + (i + 1) * treadRiser, 0.09, 1.52),
      "concrete",
      "ground",
    );
  }
  addFins("landing-pickets", "steel", stairEnd - 0.011, -2.08, 0.01, 0.99, 1.48, 0.02, 0.022, 0.12, "ground");

  const sill = Math.min(-0.45, siteGrade(-8.75, 1.65, spec.slope));
  pushPart(
    "garage",
    "wall",
    "Garage recess",
    new MeshAccumulator().slab(outlineRing(-10.48, -7.23, 0, 1.47, 0.06, 0.6), sill - 0.13, -0.26),
    "shadow",
    "ground",
  );
  addFins("garage-battens", "bronze", -10.39, -9.06, sill, -0.26, 1.47, 0.105, 0.062, 0.072, "ground");
  pushPart("garage-pier", "wall", "Garage pier", new MeshAccumulator().box(-10.48, -10.375, sill - 0.13, -0.26, 1.47, 1.61), "brick", "ground");
  pushPart(
    "planter",
    "wall",
    "Curved planter",
    new MeshAccumulator().slab(outlineRing(-10.57, -6.98, -0.12, 1.72, 0.45, 0.85), -0.26, 0.43),
    "lime",
    "ground",
  );

  // 4. Optional streetscape & dappled garden landscape
  if (spec.backdrop !== "none") {
    const letterBase = siteGrade(-10.98, 3.1, spec.slope);
    pushPart(
      "site-letterbox",
      "fixture",
      "Letterbox post",
      new MeshAccumulator().box(-11.16, -10.82, letterBase - 0.15, letterBase + 1.15, 2.75, 3.1),
      "lime",
      "ground",
    );
    pushPart(
      "site-slot",
      "trim",
      "Letterbox slot",
      new MeshAccumulator().box(-11.12, -10.86, letterBase + 0.78, letterBase + 0.85, 3.1, 3.126),
      "steel",
      "ground",
    );

    const xs: number[] = [];
    for (let x = -17; x <= 17; x += 1) xs.push(x);
    const apron = [1.65, 2.2, 3.0, 4.0, 5.0, 6.2];
    const groundFn = (x: number, z: number) => siteSurface(x, z, spec.slope);

    const lawn = new MeshAccumulator();
    lawn.grid(xs, [-15, -(15 + d) / 2, -d], groundFn);
    lawn.grid(xs.filter((x) => x <= -10), [-d, -d * 0.5, 0], groundFn);
    lawn.grid(xs.filter((x) => x >= 10), [-d, -d * 0.5, 0], groundFn);
    lawn.grid(xs, [0, 0.8, 1.65], groundFn);
    lawn.grid(xs.filter((x) => x <= -10.5), apron, groundFn);
    lawn.grid(xs.filter((x) => x >= -7), apron, groundFn);
    pushPart("site-lawn", "fixture", "Kikuyu verge and garden", lawn, "lawn", "ground");

    const drive = new MeshAccumulator();
    drive.grid([-10.5, -9.6, -8.75, -7.9, -7.0], apron, groundFn);
    pushPart("site-drive", "fixture", "Crossfall driveway", drive, "concrete-path", "ground");

    const streetY = (x: number) => siteGrade(x, 6.2, spec.slope);
    const drop = (x: number) => 0.117 * Math.min(1, Math.max(0, (2.25 - Math.abs(x + 8.75)) * 2));
    const pathMesh = new MeshAccumulator().grid(xs, [6.2, 6.73], (x, z) => streetY(x) - (drop(x) * (z - 6.2)) / 0.53);
    pushPart("site-path", "fixture", "Street footpath", pathMesh, "concrete-path", "ground");

    const kerbMesh = new MeshAccumulator()
      .grid(xs, [6.73, 6.82], (x, z) => streetY(x) - (z > 6.77 ? 0.14 : drop(x)))
      .grid(xs, [6.82, 7.04], (x, z) => streetY(x) - 0.14 + 0.07 * (z - 6.82));
    pushPart("site-kerb", "fixture", "Driveway kerb and gutter", kerbMesh, "concrete-kerb", "ground");

    const roadMesh = new MeshAccumulator().grid(
      xs,
      [7.04, 11.5, 24, 48],
      (x, z) => streetY(x) - 0.1246 + 0.02 * (z - 7.04) - 0.034 * Math.max(0, z - 11.5),
    );
    pushPart("site-street", "fixture", "Street surface", roadMesh, "asphalt", "ground");

    if (spec.backdrop === "garden") {
      const rand = mulberry32(spec.seed);
      const canopy = new MeshAccumulator();
      const trunks = new MeshAccumulator();
      const foliage = new MeshAccumulator();
      const accents = new MeshAccumulator();

      // Multi-stemmed Australian eucalyptus trees with forked limbs and airy lance-leaf sprigs (zero diamond pyramids)
      const treeSpots: Array<[number, number, number, number]> = [
        [-13.4, 3.4, 2.35, 0.24],
        [12.3, 3.8, 2.1, -0.18],
        [-14.1, -3.2, 2.55, 0.16],
        [13.2, -2.0, 2.35, -0.14],
      ];
      const activeTreeCount = Math.max(1, Math.round(treeSpots.length * Math.min(1.5, Math.max(0.25, spec.seed_density))));
      for (let t = 0; t < Math.min(treeSpots.length, activeTreeCount); t++) {
        const [tx, tz, rad, lean] = treeSpots[t]!;
        const baseY = siteSurface(tx, tz, spec.slope);
        const forkY = baseY + 2.6 + rand() * 0.7;
        const forkX = tx + lean * 0.55;
        const forkZ = tz + (rand() - 0.5) * 0.35;
        trunks.branch(tx, baseY - 0.12, tz, forkX, forkY, forkZ, 0.14, 0.095);

        const spread = rad * spec.clump_spread * spec.overhang;
        for (let b = 0; b < 4; b++) {
          const ang = (b / 4) * Math.PI * 2 + rand() * 0.55;
          const bLen = spread * (0.95 + rand() * 0.32);
          const bx = forkX + Math.cos(ang) * bLen * 0.72 + lean * 0.45;
          const by = forkY + 1.45 + rand() * 1.15;
          const bz = forkZ + Math.sin(ang) * bLen * 0.65;
          trunks.branch(forkX, forkY - 0.05, forkZ, bx, by, bz, 0.068, 0.026);

          // 14 airy eucalyptus leaf sprigs radiating organically along each forked branch tip
          for (let l = 0; l < 14; l++) {
            const la = rand() * Math.PI * 2;
            const lr = (0.18 + rand() * 0.85) * spread * 0.48;
            const lx = bx + Math.cos(la) * lr;
            const ly = by + (rand() - 0.38) * 0.95;
            const lz = bz + Math.sin(la) * lr * 0.85;
            const targetMesh = l % 4 === 0 ? accents : canopy;
            targetMesh.leafSprig(
              lx,
              ly,
              lz,
              rand() * Math.PI * 2,
              (rand() - 0.45) * 0.8,
              0.38 + rand() * 0.34,
              0.11 + rand() * 0.09,
            );
          }
        }
      }

      // Twin soft fountain-grass domes draping naturally over the curved planter rim (matching Hillside Python study)
      const domeCenters: Array<[number, number, number]> = [
        [-9.72, 0.82, 0.92 * spec.clump_spread],
        [-7.78, 0.88, 0.96 * spec.clump_spread],
      ];
      const bladesPerDome = Math.max(18, Math.round(42 * Math.max(0.45, spec.seed_density)));
      for (let dIdx = 0; dIdx < domeCenters.length; dIdx++) {
        const [dx, dz, dr] = domeCenters[dIdx]!;
        for (let i = 0; i < bladesPerDome; i++) {
          const ang = (i / bladesPerDome) * Math.PI * 2 + (rand() - 0.5) * 0.35;
          const rStart = Math.sqrt(rand()) * dr * 0.62;
          const ox = dx + Math.cos(ang) * rStart;
          const oz = Math.min(1.62, dz + Math.sin(ang) * rStart * 0.72);
          const reach = (0.34 + rand() * 0.42) * spec.clump_spread;
          const h = 0.44 + rand() * 0.36;
          const targetMesh = i % 3 === 0 ? accents : foliage;
          targetMesh.archedBlade(ox, 0.42, oz, ang, reach, h, 0.028 + rand() * 0.012, 0.28 + rand() * 0.16);
        }
      }

      // Organic coastal native grass tufts & multi-sprig verge shrubs along the sloping garden border
      const shrubCount = Math.max(6, Math.round(14 * Math.max(0.45, spec.seed_density)));
      for (let i = 0; i < shrubCount; i++) {
        const t = (i + 0.5) / shrubCount;
        const sx = -6.2 + t * 15.8 + (rand() - 0.5) * 0.45;
        if (sx > -3.5 && sx < -1.2) continue; // Keep entry stairs & landing completely clear
        const sz = 0.35 + rand() * 1.05;
        const by = siteSurface(sx, sz, spec.slope);
        const tuftBlades = 9 + Math.floor(rand() * 5);
        for (let b = 0; b < tuftBlades; b++) {
          const ba = (b / tuftBlades) * Math.PI * 2 + rand() * 0.4;
          const targetMesh = (i + b) % 3 === 0 ? accents : foliage;
          if (i % 2 === 0) {
            targetMesh.archedBlade(
              sx + Math.cos(ba) * 0.08,
              by - 0.02,
              sz + Math.sin(ba) * 0.08,
              ba,
              (0.24 + rand() * 0.24) * spec.clump_spread,
              0.32 + rand() * 0.28,
              0.024,
              0.22,
            );
          } else {
            targetMesh.leafSprig(
              sx + Math.cos(ba) * (0.14 + rand() * 0.22),
              by + 0.18 + rand() * 0.34,
              sz + Math.sin(ba) * (0.14 + rand() * 0.22),
              ba + rand() * 0.8,
              0.25 + (rand() - 0.5) * 0.6,
              0.26 + rand() * 0.2,
              0.1 + rand() * 0.07,
            );
          }
        }
      }

      pushPart("site-trunks", "fixture", "Garden tree trunks", trunks, "garden-bark", "ground");
      pushPart("site-canopy", "fixture", "Garden tree canopy", canopy, "garden-canopy", "ground");
      pushPart("site-foliage", "fixture", "Planter & border foliage", foliage, "garden-olive", "ground");
      pushPart("site-accents", "fixture", "Lime & sage foliage", accents, "garden-sage", "ground");
    }
  }

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const part of objects) {
    for (let i = 0; i < part.positions.length; i += 3) {
      const x = part.positions[i]!;
      const y = part.positions[i + 1]!;
      const z = part.positions[i + 2]!;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
  }

  const digest = fnv1aHex64(JSON.stringify([KIND, spec, objects.length, objects.map((o) => o.id)]));

  const rawScene = {
    schema: "xray.source-building/v1" as const,
    units: "m" as const,
    coordinateSystem: "X right, Y up, Z toward street",
    source: {
      name: "Authored elevation (synthetic geometry digest)",
      sha256: digest,
      pageCount: 1,
    },
    sourceSheets: [
      {
        page: 1,
        title: "Inferred street elevation",
        width: 1191,
        height: 842,
        role: "concept",
      },
    ],
    diagnostics: {
      kind: KIND,
      parameters: spec,
    },
    bounds: {
      min: [minX, minY, minZ] as [number, number, number],
      max: [maxX, maxY, maxZ] as [number, number, number],
    },
    floorElevations: { ground: 0, upper: 2.56 },
    presentation: { cameraDirection: [0, 0.01, 1] as [number, number, number], edgeOpacity: 0 },
    materials: STUDY_MATERIALS,
    objects,
    assumptions: [
      NOTE,
      "Proportions interpreted from one street image. Rear, depth, site grade and finishes assumed.",
      "SHA-256 identifies generated geometry and parameters. No source drawing, survey or structural analysis.",
    ],
    summary: {
      floors: 2,
      wallRuns: objects.filter((p) => p.category === "wall").length,
      openings: windowsCount + 1,
      windows: windowsCount,
      doors: 1,
      roofFaces: 1,
      objects: objects.length,
      visibleNamedRooms: 0,
      method: KIND,
      status: NOTE,
    },
  };

  return parseStudyModel(rawScene);
}

/**
 * Builds a validated `LocalStudy` (`model` + SHA-256) from a preset or custom parameters.
 */
export async function buildStudyPreset(params: StudyParameters): Promise<LocalStudy> {
  const model = buildParametricStudyModel(params);
  const bytes = new TextEncoder().encode(JSON.stringify(model));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join("");
  return {
    model: {
      ...model,
      source: { ...model.source, sha256 },
    },
    sha256,
  };
}
