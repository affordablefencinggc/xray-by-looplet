// N-14 analysis (2026-11-08), probe 1: what does the test handover actually tie a test result to?
// The register row says: "Test results link to installed circuit and equipment revision." and, as its own remaining boundary, "typed test results still link by circuit text rather than to an installed
// equipment record and its revision". This probe puts the same small synthetic worksheet through the application's own functions (evaluateElectricalForm for the handover check, buildElectricalSummary and
// the CSV, JSON and print-page writers for the handover documents) and asks the questions the sentence raises: does a requirement or a result have to name a circuit that exists on the worksheet; does the
// handover look at circuits that have no required test; what decides between two results for one test; what happens when the equipment revision on the circuit's way changes after the test; and do the
// exported handover documents carry the test results at all. Synthetic figures only; no standard value is used (the limit is a typed number and its source is labelled not a standard).
//
//   run from the repository root:  node --experimental-strip-types --no-warnings proof/growth/2026-11-08-n14-analysis/probe/handover-semantics.ts      writes handover-semantics.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createEmptyElectricalAssignment, createEmptyElectricalForm, createEmptyElectricalLoad, createEmptyElectricalTestInstrument, createEmptyElectricalTestRequirement, createEmptyElectricalTestResult,
  electricalFormSchema, evaluateElectricalForm, type ElectricalForm,
} from "../../../../src/studio/industries/electrical/electricalForm.ts";
import { electricalIssueSentence } from "../../../../src/studio/industries/electrical/electricalIssueText.ts";
import { buildElectricalSummary, electricalSummaryCsv, electricalSummaryHtml, electricalSummaryJson } from "../../../../src/studio/industries/electrical/electricalSummary.ts";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const op = (value: string, source = "SYNTHETIC probe figure") => ({ value, sourceReference: source });
const blank = () => ({ value: "", sourceReference: "" });
const OHM = String.fromCharCode(0x03a9);

type Req = { circuit: string; test: string; direction?: "at-least" | "at-most"; limit?: string; unit?: string };
type Res = { id: string; circuit: string; test: string; value: string; unit?: string; date: string; by?: string; instrument?: string };
type Ins = { id: string; due: string };

function form(opts: { circuits?: string[]; revision?: string; reqs: Req[]; results: Res[]; instruments: Ins[] }): ElectricalForm {
  const f = createEmptyElectricalForm();
  const circuits = opts.circuits ?? ["C1", "C2", "C3", "C4"];
  f.boards = [{ boardId: "DB-1", totalWays: "12", sourceReference: "SYNTHETIC board schedule", phaseBalanceThreshold: blank(), feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() }];
  f.loads = circuits.map((circuitId) => ({ ...createEmptyElectricalLoad(), circuitId, boardId: "DB-1", phase: "L1" as const, connectedKw: op("1", "SYNTHETIC load schedule") }));
  f.assignments = circuits.map((circuitId, index) => ({ ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId, wayNumber: String(index + 1), phase: "L1" as const, deviceId: "CB-" + (index + 1), equipmentRatingA: op("16", "SYNTHETIC TEST TABLE - not a standard"), equipmentRevision: opts.revision ?? "REV-A", sourceReference: "SYNTHETIC way row" }));
  f.testRequirements = opts.reqs.map((r) => ({ ...createEmptyElectricalTestRequirement(), circuitId: r.circuit, testType: r.test, direction: r.direction ?? "at-least", limit: op(r.limit ?? "1", "SYNTHETIC limit, not a standard"), unit: r.unit ?? "MOhm" }));
  f.testResults = opts.results.map((r) => ({ ...createEmptyElectricalTestResult(), resultId: r.id, circuitId: r.circuit, testType: r.test, measured: r.value, unit: r.unit ?? "MOhm", testedOn: r.date, testedBy: r.by ?? "Synthetic Tester", instrumentId: r.instrument ?? "INS-1" }));
  f.testInstruments = opts.instruments.map((i) => ({ ...createEmptyElectricalTestInstrument(), instrumentId: i.id, calibrationDueOn: i.due }));
  return electricalFormSchema.parse(f);
}
function report(title: string, f: ElectricalForm) {
  say();
  say(`--- ${title}`);
  const r = evaluateElectricalForm(f);
  if (!r.result) { say(`  NO RESULT: ${r.error}`); return null; }
  const h = r.result.testHandover;
  if (!h) { say("  no handover section"); return r.result; }
  say(`  handover: complete=${h.handoverComplete}; ${h.passedCount} of ${h.requiredCount} required tests passed`);
  for (const issue of h.issues) say(`    finding: ${electricalIssueSentence(issue as never)}`);
  return r.result;
}
const ins: Ins[] = [{ id: "INS-1", due: "2026-12-31" }];
const pass: Res = { id: "R1", circuit: "C1", test: "insulation resistance", value: "2.5", date: "2026-10-01" };

say("N-14 probe 1: what the test handover ties a result to, on the application's own functions");
say("Fixture: board DB-1 with circuits C1 to C4 on ways 1 to 4 (device CB-n, 16 A with a not-a-standard source, equipment revision REV-A); a typed requirement is 'insulation resistance at least 1 MOhm' (limit and source synthetic).");

report("H1. one required test, for C1, passed: C2, C3 and C4 have no required test",
  form({ reqs: [{ circuit: "C1", test: "insulation resistance" }], results: [pass], instruments: ins }));
report("H2. the requirement AND the result name a circuit that exists nowhere on the worksheet (ZZ-99)",
  form({ reqs: [{ circuit: "ZZ-99", test: "insulation resistance" }], results: [{ ...pass, circuit: "ZZ-99" }], instruments: ins }));
report("H3. the result names c1 in lower case; the requirement says C1",
  form({ reqs: [{ circuit: "C1", test: "insulation resistance" }], results: [{ ...pass, circuit: "c1" }], instruments: ins }));
report("H4a. two results for one test on the SAME day: a failing 0.4 first, a passing 2.5 second (the retest)",
  form({ reqs: [{ circuit: "C1", test: "insulation resistance" }], results: [{ ...pass, id: "R1", value: "0.4" }, { ...pass, id: "R2", value: "2.5" }], instruments: ins }));
report("H4b. the same two results in the other order: passing 2.5 first, failing 0.4 second",
  form({ reqs: [{ circuit: "C1", test: "insulation resistance" }], results: [{ ...pass, id: "R2", value: "2.5" }, { ...pass, id: "R1", value: "0.4" }], instruments: ins }));
report("H4c. a failing result on 2026-10-05 entered BEFORE a passing result dated 2026-10-01 (the later date is judged)",
  form({ reqs: [{ circuit: "C1", test: "insulation resistance" }], results: [{ ...pass, id: "R1", value: "0.4", date: "2026-10-05" }, { ...pass, id: "R2", value: "2.5", date: "2026-10-01" }], instruments: ins }));
report("H5a. instrument calibration due on the test day (in date)",
  form({ reqs: [{ circuit: "C1", test: "insulation resistance" }], results: [pass], instruments: [{ id: "INS-1", due: "2026-10-01" }] }));
report("H5b. instrument calibration due the day BEFORE the test",
  form({ reqs: [{ circuit: "C1", test: "insulation resistance" }], results: [pass], instruments: [{ id: "INS-1", due: "2026-09-30" }] }));
report("H5c. the result names an instrument that is not listed",
  form({ reqs: [{ circuit: "C1", test: "insulation resistance" }], results: [{ ...pass, instrument: "INS-9" }], instruments: ins }));
report("H6a. the unit is written Mohm where the limit says MOhm",
  form({ reqs: [{ circuit: "C1", test: "insulation resistance" }], results: [{ ...pass, unit: "Mohm" }], instruments: ins }));
report(`H6b. the unit is written M${OHM.length ? "(Greek capital omega)" : ""} where the limit says MOhm (never converted)`,
  form({ reqs: [{ circuit: "C1", test: "insulation resistance" }], results: [{ ...pass, unit: "M" + OHM }], instruments: ins }));
report("H7. the equipment revision on C1's way is changed from REV-A to REV-B AFTER the result was recorded (the result carries no revision)",
  form({ revision: "REV-B", reqs: [{ circuit: "C1", test: "insulation resistance" }], results: [pass], instruments: ins }));

// the exported handover documents
say();
say("--- H8. the handover documents (the print page, CSV and JSON the Electrical summary box offers) for the worksheet of H1");
{
  const f = form({ reqs: [{ circuit: "C1", test: "insulation resistance" }], results: [{ ...pass, by: "Synthetic Tester" }], instruments: ins });
  const r = evaluateElectricalForm(f);
  const summary = buildElectricalSummary({ jobName: "Synthetic", date: "2026-11-08", generatedAt: "2026-11-08T00:00:00.000Z", draftRevision: 1, form: f, result: r.result! });
  const texts: Record<string, string> = { csv: electricalSummaryCsv(summary), json: electricalSummaryJson(summary), html: electricalSummaryHtml(summary) };
  const needles = ["insulation", "R1", "Synthetic Tester", "INS-1", "2.5", "MOhm", "handover", "calibration", "REV-A"];
  for (const [name, text] of Object.entries(texts)) {
    say(`  ${name.padEnd(5)} ${text.length} characters; mentions: ` + needles.map((n) => `${n} x${(text.split(n).length - 1)}`).join(", "));
  }
  say("  (REV-A is the way's equipment revision, which the summary does carry; the test requirement, the result, its tester, the instrument and the word calibration appear in none of the three.)");
}
say();
say("Reading: see the README of this folder for what each scenario shows. The sentences above are the application's own.");
writeFileSync(join(here, "handover-semantics.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
