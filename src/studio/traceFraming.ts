// Framing for the walls the automatic trace found. The trace (stage 1) gives wall pieces as exact boxes and the gaps between them as openings; this file turns those into wall runs,
// finds where runs meet (corners and T-junctions), asks the existing tagged builder to frame each run, and adds every part it built to the scene as a tagged box, so the studs, plates,
// noggins and lintels can be seen and counted on the model itself.
//
// Everything here is INFERRED: the drawing does not show studs. Wall height and every opening's head are the trace's own assumptions, the stud size follows the traced wall thickness
// (90 mm walls: 90x45 at 600 mm centres, 70 mm walls: 70x35 at 450 mm centres, your rule), and the counts are the builder's. Nothing here is priced, and nothing enters a quote.
import { jacksForWidth, noggingRowsFor, type FramingDefaults } from "./framingDefaults.ts";
import { junctionOnOpeningStuds } from "./framingJunctions.ts";
import { lintelDepthM, lintelTooTall } from "./framingLintels.ts";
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
  /** Set on one part of a traced run that an opening too tall to frame through divides: the traced run's id. The part is framed as a wall of its own. */
  partOf?: string;
}

/** An opening whose head plus the lintel its width takes stands above the wall's studs: it is not sent to the framing (the engine refuses it), and its wall is framed either side of it. */
export interface OpeningNotFramedThrough {
  /** The traced opening's id and how it is named (its tag in quotes when the sheet tags it, else the trace's label). */
  id: string;
  name: string;
  runId: string;
  /** The traced run's short name ("Wall run 3", with the floor first on a stacked scene). */
  runName: string;
  widthM: number;
  /** The head the trace gave it, above its floor (m). */
  headM: number;
  lintelM: number;
  /** Stud height between the bottom plate and the top plates, and the traced wall height they come from (m). Neither is changed. */
  studHeightM: number;
  wallHeightM: number;
  /** The wall either side of it, in run order: the id of the part framed there, or null when under 100 mm of wall is left on that side. */
  sides: (string | null)[];
  /** Junctions that fell inside the opening's width and were left out. */
  junctionsInside: number;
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
const studDepthM = (stud: StudSizeId) => STUD_SIZES.find((entry) => entry.id === stud)!.depthMm / 1000;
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
export function framingBatches(
  runs: readonly TraceRun[],
  wallHeightM: number,
  defaults: FramingDefaults,
  options?: { plateStyle?: "staggered" | "single"; scheduleStudSize?: StudSizeId },
): FramingBatch[] {
  const plateStyle = options?.plateStyle ?? "staggered";
  if (defaults.doubleTopPlate !== true || defaults.staggerStuds !== true || defaults.staggerNoggings !== true) {
    throw new Error("Ribbon plates, staggered studs and staggered noggings are fixed framing rules. Reload the Framing settings before generating this wall frame.");
  }
  const effectiveRuns = options?.scheduleStudSize
    ? runs.map((run) => ({ ...run, stud: options.scheduleStudSize! }))
    : runs;
  const batches: FramingBatch[] = [];
  for (const stud of ["90x45", "70x35"] as const) {
    const chosen = effectiveRuns.filter((run) => run.stud === stud && lengthOf(run) >= MIN_RUN_M);
    if (!chosen.length) continue;
    const studLengthM = studHeightFor(stud, wallHeightM, defaults);
    const plateDepth = plateStyle === "single" ? studDepthM(stud) : minimumPlateDepthM(stud);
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
            // Single-plate framing follows the drawing's wall schedule depth (90/70 mm); staggered display framing uses the wider plate (140/120 mm).
            frameDepthM: round3(plateDepth),
            corners: [...run.corners],
            junctions: run.junctions.filter((j) => j >= 0 && j <= lengthM),
            openings: run.openings.map((o, i) => {
              const { widthM, headM, sillM, kind } = requestOpening(o, studLengthM, defaults);
              return { label: `Opening ${i + 1}`, atM: o.atM, widthM, headM, sillM, jacksPerSide: jacksForWidth(kind, widthM, defaults) };
            }),
          };
        }),
        heightM: studLengthM,
        studSize: stud,
        ...(plateStyle === "single" ? { plateStyle: "single" as const } : {}),
        doubleTopPlate: true,
        staggerStuds: plateStyle !== "single",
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

/** The studs' height: the traced wall height less the bottom plate, the top plate and the ribbon plate. The framing never changes the wall height. */
function studHeightFor(stud: StudSizeId, wallHeightM: number, defaults: FramingDefaults): number {
  const plates = defaults.doubleTopPlate ? 3 : 2;
  return round3(wallHeightM - plates * studThicknessM(stud));
}

/** One opening as the framing request carries it: its width rounded up to the millimetre, its head kept between 600 mm and the studs' top, and its sill. */
function requestOpening(o: TraceRun["openings"][number], studLengthM: number, defaults: FramingDefaults) {
  const widthM = roundUp(o.widthM, 3);
  const kind = widthM >= defaults.wideWidthM - 1e-9 ? "wide" as const : "door" as const;
  const headM = round3(Math.min(Math.max(o.headM, 0.6), studLengthM));
  // A window's sill is the height its tag gave it. The framing rules want a sill of 0 (a door) or at least 300 mm, and 300 mm of glass under the head, so a lower sill is raised to 300 mm.
  const sillM = o.sillM > 0 ? round3(Math.min(Math.max(o.sillM, 0.3), headM - 0.3)) : 0;
  return { widthM, headM, sillM, kind };
}

/** "Wall run 3" (with the floor first on a stacked scene) from a run's label, without its length and piece ids. */
const runNameOf = (run: TraceRun) => run.label.replace(/ · [\d.]+ m · .*$/, "");

/**
 * An opening whose head plus the lintel its width takes would stand above the studs cannot be framed as drawn: the engine refuses the whole request (HTTP 422).
 * Such an opening is not sent. Its wall is divided there and each part of at least 100 mm is framed as a wall of its own, so the wall is framed either side of the
 * opening and nothing spans it. The wall height (and so the roof) stays as traced. Every other opening, corner and junction stays on the part it falls in.
 */
export function splitTallOpenings(runs: readonly TraceRun[], wallHeightM: number, defaults: FramingDefaults, nameOf: (openingId: string) => string = (id) => id):
  { runs: TraceRun[]; notFramedThrough: OpeningNotFramedThrough[] } {
  const out: TraceRun[] = [], notFramedThrough: OpeningNotFramedThrough[] = [];
  for (const run of runs) {
    const studHeightM = studHeightFor(run.stud, wallHeightM, defaults);
    const tall = run.openings.filter((o) => {
      const sent = requestOpening(o, studHeightM, defaults);
      return lintelTooTall(sent.headM, sent.widthM, studHeightM);
    });
    if (!tall.length) { out.push(run); continue; }
    const length = lengthOf(run);
    // the stretches of wall between the tall openings, along the run
    const stretches: { from: number; to: number }[] = [];
    let from = 0;
    for (const o of [...tall].sort((p, q) => p.atM - q.atM)) {
      stretches.push({ from, to: Math.max(from, o.atM) });
      from = Math.max(from, o.atM + o.widthM);
    }
    stretches.push({ from, to: Math.max(from, length) });
    const framed = stretches.filter((s) => s.to - s.from >= MIN_RUN_M);
    const partIds = new Map<{ from: number; to: number }, string>();
    framed.forEach((stretch, index) => {
      const id = `${run.id}-part-${index + 1}`, partLength = stretch.to - stretch.from;
      partIds.set(stretch, id);
      const beside = tall.filter((o) => Math.abs(o.atM + o.widthM - stretch.from) < 1e-6 || Math.abs(o.atM - stretch.to) < 1e-6).map((o) => nameOf(o.id));
      out.push({
        ...run,
        id,
        label: `${runNameOf(run)}, part ${index + 1} of ${framed.length} · ${round3(partLength)} m · beside ${beside.join(" and ")}, not framed through`.slice(0, 200),
        a: run.a + stretch.from,
        b: run.a + stretch.to,
        openings: run.openings
          .filter((o) => !tall.includes(o) && o.atM >= stretch.from - JOINT_TOL_M && o.atM + o.widthM <= stretch.to + JOINT_TOL_M)
          .map((o) => ({ ...o, atM: round3(Math.max(0, o.atM - stretch.from)) })),
        corners: run.corners.filter((end) => (end === "start" ? stretch.from === 0 : stretch.to === length)),
        junctions: run.junctions.filter((j) => j >= stretch.from - 1e-9 && j <= stretch.to + 1e-9).map((j) => round3(Math.min(Math.max(j - stretch.from, 0), partLength))),
        partOf: run.id,
      });
    });
    for (const o of tall) {
      const sent = requestOpening(o, studHeightM, defaults);
      const left = stretches.find((s) => Math.abs(s.to - o.atM) < 1e-6);
      const right = stretches.find((s) => Math.abs(s.from - (o.atM + o.widthM)) < 1e-6);
      notFramedThrough.push({
        id: o.id, name: nameOf(o.id), runId: run.id, runName: runNameOf(run), widthM: sent.widthM, headM: round3(o.headM), lintelM: lintelDepthM(sent.widthM),
        studHeightM, wallHeightM: round3(wallHeightM),
        sides: [left, right].map((s) => (s && partIds.get(s)) ?? null),
        junctionsInside: run.junctions.filter((j) => j > o.atM + 1e-9 && j < o.atM + o.widthM - 1e-9).length,
      });
    }
  }
  return { runs: out, notFramedThrough };
}

/** How the opening is named for a person: its tag in quotes when the sheet tags it, else the trace's label for it, else its id. */
function openingNameIn(scene: SourceBuilding): (id: string) => string {
  const byId = new Map(scene.objects.map((part) => [part.id, part]));
  return (id) => {
    const part = byId.get(id);
    return part?.opening?.tag ? `"${part.opening.tag}"` : part?.label ?? id;
  };
}

const mm = (metres: number) => `${Math.round(metres * 1000)} mm`;
const metres = (value: number) => `${round3(value)} m`;

/**
 * A junction (another wall meeting this one) that falls on the jack and king studs of an opening in the same wall. The engine refuses the whole framing request for it, and the old
 * fallback then framed the wall without ALL its junctions, or without its openings. Only that junction is dropped: it gets no junction studs, because the opening's own studs
 * stand there, and the opening stays framed. Positions are measured along the traced wall, whether it was divided at a tall opening or not.
 */
export interface DroppedJunction {
  /** The wall (or the part of a divided wall) it was on, and how that is named ("Wall run 3", "Wall run 3, part 2 of 2"). */
  runId: string;
  runName: string;
  /** Where the other wall meets this one, along the traced wall from its start (m). */
  atM: number;
  /** The opening whose studs it falls on: its id, how it is named (its tag in quotes, else the trace's label) and where it stands along the traced wall (m). */
  openingId: string;
  openingName: string;
  fromM: number;
  toM: number;
}

export function dropJunctionsOnOpenings(runs: readonly TraceRun[], tracedRuns: readonly TraceRun[], wallHeightM: number, defaults: FramingDefaults, nameOf: (openingId: string) => string = (id) => id):
  { runs: TraceRun[]; dropped: DroppedJunction[] } {
  const dropped: DroppedJunction[] = [];
  const out = runs.map((run) => {
    if (!run.junctions.length || !run.openings.length) return run;
    const studDepthM = STUD_SIZES.find((entry) => entry.id === run.stud)!.depthMm / 1000;
    const studHeightM = studHeightFor(run.stud, wallHeightM, defaults);
    const origin = run.a - (tracedRuns.find((entry) => entry.id === (run.partOf ?? run.id))?.a ?? run.a);   // where this run starts along the traced wall
    const kept: number[] = [];
    for (const junction of run.junctions) {
      const on = run.openings.find((o) => {
        const sent = requestOpening(o, studHeightM, defaults);
        return junctionOnOpeningStuds(junction, o.atM, sent.widthM, jacksForWidth(sent.kind, sent.widthM, defaults), studDepthM);
      });
      if (!on) { kept.push(junction); continue; }
      const width = requestOpening(on, studHeightM, defaults).widthM;
      dropped.push({ runId: run.id, runName: runNameOf(run), atM: round3(origin + junction), openingId: on.id, openingName: nameOf(on.id), fromM: round3(origin + on.atM), toM: round3(origin + on.atM + width) });
    }
    return kept.length === run.junctions.length ? run : { ...run, junctions: kept };
  });
  return { runs: out, dropped };
}

/** The sentence for the panel and the framing's own record: which junction, which opening's studs it falls on, and that the opening is framed and the other junctions kept. */
export function droppedJunctionText(item: DroppedJunction): string {
  return `Another wall meets ${item.runName} at ${metres(item.atM)}, on the jack and king studs of ${item.openingName} (${item.openingId}, from ${metres(item.fromM)} to ${metres(item.toM)}): the framing rules refuse a junction there, so no junction studs were added there. ` +
    "The opening is framed and the wall's other junctions are kept.";
}

/** The sentence for the panel and the framing's own record: which opening, its head, its lintel, the stud and wall heights, that it was not framed through, and the parts either side. */
export function notFramedThroughText(item: OpeningNotFramedThrough, partsOf: (wallId: string) => number | null): string {
  const reach = item.headM + item.lintelM;
  const sides = item.sides.map((id) => (id === null ? null : partsOf(id)));
  const count = (parts: number) => `${parts} part${parts === 1 ? "" : "s"}`;
  const said = sides.map((parts, index) => (item.sides[index] === null ? "none (under 100 mm of wall there)" : parts === null ? "none (that part was refused; see its note)" : count(parts)));
  const either = sides.every((parts) => typeof parts === "number" && parts > 0)
    ? `The wall is framed either side of it (${count(sides[0]!)} on one side and ${sides[1]} on the other)`
    : `The wall is framed either side of it where it can be: ${said[0]} on one side and ${said[1]} on the other`;
  const inside = item.junctionsInside
    ? ` ${item.junctionsInside === 1 ? "Another wall meets this one" : `${item.junctionsInside} other walls meet this one`} inside the opening's width; no junction studs were added there.`
    : "";
  return `Opening ${item.name} (${item.id}, ${metres(item.widthM)} wide) in ${item.runName} was not framed through: its head is ${mm(item.headM)} and the ${mm(item.lintelM)} lintel a ${metres(item.widthM)} opening takes would reach ${mm(reach)}, above the ${mm(item.studHeightM)} studs of the ${mm(item.wallHeightM)} wall. ` +
    `${either}; the wall height and the roof stay as traced.${inside}`;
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

/** The traced scene with the framing added: every part the builder made is a box with its running tag as its id, walls become faint so the framing shows inside them.
 * `records` are extra sentences for the framing's own record (an opening not framed through, for one). */
export function framedScene(scene: SourceBuilding, runs: readonly TraceRun[], merged: MergedFraming, records: readonly string[] = []): FramedScene {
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
  const isSinglePlate = merged.recipes.length > 0 && merged.recipes.every((entry) => entry.plateStyle === "single");
  const primaryStud = merged.recipes[0]?.studSize ?? "90x45";
  const plateWidthMm = Math.round((isSinglePlate ? studDepthM(primaryStud) : minimumPlateDepthM(primaryStud)) * 1000);
  const next: SourceBuilding = {
    ...scene,
    bounds,
    materials,
    objects,
    assumptions: [
      ...scene.assumptions,
      isSinglePlate
        ? `Framing parts (${parts.length}) are generated from this drawing's traced wall runs matching the drawing wall schedule (${scene.summary.wallSchedule?.text ?? primaryStud}) on a ${plateWidthMm} mm single plate: single-row ${primaryStud} studs at maximum ${primaryStud === "70x35" ? 450 : 600} mm centres, ${merged.recipes[0]?.cornerStuds ?? 2} extra studs at each corner, ${merged.recipes[0]?.junctionStuds ?? 2} extra studs at each junction, double top plate, staggered noggings, and jack studs from opening widths. Wall and opening heights are trace assumptions. The drawing does not show individual framing members: they remain inferred presentation geometry, not engineered design, takeoff quantities or priced work.`
        : `Framing parts (${parts.length}) are generated from this drawing's traced wall runs by the rules in Settings > Framing: near and far stud rows staggered by half a centre, with the ${primaryStud} timber's deep dimension running along each wall and its narrow face across an inferred ${plateWidthMm} mm plate; centres are maximums for each face (90 mm studs 600 mm, 70 mm studs 450 mm); ${merged.recipes[0]?.cornerStuds ?? 2} extra studs per face at each corner, ${merged.recipes[0]?.junctionStuds ?? 2} extra studs per face at each junction, and jack studs from opening widths. ` +
          `${merged.recipes[0]?.doubleTopPlate ? "The configured user rule adds two top members; the upper member is the ribbon plate." : "The configured recipe uses one top member."} ` +
          `${merged.recipes[0]?.staggerNoggings ? "The configured user rule alternates nogging heights above and below each row centreline." : "Nogging members use a common row height."} ` +
          "Staggered stud framing is an inferred display assembly; it is not assumed to provide acoustic performance and is not a structural or code-compliance design. Wall and opening heights are trace assumptions. The drawing does not show these framing members: they remain inferred presentation geometry, not source-proven construction details, takeoff quantities or priced work.",
      ...records.slice(0, Math.max(0, 99 - scene.assumptions.length)).map((text) => text.slice(0, 3000)),
    ],
    summary: { ...scene.summary, objects: objects.length },
  };
  return { scene: parseSourceBuilding(next), parts: parts.length };
}

// ---- the whole job -----------------------------------------------------------------------------------------------------------------------------------

export interface FramingNote { level: "info" | "warning"; text: string; /** Set on a note that names an opening or a junction the framing left as it was not drawn. */ about?: "opening" | "junction" }

export interface FramingOutcome {
  framed: FramedScene;
  merged: MergedFraming;
  runs: TraceRun[];
  /** What was framed, in whole numbers, for the panel. */
  counts: { runs: number; openings: number; corners: number; junctions: number; parts: number };
  notes: FramingNote[];
  /** Openings too tall to frame through: not sent, named in the notes and in the framing's record, their walls framed either side. */
  notFramedThrough: OpeningNotFramedThrough[];
  /** Junctions left without junction studs because they fall on an opening's studs: named in the notes, the opening still framed. */
  droppedJunctions: DroppedJunction[];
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
export async function frameTrace(
  scene: SourceBuilding,
  defaults: FramingDefaults,
  framer: Framer = requestWallFraming,
  options?: { respectWallSchedule?: boolean },
): Promise<FramingOutcome> {
  const traced = runsFromTrace(scene);
  const notes: FramingNote[] = [];
  for (const item of traced.unframed) notes.push({ level: "warning", text: `${item.what === "opening" ? "Opening" : "Wall"} ${item.id} was not framed: ${item.reason}.` });
  if (traced.angledWalls > 0) notes.push({ level: "warning", text: `${traced.angledWalls} wall${traced.angledWalls === 1 ? " is" : "s are"} drawn at another angle than the rest of the plan and ${traced.angledWalls === 1 ? "is" : "are"} shown as traced, not framed: the framing builds walls square to the plan's axes.` });
  // When the drawing explicitly prints a single-stud wall schedule (e.g. 90 x 45 MGP10 / 70 x 35) and the user has not saved a custom project override in Settings > Framing,
  // follow the drawing's wall schedule on a matching single plate instead of inflating walls to a 140 mm staggered acoustic plate.
  const schedule = options?.respectWallSchedule !== false ? scene.summary.wallSchedule : undefined;
  const scheduleStudSize: StudSizeId | undefined = schedule
    ? (schedule.studSize === "70x35" || schedule.thicknessMm <= 75 ? "70x35" : schedule.thicknessMm <= 100 ? "90x45" : undefined)
    : undefined;
  const plateStyle: "staggered" | "single" = scheduleStudSize ? "single" : "staggered";
  const runsForSchedule = scheduleStudSize ? traced.runs.map((run) => ({ ...run, stud: scheduleStudSize })) : traced.runs;
  // An opening too tall to frame through is never sent (the engine would refuse the request); its wall is framed either side of it.
  const nameOf = openingNameIn(scene);
  const split = splitTallOpenings(runsForSchedule, traced.wallHeightM, defaults, nameOf);
  // A junction on an opening's jack and king studs is refused by the engine too: it is dropped alone, so the opening and the wall's other junctions stay framed.
  const junctions = dropJunctionsOnOpenings(split.runs, runsForSchedule, traced.wallHeightM, defaults, nameOf);
  const framedRuns = junctions.runs;
  const results: WallFramingResult[] = [];
  const engineNotes: FramingNote[] = [];
  const batches = framingBatches(framedRuns, traced.wallHeightM, defaults, { plateStyle, scheduleStudSize });
  assertWithinFramingLimit(batches, scene.summary.wallRuns - (scene.summary.angledWalls ?? 0));
  for (const batch of batches) {
    const result = await framedBatch(batch, framer, engineNotes);
    if (result) results.push(result);
  }
  const answered = results.flatMap((result) => result.walls);
  const partsOf = (wallId: string) => {
    const wall = answered.find((entry) => entry.id === wallId);
    return wall ? wall.components.filter((part) => part.kind !== "fixing").length : null;
  };
  const tallTexts = split.notFramedThrough.map((item) => notFramedThroughText(item, partsOf));
  const junctionTexts = junctions.dropped.map(droppedJunctionText);
  notes.push(
    ...tallTexts.map((text) => ({ level: "warning" as const, text, about: "opening" as const })),
    ...junctionTexts.map((text) => ({ level: "warning" as const, text, about: "junction" as const })),
    ...engineNotes,
  );
  if (!results.length) {
    // The thick walls are said once, as a count; anything else the engine refused is kept as it says it (the first three).
    const left = unframedSummary(traced.unframed), others = notes.filter((note) => !note.about).slice(traced.unframed.length);
    const shown = others.slice(0, 3).map((note) => note.text).join(" ");
    const more = others.length > 3 ? ` (and ${others.length - 3} more)` : "";
    throw new NothingFramed(`No wall in this trace could be framed.${left ? ` ${left}` : ""}${shown ? ` ${shown}${more}` : ""}`);
  }
  const merged = mergeFramingResults(results);
  const framed = framedScene(scene, framedRuns, merged, [...tallTexts, ...junctionTexts]);
  const partOf = new Map(framedRuns.map((run) => [run.id, run.partOf ?? run.id]));
  const counts = {
    runs: new Set(merged.walls.map((wall) => partOf.get(wall.id) ?? wall.id)).size,
    openings: merged.walls.reduce((sum, wall) => sum + wall.openings.length, 0),
    corners: merged.walls.reduce((sum, wall) => sum + wall.corners.length, 0),
    junctions: merged.walls.reduce((sum, wall) => sum + wall.junctions.length, 0),
    parts: framed.parts,
  };
  return { framed, merged, runs: framedRuns, counts, notes, notFramedThrough: split.notFramedThrough, droppedJunctions: junctions.dropped };
}
