import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionClaim,
  createEmptyConstructionClaimItem,
  createEmptyConstructionClaimLine,
  createEmptyConstructionForm,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";
import { EMPTY_PROJECT_RECORDS, type IndustryProjectRecords, type ProjectTakeoff } from "../projectRecords.ts";
import { industryProjectTakeoffFrom, takeoffSourceReady } from "../projectTakeoff.ts";
import { createDefaultJob } from "../../domain.ts";

const item = (over = {}) => ({ ...createEmptyConstructionClaimItem(), itemCode: "PIPE", unit: "m", contractQty: "100", rate: "12.50", ...over });
const claim = (over = {}) => ({ ...createEmptyConstructionClaim(), claimNumber: "1", periodEnd: "2026-09-30", ...over });
const cline = (over = {}) => ({ ...createEmptyConstructionClaimLine(), claimNumber: "1", itemCode: "PIPE", cumulativeQty: "40", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({
  ...createEmptyConstructionForm(), claimItems: [item(), item({ itemCode: "CONC", unit: "m3", contractQty: "10.5", rate: "300.10" })],
  claims: [claim(), claim({ claimNumber: "2", periodEnd: "2026-10-31" })],
  claimLines: [cline(), cline({ itemCode: "CONC", cumulativeQty: "5" }), cline({ claimNumber: "2", cumulativeQty: "70" })], ...over,
});
const rowOf = (result: ReturnType<typeof calculateConstructionForm>, claimIndex: number, code: string) => result.progressClaims!.claims[claimIndex].rows.find((entry) => entry.itemCode === code)!;

test("a claim is the difference of cumulative amounts, in exact whole cents from rates typed in currency units", () => {
  const result = calculateConstructionForm(form());
  assert.equal(rowOf(result, 0, "PIPE").cumulativeMinor, 50000);
  assert.equal(rowOf(result, 0, "CONC").cumulativeMinor, 150050);
  assert.equal(result.progressClaims!.claims[0].thisClaimMinor, 200050);
  assert.equal(rowOf(result, 1, "PIPE").thisClaimMinor, 37500);
  assert.equal(rowOf(result, 1, "PIPE").thisClaimQty, 30);
  assert.equal(rowOf(result, 1, "PIPE").percentComplete, 70);
  assert.equal(result.rfiRegister, null);
});

test("an item left out of a later claim is carried at its previous figure and flagged, never treated as zero", () => {
  const result = calculateConstructionForm(form());
  assert.equal(rowOf(result, 1, "CONC").cumulativeQty, 5);
  assert.equal(rowOf(result, 1, "CONC").thisClaimMinor, 0);
  assert.deepEqual(result.progressClaims!.issues, [{ kind: "item-not-restated", claimNumber: 2, itemCode: "CONC" }]);
});

test("rates of 0.29 and 0.01 are read exactly and a half cent rounds up once per item", () => {
  const exact = calculateConstructionForm(form({ claimItems: [item({ rate: "0.29" })], claims: [claim()], claimLines: [cline({ cumulativeQty: "100" })] }));
  assert.equal(rowOf(exact, 0, "PIPE").cumulativeMinor, 2900);
  const half = calculateConstructionForm(form({ claimItems: [item({ rate: "0.01" })], claims: [claim()], claimLines: [cline({ cumulativeQty: "0.5" })] }));
  assert.equal(rowOf(half, 0, "PIPE").cumulativeMinor, 1);
});

test("a rate with one decimal or none is read as cents correctly: 12.5 is 12.50, not 12.05", () => {
  const one = calculateConstructionForm(form({ claimItems: [item({ rate: "12.5" })], claims: [claim()], claimLines: [cline({ cumulativeQty: "10" })] }));
  assert.equal(rowOf(one, 0, "PIPE").cumulativeMinor, 12500);
  const none = calculateConstructionForm(form({ claimItems: [item({ rate: "12" })], claims: [claim()], claimLines: [cline({ cumulativeQty: "10" })] }));
  assert.equal(rowOf(none, 0, "PIPE").cumulativeMinor, 12000);
  const fraction = calculateConstructionForm(form({ claimItems: [item({ rate: "0.5" })], claims: [claim()], claimLines: [cline({ cumulativeQty: "10" })] }));
  assert.equal(rowOf(fraction, 0, "PIPE").cumulativeMinor, 500);
});

test("claiming more than the contract or less than before is shown and reported, not capped or hidden", () => {
  const over = calculateConstructionForm(form({ claimLines: [cline({ cumulativeQty: "120" })], claims: [claim()] }));
  assert.equal(rowOf(over, 0, "PIPE").cumulativeQty, 120);
  assert.ok(over.progressClaims!.issues.some((issue) => issue.kind === "claimed-more-than-contract"));
  const less = calculateConstructionForm(form({ claimLines: [cline({ cumulativeQty: "40" }), cline({ claimNumber: "2", cumulativeQty: "30" })] }));
  assert.equal(rowOf(less, 1, "PIPE").thisClaimMinor, -12500);
  assert.ok(less.progressClaims!.issues.some((issue) => issue.kind === "claimed-less-than-before"));
});

test("a period that does not move on, an unknown item and a repeated line are reported", () => {
  const result = calculateConstructionForm(form({
    claims: [claim(), claim({ claimNumber: "2", periodEnd: "2026-09-30" })],
    claimLines: [cline(), cline({ cumulativeQty: "41" }), cline({ itemCode: "GHOST", cumulativeQty: "1" })],
  }));
  const kinds: string[] = result.progressClaims!.issues.map((issue) => issue.kind);
  for (const kind of ["period-not-after-previous", "line-for-unknown-item", "item-listed-twice-in-claim"]) assert.ok(kinds.includes(kind), kind);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ claimItems: [] }, /Progress claims: enter at least one contract item before listing claims/],
    [{ claims: [], claimLines: [] }, /Progress claims: enter at least one claim/],
    [{ claimItems: [item(), item()] }, /Contract item 2: PIPE is listed more than once/],
    [{ claimItems: [item({ rate: "" })] }, /Contract item 1 rate: enter the rate/],
    [{ claimItems: [item({ rate: "12.505" })] }, /Contract item 1 rate: enter an amount with at most 2 decimal places, like 12.50/],
    [{ claimItems: [item({ rate: "0" })] }, /Contract item 1 rate: enter a value greater than zero/],
    [{ claimItems: [item({ rate: "$12" })] }, /Contract item 1 rate: enter an amount with at most 2 decimal places/],
    [{ claimItems: [item({ contractQty: "0" })] }, /Contract item 1 contract quantity: enter a value greater than zero/],
    [{ claimItems: [item({ unit: " " })] }, /Contract item 1 unit: enter the identifier/],
    [{ claims: [claim(), claim()], claimLines: [cline()] }, /Claim 2: claim 1 is listed more than once/],
    [{ claims: [claim({ claimNumber: "0" })], claimLines: [] }, /Claim 1 number: enter a number greater than zero/],
    [{ claims: [claim({ claimNumber: "" })], claimLines: [] }, /Claim 1 number: enter the revision number/],
    [{ claims: [claim({ periodEnd: "2026-02-30" })], claimLines: [] }, /Claim 1 period end: that is not a real calendar date/],
    [{ claimLines: [cline({ claimNumber: "9" })] }, /Claim line 1 claim: 9 is not in the list of claims/],
    [{ claimLines: [cline({ cumulativeQty: "" })] }, /Claim line 1 cumulative quantity: enter the value \(0 if none\)/],
    [{ claimLines: [cline({ cumulativeQty: "1.2345" })] }, /Claim line 1 cumulative quantity: enter at most 3 decimal places/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank rows are skipped and an older saved draft without claim fields still opens", () => {
  const blank = { ...createEmptyConstructionForm(), claimItems: [createEmptyConstructionClaimItem()], claims: [createEmptyConstructionClaim()], claimLines: [createEmptyConstructionClaimLine()] };
  assert.equal(calculateConstructionForm(blank).progressClaims, null);
  const { claimItems, claims, claimLines, ...older } = createEmptyConstructionForm();
  void claimItems; void claims; void claimLines;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.claimItems, parsed.claims, parsed.claimLines], [[], [], []]);
});

test("each progress claim issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-item-code", itemCode: "PIPE" }), "Contract item PIPE is listed more than once. Only the first entry is used.");
  assert.equal(constructionIssueSentence({ kind: "claims-not-in-order", claimNumber: 3 }), "Claim 3 is not in its place: claims should be entered as 1, 2, 3 in order.");
  assert.equal(constructionIssueSentence({ kind: "period-not-after-previous", claimNumber: 2 }), "Claim 2 ends on or before the previous claim's period end.");
  assert.equal(constructionIssueSentence({ kind: "line-for-unknown-item", claimNumber: 1, itemCode: "GHOST" }), "Claim 1 has a line for item GHOST, which is not in the contract items. It is not counted.");
  assert.equal(constructionIssueSentence({ kind: "item-listed-twice-in-claim", claimNumber: 1, itemCode: "PIPE" }), "Claim 1 lists item PIPE more than once. Only the first line is counted.");
  assert.equal(constructionIssueSentence({ kind: "claimed-less-than-before", claimNumber: 2, itemCode: "PIPE" }), "Claim 2 states less complete for item PIPE than the claim before it. The fall is shown as a negative amount.");
  assert.equal(constructionIssueSentence({ kind: "claimed-more-than-contract", claimNumber: 1, itemCode: "PIPE" }), "Claim 1 states more complete for item PIPE than the contract quantity. It is shown, not capped.");
  assert.equal(constructionIssueSentence({ kind: "item-not-restated", claimNumber: 2, itemCode: "CONC" }), "Claim 2 does not restate item CONC. It is carried at the previous claim's figure, not treated as zero.");
});

// F-13: a contract item linked to a takeoff item in the project is reconciled with what that item measures now.
const takeoff = (over: Partial<ProjectTakeoff> = {}): ProjectTakeoff => ({
  documentId: "doc-1", documentName: "Synthetic-site.svg", unavailableReason: null,
  items: [{ itemId: "tk-pipe", name: "Pipe installed", unit: "m", measuredQty: 62.5, countedMeasurements: 3, notCounted: 0 }], ...over,
});
const withTakeoff = (over: Partial<ProjectTakeoff> = {}): IndustryProjectRecords => ({ ...EMPTY_PROJECT_RECORDS, takeoff: takeoff(over) });
const pipeMeasured = (measuredQty: number, countedMeasurements = 3, notCounted = 0) => ({ items: [{ itemId: "tk-pipe", name: "Pipe installed", unit: "m" as const, measuredQty, countedMeasurements, notCounted }] });
const linked = (over: Partial<ConstructionForm> = {}) => form({ claimItems: [item({ takeoffItemId: "tk-pipe" }), item({ itemCode: "CONC", unit: "m3", contractQty: "10.5", rate: "300.10" })], ...over });
const issueKinds = (result: ReturnType<typeof calculateConstructionForm>): string[] => result.progressClaims!.issues.map((issue) => issue.kind);

test("F-13: the latest claim's cumulative quantity is checked against the linked takeoff item's measured quantity", () => {
  const result = calculateConstructionForm(linked(), withTakeoff());
  assert.deepEqual(result.progressClaims!.measured, [{
    itemCode: "PIPE", takeoffItemId: "tk-pipe", takeoffName: "Pipe installed", unit: "m", measuredQty: 62.5,
    countedMeasurements: 3, notCounted: 0, claimNumber: 2, claimedQty: 70, documentName: "Synthetic-site.svg",
  }]);
  const over = result.progressClaims!.issues.find((issue) => issue.kind === "claimed-more-than-measured");
  assert.deepEqual(over, { kind: "claimed-more-than-measured", claimNumber: 2, itemCode: "PIPE", claimedQty: 70, measuredQty: 62.5, unit: "m", takeoffName: "Pipe installed" });
  assert.equal(constructionIssueSentence(over!), "Claim 2 claims 70 m of item PIPE to date, more than the 62.5 m measured for takeoff item Pipe installed in the project's takeoff.");
  // The arithmetic of the claim itself is unchanged by the link.
  assert.equal(rowOf(result, 1, "PIPE").cumulativeMinor, 87500);
});

test("F-13: a claim within the measured quantity raises nothing, and only the latest claim is compared", () => {
  const within = calculateConstructionForm(linked(), withTakeoff(pipeMeasured(70)));
  assert.deepEqual(issueKinds(within), ["item-not-restated"]);
  // Claim 1 (40 m) is under 50 m and claim 2 (70 m) is over it: the report names claim 2 only.
  const fifty = calculateConstructionForm(linked(), withTakeoff(pipeMeasured(50, 2)));
  assert.deepEqual(fifty.progressClaims!.issues.filter((issue) => issue.kind === "claimed-more-than-measured").map((issue) => "claimNumber" in issue ? issue.claimNumber : null), [2]);
});

test("F-13: the measured quantity is compared in thousandths, so float noise is not an over-claim", () => {
  const noisy = calculateConstructionForm(linked(), withTakeoff(pipeMeasured(69.99960000001)));
  assert.ok(!issueKinds(noisy).includes("claimed-more-than-measured"));
  assert.equal(noisy.progressClaims!.measured[0].measuredQty, 70);
  const under = calculateConstructionForm(linked(), withTakeoff(pipeMeasured(69.9994)));
  assert.ok(issueKinds(under).includes("claimed-more-than-measured"));
});

test("F-13: measured evidence that cannot be counted, a missing takeoff item and a unit mismatch are each reported, never compared", () => {
  const reason = "Open and verify the active source drawing before its measurements count.";
  const unavailable = calculateConstructionForm(linked(), withTakeoff({ unavailableReason: reason }));
  assert.deepEqual(unavailable.progressClaims!.issues.find((issue) => issue.kind === "measured-evidence-unavailable"), { kind: "measured-evidence-unavailable", itemCode: "PIPE", reason });
  assert.ok(!issueKinds(unavailable).includes("claimed-more-than-measured"));
  assert.deepEqual(unavailable.progressClaims!.measured, []);
  const missing = calculateConstructionForm(linked(), withTakeoff({ items: [] }));
  assert.deepEqual(missing.progressClaims!.issues.find((issue) => issue.kind === "takeoff-item-missing"), { kind: "takeoff-item-missing", itemCode: "PIPE", takeoffItemId: "tk-pipe" });
  assert.ok(issueKinds(calculateConstructionForm(linked())).includes("takeoff-item-missing"));
  const unit = calculateConstructionForm(linked({ claimItems: [item({ takeoffItemId: "tk-pipe", unit: "ea" })] }), withTakeoff());
  assert.deepEqual(unit.progressClaims!.issues.find((issue) => issue.kind === "unit-differs-from-takeoff"), { kind: "unit-differs-from-takeoff", itemCode: "PIPE", unit: "ea", takeoffUnit: "m", takeoffName: "Pipe installed" });
  assert.ok(!issueKinds(unit).includes("claimed-more-than-measured"));
  for (const issue of [...unavailable.progressClaims!.issues, ...missing.progressClaims!.issues, ...unit.progressClaims!.issues]) {
    assert.doesNotMatch(constructionIssueSentence(issue), /kind:|undefined|NaN/);
  }
  assert.equal(constructionIssueSentence({ kind: "takeoff-item-missing", itemCode: "PIPE", takeoffItemId: "tk-pipe" }), "Contract item PIPE was linked to a takeoff item that is no longer in the project, so its claims are not checked against a measurement.");
  assert.equal(constructionIssueSentence({ kind: "unit-differs-from-takeoff", itemCode: "PIPE", unit: "ea", takeoffUnit: "m", takeoffName: "Pipe installed" }), "Contract item PIPE is in ea but takeoff item Pipe installed measures in m, so they are not compared and nothing is converted.");
  assert.equal(constructionIssueSentence({ kind: "measured-evidence-unavailable", itemCode: "PIPE", reason }), `Contract item PIPE cannot be checked against the project's takeoff: ${reason}`);
});

test("F-13: measurements of the linked item that are not counted yet are said, because the measured figure leaves them out", () => {
  const result = calculateConstructionForm(linked(), withTakeoff(pipeMeasured(80, 3, 2)));
  const note = result.progressClaims!.issues.find((issue) => issue.kind === "measurements-not-counted");
  assert.deepEqual(note, { kind: "measurements-not-counted", itemCode: "PIPE", takeoffName: "Pipe installed", count: 2 });
  assert.equal(constructionIssueSentence(note!), "Takeoff item Pipe installed has 2 measurements that are not counted yet, so the measured figure for contract item PIPE leaves them out.");
});

test("F-13: an older draft without takeoff links opens unlinked and an unlinked item is never compared", () => {
  const { takeoffItemId, ...older } = createEmptyConstructionClaimItem();
  void takeoffItemId;
  const parsed = constructionFormSchema.parse({ ...createEmptyConstructionForm(), claimItems: [older] });
  assert.equal(parsed.claimItems[0].takeoffItemId, "");
  const unlinked = calculateConstructionForm(form(), withTakeoff());
  assert.deepEqual(unlinked.progressClaims!.measured, []);
  assert.deepEqual(issueKinds(unlinked), ["item-not-restated"]);
});

test("F-13: the project's takeoff is read as the Takeoff screen counts it, and a sample or unverified drawing counts nothing", () => {
  const sampleJob = { ...createDefaultJob("2026-10-29T00:00:00.000Z"), takeoffItems: [{ id: "tk-pipe", name: "Pipe installed", kind: "length" as const, wastePercent: 0, note: "" }] };
  const sample = industryProjectTakeoffFrom(sampleJob, false);
  assert.equal(sample.unavailableReason, "The active drawing is a sample; its illustrative measurements are not counted.");
  assert.deepEqual(sample.items, [{ itemId: "tk-pipe", name: "Pipe installed", unit: "m", measuredQty: 0, countedMeasurements: 0, notCounted: 0 }]);
  const sha = "a".repeat(64);
  const imported = { ...sampleJob, activeDocumentId: "doc-1", documents: [...sampleJob.documents, { ...sampleJob.documents[0], id: "doc-1", source: "web" as const, sha256: sha, name: "Synthetic-site.svg" }] };
  assert.equal(industryProjectTakeoffFrom(imported, false).unavailableReason, "Open and verify the active source drawing before its measurements count.");
  assert.equal(industryProjectTakeoffFrom(imported, true).unavailableReason, null);
  assert.equal(industryProjectTakeoffFrom(imported, true).documentName, "Synthetic-site.svg");
  const ready = { persistenceHydrated: true, job: imported, activePlanProjectId: imported.id, activePlanBinary: { documentId: "doc-1", sha256: sha }, assetReadiness: { document: { state: "ready" } } };
  assert.equal(takeoffSourceReady(ready), true);
  assert.equal(takeoffSourceReady({ ...ready, activePlanBinary: { documentId: "doc-1", sha256: "b".repeat(64) } }), false, "another file's bytes are open");
  assert.equal(takeoffSourceReady({ ...ready, activePlanProjectId: "another-project" }), false);
  assert.equal(takeoffSourceReady({ ...ready, assetReadiness: { document: { state: "loading" } } }), false);
  assert.equal(takeoffSourceReady({ ...ready, job: sampleJob }), false, "a sample drawing is never ready");
});
