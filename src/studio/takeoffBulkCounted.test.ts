import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import { createUnverifiedCalibration } from "./calibration.ts";
import { createDefaultJob } from "./domain.ts";
import { useStudio } from "./store.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";
import { computeTakeoffTotals, listTakeoffMeasurements } from "./takeoffItems.ts";
import { previewBulkAssign } from "./takeoffBulk.ts";
import { countedNote, previewBulkAssignCounted } from "./takeoffBulkCounted.ts";

/**
 * T-14: the bulk-assign preview reports what the takeoff will count, not the sum of the chosen quantities. The scale is 0.5 m per unit, so a run from
 * x 0 to x 100 is 50 m. Two runs that lie along the same line overlap, and the takeoff holds both of them for overlap review until the operator decides.
 */
const SHA = "f".repeat(64);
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
    multiSelectedIds: [], tool: "none", traceUndoStack: [], traceRedoStack: [], projectWriteStale: false, persistenceRecoveryBlocked: false,
  });
  S().ingestCalibrationCandidate({ id: "declared", source: "declared", metresPerUnit: 0.5, confidence: 0.95, provenance });
  S().lockCurrentCalibration();
}
const run = (a: [number, number], b: [number, number]) => { S().setTool("length"); S().addPoint({ x: a[0], y: a[1] }); S().addPoint({ x: b[0], y: b[1] }); S().commitPending(); S().setTool("none"); };
const list = () => listTakeoffMeasurements(S().job, { sourceReady: true });
const totals = () => computeTakeoffTotals(S().job, list());
const context = () => ({ job: S().job, measurements: list(), totals: totals(), sourceReady: true });
const refs = () => list().map((m) => ({ entityType: m.entityType, entityId: m.entityId }));
const ref = (index: number) => refs()[index];
const item = (name: string) => S().job.takeoffItems!.find((i) => i.name === name)!.id;

describe("T-14: the bulk-assign preview says what the takeoff will count", () => {
  beforeEach(fresh);

  it("two overlapping runs and a separate one: 150 m chosen, 50 m counted, 100 m held for overlap review, said in words", () => {
    run([0, 0], [100, 0]); run([50, 0], [150, 0]); run([0, 40], [100, 40]);
    S().addTakeoffItem({ name: "Fence", kind: "length" });
    const old = previewBulkAssign(S().job.takeoffItems!, list(), refs(), item("Fence"));
    assert.deepEqual(old.itemTotals, [{ name: "Fence", unit: "m", before: 0, after: 150 }], "the sum of the chosen runs, which the takeoff will not show");
    const preview = previewBulkAssignCounted(context(), refs(), item("Fence"));
    assert.deepEqual(preview.itemTotals.map((t) => [t.unit, t.before, t.after]), [["m", 0, 50]]);
    assert.equal(preview.itemTotals[0].name, "Fence (2 more measurements would be held for overlap review and left out of this total until reviewed; it would count 1 measurement, now 0)");
    assert.deepEqual([preview.rows.length, preview.changed, preview.problems], [3, 3, []]);
    // Apply, and the takeoff shows exactly what the preview said.
    assert.equal(S().bulkAssignTakeoff(refs(), item("Fence")), true);
    const real = totals().items[0];
    assert.deepEqual([real.quantity, real.countedMeasurements, real.overlapHeld], [50, 1, 2]);
  });

  it("runs that do not overlap keep exactly the old line: 'Fence 0 m -> 90 m' with no words added", () => {
    run([0, 0], [100, 0]); run([0, 40], [80, 40]);
    S().addTakeoffItem({ name: "Fence", kind: "length" });
    const preview = previewBulkAssignCounted(context(), refs(), item("Fence"));
    assert.deepEqual(preview.itemTotals, [{ name: "Fence", unit: "m", before: 0, after: 90 }]);
    assert.deepEqual(preview, previewBulkAssign(S().job.takeoffItems!, list(), refs(), item("Fence")), "identical to the old preview when nothing is held");
  });

  it("taking one of two held runs away lifts the hold: the other is counted, said in words", () => {
    run([0, 0], [100, 0]); run([50, 0], [150, 0]);
    S().addTakeoffItem({ name: "Fence", kind: "length" });
    S().bulkAssignTakeoff(refs(), item("Fence"));
    assert.deepEqual([totals().items[0].quantity, totals().items[0].overlapHeld], [0, 2]);
    const preview = previewBulkAssignCounted(context(), [ref(1)], null);
    assert.deepEqual(preview.itemTotals.map((t) => [t.before, t.after]), [[0, 50]]);
    assert.match(preview.itemTotals[0].name, /^Fence \(2 fewer measurements would be held for overlap review; it would count 1 measurement, now 0\)$/);
    S().bulkAssignTakeoff([ref(1)], null);
    assert.equal(totals().items[0].quantity, 50);
  });

  it("moving a run between two items reports both items as the takeoff will count them", () => {
    run([0, 0], [100, 0]); run([50, 0], [150, 0]); run([0, 40], [100, 40]);
    S().addTakeoffItem({ name: "Fence", kind: "length" }); S().addTakeoffItem({ name: "Rail", kind: "length" });
    S().bulkAssignTakeoff([ref(0), ref(2)], item("Fence")); S().bulkAssignTakeoff([ref(1)], item("Rail"));
    assert.deepEqual(totals().items.map((t) => t.quantity), [100, 50]);
    const preview = previewBulkAssignCounted(context(), [ref(1)], item("Fence"));
    assert.deepEqual(preview.itemTotals.map((t) => [t.name.split(" (")[0], t.before, t.after]), [["Rail", 50, 0], ["Fence", 100, 50]]);
    S().bulkAssignTakeoff([ref(1)], item("Fence"));
    assert.deepEqual(totals().items.map((t) => t.quantity), [50, 0], "the takeoff agrees: Fence now holds the two overlapping runs (held) and the separate 50 m run, Rail is empty");
  });

  it("a refused batch is still reported as a problem, and the preview changes nothing", () => {
    run([0, 0], [100, 0]);
    S().addTakeoffItem({ name: "Slab", kind: "area" }); S().addTakeoffItem({ name: "Fence", kind: "length" });
    const before = JSON.stringify(S().job);
    const slab = previewBulkAssignCounted(context(), refs(), item("Slab"));
    assert.match(slab.problems[0], /measures area, so it cannot take/);
    assert.deepEqual(previewBulkAssign(S().job.takeoffItems!, list(), refs(), item("Slab")).itemTotals, [{ name: "Slab", unit: "m", before: 0, after: 50 }], "the plain sum claims 50 m going into an area item");
    assert.deepEqual(slab.itemTotals, [], "a refused batch shows no total that will never happen");
    const twice = previewBulkAssignCounted(context(), [ref(0), ref(0)], item("Fence"));
    assert.match(twice.problems[0], /chosen twice/); assert.deepEqual(twice.itemTotals, []);
    assert.match(previewBulkAssignCounted(context(), [], item("Fence")).problems[0], /at least one measurement/);
    assert.equal(JSON.stringify(S().job), before);
  });

  it("whatever is chosen, the preview's 'after' for each item equals the quantity the takeoff shows after Apply (random runs, items, overlaps)", () => {
    let seed = 11;
    const next = (n: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
    let compared = 0, withWords = 0;
    for (let round = 0; round < 100; round += 1) {
      fresh();
      // Eight runs on three lines, so some overlap and some do not.
      for (let i = 0; i < 8; i += 1) { const y = 20 * next(3), x = 10 * next(8); run([x, y], [x + 20 + 10 * next(5), y]); }
      S().addTakeoffItem({ name: "Fence", kind: "length" }); S().addTakeoffItem({ name: "Rail", kind: "length" });
      // Start from a random assignment, then preview and apply a random batch.
      S().bulkAssignTakeoff(refs().filter(() => next(2)), item(next(2) ? "Fence" : "Rail"));
      const chosen = refs().filter(() => next(3) > 0);
      if (!chosen.length) continue;
      const target = next(4) === 0 ? null : item(next(2) ? "Fence" : "Rail");
      const preview = previewBulkAssignCounted(context(), chosen, target);
      if (preview.problems.length || !preview.itemTotals.length) continue;
      assert.equal(S().bulkAssignTakeoff(chosen, target), true);
      for (const total of preview.itemTotals) {
        const real = totals().items.find((t) => t.item.name === total.name.split(" (")[0])!;
        assert.equal(Math.round(total.after * 1e6), Math.round(real.quantity * 1e6), `round ${round}: ${total.name}`);
        compared += 1; if (total.name.includes("(")) withWords += 1;
      }
    }
    assert.ok(compared > 40, `compared ${compared} item totals`);
    assert.ok(withWords > 5, `${withWords} of them carried words about holds`);
  });

  it("the words: more held, fewer held, excluded as duplicates, not counted yet; nothing to say when nothing but the quantity moves", () => {
    const total = (o: Partial<{ overlapHeld: number; overlapExcluded: number; uncounted: number; countedMeasurements: number }>) => ({ overlapHeld: 0, overlapExcluded: 0, uncounted: 0, countedMeasurements: 0, ...o }) as unknown as Parameters<typeof countedNote>[0];
    assert.deepEqual(countedNote(total({}), total({ countedMeasurements: 3 })), []);
    assert.deepEqual(countedNote(total({}), total({ overlapHeld: 1, countedMeasurements: 2 })), ["1 more measurement would be held for overlap review and left out of this total until reviewed", "it would count 2 measurements, now 0"]);
    assert.match(countedNote(total({ overlapHeld: 2 }), total({}))[0], /^2 fewer measurements would be held for overlap review$/);
    assert.match(countedNote(total({}), total({ overlapExcluded: 1 }))[0], /^1 more measurement would be left out as duplicates under an earlier review$/);
    assert.match(countedNote(total({}), total({ uncounted: 2 }))[0], /^2 more measurements would be assigned but not counted yet$/);
  });
});

describe("T-14: the Takeoff items panel previews a bulk assignment through it", () => {
  it("the panel hands the screen the counted preview, built from the job, measurements and totals it already shows", () => {
    const source = readFileSync(new URL("./TakeoffItemsPanel.tsx", import.meta.url), "utf8");
    assert.ok(source.includes('import { previewBulkAssignCounted } from "./takeoffBulkCounted.ts";'));
    assert.ok(source.includes("previewBulkAssign={(targets, itemId) => previewBulkAssignCounted({ job, measurements, totals, sourceReady }, targets, itemId)}"));
    assert.ok(!source.includes("previewBulkAssign={(targets, itemId) => previewBulkAssign("), "the old sum of the chosen quantities is no longer what the screen previews");
  });
});
