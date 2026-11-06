import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createUnverifiedCalibration } from "./calibration.ts";
import { createDefaultJob } from "./domain.ts";
import { useStudio } from "./store.ts";
import { computeTakeoffTotals, listTakeoffMeasurements } from "./takeoffItems.ts";
import { migrateTraceState } from "./tracing.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";

/**
 * T-14: a group Delete that removes a gate must leave the gate's run measured. The scale is 0.5 m per unit, so a run from x 0 to x 100
 * is 50 m long and each gate placed here is 1 m wide (the store's default width): one gate gives 49 m net, two give 48 m, none give 50 m.
 * Before the fix, Delete with a gate selected left the run's stored deduction in place with no gate to match, and the takeoff then
 * refused to count the whole run ("The stored run lengths do not match its current drawing geometry and linked gates").
 */
const SHA = "e".repeat(64);
const provenance = { method: "test", evidence: "Supplied for this test.", documentId: "doc-test", sourceSha256: SHA };
const S = () => useStudio.getState();

function fresh() {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 1, source: "web", sha256: SHA };
  job.activeDocumentId = "doc-test";
  job.calibrations = [{ ...createUnverifiedCalibration(0), coordinateSpace: "source-page-v1" as const }];
  useStudio.setState({
    job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1,
    calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null, historyNote: null,
    pending: [], markups: [], selectedRunId: null, selectedGateId: null, selectedAreaId: null, selectedVertexIndex: null,
    multiSelectedIds: [], tool: "none", traceUndoStack: [], traceRedoStack: [],
    projectWriteStale: false, persistenceRecoveryBlocked: false,
  });
  S().ingestCalibrationCandidate({ id: "declared", source: "declared", metresPerUnit: 0.5, confidence: 0.95, provenance });
  S().lockCurrentCalibration();
}

const run = (points: Array<[number, number]>) => { S().setTool("length"); for (const [x, y] of points) S().addPoint({ x, y }); S().commitPending(); S().setTool("none"); };
const gateOn = (runId: string, x: number, y: number) => { S().selectRun(runId); S().setTool("count"); S().addPoint({ x, y }); S().setTool("none"); S().clearSelection(); return S().job.gates.at(-1)!.id; };
const marker = (x: number, y: number) => { S().setTool("marker"); S().addPoint({ x, y }); S().setTool("none"); };
const measurements = () => listTakeoffMeasurements(S().job, { sourceReady: true });
const counted = (runId: string) => measurements().find((m) => m.entityType === "run" && m.entityId === runId)!;
const stored = (runId: string) => { const r = S().job.runs.find((x) => x.id === runId)!; return [r.lengthM, r.grossLengthM, r.gateDeductionM, r.netLengthM]; };
const itemQuantity = (itemId: string) => computeTakeoffTotals(S().job, measurements()).items.find((t) => t.item.id === itemId)!.quantity;
/** Every run's stored lengths are what the drawing and its gates give today, and every run is counted. */
function assertEveryRunMeasured(label: string) {
  const job = S().job;
  const again = migrateTraceState(job.runs, job.gates, job.calibrations).runs;
  for (const r of job.runs) {
    const expected = again.find((x) => x.id === r.id)!;
    assert.deepEqual([r.lengthM, r.grossLengthM, r.gateDeductionM, r.netLengthM], [expected.lengthM, expected.grossLengthM, expected.gateDeductionM, expected.netLengthM], `${label}: ${r.label} stored lengths`);
    const m = counted(r.id);
    assert.notEqual(m.quantity, null, `${label}: ${r.label} is counted (${m.reason ?? "no reason"})`);
  }
}

describe("T-14: deleting a gate through the selection keeps its run measured", () => {
  beforeEach(fresh);

  it("Delete with a gate selected: the 50 m run stays counted at 50 m, and its item total follows", () => {
    run([[0, 0], [100, 0]]);
    const runId = S().job.runs[0].id;
    const gateId = gateOn(runId, 30, 0);
    S().addTakeoffItem({ name: "Fence", kind: "length" });
    const fence = S().job.takeoffItems![0].id;
    S().assignTakeoffItem("run", runId, fence);
    assert.deepEqual([stored(runId), itemQuantity(fence)], [[49, 50, 1, 49], 49]);
    S().selectGate(gateId);
    S().removeSelection();
    assert.equal(S().job.gates.length, 0);
    assert.deepEqual(stored(runId), [50, 50, 0, 50], "gross 50 m, no deduction, net 50 m");
    assert.equal(counted(runId).quantity, 50, `counted: ${counted(runId).reason}`);
    assert.equal(itemQuantity(fence), 50);
  });

  it("a group that holds only the gate does the same, in one history step", () => {
    run([[0, 0], [100, 0]]);
    const runId = S().job.runs[0].id;
    const gateId = gateOn(runId, 30, 0);
    const depth = S().traceUndoStack.length;
    S().toggleMultiSelect(gateId);
    S().removeSelection();
    assert.equal(S().traceUndoStack.length, depth + 1);
    assert.deepEqual(stored(runId), [50, 50, 0, 50]);
    assert.equal(counted(runId).quantity, 50);
  });

  it("one of two gates on a run: the run keeps the other gate's 1 m deduction (48 m before, 49 m after)", () => {
    run([[0, 0], [100, 0]]);
    const runId = S().job.runs[0].id;
    const first = gateOn(runId, 30, 0); gateOn(runId, 70, 0);
    assert.deepEqual(stored(runId), [48, 50, 2, 48]);
    marker(10, 90);
    S().toggleMultiSelect(first); S().toggleMultiSelect(S().job.annotations![0].id);
    S().removeSelection();
    assert.equal(S().job.gates.length, 1);
    assert.deepEqual(stored(runId), [49, 50, 1, 49]);
    assert.equal(counted(runId).quantity, 49);
  });

  it("a group that removes one run and another run's gate: the other run is recalculated (hand sums 49 m before, 50 m after; the 40 m run is gone)", () => {
    run([[0, 0], [100, 0]]); run([[0, 40], [80, 40]]);
    const [a, b] = S().job.runs.map((r) => r.id);
    const gateA = gateOn(a, 30, 0); gateOn(b, 30, 40);
    assert.deepEqual([stored(a)[3], stored(b)[3]], [49, 39]);
    S().toggleMultiSelect(gateA); S().toggleMultiSelect(b);
    S().removeSelection();
    assert.deepEqual(S().job.runs.map((r) => r.id), [a]);
    assert.deepEqual(stored(a), [50, 50, 0, 50]);
    assert.equal(counted(a).quantity, 50);
    assertEveryRunMeasured("after the group");
  });

  it("undo puts the gate and its 1 m deduction back (49 m), redo takes them away again (50 m)", () => {
    run([[0, 0], [100, 0]]);
    const runId = S().job.runs[0].id;
    const gateId = gateOn(runId, 30, 0);
    S().addTakeoffItem({ name: "Fence", kind: "length" });
    const fence = S().job.takeoffItems![0].id;
    S().assignTakeoffItem("run", runId, fence);
    S().selectGate(gateId);
    S().removeSelection();
    S().undoTrace();
    assert.equal(S().job.gates.length, 1);
    assert.deepEqual(stored(runId), [49, 50, 1, 49]);
    assert.equal(itemQuantity(fence), 49);
    S().redoTrace();
    assert.equal(S().job.gates.length, 0);
    assert.deepEqual(stored(runId), [50, 50, 0, 50]);
    assert.equal(itemQuantity(fence), 50);
    assertEveryRunMeasured("after redo");
  });

  it("an approved run whose gate is removed through the selection needs review again, exactly as when the gate is removed on its own", () => {
    const reviewAfter = (route: "selection" | "gate") => {
      fresh();
      run([[0, 0], [100, 0]]);
      const runId = S().job.runs[0].id;
      const gateId = gateOn(runId, 30, 0);
      S().approveRun(runId, S().job.runs[0].revision!, "tester");
      assert.equal(S().job.runs[0].review.status, "approved", S().traceError ?? "approved");
      if (route === "gate") S().removeGate(gateId); else { S().selectGate(gateId); S().removeSelection(); }
      return S().job.runs[0].review.status;
    };
    assert.equal(reviewAfter("gate"), "needs-review");
    assert.equal(reviewAfter("selection"), "needs-review");
  });
});

describe("T-14: no way of removing a gate, a vertex or a piece of a run leaves a run uncounted", () => {
  beforeEach(fresh);
  const polyline = () => { run([[0, 0], [100, 0], [100, 60]]); return S().job.runs[0].id; };

  it("removeGate and removeMarkup on a gate", () => {
    const runId = polyline(); const g = gateOn(runId, 30, 0);
    S().removeGate(g); assertEveryRunMeasured("removeGate");
    const h = gateOn(runId, 40, 0);
    S().removeMarkup(h); assertEveryRunMeasured("removeMarkup(gate)");
  });
  it("removeRun beside another run that keeps its gate", () => {
    const first = polyline(); run([[0, 90], [100, 90]]);
    const second = S().job.runs[1].id; gateOn(second, 50, 90);
    S().removeRun(first); assertEveryRunMeasured("removeRun"); assert.equal(counted(second).quantity, 49);
  });
  it("removing a vertex or splitting a run that carries a gate", () => {
    const runId = polyline(); gateOn(runId, 30, 0);
    S().removeRunVertex(runId, 1); assertEveryRunMeasured("removeRunVertex");
    S().clearSelection();
    fresh(); const again = polyline(); gateOn(again, 30, 0);
    S().splitRun(again, 1); assertEveryRunMeasured("splitRun");
  });
  it("merging two runs that each carry a gate", () => {
    run([[0, 0], [100, 0]]); run([[100, 0], [200, 0]]);
    const [a, b] = S().job.runs.map((r) => r.id); gateOn(a, 30, 0); gateOn(b, 150, 0);
    S().mergeRuns({ firstRunId: a, firstEndpoint: "end", secondRunId: b, secondEndpoint: "start", mergedRunId: "run-merged" });
    assert.equal(S().job.runs.length, 1, S().traceError ?? "merged");
    assertEveryRunMeasured("mergeRuns"); assert.deepEqual(stored("run-merged"), [98, 100, 2, 98]);
  });
  it("the group Delete, every combination of one gate, a marker and a second run", () => {
    for (const withMarker of [false, true]) for (const withSecondRun of [false, true]) {
      fresh(); const first = polyline(); const gate = gateOn(first, 30, 0);
      run([[0, 90], [100, 90]]); const second = S().job.runs[1].id; gateOn(second, 50, 90);
      marker(10, 150);
      S().clearSelection(); S().toggleMultiSelect(gate);
      if (withMarker) S().toggleMultiSelect(S().job.annotations![0].id);
      if (withSecondRun) S().toggleMultiSelect(second);
      S().removeSelection();
      assertEveryRunMeasured(`group (marker ${withMarker}, second run ${withSecondRun})`);
      S().undoTrace(); assertEveryRunMeasured("after undo");
      S().redoTrace(); assertEveryRunMeasured("after redo");
    }
  });
});
