import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createUnverifiedCalibration } from "./calibration.ts";
import { createDefaultJob, type TakeoffAssignment, type TakeoffItem } from "./domain.ts";
import { useStudio } from "./store.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";
import { addTakeoffItem, listTakeoffMeasurements, type TakeoffMeasurement } from "./takeoffItems.ts";
import { TakeoffHistoryConflict, assignMeasurements, mergeTakeoff, previewBulkAssign, previewBulkClassify } from "./takeoffBulk.ts";

/** Synthetic store fixture: a job on a test drawing, a locked 0.5 m per unit scale, three runs of 5, 10 and 4 m. */
const provenance = { method: "test", evidence: "Supplied for this test.", documentId: "doc-test", sourceSha256: "a".repeat(64) };
function store() {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 1, source: "web", sha256: "a".repeat(64) };
  job.activeDocumentId = "doc-test";
  job.calibrations = [{ ...createUnverifiedCalibration(0), coordinateSpace: "source-page-v1" as const }];
  useStudio.setState({
    job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1,
    calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null, historyNote: null,
    pending: [], markups: [], selectedRunId: null, tool: "none", traceUndoStack: [], traceRedoStack: [],
    projectWriteStale: false, persistenceRecoveryBlocked: false,
  });
  useStudio.getState().ingestCalibrationCandidate({ id: "declared", source: "declared", metresPerUnit: 0.5, confidence: 0.95, provenance });
  useStudio.getState().lockCurrentCalibration();
  for (const length of [10, 20, 8]) {
    useStudio.getState().setTool("length");
    useStudio.setState({ pending: [{ x: 0, y: length }, { x: length, y: length }] });
    useStudio.getState().commitPending();
  }
  useStudio.getState().setTool("none");
  useStudio.setState({ traceUndoStack: [], traceRedoStack: [] });
}
const state = () => useStudio.getState();
const runs = () => state().job.runs.map((run) => ({ entityType: "run" as const, entityId: run.id }));
const assignment = () => (state().job.takeoffAssignments ?? []).map((a) => [a.entityId, (state().job.takeoffItems ?? []).find((i) => i.id === a.itemId)?.name]);
const measurements = (): TakeoffMeasurement[] => listTakeoffMeasurements(state().job, { sourceReady: true });

describe("T-14 pure parts", () => {
  const list = (): TakeoffItem[] => {
    let items: TakeoffItem[] = [];
    for (const [name, kind] of [["Fence", "length"], ["Rail", "length"], ["Slab", "area"]] as const) items = addTakeoffItem(items, { name, kind }).items;
    return items;
  };
  it("assigns many measurements at once, all or nothing", () => {
    const items = list();
    const targets = [{ entityType: "run" as const, entityId: "r1" }, { entityType: "run" as const, entityId: "r2" }];
    assert.deepEqual(assignMeasurements(items, [], targets, items[0].id).map((a) => [a.entityId, a.itemId]), [["r1", items[0].id], ["r2", items[0].id]]);
    assert.throws(() => assignMeasurements(items, [], targets, items[2].id), /measures area, so it cannot take a length/);
    assert.throws(() => assignMeasurements(items, [], [], items[0].id), /at least one/);
    assert.throws(() => assignMeasurements(items, [], [targets[0], targets[0]], items[0].id), /chosen twice/);
    assert.deepEqual(assignMeasurements(items, [{ entityType: "run", entityId: "r1", itemId: items[0].id }], targets, null), []);
  });
  it("previews every measurement and every item total a bulk assignment moves, changing nothing", () => {
    const items = list();
    const m = (id: string, quantity: number | null, itemId: string | null) => ({ entityType: "run", entityId: id, label: `Run ${id}`, kind: "length", unit: "m", quantity, sheet: 0, itemId } as unknown as TakeoffMeasurement);
    const ms = [m("r1", 5, items[0].id), m("r2", 10, null), m("r3", 4, items[1].id), m("r4", null, null)];
    const preview = previewBulkAssign(items, ms, ["r1", "r2", "r3", "r4"].map((id) => ({ entityType: "run" as const, entityId: id })), items[1].id);
    assert.deepEqual(preview.rows.map((row) => [row.label, row.from, row.to, row.change]), [
      ["Run r1", "Fence", "Rail", "move"], ["Run r2", null, "Rail", "assign"], ["Run r3", "Rail", "Rail", "unchanged"], ["Run r4", null, "Rail", "assign"]]);
    assert.deepEqual(preview.itemTotals, [{ name: "Fence", unit: "m", before: 5, after: 0 }, { name: "Rail", unit: "m", before: 4, after: 19 }]);
    assert.deepEqual([preview.changed, preview.problems], [3, []]);
    assert.deepEqual(previewBulkAssign(items, ms, [{ entityType: "run", entityId: "r1" }], items[2].id).problems, ["\"Slab\" measures area, so it cannot take Run r1."]);
    assert.deepEqual(previewBulkAssign(items, ms, [{ entityType: "run", entityId: "gone" }], items[0].id).problems, ["run:gone is no longer on this drawing."]);
  });
  it("previews a bulk classification item by item", () => {
    const items = list();
    items[0] = { ...items[0], classification: { nodeKey: "k1", hierarchyId: "H", pathAtBinding: "B > B.2", boundAt: "2026-10-29T00:00:00.000Z" } };
    const preview = previewBulkClassify(items, [items[0].id, items[1].id], { nodeKey: "k1", path: "B > B.2" });
    assert.deepEqual(preview.rows.map((row) => [row.name, row.from, row.to, row.changed]), [["Fence", "B > B.2", "B > B.2", false], ["Rail", "Not classified", "B > B.2", true]]);
    assert.equal(preview.changed, 1);
    assert.deepEqual(previewBulkClassify(items, [], null).problems, ["Choose at least one item."]);
  });
  it("merges a takeoff step back exactly, and refuses when something it changed was changed again", () => {
    const items = list();
    const a = (entityId: string, itemId: string): TakeoffAssignment => ({ entityType: "run", entityId, itemId });
    const before = { items, assignments: [a("r1", items[0].id), a("r2", items[0].id)] };
    const after = { items, assignments: [a("r1", items[1].id), a("r2", items[1].id), a("r3", items[1].id)] };
    const later = { items: [...items], assignments: [...after.assignments, a("r9", items[0].id)] };
    const undone = mergeTakeoff(later, after, before);
    assert.deepEqual(undone.assignments.map((x) => [x.entityId, x.itemId]), [["r1", items[0].id], ["r2", items[0].id], ["r9", items[0].id]], "r3 unassigned again; r9, made later, kept");
    const changedAgain = { items, assignments: [a("r1", items[0].id), a("r2", items[1].id), a("r3", items[1].id)] };
    assert.throws(() => mergeTakeoff(changedAgain, after, before), TakeoffHistoryConflict);
    const removed = { items: items.slice(1), assignments: [] as TakeoffAssignment[] };
    const restored = mergeTakeoff(removed, removed, before);
    assert.deepEqual(restored.items.map((i) => i.name), ["Fence", "Rail", "Slab"], "a removed item comes back in its place");
  });
});

describe("T-14 in the store: one undo restores every item and assignment a step changed", () => {
  beforeEach(store);
  it("a bulk assignment is one step; undo puts every measurement back, redo applies it again", () => {
    const fence = state().addTakeoffItem({ name: "Fence", kind: "length" })!;
    const rail = state().addTakeoffItem({ name: "Rail", kind: "length" })!;
    const [r1, r2, r3] = runs();
    assert.equal(state().assignTakeoffItem("run", r1.entityId, fence), true);
    const steps = state().traceUndoStack.length;
    assert.equal(state().bulkAssignTakeoff([r1, r2, r3], rail), true);
    assert.equal(state().traceUndoStack.length, steps + 1, "the batch is one step");
    assert.deepEqual(assignment(), [[r1.entityId, "Rail"], [r2.entityId, "Rail"], [r3.entityId, "Rail"]]);
    const totals = () => measurements().reduce<Record<string, number>>((acc, m) => { const name = (state().job.takeoffItems ?? []).find((i) => i.id === m.itemId)?.name ?? "none"; acc[name] = (acc[name] ?? 0) + (m.quantity ?? 0); return acc; }, {});
    assert.deepEqual(totals(), { Rail: 19 });
    state().undoTrace();
    assert.deepEqual(assignment(), [[r1.entityId, "Fence"]]);
    assert.deepEqual(totals(), { Fence: 5, none: 14 });
    assert.match(state().historyNote ?? "", /^Undid: Assigned 3 measurements to "Rail"/);
    state().redoTrace();
    assert.deepEqual(totals(), { Rail: 19 });
  });
  it("removing an item is undoable: the item, its classification and all its assignments come back", () => {
    const fence = state().addTakeoffItem({ name: "Fence", kind: "length" })!;
    const [r1, r2] = runs();
    state().bulkAssignTakeoff([r1, r2], fence);
    state().updateTakeoffItem(fence, { classification: { nodeKey: "k-b2", hierarchyId: "H", pathAtBinding: "B > B.2", boundAt: "2026-10-29T00:00:00.000Z" } });
    state().removeTakeoffItem(fence);
    assert.deepEqual([state().job.takeoffItems?.length, state().job.takeoffAssignments?.length], [0, 0]);
    state().undoTrace();
    assert.equal(state().job.takeoffItems?.[0].classification?.pathAtBinding, "B > B.2");
    assert.deepEqual(assignment(), [[r1.entityId, "Fence"], [r2.entityId, "Fence"]]);
  });
  it("a bulk classification is one step, and a refused batch changes nothing", () => {
    const fence = state().addTakeoffItem({ name: "Fence", kind: "length" })!;
    const rail = state().addTakeoffItem({ name: "Rail", kind: "length" })!;
    const slab = state().addTakeoffItem({ name: "Slab", kind: "area" })!;
    const steps = state().traceUndoStack.length;
    const c = { nodeKey: "k-b", hierarchyId: "H", pathAtBinding: "B", boundAt: "2026-10-29T00:00:00.000Z" };
    assert.equal(state().bulkClassifyTakeoffItems([fence, rail], c), true);
    assert.deepEqual((state().job.takeoffItems ?? []).map((i) => i.classification?.nodeKey ?? null), ["k-b", "k-b", null]);
    state().undoTrace();
    assert.deepEqual((state().job.takeoffItems ?? []).map((i) => i.classification?.nodeKey ?? null), [null, null, null]);
    assert.equal(state().traceUndoStack.length, steps);
    const before = JSON.stringify(state().job.takeoffAssignments ?? []);
    assert.equal(state().bulkAssignTakeoff(runs(), slab), false, "a length cannot go to an area item");
    assert.match(state().takeoffItemError ?? "", /measures area/);
    assert.equal(JSON.stringify(state().job.takeoffAssignments ?? []), before);
  });
  it("undo and redo apply only what the step changed, so a change made in between survives both", () => {
    const fence = state().addTakeoffItem({ name: "Fence", kind: "length" })!;
    const rail = state().addTakeoffItem({ name: "Rail", kind: "length" })!;
    const [r1, r2, r3] = runs();
    state().bulkAssignTakeoff([r1], fence);
    state().bulkAssignTakeoff([r2], rail);
    // A change made outside the history (as another window would): r3 assigned to Fence.
    useStudio.setState({ job: { ...state().job, takeoffAssignments: [...(state().job.takeoffAssignments ?? []), { entityType: "run", entityId: r3.entityId, itemId: fence }] } });
    state().undoTrace();
    assert.deepEqual(assignment(), [[r1.entityId, "Fence"], [r3.entityId, "Fence"]]);
    state().redoTrace();
    assert.deepEqual(assignment(), [[r1.entityId, "Fence"], [r2.entityId, "Rail"], [r3.entityId, "Fence"]]);
  });
  it("an undo that would overwrite a later change is refused and skipped, not applied", () => {
    const fence = state().addTakeoffItem({ name: "Fence", kind: "length" })!;
    const rail = state().addTakeoffItem({ name: "Rail", kind: "length" })!;
    const [r1] = runs();
    state().bulkAssignTakeoff([r1], fence);
    // A later change made outside the history (as another window would): r1 moved to Rail.
    useStudio.setState({ job: { ...state().job, takeoffAssignments: [{ entityType: "run", entityId: r1.entityId, itemId: rail }] } });
    state().undoTrace();
    assert.match(state().traceError ?? "", /changed after that step, so the step can no longer be reversed safely\. It was skipped/);
    assert.deepEqual(assignment(), [[r1.entityId, "Rail"]], "the later change is kept");
  });
});
