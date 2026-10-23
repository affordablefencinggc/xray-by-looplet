import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionForm,
  createEmptyConstructionPunchEvidence,
  createEmptyConstructionPunchTask,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";

const hash = "a".repeat(64);
const task = (over = {}) => ({ ...createEmptyConstructionPunchTask(), taskId: "T1", title: "Patch plaster", area: "Level 1", assignee: "Sam", status: "open" as const, ...over });
const closed = (over = {}) => task({ taskId: "T9", title: "Fix door", status: "closed" as const, closedBy: "Foreman", closedAt: "2026-10-20T15:00:00+10:00", ...over });
const evidence = (over = {}) => ({ ...createEmptyConstructionPunchEvidence(), taskId: "T9", attachmentId: "P1", sha256: hash, authorName: "Foreman", capturedAt: "2026-10-20T14:50:00+10:00", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({ ...createEmptyConstructionForm(), punchAsOf: "2026-10-22", punchTasks: [task(), closed()], punchEvidence: [evidence()], ...over });

test("tasks are counted by status, and a closed task keeps who closed it, when, and its evidence", () => {
  const result = calculateConstructionForm(form({ punchTasks: [task(), task({ taskId: "T2", status: "in-progress" }), closed()] }));
  assert.deepEqual(result.punchList!.counts, { open: 1, "in-progress": 1, closed: 1 });
  assert.deepEqual(result.punchList!.issues, []);
  assert.equal(result.punchList!.status, "draft-unverified");
  assert.equal(result.rfiRegister, null);
});

test("an open task past its due date is overdue by whole days, due today is not, and a closed task is never overdue", () => {
  const result = calculateConstructionForm(form({ punchTasks: [task({ dueDate: "2026-10-12" }), task({ taskId: "T2", dueDate: "2026-10-22" }), closed({ dueDate: "2026-10-01" })] }));
  assert.deepEqual(result.punchList!.issues, [{ kind: "overdue", taskId: "T1", dueDate: "2026-10-12", daysOverdue: 10 }]);
});

test("an open task with no one assigned is reported", () => {
  const result = calculateConstructionForm(form({ punchTasks: [task({ assignee: "" }), closed({ assignee: "" })] }));
  assert.deepEqual(result.punchList!.issues, [{ kind: "unassigned-open-task", taskId: "T1" }]);
});

test("a closed task needs who closed it, when, and at least one piece of evidence; an open one may carry none of them", () => {
  assert.throws(() => calculateConstructionForm(form({ punchEvidence: [] })), /Task 2: a closed task needs at least one piece of evidence/);
  assert.throws(() => calculateConstructionForm(form({ punchTasks: [task(), closed({ closedBy: "", closedAt: "" })] })), /Task 2: a closed task needs who closed it and when/);
  assert.throws(() => calculateConstructionForm(form({ punchTasks: [task({ closedBy: "Foreman" }), closed()] })), /Task 1: only a closed task may carry a closure or evidence/);
  assert.throws(() => calculateConstructionForm(form({ punchEvidence: [evidence(), evidence({ taskId: "T1", attachmentId: "P2" })] })), /Task 1: only a closed task may carry a closure or evidence/);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ punchAsOf: "" }, /Punch list as-of date: enter the date as YYYY-MM-DD/],
    [{ punchTasks: [], punchEvidence: [] }, /Punch list: enter at least one task/],
    [{ punchTasks: [task(), task()], punchEvidence: [] }, /Task 2: T1 is listed more than once/],
    [{ punchTasks: [task({ title: "" }), closed()] }, /Task 1 title: enter the identifier/],
    [{ punchTasks: [task({ area: " " }), closed()] }, /Task 1 area: enter the identifier/],
    [{ punchTasks: [task({ dueDate: "2026-02-30" }), closed()] }, /Task 1 due date: that is not a real calendar date/],
    [{ punchTasks: [task({ planX: "3" }), closed()] }, /Task 1 plan point: enter both x and y, or neither/],
    [{ punchTasks: [task({ planX: "abc", planY: "1" }), closed()] }, /Task 1 plan x: enter an explicit decimal value/],
    [{ punchTasks: [task(), closed({ closedAt: "2026-10-20 15:00" })] }, /Task 2 closing time: enter a real date and time with its time zone/],
    [{ punchEvidence: [evidence({ taskId: "T7" })] }, /Evidence 1 task: T7 is not in the list of tasks/],
    [{ punchEvidence: [evidence({ sha256: "nope" })] }, /Evidence 1 fingerprint: enter the 64-character lowercase hex SHA-256/],
    [{ punchEvidence: [evidence({ authorName: "" })] }, /Evidence 1 author: enter the identifier/],
    [{ punchEvidence: [evidence({ capturedAt: "" })] }, /Evidence 1 capture time: enter the date and time with its time zone/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("a plan point may be zero or negative, and blank rows are skipped", () => {
  const result = calculateConstructionForm(form({ punchTasks: [task({ planX: "0", planY: "-2.5" }), closed(), createEmptyConstructionPunchTask()] }));
  assert.deepEqual(result.punchList!.counts, { open: 1, "in-progress": 0, closed: 1 });
});

test("an older saved draft without punch list fields still opens", () => {
  const blank = { ...createEmptyConstructionForm(), punchTasks: [createEmptyConstructionPunchTask()], punchEvidence: [createEmptyConstructionPunchEvidence()] };
  assert.equal(calculateConstructionForm(blank).punchList, null);
  const { punchAsOf, punchTasks, punchEvidence, ...older } = createEmptyConstructionForm();
  void punchAsOf; void punchTasks; void punchEvidence;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.punchAsOf, parsed.punchTasks, parsed.punchEvidence], ["", [], []]);
});

test("each punch list issue reads as one plain sentence, and the RFI and submittal overdue sentences are unchanged", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-task-id", taskId: "T1" }), "Task T1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "unassigned-open-task", taskId: "T1" }), "Task T1 is still open and has no one assigned.");
  assert.equal(constructionIssueSentence({ kind: "overdue", taskId: "T1", dueDate: "2026-10-12", daysOverdue: 10 }), "Task T1 was due on 2026-10-12 and is still open, 10 days overdue.");
  assert.equal(constructionIssueSentence({ kind: "overdue", rfiId: "RFI-1", dueOn: "2026-10-10", daysOverdue: 10 }), "RFI RFI-1 was due on 2026-10-10 and is still open, 10 days overdue.");
  assert.equal(constructionIssueSentence({ kind: "overdue", submittalId: "SUB-1", dueOn: "2026-10-10", daysOverdue: 10 }), "Submittal SUB-1 had its review due on 2026-10-10 and is still in review, 10 days overdue.");
});
