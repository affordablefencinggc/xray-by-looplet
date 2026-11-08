// N-14 analysis (2026-11-08), probe 2: does the test handover agree with a plain recount of the same records?
// 400 seeded worksheets (about a quarter built CLEAN on purpose so that "handover complete" is reached and O3 is tested in both directions; the rest random: circuits C1 to C8 in both cases, three test types, requirements with both directions and two units, results with repeated ids, repeated dates and entry orders, units spelled
// differently, results for tests nobody required, instruments with due dates before, on and after the test day, results naming an instrument nobody listed) go through the application's own
// evaluateElectricalForm. The answers are checked against a recount written here from the records alone, straight from the sentences the code's own comment makes: every required test needs a result that
// meets the limit the project supplied, in the limit's unit (never converted), measured with an instrument whose calibration was in date on the test day (the due date itself counts as in date); when a
// circuit and test has several results the latest test date is judged and ties keep the later entry; the handover is complete only with no findings.
//   O1 counts: requiredCount equals the distinct (circuit, test) requirements (exact text); passedCount equals the recount
//   O2 findings: the count of each finding kind equals the recount (duplicate requirement, duplicate result id, duplicate instrument, result for a test nobody required, required test with no result,
//      unit differs from the limit, result fails the limit, unknown instrument, calibration expired at the test)
//   O3 handoverComplete is true exactly when the recount finds nothing
//
//   run from the repository root:  node --experimental-strip-types --no-warnings proof/growth/2026-11-08-n14-analysis/probe/invariants.ts      writes invariants.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  createEmptyElectricalForm, createEmptyElectricalTestInstrument, createEmptyElectricalTestRequirement, createEmptyElectricalTestResult, electricalFormSchema, evaluateElectricalForm,
} from "../../../../src/studio/industries/electrical/electricalForm.ts";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { lines.push(t); console.log(t); };
function rng(seed: number) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const random = rng(20261108);
const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
const int = (lo: number, hi: number) => lo + Math.floor(random() * (hi - lo + 1));
const op = (value: string, source = "SYNTHETIC limit, not a standard") => ({ value, sourceReference: source });

const CIRCUITS = ["C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "c1", "c2"];
const TESTS = ["insulation resistance", "continuity", "earth loop"];
const UNITS = ["MOhm", "Ohm", "Mohm"];
const DATES = ["2026-02-28", "2026-03-01", "2026-09-30", "2026-10-01", "2026-10-02", "2026-12-31", "2028-02-29"];
type Req = { circuit: string; test: string; direction: "at-least" | "at-most"; limit: number; unit: string };
type Res = { id: string; circuit: string; test: string; value: number; unit: string; date: string; instrument: string };
type Ins = { id: string; due: string };

// A worksheet built CLEAN on purpose (about a quarter of the sample): every requirement is distinct and has exactly one judged result that meets the limit in the limit's unit, an instrument in date on the test
// day (the due date itself is used for some, which counts as in date), no duplicates, no extra results, no unlisted instrument. Some tests also carry an EARLIER, failing result (a different unit, an unlisted
// instrument) entered before or after the passing one: only the latest test date is judged, so these must not count. Without these the random sample never reaches "handover complete" and O3 would only be
// tested in one direction.
function cleanSheet(): { reqs: Req[]; instruments: Ins[]; results: Res[] } {
  const pairs: Array<[string, string]> = [];
  for (const c of CIRCUITS) for (const t of TESTS) pairs.push([c, t]);
  for (let i = pairs.length - 1; i > 0; i -= 1) { const j = int(0, i); const keep = pairs[i]!; pairs[i] = pairs[j]!; pairs[j] = keep; }
  const reqs: Req[] = pairs.slice(0, int(1, 6)).map(([circuit, test]) => ({ circuit, test, direction: pick(["at-least", "at-most"] as const), limit: pick([1, 2, 5, 100]), unit: pick(UNITS.slice(0, 2)) }));
  const instruments: Ins[] = ["INS-1", "INS-2"].slice(0, int(1, 2)).map((id) => ({ id, due: "2028-02-29" }));
  const results: Res[] = [];
  reqs.forEach((q, i) => {
    const passValue = q.direction === "at-least" ? q.limit + pick([0, 1, 5]) : Math.max(0, q.limit - pick([0, 0.5, 1]));
    const dateIndex = int(1, DATES.length - 1);
    const passing: Res = { id: "R" + (i + 1), circuit: q.circuit, test: q.test, value: passValue, unit: q.unit, date: DATES[dateIndex]!, instrument: pick(instruments).id };
    const earlier: Res | null = random() < 0.4 ? { id: "E" + (i + 1), circuit: q.circuit, test: q.test, value: q.direction === "at-least" ? q.limit - 0.5 : q.limit + 5, unit: pick(UNITS), date: DATES[int(0, dateIndex - 1)]!, instrument: "INS-9" } : null;
    if (earlier && random() < 0.5) results.push(earlier, passing);
    else { results.push(passing); if (earlier) results.push(earlier); }
  });
  return { reqs, instruments, results };
}

const failures: Record<string, string[]> = { O1: [], O2: [], O3: [] };
const counts: Record<string, number> = {};
let evaluated = 0, refused = 0, complete = 0, cleanBuilt = 0, cleanComplete = 0;
const refusals = new Map<string, number>();
const RUNS = 400;
for (let run = 0; run < RUNS; run += 1) {
  const clean = random() < 0.25 ? cleanSheet() : null;
  const reqs: Req[] = clean ? clean.reqs : Array.from({ length: int(1, 8) }, () => ({ circuit: pick(CIRCUITS), test: pick(TESTS), direction: pick(["at-least", "at-most"] as const), limit: pick([1, 2, 5, 100]), unit: pick(UNITS.slice(0, 2)) }));
  const instruments: Ins[] = clean ? clean.instruments : Array.from({ length: int(1, 3) }, (_, i) => ({ id: pick(["INS-1", "INS-2", "INS-3"]), due: pick(DATES) }));
  const results: Res[] = clean ? clean.results : Array.from({ length: int(0, 14) }, (_, i) => {
    const base = random() < 0.7 ? pick(reqs) : { circuit: pick(CIRCUITS), test: pick(TESTS), unit: pick(UNITS) } as { circuit: string; test: string; unit: string };
    return { id: random() < 0.1 ? "R" + int(1, 3) : "R" + (i + 1), circuit: base.circuit, test: base.test, value: pick([0, 0.5, 1, 1.5, 2, 5, 6, 100, 150]), unit: random() < 0.8 ? base.unit : pick(UNITS), date: pick(DATES), instrument: pick(["INS-1", "INS-2", "INS-3", "INS-9"]) };
  });
  const f = createEmptyElectricalForm();
  f.testRequirements = reqs.map((r) => ({ ...createEmptyElectricalTestRequirement(), circuitId: r.circuit, testType: r.test, direction: r.direction, limit: op(String(r.limit)), unit: r.unit }));
  f.testResults = results.map((r) => ({ ...createEmptyElectricalTestResult(), resultId: r.id, circuitId: r.circuit, testType: r.test, measured: String(r.value), unit: r.unit, testedOn: r.date, testedBy: "Synthetic Tester", instrumentId: r.instrument }));
  f.testInstruments = instruments.map((i) => ({ ...createEmptyElectricalTestInstrument(), instrumentId: i.id, calibrationDueOn: i.due }));
  const r = evaluateElectricalForm(electricalFormSchema.parse(f));
  if (!r.result?.testHandover) { refused += 1; refusals.set(r.error || "no handover section", (refusals.get(r.error || "no handover section") ?? 0) + 1); continue; }
  evaluated += 1;
  if (clean) cleanBuilt += 1;
  const h = r.result.testHandover;

  // the recount
  const requirements = new Map<string, Req>();
  let dupReq = 0;
  for (const q of reqs) { const k = q.circuit + "\u0000" + q.test; if (requirements.has(k)) dupReq += 1; else requirements.set(k, q); }
  const insMap = new Map<string, string>();
  let dupIns = 0;
  for (const i of instruments) { if (insMap.has(i.id)) dupIns += 1; else insMap.set(i.id, i.due); }
  const ids = new Set<string>();
  const latest = new Map<string, Res>();
  let dupRes = 0, unrequired = 0;
  for (const s of results) {
    if (ids.has(s.id)) { dupRes += 1; continue; }
    ids.add(s.id);
    const k = s.circuit + "\u0000" + s.test;
    if (!requirements.has(k)) { unrequired += 1; continue; }
    const cur = latest.get(k);
    if (!cur || s.date >= cur.date) latest.set(k, s);
  }
  let passed = 0, noResult = 0, unitDiff = 0, fails = 0, unknownIns = 0, expired = 0;
  for (const [k, q] of requirements) {
    const s = latest.get(k);
    if (!s) { noResult += 1; continue; }
    let ok = true;
    if (s.unit !== q.unit) { unitDiff += 1; ok = false; }
    else if (!(q.direction === "at-least" ? s.value >= q.limit : s.value <= q.limit)) { fails += 1; ok = false; }
    const due = insMap.get(s.instrument);
    if (due === undefined) { unknownIns += 1; ok = false; }
    else if (due < s.date) { expired += 1; ok = false; }
    if (ok) passed += 1;
  }
  const expected: Record<string, number> = {
    "duplicate-requirement": dupReq, "duplicate-result-id": dupRes, "duplicate-instrument-id": dupIns, "result-for-unrequired-test": unrequired, "required-test-has-no-result": noResult,
    "unit-differs-from-limit": unitDiff, "result-fails-limit": fails, "unknown-instrument": unknownIns, "instrument-calibration-expired-at-test": expired,
  };
  if (h.requiredCount !== requirements.size || h.passedCount !== passed) failures.O1!.push(`run ${run}: required ${h.requiredCount} (recount ${requirements.size}), passed ${h.passedCount} (recount ${passed})`);
  let total = 0;
  for (const [kind, n] of Object.entries(expected)) {
    total += n; counts[kind] = (counts[kind] ?? 0) + n;
    const got = h.issues.filter((i) => i.kind === kind).length;
    if (got !== n) failures.O2!.push(`run ${run}: ${kind} reported ${got}, recount ${n}`);
  }
  if (h.handoverComplete !== (total === 0)) failures.O3!.push(`run ${run}: handoverComplete ${h.handoverComplete}, recount ${total === 0} (${total} findings)`);
  if (total === 0) { complete += 1; if (clean) cleanComplete += 1; }
  if (clean && total !== 0) failures.O3!.push(`run ${run}: a worksheet built clean on purpose was recounted with ${total} findings (the probe's own generator is wrong)`);
}
say("N-14 probe 2: the test handover against a plain recount of the same records (400 seeded worksheets, a quarter of them built clean on purpose)");
say(`${evaluated} worksheets calculated, ${refused} refused or without a handover section${refused ? " (" + [...refusals].map(([e, n]) => `${n} x "${e.slice(0, 90)}"`).join("; ") + ")" : ""}.`);
say("Findings the recount expected over all worksheets: " + Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ") + ".");
say(`Worksheets the recount found complete (no findings): ${complete} of ${evaluated}; ${cleanBuilt} were built clean on purpose and ${cleanComplete} of those were recounted complete (all should be); the rest are random.`);
say();
const names: Record<string, string> = {
  O1: "requiredCount equals the distinct (circuit, test) requirements and passedCount equals the recount",
  O2: "the count of each finding kind equals the recount",
  O3: "handoverComplete is true exactly when the recount finds nothing",
};
for (const key of Object.keys(failures)) say(`${key}  ${names[key]}: ${failures[key]!.length === 0 ? `held in all ${evaluated}` : `FAILED ${failures[key]!.length} times, first: ${failures[key]![0]}`}`);
if (!process.env.N14_MUTANT) writeFileSync(join(here, "invariants.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
