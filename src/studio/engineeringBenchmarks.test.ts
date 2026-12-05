import test from "node:test";
import assert from "node:assert/strict";
import { runEngineeringBenchmarks } from "./engineeringBenchmarks.ts";

test("Q-08: all independent engineering benchmark reference cases pass", () => {
  const report = runEngineeringBenchmarks();
  assert.equal(report.total, 5);
  assert.equal(report.passed, 5);
  assert.equal(report.failed, 0);
  for (const item of report.cases) {
    assert.equal(item.passed, true, `${item.id} failed: expected ${item.expectedSummary}, got ${item.actualSummary}`);
    assert.ok(item.supportedRange.length > 0, `${item.id} declares supported range`);
  }
});
