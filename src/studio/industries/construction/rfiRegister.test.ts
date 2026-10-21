import assert from "node:assert/strict";
import test from "node:test";
import { checkRfiRegister } from "./rfiRegister.ts";

const rfi = (over: Record<string, unknown> = {}) => ({
  rfiId: "RFI-1", subject: "Slab edge detail", raisedBy: "Synthetic Builder", raisedOn: "2026-10-10",
  drawing: { drawingId: "S-101", revision: "B" }, status: "open", ...over,
});
const answered = (over: Record<string, unknown> = {}) => rfi({ status: "answered", response: { answeredBy: "Synthetic Engineer", answeredOn: "2026-10-12", text: "Use detail 4" }, ...over });
const closed = (over: Record<string, unknown> = {}) => answered({ status: "closed", closedOn: "2026-10-14", ...over });
const reg = (rfis: unknown[], asOf = "2026-10-22") => ({ asOf, currentRevisions: [{ drawingId: "S-101", revision: "B" }], rfis });

test("counts by status; a clean register has no issues and stays draft", () => {
  const result = checkRfiRegister(reg([rfi(), answered({ rfiId: "RFI-2" }), closed({ rfiId: "RFI-3" })]));
  assert.deepEqual(result.counts, { open: 1, answered: 1, closed: 1 });
  assert.deepEqual(result.issues, []);
  assert.equal(result.status, "draft-unverified");
});

test("a question must name drawing and revision, and the status fields must agree", () => {
  assert.throws(() => checkRfiRegister(reg([rfi({ drawing: { drawingId: "S-101" } })])));
  assert.throws(() => checkRfiRegister(reg([rfi({ drawing: { drawingId: "S-101", revision: " " } })])));
  assert.throws(() => checkRfiRegister(reg([rfi({ status: "answered" })])));
  assert.throws(() => checkRfiRegister(reg([answered({ status: "closed" })])));
  assert.throws(() => checkRfiRegister(reg([rfi({ response: { answeredBy: "X", answeredOn: "2026-10-12", text: "Y" } })])));
});

test("a question asked on a superseded revision is flagged, an unknown drawing too", () => {
  const result = checkRfiRegister({ asOf: "2026-10-22", currentRevisions: [{ drawingId: "S-101", revision: "C" }], rfis: [rfi(), rfi({ rfiId: "RFI-2", drawing: { drawingId: "A-9", revision: "A" } })] });
  assert.deepEqual(result.issues, [
    { kind: "superseded-revision", rfiId: "RFI-1", drawingId: "S-101", askedRevision: "B", currentRevision: "C" },
    { kind: "unknown-drawing", rfiId: "RFI-2", drawingId: "A-9" },
  ]);
});

test("revisions match as exact text", () => {
  const result = checkRfiRegister({ asOf: "2026-10-22", currentRevisions: [{ drawingId: "S-101", revision: "B" }], rfis: [rfi({ drawing: { drawingId: "S-101", revision: "b" } })] });
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["superseded-revision"]);
});

test("dates out of order are reported", () => {
  const result = checkRfiRegister(reg([
    answered({ response: { answeredBy: "X", answeredOn: "2026-10-09", text: "Y" } }),
    closed({ rfiId: "RFI-2", closedOn: "2026-10-11" }),
  ]));
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["answered-before-raised", "closed-before-answered"]);
});

test("overdue counts whole days only for open questions; due today is not overdue", () => {
  const result = checkRfiRegister(reg([
    rfi({ dueOn: "2026-10-20" }),
    rfi({ rfiId: "RFI-2", dueOn: "2026-10-22" }),
    answered({ rfiId: "RFI-3", dueOn: "2026-10-01" }),
  ]));
  assert.deepEqual(result.issues, [{ kind: "overdue", rfiId: "RFI-1", dueOn: "2026-10-20", daysOverdue: 2 }]);
});

test("a duplicate id is reported once and counted once", () => {
  const result = checkRfiRegister(reg([rfi(), rfi({ subject: "Other" })]));
  assert.deepEqual(result.issues, [{ kind: "duplicate-rfi-id", rfiId: "RFI-1" }]);
  assert.equal(result.counts.open, 1);
});

test("impossible dates, empty registers and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkRfiRegister(reg([rfi({ raisedOn: "2026-02-30" })])));
  assert.throws(() => checkRfiRegister(reg([])));
  assert.throws(() => checkRfiRegister({ ...reg([rfi()]), extra: 1 }));
  assert.throws(() => checkRfiRegister({ currentRevisions: [], rfis: [rfi()] }));
  const input = reg([rfi({ dueOn: "2026-10-20" })]);
  const snapshot = JSON.stringify(input);
  checkRfiRegister(input);
  assert.equal(JSON.stringify(input), snapshot);
});
