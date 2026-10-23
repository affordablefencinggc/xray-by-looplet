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
