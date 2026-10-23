import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionDrawing,
  createEmptyConstructionForm,
  createEmptyConstructionRfi,
  evaluateConstructionForm,
  type ConstructionForm,
} from "./constructionForm.ts";

const drawing = (drawingId = "A-101", revision = "C") => ({ ...createEmptyConstructionDrawing(), drawingId, revision });
const rfi = (over = {}) => ({
  ...createEmptyConstructionRfi(), rfiId: "RFI-1", subject: "Slab edge detail", raisedBy: "Site", raisedOn: "2026-10-01",
  drawingId: "A-101", drawingRevision: "C", ...over,
});
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({ ...createEmptyConstructionForm(), asOf: "2026-10-20", currentRevisions: [drawing()], rfis: [rfi()], ...over });
const answered = { status: "answered" as const, answeredBy: "Architect", answeredOn: "2026-10-05", responseText: "See detail 4" };

test("an empty worksheet reports nothing at all, not a zero", () => {
  assert.deepEqual(calculateConstructionForm(createEmptyConstructionForm()), { rfiRegister: null, submittalRegister: null, inspectionTestPlan: null, asBuiltMarkup: null, deliveryReceiving: null, crewTimesheets: null, siteSafety: null, progressClaims: null, temporaryWorksAndLifts: null, offlinePackage: null, syncConflicts: null, dailySiteReports: null, punchList: null });
});

test("RFIs are counted by status and an open one past its due date is overdue by whole days", () => {
  const result = calculateConstructionForm(form({ rfis: [rfi({ dueOn: "2026-10-10" }), rfi({ rfiId: "RFI-2", ...answered }), rfi({ rfiId: "RFI-3", ...answered, status: "closed", closedOn: "2026-10-08" })] }));
  assert.deepEqual(result.rfiRegister!.counts, { open: 1, answered: 1, closed: 1 });
  assert.deepEqual(result.rfiRegister!.issues, [{ kind: "overdue", rfiId: "RFI-1", dueOn: "2026-10-10", daysOverdue: 10 }]);
  assert.equal(result.rfiRegister!.status, "draft-unverified");
});

test("a question on a superseded revision, an unknown drawing and out-of-order dates are reported", () => {
  const result = calculateConstructionForm(form({ rfis: [
    rfi({ drawingRevision: "B" }),
    rfi({ rfiId: "RFI-2", drawingId: "Z-9" }),
    rfi({ rfiId: "RFI-3", ...answered, answeredOn: "2026-09-30" }),
    rfi({ rfiId: "RFI-4", ...answered, status: "closed", closedOn: "2026-10-04" }),
  ] }));
  assert.deepEqual(result.rfiRegister!.issues.map((issue) => issue.kind), ["superseded-revision", "unknown-drawing", "answered-before-raised", "closed-before-answered"]);
});

test("the date is the one typed: an RFI due today is not overdue, and the clock is never read", () => {
  const today = calculateConstructionForm(form({ rfis: [rfi({ dueOn: "2026-10-20" })] }));
  assert.deepEqual(today.rfiRegister!.issues, []);
  const later = calculateConstructionForm(form({ asOf: "2026-10-21", rfis: [rfi({ dueOn: "2026-10-20" })] }));
  assert.deepEqual(later.rfiRegister!.issues.map((issue) => issue.kind), ["overdue"]);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ asOf: "" }, /RFI register as-of date: enter the date as YYYY-MM-DD/],
    [{ asOf: "20/10/2026" }, /RFI register as-of date: enter the date as YYYY-MM-DD/],
    [{ asOf: "2026-02-30" }, /RFI register as-of date: that is not a real calendar date/],
    [{ rfis: [] }, /RFI register: enter at least one RFI/],
    [{ rfis: [rfi({ rfiId: " " })] }, /RFI 1 id: enter the identifier/],
    [{ rfis: [rfi({ raisedOn: "2026-13-01" })] }, /RFI 1 raised date: that is not a real calendar date/],
    [{ rfis: [rfi({ drawingRevision: "" })] }, /RFI 1 drawing revision: enter the identifier/],
    [{ rfis: [rfi({ dueOn: "soon" })] }, /RFI 1 due date: enter the date as YYYY-MM-DD/],
    [{ rfis: [rfi({ answeredBy: "Architect" })] }, /RFI 1: an open RFI cannot carry a response or a closing date/],
    [{ rfis: [rfi({ status: "answered" })] }, /RFI 1: an answered RFI needs a response/],
    [{ rfis: [rfi({ ...answered, closedOn: "2026-10-08" })] }, /RFI 1: an answered RFI has no closing date/],
    [{ rfis: [rfi({ ...answered, status: "closed" })] }, /RFI 1 closing date: enter the date as YYYY-MM-DD/],
    [{ rfis: [rfi({ ...answered, responseText: "" })] }, /RFI 1 response: enter the identifier/],
    [{ currentRevisions: [drawing("A-101", "")] }, /Current drawing 1 revision: enter the identifier/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank rows are skipped, and an RFI count is not changed by them", () => {
  const result = calculateConstructionForm(form({ currentRevisions: [drawing(), createEmptyConstructionDrawing()], rfis: [rfi(), createEmptyConstructionRfi()] }));
  assert.deepEqual(result.rfiRegister!.counts, { open: 1, answered: 0, closed: 0 });
});

test("the stored form schema is strict, and the screen helper never throws", () => {
  assert.throws(() => constructionFormSchema.parse({ ...createEmptyConstructionForm(), extra: 1 }));
  assert.throws(() => constructionFormSchema.parse({ ...createEmptyConstructionForm(), asOf: 5 }));
  const good = evaluateConstructionForm(form());
  assert.equal(good.error, "");
  assert.equal(good.result!.rfiRegister!.counts.open, 1);
  const bad = evaluateConstructionForm(form({ asOf: "" }));
  assert.equal(bad.result, null);
  assert.match(bad.error, /RFI register as-of date/);
});

test("calculating does not change the form it is given", () => {
  const given = form();
  const snapshot = JSON.stringify(given);
  calculateConstructionForm(given);
  assert.equal(JSON.stringify(given), snapshot);
});
