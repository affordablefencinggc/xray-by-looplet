// N-07 analysis (2026-11-08), probe 1: how does the worksheet treat one circuit that takes three ways (a three-pole device, a three-phase circuit)?
// The register row says: "for a 3-phase circuit with an unstated way phase, the result says the comparison could not be checked, asks for three ways with phases L1/L2/L3 or a recorded 3-pole device".
// circuitBoardJoin.ts says a three-phase circuit "is represented by one way assigned to each of L1, L2 and L3"; boardSchedule.ts says "multi-pole devices that occupy several ways must be entered as one
// assignment per way, which then shows as the same circuit on several ways". The CSV import says "each row names a circuit, the board, the way and its connected load". This probe puts the SAME circuit,
// C3 (6 kW, three-phase), on the worksheet in six ways a person can reach, through the application's own functions (evaluateElectricalForm, parseLoadScheduleCsv, and the panel's own merge of imported rows),
// and prints what each part of the result says: the circuit-to-board join, the board schedule, the load schedule. Synthetic figures only; the rating's source is labelled as not a standard.
//
//   run from the repository root:  node --experimental-strip-types --no-warnings proof/growth/2026-11-08-n07-analysis/probe/three-pole.ts      writes three-pole.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createEmptyElectricalAssignment, createEmptyElectricalForm, createEmptyElectricalLoad, electricalFormSchema, evaluateElectricalForm, type ElectricalForm } from "../../../../src/studio/industries/electrical/electricalForm.ts";
import { electricalIssueSentence } from "../../../../src/studio/industries/electrical/electricalIssueText.ts";
import { phaseUnknownSentence } from "../../../../src/studio/industries/electrical/circuitBoardJoin.ts";
import { parseLoadScheduleCsv } from "../../../../src/studio/industries/electrical/loadScheduleImport.ts";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const op = (value: string, source = "SYNTHETIC probe figure") => ({ value, sourceReference: source });
const blank = () => ({ value: "", sourceReference: "" });
type Way = { board?: string; circuit: string; way: number; phase: "L1" | "L2" | "L3" | "not stated"; device?: string; rating?: string; revision?: string };

function baseForm(ways: Way[], extraLoads: Array<{ circuit: string; kw: string; phase: "L1" | "L2" | "L3" | "3-phase" | "not stated" }> = []): ElectricalForm {
  const f = createEmptyElectricalForm();
  f.boards = [{ boardId: "DB-1", totalWays: "12", sourceReference: "SYNTHETIC board schedule", phaseBalanceThreshold: op("20", "SYNTHETIC threshold, not a standard"), feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() }];
  const loads = [
    { circuit: "C1", kw: "9", phase: "L1" as const }, { circuit: "C2", kw: "3", phase: "L2" as const }, { circuit: "C4", kw: "1", phase: "L3" as const }, ...extraLoads,
  ];
  f.loads = loads.map((l) => ({ ...createEmptyElectricalLoad(), circuitId: l.circuit, boardId: "DB-1", phase: l.phase, connectedKw: op(l.kw, "SYNTHETIC load schedule") }));
  f.assignments = ways.map((w) => ({
    ...createEmptyElectricalAssignment(), boardId: w.board ?? "DB-1", circuitId: w.circuit, wayNumber: String(w.way), phase: w.phase, deviceId: w.device ?? "",
    equipmentRatingA: w.rating ? op(w.rating, "SYNTHETIC TEST TABLE - not a standard") : blank(), equipmentRevision: w.revision ?? "", sourceReference: "SYNTHETIC way row",
  }));
  return electricalFormSchema.parse(f);
}
const fixed: Way[] = [{ circuit: "C1", way: 1, phase: "L1" }, { circuit: "C2", way: 2, phase: "L2" }, { circuit: "C4", way: 6, phase: "L3" }];
const c3 = { circuit: "C3", kw: "6", phase: "3-phase" as const };

function report(title: string, f: ElectricalForm) {
  say();
  say(`--- ${title}`);
  const r = evaluateElectricalForm(f);
  if (!r.result) { say(`  NO RESULT: ${r.error}`); return; }
  const res = r.result;
  const join = res.circuitBoardJoin;
  if (join) {
    say(`  join: consistent=${join.consistent}, phaseReconciled=${join.phaseReconciled}`);
    for (const i of join.issues) say(`    issue: ${electricalIssueSentence(i as never)}`);
    for (const u of join.phaseUnknowns) say(`    could not be checked: ${phaseUnknownSentence(u)}`);
  } else say("  join: none");
  const bs = res.boardSchedule;
  if (bs) {
    say(`  board schedule: consistent=${bs.consistent}; ` + bs.boards.map((b) => `${b.boardId} ${b.usedWays} used, ${b.spareWays} spare of ${b.totalWays}`).join("; "));
    for (const i of bs.issues) say(`    issue: ${electricalIssueSentence(i as never)}`);
  }
  const ls = res.loadSchedule as unknown as { boards: Array<{ boardId: string; connectedKw: number; phaseConnectedKw: Record<string, number | null>; phaseBalance: { largestImbalancePercent: number | null; thresholdPercent: number | null; withinThreshold: boolean | null } }>; issues: unknown[] } | null;
  if (ls) {
    for (const b of ls.boards) say(`  load schedule ${b.boardId}: connected ${b.connectedKw} kW; L1/L2/L3 = ${["L1", "L2", "L3"].map((p) => (b.phaseConnectedKw[p] === null ? "unknown" : Number(b.phaseConnectedKw[p]!.toFixed(3)))).join(" / ")} kW; imbalance ${b.phaseBalance.largestImbalancePercent === null ? "unknown" : b.phaseBalance.largestImbalancePercent.toFixed(1) + " percent"} against ${b.phaseBalance.thresholdPercent} percent`);
    for (const i of ls.issues) say(`    issue: ${electricalIssueSentence(i as never)}`);
  }
}

say("N-07 probe 1: one three-phase circuit (C3, 6 kW) on the worksheet, six ways a person can reach, on the application's own functions");
say("Fixture: board DB-1 with 12 ways and a 20 percent threshold (synthetic); C1 9 kW on L1 way 1, C2 3 kW on L2 way 2, C4 1 kW on L3 way 6; C3 6 kW three-phase placed as below.");

report("S1. typed: C3 on ONE way (3), way phase not stated, the 3-pole device recorded in the way's equipment fields (device, rating with source, revision)",
  baseForm([...fixed, { circuit: "C3", way: 3, phase: "not stated", device: "3P-MCB-1", rating: "25", revision: "SYNTH-REV-A" }], [c3]));
report("S2. typed: C3 on THREE ways, 3, 4 and 5, phases L1, L2, L3 (what the join's own advice asks for)",
  baseForm([...fixed, { circuit: "C3", way: 3, phase: "L1" }, { circuit: "C3", way: 4, phase: "L2" }, { circuit: "C3", way: 5, phase: "L3" }], [c3]));
report("S3. typed: C3 on three ways with a slip, L1, L1, L2",
  baseForm([...fixed, { circuit: "C3", way: 3, phase: "L1" }, { circuit: "C3", way: 4, phase: "L1" }, { circuit: "C3", way: 5, phase: "L2" }], [c3]));
report("S4. typed: C3 on three ways L1, L2, L3, each way carrying a DIFFERENT device, rating and revision (one three-pole device cannot be three)",
  baseForm([...fixed,
    { circuit: "C3", way: 3, phase: "L1", device: "3P-MCB-1", rating: "25", revision: "SYNTH-REV-A" },
    { circuit: "C3", way: 4, phase: "L2", device: "1P-MCB-7", rating: "16", revision: "SYNTH-REV-B" },
    { circuit: "C3", way: 5, phase: "L3", device: "3P-MCB-1", rating: "32", revision: "SYNTH-REV-A" }], [c3]));

report("S9. typed: C3 listed in the load schedule as three-phase but with NO way recorded at all (the circuit simply is not on the board schedule yet)",
  baseForm([...fixed], [c3]));

// the CSV route: each row is a circuit load AND a way (the importer's own words), merged the way the panel merges it
function importCsv(title: string, csv: string) {
  const parsed = parseLoadScheduleCsv(csv, { fileName: "synthetic-schedule.csv", existingLoadSources: [], existingAssignmentCount: 0 });
  if (!parsed.ok) { say(); say(`--- ${title}`); say("  IMPORT REFUSED: " + parsed.problems.join(" | ")); return; }
  const f = createEmptyElectricalForm();
  f.boards = [{ boardId: "DB-1", totalWays: "12", sourceReference: "SYNTHETIC board schedule", phaseBalanceThreshold: op("20", "SYNTHETIC threshold, not a standard"), feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() }];
  f.loads = parsed.loads.map((row) => ({ ...createEmptyElectricalLoad(), ...row }));
  f.assignments = parsed.ways.map((row) => ({ ...createEmptyElectricalAssignment(), ...row }));
  say();
  say(`    (import: ${parsed.loads.length} load rows and ${parsed.ways.length} way rows; "${parsed.sentence.slice(0, 60)}...")`);
  report(title, electricalFormSchema.parse(f));
}
const header = "circuit,board,way,load kw,circuit phase,way phase,device,rating a,rating source,revision";
importCsv("S5. CSV: C3 as THREE rows (ways 3, 4, 5; L1, L2, L3), the 6 kW repeated on each row because every row must carry a load",
  [header, "C1,DB-1,1,9,L1,L1,,,,", "C2,DB-1,2,3,L2,L2,,,,", "C4,DB-1,6,1,L3,L3,,,,", "C3,DB-1,3,6,3-phase,L1,,,,", "C3,DB-1,4,6,3-phase,L2,,,,", "C3,DB-1,5,6,3-phase,L3,,,,"].join("\n"));
importCsv("S6. CSV: C3 as ONE row (way 3), the way phase left blank, the 3-pole device filled in the equipment columns",
  [header, "C1,DB-1,1,9,L1,L1,,,,", "C2,DB-1,2,3,L2,L2,,,,", "C4,DB-1,6,1,L3,L3,,,,", "C3,DB-1,3,6,3-phase,,3P-MCB-1,25,SYNTHETIC TEST TABLE - not a standard,SYNTH-REV-A"].join("\n"));
importCsv("S7. CSV: C3 as three rows with the load on the first row only and 0.001 on the others (a person tries to avoid the repeat)",
  [header, "C1,DB-1,1,9,L1,L1,,,,", "C2,DB-1,2,3,L2,L2,,,,", "C4,DB-1,6,1,L3,L3,,,,", "C3,DB-1,3,6,3-phase,L1,,,,", "C3,DB-1,4,0.001,3-phase,L2,,,,", "C3,DB-1,5,0.001,3-phase,L3,,,,"].join("\n"));
importCsv("S8. CSV: C3 as three rows with the load left blank on the second and third rows (the importer says blank is never zero)",
  [header, "C1,DB-1,1,9,L1,L1,,,,", "C3,DB-1,3,6,3-phase,L1,,,,", "C3,DB-1,4,,3-phase,L2,,,,"].join("\n"));

say();
say("Reading: see the README of this folder for what each scenario shows. The sentences above are the application's own.");
writeFileSync(join(here, "three-pole.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
