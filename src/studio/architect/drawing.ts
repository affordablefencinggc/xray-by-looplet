import {
  add,
  mul,
  sub,
  unit,
  distance,
  wallThickness,
  intersection,
  pointInPolygon,
  type Point,
  type ArchitectProject,
} from "./model.ts";
import { resolveServicePoint } from "./servicePoints.ts";
import {
  wallAtHeight,
  wallOutline,
  wallSolids,
  rooms,
  roofFaces,
  roofTrims,
  slabPolygonsWithVoids,
  stairFootprint,
  stairMetrics,
  stairOpeningsByLevel,
  stairSteps,
  fireStairDoorConfig,
  isFireIsolatedStair,
  elevatorFootprint,
  elevatorServedLevels,
  elevatorVerticalExtent,
  shaftDoorOpening,
  shaftWallRings,
  timberDeckTakeoff,
  type MultiPolygon,
} from "./geometry.ts";
import {
  effectiveOpeningType,
  effectivePanelCount,
  effectiveTypeMark,
  openingTypeLabel,
} from "./openingLibrary.ts";
import type { PlotRole } from "./plotStyles.ts";
import { hiddenIds } from "./drawingLayers.ts";
import { flattenSpline, polylineSegments } from "./draftingCurves.ts";
import { attributeValue, blockExtent, instanceMembers } from "./blockGeometry.ts";
import { NOTE_REFERENCE_SCALE, leaderGeometry, noteHeightMm, noteLines, noteSize } from "./notes.ts";
export type View = "plan" | "north" | "south" | "east" | "west" | "section" | "schedule";
export type Primitive = {
  kind: "path" | "line" | "circle" | "text" | "arc";
  id?: string;
  points?: Point[];
  rings?: Point[][];
  center?: Point;
  radius?: number;
  startAngle?: number;
  endAngle?: number;
  clockwise?: boolean;
  text?: string;
  fill?: string;
  stroke?: string;
  width?: number;
  dash?: boolean;
  size?: number;
  hatch?: string;
  /** What the mark is on the sheet (C-13): the key a plot style addresses. Every mark the drawing makes carries one. */
  role?: PlotRole;
  /** A line weight in millimetres on paper, set by a plot style; absent means the weight follows the sheet scale. */
  weightMm?: number;
  /** C-12: the height of the letters on paper, in millimetres, for text that must print the same size at any sheet scale (a note); absent means the size follows the sheet scale. */
  paperMm?: number;
};
export const hatchColors: Record<string, string> = {
  brick: "#d8c7b0",
  concrete: "#b9bdbe",
  timber: "#ceb998",
  insulation: "#d8dac4",
  glass: "#bfe2f2",
  none: "#e8e6dd",
};
export function projectBounds(p: ArchitectProject) {
  const points = [
    ...p.walls.flatMap((w) => [w.a, w.b]),
    ...p.slabs.flatMap((s) => s.points),
    ...(p.stairs ?? []).flatMap(stairFootprint),
    ...(p.elevators ?? []).flatMap((e) => elevatorFootprint(e)),
    ...p.roofs.flatMap((r) => r.points),
    ...p.arcs.flatMap(
      (c) =>
        [
          [c.center[0] - c.radius, c.center[1] - c.radius],
          [c.center[0] + c.radius, c.center[1] + c.radius],
        ] as Point[],
    ),
    ...p.lines.flatMap((l) => [l.a, l.b]),
    ...(p.polylines ?? []).flatMap((e) => e.points),
    ...(p.splines ?? []).flatMap((e) => e.controlPoints),
    ...(p.placedNotes ?? []).flatMap((e) => (e.leaderTo ? [e.point, e.leaderTo] : [e.point])),
    // #245: posts, beams, footings and trusses count towards Fit, so nothing sits off-screen.
    ...(p.columns ?? []).map((c) => c.center),
    ...(p.beams ?? []).flatMap((b) => [b.a, b.b]),
    ...(p.footings ?? []).flatMap((f) => (f.center ? [f.center] : f.a && f.b ? [f.a, f.b] : [])),
    ...(p.trusses ?? []).flatMap((t) => [t.a, t.b]),
    ...blockExtent(p),
    ...p.circles.flatMap(
      (c) =>
        [
          [c.center[0] - c.radius, c.center[1] - c.radius],
          [c.center[0] + c.radius, c.center[1] + c.radius],
        ] as Point[],
    ),
  ];
  return points.length
    ? {
        min: [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1]))] as Point,
        max: [Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))] as Point,
      }
    : { min: [0, 0] as Point, max: [9000, 6000] as Point };
}
export function isPointInsideBuilding(p: ArchitectProject, levelId: string, pt: Point): boolean {
  if (rooms(p, levelId).some((r) => pointInPolygon(pt, r.ring))) return true;
  return p.slabs.some(
    (s) =>
      s.levelId === levelId &&
      s.slabType !== "pool" &&
      s.slabType !== "paving" &&
      s.slabType !== "timber-deck" &&
      pointInPolygon(pt, s.points),
  );
}

function columnShortLabel(name: string, index: number): string {
  const m = /^Column\s+(\d+)$/i.exec(name.trim());
  if (m) return `C${m[1]}`;
  return name.trim() || `C${index + 1}`;
}

type ColumnLabel = { text: string; at: Point; ids: string[] };

/**
 * #245: one tag per isolated column; a run of columns whose tags would overlap gets a single range label instead
 * (for example "C1–C40 @ 150 crs"). Overlap is decided in model millimetres, so the result reads the same at every zoom.
 */
export function declutterColumnLabels(
  columns: ReadonlyArray<{ id: string; name: string; center: Point; widthMm: number; depthMm: number }>,
): ColumnLabel[] {
  const TEXT_MM = 140;
  const items = columns.map((col, idx) => {
    const text = columnShortLabel(col.name, idx);
    const halo = Math.max(col.widthMm, col.depthMm) / 2 + 95;
    return {
      col,
      idx,
      text,
      x: col.center[0],
      y: col.center[1] - halo - 120,
      w: text.length * TEXT_MM * 0.62 + 40,
      h: TEXT_MM + 40,
    };
  });
  const parent = items.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  const order = items.map((_, i) => i).sort((a, b) => items[a]!.x - items[b]!.x);
  for (let oi = 0; oi < order.length; oi++) {
    const a = items[order[oi]!]!;
    for (let oj = oi + 1; oj < order.length; oj++) {
      const b = items[order[oj]!]!;
      if (b.x - a.x >= (a.w + b.w) / 2) break;
      if (Math.abs(a.y - b.y) < (a.h + b.h) / 2) {
        const ra = find(order[oi]!);
        const rb = find(order[oj]!);
        if (ra !== rb) parent[ra] = rb;
      }
    }
  }
  const groups = new Map<number, number[]>();
  items.forEach((_, i) => {
    const r = find(i);
    const g = groups.get(r) ?? [];
    g.push(i);
    groups.set(r, g);
  });
  const out: ColumnLabel[] = [];
  for (const members of groups.values()) {
    if (members.length === 1) {
      const it = items[members[0]!]!;
      out.push({ text: it.text, at: [it.x, it.y], ids: [it.col.id] });
      continue;
    }
    const group = members.map((i) => items[i]!);
    const nums = group.map((g) => Number(/(\d+)\s*$/.exec(g.text)?.[1] ?? NaN));
    const numbered = nums.every((n) => Number.isFinite(n));
    const sortedByNumber = [...group].sort((a, b) => a.idx - b.idx);
    const first = numbered ? `C${Math.min(...nums)}` : sortedByNumber[0]!.text;
    const last = numbered ? `C${Math.max(...nums)}` : sortedByNumber.at(-1)!.text;
    const xs = group.map((g) => g.col.center[0]);
    const ys = group.map((g) => g.col.center[1]);
    const alongX = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
    const line = [...group].map((g) => (alongX ? g.col.center[0] : g.col.center[1])).sort((a, b) => a - b);
    const steps = line.slice(1).map((v, i) => Math.round((v - line[i]!) * 10) / 10).filter((s) => s > 0);
    const regular = steps.length > 0 && steps.every((s) => Math.abs(s - steps[0]!) <= 2);
    const crs = regular ? ` @ ${Math.round(steps[0]!)} crs` : "";
    out.push({
      text: `${first}\u2013${last}${crs}`,
      at: [(Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...group.map((g) => g.y))],
      ids: group.map((g) => g.col.id),
    });
  }
  return out;
}

function drawPrimitives(p: ArchitectProject, levelId: string, view: View, noteScale: number): Primitive[] {
  const out: Primitive[] = [],
    level = p.levels.find((l) => l.id === levelId) ?? p.levels[0]!,
    bounds = projectBounds(p),
    line = (role: PlotRole, a: Point, b: Point, id?: string, width = 12, dash = false) =>
      out.push({ kind: "line", points: [a, b], id, width, dash, stroke: "#414952", role }),
    text = (at: Point, value: string, size = 150, id?: string) =>
      out.push({ kind: "text", center: at, text: value, size, id, fill: "#26343d", role: "text" }),
    poly = (rings: Point[][], id: string, fill = "#e8e6dd", width = 12, hatch = "none", role: PlotRole = "wall") => {
      out.push({ kind: "path", rings, id, fill, stroke: "#424952", width, hatch, role });
      if (hatch !== "none")
        for (const pair of hatchLines(rings, hatch))
          out.push({ kind: "line", points: pair, id, stroke: "#7f8985", width: 4, role: "hatch" });
    };
  if (view === "plan") {
    const stairOpenings = stairOpeningsByLevel(p);
    for (const s of p.slabs.filter((s) => s.levelId === levelId)) {
      const netPolys = slabPolygonsWithVoids(s, p, stairOpenings);
      const deck = timberDeckTakeoff(s, 1);
      const slabFill =
        s.slabType === "pool"
          ? "#c7e4ee"
          : deck.isDeck
            ? "#eadbc4"
            : s.slabType === "paving"
              ? "#e4e0d8"
              : "#f8f6ef";
      const slabHatch = deck.isDeck ? "timber" : s.slabType === "paving" ? "brick" : "none";
      for (const polyRings of netPolys) poly(polyRings, s.id, slabFill, 8, slabHatch);
      const label = deck.isDeck
        ? `${s.name} (Deck ${deck.boardWidthMm}×${deck.boardThicknessMm})`
        : `${s.name}${s.offset === 0 ? "" : " " + s.offset + " mm"}`;
      text(s.points[0], label, 125, s.id);
    }
    // CR-12: Ghost underlay of the level directly below when editing an upper level
    const sortedLevels = [...p.levels].sort((a, b) => a.elevation - b.elevation);
    const curLevelIdx = sortedLevels.findIndex((l) => l.id === levelId);
    if (curLevelIdx > 0) {
      const belowLevelId = sortedLevels[curLevelIdx - 1]!.id;
      for (const gw of p.walls.filter((w) => w.levelId === belowLevelId)) {
        out.push({
          kind: "line",
          points: [gw.a, gw.b],
          stroke: "#b8bec2",
          width: 10,
          dash: true,
          role: "grid",
        });
      }
    }
    // CR-11: Draw subtle dashed roof outlines on plan so roofs are directly clickable/selectable in 2D
    for (const r of p.roofs.filter((r) => r.levelId === levelId)) {
      for (let i = 0; i < r.points.length; i++) {
        out.push({
          kind: "line",
          points: [r.points[i]!, r.points[(i + 1) % r.points.length]!],
          id: r.id,
          stroke: "#5c756d",
          width: 9,
          dash: true,
          role: "drawn",
        });
      }
    }
    for (const w of p.walls.filter((w) => w.levelId === levelId)) {
      let offset = -wallThickness(w) / 2;
      for (const l of w.layers) {
        const geometry = wallAtHeight(
          w,
          p,
          Math.min(1200, w.height - 0.01),
          offset,
          offset + l.thickness,
        );
        offset += l.thickness;
        for (const rings of geometry)
          poly(
            rings,
            w.id,
            l.kind === "void" ? "#fffefa" : hatchColors[l.hatch],
            l.kind === "void" ? 5 : 10,
            l.hatch,
          );
      }
    }
    for (const o of p.openings) {
      const w = p.walls.find((w) => w.id === o.wallId)!;
      if (w.levelId !== levelId) continue;
      const d = unit(w.a, w.b),
        n: Point = [-d[1], d[0]],
        a = add(w.a, mul(d, o.offset - o.width / 2)),
        b = add(a, mul(d, o.width)),
        t = wallThickness(w) / 2;
      line("opening", add(a, mul(n, -t)), add(a, mul(n, t)), o.id, 18);
      line("opening", add(b, mul(n, -t)), add(b, mul(n, t)), o.id, 18);
      if (o.kind === "void") {
        text(add(mul(add(a, b), 0.5), mul(n, t + 210)), `VOID ${o.tag}`, 130, o.id);
        continue;
      }
      const oType = effectiveOpeningType(o);
      const panels = effectivePanelCount(o);
      const mark = effectiveTypeMark(o);
      if (o.kind === "window") {
        for (const off of [-t, 0, t]) line("opening", add(a, mul(n, off)), add(b, mul(n, off)), o.id, 8);
        if (panels > 1) {
          for (let k = 1; k < panels; k++) {
            const mull = add(a, mul(d, (o.width * k) / panels));
            line("opening", add(mull, mul(n, -t)), add(mull, mul(n, t)), o.id, 8);
          }
        }
      } else if (oType === "sliding" || oType === "stacker") {
        // CR-07: Multi-panel sliding / stacker glass door — ZERO swing arc!
        line("opening", add(a, mul(n, -t)), add(b, mul(n, -t)), o.id, 6);
        line("opening", add(a, mul(n, t)), add(b, mul(n, t)), o.id, 6);
        const count = Math.max(2, panels);
        const segLen = o.width / count;
        for (let k = 0; k < count; k++) {
          const trackOff = (k % 2 === 0 ? -0.35 : 0.35) * t;
          const p1 = add(add(a, mul(d, segLen * k)), mul(n, trackOff));
          const p2 = add(add(a, mul(d, segLen * (k + 1))), mul(n, trackOff));
          line("opening", p1, p2, o.id, 14);
        }
      } else if (oType === "cavity-slider") {
        // CR-07: Pocket / cavity slider — recessed track into wall, zero swing arc
        line("opening", a, b, o.id, 12);
        const pocketEnd = add(b, mul(d, Math.min(o.width, 900)));
        line("opening", add(b, mul(n, -t * 0.4)), add(pocketEnd, mul(n, -t * 0.4)), o.id, 6, true);
        line("opening", add(b, mul(n, t * 0.4)), add(pocketEnd, mul(n, t * 0.4)), o.id, 6, true);
      } else if (oType === "bifold") {
        // CR-07: Accordion bi-fold leaves — zero swing arc
        const count = Math.max(2, panels);
        const segLen = o.width / count;
        const swingDir = mul(n, o.swing === "in" ? 1 : -1);
        for (let k = 0; k < count; k++) {
          const s0 = add(a, mul(d, segLen * k));
          const s1 = add(a, mul(d, segLen * (k + 1)));
          const fold = add(mul(add(s0, s1), 0.5), mul(swingDir, segLen * 0.45));
          line("opening", s0, fold, o.id, 12);
          line("opening", fold, s1, o.id, 12);
        }
      } else if (oType === "garage-sectional") {
        // CR-07: Overhead sectional garage door — dashed overhead track, zero swing arc
        line("opening", a, b, o.id, 18);
        const trackDepth = Math.min(2400, o.height);
        const inDir = mul(n, o.swing === "in" ? 1 : -1);
        line("opening", a, add(a, mul(inDir, trackDepth)), o.id, 8, true);
        line("opening", b, add(b, mul(inDir, trackDepth)), o.id, 8, true);
        line("opening", add(a, mul(inDir, trackDepth)), add(b, mul(inDir, trackDepth)), o.id, 8, true);
      } else if (oType === "cased-opening") {
        // CR-07: Cased opening / archway — dashed header only, zero swing arc
        line("opening", add(a, mul(n, -t)), add(b, mul(n, -t)), o.id, 7, true);
        line("opening", add(a, mul(n, t)), add(b, mul(n, t)), o.id, 7, true);
      } else if (oType === "double") {
        // CR-07: Double hinged / French doors — two half-width opposing swing arcs
        const halfW = o.width / 2;
        const swing = mul(n, o.swing === "in" ? 1 : -1);
        for (const [hinge, dir] of [[a, d], [b, mul(d, -1)]] as [Point, Point][]) {
          const end = add(hinge, mul(swing, halfW));
          line("opening", hinge, end, o.id, 14);
          out.push({
            kind: "arc",
            id: o.id,
            center: hinge,
            radius: halfW,
            startAngle: Math.atan2(dir[1], dir[0]),
            endAngle: Math.atan2(swing[1], swing[0]),
            clockwise: dir[0] * swing[1] - dir[1] * swing[0] < 0,
            stroke: "#7c8589",
            width: 8,
            role: "swing",
          });
        }
      } else {
        const hinge = o.hinge === "left" ? a : b,
          dir = mul(d, o.hinge === "left" ? 1 : -1),
          swing = mul(n, o.swing === "in" ? 1 : -1),
          end = add(hinge, mul(swing, o.width)),
          startAngle = Math.atan2(dir[1], dir[0]),
          endAngle = Math.atan2(swing[1], swing[0]);
        line("opening", hinge, end, o.id, 16);
        out.push({
          kind: "arc",
          id: o.id,
          center: hinge,
          radius: o.width,
          startAngle,
          endAngle,
          clockwise: dir[0] * swing[1] - dir[1] * swing[0] < 0,
          stroke: "#7c8589",
          width: 8,
          role: "swing",
        });
      }
      text(add(mul(add(a, b), 0.5), mul(n, t + 210)), mark, 130, o.id);
    }
    // CR-07: Skylights, Roof Windows & Operable Louvred Sunroofs in plan
    for (const sk of (p.skylights ?? []).filter((s) => s.levelId === levelId)) {
      const ang = ((sk.angleDeg ?? 0) * Math.PI) / 180;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      const nx = -dy, ny = dx;
      const hw = sk.width / 2, hl = sk.length / 2;
      const corners: Point[] = [
        [sk.center[0] - dx * hw - nx * hl, sk.center[1] - dy * hw - ny * hl],
        [sk.center[0] + dx * hw - nx * hl, sk.center[1] + dy * hw - ny * hl],
        [sk.center[0] + dx * hw + nx * hl, sk.center[1] + dy * hw + ny * hl],
        [sk.center[0] - dx * hw + nx * hl, sk.center[1] - dy * hw + ny * hl],
      ];
      for (let i = 0; i < 4; i++) line("opening", corners[i]!, corners[(i + 1) % 4]!, sk.id, 10, true);
      if (sk.kind === "sunroof-louvre") {
        const slats = Math.max(3, Math.min(18, Math.round(sk.length / 220)));
        for (let i = 1; i < slats; i++) {
          const f = i / slats;
          const pA: Point = [corners[0]![0] + (corners[3]![0] - corners[0]![0]) * f, corners[0]![1] + (corners[3]![1] - corners[0]![1]) * f];
          const pB: Point = [corners[1]![0] + (corners[2]![0] - corners[1]![0]) * f, corners[1]![1] + (corners[2]![1] - corners[1]![1]) * f];
          line("opening", pA, pB, sk.id, 6);
        }
      } else {
        line("opening", corners[0]!, corners[2]!, sk.id, 6, true);
        line("opening", corners[1]!, corners[3]!, sk.id, 6, true);
      }
      text(sk.center, `${sk.tag} (${sk.kind === "sunroof-louvre" ? "SUNROOF" : "SKYLIGHT"})`, 115, sk.id);
    }
    // CR-10: Stairs (including fire-isolated concrete stair cores), Elevators/Lifts, Columns, Beams & Balustrades in plan
    for (const st of (p.stairs ?? []).filter((s) => s.levelId === levelId)) {
      const fp = stairFootprint(st);
      const metrics = stairMetrics(st);
      const fireIso = isFireIsolatedStair(st);
      poly([fp], st.id, fireIso ? "#e4e7ea" : "#f1ebe0", 10);
      if (fireIso) {
        const { doorSide, doorWidthMm, doorCenterOffsetMm, encT } = fireStairDoorConfig(st);
        const wallRings = shaftWallRings(fp, encT, doorSide, doorWidthMm, doorCenterOffsetMm);
        for (const ring of wallRings) {
          out.push({ kind: "path", id: st.id, rings: [ring], fill: "#9da4aa", stroke: "#991b1b", width: 16, role: "wall" });
        }
        const door = shaftDoorOpening(fp, doorSide, doorWidthMm, doorCenterOffsetMm, encT);
        out.push({ kind: "line", id: st.id, points: [door.a, door.b], stroke: "#b91c1c", width: 16, role: "opening" });
      }
      for (const step of stairSteps(st, level.elevation).slice(1)) {
        line("drawn", step.ring[0], step.ring[3], st.id, 6);
      }
      const midA = mul(add(fp[0]!, fp[3]!), 0.5);
      const midB = mul(add(fp[1]!, fp[2]!), 0.5);
      line("dimension", midA, midB, st.id, 10);
      const head = Math.min(300, distance(midA, midB) * 0.15, st.width * 0.32);
      const base = sub(midB, mul(unit(midA, midB), head));
      const wing = mul(unit(fp[1], fp[2]), head * 0.5);
      line("dimension", midB, add(base, wing), st.id, 14);
      line("dimension", midB, sub(base, wing), st.id, 14);
      const fireTag = fireIso ? ` · FIRE ${st.fireRating ?? "120/120/120"}` : "";
      text(mul(add(midA, midB), 0.5), `${st.name} UP · ${metrics.riserCount}R/${metrics.goingMm}G${fireTag}`, 115, st.id);
    }
    // Elevators / Lift shafts drawn on every served floor with standard architectural X void + landing doors
    for (const el of p.elevators ?? []) {
      const served = elevatorServedLevels(p, el);
      if (!served.some((lv) => lv.id === levelId)) continue;
      const outer = elevatorFootprint(el, 0);
      const wallT = el.wallThicknessMm ?? 200;
      const inner = elevatorFootprint(el, wallT);
      const doorSide = el.doorSide ?? "south";
      const doorW = el.doorWidthMm ?? 1100;
      const isFireLift = el.kind === "fire-fighter" || el.kind === "stretcher";
      // Clear shaft cavity
      out.push({ kind: "path", id: el.id, rings: [inner], fill: isFireLift ? "#f6ece9" : "#e9eef2", stroke: "#334155", width: 8, role: "drawn" });
      // Concrete shaft enclosure walls with landing door opening
      for (const ring of shaftWallRings(outer, wallT, doorSide, doorW)) {
        out.push({ kind: "path", id: el.id, rings: [ring], fill: "#8c969e", stroke: isFireLift ? "#991b1b" : "#1e293b", width: 16, role: "wall" });
      }
      // Standard architectural diagonal X across lift shaft void
      out.push({ kind: "line", id: el.id, points: [inner[0]!, inner[2]!], stroke: "#475569", width: 8, dash: true, role: "drawn" });
      out.push({ kind: "line", id: el.id, points: [inner[1]!, inner[3]!], stroke: "#475569", width: 8, dash: true, role: "drawn" });
      // Bi-parting stainless landing doors
      const door = shaftDoorOpening(outer, doorSide, doorW);
      out.push({ kind: "line", id: el.id, points: [door.a, door.b], stroke: "#0f766e", width: 18, role: "opening" });
      const kindLabel = el.kind === "fire-fighter" ? "FIRE LIFT" : el.kind === "stretcher" ? "STRETCHER LIFT" : el.kind === "goods" ? "GOODS LIFT" : "LIFT";
      text(el.center, `${el.tag} · ${kindLabel}`, 120, el.id);
    }
    const levelColumns = (p.columns ?? []).filter((c) => c.levelId === levelId);
    levelColumns.forEach((col, colIndex) => {
      const hw = col.widthMm / 2, hd = col.depthMm / 2;
      const haloRadius = Math.max(hw, hd) + 95;
      out.push({ kind: "circle", id: col.id, center: col.center, radius: haloRadius, fill: "none", stroke: "#395b49", width: 10, dash: true, role: "drawn" });
      if (col.shape === "round") {
        out.push({ kind: "circle", id: col.id, center: col.center, radius: hw, fill: "#9aa5b1", stroke: "#26343d", width: 14, role: "wall" });
      } else {
        poly(
          [[[col.center[0] - hw, col.center[1] - hd], [col.center[0] + hw, col.center[1] - hd], [col.center[0] + hw, col.center[1] + hd], [col.center[0] - hw, col.center[1] + hd]]],
          col.id,
          "#9aa5b1",
          14,
        );
      }
      const crossHw = Math.max(hw, 65), crossHd = Math.max(hd, 65);
      out.push({ kind: "line", id: col.id, points: [[col.center[0] - crossHw, col.center[1] - crossHd], [col.center[0] + crossHw, col.center[1] + crossHd]], stroke: "#1f2930", width: 12, role: "drawn" });
      out.push({ kind: "line", id: col.id, points: [[col.center[0] + crossHw, col.center[1] - crossHd], [col.center[0] - crossHw, col.center[1] + crossHd]], stroke: "#1f2930", width: 12, role: "drawn" });
    });
    // #245: tags that would print on top of each other collapse into one range label ("C1–C40 @ 150 crs").
    for (const lab of declutterColumnLabels(levelColumns)) {
      text(lab.at, lab.text, 140, lab.ids[0]);
    }
    for (const bm of (p.beams ?? []).filter((b) => b.levelId === levelId)) {
      line("drawn", bm.a, bm.b, bm.id, 14, true);
      text(mul(add(bm.a, bm.b), 0.5), `${bm.name} (${bm.widthMm}×${bm.depthMm})`, 105, bm.id);
    }
    for (const bal of (p.balustrades ?? []).filter((b) => b.levelId === levelId)) {
      line("opening", bal.a, bal.b, bal.id, 12);
    }
    // S2: Building services & fixture point plan symbols (downpipes, taps, meter box, NBN, gas, HWU, AC, solar, tank)
    for (const sp of (p.servicePoints ?? []).filter((item) => item.levelId === levelId)) {
      const r = resolveServicePoint(p, sp);
      const [cx, cy] = r.position;
      const stroke = r.meta.colorHex;
      if (sp.type === "downpipe" || sp.type === "stormwater-outlet" || sp.type === "garden-tap") {
        const rad = sp.type === "stormwater-outlet" ? 130 : sp.type === "downpipe" ? 95 : 85;
        const segs = 16;
        const pts: Point[] = Array.from({ length: segs }, (_, k) => {
          const a = (k / segs) * Math.PI * 2;
          return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad] as Point;
        });
        out.push({ kind: "path", id: sp.id, rings: [pts], fill: sp.type === "downpipe" ? "#dde5eb" : "#e3f2f6", stroke, width: 12, role: "drawn" });
        out.push({ kind: "line", id: sp.id, points: [[cx - rad * 0.7, cy], [cx + rad * 0.7, cy]], stroke, width: 10, role: "drawn" });
        out.push({ kind: "line", id: sp.id, points: [[cx, cy - rad * 0.7], [cx, cy + rad * 0.7]], stroke, width: 10, role: "drawn" });
      } else {
        const hw = Math.max(130, r.widthMm / 2);
        const hd = Math.max(95, r.depthMm / 2);
        const [tx, ty] = r.tangent;
        const [nx, ny] = r.normal;
        const c1: Point = [cx - tx * hw - nx * hd, cy - ty * hw - ny * hd];
        const c2: Point = [cx + tx * hw - nx * hd, cy + ty * hw - ny * hd];
        const c3: Point = [cx + tx * hw + nx * hd, cy + ty * hw + ny * hd];
        const c4: Point = [cx - tx * hw + nx * hd, cy - ty * hw + ny * hd];
        out.push({ kind: "path", id: sp.id, rings: [[c1, c2, c3, c4]], fill: "#f7f3e8", stroke, width: 12, role: "drawn" });
        out.push({ kind: "line", id: sp.id, points: [c1, c3], stroke, width: 8, role: "drawn" });
      }
      text([cx + r.normal[0] * 260, cy + r.normal[1] * 260], sp.tag, 125, sp.id);
    }
    // S4: Structural footings/piers & roof trusses in 2D plan
    for (const ft of (p.footings ?? []).filter((item) => item.levelId === levelId)) {
      if ((ft.kind === "strip-footing" || ft.kind === "edge-beam") && ft.a && ft.b) {
        const u = unit(ft.a, ft.b);
        const perp: Point = [-u[1], u[0]];
        const hw = ft.widthMm / 2;
        const ring: Point[] = [
          add(ft.a, mul(perp, hw)),
          add(ft.b, mul(perp, hw)),
          add(ft.b, mul(perp, -hw)),
          add(ft.a, mul(perp, -hw)),
        ];
        out.push({ kind: "path", id: ft.id, rings: [ring], fill: "none", stroke: "#5a636a", width: 8, role: "drawn" });
        line("drawn", ft.a, ft.b, ft.id, 6, true);
        text(mul(add(ft.a, ft.b), 0.5), ft.tag, 110, ft.id);
      } else if (ft.center) {
        const [cx, cy] = ft.center;
        if (ft.shape === "round" || ft.kind === "pier-footing") {
          const rad = ft.widthMm / 2;
          const pts: Point[] = Array.from({ length: 16 }, (_, k) => {
            const a = (k / 16) * Math.PI * 2;
            return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad] as Point;
          });
          out.push({ kind: "path", id: ft.id, rings: [pts], fill: "#e6e8ea", stroke: "#475569", width: 10, role: "drawn" });
        } else {
          const hw = ft.widthMm / 2;
          const hd = ft.depthMm / 2;
          const ring: Point[] = [[cx - hw, cy - hd], [cx + hw, cy - hd], [cx + hw, cy + hd], [cx - hw, cy + hd]];
          out.push({ kind: "path", id: ft.id, rings: [ring], fill: "#e6e8ea", stroke: "#475569", width: 10, role: "drawn" });
        }
        text([cx, cy + ft.depthMm / 2 + 160], ft.tag, 110, ft.id);
      }
    }
    for (const tr of (p.trusses ?? []).filter((item) => item.levelId === levelId)) {
      line("drawn", tr.a, tr.b, tr.id, 6, true);
      text(mul(add(tr.a, tr.b), 0.5), tr.tag, 95, tr.id);
    }
    for (const r of rooms(p, levelId)) {
      text(r.point, r.name, 190, r.id);
      text(
        add(r.point, [0, 210]),
        `${r.areaM2.toFixed(2)} m² | P ${r.perimeterM.toFixed(2)} m`,
        125,
        r.id,
      );
      text(add(r.point, [0, 390]), `CL ${(r.height / 1000).toFixed(3)} m`, 115, r.id);
    }
    for (const d of p.dimensions) {
      const w = p.walls.find((w) => w.id === d.wallId)!;
      if (w.levelId !== levelId) continue;
      const dir = unit(w.a, w.b),
        n: Point = [-dir[1], dir[0]],
        a = add(w.a, mul(n, d.offset)),
        b = add(w.b, mul(n, d.offset));
      line("dimension", w.a, add(a, mul(n, 100)), d.id, 6);
      line("dimension", w.b, add(b, mul(n, 100)), d.id, 6);
      line("dimension", a, b, d.id, 7);
      for (const at of [a, b]) line("dimension", add(at, [-60, 60]), add(at, [60, -60]), d.id, 14);
      text(add(mul(add(a, b), 0.5), mul(n, 150)), distance(w.a, w.b).toFixed(0), 130, d.id);
    }
    for (const d of (p.freeDimensions ?? []).filter((d) => d.levelId === levelId)) {
      // Linear: measured along the line between the two picked points, drawn offset to one side of it.
      const dir = unit(d.a, d.b),
        n: Point = [-dir[1], dir[0]],
        a = add(d.a, mul(n, d.offset)),
        b = add(d.b, mul(n, d.offset));
      line("dimension", d.a, add(a, mul(n, 100)), d.id, 6);
      line("dimension", d.b, add(b, mul(n, 100)), d.id, 6);
      line("dimension", a, b, d.id, 7);
      for (const at of [a, b]) line("dimension", add(at, [-60, 60]), add(at, [60, -60]), d.id, 14);
      text(add(mul(add(a, b), 0.5), mul(n, 150)), distance(d.a, d.b).toFixed(0), 130, d.id);
    }
    // C-12: a note is its lines of text with the letter size it was given on paper, and its leader (a line and the two wings of an arrowhead) in the role of a dimension line.
    for (const note of (p.placedNotes ?? []).filter((e) => e.levelId === levelId)) {
      for (const l of noteLines(note, noteScale)) out.push({ kind: "text", center: l.at, text: l.text, size: noteSize(note, noteScale), paperMm: noteHeightMm(note), id: note.id, fill: "#26343d", role: "text" });
      const leader = leaderGeometry(note, noteScale);
      if (leader) {
        line("dimension", leader.from, leader.to, note.id, 7);
        for (const wing of leader.wings) line("dimension", leader.to, wing, note.id, 7);
      }
    }
    for (const l of p.lines.filter((l) => l.levelId === levelId)) line("drawn", l.a, l.b, l.id, 12);
    // C-01 and C-02: a polyline is drawn as its segments and a spline as its curve cut into straight pieces within its tolerance, every mark carrying the object's id.
    for (const e of (p.polylines ?? []).filter((e) => e.levelId === levelId)) for (const [a, b] of polylineSegments(e)) line("drawn", a, b, e.id, 12);
    for (const e of (p.splines ?? []).filter((e) => e.levelId === levelId)) {
      const curve = flattenSpline(e);
      for (let i = 1; i < curve.length; i++) line("drawn", curve[i - 1]!, curve[i]!, e.id, 12);
    }
    // C-10: a block instance is drawn as the shapes of its definition at its place, turn and scale, every mark carrying the instance's id, and each attribute's value as text under its place.
    for (const i of (p.blockInstances ?? []).filter((i) => i.levelId === levelId)) {
      const def = (p.blockDefinitions ?? []).find((d) => d.id === i.definitionId);
      if (!def) continue;
      for (const m of instanceMembers(def, i)) {
        if (m.kind === "line") line("drawn", m.a, m.b, i.id, 12);
        else if (m.kind === "polyline") for (const [a, b] of polylineSegments(m)) line("drawn", a, b, i.id, 12);
        else if (m.kind === "spline") { const curve = flattenSpline(m); for (let k = 1; k < curve.length; k++) line("drawn", curve[k - 1]!, curve[k]!, i.id, 12); }
        else if (m.kind === "circle") out.push({ kind: "circle", id: i.id, center: m.center, radius: m.radius, stroke: "#586773", width: 10, role: "drawn" });
        else out.push({ kind: "arc", id: i.id, center: m.center, radius: m.radius, startAngle: m.startAngle, endAngle: m.endAngle, clockwise: m.clockwise ?? false, stroke: "#586773", width: 12, role: "drawn" });
      }
      def.attributes.forEach((a, k) => text([i.at[0], i.at[1] + 160 + k * 190], attributeValue(def, i, a.tag), 130, i.id));
    }
    for (const c of p.circles.filter((c) => c.levelId === levelId))
      out.push({
        kind: "circle",
        id: c.id,
        center: c.center,
        radius: c.radius,
        stroke: "#586773",
        width: 10,
        role: "drawn",
      });
    for (const a of p.arcs.filter((a) => a.levelId === levelId))
      out.push({
        kind: "arc",
        id: a.id,
        center: a.center,
        radius: a.radius,
        startAngle: a.startAngle,
        endAngle: a.endAngle,
        clockwise: a.clockwise,
        stroke: "#586773",
        width: 12,
        role: "drawn",
      });
    for (const g of p.grids) {
      const a: Point =
          g.axis === "x" ? [g.position, bounds.min[1] - 1000] : [bounds.min[0] - 1000, g.position],
        b: Point =
          g.axis === "x" ? [g.position, bounds.max[1] + 1000] : [bounds.max[0] + 1000, g.position];
      line("grid", a, b, g.id, 5, true);
      out.push({
        kind: "circle",
        id: g.id,
        center: a,
        radius: 160,
        stroke: "#7c868e",
        width: 6,
        fill: "#fffefa",
        role: "grid",
      });
      text(add(a, [0, 45]), g.label, 140, g.id);
    }
    // High-contrast section line with directional look arrows & A bubbles at both ends
    out.push({ kind: "line", points: [p.section.a, p.section.b], id: "section", width: 14, dash: true, stroke: "#364449", role: "section" });
    if (distance(p.section.a, p.section.b) >= 1) {
      const secDir = unit(p.section.a, p.section.b);
      const lookDir: Point = [secDir[1], -secDir[0]];
      for (const endPt of [p.section.a, p.section.b]) {
        const tip = add(endPt, mul(lookDir, 300));
        out.push({ kind: "line", points: [endPt, tip], id: "section", width: 14, stroke: "#364449", role: "section" });
        out.push({ kind: "line", points: [tip, add(tip, add(mul(lookDir, -110), mul(secDir, 80)))], id: "section", width: 14, stroke: "#364449", role: "section" });
        out.push({ kind: "line", points: [tip, add(tip, add(mul(lookDir, -110), mul(secDir, -80)))], id: "section", width: 14, stroke: "#364449", role: "section" });
        const bubbleAt = add(endPt, mul(lookDir, -200));
        out.push({ kind: "circle", id: "section", center: bubbleAt, radius: 175, fill: "#fffefa", stroke: "#364449", width: 14, role: "section" });
        text(add(bubbleAt, [0, 50]), "A", 165, "section");
      }
    } else {
      text(add(p.section.a, [0, -180]), "A", 145, "section");
      text(add(p.section.b, [0, -180]), "A", 145, "section");
    }
    return out;
  }
  if (view === "section") {
    const dir = unit(p.section.a, p.section.b),
      length = distance(p.section.a, p.section.b),
      toS = (pt: Point) => (pt[0] - p.section.a[0]) * dir[0] + (pt[1] - p.section.a[1]) * dir[1],
      intervals = (polys: MultiPolygon) => {
        const cuts = [0, length];
        for (const poly of polys)
          for (const ring of poly)
            for (let i = 0; i < ring.length - 1; i++) {
              const hit = intersection(p.section.a, p.section.b, ring[i], ring[i + 1]);
              if (hit) cuts.push(toS(hit));
            }
        cuts.sort((a, b) => a - b);
        const segments: Point[] = [];
        for (let i = 0; i < cuts.length - 1; i++) {
          const a = cuts[i],
            b = cuts[i + 1],
            mid = add(p.section.a, mul(dir, (a + b) / 2));
          if (
            b - a > 0.001 &&
            polys.some(
              (poly) =>
                pointInPolygon(mid, poly[0]) && !poly.slice(1).some((h) => pointInPolygon(mid, h)),
            )
          )
            segments.push([a, b]);
        }
        return segments;
      };
    for (const s of wallSolids(p).filter((s) => s.kind !== "void"))
      for (const [a, b] of intervals(s.polygons))
        poly(
          [
            [
              [a, -s.top],
              [b, -s.top],
              [b, -s.bottom],
              [a, -s.bottom],
            ],
          ],
          s.wallId,
          hatchColors[s.hatch],
          16,
          s.hatch,
        );
    for (const s of p.slabs) {
      const y = p.levels.find((l) => l.id === s.levelId)!.elevation + s.offset;
      for (const [a, b] of intervals([[s.points.concat([s.points[0]])]]))
        poly(
          [
            [
              [a, -y],
              [b, -y],
              [b, -y + s.thickness],
              [a, -y + s.thickness],
            ],
          ],
          s.id,
          hatchColors.concrete,
          16,
          "concrete",
        );
    }
    for (const r of p.roofs) {
      const base = p.levels.find((l) => l.id === r.levelId)!.elevation + r.offset;
      for (const f of roofFaces(r)) {
        const hits: Point[] = [];
        for (let i = 0; i < f.points.length; i++) {
          const j = (i + 1) % f.points.length,
            h = intersection(p.section.a, p.section.b, f.points[i], f.points[j]);
          if (h) {
            const t = distance(f.points[i], h) / distance(f.points[i], f.points[j]);
            hits.push([toS(h), -base - f.heights[i] - (f.heights[j] - f.heights[i]) * t]);
          }
        }
        if (hits.length >= 2) line("wall", hits[0], hits[hits.length - 1], r.id, 24);
      }
    }
    for (const roof of p.roofs) {
      const base = p.levels.find((l) => l.id === roof.levelId)!.elevation + roof.offset;
      for (const trim of roofTrims(roof)) {
        const hits: Point[] = [],
          signed = (p: [number, number, number]) =>
            (p[0] - pSection[0]) * dir[1] - (p[2] - pSection[1]) * dir[0],
          pSection = p.section.a;
        for (const face of trim.faces)
          for (let i = 0; i < face.length; i++) {
            const a = face[i],
              b = face[(i + 1) % face.length],
              va = signed(a),
              vb = signed(b);
            if (Math.abs(va) < 0.001) hits.push([toS([a[0], a[2]]), -base - a[1]]);
            if (va * vb < 0) {
              const t = va / (va - vb);
              hits.push([
                toS([a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t]),
                -base - a[1] - (b[1] - a[1]) * t,
              ]);
            }
          }
        const ring = convexHull(hits);
        if (ring.length >= 3) poly([ring], roof.id, "#9fa9a5", 5);
      }
    }
    for (const col of p.columns ?? []) {
      const lv = p.levels.find((l) => l.id === col.levelId);
      if (!lv) continue;
      const hw = col.widthMm / 2, hd = col.depthMm / 2;
      const ring: Point[] = [[col.center[0] - hw, col.center[1] - hd], [col.center[0] + hw, col.center[1] - hd], [col.center[0] + hw, col.center[1] + hd], [col.center[0] - hw, col.center[1] + hd]];
      for (const [a, b] of intervals([[ring.concat([ring[0]!])]])) {
        poly([[[a, -lv.elevation - col.heightMm], [b, -lv.elevation - col.heightMm], [b, -lv.elevation], [a, -lv.elevation]]], col.id, "#9aa5b1", 12, "concrete");
      }
    }
    for (const ft of p.footings ?? []) {
      if (!ft.center) continue;
      const lv = p.levels.find((l) => l.id === ft.levelId);
      if (!lv) continue;
      const hw = ft.widthMm / 2, hd = ft.depthMm / 2;
      const ring: Point[] = [[ft.center[0] - hw, ft.center[1] - hd], [ft.center[0] + hw, ft.center[1] - hd], [ft.center[0] + hw, ft.center[1] + hd], [ft.center[0] - hw, ft.center[1] + hd]];
      for (const [a, b] of intervals([[ring.concat([ring[0]!])]])) {
        poly([[[a, -lv.elevation], [b, -lv.elevation], [b, -lv.elevation + ft.heightMm], [a, -lv.elevation + ft.heightMm]]], ft.id, "#8a9096", 12, "concrete");
      }
    }
    for (const el of p.elevators ?? []) {
      const ext = elevatorVerticalExtent(p, el);
      const fp = elevatorFootprint(el, 0);
      for (const [a, b] of intervals([[fp.concat([fp[0]!])]])) {
        poly([[[a, -ext.overrunTopMm], [b, -ext.overrunTopMm], [b, -ext.pitBottomMm], [a, -ext.pitBottomMm]]], el.id, "#e6ecf0", 16);
        line("drawn", [a, -ext.overrunTopMm], [b, -ext.pitBottomMm], el.id, 6, true);
        line("drawn", [b, -ext.overrunTopMm], [a, -ext.pitBottomMm], el.id, 6, true);
        text([(a + b) / 2, -ext.overrunTopMm - 280], `${el.tag} OVERRUN`, 130, el.id);
      }
    }
    for (const st of p.stairs ?? []) {
      const lv = p.levels.find((l) => l.id === st.levelId);
      if (!lv) continue;
      const fp = stairFootprint(st);
      for (const [a, b] of intervals([[fp.concat([fp[0]!])]])) {
        poly([[[a, -lv.elevation - st.riseMm], [b, -lv.elevation - st.riseMm], [b, -lv.elevation], [a, -lv.elevation]]], st.id, isFireIsolatedStair(st) ? "#e4e7ea" : "#f1ebe0", 12);
        line("drawn", [a, -lv.elevation], [b, -lv.elevation - st.riseMm], st.id, 10);
      }
    }
    const maxLevelTop = Math.max(...p.levels.map((l) => l.elevation + l.height), 3000) + 4500;
    const minLevelBot = Math.min(...p.levels.map((l) => l.elevation), 0) - 2000;
    for (const g of p.grids) {
      const hit = g.axis === "x"
        ? intersection(p.section.a, p.section.b, [g.position, -1e6], [g.position, 1e6])
        : intersection(p.section.a, p.section.b, [-1e6, g.position], [1e6, g.position]);
      if (!hit) continue;
      const sx = toS(hit);
      line("grid", [sx, -maxLevelTop], [sx, -minLevelBot], g.id, 5, true);
      out.push({ kind: "circle", id: g.id, center: [sx, -maxLevelTop - 220], radius: 220, stroke: "#7c868e", width: 6, fill: "#fffefa", role: "grid" });
      text([sx, -maxLevelTop - 160], g.label, 160, g.id);
    }
    for (const l of p.levels) {
      line("level", [0, -l.elevation], [length, -l.elevation], undefined, 5, true);
      text([length + 150, -l.elevation], `${l.name} RL ${(l.elevation / 1000).toFixed(3)} m`, 140);
      line("level", [0, -l.elevation - l.height], [length, -l.elevation - l.height], undefined, 5, true);
    }
    text([length / 2, -minLevelBot + 900], "SECTION A–A / cut walls, slabs, lifts, fire stairs, piers & RL datums", 190);
    return out;
  }
  if (view === "schedule") return schedulePrimitives(p, levelId);
  const horizontal = (pt: Point) =>
      view === "north" ? -pt[0] : view === "south" ? pt[0] : view === "east" ? -pt[1] : pt[1],
    depth = (pt: Point) =>
      view === "north" ? pt[1] : view === "south" ? -pt[1] : view === "east" ? -pt[0] : pt[0];
  for (const w of [...p.walls].sort((a, b) => depth(b.a) - depth(a.a))) {
    const y = p.levels.find((l) => l.id === w.levelId)!.elevation,
      x1 = horizontal(w.a),
      x2 = horizontal(w.b);
    if (Math.abs(x2 - x1) < 1) continue;
    poly(
      [
        [
          [x1, -y],
          [x2, -y],
          [x2, -y - w.height],
          [x1, -y - w.height],
        ],
      ],
      w.id,
      "#ece9df",
      10,
    );
    for (const o of p.openings.filter((o) => o.wallId === w.id)) {
      const dir = unit(w.a, w.b),
        a = horizontal(add(w.a, mul(dir, o.offset - o.width / 2))),
        b = horizontal(add(w.a, mul(dir, o.offset + o.width / 2)));
      poly(
        [
          [
            [a, -y - o.sill],
            [b, -y - o.sill],
            [b, -y - o.sill - o.height],
            [a, -y - o.sill - o.height],
          ],
        ],
        o.id,
        o.kind === "void" ? "#ffffff" : o.kind === "window" ? "#b5c6c8" : "#d3d7d2",
        9,
        "none",
        "opening",
      );
      text([(a + b) / 2, -y - o.sill - o.height / 2], o.kind === "void" ? `VOID ${o.tag}` : o.tag, 130, o.id);
    }
  }
  for (const r of p.roofs) {
    const y = p.levels.find((l) => l.id === r.levelId)!.elevation + r.offset;
    for (const f of roofFaces(r))
      poly(
        [f.points.map((pt, i) => [horizontal(pt), -y - f.heights[i]] as Point)],
        r.id,
        "#adb3b5",
        10,
      );
  }
  for (const roof of p.roofs) {
    const base = p.levels.find((l) => l.id === roof.levelId)!.elevation + roof.offset;
    for (const trim of roofTrims(roof))
      for (const face of trim.faces)
        poly(
          [face.map((pt) => [horizontal([pt[0], pt[2]]), -base - pt[1]] as Point)],
          roof.id,
          "#a5adaa",
          5,
        );
  }
  const min = Math.min(...[bounds.min, bounds.max].map(horizontal)) - 500,
    max = Math.max(...[bounds.min, bounds.max].map(horizontal)) + 500;
  for (const l of p.levels) {
    line("level", [min, -l.elevation], [max, -l.elevation], undefined, 5, true);
    text([max + 450, -l.elevation], `${l.name} +${(l.elevation / 1000).toFixed(3)}`, 140);
  }
  text([(min + max) / 2, 800], view.toUpperCase() + " ELEVATION", 190);
  return out;
}
/**
 * What a view of the design draws. C-06: the marks of an object on a hidden layer are left out of the plan, the section and the elevations, so the plan, the picks, the marquee and the sheets do not
 * show it; the schedule lists what the design holds whatever is hidden, and nothing that is computed from the design (rooms, quantities) reads this.
 *
 * C-12 (b): `noteScale` is the drawing scale a note's paper height is turned into design millimetres at (the 50 of 1:50). A sheet viewport passes its own; the editor and every other caller get the
 * reference scale, so a note is drawn there as it always was.
 */
export function primitives(p: ArchitectProject, levelId: string, view: View = "plan", noteScale: number = NOTE_REFERENCE_SCALE): Primitive[] {
  const out = drawPrimitives(p, levelId, view, noteScale);
  if (view === "schedule") return out;
  const hidden = hiddenIds(p);
  return hidden.size ? out.filter((mark) => !mark.id || !hidden.has(mark.id)) : out;
}

/**
 * The door and window schedule (SC-02): the table a drawing set carries beside its plans.
 *
 * It is emitted as the primitives it is — a title, a heading rule and one row per opening on the level — so
 * it prints through the same path as every other view and needs no second renderer. Sizes are model units
 * like the rest of a viewport's content, so the viewport's own scale governs how large the table prints;
 * the renderer's 5.5 pt floor keeps a small scale legible rather than silently vanishing.
 */
export function schedulePrimitives(p: ArchitectProject, levelId: string): Primitive[] {
  const out: Primitive[] = [],
    level = p.levels.find((l) => l.id === levelId),
    bounds = projectBounds(p),
    line = (a: Point, b: Point, id?: string, width = 12) =>
      out.push({ kind: "line", points: [a, b], id, width, stroke: "#414952", role: "drawn" }),
    text = (at: Point, value: string, size = 150, id?: string) =>
      out.push({ kind: "text", center: at, text: value, size, id, fill: "#26343d", role: "text" });

  const wallIds = new Set(p.walls.filter((w) => w.levelId === levelId).map((w) => w.id));
  const openings = p.openings.filter((o) => wallIds.has(o.wallId));
  const host = (wallId: string) => p.walls.find((w) => w.id === wallId)?.layers[0]?.name ?? wallId;
  /* The table is laid out for a 1:50 viewport — the scale a schedule is drawn at — and its footprint is
     sized so that the whole of it lands inside an A3 viewport at that scale: 20 000 model units is 400 mm
     on paper there, and a column pair either side of that would be clipped away by the viewport the
     renderer sets, which is exactly the failure this replaced. A viewport at a smaller scale prints the
     same table larger; the emission does not depend on the paper. */
  const columns = [2000, 6500, 11000, 15000, 18000],
    head = ["TAG", "TYPE", "SIZE (mm)", "SILL (mm)", "HOST WALL"],
    rowGap = 260,
    left = bounds.min[0],
    top = bounds.max[1];

  text([left + 10000, top], `DOOR & WINDOW SCHEDULE — ${level?.name ?? levelId}`, 190, "schedule-title");
  head.forEach((value, i) => text([left + columns[i], top - 520], value, 150, `schedule-head-${i}`));
  line([left, top - 620], [left + 20000, top - 620], "schedule-rule", 6);

  if (!openings.length) {
    text([left + 10000, top - 900], "No doors or windows are recorded on this level.", 150, "schedule-empty");
    return out;
  }
  // #212: Group repeated Type Marks (e.g. D04 × 3, W01 × 3) and display actual opening type labels.
  const grouped = new Map<
    string,
    { mark: string; sample: (typeof openings)[number]; count: number; hosts: Set<string> }
  >();
  for (const o of openings) {
    const mark = effectiveTypeMark(o);
    const existing = grouped.get(mark);
    if (existing) {
      existing.count += 1;
      existing.hosts.add(host(o.wallId));
    } else {
      grouped.set(mark, { mark, sample: o, count: 1, hosts: new Set([host(o.wallId)]) });
    }
  }
  const rows = [...grouped.values()].sort((a, b) => a.mark.localeCompare(b.mark, undefined, { numeric: true }));
  rows.forEach((row, n) => {
    const o = row.sample;
    const tagCell = row.count > 1 ? `${row.mark} × ${row.count}` : row.mark;
    const hostCell = row.hosts.size === 1 ? [...row.hosts][0]! : `${row.hosts.size} walls`;
    const cells = [tagCell, openingTypeLabel(o), `${o.width} × ${o.height}`, String(o.sill), hostCell];
    cells.forEach((value, i) =>
      text([left + columns[i], top - 900 - n * rowGap], value, 140, `schedule-${o.id}-${i}`),
    );
  });
  return out;
}
export function arcPath(p: Primitive) {
  const c = p.center!,
    r = p.radius!,
    a = p.startAngle!,
    b = p.endAngle!,
    start = add(c, [Math.cos(a) * r, Math.sin(a) * r]),
    end = add(c, [Math.cos(b) * r, Math.sin(b) * r]);
  let delta = p.clockwise ? a - b : b - a;
  while (delta < 0) delta += Math.PI * 2;
  return `M ${start[0]} ${start[1]} A ${r} ${r} 0 ${delta > Math.PI ? 1 : 0} ${p.clockwise ? 0 : 1} ${end[0]} ${end[1]}`;
}
export function ringsPath(rings: Point[][]) {
  return rings.map((r) => "M " + r.map((p) => p.join(" ")).join(" L ") + " Z").join(" ");
}

export function hatchLines(rings: Point[][], kind: string): Point[][] {
  const all = rings.flat(),
    minX = Math.min(...all.map((p) => p[0])),
    maxX = Math.max(...all.map((p) => p[0])),
    minY = Math.min(...all.map((p) => p[1])),
    maxY = Math.max(...all.map((p) => p[1])),
    diagonal = kind !== "brick",
    low = diagonal ? minY - maxX : minY,
    high = diagonal ? maxY - minX : maxY,
    spacing = Math.max(kind === "insulation" ? 70 : 120, (high - low) / 350),
    result: Point[][] = [];
  for (let k = Math.floor(low / spacing) * spacing; k <= high; k += spacing) {
    const a: Point = [minX - 1, diagonal ? minX - 1 + k : k],
      b: Point = [maxX + 1, diagonal ? maxX + 1 + k : k],
      hits: Point[] = [];
    for (const ring of rings)
      for (let i = 0; i < ring.length; i++) {
        const h = intersection(a, b, ring[i], ring[(i + 1) % ring.length]);
        if (h && !hits.some((p) => distance(h, p) < 0.001)) hits.push(h);
      }
    hits.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < hits.length - 1; i++) {
      const mid = mul(add(hits[i], hits[i + 1]), 0.5);
      if (pointInPolygon(mid, rings[0]) && !rings.slice(1).some((h) => pointInPolygon(mid, h)))
        result.push([hits[i], hits[i + 1]]);
    }
  }
  return result;
}

function convexHull(input: Point[]) {
  const points = input
    .filter((p, i) => !input.slice(0, i).some((q) => distance(p, q) < 0.001))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (points.length < 3) return points;
  const turn = (a: Point, b: Point, c: Point) =>
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    half = (pts: Point[]) => {
      const out: Point[] = [];
      for (const p of pts) {
        while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
        out.push(p);
      }
      return out.slice(0, -1);
    };
  return [...half(points), ...half([...points].reverse())];
}
