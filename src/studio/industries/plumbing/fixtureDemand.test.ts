import assert from "node:assert/strict";
import test from "node:test";
import { calculateFixtureDemandDraft } from "./fixtureDemand.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic fixture schedule, revision A" });
const fixture = (fixtureId: string, branchId: string, riserId: string, loadingUnits: number, factor?: number) => ({
  fixtureId, branchId, riserId, loadingUnits: operand(loadingUnits), ...(factor === undefined ? {} : { demandFactor: operand(factor) }),
});

test("a fixture schedule sums loading units and demand per branch and per riser", () => {
  const result = calculateFixtureDemandDraft({ fixtures: [
    fixture("FIX-1", "BR-1", "RIS-1", 2, 0.5),
    fixture("FIX-2", "BR-1", "RIS-1", 4, 0.25),
    fixture("FIX-3", "BR-2", "RIS-2", 8, 0.5),
  ] });
  assert.equal(result.branches[0].branchId, "BR-1");
  assert.deepEqual(result.branches[0].fixtureIds, ["FIX-1", "FIX-2"]);
  assert.deepEqual(result.branches[0].riserIds, ["RIS-1"]);
  assert.equal(result.branches[0].totalLoadingUnits, 6);
  assert.equal(result.branches[0].demandUnits, 2);
  assert.equal(result.branches[1].branchId, "BR-2");
  assert.equal(result.branches[1].totalLoadingUnits, 8);
  assert.equal(result.branches[1].demandUnits, 4);
  assert.equal(result.risers[0].riserId, "RIS-1");
  assert.deepEqual(result.risers[0].fixtureIds, ["FIX-1", "FIX-2"]);
  assert.equal(result.risers[0].totalLoadingUnits, 6);
  assert.equal(result.risers[0].demandUnits, 2);
  assert.equal(result.risers[1].riserId, "RIS-2");
  assert.equal(result.risers[1].demandUnits, 4);
  assert.equal(result.totalLoadingUnits, 14);
  assert.equal(result.totalDemandUnits, 6);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.equal(result.ruleset, "plumbing-fixture-demand-v1");
  assert.equal(result.reconciled, true);
  assert.deepEqual(result.issues, []);
  assert.equal(result.estimateLabel.length > 0, true);
  assert.equal(result.scopeRule.length > 0, true);
  assert.equal(result.exclusions.length > 0, true);
});

test("demand applies each supplied simultaneous-demand factor", () => {
  const result = calculateFixtureDemandDraft({ fixtures: [
    fixture("FIX-1", "BR-1", "RIS-1", 4, 0.75),
    fixture("FIX-2", "BR-1", "RIS-1", 2, 0.375),
  ] });
  assert.equal(result.branches[0].demandUnits, 3.75);
  assert.equal(result.risers[0].demandUnits, 3.75);
  assert.equal(result.totalDemandUnits, 3.75);
});

test("a missing demand factor leaves demand unknown, never zero", () => {
  const result = calculateFixtureDemandDraft({ fixtures: [
    fixture("FIX-1", "BR-1", "RIS-1", 2, 0.5),
    fixture("FIX-2", "BR-1", "RIS-1", 4),
  ] });
  assert.equal(result.branches[0].demandUnits, null);
  assert.equal(result.risers[0].demandUnits, null);
  assert.equal(result.totalDemandUnits, null);
  assert.equal(result.branches[0].totalLoadingUnits, 6);
  assert.equal(result.totalLoadingUnits, 6);
  assert.notEqual(result.branches[0].demandUnits, 0);
});

test("a missing factor stays unknown even when a later fixture has a factor", () => {
  const result = calculateFixtureDemandDraft({ fixtures: [
    fixture("FIX-1", "BR-1", "RIS-1", 4),
    fixture("FIX-2", "BR-1", "RIS-1", 10, 0.5),
  ] });
  assert.equal(result.branches[0].demandUnits, null);
  assert.equal(result.risers[0].demandUnits, null);
  assert.equal(result.totalDemandUnits, null);
  assert.equal(result.branches[0].totalLoadingUnits, 14);
  assert.equal(result.totalLoadingUnits, 14);
});

test("an unknown factor on one branch does not hide another branch's demand", () => {
  const result = calculateFixtureDemandDraft({ fixtures: [
    fixture("FIX-1", "BR-1", "RIS-1", 4, 0.5),
    fixture("FIX-2", "BR-2", "RIS-2", 6),
  ] });
  assert.equal(result.branches[0].demandUnits, 2);
  assert.equal(result.branches[1].demandUnits, null);
  assert.equal(result.totalDemandUnits, null);
  assert.equal(result.totalLoadingUnits, 10);
});

test("a branch and a riser that span each other report both sides", () => {
  const result = calculateFixtureDemandDraft({ fixtures: [
    fixture("FIX-1", "BR-1", "RIS-1", 2, 0.5),
    fixture("FIX-2", "BR-1", "RIS-2", 2, 0.5),
    fixture("FIX-3", "BR-2", "RIS-1", 2, 0.5),
  ] });
  assert.deepEqual(result.branches[0].riserIds, ["RIS-1", "RIS-2"]);
  assert.deepEqual(result.risers[0].branchIds, ["BR-1", "BR-2"]);
  assert.equal(result.branches[0].totalLoadingUnits, 4);
  assert.equal(result.risers[0].totalLoadingUnits, 4);
  assert.equal(result.totalLoadingUnits, 6);
  assert.equal(result.totalDemandUnits, 3);
});

test("declared branch totals reconcile or are reported", () => {
  const fixtures = [fixture("FIX-1", "BR-1", "RIS-1", 2, 0.5), fixture("FIX-2", "BR-2", "RIS-2", 4, 0.5)];
  const clean = calculateFixtureDemandDraft({ fixtures, declaredBranchTotals: [
    { branchId: "BR-1", loadingUnits: operand(2) },
    { branchId: "BR-2", loadingUnits: operand(4) },
  ] });
  assert.equal(clean.reconciled, true);
  assert.deepEqual(clean.issues, []);
  const bad = calculateFixtureDemandDraft({ fixtures, declaredBranchTotals: [
    { branchId: "BR-1", loadingUnits: operand(3) },
    { branchId: "BR-9", loadingUnits: operand(1) },
  ] });
  assert.deepEqual(bad.issues, [
    { kind: "declared-total-mismatch", branchId: "BR-1", declaredLoadingUnits: 3, computedLoadingUnits: 2 },
    { kind: "declared-total-unknown-branch", branchId: "BR-9" },
  ]);
  assert.equal(bad.reconciled, false);
});

test("a repeated declared branch total is reported once", () => {
  const result = calculateFixtureDemandDraft({ fixtures: [fixture("FIX-1", "BR-1", "RIS-1", 2, 0.5)], declaredBranchTotals: [
    { branchId: "BR-1", loadingUnits: operand(2) },
    { branchId: "BR-1", loadingUnits: operand(2) },
  ] });
  assert.deepEqual(result.issues, [{ kind: "duplicate-declared-total", branchId: "BR-1" }]);
  assert.equal(result.reconciled, false);
});

test("a duplicated fixture id is counted once and reported", () => {
  const result = calculateFixtureDemandDraft({ fixtures: [
    fixture("FIX-1", "BR-1", "RIS-1", 2, 0.5),
    fixture("FIX-1", "BR-1", "RIS-1", 7, 0.5),
  ] });
  assert.equal(result.totalLoadingUnits, 2);
  assert.deepEqual(result.branches[0].fixtureIds, ["FIX-1"]);
  assert.deepEqual(result.issues, [{ kind: "duplicate-fixture-id", fixtureId: "FIX-1" }]);
});

test("zero, negative, over-cap and non-finite operands are rejected", () => {
  assert.throws(() => calculateFixtureDemandDraft({ fixtures: [fixture("FIX-1", "BR-1", "RIS-1", 0)] }));
  assert.throws(() => calculateFixtureDemandDraft({ fixtures: [fixture("FIX-1", "BR-1", "RIS-1", -3)] }));
  assert.throws(() => calculateFixtureDemandDraft({ fixtures: [fixture("FIX-1", "BR-1", "RIS-1", Number.MAX_SAFE_INTEGER + 10)] }));
  assert.throws(() => calculateFixtureDemandDraft({ fixtures: [fixture("FIX-1", "BR-1", "RIS-1", Number.POSITIVE_INFINITY)] }));
  assert.throws(() => calculateFixtureDemandDraft({ fixtures: [fixture("FIX-1", "BR-1", "RIS-1", 2, 0)] }));
  assert.throws(() => calculateFixtureDemandDraft({ fixtures: [fixture("FIX-1", "BR-1", "RIS-1", 2, -1)] }));
});

test("an operand without a source reference is rejected, as are extra keys and empty fixture lists", () => {
  assert.throws(() => calculateFixtureDemandDraft({ fixtures: [{ fixtureId: "FIX-1", branchId: "BR-1", riserId: "RIS-1", loadingUnits: { value: 2 } }] }));
  assert.throws(() => calculateFixtureDemandDraft({ fixtures: [fixture("FIX-1", "BR-1", "RIS-1", 2)], extra: true }));
  assert.throws(() => calculateFixtureDemandDraft({ fixtures: [{ ...fixture("FIX-1", "BR-1", "RIS-1", 2), notes: "extra" }] }));
  assert.throws(() => calculateFixtureDemandDraft({ fixtures: [] }));
});

test("the input is not mutated", () => {
  const input = { fixtures: [fixture("FIX-1", "BR-1", "RIS-1", 2, 0.5)], declaredBranchTotals: [{ branchId: "BR-1", loadingUnits: operand(2) }] };
  const snapshot = JSON.stringify(input);
  calculateFixtureDemandDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});
