import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createUnverifiedCalibration } from "./calibration.ts";
import { createDefaultJob, takeoffItemSchema, type TakeoffAssignment, type TakeoffItem } from "./domain.ts";
import { useStudio } from "./store.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";
import { addTakeoffItem, computeTakeoffTotals, listTakeoffMeasurements, takeoffEvidenceCsv, takeoffItemsCsv, type ItemTotal, type TakeoffMeasurement } from "./takeoffItems.ts";
import { groupBreakdown, groupNames, groupValue, previewReclassify, readGroupName, reclassifyItems } from "./takeoffTrades.ts";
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

// ---------------------------------------------------------------------------------------------------------------------
// T-06: trade and work package on a takeoff item. Reclassifying an item moves its whole quantity from one total to
// another; it never copies, drops or re-measures a measurement, so the trade rows and the work package rows always add
// up to the item totals, and every counted measurement sits in exactly one row of each.
describe("T-06 trade and work package: pure parts", () => {
  const item = (name: string, kind: TakeoffItem["kind"], extra: Partial<TakeoffItem> = {}): TakeoffItem => ({ id: `id-${name}`, name, kind, wastePercent: 0, note: "", ...extra });
  const total = (it: TakeoffItem, quantity: number, counted: number) => ({ item: it, unit: ({ length: "m", area: "m²", count: "ea" } as const)[it.kind], quantity, countedMeasurements: counted, measurements: counted } as unknown as ItemTotal);
  const fixture = () => {
    const fascia = item("Fascia", "length", { trade: "Carpentry", workPackage: "WP-2 Roof" });
    const frame = item("Wall frame", "length", { trade: "Carpentry", workPackage: "WP-1 Structure" });
    const sheet = item("Roof sheet", "area", { trade: "Roofing", workPackage: "WP-2 Roof" });
    const downpipe = item("Downpipe", "count");
    return { items: [total(fascia, 12.5, 2), total(frame, 30, 3), total(sheet, 80, 1), total(downpipe, 4, 4)], unassigned: [] as TakeoffMeasurement[] };
  };
  const text = (list: readonly { quantity: number; unit: string }[]) => list.map((q) => `${q.quantity} ${q.unit}`).join(" + ");
  const rows = (b: ReturnType<typeof groupBreakdown>) => [...b.groups, b.none].map((g) => [g.name, g.itemNames.join("|"), g.countedMeasurements, text(g.quantities)]);

  it("reads a group name: trimmed, inner spaces collapsed, blank means none, and control characters or over 120 characters refused", () => {
    assert.equal(readGroupName("  Wet   areas  "), "Wet areas");
    assert.equal(readGroupName("   "), null);
    assert.throws(() => readGroupName("A\u0000B"), /cannot contain control characters/);
    assert.throws(() => readGroupName("x".repeat(121)), /120 characters/);
  });
  it("keeps one spelling: a name typed in another case joins the group already in use", () => {
    const list = fixture().items.map((t) => t.item);
    assert.equal(groupValue(list, "trade", " carpentry ", new Set()), "Carpentry");
    assert.equal(groupValue(list, "trade", "Plumbing", new Set()), "Plumbing");
    assert.equal(groupValue(list, "trade", "carpentry", new Set([list[0].id, list[1].id])), "carpentry", "renaming the whole group may change its case");
    assert.deepEqual(groupNames(list, "workPackage"), ["WP-1 Structure", "WP-2 Roof"]);
  });
  it("totals by trade and by work package add up to the item totals, unit by unit, with the items that have none in their own row", () => {
    const trade = groupBreakdown(fixture(), "trade");
    assert.deepEqual(rows(trade), [
      ["Carpentry", "Fascia|Wall frame", 5, "42.5 m"],
      ["Roofing", "Roof sheet", 1, "80 m²"],
      [null, "Downpipe", 4, "4 ea"],
    ]);
    assert.deepEqual([trade.balanced, trade.countedMeasurements, trade.itemCountedMeasurements], [true, 10, 10]);
    assert.deepEqual(trade.total, [{ unit: "m", quantity: 42.5 }, { unit: "m²", quantity: 80 }, { unit: "ea", quantity: 4 }]);
    const pack = groupBreakdown(fixture(), "workPackage");
    assert.deepEqual(rows(pack), [
      ["WP-1 Structure", "Wall frame", 3, "30 m"],
      ["WP-2 Roof", "Fascia|Roof sheet", 3, "12.5 m + 80 m²"],
      [null, "Downpipe", 4, "4 ea"],
    ]);
    assert.deepEqual(pack.total, trade.total, "both breakdowns hold the same quantity");
  });
  it("reclassifies chosen items all or nothing, leaving every other field as it was", () => {
    const list = fixture().items.map((t) => t.item);
    const moved = reclassifyItems(list, [list[0].id, list[3].id], { field: "trade", to: "roofing" });
    assert.deepEqual(moved.map((i) => i.trade ?? null), ["Roofing", "Carpentry", "Roofing", "Roofing"]);
    assert.deepEqual(moved.map((i) => i.workPackage ?? null), list.map((i) => i.workPackage ?? null));
    assert.deepEqual(moved.map(({ trade: _t, ...rest }) => rest), list.map(({ trade: _t, ...rest }) => rest));
    const cleared = reclassifyItems(list, [list[0].id], { field: "workPackage", to: null });
    assert.equal("workPackage" in cleared[0], false, "none is no field, not an empty string");
    assert.throws(() => reclassifyItems(list, [list[0].id, "gone"], { field: "trade", to: "X" }), /no longer exists/);
    assert.throws(() => reclassifyItems(list, [], { field: "trade", to: "X" }), /at least one item/);
    assert.throws(() => reclassifyItems(list, [list[0].id, list[0].id], { field: "trade", to: "X" }), /chosen twice/);
  });
  it("previews a reclassification: each item, each total before and after, and the whole, which does not change", () => {
    const totals = fixture();
    const list = totals.items.map((t) => t.item);
    const preview = previewReclassify(totals, [list[0].id, list[1].id], { field: "trade", to: "Roofing" });
    assert.deepEqual(preview.rows.map((r) => [r.name, r.from, r.to, r.changed]), [["Fascia", "Carpentry", "Roofing", true], ["Wall frame", "Carpentry", "Roofing", true]]);
    assert.deepEqual(preview.groupTotals.map((g) => [g.name, text(g.before), text(g.after)]), [["Carpentry", "42.5 m", ""], ["Roofing", "80 m²", "42.5 m + 80 m²"]]);
    const whole = groupBreakdown(totals, "trade").total;
    assert.deepEqual(preview.overall, { before: whole, after: whole, measurementsBefore: 10, measurementsAfter: 10 });
    assert.deepEqual([preview.changed, preview.problems], [2, []]);
    assert.deepEqual(previewReclassify(totals, [], { field: "trade", to: "X" }).problems, ["Choose at least one item."]);
    assert.equal(previewReclassify(totals, [list[2].id], { field: "trade", to: "Roofing" }).changed, 0, "already in that trade");
    assert.equal(previewReclassify(totals, [list[2].id], { field: "trade", to: "roofing" }).changed, 1, "the whole group renamed in another case");
  });
});

describe("T-06 in the store: reclassification is one undo step and leaves every measurement where it was", () => {
  beforeEach(store);
  const totalsNow = () => computeTakeoffTotals(state().job, measurements());
  const tradeRows = () => groupBreakdown(totalsNow(), "trade");
  const describeRows = (b: ReturnType<typeof groupBreakdown>) => [...b.groups, b.none].filter((g) => g.itemIds.length).map((g) => `${g.name ?? "none"}: ${g.quantities.map((q) => `${q.quantity} ${q.unit}`).join(" + ") || "0"} (${g.countedMeasurements})`);
  it("moving an item to another trade moves its whole quantity there in one step; undo and redo move it back and forth", () => {
    const fence = state().addTakeoffItem({ name: "Fence", kind: "length" })!;
    const rail = state().addTakeoffItem({ name: "Rail", kind: "length" })!;
    const [r1, r2, r3] = runs();
    state().bulkAssignTakeoff([r1, r2], fence);
    state().bulkAssignTakeoff([r3], rail);
    assert.equal(state().reclassifyTakeoffItems([fence, rail], { field: "trade", to: "Fencing" }), true);
    assert.equal(state().reclassifyTakeoffItems([rail], { field: "workPackage", to: "WP-1 Boundary" }), true);
    assert.deepEqual(describeRows(tradeRows()), ["Fencing: 19 m (3)"]);
    const runsBefore = JSON.stringify(state().job.runs), assignmentsBefore = JSON.stringify(state().job.takeoffAssignments);
    const steps = state().traceUndoStack.length;
    assert.equal(state().reclassifyTakeoffItems([rail], { field: "trade", to: "carpentry" }), true);
    assert.equal(state().traceUndoStack.length, steps + 1, "one step");
    assert.deepEqual(describeRows(tradeRows()), ["carpentry: 4 m (1)", "Fencing: 15 m (2)"]);
    assert.equal(JSON.stringify(state().job.runs), runsBefore, "no measurement is created, removed or changed");
    assert.equal(JSON.stringify(state().job.takeoffAssignments), assignmentsBefore, "no assignment is created, removed or changed");
    assert.equal((state().job.takeoffItems ?? []).find((i) => i.id === rail)?.workPackage, "WP-1 Boundary", "the work package is untouched");
    assert.match(state().job.revisionHistory.at(-1)?.summary ?? "", /^Moved 1 takeoff item to trade "carpentry"\.$/);
    state().undoTrace();
    assert.deepEqual(describeRows(tradeRows()), ["Fencing: 19 m (3)"]);
    state().redoTrace();
    assert.deepEqual(describeRows(tradeRows()), ["carpentry: 4 m (1)", "Fencing: 15 m (2)"]);
  });
  it("renaming a trade reclassifies all its items in one step, and a refused change changes nothing", () => {
    const fence = state().addTakeoffItem({ name: "Fence", kind: "length" })!;
    const rail = state().addTakeoffItem({ name: "Rail", kind: "length" })!;
    state().bulkAssignTakeoff(runs(), fence);
    state().reclassifyTakeoffItems([fence], { field: "trade", to: "Carpentery" });
    state().reclassifyTakeoffItems([rail], { field: "trade", to: "Carpentry" });
    assert.equal(state().reclassifyTakeoffItems([fence], { field: "trade", to: "carpentry" }), true, "the misspelt group is renamed into the existing one");
    assert.deepEqual((state().job.takeoffItems ?? []).map((i) => i.trade), ["Carpentry", "Carpentry"]);
    const before = JSON.stringify(state().job);
    assert.equal(state().reclassifyTakeoffItems([fence, "gone"], { field: "trade", to: "Roofing" }), false);
    assert.match(state().takeoffItemError ?? "", /no longer exists/);
    assert.equal(JSON.stringify(state().job), before);
  });
  it("whatever is moved, assigned, undone or redone, each counted measurement is in exactly one trade row and one work package row", () => {
    let seed = 7;
    const next = (n: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
    const ids = ["A", "B", "C", "D"].map((name) => state().addTakeoffItem({ name, kind: "length" })!);
    const trades = [null, "Carpentry", "Roofing", "Fencing"], packages = [null, "WP-1", "WP-2"];
    let reclassified = 0;
    for (let step = 0; step < 160; step += 1) {
      const roll = next(10);
      const chosen = ids.filter(() => next(2) === 1);
      if (roll < 4 && chosen.length) { if (state().reclassifyTakeoffItems(chosen, next(2) ? { field: "trade", to: trades[next(trades.length)] } : { field: "workPackage", to: packages[next(packages.length)] })) reclassified += 1; }
      else if (roll < 7) { const targets = runs().filter(() => next(2) === 1); if (targets.length) state().bulkAssignTakeoff(targets, next(5) === 0 ? null : ids[next(ids.length)]); }
      else if (roll < 9) state().undoTrace();
      else state().redoTrace();
      const totals = totalsNow();
      const counted = measurements().filter((m) => m.itemId && m.quantity !== null);
      const sum = counted.reduce((acc, m) => acc + (m.quantity ?? 0), 0);
      for (const field of ["trade", "workPackage"] as const) {
        const b = groupBreakdown(totals, field);
        assert.equal(b.balanced, true, `step ${step} ${field}`);
        assert.equal(b.countedMeasurements, counted.length, `step ${step} ${field}: each counted measurement once`);
        assert.ok(Math.abs((b.total.find((q) => q.unit === "m")?.quantity ?? 0) - sum) < 1e-9, `step ${step} ${field}: rows add up to the measurements`);
        const seen = [...b.groups, b.none].flatMap((g) => g.itemIds);
        assert.equal(new Set(seen).size, seen.length, `step ${step} ${field}: an item is in one row only`);
        assert.equal(seen.length, (state().job.takeoffItems ?? []).length);
      }
      assert.equal(state().job.runs.length, 3, "reclassification never adds or removes a measurement");
    }
    assert.ok(reclassified > 20, `the sequence reclassified ${reclassified} times`);
  });
  it("an older item without a trade or work package still loads, and an empty name is never stored", () => {
    assert.equal(takeoffItemSchema.safeParse({ id: "i1", name: "Fence", kind: "length", wastePercent: 0, note: "" }).success, true);
    assert.equal(takeoffItemSchema.safeParse({ id: "i1", name: "Fence", kind: "length", wastePercent: 0, note: "", trade: "  " }).success, false);
    assert.equal(takeoffItemSchema.safeParse({ id: "i1", name: "Fence", kind: "length", wastePercent: 0, note: "", trade: "Carpentry", workPackage: "WP-1" }).success, true);
  });
  it("both CSV exports carry Trade and WorkPackage only once an item has one, so earlier exports keep their exact columns", () => {
    const fence = state().addTakeoffItem({ name: "Fence", kind: "length" })!;
    state().addTakeoffItem({ name: "Rail", kind: "length" });
    const [r1, r2] = runs();
    state().bulkAssignTakeoff([r1], fence);
    const plain = takeoffItemsCsv(totalsNow(), "Synthetic");
    assert.doesNotMatch(plain, /Trade/);
    assert.doesNotMatch(takeoffEvidenceCsv(totalsNow(), { measurements: measurements(), sourceLinks: new Map() }), /Trade/);
    state().reclassifyTakeoffItems([fence], { field: "trade", to: "Fencing" });
    state().reclassifyTakeoffItems([fence], { field: "workPackage", to: "WP-1 Boundary" });
    const lines = takeoffItemsCsv(totalsNow(), "Synthetic").replace(/^﻿/, "").trim().split("\r\n");
    assert.match(lines[0], /,"Trade","WorkPackage"$/);
    assert.ok(lines.filter((line) => line.includes('"Fence"')).every((line) => line.endsWith('"Fencing","WP-1 Boundary"')));
    assert.ok(lines.filter((line) => line.includes('"Rail"') || line.includes('"(unassigned)"')).every((line) => line.endsWith('"",""')));
    const evidence = takeoffEvidenceCsv(totalsNow(), { measurements: measurements(), sourceLinks: new Map() }).replace(/^﻿/, "").trim().split("\r\n");
    assert.match(evidence[0], /,"Trade","WorkPackage"$/);
    const row = evidence.find((line) => line.includes(`"${r1.entityId}"`))!;
    assert.ok(row.endsWith('"Fencing","WP-1 Boundary"'), row);
    assert.ok(evidence.find((line) => line.includes(`"${r2.entityId}"`))!.endsWith('"",""'));
    assert.equal(lines[0].split(",").length, plain.replace(/^﻿/, "").split("\r\n")[0].split(",").length + 2);
  });
});
