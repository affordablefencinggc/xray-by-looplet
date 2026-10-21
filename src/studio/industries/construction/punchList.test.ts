import assert from "node:assert/strict";
import test from "node:test";
import { checkPunchList } from "./punchList.ts";

const evidence = (attachmentId = "P1") => ({ attachmentId, sha256: "b".repeat(64), authorName: "Synthetic Inspector", capturedAt: "2026-10-21T10:00:00+10:00" });
const closure = () => ({ closedBy: "Synthetic Inspector", closedAt: "2026-10-21T10:05:00+10:00", evidence: [evidence()] });
const task = (over: Record<string, unknown> = {}) => ({
  taskId: "T1", title: "Patch plasterboard", location: { area: "Level 1 hall" }, assignee: "Synthetic Plasterer", status: "open", ...over,
});
const list = (tasks: unknown[], asOf = "2026-10-22") => ({ asOf, tasks });

test("counts by status and a clean list has no issues", () => {
  const result = checkPunchList(list([task(), task({ taskId: "T2", status: "in-progress" }), task({ taskId: "T3", status: "closed", closure: closure() })]));
  assert.deepEqual(result.counts, { open: 1, "in-progress": 1, closed: 1 });
  assert.deepEqual(result.issues, []);
  assert.equal(result.status, "draft-unverified");
});

test("a closed task without closure evidence is rejected", () => {
  assert.throws(() => checkPunchList(list([task({ status: "closed" })])));
  assert.throws(() => checkPunchList(list([task({ status: "closed", closure: { ...closure(), evidence: [] } })])));
});

test("evidence without an author or a real hash is rejected", () => {
  assert.throws(() => checkPunchList(list([task({ status: "closed", closure: { ...closure(), evidence: [{ ...evidence(), authorName: "" }] } })])));
  assert.throws(() => checkPunchList(list([task({ status: "closed", closure: { ...closure(), evidence: [{ ...evidence(), sha256: "short" }] } })])));
});

test("an open task cannot carry a closure", () => {
  assert.throws(() => checkPunchList(list([task({ status: "open", closure: closure() })])));
});

test("overdue counts whole days, due today is not overdue, closed tasks are never overdue", () => {
  const result = checkPunchList(list([
    task({ taskId: "T1", dueDate: "2026-10-20" }),
    task({ taskId: "T2", dueDate: "2026-10-22" }),
    task({ taskId: "T3", dueDate: "2026-10-01", status: "closed", closure: closure() }),
  ]));
  assert.deepEqual(result.issues, [{ kind: "overdue", taskId: "T1", dueDate: "2026-10-20", daysOverdue: 2 }]);
});

test("an open task with no assignee is flagged, a closed one is not", () => {
  const result = checkPunchList(list([task({ assignee: undefined }), task({ taskId: "T2", assignee: undefined, status: "closed", closure: closure() })]));
  assert.deepEqual(result.issues, [{ kind: "unassigned-open-task", taskId: "T1" }]);
});

test("a duplicate task id is reported once and counted once", () => {
  const result = checkPunchList(list([task(), task({ title: "Other" })]));
  assert.deepEqual(result.issues, [{ kind: "duplicate-task-id", taskId: "T1" }]);
  assert.equal(result.counts.open, 1);
});

test("impossible dates, empty lists, extra keys and a missing as-of date are rejected, input unchanged", () => {
  assert.throws(() => checkPunchList(list([task({ dueDate: "2026-13-01" })])));
  assert.throws(() => checkPunchList(list([task()], "2026-02-30")));
  assert.throws(() => checkPunchList(list([])));
  assert.throws(() => checkPunchList({ tasks: [task()] }));
  assert.throws(() => checkPunchList({ ...list([task()]), extra: 1 }));
  const input = list([task({ dueDate: "2026-10-20" })]);
  const snapshot = JSON.stringify(input);
  checkPunchList(input);
  assert.equal(JSON.stringify(input), snapshot);
});
