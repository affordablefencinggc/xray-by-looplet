import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateFireForm,
  createEmptyFireForm,
  createEmptyFireHead,
  createEmptyFireHydrant,
  createEmptyFireZone,
  evaluateFireForm,
  fireFormSchema,
  fireReviewFingerprint,
  recordFireReview,
  type FireForm,
} from "./fireForm.ts";
import { fireFingerprint } from "./fireDemand.ts";

const op = (value: string, sourceReference = "Synthetic design brief") => ({ value, sourceReference });
const none = () => ({ value: "", sourceReference: "" });
const zone = (over = {}) => ({ ...createEmptyFireZone(), zoneId: "Z1", area: op("100"), pipeLength: none(), ...over });
const head = (over = {}) => ({ ...createEmptyFireHead(), headId: "H1", zoneId: "Z1", coverage: op("12", "Synthetic head data sheet"), ...over });
const hydrant = (over = {}) => ({ ...createEmptyFireHydrant(), hydrantId: "HY1", zoneId: "Z1", ...over });
const form = (over: Partial<FireForm> = {}): FireForm => ({ ...createEmptyFireForm(), zones: [zone()], heads: [], hydrants: [], ...over });
const manyHeads = (count: number, coverage: string, zoneId = "Z1") => Array.from({ length: count }, (_, index) => head({ headId: `H${zoneId}-${index}`, zoneId, coverage: op(coverage, "Synthetic head data sheet") }));
const row = (result: ReturnType<typeof calculateFireForm>, id = "Z1") => result.fireServices!.zones.find((entry) => entry.zoneId === id)!;

test("an empty worksheet reports nothing at all, not a zero", () => {
  assert.deepEqual(calculateFireForm(createEmptyFireForm()), { fireServices: null, demand: null });
});

test("a zone is covered when its heads add up to at least its area, and equal is covered", () => {
  const exact = calculateFireForm(form({ heads: manyHeads(10, "10") }));
  assert.equal(row(exact).covered, true);
  assert.equal(row(exact).coveredM2, 100);
  assert.deepEqual(exact.fireServices!.issues, []);
  const short = calculateFireForm(form({ heads: manyHeads(9, "10") }));
  assert.equal(row(short).covered, false);
  assert.deepEqual(short.fireServices!.issues, [{ kind: "zone-coverage-below-area", zoneId: "Z1", coveredM2: 90, areaM2: 100 }]);
});

test("a zone with no heads is reported and never treated as covered", () => {
  const result = calculateFireForm(form());
  assert.equal(row(result).covered, false);
  assert.equal(row(result).coveredM2, null);
  assert.deepEqual(result.fireServices!.issues, [{ kind: "zone-has-no-heads", zoneId: "Z1" }]);
});

test("coverage adds in exact hundredths: ten heads of 0.1 m2 cover exactly 1 m2", () => {
  const result = calculateFireForm(form({ zones: [zone({ area: op("1") })], heads: manyHeads(10, "0.1") }));
  assert.equal(row(result).covered, true);
  assert.equal(row(result).coveredM2, 1);
  const third = calculateFireForm(form({ zones: [zone({ area: op("0.3") })], heads: [head({ headId: "A", coverage: op("0.1") }), head({ headId: "B", coverage: op("0.2") })] }));
  assert.equal(row(third).covered, true);
});

test("pipe length is Unknown when not recorded, never zero, and its order length rounds up", () => {
  const blank = calculateFireForm(form({ heads: manyHeads(10, "10") }));
  assert.equal(row(blank).pipeLengthM, null);
  assert.equal(row(blank).pipeOrderLengthM, null);
  const given = calculateFireForm(form({ zones: [zone({ pipeLength: op("10.001", "Synthetic route drawing") })], heads: manyHeads(10, "10") }));
  assert.equal(row(given).pipeLengthM, 10.001);
  assert.equal(row(given).pipeOrderLengthM, 11);
  const whole = calculateFireForm(form({ zones: [zone({ pipeLength: op("10", "Synthetic route drawing") })], heads: manyHeads(10, "10") }));
  assert.equal(row(whole).pipeOrderLengthM, 10);
});

test("heads and hydrants in a zone that is not listed, and repeated ids, are reported and not counted", () => {
  const result = calculateFireForm(form({
    heads: [...manyHeads(10, "10"), head({ headId: "HX", zoneId: "ZZ" }), head({ headId: "H1" }), head({ headId: "H1" })],
    hydrants: [hydrant(), hydrant({ hydrantId: "HY2", zoneId: "ZZ" }), hydrant()],
    zones: [zone(), zone()],
  }));
  const kinds: string[] = result.fireServices!.issues.map((issue) => issue.kind);
  for (const kind of ["head-in-unknown-zone", "hydrant-in-unknown-zone", "duplicate-head-id", "duplicate-hydrant-id", "duplicate-zone-id"]) assert.ok(kinds.includes(kind), kind);
  assert.equal(row(result).hydrantCount, 1);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<FireForm>, RegExp]> = [
    [{ zones: [], heads: [head()] }, /Fire services: enter at least one zone before listing heads or hydrants/],
    [{ zones: [zone({ zoneId: " " })] }, /Zone 1 id: enter the identifier/],
    [{ zones: [zone({ area: op("") })] }, /Zone 1 area: enter the value/],
    [{ zones: [zone({ area: op("0") })] }, /Zone 1 area: enter a value greater than zero/],
    [{ zones: [zone({ area: op("-5") })] }, /Zone 1 area: enter an explicit decimal value/],
    [{ zones: [zone({ area: op("10.005") })] }, /Zone 1 area: enter at most 2 decimal places/],
    [{ zones: [zone({ area: op("100", "") })] }, /Zone 1 area: enter the source reference/],
    [{ zones: [zone({ pipeLength: op("5", "") })] }, /Zone 1 pipe length: enter the source reference/],
    [{ zones: [zone({ pipeLength: op("", "Synthetic") })] }, /Zone 1 pipe length: enter the value for this reference/],
    [{ zones: [zone({ pipeLength: op("1.2345") })] }, /Zone 1 pipe length: enter at most 3 decimal places/],
    [{ heads: [head({ headId: "" })] }, /Head 1 id: enter the identifier/],
    [{ heads: [head({ zoneId: "" })] }, /Head 1 zone: enter the identifier/],
    [{ heads: [head({ coverage: op("") })] }, /Head 1 coverage: enter the value/],
    [{ hydrants: [hydrant({ zoneId: "" })] }, /Hydrant 1 zone: enter the identifier/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateFireForm(form(over)), message);
});

test("blank rows are skipped", () => {
  const result = calculateFireForm(form({ zones: [zone(), createEmptyFireZone()], heads: [...manyHeads(10, "10"), createEmptyFireHead()], hydrants: [createEmptyFireHydrant()] }));
  assert.equal(result.fireServices!.zones.length, 1);
  assert.equal(calculateFireForm(form({ zones: [createEmptyFireZone()], heads: [createEmptyFireHead()], hydrants: [createEmptyFireHydrant()] })).fireServices, null);
});

test("the stored form schema is strict, and the screen helper never throws", () => {
  assert.throws(() => fireFormSchema.parse({ ...createEmptyFireForm(), extra: 1 }));
  assert.throws(() => fireFormSchema.parse({ ...createEmptyFireForm(), zones: [{ ...zone(), area: { value: 100, sourceReference: "x" } }] }));
  const good = evaluateFireForm(form({ heads: manyHeads(10, "10") }));
  assert.equal(good.error, "");
  assert.equal(good.result!.fireServices!.zones[0].covered, true);
  const bad = evaluateFireForm(form({ zones: [zone({ zoneId: "" })] }));
  assert.equal(bad.result, null);
  assert.match(bad.error, /Zone 1 id: enter the identifier/);
});

test("calculating does not change the form it is given", () => {
  const given = form({ heads: manyHeads(10, "10") });
  const snapshot = JSON.stringify(given);
  calculateFireForm(given);
  assert.equal(JSON.stringify(given), snapshot);
});


// H-09: demand from the designer's cited density and area of operation, a stated design basis
// (standard, edition, jurisdiction) kept with the result, and a review bound to the inputs.
const basis = { standard: "QA synthetic sprinkler standard", edition: "Edition 3 (2025)", jurisdiction: "QA synthetic state" };
const demand = (over = {}) => ({ density: op("5", "Synthetic design brief, hazard table"), areaOfOperation: op("72", "Synthetic design brief"), hoseAllowance: op("2", "Synthetic hydrant brief"), availableFlow: op("10", "Synthetic flow test, 2026-10-01"), ...over });
const covered = () => form({ heads: manyHeads(10, "10"), basis, demand: demand() });

test("demand is the cited density over the area of operation plus the hose allowance, kept with its basis", () => {
  const result = calculateFireForm(covered());
  const d = result.demand!;
  assert.deepEqual(d.basis, basis);
  assert.equal(d.sprinklerDemandLpm, 360);
  assert.equal(d.sprinklerDemandLs, 6);
  assert.equal(d.hoseAllowanceLs, 2);
  assert.equal(d.totalDemandLs, 8);
  assert.equal(d.availableFlowLs, 10);
  assert.equal(d.supply, "covers");
  assert.deepEqual(d.issues, []);
  assert.equal(d.review.status, "not-reviewed");
});

test("a supply below the demand is reported, compared exactly", () => {
  const short = calculateFireForm(form({ basis, demand: demand({ availableFlow: op("7.99", "Synthetic flow test") }) })).demand!;
  assert.equal(short.supply, "short");
  assert.deepEqual(short.issues, [{ kind: "supply-below-demand", demandLs: 8, supplyLs: 7.99 }]);
  // 4.1 mm/min over 61.01 m2 is 250.141 L/min, 4.16902 L/s: 4.17 L/s covers it and 4.16 does not.
  const odd = (supply: string) => calculateFireForm(form({ basis, demand: demand({ density: op("4.1"), areaOfOperation: op("61.01"), hoseAllowance: none(), availableFlow: op(supply) }) })).demand!;
  assert.equal(odd("4.17").sprinklerDemandLpm, 250.141);
  assert.equal(odd("4.17").supply, "covers");
  assert.equal(odd("4.16").supply, "short");
  assert.equal(odd("4.17").hoseAllowanceLs, null);
});

test("a missing supply is not stated, a half-entered demand is refused, and no demand reports none", () => {
  const unstated = calculateFireForm(form({ basis, demand: demand({ availableFlow: none() }) })).demand!;
  assert.equal(unstated.supply, "not-stated");
  assert.equal(unstated.availableFlowLs, null);
  assert.equal(evaluateFireForm(form({ basis, demand: demand({ areaOfOperation: none() }) })).error, "Area of operation: enter the value.");
  const noDemand = calculateFireForm(form({ basis })).demand!;
  assert.equal(noDemand.sprinklerDemandLs, null);
  assert.equal(noDemand.supply, "not-stated");
});

test("a calculation with no stated standard, edition and jurisdiction says so", () => {
  const result = calculateFireForm(form({ heads: manyHeads(10, "10"), demand: demand() })).demand!;
  assert.equal(result.basis, null);
  assert.deepEqual(result.issues, [{ kind: "basis-not-stated" }]);
  const partial = calculateFireForm(form({ basis: { ...basis, edition: "" }, demand: demand() })).demand!;
  assert.equal(partial.basis, null);
  assert.deepEqual(partial.issues, [{ kind: "basis-not-stated" }]);
});

test("a review is bound to the inputs and the basis: any later change puts it out of date", () => {
  const reviewed = recordFireReview(covered(), "QA Reviewer (typed, not verified)", "2026-10-28");
  assert.equal(reviewed.review!.fingerprint, fireReviewFingerprint(covered()));
  const ok = calculateFireForm(reviewed).demand!;
  assert.deepEqual(ok.review, { status: "reviewed", reviewer: "QA Reviewer (typed, not verified)", reviewedAt: "2026-10-28" });
  assert.deepEqual(ok.issues, []);
  const newEdition = calculateFireForm({ ...reviewed, basis: { ...basis, edition: "Edition 4 (2027)" } }).demand!;
  assert.equal(newEdition.review.status, "review-out-of-date");
  assert.deepEqual(newEdition.issues, [{ kind: "review-out-of-date", reviewer: "QA Reviewer (typed, not verified)", reviewedAt: "2026-10-28" }]);
  const newHead = calculateFireForm({ ...reviewed, heads: [...reviewed.heads.slice(1), head({ headId: "H-new", coverage: op("10.01", "Synthetic head data sheet") })] }).demand!;
  assert.equal(newHead.review.status, "review-out-of-date");
  assert.equal(calculateFireForm({ ...reviewed, basis: { ...basis } }).demand!.review.status, "reviewed");
});

test("H-09: a review needs figures: a basis alone cannot be reviewed, and a stored review of no figures never reads reviewed", () => {
  // Codex A review 2026-10-29, finding 3: a complete basis alone let a review be recorded with no schedule and no demand.
  const basisOnly: FireForm = { ...createEmptyFireForm(), basis };
  assert.throws(() => recordFireReview(basisOnly, "QA Reviewer", "2026-10-29"), /Enter the figures before recording a review/);
  assert.throws(() => fireReviewFingerprint(basisOnly), /Enter the figures before recording a review/);
  // A review stored against that empty calculation (as the earlier code allowed) is not reported as reviewed.
  const stored: FireForm = { ...basisOnly, review: { reviewer: "QA Reviewer", reviewedAt: "2026-10-29", fingerprint: fireFingerprint({ schedule: null, basis, demand: null }) } };
  const d = calculateFireForm(stored).demand!;
  assert.equal(d.totalDemandLs, null);
  assert.equal(d.review.status, "not-reviewed");
  assert.deepEqual(d.issues, []);
  // A coverage schedule is figures: it can be reviewed, and so can a demand on its own.
  const scheduleOnly = form({ heads: manyHeads(10, "10"), basis });
  assert.equal(calculateFireForm(recordFireReview(scheduleOnly, "QA Reviewer", "2026-10-29")).demand!.review.status, "reviewed");
  const demandOnly: FireForm = { ...createEmptyFireForm(), basis, demand: demand() };
  assert.equal(calculateFireForm(recordFireReview(demandOnly, "QA Reviewer", "2026-10-29")).demand!.review.status, "reviewed");
});

test("a review needs a stated basis and a reviewer name, and an old draft without the new fields still opens", () => {
  assert.throws(() => recordFireReview(form({ heads: manyHeads(10, "10"), demand: demand() }), "QA Reviewer", "2026-10-28"), /standard, edition and jurisdiction/);
  assert.throws(() => recordFireReview(covered(), "  ", "2026-10-28"), /reviewer/);
  const old = { zones: [zone()], heads: manyHeads(10, "10"), hydrants: [], calculated: true };
  assert.equal(fireFormSchema.safeParse(old).success, true);
  assert.equal(calculateFireForm(old).demand!.basis, null);
});

// Q-09: every compliance claim must identify its published criteria. The service worksheets
// (HVAC, plumbing, fire, structural) make none: every compliance, certification or conformance
// word in their source is negated ("Nothing here ... certifies", "not a compliance statement") or
// sits in an exclusions list. The one place a standard is named is the fire design basis, which
// counts only with its edition and jurisdiction (tested above).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
test("Q-09: no service worksheet claims compliance, certification or conformance", () => {
  const root = join(import.meta.dirname, "..");
  const claim = /\b(compl(?:y|ies|iant|iance)|certif(?:y|ies|ied|ication|icate)|conform(?:s|ance)?|meets the requirements|approved for)\b/gi;
  const negation = /\b(no|not|nothing|never|nor|without|neither|excluded|exclusions)\b/i;
  const offenders: string[] = [];
  let scanned = 0;
  for (const folder of ["hvac", "plumbing", "fire", "structural"]) for (const name of readdirSync(join(root, folder))) {
    if (!/\.(ts|tsx)$/.test(name) || /\.test\.ts$/.test(name)) continue;
    scanned += 1;
    // A comment that runs over several lines is read as one sentence.
    const text = readFileSync(join(root, folder, name), "utf8").replace(/\r?\n\s*(\*|\/\/)\s?/g, " ");
    for (const match of text.matchAll(claim)) {
      const before = text.slice(0, match.index);
      const listStart = before.lastIndexOf("exclusions");
      const inExclusions = listStart >= 0 && !text.slice(listStart, match.index).includes("]");
      const start = Math.max(...[".", "\n", "\""].map(mark => before.lastIndexOf(mark))) + 1;
      const ends = [".", "\n", "\""].map(mark => text.indexOf(mark, match.index)).filter(index => index >= 0);
      const sentence = text.slice(start, Math.min(...ends)).trim();
      if (!inExclusions && !negation.test(sentence)) offenders.push(`${folder}/${name}: ${sentence}`);
    }
  }
  assert.ok(scanned > 40, `expected to scan the service worksheet sources, scanned ${scanned}`);
  assert.deepEqual(offenders, [], "a service worksheet states a compliance claim without its published criteria");
});
