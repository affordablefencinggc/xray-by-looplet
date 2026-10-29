import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createUnverifiedCalibration } from "./calibration.ts";
import { createDefaultJob } from "./domain.ts";
import { handleStudioKeyDown, type KeyboardShortcutActions } from "./shortcuts.ts";
import { selectionIds, useStudio } from "./store.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";

const SHA = "d".repeat(64);
const provenance = { method: "test", evidence: "Supplied for this test.", documentId: "doc-test", sourceSha256: SHA };

function freshStore() {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 2, source: "web", sha256: SHA };
  job.activeDocumentId = "doc-test";
  job.calibrations = [0, 1].map((sheet) => ({
    ...createUnverifiedCalibration(sheet), coordinateSpace: "source-page-v1" as const,
  }));
  useStudio.setState({
    job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1,
    calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null,
    pending: [], markups: [], selectedRunId: null, selectedGateId: null, selectedAreaId: null,
    selectedVertexIndex: null, multiSelectedIds: [], tool: "none", traceUndoStack: [], traceRedoStack: [],
  });
  useStudio.getState().ingestCalibrationCandidate({
    id: "declared", source: "declared", metresPerUnit: 0.5, confidence: 0.95, provenance,
  });
  useStudio.getState().lockCurrentCalibration();
  assert.equal(useStudio.getState().currentCalibration.locked, true);
}

const S = () => useStudio.getState();
const annotations = (kind?: string) => (S().job.annotations ?? []).filter((a) => !kind || a.kind === kind);

function marker(x: number, y: number) { S().setTool("marker"); S().addPoint({ x, y }); S().setTool("none"); }
function run(points: Array<[number, number]>) {
  S().setTool("length");
  for (const [x, y] of points) S().addPoint({ x, y });
  S().commitPending();
  S().setTool("none");
}
function area(points: Array<[number, number]>) {
  S().setTool("area");
  for (const [x, y] of points) S().addPoint({ x, y });
  S().commitPending();
  S().setTool("none");
}
const SQUARE: Array<[number, number]> = [[0, 0], [100, 0], [100, 100], [0, 100]];

describe("undo covers drawn annotations", () => {
  beforeEach(freshStore);

  it("undoes and redoes a marker", () => {
    marker(10, 10);
    assert.equal(annotations("marker").length, 1);
    S().undoTrace();
    assert.equal(annotations("marker").length, 0);
    assert.equal(S().markups.some((m) => m.kind === "marker"), false);
    S().redoTrace();
    assert.equal(annotations("marker").length, 1);
    assert.equal(S().markups.some((m) => m.kind === "marker"), true);
  });

  it("undoes and redoes an area", () => {
    area(SQUARE);
    assert.equal(annotations("area").length, 1);
    S().undoTrace();
    assert.equal(annotations("area").length, 0);
    S().redoTrace();
    assert.equal(annotations("area").length, 1);
  });

  it("undoes a hand drawn trace", () => {
    S().setTool("sketch");
    S().addPoint({ x: 0, y: 0 }); S().addPoint({ x: 50, y: 0 });
    S().commitPending();
    assert.equal(annotations("sketch").length, 1);
    S().undoTrace();
    assert.equal(annotations("sketch").length, 0);
  });

  it("undoes the removal of an annotation, bringing it back unchanged", () => {
    marker(10, 10);
    const before = JSON.stringify(annotations("marker")[0]);
    S().removeMarkup(annotations("marker")[0].id);
    assert.equal(annotations("marker").length, 0);
    S().undoTrace();
    assert.equal(JSON.stringify(annotations("marker")[0]), before);
  });

  it("walks back in the order things were done, across runs, areas and markers", () => {
    run([[0, 0], [100, 0]]);
    marker(10, 10);
    area(SQUARE);
    assert.deepEqual([S().job.runs.length, annotations("marker").length, annotations("area").length], [1, 1, 1]);
    S().undoTrace();
    assert.deepEqual([S().job.runs.length, annotations("marker").length, annotations("area").length], [1, 1, 0]);
    S().undoTrace();
    assert.deepEqual([S().job.runs.length, annotations("marker").length, annotations("area").length], [1, 0, 0]);
    S().undoTrace();
    assert.deepEqual([S().job.runs.length, annotations("marker").length, annotations("area").length], [0, 0, 0]);
    S().redoTrace(); S().redoTrace(); S().redoTrace();
    assert.deepEqual([S().job.runs.length, annotations("marker").length, annotations("area").length], [1, 1, 1]);
  });

  it("a new action after an undo clears what could have been redone", () => {
    marker(10, 10);
    S().undoTrace();
    marker(50, 50);
    assert.equal(S().traceRedoStack.length, 0);
    S().redoTrace();
    assert.equal(annotations("marker").length, 1);
  });

  it("every undo is itself a recorded revision, not a rewrite of history", () => {
    marker(10, 10);
    const revisions = S().job.revision;
    S().undoTrace();
    const after = S().job.revision;
    assert.ok(after > revisions, `${revisions} -> ${after}`);
  });

  it("undo does nothing, quietly, when there is nothing to undo", () => {
    S().undoTrace();
    S().redoTrace();
    assert.equal(S().traceError, null);
  });

  it("an undone area that was selected is no longer selected", () => {
    area(SQUARE);
    const id = annotations("area")[0].id;
    S().selectSourceArea(id);
    assert.equal(S().selectedAreaId, id);
    S().undoTrace();
    assert.equal(S().selectedAreaId, null);
  });
});

describe("group selection and delete", () => {
  beforeEach(freshStore);

  it("Ctrl-click toggles items in and out of the group", () => {
    marker(10, 10); marker(60, 60);
    const [a, b] = annotations("marker").map((m) => m.id);
    S().toggleMultiSelect(a);
    S().toggleMultiSelect(b);
    assert.deepEqual(S().multiSelectedIds, [a, b]);
    S().toggleMultiSelect(a);
    assert.deepEqual(S().multiSelectedIds, [b]);
  });

  it("the first Ctrl-click keeps the run that was already selected", () => {
    run([[0, 0], [100, 0]]);
    marker(10, 10);
    const runId = S().job.runs[0].id;
    S().selectRun(runId);
    S().toggleMultiSelect(annotations("marker")[0].id);
    assert.deepEqual(new Set(S().multiSelectedIds), new Set([runId, annotations("marker")[0].id]));
    assert.equal(S().selectedRunId, null);
  });

  it("ignores ids that are not on this drawing", () => {
    S().toggleMultiSelect("nothing-here");
    assert.deepEqual(S().multiSelectedIds, []);
  });

  it("a plain click on a marker selects only that marker; a plain run click clears the group", () => {
    marker(10, 10); marker(60, 60);
    const [a, b] = annotations("marker").map((m) => m.id);
    S().toggleMultiSelect(a); S().toggleMultiSelect(b);
    S().selectMarker(a);
    assert.deepEqual(S().multiSelectedIds, [a]);
    run([[0, 0], [100, 0]]);
    S().selectRun(S().job.runs[0].id);
    assert.deepEqual(S().multiSelectedIds, []);
  });

  it("Delete removes a mixed group in ONE undoable step, and undo restores it all", () => {
    run([[0, 0], [100, 0]]);
    marker(10, 10); marker(60, 60);
    area(SQUARE);
    const ids = [S().job.runs[0].id, ...annotations("marker").map((m) => m.id), annotations("area")[0].id];
    S().clearSelection();
    ids.forEach((id) => S().toggleMultiSelect(id));
    const depth = S().traceUndoStack.length;
    S().removeSelection();
    assert.deepEqual([S().job.runs.length, annotations().length], [0, 0]);
    assert.equal(S().traceUndoStack.length, depth + 1, "one history step for the whole group");
    assert.deepEqual(S().multiSelectedIds, []);
    S().undoTrace();
    assert.deepEqual([S().job.runs.length, annotations("marker").length, annotations("area").length], [1, 2, 1]);
    S().redoTrace();
    assert.deepEqual([S().job.runs.length, annotations().length], [0, 0]);
  });

  it("deleting a run takes its gates with it, and undo brings both back", () => {
    run([[0, 0], [100, 0]]);
    const runId = S().job.runs[0].id;
    S().selectRun(runId);
    S().setTool("count");
    S().addPoint({ x: 50, y: 0 });
    S().setTool("none");
    assert.equal(S().job.gates.length, 1);
    S().selectRun(runId);
    S().removeSelection();
    assert.deepEqual([S().job.runs.length, S().job.gates.length], [0, 0]);
    S().undoTrace();
    assert.deepEqual([S().job.runs.length, S().job.gates.length], [1, 1]);
  });

  it("deletes the single selection when no group is picked", () => {
    marker(10, 10);
    S().selectMarker(annotations("marker")[0].id);
    S().removeSelection();
    assert.equal(annotations("marker").length, 0);
  });

  it("does nothing, quietly, with nothing selected", () => {
    marker(10, 10);
    const depth = S().traceUndoStack.length;
    S().removeSelection();
    assert.equal(annotations("marker").length, 1);
    assert.equal(S().traceUndoStack.length, depth);
    assert.equal(S().traceError, null);
  });

  it("a deleted item never stays in the group", () => {
    marker(10, 10); marker(60, 60);
    const [a, b] = annotations("marker").map((m) => m.id);
    S().toggleMultiSelect(a); S().toggleMultiSelect(b);
    S().removeMarkup(a);
    assert.deepEqual(S().multiSelectedIds, [b]);
    S().undoTrace();
    assert.deepEqual(S().multiSelectedIds, [b], "undo does not silently reselect");
  });

  it("clearSelection empties everything", () => {
    marker(10, 10);
    S().selectMarker(annotations("marker")[0].id);
    S().clearSelection();
    assert.deepEqual([S().multiSelectedIds, S().selectedRunId, S().selectedAreaId], [[], null, null]);
  });
});

describe("the trace in progress", () => {
  beforeEach(freshStore);
  it("undoLastPoint takes back one point at a time", () => {
    S().setTool("length");
    S().addPoint({ x: 0, y: 0 }); S().addPoint({ x: 50, y: 0 }); S().addPoint({ x: 90, y: 20 });
    S().undoLastPoint();
    assert.equal(S().pending.length, 2);
    S().undoLastPoint(); S().undoLastPoint(); S().undoLastPoint();
    assert.equal(S().pending.length, 0);
  });
});

describe("keyboard", () => {
  function press(key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }> = {}, over: Partial<KeyboardShortcutActions> = {}) {
    const log: string[] = [];
    let prevented = false;
    const { projectId: suppliedProjectId, ...actionOverrides } = over;
    const actions: KeyboardShortcutActions = {
      setPane: (p) => log.push(`pane:${p}`), setTool: (t) => log.push(`tool:${t}`),
      toggleSnapping: () => log.push("snap"), cycleAngleLock: () => log.push("angle"),
      clearPending: () => log.push("clearPending"), commitPending: () => log.push("commit"), pendingLength: 0,
      undo: () => log.push("undo"), redo: () => log.push("redo"), undoLastPoint: () => log.push("undoLastPoint"),
      deleteSelection: () => log.push("delete"), clearSelection: () => log.push("clearSelection"), hasSelection: false,
      ...actionOverrides,
      projectId: suppliedProjectId ?? "undo-selection-test",
    };
    handleStudioKeyDown({ key, preventDefault: () => { prevented = true; }, ...mods }, actions, []);
    return { log, prevented };
  }

  it("Ctrl+Z undoes, Cmd+Z too; Ctrl+Shift+Z and Ctrl+Y redo", () => {
    assert.deepEqual(press("z", { ctrlKey: true }).log, ["undo"]);
    assert.deepEqual(press("z", { metaKey: true }).log, ["undo"]);
    assert.deepEqual(press("Z", { ctrlKey: true, shiftKey: true }).log, ["redo"]);
    assert.deepEqual(press("y", { ctrlKey: true }).log, ["redo"]);
    assert.equal(press("z", { ctrlKey: true }).prevented, true);
  });

  it("Ctrl+Z takes back the last point first while a trace is in progress", () => {
    assert.deepEqual(press("z", { ctrlKey: true }, { pendingLength: 2 }).log, ["undoLastPoint"]);
    assert.deepEqual(press("Z", { ctrlKey: true, shiftKey: true }, { pendingLength: 2 }).log, ["redo"]);
  });

  it("other Ctrl/Cmd/Alt combinations are left to the browser, not treated as tool keys", () => {
    for (const key of ["a", "s", "l", "c", "m", "k", "o"]) {
      const r = press(key, { ctrlKey: true });
      assert.deepEqual(r.log, [], `Ctrl+${key}`);
      assert.equal(r.prevented, false, `Ctrl+${key} must not be swallowed`);
    }
    assert.deepEqual(press("l", { altKey: true }).log, []);
    assert.deepEqual(press("z", { ctrlKey: true, altKey: true }).log, []);
  });

  it("Delete removes the selection only when something is selected", () => {
    assert.deepEqual(press("Delete", {}, { hasSelection: true }).log, ["delete"]);
    assert.deepEqual(press("Backspace", {}, { hasSelection: true }).log, ["delete"]);
    const none = press("Delete", {}, { hasSelection: false });
    assert.deepEqual(none.log, []);
    assert.equal(none.prevented, false);
  });

  it("Delete/Backspace take back the last point of a trace in progress before touching a selection", () => {
    assert.deepEqual(press("Backspace", {}, { pendingLength: 3, hasSelection: true }).log, ["undoLastPoint"]);
  });

  it("Escape also clears the selection", () => {
    assert.deepEqual(press("Escape").log, ["clearPending", "clearSelection", "tool:none"]);
  });

  it("plain tool keys still work", () => {
    assert.deepEqual(press("k").log, ["pane:measure", "tool:marker"]);
    assert.deepEqual(press("o").log, ["angle"]);
  });
});

// -- regressions found by independent review -----------------------------------

describe("undo never overwrites a later edit", () => {
  beforeEach(freshStore);
  const spec = (id: string) => S().job.runs.find((r) => r.id === id)!.specification;

  it("restoring a deleted run leaves a later edit to another run alone", () => {
    run([[0, 0], [100, 0]]); run([[0, 50], [100, 50]]);
    const [a, b] = S().job.runs.map((r) => r.id);
    S().selectRun(a); S().removeSelection();
    S().updateRunSpecification(b, S().job.runs.find((r) => r.id === b)!.revision!, { profile: "client confirmed 1.8m" });
    assert.equal(spec(b).profile, "client confirmed 1.8m");
    S().undoTrace();
    assert.equal(S().job.runs.length, 2, "the deleted run is back");
    assert.equal(spec(b).profile, "client confirmed 1.8m", "the later edit survived the undo");
    assert.equal(S().traceError, null);
  });

  it("the same holds for redo", () => {
    run([[0, 0], [100, 0]]); run([[0, 50], [100, 50]]);
    const [a, b] = S().job.runs.map((r) => r.id);
    S().selectRun(a); S().removeSelection();
    S().undoTrace();
    S().updateRunSpecification(b, S().job.runs.find((r) => r.id === b)!.revision!, { profile: "edited after undo" });
    S().redoTrace();
    assert.equal(S().job.runs.length, 1);
    assert.equal(spec(b).profile, "edited after undo");
  });

  it("a step on a run that was edited afterwards is skipped with a reason, and earlier steps stay reachable", () => {
    marker(10, 10);
    run([[0, 0], [100, 0]]);
    const id = S().job.runs[0].id;
    S().moveRunVertex(id, 1, { x: 100, y: 30 });
    S().updateRunSpecification(id, S().job.runs[0].revision!, { profile: "later edit" });
    const depth = S().traceUndoStack.length;
    S().undoTrace();
    assert.match(S().traceError ?? "", /changed after that step/);
    assert.equal(spec(id).profile, "later edit", "nothing was overwritten");
    assert.equal(S().traceUndoStack.length, depth - 1, "the unusable step was dropped, not left blocking");
    S().undoTrace();
    S().undoTrace();
    assert.equal(annotations("marker").length, 0, "earlier steps are still reachable");
  });

  it("undo then redo of an ordinary vertex move still round-trips exactly", () => {
    run([[0, 0], [100, 0]]);
    const id = S().job.runs[0].id;
    S().moveRunVertex(id, 1, { x: 100, y: 30 });
    const moved = JSON.stringify(S().job.runs[0].points);
    S().undoTrace();
    assert.notEqual(JSON.stringify(S().job.runs[0].points), moved);
    S().redoTrace();
    assert.equal(JSON.stringify(S().job.runs[0].points), moved);
    S().undoTrace(); S().undoTrace();
    assert.equal(S().job.runs.length, 0);
  });
});

describe("undo keeps takeoff assignments", () => {
  beforeEach(freshStore);
  it("a restored item is assigned again even if another assignment pruned it meanwhile", () => {
    marker(10, 10); marker(60, 60);
    const [a, b] = annotations("marker").map((m) => m.id);
    const posts = S().addTakeoffItem({ name: "Posts", kind: "count", wastePercent: 0 })!;
    S().assignTakeoffItem("marker", a, posts);
    S().removeMarkup(a);
    S().assignTakeoffItem("marker", b, posts);
    // T-14: assigning b is now a step of its own, so the first undo takes it back and the second restores the marker.
    S().undoTrace();
    assert.equal((S().job.takeoffAssignments ?? []).some((x) => x.entityId === b), false, "the later assignment is undone first");
    S().undoTrace();
    const mine = (S().job.takeoffAssignments ?? []).filter((x) => x.entityId === a);
    assert.equal(mine.length, 1, "the marker is back on its takeoff line");
    assert.equal(mine[0].itemId, posts);
    assert.equal((S().job.takeoffAssignments ?? []).length, 1);
  });
  it("a group delete restores every assignment", () => {
    marker(10, 10); marker(60, 60);
    const ids = annotations("marker").map((m) => m.id);
    const posts = S().addTakeoffItem({ name: "Posts", kind: "count", wastePercent: 0 })!;
    ids.forEach((id) => S().assignTakeoffItem("marker", id, posts));
    S().clearSelection(); ids.forEach((id) => S().toggleMultiSelect(id));
    S().removeSelection();
    S().undoTrace();
    assert.equal((S().job.takeoffAssignments ?? []).length, 2);
  });
  it("does not resurrect an assignment whose line has been deleted", () => {
    marker(10, 10);
    const id = annotations("marker")[0].id;
    const posts = S().addTakeoffItem({ name: "Posts", kind: "count", wastePercent: 0 })!;
    S().assignTakeoffItem("marker", id, posts);
    S().removeMarkup(id);
    S().removeTakeoffItem(posts);
    S().undoTrace();
    assert.equal((S().job.takeoffAssignments ?? []).length, 0);
  });
});

describe("selection only ever acts on what is on screen", () => {
  beforeEach(freshStore);
  it("a group picked on one sheet is dropped when the sheet changes, and Delete then does nothing", () => {
    marker(10, 10);
    S().selectMarker(annotations("marker")[0].id);
    S().setSheet(1);
    assert.deepEqual(S().multiSelectedIds, []);
    S().removeSelection();
    assert.equal(annotations("marker").length, 1);
  });
  it("a selected area on another sheet is dropped too", () => {
    area(SQUARE);
    S().selectSourceArea(annotations("area")[0].id);
    S().setSheet(1);
    assert.equal(S().selectedAreaId, null);
  });
  it("selectionIds ignores anything not on the open sheet even if a stale id is present", () => {
    marker(10, 10);
    const id = annotations("marker")[0].id;
    useStudio.setState({ multiSelectedIds: [id], sheet: 1 });
    assert.deepEqual(selectionIds(S()), []);
  });
  it("Delete on a selected gate removes the gate only, never its run", () => {
    run([[0, 0], [100, 0]]);
    S().selectRun(S().job.runs[0].id);
    S().setTool("count"); S().addPoint({ x: 50, y: 0 }); S().setTool("none");
    S().selectGate(S().job.gates[0].id);
    S().removeSelection();
    assert.deepEqual([S().job.runs.length, S().job.gates.length], [1, 0]);
    S().undoTrace();
    assert.deepEqual([S().job.runs.length, S().job.gates.length], [1, 1]);
  });
  it("selecting a gate leaves no hidden group behind", () => {
    run([[0, 0], [100, 0]]);
    marker(10, 10);
    S().selectRun(S().job.runs[0].id);
    S().setTool("count"); S().addPoint({ x: 50, y: 0 }); S().setTool("none");
    S().selectMarker(annotations("marker")[0].id);
    S().selectGate(S().job.gates[0].id);
    assert.deepEqual(S().multiSelectedIds, []);
  });
  it("the first Ctrl-click after selecting a gate does not silently add its run", () => {
    run([[0, 0], [100, 0]]);
    marker(10, 10);
    S().selectRun(S().job.runs[0].id);
    S().setTool("count"); S().addPoint({ x: 50, y: 0 }); S().setTool("none");
    const gateId = S().job.gates[0].id;
    S().selectGate(gateId);
    S().toggleMultiSelect(annotations("marker")[0].id);
    assert.deepEqual(new Set(S().multiSelectedIds), new Set([gateId, annotations("marker")[0].id]));
  });
});

describe("what undo says", () => {
  beforeEach(freshStore);
  it("names the step and its sheet", () => {
    marker(10, 10);
    S().undoTrace();
    assert.match(S().historyNote ?? "", /^Undid: Saved Mark 01 on sheet 1\.$/);
    S().redoTrace();
    assert.match(S().historyNote ?? "", /^Redid: Saved Mark 01 on sheet 1\.$/);
  });
  it("adds the sheet when the step text does not name one", () => {
    run([[0, 0], [100, 0]]);
    S().selectRun(S().job.runs[0].id); S().removeSelection(); S().undoTrace();
    assert.match(S().historyNote ?? "", /^Undid: .*\(sheet 1\)\.$/);
  });
  it("is cleared when the sheet changes", () => {
    marker(10, 10); S().undoTrace();
    S().setSheet(1);
    assert.equal(S().historyNote, null);
  });
});

describe("keyboard layouts", () => {
  const base = { setPane: () => {}, setTool: () => {}, projectId: "undo-selection-test", toggleSnapping: () => {}, cycleAngleLock: () => {}, clearPending: () => {}, commitPending: () => {}, pendingLength: 0 };
  it("Ctrl+Z is the Z key even where the letter is not Latin", () => {
    const log: string[] = [];
    const actions: KeyboardShortcutActions = { ...base, undo: () => log.push("undo"), redo: () => log.push("redo") };
    handleStudioKeyDown({ key: "я", code: "KeyZ", ctrlKey: true, preventDefault: () => {} }, actions, []);
    handleStudioKeyDown({ key: "н", code: "KeyY", ctrlKey: true, preventDefault: () => {} }, actions, []);
    assert.deepEqual(log, ["undo", "redo"]);
  });
  it("AltGr (Ctrl+Alt on Windows) typing a character is left alone", () => {
    const log: string[] = [];
    const actions: KeyboardShortcutActions = { ...base, undo: () => log.push("undo") };
    handleStudioKeyDown({ key: "ż", code: "KeyZ", ctrlKey: true, altKey: true, preventDefault: () => {} }, actions, []);
    assert.deepEqual(log, []);
  });
});
