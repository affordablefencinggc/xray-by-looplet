// N-07 analysis (2026-11-08), probe 2: does the worksheet's board schedule, circuit-to-board join and load schedule agree with a plain recount of the same records?
// 400 seeded random worksheets (boards with 6 to 24 ways and one board whose id differs only in case, circuits on every phase kind, duplicates, circuits on a board other than the one they were
// listed on, ways past the end of a board, two circuits on one way, ways on a board that is not listed, partly filled equipment) go through the application's own evaluateElectricalForm. The
// answers are checked against a recount written here from the records alone, straight from the sentences the code's own comments make (ways counted exactly as supplied; a missing phase stays
// unknown, never guessed; per-phase figures use the circuit's stated phase and a three-phase total is divided evenly; imbalance is (highest - lowest) / highest). No standard value is used.
//   O1 ways accounted: for every listed board, used + spare = total ways; the used ways are exactly the distinct in-range way numbers supplied for it
//   O2 board schedule findings: counts of way-used-twice, way-out-of-range, unknown-board, duplicate-board, circuit-on-several-ways and equipment-details-incomplete equal the recount
//   O3 join findings: assigned-circuit-not-in-registry, assigned-to-other-board, circuit-has-no-way, way-phase-mismatch and three-phase-way-missing equal the recount; phaseReconciled equals the recount
//   O4 load schedule: each board's connected kW, its L1/L2/L3 kW (unknown when any circuit phase is not stated) and its imbalance percent equal the recount
//   O5 handover summary (buildElectricalSummary, what the CSV, JSON and print page are made from): every way of the worksheet is listed under its circuit with its phase and equipment, and the used and spare ways equal the board schedule
//
//   run from the repository root:  node --experimental-strip-types --no-warnings proof/growth/2026-11-08-n07-analysis/probe/invariants.ts      writes invariants.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildElectricalSummary } from "../../../../src/studio/industries/electrical/electricalSummary.ts";
import { createEmptyElectricalAssignment, createEmptyElectricalForm, createEmptyElectricalLoad, electricalFormSchema, evaluateElectricalForm, type ElectricalForm } from "../../../../src/studio/industries/electrical/electricalForm.ts";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { lines.push(t); console.log(t); };
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const random = rng(20261108);
const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
const op = (value: string, source = "SYNTHETIC probe figure") => ({ value, sourceReference: source });
const blank = () => ({ value: "", sourceReference: "" });
type CircuitPhase = "L1" | "L2" | "L3" | "3-phase" | "not stated";
type WayPhase = "L1" | "L2" | "L3" | "not stated";

type Model = {
  boards: Array<{ id: string; ways: number }>;
  loads: Array<{ id: string; board: string; phase: CircuitPhase; kw: number }>;
  ways: Array<{ board: string; circuit: string; way: number; phase: WayPhase; device: string; rating: string; revision: string }>;
};
function randomModel(): Model {
  const boardIds = ["DB-1", "DB-2", "MB-1", "db-1"].slice(0, int(1, 4));
  const boards = boardIds.map((id) => ({ id, ways: int(6, 24) }));
  const circuitCount = int(3, 14);
  const loads: Model["loads"] = [];
  for (let i = 1; i <= circuitCount; i += 1) {
    loads.push({ id: "C" + i, board: pick(boardIds), phase: pick(["L1", "L2", "L3", "3-phase", "not stated", "L1", "L2", "L3"] as const), kw: Math.round((0.2 + random() * 14) * 100) / 100 });
  }
  if (random() < 0.2) loads.push({ ...pick(loads), kw: 1 }); // a duplicate circuit row
  const ways: Model["ways"] = [];
  const claimed = new Set<string>();
  for (const load of loads) {
    const count = random() < 0.12 ? 0 : load.phase === "3-phase" && random() < 0.6 ? 3 : random() < 0.1 ? 2 : 1;
    for (let k = 0; k < count; k += 1) {
      const board = random() < 0.12 ? pick([...boardIds, "DB-9"]) : load.board;
      const total = boards.find((b) => b.id === board)?.ways ?? 12;
      let way = random() < 0.08 ? total + int(1, 3) : int(1, total);
      if (random() < 0.9) for (let guard = 0; guard < 40 && claimed.has(board + "/" + way); guard += 1) way = int(1, total);
      claimed.add(board + "/" + way);
      const wayPhase: WayPhase = load.phase === "3-phase" && count === 3 ? (["L1", "L2", "L3"] as const)[k]! : random() < 0.2 ? "not stated" : random() < 0.12 ? pick(["L1", "L2", "L3"] as const) : (load.phase === "3-phase" || load.phase === "not stated" ? pick(["L1", "L2", "L3"] as const) : load.phase);
      const equipment = random() < 0.2 ? pick([["3P-MCB-1", "25", "SYNTH-REV-A"], ["1P-MCB-2", "", "SYNTH-REV-A"], ["", "16", ""], ["", "", "SYNTH-REV-B"], ["1P-MCB-3", "16", ""]] as const) : (["", "", ""] as const);
      ways.push({ board, circuit: load.id, way, phase: wayPhase, device: equipment[0], rating: equipment[1], revision: equipment[2] });
    }
  }
  if (random() < 0.15) ways.push({ board: pick(boardIds), circuit: "X-9", way: int(1, 6), phase: "L1", device: "", rating: "", revision: "" }); // a way for a circuit no load lists
  return { boards, loads, ways };
}
function toForm(m: Model): ElectricalForm {
  const f = createEmptyElectricalForm();
  f.boards = m.boards.map((b) => ({ boardId: b.id, totalWays: String(b.ways), sourceReference: "SYNTHETIC board schedule", phaseBalanceThreshold: op("20", "SYNTHETIC threshold, not a standard"), feedType: "not stated" as const, feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() }));
  f.loads = m.loads.map((l) => ({ ...createEmptyElectricalLoad(), circuitId: l.id, boardId: l.board, phase: l.phase, connectedKw: op(String(l.kw), "SYNTHETIC load schedule") }));
  f.assignments = m.ways.map((w) => ({ ...createEmptyElectricalAssignment(), boardId: w.board, circuitId: w.circuit, wayNumber: String(w.way), phase: w.phase, deviceId: w.device, equipmentRatingA: w.rating ? op(w.rating, "SYNTHETIC TEST TABLE - not a standard") : blank(), equipmentRevision: w.revision, sourceReference: "SYNTHETIC way row" }));
  return electricalFormSchema.parse(f);
}


function summaryCheck(run: number, m: Model, form: ElectricalForm, res: NonNullable<ReturnType<typeof evaluateElectricalForm>["result"]>) {
  const summary = buildElectricalSummary({ jobName: "Synthetic", date: "2026-11-08", generatedAt: "2026-11-08T00:00:00.000Z", draftRevision: 1, form, result: res });
  const key = (w: { board: string; circuit: string; way: number; phase: string; device: string; rating: string; revision: string }) => [w.board, w.circuit, w.way, w.phase, w.device, w.rating === "" ? "" : Number(w.rating), w.revision].join("|");
  const formWays = m.ways.map(key).sort();
  const summaryWays = summary.circuits.flatMap((c) => c.wayNumbers.map((w) => key({ board: w.boardId, circuit: c.circuitId, way: w.wayNumber, phase: w.phase, device: w.deviceId ?? "", rating: w.equipmentRatingA === null ? "" : String(w.equipmentRatingA), revision: w.equipmentRevision ?? "" }))).sort();
  if (JSON.stringify(formWays) !== JSON.stringify(summaryWays)) {
    const missing = formWays.filter((k) => !summaryWays.includes(k));
    failures.O5!.push(`run ${run}: the worksheet holds ${formWays.length} ways, the summary lists ${summaryWays.length}; missing from the summary: ${missing.slice(0, 2).join(" ; ")}`);
  }
  const bs = res.boardSchedule;
  if (bs) for (const board of bs.boards) {
    const row = summary.boards.find((b) => b.boardId === board.boardId);
    if (!row || row.usedWays !== board.usedWays || row.spareWays !== board.spareWays || JSON.stringify(row.spareWayNumbers) !== JSON.stringify(board.spareWayNumbers)) failures.O5!.push(`run ${run}: the summary's ways and spares for ${board.boardId} differ from the worksheet's`);
  }
}

const counts: Record<string, number> = {};
const failures: Record<string, string[]> = { O1: [], O2: [], O3: [], O4: [], O5: [] };
const countOf = (issues: Array<{ kind: string }>, kind: string) => issues.filter((i) => i.kind === kind).length;
let evaluated = 0, refused = 0;
const refusals = new Map<string, number>();
const RUNS = 400;
for (let run = 0; run < RUNS; run += 1) {
  const m = randomModel();
  const r = evaluateElectricalForm(toForm(m));
  if (!r.result) { refused += 1; refusals.set(r.error, (refusals.get(r.error) ?? 0) + 1); continue; }
  evaluated += 1;
  const res = r.result;
  summaryCheck(run, m, toForm(m), res);
  const bs = res.boardSchedule, join = res.circuitBoardJoin, ls = res.loadSchedule as unknown as { boards: Array<{ boardId: string; connectedKw: number; phaseConnectedKw: Record<string, number | null>; phaseBalance: { largestImbalancePercent: number | null } }>; issues: Array<{ kind: string }> } | null;

  // recount: boards (first listing of an id wins)
  const boardWays = new Map<string, number>();
  let dupBoards = 0;
  for (const b of m.boards) { if (boardWays.has(b.id)) dupBoards += 1; else boardWays.set(b.id, b.ways); }
  const inRange = m.ways.filter((w) => boardWays.has(w.board) && w.way >= 1 && w.way <= boardWays.get(w.board)!);
  const outOfRange = m.ways.filter((w) => boardWays.has(w.board) && w.way > boardWays.get(w.board)!);
  const unknownBoard = m.ways.filter((w) => !boardWays.has(w.board));
  const byWay = new Map<string, string[]>();
  for (const w of inRange) byWay.set(w.board + "/" + w.way, [...(byWay.get(w.board + "/" + w.way) ?? []), w.circuit]);
  const byCircuit = new Map<string, number>();
  for (const w of inRange) byCircuit.set(w.circuit, (byCircuit.get(w.circuit) ?? 0) + 1);
  const incomplete = m.ways.filter((w) => { const any = w.device !== "" || w.rating !== "" || w.revision !== ""; const all = w.device !== "" && w.rating !== "" && w.revision !== ""; return any && !all; });

  if (bs) {
    for (const board of bs.boards) {
      const used = new Set(inRange.filter((w) => w.board === board.boardId).map((w) => w.way));
      const spare = [...Array(board.totalWays).keys()].map((i) => i + 1).filter((n) => !used.has(n));
      if (board.usedWays + board.spareWays !== board.totalWays) failures.O1!.push(`run ${run}: ${board.boardId} used ${board.usedWays} + spare ${board.spareWays} is not ${board.totalWays}`);
      if (board.usedWays !== used.size || JSON.stringify(board.spareWayNumbers) !== JSON.stringify(spare)) failures.O1!.push(`run ${run}: ${board.boardId} used ${board.usedWays} (recount ${used.size}); spare numbers differ`);
    }
    const expected: Record<string, number> = {
      "way-used-twice": [...byWay.values()].filter((c) => c.length > 1).length,
      "way-out-of-range": outOfRange.length,
      "unknown-board": unknownBoard.length,
      "duplicate-board": dupBoards,
      "circuit-on-several-ways": [...byCircuit.values()].filter((n) => n > 1).length,
      "equipment-details-incomplete": incomplete.length,
    };
    for (const [kind, n] of Object.entries(expected)) {
      counts[kind] = (counts[kind] ?? 0) + n;
      if (countOf(bs.issues, kind) !== n) failures.O2!.push(`run ${run}: ${kind} reported ${countOf(bs.issues, kind)}, recount ${n}`);
    }
  }

  if (join) {
    const registry = new Map<string, { board: string; phase: CircuitPhase }>();
    for (const l of m.loads) if (!registry.has(l.id)) registry.set(l.id, { board: l.board, phase: l.phase });
    let notInRegistry = 0, otherBoard = 0, mismatch = 0, missing3 = 0, noWay = 0;
    const assigned = new Set<string>();
    const phasesByCircuit = new Map<string, WayPhase[]>();
    let reconciled: boolean | null = true, mismatchFound = false;
    const unknown = () => { if (!mismatchFound) reconciled = null; };
    for (const w of m.ways) {
      const c = registry.get(w.circuit);
      if (!c) { notInRegistry += 1; continue; }
      assigned.add(w.circuit);
      if (c.board !== w.board) otherBoard += 1;
      phasesByCircuit.set(w.circuit, [...(phasesByCircuit.get(w.circuit) ?? []), w.phase]);
      if (c.phase === "not stated" || w.phase === "not stated") { unknown(); continue; }
      if (c.phase === "3-phase") continue;
      if (c.phase !== w.phase) { mismatch += 1; mismatchFound = true; reconciled = false; }
    }
    for (const [id, c] of registry) {
      if (!assigned.has(id)) { noWay += 1; unknown(); }
      if (c.phase === "not stated") { unknown(); continue; }
      if (c.phase !== "3-phase") continue;
      const phases = phasesByCircuit.get(id) ?? [];
      if (phases.includes("not stated")) { unknown(); continue; }
      for (const p of ["L1", "L2", "L3"] as const) if (!phases.includes(p)) { missing3 += 1; mismatchFound = true; reconciled = false; }
    }
    const expected: Record<string, number> = { "assigned-circuit-not-in-registry": notInRegistry, "assigned-to-other-board": otherBoard, "circuit-has-no-way": noWay, "way-phase-mismatch": mismatch, "three-phase-way-missing": missing3 };
    for (const [kind, n] of Object.entries(expected)) {
      counts[kind] = (counts[kind] ?? 0) + n;
      if (countOf(join.issues, kind) !== n) failures.O3!.push(`run ${run}: ${kind} reported ${countOf(join.issues, kind)}, recount ${n}`);
    }
    if (join.phaseReconciled !== reconciled) failures.O3!.push(`run ${run}: phaseReconciled ${join.phaseReconciled}, recount ${reconciled}`);
    // a three-phase circuit with no way at all
    for (const [id, c] of registry) if (c.phase === "3-phase" && !assigned.has(id)) counts["3-phase circuit with no way at all"] = (counts["3-phase circuit with no way at all"] ?? 0) + 1;
  }

  if (ls) {
    const seen = new Set<string>();
    const boardKw = new Map<string, { kw: number; phase: Record<string, number>; complete: boolean }>();
    for (const l of m.loads) {
      if (seen.has(l.id)) continue;
      seen.add(l.id);
      const b = boardKw.get(l.board) ?? { kw: 0, phase: { L1: 0, L2: 0, L3: 0 }, complete: true };
      b.kw += l.kw;
      if (l.phase === "not stated") b.complete = false;
      else if (l.phase === "3-phase") for (const p of ["L1", "L2", "L3"]) b.phase[p]! += l.kw / 3;
      else b.phase[l.phase]! += l.kw;
      boardKw.set(l.board, b);
    }
    for (const board of ls.boards) {
      const b = boardKw.get(board.boardId) ?? { kw: 0, phase: { L1: 0, L2: 0, L3: 0 }, complete: true };
      if (Math.abs(board.connectedKw - b.kw) > 1e-6) failures.O4!.push(`run ${run}: ${board.boardId} connected ${board.connectedKw} kW, recount ${b.kw}`);
      for (const p of ["L1", "L2", "L3"]) {
        const got = board.phaseConnectedKw[p];
        const want = b.complete ? b.phase[p]! : null;
        if ((got === null) !== (want === null) || (got !== null && want !== null && Math.abs(got - want) > 1e-6)) failures.O4!.push(`run ${run}: ${board.boardId} ${p} ${got}, recount ${want}`);
      }
      const hi = Math.max(...["L1", "L2", "L3"].map((p) => b.phase[p]!)), lo = Math.min(...["L1", "L2", "L3"].map((p) => b.phase[p]!));
      const wantImbalance = !b.complete || hi <= 0 ? null : (hi - lo <= 1e-9 ? 0 : ((hi - lo) / hi) * 100);
      const gotImbalance = board.phaseBalance.largestImbalancePercent;
      if ((gotImbalance === null) !== (wantImbalance === null) || (gotImbalance !== null && wantImbalance !== null && Math.abs(gotImbalance - wantImbalance) > 1e-6)) failures.O4!.push(`run ${run}: ${board.boardId} imbalance ${gotImbalance}, recount ${wantImbalance}`);
    }
  }
}

say("N-07 probe 2: the worksheet's board schedule, join and load schedule against a plain recount of the same records (400 seeded random worksheets)");
say(`${evaluated} worksheets calculated, ${refused} refused by the worksheet's own validation${refused ? " (" + [...refusals].map(([e, n]) => `${n} x "${e.slice(0, 90)}"`).join("; ") + ")" : ""}.`);
say("Findings the recount expected over all worksheets: " + Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ") + ".");
const names: Record<string, string> = {
  O1: "used + spare = total ways on every listed board; the used ways are the distinct in-range way numbers supplied",
  O2: "board schedule findings equal the recount (way used twice, out of range, unknown board, duplicate board, circuit on several ways, equipment incomplete)",
  O3: "join findings and phaseReconciled equal the recount",
  O4: "load schedule: connected kW, per-phase kW and imbalance equal the recount",
  O5: "the handover summary lists every way the worksheet holds, with its phase and equipment, and the same used and spare ways as the board schedule",
};
say();
for (const key of Object.keys(failures)) say(`${key}  ${names[key]}: ${failures[key]!.length === 0 ? `held in all ${evaluated}` : `FAILED ${failures[key]!.length} times, first: ${failures[key]![0]}`}`);
writeFileSync(join(here, "invariants.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
