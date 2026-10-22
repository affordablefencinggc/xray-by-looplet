import assert from "node:assert/strict";
import test from "node:test";
import { summariseProgressClaims } from "./progressClaims.ts";

const items = () => [{ itemCode: "FRAME", unit: "m2", contractQty: 100, rateMinor: 8500 }, { itemCode: "LINING", unit: "m2", contractQty: 200, rateMinor: 3000 }];
const claim = (claimNumber: number, periodEnd: string, lines: Array<[string, number]>) => ({ claimNumber, periodEnd, lines: lines.map(([itemCode, cumulativeQty]) => ({ itemCode, cumulativeQty })) });
const input = (claims: unknown[], over: unknown = items()) => ({ items: over, claims });
const row = (result: ReturnType<typeof summariseProgressClaims>, n: number, code: string) => result.claims[n].rows.find((entry) => entry.itemCode === code)!;

test("cumulative quantities become per-claim quantities, percentages and amounts that add up", () => {
  const result = summariseProgressClaims(input([
    claim(1, "2026-09-30", [["FRAME", 40], ["LINING", 50]]),
    claim(2, "2026-10-31", [["FRAME", 70], ["LINING", 120]]),
  ]));
  assert.equal(row(result, 0, "FRAME").cumulativeMinor, 340000);
  assert.equal(row(result, 1, "FRAME").thisClaimQty, 30);
  assert.equal(row(result, 1, "FRAME").thisClaimMinor, 255000);
  assert.equal(row(result, 1, "FRAME").percentComplete, 70);
  assert.equal(result.claims[0].thisClaimMinor, 340000 + 150000);
  assert.equal(result.claims[1].cumulativeMinor, 595000 + 360000);
  assert.equal(result.claims[1].thisClaimMinor, result.claims[1].cumulativeMinor - result.claims[0].cumulativeMinor);
  assert.deepEqual(result.issues, []);
  assert.equal(result.status, "draft-unverified");
});

test("rounding is half up once per item, and per-claim amounts are differences so rounding never accumulates", () => {
  // 0.5 half-cent: 1.001 x 5 minor units = 5.005 -> 5; 2.003 x 5 = 10.015 -> 10.
  const one = [{ itemCode: "X", unit: "u", contractQty: 10, rateMinor: 5 }];
  const result = summariseProgressClaims(input([claim(1, "2026-09-30", [["X", 1.001]]), claim(2, "2026-10-31", [["X", 2.003]])], one));
  assert.equal(row(result, 0, "X").cumulativeMinor, 5);
  assert.equal(row(result, 1, "X").cumulativeMinor, 10);
  assert.equal(row(result, 1, "X").thisClaimMinor, 5);
  // exactly half rounds up: 0.1 x 5 = 0.5 -> 1
  const half = summariseProgressClaims(input([claim(1, "2026-09-30", [["X", 0.1]])], one));
  assert.equal(row(half, 0, "X").cumulativeMinor, 1);
});

test("an over-claim and a fall in cumulative quantity are reported and still shown", () => {
  const over = summariseProgressClaims(input([claim(1, "2026-09-30", [["FRAME", 101]])]));
  assert.deepEqual(over.issues, [{ kind: "claimed-more-than-contract", claimNumber: 1, itemCode: "FRAME" }]);
  assert.equal(row(over, 0, "FRAME").percentComplete, 101);
  const less = summariseProgressClaims(input([claim(1, "2026-09-30", [["FRAME", 60]]), claim(2, "2026-10-31", [["FRAME", 50], ["LINING", 0]])]));
  assert.deepEqual(less.issues, [{ kind: "claimed-less-than-before", claimNumber: 2, itemCode: "FRAME" }]);
  assert.equal(row(less, 1, "FRAME").thisClaimMinor, -85000);
});

test("exactly the contract quantity is not an over-claim", () => {
  assert.deepEqual(summariseProgressClaims(input([claim(1, "2026-09-30", [["FRAME", 100]])])).issues, []);
});

test("an item left out of a later claim is carried at its previous figure and flagged, never treated as zero", () => {
  const result = summariseProgressClaims(input([claim(1, "2026-09-30", [["FRAME", 40], ["LINING", 50]]), claim(2, "2026-10-31", [["FRAME", 60]])]));
  assert.deepEqual(result.issues, [{ kind: "item-not-restated", claimNumber: 2, itemCode: "LINING" }]);
  assert.equal(row(result, 1, "LINING").cumulativeQty, 50);
  assert.equal(row(result, 1, "LINING").thisClaimMinor, 0);
});

test("an item never claimed is simply zero and is not flagged", () => {
  const result = summariseProgressClaims(input([claim(1, "2026-09-30", [["FRAME", 10]])]));
  assert.deepEqual(result.issues, []);
  assert.equal(row(result, 0, "LINING").cumulativeQty, 0);
});

test("claims out of numbering or period order, unknown items, repeats and duplicate item codes are reported", () => {
  const order = summariseProgressClaims(input([claim(2, "2026-09-30", [["FRAME", 1]]), claim(3, "2026-09-30", [["FRAME", 2]])]));
  assert.deepEqual(order.issues.map((issue) => issue.kind), ["claims-not-in-order", "claims-not-in-order", "period-not-after-previous"]);
  const stray = summariseProgressClaims(input([claim(1, "2026-09-30", [["PAINT", 1], ["FRAME", 1], ["FRAME", 2]])]));
  assert.deepEqual(stray.issues.map((issue) => issue.kind), ["line-for-unknown-item", "item-listed-twice-in-claim"]);
  assert.equal(row(stray, 0, "FRAME").cumulativeQty, 1);
  const dup = summariseProgressClaims(input([claim(1, "2026-09-30", [])], [...items(), items()[0]]));
  assert.deepEqual(dup.issues, [{ kind: "duplicate-item-code", itemCode: "FRAME" }]);
});

test("zero contract quantity, fractional rates, four decimals, impossible dates, empty lists and extra keys are rejected, input unchanged", () => {
  assert.throws(() => summariseProgressClaims(input([claim(1, "2026-09-30", [])], [{ ...items()[0], contractQty: 0 }])));
  assert.throws(() => summariseProgressClaims(input([claim(1, "2026-09-30", [])], [{ ...items()[0], rateMinor: 85.5 }])));
  assert.throws(() => summariseProgressClaims(input([claim(1, "2026-09-30", [["FRAME", 1.0001]])])));
  assert.throws(() => summariseProgressClaims(input([claim(1, "2026-02-30", [])])));
  assert.throws(() => summariseProgressClaims(input([])));
  assert.throws(() => summariseProgressClaims({ ...input([claim(1, "2026-09-30", [])]), extra: 1 }));
  const given = input([claim(1, "2026-09-30", [["FRAME", 40]])]);
  const snapshot = JSON.stringify(given);
  summariseProgressClaims(given);
  assert.equal(JSON.stringify(given), snapshot);
});
