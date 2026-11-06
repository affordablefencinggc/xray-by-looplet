import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateConstructionForm,
  createEmptyConstructionForm,
  createEmptyConstructionSafetyObservation,
  createEmptyConstructionSafetyPermit,
  createEmptyConstructionSafetyWork,
  type ConstructionForm,
} from "./constructionForm.ts";
import { constructionIssueSentence } from "./constructionIssueText.ts";
import { safetyVisibilityIssues, safetyVisibilitySentence } from "./safetyVisibility.ts";
import { EMPTY_PROJECT_RECORDS, type IndustryProjectRecords, type ProjectSupportingDocument } from "../projectRecords.ts";

// F-11 "Expired permits and unresolved hazards remain visible". Before this suite the safety result said nothing about a permit
// past its last day unless work needed it, and counted an open low or medium observation without naming it, so a worksheet with
// an expired permit and an open hazard read "No issues reported by this check."
const hash = "c".repeat(64);
const permit = (over = {}) => ({ ...createEmptyConstructionSafetyPermit(), permitId: "P1", permitType: "hot work", holder: "Welder", validFrom: "2026-10-01", validTo: "2026-10-22", conditions: "", acknowledgedConditions: "", issuedBy: "Supervisor", ...over });
const work = (over = {}) => ({ ...createEmptyConstructionSafetyWork(), workId: "W1", description: "Weld brackets", workDate: "2026-10-21", requiredPermitTypes: "hot work", ...over });
const observation = (over = {}) => ({ ...createEmptyConstructionSafetyObservation(), observationId: "O1", raisedOn: "2026-10-18", raisedBy: "Inspector", severity: "medium" as const, description: "Loose cable", ...over });
const form = (over: Partial<ConstructionForm> = {}): ConstructionForm => ({ ...createEmptyConstructionForm(), safetyAsOf: "2026-10-25", safetyPermits: [permit()], safetyWork: [], safetyObservations: [], ...over });
const sentences = (f: ConstructionForm, records?: IndustryProjectRecords) => calculateConstructionForm(f, records).siteSafety!.issues.map(constructionIssueSentence);

const p = (permitId: string, validTo: string, permitType = "hot work") => ({ permitId, permitType, validTo });
const o = (observationId: string, over: Record<string, unknown> = {}) => ({ observationId, raisedOn: "2026-10-18", severity: "medium" as const, ...over });

test("a permit past its last day is named with how many days ago; its last day itself is not expired", () => {
  assert.deepEqual(safetyVisibilityIssues({ asOf: "2026-10-25", permits: [p("P1", "2026-10-22")], observations: [] }),
    [{ kind: "permit-expired", permitId: "P1", permitType: "hot work", validTo: "2026-10-22", daysExpired: 3 }]);
  assert.deepEqual(safetyVisibilityIssues({ asOf: "2026-10-22", permits: [p("P1", "2026-10-22")], observations: [] }), [], "valid to the as-of date covers that day");
  assert.deepEqual(safetyVisibilityIssues({ asOf: "2026-10-23", permits: [p("P1", "2026-10-22")], observations: [] }).map((issue) => (issue as { daysExpired: number }).daysExpired), [1]);
  assert.deepEqual(safetyVisibilityIssues({ asOf: "2026-10-25", permits: [p("P1", "2026-10-26")], observations: [] }), [], "a valid permit is not named");
  assert.deepEqual(safetyVisibilityIssues({ asOf: "2026-10-25", permits: [p("P1", "2019-01-01")], observations: [] }).map((issue) => (issue as { daysExpired: number }).daysExpired), [2854], "expired by years");
});

test("each expired permit is named once, in the order entered, and a repeated permit id counts once", () => {
  const issues = safetyVisibilityIssues({ asOf: "2026-10-25", permits: [p("P1", "2026-10-22"), p("P2", "2026-12-01"), p("P3", "2026-10-01", "height"), p("P1", "2026-09-01")], observations: [] });
  assert.deepEqual(issues.map((issue) => (issue as { permitId: string }).permitId), ["P1", "P3"]);
});

test("every open observation is named once: a high one and an overdue one already are, the rest are named here", () => {
  const issues = safetyVisibilityIssues({ asOf: "2026-10-25", permits: [], observations: [
    o("O1", { severity: "high" }),
    o("O2", { severity: "low", correctiveActionDueOn: "2026-10-20" }),
    o("O3", { severity: "medium" }),
    o("O4", { severity: "low", correctiveActionDueOn: "2026-10-25" }),
    o("O5", { severity: "medium", correctiveActionDueOn: "2026-11-30" }),
    o("O6", { closure: { closedOn: "2026-10-19" } }),
    o("O3", { severity: "low" }),
  ] });
  assert.deepEqual(issues, [
    { kind: "observation-still-open", observationId: "O3", severity: "medium", raisedOn: "2026-10-18", dueOn: null },
    { kind: "observation-still-open", observationId: "O4", severity: "low", raisedOn: "2026-10-18", dueOn: "2026-10-25" },
    { kind: "observation-still-open", observationId: "O5", severity: "medium", raisedOn: "2026-10-18", dueOn: "2026-11-30" },
  ]);
});

test("the two new sentences, and a kind that is not theirs is left to the other sentences", () => {
  assert.equal(safetyVisibilitySentence({ kind: "permit-expired", permitId: "P1", permitType: "hot work", validTo: "2026-10-22", daysExpired: 3 }), "Permit P1 (hot work) was valid to 2026-10-22 and has expired, 3 days before the as-of date.");
  assert.equal(safetyVisibilitySentence({ kind: "permit-expired", permitId: "P1", permitType: "hot work", validTo: "2026-10-24", daysExpired: 1 }), "Permit P1 (hot work) was valid to 2026-10-24 and has expired, 1 day before the as-of date.");
  assert.equal(safetyVisibilitySentence({ kind: "observation-still-open", observationId: "O2", severity: "medium", raisedOn: "2026-10-18", dueOn: null }), "Observation O2 (medium severity) was raised on 2026-10-18 and is still open, with no corrective action date.");
  assert.equal(safetyVisibilitySentence({ kind: "observation-still-open", observationId: "O4", severity: "low", raisedOn: "2026-10-18", dueOn: "2026-11-30" }), "Observation O4 (low severity) was raised on 2026-10-18 and is still open, with its corrective action due on 2026-11-30.");
  assert.equal(safetyVisibilitySentence({ kind: "open-high-severity-observation", observationId: "O1" }), null);
  assert.equal(constructionIssueSentence({ kind: "permit-expired", permitId: "P1", permitType: "hot work", validTo: "2026-10-22", daysExpired: 3 }), "Permit P1 (hot work) was valid to 2026-10-22 and has expired, 3 days before the as-of date.");
  assert.equal(constructionIssueSentence({ kind: "open-high-severity-observation", observationId: "O1" }), "Observation O1 is high severity and still open.");
});

test("the worksheet names an expired permit that no work needs, and says nothing for a valid one", () => {
  assert.deepEqual(sentences(form()), ["Permit P1 (hot work) was valid to 2026-10-22 and has expired, 3 days before the as-of date."]);
  assert.deepEqual(sentences(form({ safetyAsOf: "2026-10-22" })), [], "its last day");
  assert.deepEqual(sentences(form({ safetyAsOf: "2026-10-23" })), ["Permit P1 (hot work) was valid to 2026-10-22 and has expired, 1 day before the as-of date."]);
  // Moving the as-of date forward and back moves the mark with it; nothing else is retyped.
  assert.equal(sentences(form({ safetyAsOf: "2026-10-10" })).length, 0);
  assert.equal(sentences(form({ safetyAsOf: "2027-01-01" })).length, 1);
});

test("the worksheet names an expired permit alongside the work that can no longer rely on it", () => {
  const result = sentences(form({ safetyWork: [work({ workDate: "2026-10-24" })] }));
  assert.deepEqual(result, [
    "Work W1 needs a hot work permit, but none of that type covers its date.",
    "Permit P1 (hot work) was valid to 2026-10-22 and has expired, 3 days before the as-of date.",
  ]);
});

test("an expired permit whose document is not confirmed is still named expired, as well as covering no work", () => {
  const doc: ProjectSupportingDocument = { entryId: "sup-p1", documentId: "doc-p1", title: "Hot work permit P1", type: "approval", reviewState: "needs-review", sha256: "e".repeat(64), fileName: "Synthetic-P1.pdf", fileMatches: true };
  const records: IndustryProjectRecords = { ...EMPTY_PROJECT_RECORDS, supportingDocuments: [doc] };
  const result = sentences(form({ safetyPermits: [permit({ permitEntryId: "sup-p1" })] }), records);
  assert.ok(result.includes("Permit P1 rests on Hot work permit P1, which is not confirmed as current in the project's supporting documents, so it covers no work."), result.join(" | "));
  assert.ok(result.includes("Permit P1 (hot work) was valid to 2026-10-22 and has expired, 3 days before the as-of date."), result.join(" | "));
});

test("the worksheet names every open observation until it is closed with evidence", () => {
  const open = [observation({ observationId: "O1", severity: "high" }), observation({ observationId: "O2" }), observation({ observationId: "O3", severity: "low", correctiveActionDueOn: "2026-11-30" })];
  const all = sentences(form({ safetyPermits: [], safetyObservations: open }));
  assert.deepEqual(all, [
    "Observation O1 is high severity and still open.",
    "Observation O2 (medium severity) was raised on 2026-10-18 and is still open, with no corrective action date.",
    "Observation O3 (low severity) was raised on 2026-10-18 and is still open, with its corrective action due on 2026-11-30.",
  ]);
  // O2 closed with evidence leaves the list; the others stay. Closing without evidence is refused, not accepted quietly.
  const closed = sentences(form({ safetyPermits: [], safetyObservations: [open[0], observation({ observationId: "O2", closedOn: "2026-10-24", closedBy: "Foreman", evidenceSha256: hash }), open[2]] }));
  assert.equal(closed.length, 2);
  assert.ok(!closed.some((line) => line.includes("O2")));
  assert.throws(() => sentences(form({ safetyPermits: [], safetyObservations: [observation({ closedOn: "2026-10-24", closedBy: "Foreman" })] })), /An observation closes only with evidence/);
  // Past its corrective action date the observation is named as overdue, once, not twice.
  const later = sentences(form({ safetyPermits: [], safetyAsOf: "2026-12-05", safetyObservations: [open[2]] }));
  assert.deepEqual(later, ["Observation O3 (low severity) had its corrective action due on 2026-11-30 and is still open, 5 days overdue."]);
});

test("an observation whose closing photo is no longer in the project stays named as open", () => {
  const closing = observation({ observationId: "O2", closedOn: "2026-10-24", closedBy: "Foreman", evidencePhotoId: "ph-gone", evidenceSha256: hash });
  const result = sentences(form({ safetyPermits: [], safetyObservations: [closing] }));
  assert.ok(result.includes("Observation O2's closing photo is no longer in the project, so the observation is not closed."), result.join(" | "));
  assert.ok(result.includes("Observation O2 (medium severity) was raised on 2026-10-18 and is still open, with no corrective action date."), result.join(" | "));
});

test("a worksheet with a valid permit and a closed observation still reports nothing", () => {
  const f = form({ safetyAsOf: "2026-10-22", safetyObservations: [observation({ closedOn: "2026-10-21", closedBy: "Foreman", evidenceSha256: hash })] });
  assert.deepEqual(calculateConstructionForm(f).siteSafety!.issues, []);
});
