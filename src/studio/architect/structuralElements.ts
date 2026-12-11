import { distance, uuid, type ArchitectProject, type Footing, type Point, type RoofTruss } from "./model.ts";

export type FootingKind = Footing["kind"];
export type RoofTrussKind = RoofTruss["kind"];
export type FootingElement = Footing;
export type RoofTrussElement = RoofTruss;

export interface FootingMetrics {
  count: number;
  lengthM: number;
  planAreaM2: number;
  volumeM3: number;
}

export interface TrussMetrics {
  spanM: number;
  apexHeightM: number;
  topChordTotalM: number;
  bottomChordM: number;
  webLinearM: number;
  totalTimberLinearM: number;
}

export interface StructuralTakeoffLine {
  key: string;
  category: "footing" | "truss" | "bracing";
  label: string;
  count: number;
  lengthM: number;
  areaM2: number;
  volumeM3: number;
  tags: string[];
  spec: string;
}

export interface StructuralCheckFinding {
  id: string;
  severity: "warning";
  kind: "roof-without-trusses" | "building-without-footings" | "long-truss-span" | "column-clear-gap";
  message: string;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function footingMetrics(f: FootingElement): FootingMetrics {
  const wM = f.widthMm / 1000;
  const dM = f.depthMm / 1000;
  const hM = f.heightMm / 1000;
  if (f.kind === "strip-footing" || f.kind === "edge-beam") {
    const lenM = f.a && f.b ? distance(f.a, f.b) / 1000 : 0;
    const areaM2 = lenM * wM;
    return { count: 1, lengthM: r2(lenM), planAreaM2: r3(areaM2), volumeM3: r3(areaM2 * hM) };
  }
  const areaM2 = f.shape === "round" || f.kind === "pier-footing"
    ? Math.PI * (wM / 2) * (wM / 2)
    : wM * dM;
  return { count: 1, lengthM: r2(hM), planAreaM2: r3(areaM2), volumeM3: r3(areaM2 * hM) };
}

export function trussMetrics(t: RoofTrussElement): TrussMetrics {
  const spanM = distance(t.a, t.b) / 1000;
  const pitchRad = (Math.max(1, Math.min(60, t.pitchDeg)) * Math.PI) / 180;
  const ohM = Math.max(0, t.overhangMm) / 1000;
  if (t.kind === "skillion") {
    const apexHeightM = spanM * Math.tan(pitchRad);
    const topChordTotalM = (spanM + 2 * ohM) / Math.cos(pitchRad);
    const webLinearM = spanM * 0.45 + apexHeightM * 1.4;
    return {
      spanM: r2(spanM),
      apexHeightM: r2(apexHeightM),
      topChordTotalM: r2(topChordTotalM),
      bottomChordM: r2(spanM),
      webLinearM: r2(webLinearM),
      totalTimberLinearM: r2(topChordTotalM + spanM + webLinearM),
    };
  }
  const halfSpan = spanM / 2;
  const apexHeightM = halfSpan * Math.tan(pitchRad);
  const rafterSide = (halfSpan + ohM) / Math.cos(pitchRad);
  const topChordTotalM = 2 * rafterSide;
  // Standard W-web (fink) or king-post geometry estimate
  const diagWeb = Math.hypot(halfSpan * 0.5, apexHeightM * 0.65);
  const webLinearM = t.kind === "king-post" ? apexHeightM + 2 * diagWeb * 0.65 : 4 * diagWeb;
  return {
    spanM: r2(spanM),
    apexHeightM: r2(apexHeightM),
    topChordTotalM: r2(topChordTotalM),
    bottomChordM: r2(spanM),
    webLinearM: r2(webLinearM),
    totalTimberLinearM: r2(topChordTotalM + spanM + webLinearM),
  };
}

/**
 * Group authored footings/piers and roof trusses into structured takeoff lines
 * with exact lengths, plan areas, concrete volumes, chord timber metres, and roof bracing.
 */
export function structuralTakeoff(p: ArchitectProject): StructuralTakeoffLine[] {
  const lines: StructuralTakeoffLine[] = [];
  const footings = p.footings ?? [];
  const footingGroups = new Map<string, FootingElement[]>();
  for (const f of footings) {
    const key = `${f.kind}:${f.shape ?? "linear"}:${f.widthMm}x${f.heightMm}:${f.concreteGrade ?? "N25"}`;
    const list = footingGroups.get(key) ?? [];
    list.push(f);
    footingGroups.set(key, list);
  }
  const kindLabel: Record<FootingKind, string> = {
    "pad-footing": "Pad footings",
    "pier-footing": "Round pier footings",
    "strip-footing": "Strip footings",
    "edge-beam": "Slab edge beams",
  };
  for (const [key, list] of footingGroups.entries()) {
    const first = list[0]!;
    let lengthM = 0;
    let areaM2 = 0;
    let volumeM3 = 0;
    for (const item of list) {
      const m = footingMetrics(item);
      lengthM += m.lengthM;
      areaM2 += m.planAreaM2;
      volumeM3 += m.volumeM3;
    }
    const dimLabel =
      first.kind === "pier-footing" || first.shape === "round"
        ? `Ø${first.widthMm} × ${first.heightMm} mm deep`
        : first.kind === "pad-footing"
          ? `${first.widthMm} × ${first.depthMm} × ${first.heightMm} mm`
          : `${first.widthMm} mm W × ${first.heightMm} mm D`;
    lines.push({
      key: `footing:${key}`,
      category: "footing",
      label: kindLabel[first.kind],
      count: list.length,
      lengthM: r2(lengthM),
      areaM2: r3(areaM2),
      volumeM3: r3(volumeM3),
      tags: list.map((i) => i.tag),
      spec: `${dimLabel} · ${first.concreteGrade ?? "N25 (25 MPa)"}${first.reinforcement ? ` · ${first.reinforcement}` : ""}`,
    });
  }

  const trusses = p.trusses ?? [];
  if (trusses.length > 0) {
    let totalSpanM = 0;
    let totalTimberM = 0;
    const first = trusses[0]!;
    for (const t of trusses) {
      const m = trussMetrics(t);
      totalSpanM += m.spanM;
      totalTimberM += m.totalTimberLinearM;
    }
    const avgSpanM = r2(totalSpanM / trusses.length);
    lines.push({
      key: "truss:roof-trusses",
      category: "truss",
      label: `Roof trusses (${first.kind}, @ ${first.spacingMm} mm crs)`,
      count: trusses.length,
      lengthM: r2(totalTimberM),
      areaM2: 0,
      volumeM3: 0,
      tags: trusses.map((t) => t.tag),
      spec: `Avg span ${avgSpanM.toFixed(2)} m · ${first.pitchDeg}° pitch · ${first.material ?? "MGP10 90×35 pine (nail-plated)"}`,
    });
    // Diagonal roof speedbrace / top-chord bracing derived from truss array bay length
    const arrayRunM = Math.max(2, ((trusses.length - 1) * first.spacingMm) / 1000);
    const diagBraceM = r2(Math.hypot(arrayRunM, avgSpanM / 2) * 2);
    lines.push({
      key: "bracing:roof-speedbrace",
      category: "bracing",
      label: "Roof bracing & tie-down strapping (derived)",
      count: 2,
      lengthM: diagBraceM,
      areaM2: 0,
      volumeM3: 0,
      tags: ["RB1", "RB2"],
      spec: `2 × diagonal top-chord steel bracing straps across ${arrayRunM.toFixed(1)} m truss run`,
    });
  }

  return lines;
}

/**
 * Advisory checks for footings/piers and roof trusses.
 * References AS 2870:2011 (Australia) and AS 1684.2:2021 (Australia) strictly as reference aids — never claims compliance.
 */
export function checkStructuralElements(
  p: ArchitectProject,
  /** Evidence that lives outside the authored design (e.g. an IFC import that holds its own footings). */
  external: { footings?: number; trusses?: number } = {},
): StructuralCheckFinding[] {
  const findings: StructuralCheckFinding[] = [];
  const footings = p.footings ?? [];
  const trusses = p.trusses ?? [];
  const hasBuilding = p.walls.length >= 4 || p.slabs.length > 0;

  if (hasBuilding && footings.length === 0 && (external.footings ?? 0) === 0) {
    findings.push({
      id: "struct-no-footings",
      severity: "warning",
      kind: "building-without-footings",
      message:
        "Building slab/walls drawn with 0 footings or piers placed — add edge beams, strip footings, or piers and confirm soil classification under AS 2870:2011 (Australia; reference aid only, does not verify compliance).",
    });
  }
  if (p.roofs.length > 0 && trusses.length === 0 && (external.trusses ?? 0) === 0) {
    findings.push({
      id: "struct-no-trusses",
      severity: "warning",
      kind: "roof-without-trusses",
      message:
        "Roof drawn with 0 roof trusses placed — generate or add roof trusses and bracing and confirm framing spans under AS 1684.2:2021 (Australia; reference aid only, does not verify compliance).",
    });
  }
  for (const t of trusses) {
    const spanMm = distance(t.a, t.b);
    if (spanMm > 12500) {
      findings.push({
        id: `struct-span-${t.id}`,
        severity: "warning",
        kind: "long-truss-span",
        message: `Roof truss ${t.tag} spans ${(spanMm / 1000).toFixed(2)} m (> 12.5 m) — confirm engineered truss design and intermediate load-bearing support under AS 1684.2:2021 (Australia; reference aid only, does not verify compliance).`,
      });
    }
  }
  findings.push(...checkColumnClearGaps(p));
  return findings;
}

/** Columns closer than this (clear gap between their faces) are flagged as a probable input mistake. */
export const MIN_COLUMN_CLEAR_GAP_MM = 300;

/** Clear gap between two plan-rectangle columns: negative when they overlap, 0 when they touch. */
function columnClearGapMm(a: { center: Point; widthMm: number; depthMm: number }, b: { center: Point; widthMm: number; depthMm: number }): number {
  const gx = Math.abs(a.center[0] - b.center[0]) - (a.widthMm + b.widthMm) / 2;
  const gy = Math.abs(a.center[1] - b.center[1]) - (a.depthMm + b.depthMm) / 2;
  if (gx < 0 && gy < 0) return Math.max(gx, gy);
  if (gx >= 0 && gy >= 0) return Math.hypot(gx, gy);
  return Math.max(gx, gy);
}

/**
 * #246: columns whose faces are closer than the minimum clear gap (or overlap) are almost always a typing slip.
 * Runs of neighbouring columns are reported once, named from the first to the last ("Columns 1–40: 60 mm clear gap").
 */
export function checkColumnClearGaps(p: ArchitectProject): StructuralCheckFinding[] {
  const cols = p.columns ?? [];
  if (cols.length < 2) return [];
  const parent = cols.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  const minGap = new Map<number, number>();
  const order = cols.map((_, i) => i).sort((i, j) => cols[i]!.center[0] - cols[j]!.center[0]);
  const pairs: Array<[number, number, number]> = [];
  for (let oi = 0; oi < order.length; oi++) {
    const i = order[oi]!;
    const a = cols[i]!;
    for (let oj = oi + 1; oj < order.length; oj++) {
      const j = order[oj]!;
      const b = cols[j]!;
      if (b.center[0] - a.center[0] - (a.widthMm + b.widthMm) / 2 >= MIN_COLUMN_CLEAR_GAP_MM) break;
      if (a.levelId !== b.levelId) continue;
      const gap = columnClearGapMm(a, b);
      if (gap < MIN_COLUMN_CLEAR_GAP_MM) pairs.push([i, j, gap]);
    }
  }
  for (const [i, j] of pairs) {
    const ri = find(i);
    const rj = find(j);
    if (ri !== rj) parent[ri] = rj;
  }
  for (const [i, , gap] of pairs) {
    const root = find(i);
    minGap.set(root, Math.min(minGap.get(root) ?? Infinity, gap));
  }
  const groups = new Map<number, number[]>();
  for (const [i] of pairs) {
    const root = find(i);
    const g = groups.get(root) ?? [];
    if (!g.includes(i)) g.push(i);
    groups.set(root, g);
  }
  for (const [i, j] of pairs) {
    const g = groups.get(find(i))!;
    if (!g.includes(j)) g.push(j);
  }
  const out: StructuralCheckFinding[] = [];
  for (const [root, members] of groups) {
    const named = members.map((i) => cols[i]!).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const nums = named.map((c) => /(\d+)\s*$/.exec(c.name)?.[1]).map((n) => (n === undefined ? NaN : Number(n)));
    const allNumbered = nums.every((n) => Number.isFinite(n));
    const label = named.length === 1
      ? named[0]!.name
      : allNumbered
        ? `Columns ${Math.min(...(nums as number[]))}\u2013${Math.max(...(nums as number[]))}`
        : `Columns ${named[0]!.name}\u2013${named.at(-1)!.name}`;
    const gap = Math.round(minGap.get(root) ?? 0);
    out.push({
      id: `struct-column-gap-${named[0]!.id}`,
      severity: "warning",
      kind: "column-clear-gap",
      message:
        gap < 0
          ? `${label}: columns overlap by ${Math.abs(gap).toLocaleString("en-AU")} mm \u2014 almost certainly an input mistake; check the spacing you typed (reference aid only).`
          : `${label}: ${gap.toLocaleString("en-AU")} mm clear gap between columns (less than ${MIN_COLUMN_CLEAR_GAP_MM} mm) \u2014 check the spacing you typed (reference aid only).`,
    });
  }
  return out;
}

/**
 * Derive a clean structural foundation & roof truss kit directly from the project's
 * ground perimeter slab/walls and top roof(s). Used by starter house templates and
 * the "+ Footings & trusses" action button.
 */
export function buildStructuralKit(
  p: ArchitectProject,
  options: { trussSpacingMm?: number } = {},
): { footings: FootingElement[]; trusses: RoofTrussElement[] } {
  const footings: FootingElement[] = [];
  const trusses: RoofTrussElement[] = [];
  if (p.levels.length === 0) return { footings, trusses };

  const sortedLevels = [...p.levels].sort((a, b) => a.elevation - b.elevation);
  const ground = sortedLevels[0]!;
  const existingFootings = p.footings ?? [];
  const existingTrusses = p.trusses ?? [];

  // 1. Footings: perimeter edge beams around ground floor slab (or ground bounding walls) + internal pad/pier supports
  if (existingFootings.length === 0) {
    const groundSlab = p.slabs.find((s) => s.levelId === ground.id && s.points.length >= 3);
    if (groundSlab) {
      const pts = groundSlab.points;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]!;
        const b = pts[(i + 1) % pts.length]!;
        if (distance(a, b) < 300) continue;
        footings.push({
          id: uuid(),
          revision: 1,
          levelId: ground.id,
          tag: `EB${i + 1}`,
          name: `Perimeter edge beam ${i + 1}`,
          kind: "edge-beam",
          a: [Math.round(a[0]), Math.round(a[1])],
          b: [Math.round(b[0]), Math.round(b[1])],
          widthMm: 350,
          depthMm: 350,
          heightMm: 450,
          concreteGrade: "N25 (25 MPa)",
          reinforcement: "3-TM12 trench mesh",
        });
      }
      // Corner / intermediate pier footings along the ground slab centroid grid (or under columns)
      const cols = (p.columns ?? []).filter((c) => c.levelId === ground.id);
      if (cols.length > 0) {
        cols.forEach((c, idx) => {
          footings.push({
            id: uuid(),
            revision: 1,
            levelId: ground.id,
            tag: `P${idx + 1}`,
            name: `Pier footing under ${c.name}`,
            kind: "pier-footing",
            center: [Math.round(c.center[0]), Math.round(c.center[1])],
            shape: "round",
            widthMm: 450,
            depthMm: 450,
            heightMm: 1200,
            concreteGrade: "N25 (25 MPa)",
            reinforcement: "4-N12 cage",
          });
        });
      } else {
        // Place internal pad footings along mid-span grid for internal load-bearing support
        const xs = pts.map((pt) => pt[0]);
        const ys = pts.map((pt) => pt[1]);
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const spanX = maxX - minX;
        const spanY = maxY - minY;
        const colsX = Math.max(2, Math.min(4, Math.round(spanX / 5000)));
        const midY = Math.round((minY + maxY) / 2);
        for (let i = 1; i < colsX; i++) {
          const cx = Math.round(minX + (spanX * i) / colsX);
          footings.push({
            id: uuid(),
            revision: 1,
            levelId: ground.id,
            tag: `PF${i}`,
            name: `Internal pad footing ${i}`,
            kind: "pad-footing",
            center: [cx, midY],
            shape: "square",
            widthMm: 600,
            depthMm: 600,
            heightMm: 400,
            concreteGrade: "N25 (25 MPa)",
            reinforcement: "SL82 bottom mat",
          });
        }
        // Plus corner bored piers for reactive soil anchor points
        const corners: Point[] = [
          [minX + 200, minY + 200],
          [maxX - 200, minY + 200],
          [maxX - 200, maxY - 200],
          [minX + 200, maxY - 200],
        ];
        if (spanX >= 6000 && spanY >= 5000) {
          corners.forEach((pt, idx) => {
            footings.push({
              id: uuid(),
              revision: 1,
              levelId: ground.id,
              tag: `P${idx + 1}`,
              name: `Corner pier footing ${idx + 1}`,
              kind: "pier-footing",
              center: [Math.round(pt[0]), Math.round(pt[1])],
              shape: "round",
              widthMm: 450,
              depthMm: 450,
              heightMm: 1200,
              concreteGrade: "N25 (25 MPa)",
              reinforcement: "4-N12 helical cage",
            });
          });
        }
      }
    } else if (p.walls.filter((w) => w.levelId === ground.id).length > 0) {
      // Strip footings under ground walls
      const gWalls = p.walls.filter((w) => w.levelId === ground.id).slice(0, 12);
      gWalls.forEach((w, idx) => {
        footings.push({
          id: uuid(),
          revision: 1,
          levelId: ground.id,
          tag: `SF${idx + 1}`,
          name: `Strip footing (${w.name})`,
          kind: "strip-footing",
          a: [Math.round(w.a[0]), Math.round(w.a[1])],
          b: [Math.round(w.b[0]), Math.round(w.b[1])],
          widthMm: 400,
          depthMm: 400,
          heightMm: 450,
          concreteGrade: "N25 (25 MPa)",
          reinforcement: "3-TM12 trench mesh",
        });
      });
    }
  }

  // 2. Roof trusses: generate truss array spanning the shorter dimension of each roof
  if (existingTrusses.length === 0 && p.roofs.length > 0) {
    const spacingMm = Math.max(450, Math.min(1800, Math.round(options.trussSpacingMm ?? 900)));
    let trussIdx = 1;
    for (const roof of p.roofs) {
      if (roof.points.length < 3) continue;
      const lvl = p.levels.find((l) => l.id === roof.levelId) ?? sortedLevels[sortedLevels.length - 1]!;
      const xs = roof.points.map((pt) => pt[0]);
      const ys = roof.points.map((pt) => pt[1]);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const widthX = maxX - minX;
      const depthY = maxY - minY;
      if (widthX < 1000 || depthY < 1000) continue;

      const pitches = roof.edges.filter((e) => !e.gable && e.pitch > 0).map((e) => e.pitch);
      const pitchDeg = pitches.length ? Math.round((pitches.reduce((s, v) => s + v, 0) / pitches.length) * 10) / 10 : 22.5;
      const kind: RoofTrussKind = pitches.length === 1 ? "skillion" : "fink";
      const spanAlongY = depthY <= widthX;
      const runLen = spanAlongY ? widthX : depthY;
      const count = Math.max(2, Math.min(60, Math.floor(runLen / spacingMm) + 1));
      const actualStep = count > 1 ? runLen / (count - 1) : 0;

      for (let i = 0; i < count; i++) {
        const pos = i * actualStep;
        const a: Point = spanAlongY
          ? [Math.round(minX + pos), Math.round(minY)]
          : [Math.round(minX), Math.round(minY + pos)];
        const b: Point = spanAlongY
          ? [Math.round(minX + pos), Math.round(maxY)]
          : [Math.round(maxX), Math.round(minY + pos)];
        trusses.push({
          id: uuid(),
          revision: 1,
          levelId: roof.levelId,
          tag: `T${trussIdx}`,
          name: `Roof truss ${trussIdx}`,
          kind,
          a,
          b,
          pitchDeg,
          overhangMm: roof.eaves,
          spacingMm,
          elevationMm: roof.offset || lvl.height,
          material: "MGP10 90×35 pine (nail-plated)",
        });
        trussIdx++;
      }
    }
  }

  return { footings, trusses };
}
