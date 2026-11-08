// C-11 analysis (2026-11-08): does a driving dimension regenerate dependent geometry CONSISTENTLY? The journeys press a few scripted edits; this probe presses a few thousand random ones.
//
// The design is built with the app's own operations (no hand-made constraint records): the demonstration building, the four free walls of the relations fixture, and on top of them
//   a rectangle room (Width x Depth, with its floor slab and its roof), a formula parameter Gap = ceil(Width / 4, 100), an offset wall from a room wall by Gap and an offset of that offset by Off2,
//   a wall whose length a parameter drives (Wall C, CLen), Wall A the same length as Wall C, Wall B parallel to Wall A, Wall D joined to the end of Wall C, a free Wall E perpendicular to Wall A,
//   and a door on Wall A (so that a length change can displace an opening).
// Then, for each seed, a random walk of operations through the application's own entry points (setParameter, setParameterFormula, revise with an edited draft as the inspector does, removeEntity,
// removeConstraint). After EVERY step the probe checks, against an oracle written here from the constraint records and the parameter values and NOT from drivenWalls():
//   1. every constraint holds in the saved design (a rectangle's walls, slab and roof on its four corners; an offset wall parallel to its base at the parameter's distance on the recorded side, as long as the base;
//      a length-driven wall as long as its parameter; parallel, perpendicular, the same length, joined: the geometry the relation names; and what a relation leaves free is kept when the step did not touch that wall);
//   2. validateParameters / validateProject accept the design, and it survives a JSON round trip unchanged;
//   3. a refused step (an Error with a sentence) leaves the design exactly as it was, and a step the person did not make on a wall leaves that wall's free part alone;
//   4. the previous design object was not changed by the step (the undo stack holds it);
//   5. a no-op edit (revise of an unchanged copy) moves nothing (settle is idempotent).
// And two things about ORDER: for random pairs of parameter changes, whether doing them in either order ends in the same design, and how often one order is refused where the other is not.
//
//   node --experimental-strip-types --no-warnings solver-fuzz.ts       writes solver-fuzz.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { demonstration, newWall, defaultLayers, removeEntity, revise, validateProject, type ArchitectProject, type Point } from "../../../../src/studio/architect/model.ts";
import { RELATION_WALLS, relationDesign } from "../../../../src/studio/architect/wallRelations.fixture.ts";
import { addFormulaParameter, addOffsetWall, addRectangleRoom, addRoomOutline, addWallLength, addWallRelation, parameterNamed, removeConstraint, setParameter, setParameterFormula } from "../../../../src/studio/architect/parameters.ts";
import { settleConstraints } from "../../../../src/studio/architect/parameterSchema.ts";
import { transformSelection } from "../../../../src/studio/architect/transforms.ts";

void demonstration;
const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const TOL = 1e-6;
const near = (a: number, b: number, tol = TOL) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const nearPt = (a: Point, b: Point) => near(a[0], b[0]) && near(a[1], b[1]);
const len = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const unit = (a: Point, b: Point): Point => { const l = len(a, b); return l < 1e-9 ? [0, 0] : [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const strip = (v: unknown): unknown => JSON.parse(JSON.stringify(v, (k, x) => (k === "revision" ? undefined : x)));
const same = (a: unknown, b: unknown) => JSON.stringify(strip(a)) === JSON.stringify(strip(b));

// ---- the design ----
function build() {
  let p = relationDesign("c11-fuzz");
  const level = p.levels[0]!.id;
  const room = addRectangleRoom(p, { levelId: level, origin: [40000, 0], widthName: "Width", width: 4000, depthName: "Depth", depth: 3000 });
  p = room.project;
  p = addRoomOutline(p, room.constraintId, "slab").project;
  p = addRoomOutline(p, room.constraintId, "roof").project;
  p = addFormulaParameter(p, "Gap", "ceil(Width / 4, 100)");
  const o1 = addOffsetWall(p, { baseWallId: room.wallIds[0]!, distanceName: "Gap", distance: 1000, side: "left" }); p = o1.project;
  const o2 = addOffsetWall(p, { baseWallId: o1.wallId, distanceName: "Off2", distance: 800, side: "right" }); p = o2.project;
  p = addWallLength(p, { wallId: RELATION_WALLS.C.id, lengthName: "CLen", length: 3000 }).project;
  p = addWallRelation(p, { wallId: RELATION_WALLS.A.id, baseWallId: RELATION_WALLS.C.id, relation: "equalLength" }).project;
  p = addWallRelation(p, { wallId: RELATION_WALLS.B.id, baseWallId: RELATION_WALLS.A.id, relation: "parallel" }).project;
  p = addWallRelation(p, { wallId: RELATION_WALLS.D.id, baseWallId: RELATION_WALLS.C.id, relation: "joined", end: "a", baseEnd: "b" }).project;
  // a free Wall E running south from (30000, 0), kept perpendicular to Wall A, and a door on Wall A
  const q = structuredClone(p);
  const e = newWall(q, level, [30000, 0], [30000, 2000], defaultLayers()); e.id = "relation-wall-e"; e.name = "Wall E"; q.walls.push(e);
  const door = structuredClone(q.openings.find((o) => o.kind === "door")!); door.id = "fuzz-door"; door.wallId = RELATION_WALLS.A.id; door.tag = "D99"; door.offset = 1500; door.width = 900; q.openings.push(door);
  p = revise(p, q);
  p = addWallRelation(p, { wallId: "relation-wall-e", baseWallId: RELATION_WALLS.A.id, relation: "perpendicular" }).project;
  return { p, room, offsetIds: [o1.wallId, o2.wallId] };
}

// ---- the oracle ----
function violations(p: ArchitectProject, before: ArchitectProject | null, touched: ReadonlySet<string>): string[] {
  const bad: string[] = [];
  const wall = (id: string) => p.walls.find((w) => w.id === id);
  const was = (id: string) => before?.walls.find((w) => w.id === id);
  const val = (name: string) => parameterNamed(p, name)?.value;
  const slabOf = (id: string) => p.slabs.find((s) => s.id === id), roofOf = (id: string) => p.roofs.find((s) => s.id === id);
  const freeKept = (id: string, what: string, test: (w: { a: Point; b: Point }, old: { a: Point; b: Point }) => boolean) => {
    const w = wall(id), old = was(id);
    if (w && old && !touched.has(id) && !test(w, old)) bad.push(`${w.name}: what the relation leaves free changed although the step did not touch the wall (${what})`);
  };
  for (const c of p.constraints ?? []) {
    if (c.kind === "rectangle") {
      const width = val(c.widthParam), depth = val(c.depthParam);
      if (width === undefined || depth === undefined) { bad.push("rectangle: a parameter is missing"); continue; }
      const [x, y] = c.origin, corners: Point[] = [[x, y], [x + width, y], [x + width, y + depth], [x, y + depth]];
      c.wallIds.forEach((id, i) => { const w = wall(id); if (!w || !nearPt(w.a, corners[i]!) || !nearPt(w.b, corners[(i + 1) % 4]!)) bad.push(`room wall ${i} is not on its corners`); });
      for (const [id, get] of [[c.slabId, slabOf], [c.roofId, roofOf]] as const) {
        if (!id) continue;
        const o = get(id);
        if (!o || o.points.length !== 4 || !o.points.every((pt, i) => nearPt(pt, corners[i]!))) bad.push(`the room's ${get === slabOf ? "slab" : "roof"} is not on its four corners`);
      }
    } else if (c.kind === "offsetWall") {
      const w = wall(c.wallId), base = wall(c.baseWallId), d = val(c.distanceParam);
      if (!w || !base || d === undefined) { bad.push("offset wall: wall, base or parameter missing"); continue; }
      const bl = len(base.a, base.b), u = unit(base.a, base.b), left: Point = [u[1], -u[0]], sign = c.side === "left" ? 1 : -1;
      const distance = ((w.a[0] - base.a[0]) * left[0] + (w.a[1] - base.a[1]) * left[1]) * sign;
      const bDistance = ((w.b[0] - base.a[0]) * left[0] + (w.b[1] - base.a[1]) * left[1]) * sign;
      if (!near(distance, d, 1e-6) || !near(bDistance, d, 1e-6)) bad.push(`${w.name} is ${distance.toFixed(4)} / ${bDistance.toFixed(4)} from ${base.name} on the ${c.side}, ${c.distanceParam} says ${d}`);
      if (!near(len(w.a, w.b), bl, 1e-6)) bad.push(`${w.name} is not as long as ${base.name}`);
    } else if (c.kind === "wallLength") {
      const w = wall(c.wallId), d = val(c.lengthParam);
      if (!w || d === undefined) { bad.push("length wall: wall or parameter missing"); continue; }
      if (!near(len(w.a, w.b), d, 1e-6)) bad.push(`${w.name} is ${len(w.a, w.b).toFixed(4)} long, ${c.lengthParam} says ${d}`);
      freeKept(c.wallId, "start and direction", (now, old) => nearPt(now.a, old.a) && len(old.a, old.b) < 1e-9 || (nearPt(now.a, old.a) && near(unit(now.a, now.b)[0], unit(old.a, old.b)[0], 1e-9) && near(unit(now.a, now.b)[1], unit(old.a, old.b)[1], 1e-9)));
    } else {
      const w = wall(c.wallId), base = wall(c.baseWallId);
      if (!w || !base) { bad.push("relation: a wall is missing"); continue; }
      const uw = unit(w.a, w.b), ub = unit(base.a, base.b), cross = ub[0] * uw[1] - ub[1] * uw[0], dot = ub[0] * uw[0] + ub[1] * uw[1];
      if (c.relation === "parallel") {
        if (!near(cross, 0, 1e-9) || dot * (c.sense ?? 1) <= 0) bad.push(`${w.name} is not parallel to ${base.name} the way round it was made (cross ${cross.toExponential(2)}, dot ${dot.toFixed(4)})`);
        freeKept(c.wallId, "start and length", (now, old) => nearPt(now.a, old.a) && near(len(now.a, now.b), len(old.a, old.b), 1e-6));
      } else if (c.relation === "perpendicular") {
        if (!near(dot, 0, 1e-9) || Math.sign(cross) !== -(c.sense ?? 1)) bad.push(`${w.name} is not perpendicular to ${base.name} the way round it was made (dot ${dot.toExponential(2)}, cross ${cross.toFixed(4)})`);
        freeKept(c.wallId, "start and length", (now, old) => nearPt(now.a, old.a) && near(len(now.a, now.b), len(old.a, old.b), 1e-6));
      } else if (c.relation === "equalLength") {
        if (!near(len(w.a, w.b), len(base.a, base.b), 1e-6)) bad.push(`${w.name} is ${len(w.a, w.b).toFixed(4)} long, ${base.name} is ${len(base.a, base.b).toFixed(4)}`);
        freeKept(c.wallId, "start and direction", (now, old) => nearPt(now.a, old.a) && (len(old.a, old.b) < 1e-9 || (near(unit(now.a, now.b)[0], unit(old.a, old.b)[0], 1e-9) && near(unit(now.a, now.b)[1], unit(old.a, old.b)[1], 1e-9))));
      } else {
        const mine = c.end === "a" ? w.a : w.b, theirs = c.baseEnd === "a" ? base.a : base.b;
        if (!nearPt(mine, theirs)) bad.push(`${w.name}'s ${c.end} end is not on ${base.name}'s ${c.baseEnd} end`);
        const other = c.end === "a" ? "b" : "a";
        freeKept(c.wallId, "its other end", (now, old) => nearPt(now[other], old[other]));
      }
    }
  }
  for (const w of p.walls) if (![...w.a, ...w.b].every(Number.isFinite)) bad.push(`${w.name} has a coordinate that is not a number`);
  // doors and windows sit inside their walls
  for (const o of p.openings) { const w = wall(o.wallId); if (w) { const l = len(w.a, w.b); if (o.offset - o.width / 2 < -0.001 || o.offset + o.width / 2 > l + 0.001) bad.push(`${o.tag} sticks out of ${w.name} (wall ${l.toFixed(1)} long)`); } }
  return bad;
}

// ---- a seeded walk ----
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
type Op = { name: string; touched: string[]; run: (p: ArchitectProject) => ArchitectProject; expectRefusal?: boolean };
const FORMULAS = ["ceil(Width / 4, 100)", "Depth + 200", "min(Width, Depth) / 2", "round(Width * 0.3, 50)", "Width +", "Foo * 2", "Gap * 2", "Depth / 0", "abs(Width - Depth)"];
function pickOp(p: ArchitectProject, r: () => number): Op {
  const pick = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)]!;
  const roll = r();
  const numeric = ["Width", "Depth", "Off2", "CLen"].filter((n) => parameterNamed(p, n) && parameterNamed(p, n)!.formula === undefined);
  if (roll < 0.40 && numeric.length) {
    const name = pick(numeric), v = r() < 0.08 ? pick([0, -5, 1, 2, 999999, 1000001, 0.5]) : Math.round((300 + r() * 9000) * 10) / 10;
    return { name: `set ${name} = ${v}`, touched: [], run: (x) => setParameter(x, name, v) };
  }
  if (roll < 0.50) { const text = r() < 0.15 ? null : pick(FORMULAS); return { name: `Gap formula := ${text === null ? "(none)" : text}`, touched: [], run: (x) => setParameterFormula(x, "Gap", text) }; }
  if (roll < 0.80) {
    const freeIds = [RELATION_WALLS.C.id, RELATION_WALLS.B.id, RELATION_WALLS.D.id, "relation-wall-e", RELATION_WALLS.A.id].filter((id) => p.walls.some((w) => w.id === id));
    if (!freeIds.length) return { name: "noop", touched: [], run: (x) => x };
    const id = pick(freeIds), end = pick(["a", "b"] as const), dx = Math.round((r() - 0.5) * 1000), dy = Math.round((r() - 0.5) * 1000);
    const along = r() < 0.4;
    return { name: `edit ${id} end ${end} by (${dx}, ${dy})${along ? " along its own line" : ""}`, touched: [id], run: (x) => {
      const q = structuredClone(x), w = q.walls.find((k) => k.id === id)!, u = unit(w.a, w.b);
      const t: Point = along ? [u[0] * dx, u[1] * dx] : [dx, dy];
      if (end === "a") w.a = [w.a[0] + t[0], w.a[1] + t[1]]; else w.b = [w.b[0] + t[0], w.b[1] + t[1]];
      return revise(x, q);
    } };
  }
  if (roll < 0.88) {
    const driven = [...(p.constraints ?? [])].filter((c) => c.kind === "rectangle" || c.kind === "offsetWall").flatMap((c) => (c.kind === "rectangle" ? c.wallIds : [c.wallId]));
    if (!driven.length) return { name: "noop", touched: [], run: (x) => x };
    const id = pick(driven), dx = 100 + Math.round(r() * 500);
    return { name: `edit the end of the wholly driven wall ${id.slice(0, 8)} by ${dx}`, touched: [id], expectRefusal: true, run: (x) => { const q = structuredClone(x); q.walls.find((k) => k.id === id)!.b = [q.walls.find((k) => k.id === id)!.b[0] + dx, q.walls.find((k) => k.id === id)!.b[1]]; return revise(x, q); } };
  }
  if (roll < 0.92 && (p.constraints ?? []).length) { const c = pick(p.constraints!); return { name: `remove constraint ${c.kind}`, touched: [], run: (x) => removeConstraint(x, c.id) }; }
  if (roll < 0.97) {
    const w = pick(p.walls.filter((k) => len(k.a, k.b) > 1500)), off = Math.round(750 + r() * Math.max(0, len(w.a, w.b) - 1500));
    return { name: `add a door to ${w.name} at ${off}`, touched: [], run: (x) => { const q = structuredClone(x), d = structuredClone(x.openings.find((o) => o.kind === "door")!); d.id = "door-" + Math.floor(r() * 1e9); d.wallId = w.id; d.tag = "F" + Math.floor(r() * 900 + 100); d.offset = off; d.width = 900; q.openings.push(d); return revise(x, q); } };
  }
  const victims = p.walls.filter((k) => !["relation-wall-e"].includes(k.id));
  const w = pick(victims);
  return { name: `delete ${w.name}`, touched: [w.id], run: (x) => removeEntity(x, w.id) };
}

const stats = { steps: 0, accepted: 0, refused: 0, crashed: 0, wrongRefusalForm: 0, violated: 0, notAtomic: 0, previousChanged: 0, notIdempotent: 0, roundTripDiffers: 0, expectedRefusalAccepted: 0, outsideRefusals: 0 };
const refusals = new Map<string, number>(), problems: string[] = [];
const sentenceKind = (m: string) => m.replace(/\s+/g, " ").replace(/[0-9.,]+/g, "#").replace(/Wall [A-Z]|W\d+|D\d+|F\d+|[a-f0-9]{8}-[a-f0-9-]{27}/g, "<x>").slice(0, 110);
const family = (name: string) => (/^set /.test(name) ? "parameter value" : /^Gap formula/.test(name) ? "formula" : /^edit the end of the wholly/.test(name) ? "driven wall edit" : /^edit /.test(name) ? "inspector edit of a free wall" : /^add a door/.test(name) ? "add a door" : /^delete/.test(name) ? "delete" : /^remove/.test(name) ? "remove constraint" : "other");
const rawFirst = new Map<string, string>();
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8], STEPS = 250;
for (const seed of SEEDS) {
  const r = rng(seed * 7919);
  let { p } = build();
  for (let step = 0; step < STEPS; step++) {
    const op = pickOp(p, r), snapshot = JSON.stringify(p);
    stats.steps++;
    let next: ArchitectProject | null = null, error: unknown = null;
    try { next = op.run(p); } catch (e) { error = e; }
    if (JSON.stringify(p) !== snapshot) { stats.previousChanged++; problems.push(`seed ${seed} step ${step} (${op.name}): the previous design object was changed by the step`); p = JSON.parse(snapshot); }
    if (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!(error instanceof Error) || error instanceof TypeError || error instanceof RangeError || /undefined|NaN|\[object|null\b/.test(message) || !/[.)]$/.test(message.trim())) { stats.wrongRefusalForm++; problems.push(`seed ${seed} step ${step} (${op.name}): a refusal that is not a sentence: ${message.slice(0, 160)}`); }
      stats.refused++; const k = sentenceKind(message) + "  [" + family(op.name) + "]"; refusals.set(k, (refusals.get(k) ?? 0) + 1);
      if (!rawFirst.has(k) && message.trim().startsWith("[")) { try { const issues = JSON.parse(message) as { code: string; path: (string | number)[]; maximum?: number }[]; rawFirst.set(k, "the person would read a schema error list: " + issues.slice(0, 2).map((i) => i.code + " at " + i.path.join(".") + (i.maximum ? " (maximum " + i.maximum + ")" : "")).join("; ") + (issues.length > 2 ? "; and " + (issues.length - 2) + " more" : "") + ", for " + op.name); } catch { rawFirst.set(k, message.slice(0, 120)); } }
      continue;
    }
    stats.accepted++;
    if (op.expectRefusal) { stats.expectedRefusalAccepted++; problems.push(`seed ${seed} step ${step} (${op.name}): an edit of a wholly driven wall was ACCEPTED`); }
    const bad = violations(next!, p, new Set(op.touched));
    if (bad.length) { stats.violated++; if (problems.length < 40) problems.push(`seed ${seed} step ${step} (${op.name}): ${bad.slice(0, 3).join(" | ")}`); }
    try { validateProject(JSON.parse(JSON.stringify(next))); if (!same(validateProject(JSON.parse(JSON.stringify(next))), next)) { stats.roundTripDiffers++; problems.push(`seed ${seed} step ${step} (${op.name}): the design changed on a JSON round trip`); } } catch (e) { stats.roundTripDiffers++; problems.push(`seed ${seed} step ${step} (${op.name}): the saved design is not valid again: ${(e as Error).message.slice(0, 120)}`); }
    const copy = structuredClone(next!); try { settleConstraints(next!, copy); if (!same(copy, next)) { stats.notIdempotent++; problems.push(`seed ${seed} step ${step} (${op.name}): settling a settled design moved something`); } } catch (e) { stats.notIdempotent++; problems.push(`seed ${seed} step ${step} (${op.name}): settling a settled design threw: ${(e as Error).message.slice(0, 120)}`); }
    p = next!;
  }
}
say("1. A random walk of application operations over a design with every kind of constraint at once (rectangle room with slab and roof, a formula, two chained offset walls, a length-driven wall, a chain of relations, a door on a driven wall).");
say(`   ${SEEDS.length} seeds x ${STEPS} steps = ${stats.steps} steps: ${stats.accepted} accepted, ${stats.refused} refused.`);
say(`   after every accepted step: constraints violated ${stats.violated}, design not valid again or changed by a JSON round trip ${stats.roundTripDiffers}, settle not idempotent ${stats.notIdempotent}; previous design changed by a step ${stats.previousChanged}; an edit of a wholly driven wall ACCEPTED ${stats.expectedRefusalAccepted}; a refusal that is not a sentence ${stats.wrongRefusalForm}.`);
say("   the refusals by kind (numbers and names collapsed):");
for (const [k, n] of [...refusals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30)) say(`   ${String(n).padStart(5)}  ${k}`);
for (const [k, v] of rawFirst) say("   (" + k.slice(-36) + ") " + v);
if (problems.length) { say("   first problems:"); for (const m of problems.slice(0, 12)) say("   - " + m.replace(/\s+/g, " ").slice(0, 260)); }
say();

// ---- order ----
const { p: start } = build();
const r2 = rng(424242);
let both = 0, equal = 0, onlyOne = 0, neither = 0, unequal: string[] = [];
for (let i = 0; i < 300; i++) {
  const w = Math.round((600 + r2() * 8000) * 10) / 10, d = Math.round((600 + r2() * 8000) * 10) / 10, ex = r2() < 0.5;
  const names = ex ? ["Width", "Depth"] : ["Width", "CLen"], values = ex ? [w, d] : [w, d];
  const run = (order: number[]) => { try { let x = start; for (const k of order) x = setParameter(x, names[k]!, values[k]!); return x; } catch { return null; } };
  const ab = run([0, 1]), ba = run([1, 0]);
  if (ab && ba) { both++; if (same(ab, ba)) equal++; else if (unequal.length < 3) unequal.push(`${names.join("+")} ${values.join(", ")}`); }
  else if (ab || ba) onlyOne++; else neither++;
}
say("2. Order of two parameter changes (300 random pairs from the same design, Width with Depth or Width with CLen, each applied through setParameter in both orders):");
say(`   both orders accepted ${both} (same design ${equal}${both === equal ? "" : ", DIFFERENT " + (both - equal) + ": " + unequal.join("; ")}); accepted in one order and refused in the other ${onlyOne}; refused in both ${neither}.`);
say();

// ---- what a refusal says, by route: a door left outside a driven wall ----
function routes() {
  const door = (p: ArchitectProject) => structuredClone(p.openings.find((o) => o.kind === "door")!);
  let p = relationDesign("c11-routes");
  const level = p.levels[0]!.id;
  let q = structuredClone(p);
  const mk = (id: string, name: string, a: Point, b: Point) => { const w = newWall(q, level, a, b, defaultLayers()); w.id = id; w.name = name; q.walls.push(w); };
  mk("t-f", "Wall F", [50000, 0], [54000, 0]); mk("t-g", "Wall G", [50000, 3000], [53000, 3000]); mk("t-h", "Wall H", [50000, 6000], [54000, 6000]);
  p = revise(p, q);
  p = addWallRelation(p, { wallId: "t-g", baseWallId: "t-f", relation: "equalLength" }).project; // Wall G becomes 4000 long
  q = structuredClone(p); const d = door(p); d.id = "t-door"; d.tag = "D98"; d.wallId = "t-g"; d.offset = 3500; d.width = 900; q.openings.push(d); p = revise(p, q);
  const out = (route: string, run: () => unknown) => { try { run(); say(`   ${route}: ACCEPTED`); } catch (e) { const m = (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " "); say(`   ${route}: "${m.slice(0, 190)}" -> names the door ${/D98/.test(m) ? "yes" : "NO"}, names the wall ${/Wall G/.test(m) ? "yes" : "NO"}`); } };
  say("3. What a refusal says when a door would be left outside a driven wall, by the route that shortens it (Wall G is kept the same length as Wall F, 4000 mm; its door D98 spans 3050 to 3950 mm):");
  out("a) Wall F's end edited in the inspector to make it 3000 long (the base wall edit, revise)", () => { const x = structuredClone(p); x.walls.find((w) => w.id === "t-f")!.b = [53000, 0]; return revise(p, x); });
  const viaParam = addWallLength(p, { wallId: "t-f", lengthName: "FLen", length: 4000 }).project;
  out("b) the same shortening by a parameter (FLen = 3000, setParameter)", () => setParameter(viaParam, "FLen", 3000));
  const p2 = addOffsetWall(p, { baseWallId: "t-f", distanceName: "Off9", distance: 1000, side: "left" });
  const x2 = structuredClone(p2.project); const d2 = door(p2.project); d2.id = "t-door2"; d2.tag = "D97"; d2.wallId = p2.wallId; d2.offset = 3500; d2.width = 900; x2.openings.push(d2);
  const p3 = revise(p2.project, x2);
  out("c) an offset wall from Wall F (door D97 at 3500 on it): Wall F's end edited to 3000 long (the base wall edit)", () => { const x = structuredClone(p3); x.walls.find((w) => w.id === "t-f")!.b = [53000, 0]; return revise(p3, x); });
  say("   (the generic sentences are model.ts's 'Opening must fit within its host wall.' and 'Hosted openings overlap.', the ones ROAD question 70 is about; the register's C-11 text promises the named sentence for a parameter change, which route b) gives)");
  void p;
}
routes();
say();

// ---- whole groups moved, turned and scaled through the Move / Rotate / Scale panels' own entry point ----
function groups() {
  const { p, room, offsetIds } = build();
  const roomIds = [...room.wallIds, p.constraints!.find((c) => c.kind === "rectangle" && c.slabId) ? (p.constraints!.find((c) => c.kind === "rectangle") as { slabId: string }).slabId : "", (p.constraints!.find((c) => c.kind === "rectangle") as { roofId: string }).roofId].filter(Boolean);
  const relationIds = [RELATION_WALLS.A.id, RELATION_WALLS.B.id, RELATION_WALLS.C.id, RELATION_WALLS.D.id, "relation-wall-e"];
  const attempt = (label: string, ids: string[], t: Parameters<typeof transformSelection>[2]) => {
    const r = transformSelection(p, ids, t);
    if (r.refusal) { say(`   ${label}: REFUSED in the panel: "${r.refusal.replace(/\s+/g, " ").slice(0, 170)}"`); return; }
    try { const next = revise(p, r.draft); const bad = violations(next, p, new Set(ids)); say(`   ${label}: accepted${bad.length ? "; BUT " + bad.slice(0, 2).join(" | ") : "; every constraint still holds"}${r.notes.length ? " (notes: " + r.notes.slice(0, 2).join(" | ").replace(/\s+/g, " ").slice(0, 110) + ")" : ""}`); }
    catch (e) { say(`   ${label}: REFUSED on apply: "${(e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 170)}"`); }
  };
  say("4. Whole groups moved, turned and scaled through the Move / Rotate / Scale panels' entry point (transformSelection, then revise), on the same design:");
  attempt("the whole rectangle room (4 walls, slab, roof) moved 1000 east", roomIds, { kind: "move", dx: 1000, dy: 0 });
  attempt("the whole rectangle room turned 90 degrees about its corner", roomIds, { kind: "rotate", about: [40000, 0], degrees: 90 });
  attempt("the whole rectangle room scaled x2 about its corner", roomIds, { kind: "scale", about: [40000, 0], factor: 2 });
  attempt("the offset wall and the offset of the offset moved 500 east (their base is a room wall, which stays)", offsetIds, { kind: "move", dx: 500, dy: 0 });
  attempt("Walls A B C D E (relations, a length-driven wall, a join) moved 2000 east and 1000 south together", relationIds, { kind: "move", dx: 2000, dy: 1000 });
  attempt("Walls A B C D E turned 45 degrees about (20000, 0)", relationIds, { kind: "rotate", about: [20000, 0], degrees: 45 });
  attempt("Walls A B C D E scaled x2 about (20000, 0)", relationIds, { kind: "scale", about: [20000, 0], factor: 2 });
  attempt("Wall B (parallel to Wall A) alone moved 500 east", [RELATION_WALLS.B.id], { kind: "move", dx: 500, dy: 0 });
  attempt("Wall A (the same length as Wall C) alone moved 500 south", [RELATION_WALLS.A.id], { kind: "move", dx: 0, dy: 500 });
  attempt("Wall C (its length is CLen, its start is its own) alone moved 500 south", [RELATION_WALLS.C.id], { kind: "move", dx: 0, dy: 500 });
}
groups();
say();

// ---- the oracle is not vacuous: corrupt the saved design by 1 mm, one constraint at a time, and it must say so ----
function control() {
  const { p } = build();
  let flagged = 0, total = 0;
  const bump = (label: string, change: (q: ArchitectProject) => void) => { const q = structuredClone(p); change(q); const bad = violations(q, null, new Set()); total++; if (bad.length) flagged++; else say(`   NOT FLAGGED: ${label}`); };
  for (const c of p.constraints ?? []) {
    const wallIds = c.kind === "rectangle" ? c.wallIds : [c.wallId];
    // (a joined wall's OTHER end is its own and free, so the end that is joined is the one to corrupt)
    const endKey: "a" | "b" = c.kind === "wallRelation" && c.relation === "joined" ? c.end! : "b";
    for (const id of wallIds) bump(`${c.kind}: the ${endKey} end of ${id.slice(0, 10)} moved 1 mm`, (q) => { const w = q.walls.find((k) => k.id === id)!; w[endKey] = [w[endKey][0] + 1, w[endKey][1] + 0.5]; });
    if (c.kind === "rectangle") { if (c.slabId) bump("rectangle: a slab corner moved 1 mm", (q) => { const s = q.slabs.find((k) => k.id === c.slabId)!; s.points[2] = [s.points[2]![0] + 1, s.points[2]![1]]; }); if (c.roofId) bump("rectangle: a roof corner moved 1 mm", (q) => { const s = q.roofs.find((k) => k.id === c.roofId)!; s.points[1] = [s.points[1]![0] + 1, s.points[1]![1]]; }); }
  }
  bump("a parameter value changed without its walls following", (q) => { q.parameters!.find((x) => x.name === "Width")!.value += 1; });
  say(`5. The oracle's own control: ${flagged} of ${total} one-millimetre corruptions of the saved design (every driven wall, the slab, the roof, a parameter) were reported by it.`);
}
control();
writeFileSync(join(here, "solver-fuzz.out.txt"), lines.join("\n") + "\n", "ascii");
