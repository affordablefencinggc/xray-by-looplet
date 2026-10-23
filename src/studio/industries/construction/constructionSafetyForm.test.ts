import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  constructionFormSchema,
  createEmptyConstructionForm,
  createEmptyConstructionSafetyObservation,
  createEmptyConstructionSafetyPermit,
  createEmptyConstructionSafetyWork,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";

const hash = "c".repeat(64);
const permit = (over = {}) => ({ ...createEmptyConstructionSafetyPermit(), permitId: "P1", permitType: "hot work", holder: "Welder", validFrom: "2026-10-20", validTo: "2026-10-22", conditions: "fire watch; extinguisher", acknowledgedConditions: "fire watch; extinguisher", issuedBy: "Supervisor", ...over });
const work = (over = {}) => ({ ...createEmptyConstructionSafetyWork(), workId: "W1", description: "Weld brackets", workDate: "2026-10-21", requiredPermitTypes: "hot work", ...over });
const observation = (over = {}) => ({ ...createEmptyConstructionSafetyObservation(), observationId: "O1", raisedOn: "2026-10-18", raisedBy: "Inspector", severity: "low" as const, description: "Loose cable", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({ ...createEmptyConstructionForm(), safetyAsOf: "2026-10-22", safetyPermits: [permit()], safetyWork: [work()], safetyObservations: [], ...over });

test("work covered by a fully acknowledged permit raises nothing, and a permit covers its first and last day", () => {
  const result = calculateConstructionForm(form({ safetyWork: [work({ workDate: "2026-10-20" }), work({ workId: "W2", workDate: "2026-10-22" })] }));
  assert.deepEqual(result.siteSafety!.issues, []);
  assert.equal(result.siteSafety!.permitCount, 1);
  assert.equal(result.rfiRegister, null);
  const after = calculateConstructionForm(form({ safetyWork: [work({ workDate: "2026-10-23" })] }));
  assert.deepEqual(after.siteSafety!.issues.map((issue) => issue.kind), ["work-without-a-covering-permit"]);
});

test("work that relies on a permit with an unacknowledged condition cannot rely on it yet", () => {
  const result = calculateConstructionForm(form({ safetyPermits: [permit({ acknowledgedConditions: "fire watch" })] }));
  const kinds: string[] = result.siteSafety!.issues.map((issue) => issue.kind);
  assert.deepEqual(kinds.sort(), ["permit-condition-not-acknowledged", "work-relies-on-permit-with-unacknowledged-conditions"]);
});

test("an acknowledgement of a condition the permit does not have is reported", () => {
  const result = calculateConstructionForm(form({ safetyPermits: [permit({ acknowledgedConditions: "fire watch; extinguisher; made up" })] }));
  assert.deepEqual(result.siteSafety!.issues, [{ kind: "acknowledgement-for-unknown-condition", permitId: "P1", condition: "made up" }]);
});

test("observations are counted, an open high-severity one is always reported, and overdue is by the typed date", () => {
  const result = calculateConstructionForm(form({ safetyObservations: [
    observation({ correctiveActionDueOn: "2026-10-12" }),
    observation({ observationId: "O2", severity: "high" }),
    observation({ observationId: "O3", closedOn: "2026-10-19", closedBy: "Foreman", evidenceSha256: hash }),
  ] }));
  assert.deepEqual(result.siteSafety!.observationCounts, { open: 2, closed: 1 });
  assert.deepEqual(result.siteSafety!.issues, [
    { kind: "open-observation-overdue", observationId: "O1", severity: "low", dueOn: "2026-10-12", daysOverdue: 10 },
    { kind: "open-high-severity-observation", observationId: "O2" },
  ]);
});

test("closing before raising is reported", () => {
  const result = calculateConstructionForm(form({ safetyObservations: [observation({ closedOn: "2026-10-17", closedBy: "Foreman", evidenceSha256: hash })] }));
  assert.deepEqual(result.siteSafety!.issues, [{ kind: "observation-closed-before-raised", observationId: "O1" }]);
});

test("bad values are refused in plain words naming the row and field", () => {
  const cases: Array<[Partial<ConstructionForm>, RegExp]> = [
    [{ safetyAsOf: "" }, /Site safety as-of date: enter the date as YYYY-MM-DD/],
    [{ safetyPermits: [], safetyWork: [], safetyObservations: [] }, /Site safety: enter at least one permit, piece of work or observation/],
    [{ safetyPermits: [permit({ permitId: " " })] }, /Permit 1 id: enter the identifier/],
    [{ safetyPermits: [permit({ validFrom: "2026-13-01" })] }, /Permit 1 valid from: that is not a real calendar date/],
    [{ safetyPermits: [permit({ validTo: "2026-10-19" })] }, /Permit 1 valid to: a permit cannot end before it starts/],
    [{ safetyPermits: [permit({ holder: "" })] }, /Permit 1 holder: enter the identifier/],
    [{ safetyPermits: [permit({ issuedBy: "" })] }, /Permit 1 issued by: enter the identifier/],
    [{ safetyWork: [work({ workDate: "soon" })] }, /Work 1 date: enter the date as YYYY-MM-DD/],
    [{ safetyWork: [work({ description: "" })] }, /Work 1 description: enter the identifier/],
    [{ safetyObservations: [observation({ raisedOn: "" })] }, /Observation 1 raised date: enter the date as YYYY-MM-DD/],
    [{ safetyObservations: [observation({ correctiveActionDueOn: "tomorrow" })] }, /Observation 1 corrective action due date: enter the date as YYYY-MM-DD/],
    [{ safetyObservations: [observation({ closedOn: "2026-10-19", closedBy: "Foreman" })] }, /Observation 1 closing evidence: enter the 64-character lowercase hex SHA-256/],
    [{ safetyObservations: [observation({ closedOn: "2026-10-19", closedBy: "", evidenceSha256: hash })] }, /Observation 1 closed by: enter the identifier/],
    [{ safetyObservations: [observation({ closedBy: "Foreman", evidenceSha256: hash })] }, /Observation 1 closed date: enter the date as YYYY-MM-DD/],
  ];
  for (const [over, message] of cases) assert.throws(() => calculateConstructionForm(form(over)), message);
});

test("blank rows are skipped and an older saved draft without safety fields still opens", () => {
  const blank = { ...createEmptyConstructionForm(), safetyPermits: [createEmptyConstructionSafetyPermit()], safetyWork: [createEmptyConstructionSafetyWork()], safetyObservations: [createEmptyConstructionSafetyObservation()] };
  assert.equal(calculateConstructionForm(blank).siteSafety, null);
  const { safetyAsOf, safetyPermits, safetyWork, safetyObservations, ...older } = createEmptyConstructionForm();
  void safetyAsOf; void safetyPermits; void safetyWork; void safetyObservations;
  const parsed = constructionFormSchema.parse(older);
  assert.deepEqual([parsed.safetyAsOf, parsed.safetyPermits, parsed.safetyWork, parsed.safetyObservations], ["", [], [], []]);
});

test("each site safety issue reads as one plain sentence", () => {
  assert.equal(constructionIssueSentence({ kind: "duplicate-permit-id", permitId: "P1" }), "Permit P1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "duplicate-work-id", workId: "W1" }), "Work W1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "duplicate-observation-id", observationId: "O1" }), "Observation O1 is listed more than once. Only the first entry is counted.");
  assert.equal(constructionIssueSentence({ kind: "work-without-a-covering-permit", workId: "W1", permitType: "hot work" }), "Work W1 needs a hot work permit, but none of that type covers its date.");
  assert.equal(constructionIssueSentence({ kind: "work-relies-on-permit-with-unacknowledged-conditions", workId: "W1", permitType: "hot work", permitIds: ["P1", "P2"] }), "Work W1 needs a hot work permit. P1, P2 covers its date, but not every condition on it has been acknowledged, so the work cannot rely on it yet.");
  assert.equal(constructionIssueSentence({ kind: "permit-condition-not-acknowledged", permitId: "P1", condition: "extinguisher" }), "Permit P1: the condition \"extinguisher\" has not been acknowledged.");
  assert.equal(constructionIssueSentence({ kind: "acknowledgement-for-unknown-condition", permitId: "P1", condition: "made up" }), "Permit P1: \"made up\" is acknowledged but is not one of the permit's conditions.");
  assert.equal(constructionIssueSentence({ kind: "observation-closed-before-raised", observationId: "O1" }), "Observation O1 is dated as closed before it was raised.");
  assert.equal(constructionIssueSentence({ kind: "open-observation-overdue", observationId: "O1", severity: "low", dueOn: "2026-10-12", daysOverdue: 10 }), "Observation O1 (low severity) had its corrective action due on 2026-10-12 and is still open, 10 days overdue.");
  assert.equal(constructionIssueSentence({ kind: "open-high-severity-observation", observationId: "O2" }), "Observation O2 is high severity and still open.");
});
