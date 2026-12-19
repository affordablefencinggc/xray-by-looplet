import { z } from "zod";
import { designQuantities, elevatorServedLevels, isFireIsolatedStair, polygonArea, polygonIntersection, rooms } from "./geometry.ts";
import { describeWallSolidOverlap, wallSolidOverlap } from "./wallFootprintOverlap.ts";
import { isPierFootingSlab } from "./ifc.ts";
import { area, intersection, pointInPolygon, validateProject, wallThickness, type ArchitectProject, type Point, type Roof, type Slab, type Wall } from "./model.ts";

/**
 * Q-04: a check of the authored model for problems that the loader accepts but that make a model wrong or misleading:
 * walls drawn on top of each other, rooms whose walls do not close into a loop, slabs and roofs that overlap, rooms with no floor
 * under them, and walls with no material. Every finding names the elements in words, gives the measured numbers and says what to do.
 * The numbers come from the app's own geometry (the same functions that produce the design quantities and the room areas), so a
 * finding cannot claim an effect the quantities do not have. This is a check of the design's walls, rooms, slabs and roofs, not of
 * solid geometry: a design transferred from an imported IFC model is read as the simplified outlines the transfer wrote, and no
 * manifold or missing-face check on imported solids is made here or claimed.
 */
export type ModelIssueCode =
  | "duplicate-wall" | "overlapping-walls" | "open-room" | "room-not-enclosed" | "room-tag-in-wall"
  | "overlapping-slabs" | "overlapping-roofs" | "room-no-floor" | "wall-no-material" | "overlapping-wall-solids"
  | "no-slab" | "no-roof" | "door-width-limit" | "room-no-door" | "external-wall-no-openings"
  | "high-rise-no-elevator" | "high-rise-no-fire-lift" | "high-rise-no-fire-stairs" | "high-rise-single-fire-stair" | "vertical-core-incomplete";
export type ModelIssue = { code: ModelIssueCode; elements: string[]; message: string; numbers?: Record<string, number> };

const TOL = 1; // mm
const GAP_LIMIT = 1000; // mm: a wall end further than this from every other wall is a stub, not a near miss in a loop
const FLOOR_TOLERANCE = 300; // mm: how far a slab top may sit from the level it serves
const MIN_OVERLAP_M2 = 0.01;
const lengthOf = (w: Wall) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
const near = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= TOL;
const m2 = (v: number) => v.toFixed(2);
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const demolished = (e: { lifecycle?: { status: string } }) => e.lifecycle?.status === "demolished";
const replacement = (a: { lifecycle?: { status: string } }, b: { lifecycle?: { status: string } }) => {
  const sa = a.lifecycle?.status, sb = b.lifecycle?.status;
  return (sa === "demolished" && sb === "new") || (sa === "new" && sb === "demolished");
};

/** Distance from p to the infinite line through a and b, and the parameter of p along a to b. */
function along(a: Point, b: Point, p: Point) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len;
  const off = Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len;
  return { t, off, len };
}
/** Whether p lies inside the footprint of wall o (its centre line widened by its thickness, square ends), the way the app's own room finder sees it. */
function insideWall(p: Point, o: Wall, tol = 0.5) {
  const { t, off, len } = along(o.a, o.b, p);
  return t >= -tol && t <= len + tol && off <= wallThickness(o) / 2 + tol;
}
function distanceToSegment(p: Point, a: Point, b: Point) {
  const { t, len } = along(a, b, p), c = Math.max(0, Math.min(len, t)), k = c / len;
  return Math.hypot(p[0] - (a[0] + (b[0] - a[0]) * k), p[1] - (a[1] + (b[1] - a[1]) * k));
}
const ring = (points: Point[]): Point[] => points.length && (points[0][0] !== points.at(-1)![0] || points[0][1] !== points.at(-1)![1]) ? [...points, points[0]] : points;
const footprint = (points: Point[]) => [[ring(points)]];
const name = (w: { name: string }) => `"${w.name}"`;

export function checkModel(project: ArchitectProject, options: { includeAdvisories?: boolean } = {}): ModelIssue[] {
  const issues: ModelIssue[] = [];
  const levelName = new Map(project.levels.map(l => [l.id, l.name]));
  const levelElevation = new Map(project.levels.map(l => [l.id, l.elevation]));
  const walls = project.walls;

  // What the design quantities count for each wall, measured on demand: the face area of its largest layer. Null if the geometry cannot be evaluated.
  let counted: Map<string, number> | null | undefined;
  const countedM2 = (id: string): number | null => {
    if (counted === undefined) {
      try {
        counted = new Map();
        for (const row of designQuantities(project).rows) counted.set(row.wallId, Math.max(counted.get(row.wallId) ?? 0, row.areaM2));
      } catch { counted = null; }
    }
    return counted ? counted.get(id) ?? 0 : null;
  };
  const faceM2 = (w: Wall) => lengthOf(w) * w.height / 1e6;

  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      const a = walls[i], b = walls[j];
      if (a.levelId !== b.levelId) continue;
      // Demolished and new walls may share a line: that is a replacement, not a duplicate.
      if (replacement(a, b)) continue;
      const where = `on level ${levelName.get(a.levelId) ?? a.levelId}`;
      const same = (near(a.a, b.a) && near(a.b, b.b)) || (near(a.a, b.b) && near(a.b, b.a));
      let overlapMm = 0;
      if (same) overlapMm = lengthOf(a);
      else {
        const p = along(a.a, a.b, b.a), q = along(a.a, a.b, b.b);
        if (p.off > TOL || q.off > TOL) { // not on the same line: their solids may still overlap
          const solids = wallSolidOverlap(a, b);
          if (solids) issues.push({ code: "overlapping-wall-solids", ...describeWallSolidOverlap(a, b, solids, levelName.get(a.levelId) ?? a.levelId) });
          continue;
        }
        const lo = Math.max(0, Math.min(p.t, q.t)), hi = Math.min(p.len, Math.max(p.t, q.t));
        if (hi - lo <= TOL) continue;
        overlapMm = hi - lo;
      }
      const listed = faceM2(a) + faceM2(b), drawn = listed - overlapMm * Math.min(a.height, b.height) / 1e6;
      const ca = countedM2(a.id), cb = countedM2(b.id);
      const effect = ca === null || cb === null ? "" : ` The design quantities count ${m2(ca)} m2 for ${name(a)} and ${m2(cb)} m2 for ${name(b)}, but the DXF and IFC exports contain both walls in full, so a program reading those files adds ${m2(listed)} m2 of wall face where ${m2(drawn)} m2 is drawn.`;
      const numbers = { overlapMm: r4(overlapMm), listedM2: r4(listed), drawnM2: r4(drawn), ...(ca === null || cb === null ? {} : { countedFirstM2: r4(ca), countedSecondM2: r4(cb) }) };
      if (same) issues.push({ code: "duplicate-wall", elements: [a.id, b.id], numbers, message: `Walls ${name(a)} and ${name(b)} ${where} are drawn between the same two points, so the model has a hidden duplicate surface.${effect} Delete one.` });
      else issues.push({ code: "overlapping-walls", elements: [a.id, b.id], numbers, message: `Walls ${name(a)} and ${name(b)} ${where} run along the same line and overlap for ${Math.round(overlapMm)} mm. Where they overlap there are two surfaces in the same place.${effect} Shorten one so they only meet at their ends.` });
    }
  }

  // Rooms. A room is enclosed when its tag lies inside a closed space of the union of the wall footprints: the app's own definition (geometry.rooms),
  // so "enclosed" here means exactly "the app can compute a floor area for it". The four-direction test below stays as the first, plain explanation.
  const dirs: Array<[string, number, number]> = [["east", 1, 0], ["west", -1, 0], ["north", 0, 1], ["south", 0, -1]];
  const spaces = new Map<string, Point[][] | null>();
  const spacesOf = (levelId: string): Point[][] | null => {
    if (!spaces.has(levelId)) {
      try { spaces.set(levelId, rooms({ ...project, walls: walls.filter(w => w.levelId === levelId && !demolished(w) && lengthOf(w) >= 1) }, levelId).map(r => r.ring)); }
      catch { spaces.set(levelId, null); } // the geometry could not be evaluated: no claim is made
    }
    return spaces.get(levelId)!;
  };
  const liveSlabs = project.slabs.filter(s => !demolished(s) && !isPierFootingSlab(s));
  for (const tag of project.roomTags) {
    const levelWalls = walls.filter(w => w.levelId === tag.levelId && !demolished(w) && lengthOf(w) >= 1);
    const level = levelName.get(tag.levelId) ?? tag.levelId;
    if (!levelWalls.length) {
      issues.push({ code: "open-room", elements: [tag.id], message: `Room "${tag.name}" on level ${level} has no walls on its level, so it is not enclosed. Draw the walls around it or remove the room tag.` });
      continue;
    }
    const host = levelWalls.find(w => insideWall(tag.point, w, 0));
    if (host) {
      issues.push({ code: "room-tag-in-wall", elements: [tag.id, host.id], numbers: { offCentreMm: r4(along(host.a, host.b, tag.point).off) }, message: `Room tag "${tag.name}" on level ${level} sits inside wall ${name(host)}, ${Math.round(along(host.a, host.b, tag.point).off)} mm from its centre line, so the room it belongs to cannot be found. Move the tag into the room.` });
      continue;
    }
    // Ray from the tag point along (dx, dy) against each wall: the distance to the nearest hit, or null.
    const reach = dirs.map(([label, dx, dy]) => {
      let best: number | null = null;
      for (const w of levelWalls) {
        const ex = w.b[0] - w.a[0], ey = w.b[1] - w.a[1];
        const denom = dx * ey - dy * ex;
        if (Math.abs(denom) < 1e-9) continue;
        const qx = w.a[0] - tag.point[0], qy = w.a[1] - tag.point[1];
        const t = (qx * ey - qy * ex) / denom, u = (qx * dy - qy * dx) / denom;
        if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6 && (best === null || t < best)) best = t;
      }
      return { label, best };
    });
    const open = reach.filter(r => r.best === null).map(r => r.label);
    if (open.length) {
      issues.push({ code: "open-room", elements: [tag.id], message: `Room "${tag.name}" on level ${level} has no wall to its ${open.join(" or ")}, so it is not enclosed and its area cannot be trusted. Close the walls around the room tag.` });
    } else {
      const found = spacesOf(tag.levelId);
      if (found && !found.some(r => pointInPolygon(tag.point, r))) {
        // Name the nearest break: a wall end that touches nothing, and how far it is from the nearest other wall.
        const extent = Math.max(...reach.map(r => r.best ?? 0));
        type Break = { wall: Wall; at: Point; other: Wall; gap: number; clear: number };
        const breaks: Break[] = [];
        for (const w of levelWalls) for (const at of [w.a, w.b]) {
          if (levelWalls.some(o => o.id !== w.id && insideWall(at, o))) continue; // something meets this end
          if (Math.hypot(at[0] - tag.point[0], at[1] - tag.point[1]) > 1.5 * extent) continue; // not part of this room's surroundings
          let other: Wall | null = null, gap = Infinity;
          for (const o of levelWalls) if (o.id !== w.id) { const d = distanceToSegment(at, o.a, o.b); if (d < gap) { gap = d; other = o; } }
          if (other && gap <= GAP_LIMIT) breaks.push({ wall: w, at, other, gap, clear: Math.max(0, gap - wallThickness(other) / 2) });
        }
        breaks.sort((x, y) => x.gap - y.gap);
        const pairs = new Set<string>(), shown: Break[] = [];
        for (const b of breaks) { const key = [b.wall.id, b.other.id].sort().join("|"); if (!pairs.has(key)) { pairs.add(key); shown.push(b); } }
        const first = shown[0];
        const where = shown.slice(0, 2).map(b => `wall ${name(b.wall)} ends at (${Math.round(b.at[0])}, ${Math.round(b.at[1])}) mm, ${Math.round(b.gap)} mm from the centre line of wall ${name(b.other)} (${Math.round(b.clear)} mm clear of its face)`).join("; and ");
        issues.push({
          code: "room-not-enclosed", elements: [tag.id, ...new Set(shown.slice(0, 2).flatMap(b => [b.wall.id, b.other.id]))],
          ...(first ? { numbers: { gapMm: r4(first.gap), clearMm: r4(first.clear) } } : {}),
          message: `Room "${tag.name}" on level ${level} is not enclosed: the walls around it do not form a closed loop, so the app finds no floor area for it.${first ? ` The nearest break: ${where}. Join them.` : " Close the walls so they meet at their ends."}`,
        });
      }
    }
    // A floor under the room, when the design draws floor slabs at all.
    if (liveSlabs.length) {
      const roomElevation = levelElevation.get(tag.levelId) ?? 0;
      const served = liveSlabs.some(s => Math.abs((levelElevation.get(s.levelId) ?? 0) + s.offset - roomElevation) <= FLOOR_TOLERANCE && pointInPolygon(tag.point, s.points));
      if (!served) issues.push({ code: "room-no-floor", elements: [tag.id], message: `Room "${tag.name}" on level ${level} is not over any floor slab, so its floor area is missing from the slab quantity. Extend a slab under it or draw one.` });
    }
  }

  // Slabs and roofs that overlap are counted twice: the quantities list each one in full.
  const levelOf = (id: string) => levelName.get(id) ?? id;
  const sharedArea = (a: Point[], b: Point[]) => { try { return polygonArea(polygonIntersection(footprint(a), footprint(b))) / 1e6; } catch { return 0; } };
  const slabs = project.slabs;
  const slabTop = (s: Slab) => (levelElevation.get(s.levelId) ?? 0) + s.offset;
  for (let i = 0; i < slabs.length; i++) for (let j = i + 1; j < slabs.length; j++) {
    const a = slabs[i], b = slabs[j];
    if (a.levelId !== b.levelId || demolished(a) || demolished(b)) continue;
    // A transferred pier can sit inside its floor. Still check two floors or two piers for double counting.
    if (isPierFootingSlab(a) !== isPierFootingSlab(b)) continue;
    if (Math.min(slabTop(a), slabTop(b)) - Math.max(slabTop(a) - a.thickness, slabTop(b) - b.thickness) <= TOL) continue; // different floors
    const overlap = sharedArea(a.points, b.points);
    if (overlap < MIN_OVERLAP_M2) continue;
    const la = area(a.points) / 1e6, lb = area(b.points) / 1e6;
    issues.push({ code: "overlapping-slabs", elements: [a.id, b.id], numbers: { overlapM2: r4(overlap), listedM2: r4(la + lb), coveredM2: r4(la + lb - overlap) },
      message: `Slabs ${name(a)} and ${name(b)} on level ${levelOf(a.levelId)} overlap over ${m2(overlap)} m2. The design quantities list ${m2(la)} m2 and ${m2(lb)} m2 but together they cover ${m2(la + lb - overlap)} m2, so ${m2(overlap)} m2 of slab is counted twice. Trim one so they only meet at an edge.` });
  }
  const roofs = project.roofs;
  for (let i = 0; i < roofs.length; i++) for (let j = i + 1; j < roofs.length; j++) {
    const a: Roof = roofs[i], b: Roof = roofs[j];
    if (a.levelId !== b.levelId || demolished(a) || demolished(b) || Math.abs(a.offset - b.offset) > TOL) continue;
    const overlap = sharedArea(a.points, b.points);
    if (overlap < MIN_OVERLAP_M2) continue;
    issues.push({ code: "overlapping-roofs", elements: [a.id, b.id], numbers: { overlapM2: r4(overlap) },
      message: `Roofs ${name(a)} and ${name(b)} on level ${levelOf(a.levelId)} overlap over ${m2(overlap)} m2 in plan. The roof quantities list each roof in full, so the covering over that part is counted twice. Trim one so they only meet at an edge.` });
  }

  // A wall with nothing but void layers produces no area, volume or cost.
  for (const w of walls) if (!demolished(w) && w.layers.length && w.layers.every(l => l.kind === "void"))
    issues.push({ code: "wall-no-material", elements: [w.id], message: `Wall ${name(w)} on level ${levelOf(w.levelId)} has only void layers (cavity), so it has no material: no area, volume or cost is counted for it. Give it a solid or assembly layer, or delete it.` });
  if (options.includeAdvisories) {
    issues.push(...checkDesignCompleteness(project));
  }
  return issues;
}

const SINGLE_HINGED_DOOR_MAX_MM = 1200;
const DOOR_MIN_WIDTH_MM = 600;

/**
 * #100 design completeness & advisory checks:
 * (a) missing slab or roof when walls exist,
 * (b) door leaf width limits (> 1,200 mm single hinged or < 600 mm),
 * (c) enclosed rooms without a door or cased opening, and
 * (d) external perimeter walls without any door or window openings.
 * Geometry and completeness checks only — not a building-code verification claim.
 */
export function checkDesignCompleteness(project: ArchitectProject): ModelIssue[] {
  const issues: ModelIssue[] = [];
  const levelName = new Map(project.levels.map(l => [l.id, l.name]));
  const levelOf = (id: string) => levelName.get(id) ?? id;
  const liveWalls = project.walls.filter(w => !demolished(w) && lengthOf(w) >= 1);
  const liveSlabs = project.slabs.filter(s => !demolished(s) && !isPierFootingSlab(s));
  const liveRoofs = project.roofs.filter(r => !demolished(r));
  const liveOpenings = project.openings.filter(o => !demolished(o));

  // (a) No slab or roof in the design
  if (liveWalls.length > 0 && liveSlabs.length === 0) {
    issues.push({
      code: "no-slab",
      elements: [],
      message: "The design has walls but no floor slab. Add a floor slab so floor areas and slab quantities are included.",
    });
  }
  if (liveWalls.length > 0 && liveRoofs.length === 0) {
    issues.push({
      code: "no-roof",
      elements: [],
      message: "The design has walls but no roof. Add a roof if roof framing, covering, or eaves are part of this project.",
    });
  }

  // (b) Door leaf width limits (> 1,200 mm single hinged or < 600 mm)
  for (const opening of liveOpenings) {
    if (opening.kind !== "door") continue;
    const type = opening.openingType ?? "hinged";
    if (type === "hinged" && opening.width > SINGLE_HINGED_DOOR_MAX_MM) {
      issues.push({
        code: "door-width-limit",
        elements: [opening.id],
        numbers: { widthMm: r4(opening.width), maxLeafMm: SINGLE_HINGED_DOOR_MAX_MM },
        message: `Door "${opening.tag}" is a single hinged door ${Math.round(opening.width)} mm wide (exceeds ${SINGLE_HINGED_DOOR_MAX_MM} mm single-leaf limit). Use a double, sliding, stacker, or bifold door for wider openings.`,
      });
    } else if (opening.width < DOOR_MIN_WIDTH_MM) {
      issues.push({
        code: "door-width-limit",
        elements: [opening.id],
        numbers: { widthMm: r4(opening.width), minWidthMm: DOOR_MIN_WIDTH_MM },
        message: `Door "${opening.tag}" is ${Math.round(opening.width)} mm wide (below ${DOOR_MIN_WIDTH_MM} mm clear width). Widen the door or verify intended use.`,
      });
    }
  }

  const wallsById = new Map(liveWalls.map(w => [w.id, w]));
  const spacesByLevel = new Map<string, Point[][]>();
  const getSpaces = (levelId: string): Point[][] => {
    if (!spacesByLevel.has(levelId)) {
      try {
        spacesByLevel.set(
          levelId,
          rooms({ ...project, walls: liveWalls.filter(w => w.levelId === levelId) }, levelId).map(r => r.ring),
        );
      } catch {
        spacesByLevel.set(levelId, []);
      }
    }
    return spacesByLevel.get(levelId)!;
  };

  // Helper: two perpendicular probe points on either side of a wall point at clearance inside adjacent rooms
  const sideProbes = (wall: Wall, tFraction: number, clearanceMm: number): [Point, Point] | null => {
    const len = lengthOf(wall);
    if (len < 1) return null;
    const ux = (wall.b[0] - wall.a[0]) / len;
    const uy = (wall.b[1] - wall.a[1]) / len;
    const nx = -uy;
    const ny = ux;
    const cx = wall.a[0] + (wall.b[0] - wall.a[0]) * tFraction;
    const cy = wall.a[1] + (wall.b[1] - wall.a[1]) * tFraction;
    const offset = wallThickness(wall) / 2 + clearanceMm;
    return [
      [cx + nx * offset, cy + ny * offset],
      [cx - nx * offset, cy - ny * offset],
    ];
  };

  // (c) Rooms without a door
  for (const tag of project.roomTags) {
    const spaces = getSpaces(tag.levelId);
    const roomRing = spaces.find(poly => pointInPolygon(tag.point, poly));
    if (!roomRing) continue;
    const hasDoor = liveOpenings.some(opening => {
      if (opening.kind !== "door") return false;
      const host = wallsById.get(opening.wallId);
      if (!host || host.levelId !== tag.levelId) return false;
      const len = lengthOf(host);
      if (len < 1) return false;
      const t = Math.max(0, Math.min(1, opening.offset / len));
      for (const clearance of [80, 180]) {
        const probes = sideProbes(host, t, clearance);
        if (probes && (pointInPolygon(probes[0], roomRing) || pointInPolygon(probes[1], roomRing))) {
          return true;
        }
      }
      return false;
    });
    if (!hasDoor) {
      issues.push({
        code: "room-no-door",
        elements: [tag.id],
        message: `Room "${tag.name}" on level ${levelOf(tag.levelId)} has no door or cased opening on its enclosing walls. Add an access door or verify layout.`,
      });
    }
  }

  // (d) External walls without openings
  for (const wall of liveWalls) {
    if (lengthOf(wall) < 1000) continue;
    const spaces = getSpaces(wall.levelId);
    if (!spaces.length) continue;
    let exteriorSample = false;
    let internalSample = false;
    for (const frac of [0.25, 0.5, 0.75]) {
      const probes = sideProbes(wall, frac, 150);
      if (!probes) continue;
      const inA = spaces.some(poly => pointInPolygon(probes[0], poly));
      const inB = spaces.some(poly => pointInPolygon(probes[1], poly));
      if (inA && inB) internalSample = true;
      else if (inA || inB) exteriorSample = true;
    }
    if (exteriorSample && !internalSample) {
      const hasOpening = liveOpenings.some(o => o.wallId === wall.id);
      if (!hasOpening) {
        issues.push({
          code: "external-wall-no-openings",
          elements: [wall.id],
          numbers: { lengthMm: Math.round(lengthOf(wall)) },
          message: `External wall ${name(wall)} on level ${levelOf(wall.levelId)} (${Math.round(lengthOf(wall))} mm) has no doors or windows. Verify whether openings are intended.`,
        });
      }
    }
  }

  // (e) High-rise vertical circulation: elevators & fire-isolated escape stairs (NCC Section D & E3)
  const sortedLevels = [...project.levels].sort((a, b) => a.elevation - b.elevation);
  const occupiedLevelIds = new Set<string>([
    ...liveWalls.map(w => w.levelId),
    ...liveSlabs.map(s => s.levelId),
  ]);
  const occupiedLevels = sortedLevels.filter(l => occupiedLevelIds.has(l.id));
  const storeyCount = occupiedLevels.length;
  const effectiveHeightMm = storeyCount >= 2
    ? occupiedLevels[storeyCount - 1]!.elevation - occupiedLevels[0]!.elevation
    : 0;
  const isHighRise = storeyCount >= 4 || effectiveHeightMm >= 12000;
  const isTallTower = storeyCount >= 8 || effectiveHeightMm >= 25000;
  if (isHighRise) {
    const liveElevators = (project.elevators ?? []).filter(e => !demolished(e));
    const liveFireStairs = (project.stairs ?? []).filter(s => !demolished(s) && isFireIsolatedStair(s));
    const topOccupied = occupiedLevels[occupiedLevels.length - 1]!;
    if (liveElevators.length === 0) {
      issues.push({
        code: "high-rise-no-elevator",
        elements: [],
        numbers: { storeys: storeyCount, effectiveHeightMm: Math.round(effectiveHeightMm) },
        message: `Multi-storey building (${storeyCount} storeys, ${(effectiveHeightMm / 1000).toFixed(1)} m effective height) has no elevators / lift shafts. Add passenger elevator(s)${isTallTower ? " and a firefighter/stretcher emergency lift (NCC E3.4)" : " (NCC E3 / AS 1735)"} spanning all storeys.`,
      });
    } else {
      if (isTallTower && !liveElevators.some(e => e.kind === "fire-fighter" || e.kind === "stretcher")) {
        issues.push({
          code: "high-rise-no-fire-lift",
          elements: liveElevators.map(e => e.id),
          numbers: { storeys: storeyCount, effectiveHeightMm: Math.round(effectiveHeightMm), elevators: liveElevators.length },
          message: `High-rise tower (${storeyCount} storeys, ${(effectiveHeightMm / 1000).toFixed(1)} m effective height >= 25 m) has ${liveElevators.length} elevator(s) but no firefighter/emergency lift (NCC E3.4). Designate or add at least one fire-fighter or stretcher lift.`,
        });
      }
      const reachesTop = liveElevators.some(e => elevatorServedLevels(project, e).some(l => l.id === topOccupied.id));
      if (!reachesTop) {
        issues.push({
          code: "vertical-core-incomplete",
          elements: liveElevators.map(e => e.id),
          numbers: { storeys: storeyCount },
          message: `Elevator shaft(s) do not serve top storey "${topOccupied.name}". Extend at least one elevator shaft to "${topOccupied.name}".`,
        });
      }
    }
    if (liveFireStairs.length === 0) {
      issues.push({
        code: "high-rise-no-fire-stairs",
        elements: [],
        numbers: { storeys: storeyCount, effectiveHeightMm: Math.round(effectiveHeightMm), requiredCores: isTallTower ? 2 : 1 },
        message: `Multi-storey building (${storeyCount} storeys, ${(effectiveHeightMm / 1000).toFixed(1)} m effective height) has no fire-isolated escape stairs. Add ${isTallTower ? "at least 2 remote fire-isolated concrete escape stair cores (NCC D1.2 / D2.2)" : "a fire-isolated concrete escape stair core (NCC D1/D2)"} serving every storey.`,
      });
    } else {
      // Check each lower->upper storey transition has fire-isolated egress coverage (and >= 2 cores on tall towers)
      const transitionLevels = occupiedLevels.slice(0, -1);
      const minPerFloor = Math.min(...transitionLevels.map(lv => liveFireStairs.filter(st => st.levelId === lv.id).length));
      if (minPerFloor === 0) {
        const missing = transitionLevels.filter(lv => !liveFireStairs.some(st => st.levelId === lv.id));
        issues.push({
          code: "vertical-core-incomplete",
          elements: liveFireStairs.map(s => s.id),
          numbers: { missingLevels: missing.length, storeys: storeyCount },
          message: `Fire-isolated escape stairs do not connect all storeys (${missing.length} level(s) missing a fire stair flight, starting at "${missing[0]!.name}"). Run continuous fire-isolated stair cores from Ground to "${topOccupied.name}".`,
        });
      } else if (isTallTower && minPerFloor < 2) {
        issues.push({
          code: "high-rise-single-fire-stair",
          elements: liveFireStairs.map(s => s.id),
          numbers: { minCoresPerFloor: minPerFloor, requiredCores: 2, storeys: storeyCount },
          message: `High-rise tower (${storeyCount} storeys, ${(effectiveHeightMm / 1000).toFixed(1)} m effective height >= 25 m) has only ${minPerFloor} fire-isolated escape stair core on some storeys. NCC D1.2 requires at least 2 remote fire-isolated escape stairs serving every floor.`,
        });
      }
    }
  }

  return issues;
}

// -----------------------------------------------------------------------------------------------------------------------------------
// A design the loader refused. validateProject stops at the first problem and says it in a few words; this reads the stored text itself and
// lists every problem it can find, naming the element and giving the numbers, so the person knows what to fix before the original is restored.
// -----------------------------------------------------------------------------------------------------------------------------------
export type RefusalFinding = { code: string; elements: string[]; message: string };
type Loose = Record<string, unknown>;
const isObj = (v: unknown): v is Loose => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): Loose[] => (Array.isArray(v) ? v.filter(isObj) : []);
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const pt = (v: unknown): v is Point => Array.isArray(v) && v.length === 2 && num(v[0]) && num(v[1]);
const label = (e: Loose) => String(e.name ?? e.tag ?? e.label ?? e.id ?? "unnamed");
const at = (p: Point) => `(${Math.round(p[0])}, ${Math.round(p[1])})`;
const SINGULAR: Record<string, string> = { levels: "level", walls: "wall", openings: "opening", slabs: "slab", roofs: "roof", lines: "line", circles: "circle", arcs: "arc", grids: "grid", roomTags: "room tag", dimensions: "dimension", freeDimensions: "free dimension" };

export function explainRefusedDesign(raw: string | null): RefusalFinding[] {
  if (raw === null || raw === "") return [];
  let value: unknown;
  try { value = JSON.parse(raw); }
  catch (error) { return [{ code: "not-readable", elements: [], message: `The saved design is not readable text (${error instanceof Error ? error.message : "it is damaged"}). The original bytes are kept; download them from the Design screen.` }]; }
  if (!isObj(value)) return [{ code: "wrong-shape", elements: [], message: "The saved design is not a design record at all (it is not an object). The original bytes are kept." }];
  const out: RefusalFinding[] = [];
  const add = (code: string, elements: string[], message: string) => out.push({ code, elements, message });
  const levels = new Set(list(value.levels).map(l => String(l.id)));
  const seen = new Map<string, string>();
  for (const key of Object.keys(SINGULAR)) for (const e of list(value[key])) {
    const id = String(e.id);
    if (seen.has(id)) add("duplicate-identity", [id], `The ${SINGULAR[key]} "${label(e)}" and the element "${seen.get(id)}" share one identity (${id}). Every element needs its own.`);
    else seen.set(id, label(e));
    if (key !== "levels" && "levelId" in e && !levels.has(String(e.levelId))) add("missing-level", [id], `The ${SINGULAR[key]} "${label(e)}" is on a level that is not in the design (${String(e.levelId)}).`);
  }
  const wallsById = new Map(list(value.walls).map(w => [String(w.id), w]));
  for (const w of wallsById.values()) {
    if (pt(w.a) && pt(w.b) && Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) < 1)
      add("wall-too-short", [String(w.id)], `Wall "${label(w)}" is ${Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]).toFixed(2)} mm long (both ends at ${at(w.a)}). A wall must be at least 1 mm long.`);
  }
  const tags = new Map<string, string>();
  const openings = list(value.openings);
  for (const o of openings) {
    const host = wallsById.get(String(o.wallId));
    if (!host) { add("opening-without-wall", [String(o.id)], `Opening "${label(o)}" is hosted by a wall that is not in the design.`); continue; }
    if (num(o.offset) && num(o.width) && pt(host.a) && pt(host.b)) {
      const len = Math.hypot(host.b[0] - host.a[0], host.b[1] - host.a[1]), from = o.offset - o.width / 2, to = o.offset + o.width / 2;
      if (from < -0.001 || to > len + 0.001) add("opening-outside-wall", [String(o.id), String(host.id)], `Opening "${label(o)}" (${Math.round(o.width)} mm wide, centred ${Math.round(o.offset)} mm along) runs from ${Math.round(from)} mm to ${Math.round(to)} mm but its wall "${label(host)}" is only ${Math.round(len)} mm long. Move it or lengthen the wall.`);
    }
    if (num(o.sill) && num(o.height) && num(host.height) && o.sill + o.height > host.height + 0.001)
      add("opening-too-tall", [String(o.id), String(host.id)], `Opening "${label(o)}" reaches ${Math.round(o.sill + o.height)} mm (sill ${Math.round(o.sill)} + height ${Math.round(o.height)}) but its wall "${label(host)}" is only ${Math.round(host.height)} mm high.`);
    if (o.kind === "door" && num(o.sill) && o.sill !== 0) add("door-sill", [String(o.id)], `Door "${label(o)}" has a sill of ${Math.round(o.sill)} mm; a door sill must be zero.`);
    const tag = String(o.tag ?? "").toLowerCase();
    if (tag) { if (tags.has(tag)) add("duplicate-tag", [String(o.id)], `Two openings share the tag "${String(o.tag)}". Door and window tags must be unique.`); tags.set(tag, String(o.id)); }
  }
  for (let i = 0; i < openings.length; i++) for (let j = i + 1; j < openings.length; j++) {
    const a = openings[i], b = openings[j];
    if (a.wallId !== b.wallId || ![a.offset, a.width, a.sill, a.height, b.offset, b.width, b.sill, b.height].every(num)) continue;
    const [ao, aw, as, ah, bo, bw, bs, bh] = [a.offset, a.width, a.sill, a.height, b.offset, b.width, b.sill, b.height] as number[];
    if (Math.abs(ao - bo) < (aw + bw) / 2 - 0.001 && as < bs + bh - 0.001 && bs < as + ah - 0.001 && !replacement(a as { lifecycle?: { status: string } }, b as { lifecycle?: { status: string } }))
      add("openings-overlap", [String(a.id), String(b.id)], `Openings "${label(a)}" and "${label(b)}" overlap on the same wall (${Math.round(Math.abs(ao - bo))} mm between their centres, ${Math.round((aw + bw) / 2)} mm needed to clear).`);
  }
  for (const d of list(value.dimensions)) if (!wallsById.has(String(d.wallId))) add("dimension-without-wall", [String(d.id)], `A dimension refers to a wall that is not in the design.`);
  for (const key of ["slabs", "roofs"] as const) for (const b of list(value[key])) {
    const points = Array.isArray(b.points) && b.points.every(pt) ? (b.points as Point[]) : null;
    if (!points) continue;
    const id = String(b.id), kind = SINGULAR[key], n = points.length;
    if (area(points) < 1) add("boundary-no-area", [id], `The ${kind} "${label(b)}" encloses ${area(points).toFixed(2)} mm2: its points lie on one line, or it crosses itself so that its lobes cancel out. Redraw its outline.`);
    for (let i = 0; i < n; i++) {
      if (Math.hypot(points[(i + 1) % n][0] - points[i][0], points[(i + 1) % n][1] - points[i][1]) < 1) add("boundary-duplicate-points", [id], `The ${kind} "${label(b)}" has two points on top of each other at ${at(points[i])} (corner ${i + 1} and ${((i + 1) % n) + 1}). Delete one.`);
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        const hit = intersection(points[i], points[(i + 1) % n], points[j], points[(j + 1) % n]);
        if (hit) add("boundary-crosses-itself", [id], `The ${kind} "${label(b)}" crosses itself: edge ${i + 1} ${at(points[i])}-${at(points[(i + 1) % n])} crosses edge ${j + 1} ${at(points[j])}-${at(points[(j + 1) % n])} at about ${at(hit)}. Redraw its outline so the edges only meet at corners.`);
      }
    }
    if (key === "roofs") {
      const edges = Array.isArray(b.edges) ? b.edges : [];
      if (edges.length !== n) add("roof-edges", [id], `The roof "${label(b)}" has ${n} corners but ${edges.length} edge settings; every edge needs a pitch.`);
      else if (edges.every(e => isObj(e) && e.gable === true)) add("roof-all-gable", [id], `Every edge of the roof "${label(b)}" is a gable, so it has no sloping face. At least one edge must be pitched or flat.`);
      const turns = points.map((a, i) => (points[(i + 1) % n][0] - a[0]) * (points[(i + 2) % n][1] - points[(i + 1) % n][1]) - (points[(i + 1) % n][1] - a[1]) * (points[(i + 2) % n][0] - points[(i + 1) % n][0])).filter(t => Math.abs(t) > 0.001);
      if (turns.some(t => Math.sign(t) !== Math.sign(turns[0]))) add("roof-concave", [id], `The roof "${label(b)}" has a re-entrant corner (its outline turns both ways). Split a concave roof into convex roof zones.`);
    }
  }
  // The loader's own words for anything the checks above did not name (wrong types, sizes out of range): by path, with the element's name.
  try { validateProject(value); }
  catch (error) {
    if (error instanceof z.ZodError) {
      for (const issue of error.issues.slice(0, 12)) {
        const [collection, index, ...rest] = issue.path;
        const element = typeof collection === "string" && typeof index === "number" ? list(value[collection])[index] ?? null : null;
        const subject = element && typeof collection === "string" ? `The ${SINGULAR[collection] ?? collection} "${label(element)}"` : `The design (${issue.path.map(String).join(".") || "top level"})`;
        add("loader-rule", element ? [String(element.id)] : [], `${subject}: ${rest.length ? rest.map(String).join(".") + " " : ""}${issue.message}.`);
      }
    } else if (!out.length) add("loader-rule", [], `The loader refused the design: ${error instanceof Error ? error.message : String(error)}`);
  }
  return out;
}
