// Framing for the walls the automatic trace found. The trace (stage 1) gives wall pieces as exact boxes and the gaps between them as openings; this file turns those into wall runs,
// finds where runs meet (corners and T-junctions), asks the existing tagged builder to frame each run, and adds every part it built to the scene as a tagged box, so the studs, plates,
// noggins and lintels can be seen and counted on the model itself.
//
// Everything here is INFERRED: the drawing does not show studs. Wall height and every opening's head are the trace's own assumptions, the stud size follows the traced wall thickness
// (90 mm walls: 90x45 at 600 mm centres, 70 mm walls: 70x35 at 450 mm centres, your rule), and the counts are the builder's. Nothing here is priced, and nothing enters a quote.
import { jacksForWidth, noggingRowsFor, type FramingDefaults } from "./framingDefaults.ts";
import { parseSourceBuilding, type BuildingPart, type SourceBuilding } from "./sourceBuilding.ts";
import { MAX_FRAMING_WALLS, requestWallFraming, roundUp, STUD_SIZES, WALL_FRAMING_REQUEST_SCHEMA, WallFramingError, type StudSizeId, type WallFramingRequest, type WallFramingResult } from "./wallFraming.ts";

const JOINT_TOL_M = 0.06;        // two wall pieces closer than this on one line are one wall (the trace leaves ~25 mm between bands that touch)
const CENTRE_TOL_M = 0.03;       // wall pieces whose centre lines are this close are on one line
const END_TOL_M = 0.12;          // a wall "ends at" another when its end is within this of the other's centre line (about one wall thickness)
const MIN_RUN_M = 0.1;           // shorter than this has no room for two studs and a noggin
const MAX_WALL_THICKNESS_M = 0.2;
const MAX_OBJECTS = 4800;        // the scene format holds 5000 objects

type FramingKind = WallFramingResult["walls"][number]["components"][number]["kind"];
const FRAME_COLOUR: Record<Exclude<FramingKind, "fixing">, string> = {
  stud: "#0a6c86", corner: "#7a3e9d", junction: "#a14b00", king: "#2c7a3f", jack: "#1f4fb5",
  crip_over: "#8a6d00", crip_under: "#8a6d00", sill: "#5a5a5a", lintel: "#b3261e", plate: "#14232e", noggin: "#475b69",
};
const FRAME_ROLE_COLOUR: Record<string, string> = {
  "frame-bottom-plate": "#788271",
  "frame-top-plate": "#687d8d",
  "frame-ribbon-plate": "#e8b339",
  "frame-stud": "#0a6c86",
  "frame-noggin": "#567674",
};
const FRAME_LABEL: Record<Exclude<FramingKind, "fixing">, string> = {
  stud: "Stud", corner: "Corner stud", junction: "Junction stud", king: "King stud", jack: "Jack stud",
  crip_over: "Cripple above opening", crip_under: "Cripple below window", sill: "Sill trimmer", lintel: "Lintel",
  plate: "Plate", noggin: "Noggin",
};

type Axis = "x" | "z";
type SourceRef = BuildingPart["sourceRefs"][number];

export interface TraceRun {
  id: string;
  label: string;
  axis: Axis;
  /** The centre line across the axis (scene metres). */
  centre: number;
  /** Extent along the axis (scene metres). */
  a: number;
  b: number;
  thicknessM: number;
  stud: StudSizeId;
  pieceIds: string[];
  openings: { id: string; atM: number; widthM: number; headM: number; sillM: number }[];
  corners: ("start" | "end")[];
  junctions: number[];
  /** Every traced wall piece that contributes source evidence to this merged run. */
  refs: { id: string; ref: SourceRef }[];
  /** First contributing reference, retained for run-level controls and summaries. */
  ref: SourceRef;
  /** The floor this wall is on (a stacked scene only): its storey id, the height its floor stands at above the ground, and whether it is the ground floor. */
  storey?: string;
  baseM: number;
  level: "ground" | "upper";
}

export interface UnframedItem {
  id: string;
  what: "wall" | "opening";
  reason: string;
}

export interface TraceRuns {
  runs: TraceRun[];
  unframed: UnframedItem[];
  /** Walls the trace read at another angle than the plan's own: shown as traced, never framed (the framing builds walls square to the plan's axes). */
  angledWalls: number;
  wallHeightM: number;
}

interface Box { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number }

function boxOf(part: BuildingPart): Box {
  const p = part.positions;
  const box = { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity };
  for (let i = 0; i < p.length; i += 3) {
    box.x0 = Math.min(box.x0, p[i]); box.x1 = Math.max(box.x1, p[i]);
    box.y0 = Math.min(box.y0, p[i + 1]); box.y1 = Math.max(box.y1, p[i + 1]);
    box.z0 = Math.min(box.z0, p[i + 2]); box.z1 = Math.max(box.z1, p[i + 2]);
  }
  return box;
}

const round3 = (value: number) => Math.round(value * 1000) / 1000 + 0;
const studClass = (thicknessM: number): StudSizeId => (thicknessM < 0.08 ? "70x35" : "90x45");
const studThicknessM = (stud: StudSizeId) => STUD_SIZES.find((entry) => entry.id === stud)!.thicknessMm / 1000;
const minimumPlateDepthM = (stud: StudSizeId) => STUD_SIZES.find((entry) => entry.id === stud)!.plateWidthMm / 1000;

interface Piece { id: string; axis: Axis; centre: number; a: number; b: number; t: number; h: number; refs: SourceRef[] }
interface Gap { id: string; axis: Axis; centre: number; a: number; b: number; headM: number; sillM: number }
interface Floor { id?: string; label?: string; baseM: number; level: "ground" | "upper" }

function pieceOf(part: BuildingPart): Piece {
  const box = boxOf(part), dx = box.x1 - box.x0, dz = box.z1 - box.z0;
  const along: Axis = dx >= dz ? "x" : "z";
  return along === "x"
    ? { id: part.id, axis: "x", centre: (box.z0 + box.z1) / 2, a: box.x0, b: box.x1, t: dz, h: box.y1 - box.y0, refs: part.sourceRefs }
    : { id: part.id, axis: "z", centre: (box.x0 + box.x1) / 2, a: box.z0, b: box.z1, t: dx, h: box.y1 - box.y0, refs: part.sourceRefs };
}
/** The opening's head and sill: the heights the trace read from its window or door tag, else the bottom of the opening's box (the head the trace assumes) and no sill. */
function gapOf(part: BuildingPart, baseM = 0): Gap {
  const box = boxOf(part), dx = box.x1 - box.x0, dz = box.z1 - box.z0;
  const headM = part.opening ? part.opening.headMm / 1000 : box.y0 - baseM, sillM = part.opening ? part.opening.sillMm / 1000 : 0;
  return dx >= dz
    ? { id: part.id, axis: "x", centre: (box.z0 + box.z1) / 2, a: box.x0, b: box.x1, headM, sillM }
    : { id: part.id, axis: "z", centre: (box.x0 + box.x1) / 2, a: box.z0, b: box.z1, headM, sillM };
}

/**
 * Group the traced wall pieces into continuous wall runs, attach the openings that sit in them, and find where runs meet.
 * A scene of stacked floors is taken one floor at a time: walls of different floors can share a line, and each floor stands at its own height, so they never join into one run.
 */
export function runsFromTrace(scene: SourceBuilding): TraceRuns {
  const floors: Floor[] = scene.storeys?.length
    ? scene.storeys.map((storey, index) => ({ id: storey.id, label: storey.label, baseM: storey.elevation, level: index === 0 ? "ground" as const : "upper" as const }))
    : [{ baseM: 0, level: "ground" }];
  const runs: TraceRun[] = [], unframed: UnframedItem[] = [];
  let wallHeightM = 0;
  for (const floor of floors) {
    const found = floorRuns(scene, floor, runs.length, floors.length > 1);
    runs.push(...found.runs);
    unframed.push(...found.unframed);
    wallHeightM = Math.max(wallHeightM, found.wallHeightM);
    findMeetings(found.runs);
  }
  const angledWalls = scene.objects.filter((part) => part.category === "wall" && part.angleDeg !== undefined).length;
  return { runs, unframed, angledWalls, wallHeightM: round3(wallHeightM || scene.summary.wallHeightM || 2.4) };
}

function floorRuns(scene: SourceBuilding, floor: Floor, numbered: number, named: boolean): { runs: TraceRun[]; unframed: UnframedItem[]; wallHeightM: number } {
  const unframed: UnframedItem[] = [];
  const pieces: Piece[] = [];
  const onFloor = (part: BuildingPart) => floor.id === undefined || part.storey === floor.id;
  for (const part of scene.objects) {
    if (part.category !== "wall" || !onFloor(part) || part.angleDeg !== undefined) continue;
    const piece = pieceOf(part);
    if (piece.t > MAX_WALL_THICKNESS_M) unframed.push({ id: part.id, what: "wall", reason: `${Math.round(piece.t * 1000)} mm thick: thicker than a framed wall` });
    else if (piece.b - piece.a < MIN_RUN_M) unframed.push({ id: part.id, what: "wall", reason: "shorter than 100 mm" });
    else pieces.push(piece);
  }
  const gaps = scene.objects.filter((part) => part.category === "opening" && onFloor(part)).map((part) => gapOf(part, floor.baseM));
  const usedGaps = new Set<string>();
  const wallHeightM = pieces.length ? Math.max(...pieces.map((piece) => piece.h)) : 0;
  // pieces on one line (same direction, same thickness class, same centre line), in order along it
  const lines: Piece[][] = [];
  const sorted = [...pieces].sort((p, q) => (p.axis === q.axis ? 0 : p.axis === "x" ? -1 : 1) || studClass(p.t).localeCompare(studClass(q.t)) || p.centre - q.centre);
  for (const piece of sorted) {
    const line = lines.find((entry) => entry[0].axis === piece.axis && studClass(entry[0].t) === studClass(piece.t) && Math.abs(entry[0].centre - piece.centre) <= CENTRE_TOL_M);
    if (line) line.push(piece); else lines.push([piece]);
  }

  const runs: TraceRun[] = [];
  const flush = (members: Piece[], inside: Gap[]) => {
    const a = Math.min(...members.map((m) => m.a)), b = Math.max(...members.map((m) => m.b));
    const thicknessM = Math.max(...members.map((m) => m.t));
    const centre = members.reduce((sum, m) => sum + m.centre * (m.b - m.a), 0) / members.reduce((sum, m) => sum + (m.b - m.a), 0);
    const n = numbered + runs.length + 1;
    const seenRefs = new Set<string>();
    const refs = members.flatMap((member) => member.refs.flatMap((ref) => {
      const key = `${scene.source.sha256}:${ref.page}:${member.id}`;
      if (seenRefs.has(key)) return [];
      seenRefs.add(key);
      return [{ id: member.id, ref }];
    }));
    runs.push({
      id: `run-${n}`,
      label: `${named && floor.label ? `${floor.label} · ` : ""}Wall run ${n} · ${round3(b - a)} m · ${members.length === 1 ? members[0].id : `${members[0].id} + ${members.length - 1} more`}`,
      axis: members[0].axis, centre, a, b, thicknessM, stud: studClass(thicknessM), pieceIds: members.map((m) => m.id),
      openings: inside.map((g) => ({ id: g.id, atM: round3(g.a - a), widthM: round3(g.b - g.a), headM: g.headM, sillM: g.sillM })),
      corners: [], junctions: [], refs, ref: refs[0]?.ref ?? members[0].refs[0]!,
      ...(floor.id ? { storey: floor.id } : {}), baseM: floor.baseM, level: floor.level,
    });
  };
  for (const line of lines) {
    line.sort((p, q) => p.a - q.a);
    let members: Piece[] = [line[0]], inside: Gap[] = [], end = line[0].b;
    for (const piece of line.slice(1)) {
      const gapSize = piece.a - end;
      if (gapSize <= JOINT_TOL_M) { members.push(piece); end = Math.max(end, piece.b); continue; }
      const gap = gaps.find((g) => !usedGaps.has(g.id) && g.axis === piece.axis && Math.abs(g.centre - piece.centre) <= CENTRE_TOL_M * 2 && Math.abs(g.a - end) <= JOINT_TOL_M && Math.abs(g.b - piece.a) <= JOINT_TOL_M);
      if (gap) { usedGaps.add(gap.id); inside.push(gap); members.push(piece); end = Math.max(end, piece.b); continue; }
      flush(members, inside);
      members = [piece]; inside = []; end = piece.b;
    }
    flush(members, inside);
  }
  // An opening can also sit inside a wall piece (the trace draws some window-like gaps within a wall band). It belongs to the run it lies along, when it fits there without crossing another opening.
  for (const gap of gaps) {
    if (usedGaps.has(gap.id)) continue;
    const run = runs.find((entry) => entry.axis === gap.axis && Math.abs(entry.centre - gap.centre) <= CENTRE_TOL_M * 2 && gap.a >= entry.a - JOINT_TOL_M && gap.b <= entry.b + JOINT_TOL_M);
    const clashes = run?.openings.some((o) => gap.a < run.a + o.atM + o.widthM - 0.01 && gap.b > run.a + o.atM + 0.01);
    if (run && !clashes) {
      run.openings.push({ id: gap.id, atM: round3(Math.max(0, gap.a - run.a)), widthM: round3(gap.b - gap.a), headM: gap.headM, sillM: gap.sillM });
      run.openings.sort((p, q) => p.atM - q.atM);
      usedGaps.add(gap.id);
    } else unframed.push({ id: gap.id, what: "opening", reason: run ? "it overlaps another opening in the same wall" : "it does not sit in or between wall pieces on one line, so there is no wall to put it in" });
  }

  return { runs, unframed, wallHeightM };
}

const lengthOf = (run: TraceRun) => run.b - run.a;

/** Where two runs meet: both end there (a corner, carried by the longer run) or one ends against the side of the other (a junction on the other). */
function findMeetings(runs: TraceRun[]): void {
  const addJunction = (run: TraceRun, at: number) => {
    const offset = round3(Math.min(Math.max(at, 0), lengthOf(run)));
    if (!run.junctions.some((existing) => Math.abs(existing - offset) < 0.05)) run.junctions.push(offset);
  };
  for (const r of runs) {
    if (r.axis !== "x") continue;
    for (const s of runs) {
      if (s.axis !== "z") continue;
      const u = s.centre - r.a, v = r.centre - s.a;                   // where the centre lines cross, measured along each run
      const lr = lengthOf(r), ls = lengthOf(s);
      if (u < -END_TOL_M || u > lr + END_TOL_M || v < -END_TOL_M || v > ls + END_TOL_M) continue;
      const rEndsAtStart = u <= END_TOL_M, rEndsAtEnd = lr - u <= END_TOL_M, rEnds = rEndsAtStart || rEndsAtEnd;
      const sEndsAtStart = v <= END_TOL_M, sEndsAtEnd = ls - v <= END_TOL_M, sEnds = sEndsAtStart || sEndsAtEnd;
      if (rEnds && sEnds) {
        const carrier = lr >= ls ? { run: r, start: rEndsAtStart } : { run: s, start: sEndsAtStart };
        const end: "start" | "end" = carrier.start ? "start" : "end";
        if (!carrier.run.corners.includes(end)) carrier.run.corners.push(end);
      } else if (rEnds) addJunction(s, v);
      else if (sEnds) addJunction(r, u);
      else { addJunction(r, u); addJunction(s, v); }
    }
  }
  for (const run of runs) run.junctions.sort((p, q) => p - q);
}

// ---- the request -------------------------------------------------------------------------------------------------------------------------------------

export interface FramingBatch {
  stud: StudSizeId;
  runIds: string[];
  request: WallFramingRequest;
}

/** One request per stud size (90 mm and 70 mm walls follow different rules). The wall height is the traced one and includes the plates, so the studs are shorter by the plates. */
export function framingBatches(runs: readonly TraceRun[], wallHeightM: number, defaults: FramingDefaults): FramingBatch[] {
  if (defaults.doubleTopPlate !== true || defaults.staggerStuds !== true || defaults.staggerNoggings !== true) {
    throw new Error("Ribbon plates, staggered studs and staggered noggings are fixed framing rules. Reload the Framing settings before generating this wall frame.");
  }
  const batches: FramingBatch[] = [];
  for (const stud of ["90x45", "70x35"] as const) {
    const chosen = runs.filter((run) => run.stud === stud && lengthOf(run) >= MIN_RUN_M);
    if (!chosen.length) continue;
    const plates = defaults.doubleTopPlate ? 3 : 2;
    const studLengthM = round3(wallHeightM - plates * studThicknessM(stud));
    batches.push({
      stud,
      runIds: chosen.map((run) => run.id),
      request: {
        schema: WALL_FRAMING_REQUEST_SCHEMA,
        walls: chosen.map((run) => {
          const lengthM = roundUp(lengthOf(run), 3);
          return {
            id: run.id,
            label: run.label,
            lengthM,
            // Wall lines give the traced wall centre/thickness, not the stud-face layout.
            // The fixed display recipe supplies a standard inferred wide plate per stud size.
            frameDepthM: round3(minimumPlateDepthM(stud)),
            corners: [...run.corners],
            junctions: run.junctions.filter((j) => j >= 0 && j <= lengthM),
            openings: run.openings.map((o, i) => {
              const widthM = roundUp(o.widthM, 3);
              const kind = widthM >= defaults.wideWidthM - 1e-9 ? "wide" : "door";
              const headM = round3(Math.min(Math.max(o.headM, 0.6), studLengthM));
              // A window's sill is the height its tag gave it. The framing rules want a sill of 0 (a door) or at least 300 mm, and 300 mm of glass under the head, so a lower sill is raised to 300 mm.
              const sillM = o.sillM > 0 ? round3(Math.min(Math.max(o.sillM, 0.3), headM - 0.3)) : 0;
              return { label: `Opening ${i + 1}`, atM: o.atM, widthM, headM, sillM, jacksPerSide: jacksForWidth(kind, widthM, defaults) };
            }),
          };
        }),
        heightM: studLengthM,
        studSize: stud,
        doubleTopPlate: true,
        staggerStuds: true,
        staggerNoggings: true,
        noggingRows: noggingRowsFor(studLengthM, defaults),
        kerfM: defaults.kerfM,
        cornerStuds: defaults.cornerStuds,
        junctionStuds: defaults.junctionStuds,
      },
    });
  }
  return batches;
}

// ---- merging the answers ----------------------------------------------------------------------------------------------------------------------------

export interface MergedFraming {
  walls: WallFramingResult["walls"];
  totals: { item: string; qty: number; unit: string; walls: number; ids: string }[];
  recipes: WallFramingResult["recipe"][];
  assumptions: string[];
}

const TAG = /\b([a-z]+)(\d+)\b/g;
function shiftTags(text: string, offsets: Record<string, number>): string {
  return text.replace(TAG, (_all, prefix: string, digits: string) => `${prefix}${Number(digits) + (offsets[prefix] ?? 0)}`);
}
function highestTags(texts: readonly string[], into: Record<string, number>): void {
  for (const text of texts) for (const match of text.matchAll(TAG)) into[match[1]] = Math.max(into[match[1]] ?? 0, Number(match[2]));
}
function rangeOf(ids: readonly string[]): string {
  const low: Record<string, number> = {}, high: Record<string, number> = {};
  for (const text of ids) for (const match of text.matchAll(TAG)) {
    const n = Number(match[2]);
    low[match[1]] = Math.min(low[match[1]] ?? Infinity, n);
    high[match[1]] = Math.max(high[match[1]] ?? 0, n);
  }
  return Object.keys(low).map((prefix) => (low[prefix] === high[prefix] ? `${prefix}${low[prefix]}` : `${prefix}${low[prefix]}-${prefix}${high[prefix]}`)).join(", ");
}

/** Several answers (one per stud size) become one: the second answer's tags carry on from the first's, so every tag in the model is unique and the highest of a kind is its total. */
export function mergeFramingResults(results: readonly WallFramingResult[]): MergedFraming {
  const offsets: Record<string, number> = {};
  const walls: WallFramingResult["walls"] = [];
  const itemRows = new Map<string, { qty: number; unit: string; walls: number; ids: string[] }>();
  for (const result of results) {
    const before = { ...offsets };
    for (const wall of result.walls) {
      const components = wall.components.map((part) => ({
        ...part,
        id: shiftTags(part.id, before),
        ...(part.fixings ? { fixings: [shiftTags(part.fixings[0], before), shiftTags(part.fixings[1], before)] as [string, string] } : {}),
      }));
      walls.push({ ...wall, components, rows: wall.rows.map((row) => ({ ...row, ids: shiftTags(row.ids, before) })) });
    }
    for (const total of result.totals) {
      const entry = itemRows.get(total.item) ?? { qty: 0, unit: total.unit, walls: 0, ids: [] };
      entry.qty += total.qty; entry.walls += total.walls; entry.ids.push(shiftTags(total.ids, before));
      itemRows.set(total.item, entry);
    }
    const highest: Record<string, number> = {};
    highestTags(result.totals.map((total) => total.ids), highest);
    highestTags(result.walls.flatMap((wall) => wall.components.flatMap((part) => [part.id, ...(part.fixings ?? [])])), highest);
    for (const [prefix, top] of Object.entries(highest)) offsets[prefix] = (before[prefix] ?? 0) + top;
  }
  return {
    walls,
    totals: [...itemRows.entries()].map(([item, entry]) => ({ item, qty: round3(entry.qty), unit: entry.unit, walls: entry.walls, ids: rangeOf(entry.ids) })),
    recipes: results.map((result) => result.recipe),
    assumptions: [...new Set(results.flatMap((result) => result.assumptions))],
  };
}

// ---- parts in the scene -----------------------------------------------------------------------------------------------------------------------------

/** A box as a triangle mesh with outward-facing triangles: 8 vertices, 12 triangles. */
export function boxMesh(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): { positions: number[]; indices: number[] } {
  return {
    positions: [x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1].map(round3),
    indices: [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2],
  };
}

export interface FramedScene {
  scene: SourceBuilding;
  parts: number;
}

/** The traced scene with the framing added: every part the builder made is a box with its running tag as its id, walls become faint so the framing shows inside them. */
export function framedScene(scene: SourceBuilding, runs: readonly TraceRun[], merged: MergedFraming): FramedScene {
  const byId = new Map(runs.map((run) => [run.id, run]));
  const parts: BuildingPart[] = [];
  const materials: SourceBuilding["materials"] = { ...scene.materials };
  for (const wall of merged.walls) {
    if (wall.componentsOmitted) {
      throw new Error(`${wall.label}: the engine counted framing members but omitted their geometry because the result was too large. Frame fewer walls so every counted member can be shown.`);
    }
    const run = byId.get(wall.id);
    if (!run) throw new Error(`The framing answer names a wall (${wall.id}) that is not in the traced runs.`);
    if (!run.refs.length || run.refs.length > 30) {
      throw new Error(`${wall.label}: ${run.refs.length} source references cannot be preserved on each generated member. Frame fewer source pieces so every framing part stays linked to its drawing evidence.`);
    }
    const recipe = merged.recipes.find((entry) => entry.studSize === run.stud) ?? merged.recipes[0];
    const baseY = run.baseM + recipe.studThicknessM;               // the studs stand on the bottom plate, on the floor the wall is on
    const frameDepthM = wall.frameDepthM;
    const faceOffset = (frameDepthM - recipe.studThicknessM) / 2;
    for (const part of wall.components) {
      if (part.kind === "fixing") continue;
      const kind = part.kind;                                      // never a fixing here: those are counted, not drawn
      const along0 = run.a + part.x0M, along1 = run.a + part.x1M, y0 = baseY + part.z0M, y1 = baseY + part.z1M;
      const crossCentre = part.face === "near" ? run.centre - faceOffset : part.face === "far" ? run.centre + faceOffset : run.centre;
      const crossHalf = part.face === "both" ? frameDepthM / 2 : recipe.studThicknessM / 2;
      const mesh = run.axis === "x"
        ? boxMesh(along0, y0, crossCentre - crossHalf, along1, y1, crossCentre + crossHalf)
        : boxMesh(crossCentre - crossHalf, y0, along0, crossCentre + crossHalf, y1, along1);
      const plateLabel = part.kind === "plate"
        ? part.z0M >= recipe.heightM + recipe.studThicknessM - 0.001 ? "Ribbon plate"
          : part.z0M >= recipe.heightM - 0.001 ? "Top plate" : "Bottom plate"
        : FRAME_LABEL[kind];
      const category: BuildingPart["category"] = part.kind === "plate"
        ? plateLabel === "Ribbon plate" ? "frame-ribbon-plate"
          : plateLabel === "Top plate" ? "frame-top-plate" : "frame-bottom-plate"
        : `frame-${kind}`;
      const material = category;
      materials[material] = { color: FRAME_ROLE_COLOUR[category] ?? FRAME_COLOUR[kind], roughness: 0.7 };
      const sourceRefs = run.refs.map(({ id, ref }) => ({
        ...ref,
        trace: undefined,
        evidenceState: "inferred" as const,
        note: `Plan SHA-256 ${scene.source.sha256}, page ${ref.page}, traced wall ${id}. Generated framing for ${wall.label}; the drawing does not show framing, so this member is inferred presentation geometry. Original source note: ${ref.note}`.slice(0, 3000),
      }));
      parts.push({
        id: part.id,
        category,
        ...(run.storey ? { storey: run.storey, level: run.level } : {}),
        label: `${plateLabel} ${part.id}`,
        positions: mesh.positions,
        indices: mesh.indices,
        material,
        sourceRefs,
        evidenceState: "inferred",
        note: `${part.id} · ${wall.label}${part.opening ? ` · at ${part.opening}` : ""} · ${round3(part.lengthM)} m long`,
      });
    }
  }
  if (scene.objects.length + parts.length > MAX_OBJECTS) throw new Error(`Framing this trace would draw ${parts.length.toLocaleString()} parts, more than the model can hold. Frame fewer walls.`);
  materials["wall-ghost"] = { ...(scene.materials.wall ?? { color: "#e4ddcc", roughness: 0.88 }), opacity: 0.1 };
  const objects = [...scene.objects.map((part) => (part.category === "wall" && part.angleDeg === undefined ? { ...part, material: "wall-ghost" } : part)), ...parts];   // a wall that was not framed stays solid: nothing stands inside it
  const bounds = { min: [...scene.bounds.min] as [number, number, number], max: [...scene.bounds.max] as [number, number, number] };
  for (const part of objects) {
    for (let i = 0; i < part.positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis += 1) {
        bounds.min[axis] = Math.min(bounds.min[axis], part.positions[i + axis]!);
        bounds.max[axis] = Math.max(bounds.max[axis], part.positions[i + axis]!);
      }
    }
  }
  const next: SourceBuilding = {
    ...scene,
    bounds,
    materials,
    objects,
    assumptions: [
      ...scene.assumptions,
      `Framing parts (${parts.length}) are generated from this drawing's traced wall runs by the rules in Settings > Framing: near and far stud rows staggered by half a centre, with the ${merged.recipes[0]?.studSize ?? "selected"} timber's deep dimension running along each wall and its narrow face across an inferred ${minimumPlateDepthM(merged.recipes[0]?.studSize ?? "90x45") * 1000} mm plate; centres are maximums for each face (90 mm studs 600 mm, 70 mm studs 450 mm); ${merged.recipes[0]?.cornerStuds ?? 2} extra studs per face at each corner, ${merged.recipes[0]?.junctionStuds ?? 2} extra studs per face at each junction, and jack studs from opening widths. ` +
        `${merged.recipes[0]?.doubleTopPlate ? "The configured user rule adds two top members; the upper member is the ribbon plate." : "The configured recipe uses one top member."} ` +
        `${merged.recipes[0]?.staggerNoggings ? "The configured user rule alternates nogging heights above and below each row centreline." : "Nogging members use a common row height."} ` +
        "Staggered stud framing is an inferred display assembly; it is not assumed to provide acoustic performance and is not a structural or code-compliance design. Wall and opening heights are trace assumptions. The drawing does not show these framing members: they remain inferred presentation geometry, not source-proven construction details, takeoff quantities or priced work.",
    ],
    summary: { ...scene.summary, objects: objects.length },
  };
  return { scene: parseSourceBuilding(next), parts: parts.length };
}

// ---- the whole job -----------------------------------------------------------------------------------------------------------------------------------

export interface FramingNote { level: "info" | "warning"; text: string }

export interface FramingOutcome {
  framed: FramedScene;
  merged: MergedFraming;
  runs: TraceRun[];
  /** What was framed, in whole numbers, for the panel. */
  counts: { runs: number; openings: number; corners: number; junctions: number; parts: number };
  notes: FramingNote[];
}

type Framer = (request: WallFramingRequest) => Promise<WallFramingResult>;

/** Ask the builder for one batch. If it refuses (one wall's openings or junctions do not fit), find the wall, drop what does not fit, say so, and ask again for the rest. */
async function framedBatch(batch: FramingBatch, framer: Framer, notes: FramingNote[]): Promise<WallFramingResult | null> {
  try {
    return await framer(batch.request);
  } catch (error) {
    if (!(error instanceof WallFramingError) || error.reason !== "refused") throw error;
  }
  const kept: WallFramingRequest["walls"] = [];
  for (const wall of batch.request.walls) {
    const attempts: { wall: typeof wall; dropped: string | null }[] = [
      { wall, dropped: null },
      { wall: { ...wall, junctions: [] }, dropped: "its junctions" },
      { wall: { ...wall, junctions: [], openings: [] }, dropped: "its openings and junctions" },
    ];
    let accepted = false;
    let firstRefusal = "";
    for (const attempt of attempts) {
      try {
        await framer({ ...batch.request, walls: [attempt.wall] });
        kept.push(attempt.wall);
        if (attempt.dropped) notes.push({ level: "warning", text: `${wall.label}: the framing rules refused it as drawn, so it was framed without ${attempt.dropped}.` });
        accepted = true;
        break;
      } catch (error) {
        if (!(error instanceof WallFramingError) || error.reason !== "refused") throw error;
        if (!firstRefusal) firstRefusal = error.message.replace(/[.\s]+$/, "");
      }
    }
    if (!accepted) notes.push({ level: "warning", text: `${wall.label}: the framing rules refused it, so it was not framed${firstRefusal ? `: ${firstRefusal}` : ""}.` });
  }
  return kept.length ? framer({ ...batch.request, walls: kept }) : null;
}

/** A sheet with more walls of one stud size than a single framing request can carry is not framed. Retrying cannot help, so it says so. */
export class FramingTooLarge extends Error {
  readonly walls: number;
  readonly limit: number;
  constructor(walls: number, limit: number, totalRuns: number = walls) {
    super(
      totalRuns > walls
        ? `This sheet has ${totalRuns} wall runs. Wall framing handles at most ${limit} walls of one stud size at a time and the largest group here has ${walls}, so it was not framed. The 3D plan model is not affected. Choose a source page with fewer walls to frame it`
        : `This sheet has ${walls} wall runs and wall framing handles at most ${limit} at a time, so it was not framed. The 3D plan model is not affected. Choose a source page with fewer walls to frame it`,
    );
    this.name = "FramingTooLarge";
    this.walls = walls;
    this.limit = limit;
  }
}

/** No wall of this sheet can be framed. The same walls are refused every time, so retrying cannot help. */
/** Walls the framing rules cannot take because they are thicker than a framed wall (the limit is 200 mm), counted and named in builder words, never by their internal ids. */
export function thickWallSentence(unframed: readonly { what: string; reason: string; id?: string }[]): string | null {
  const thick = unframed.filter((item) => item.what === "wall" && /thicker than a framed wall/.test(item.reason));
  if (!thick.length) return null;
  const widest = Math.max(...thick.map((item) => Number(/(\d+) mm thick/.exec(item.reason)?.[1] ?? 0)));
  const limit = Math.round(MAX_WALL_THICKNESS_M * 1000);
  return `${thick.length} ${thick.length === 1 ? "wall is" : "walls are"} thicker than the framing rules allow (${widest > 0 ? `${widest} mm against a limit of ${limit} mm` : `the limit is ${limit} mm`}), so ${thick.length === 1 ? "it was" : "they were"} not framed.`;
}

/** Everything the trace left out before framing began, said as counts in builder words (the thick walls first), never by internal id. */
export function unframedSummary(unframed: readonly { what: string; reason: string; id?: string }[]): string {
  const sentences: string[] = [];
  const thick = thickWallSentence(unframed);
  if (thick) sentences.push(thick);
  const groups = new Map<string, { what: string; reason: string; count: number }>();
  for (const item of unframed) {
    if (item.what === "wall" && /thicker than a framed wall/.test(item.reason)) continue;
    const key = `${item.what}:${item.reason}`, group = groups.get(key) ?? { what: item.what, reason: item.reason, count: 0 };
    group.count++; groups.set(key, group);
  }
  for (const group of groups.values()) {
    const noun = group.what === "opening" ? "opening" : "wall";
    sentences.push(`${group.count} ${noun}${group.count === 1 ? " was" : "s were"} not framed: ${group.reason}.`);
  }
  return sentences.join(" ");
}

export class NothingFramed extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NothingFramed";
  }
}

export function assertWithinFramingLimit(batches: readonly FramingBatch[], totalRuns?: number): void {
  const biggest = Math.max(0, ...batches.map((batch) => batch.request.walls.length));
  if (biggest > MAX_FRAMING_WALLS) throw new FramingTooLarge(biggest, MAX_FRAMING_WALLS, totalRuns ?? biggest);
}

/** Frame the walls of an automatic trace and return the scene with the tagged parts in it. Throws a plain-words error when nothing can be framed. */
export async function frameTrace(scene: SourceBuilding, defaults: FramingDefaults, framer: Framer = requestWallFraming): Promise<FramingOutcome> {
  const traced = runsFromTrace(scene);
  const notes: FramingNote[] = [];
  for (const item of traced.unframed) notes.push({ level: "warning", text: `${item.what === "opening" ? "Opening" : "Wall"} ${item.id} was not framed: ${item.reason}.` });
  if (traced.angledWalls > 0) notes.push({ level: "warning", text: `${traced.angledWalls} wall${traced.angledWalls === 1 ? " is" : "s are"} drawn at another angle than the rest of the plan and ${traced.angledWalls === 1 ? "is" : "are"} shown as traced, not framed: the framing builds walls square to the plan's axes.` });
  const results: WallFramingResult[] = [];
  const batches = framingBatches(traced.runs, traced.wallHeightM, defaults);
  assertWithinFramingLimit(batches, scene.summary.wallRuns - (scene.summary.angledWalls ?? 0));
  for (const batch of batches) {
    const result = await framedBatch(batch, framer, notes);
    if (result) results.push(result);
  }
  if (!results.length) {
    // The thick walls are said once, as a count; anything else the engine refused is kept as it says it (the first three).
    const left = unframedSummary(traced.unframed), others = notes.slice(traced.unframed.length);
    const shown = others.slice(0, 3).map((note) => note.text).join(" ");
    const more = others.length > 3 ? ` (and ${others.length - 3} more)` : "";
    throw new NothingFramed(`No wall in this trace could be framed.${left ? ` ${left}` : ""}${shown ? ` ${shown}${more}` : ""}`);
  }
  const merged = mergeFramingResults(results);
  const framed = framedScene(scene, traced.runs, merged);
  const counts = {
    runs: merged.walls.length,
    openings: merged.walls.reduce((sum, wall) => sum + wall.openings.length, 0),
    corners: merged.walls.reduce((sum, wall) => sum + wall.corners.length, 0),
    junctions: merged.walls.reduce((sum, wall) => sum + wall.junctions.length, 0),
    parts: framed.parts,
  };
  return { framed, merged, runs: traced.runs, counts, notes };
}
