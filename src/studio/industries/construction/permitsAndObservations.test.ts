import assert from "node:assert/strict";
import test from "node:test";
import { checkSiteSafety } from "./permitsAndObservations.ts";

const permit = (over: Record<string, unknown> = {}) => ({
  permitId: "P1", permitType: "hot work", holder: "Synthetic Welder", validFrom: "2026-10-20", validTo: "2026-10-22",
  conditions: ["fire watch", "extinguisher"], acknowledgedConditions: ["fire watch", "extinguisher"], issuedBy: "Synthetic Supervisor", ...over,
});
const work = (over: Record<string, unknown> = {}) => ({ workId: "W1", description: "Weld brackets", workDate: "2026-10-21", requiredPermitTypes: ["hot work"], ...over });
const obs = (over: Record<string, unknown> = {}) => ({ observationId: "O1", raisedOn: "2026-10-18", raisedBy: "Synthetic Inspector", severity: "low", description: "Loose cable", ...over });
const closure = (over: Record<string, unknown> = {}) => ({ closedOn: "2026-10-19", closedBy: "Synthetic Foreman", evidenceSha256: "c".repeat(64), ...over });
const input = (over: Record<string, unknown> = {}) => ({ asOf: "2026-10-22", permits: [permit()], work: [work()], observations: [], ...over });

test("work covered by an acknowledged permit raises nothing and the result stays draft", () => {
  const result = checkSiteSafety(input());
  assert.deepEqual(result.issues, []);
  assert.equal(result.permitCount, 1);
  assert.equal(result.status, "draft-unverified");
});

test("a permit covers its first and last day, and not the day after", () => {
  assert.deepEqual(checkSiteSafety(input({ work: [work({ workDate: "2026-10-20" }), work({ workId: "W2", workDate: "2026-10-22" })] })).issues, []);
  const after = checkSiteSafety(input({ work: [work({ workDate: "2026-10-23" })] }));
  assert.deepEqual(after.issues, [{ kind: "work-without-a-covering-permit", workId: "W1", permitType: "hot work" }]);
  const before = checkSiteSafety(input({ work: [work({ workDate: "2026-10-19" })] }));
  assert.equal(before.issues[0].kind, "work-without-a-covering-permit");
});

test("a permit of another type does not cover the work, and types match as exact text", () => {
  const other = checkSiteSafety(input({ permits: [permit({ permitType: "confined space" })] }));
  assert.deepEqual(other.issues.map((issue) => issue.kind), ["work-without-a-covering-permit"]);
  const exact = checkSiteSafety(input({ permits: [permit({ permitType: "Hot work" })] }));
  assert.equal(exact.issues[0].kind, "work-without-a-covering-permit");
});

test("work needing two permit types reports each one that is missing", () => {
  const result = checkSiteSafety(input({ work: [work({ requiredPermitTypes: ["hot work", "height"] })] }));
  assert.deepEqual(result.issues, [{ kind: "work-without-a-covering-permit", workId: "W1", permitType: "height" }]);
});

test("unacknowledged conditions and acknowledgements of unknown conditions are reported", () => {
  const result = checkSiteSafety(input({ permits: [permit({ acknowledgedConditions: ["fire watch", "made up"] })] }));
  assert.deepEqual(result.issues, [
    { kind: "permit-condition-not-acknowledged", permitId: "P1", condition: "extinguisher" },
    { kind: "acknowledgement-for-unknown-condition", permitId: "P1", condition: "made up" },
    // W1 relies on this permit, whose "extinguisher" condition is not acknowledged, so it cannot yet rely on it.
    { kind: "work-relies-on-permit-with-unacknowledged-conditions", workId: "W1", permitType: "hot work", permitIds: ["P1"] },
  ]);
});

test("observations: open and closed counts, closure needs evidence, closing before raising is reported", () => {
  const result = checkSiteSafety(input({ observations: [obs(), obs({ observationId: "O2", closure: closure() }), obs({ observationId: "O3", closure: closure({ closedOn: "2026-10-17" }) })] }));
  assert.deepEqual(result.observationCounts, { open: 1, closed: 2 });
  assert.deepEqual(result.issues, [{ kind: "observation-closed-before-raised", observationId: "O3" }]);
  assert.throws(() => checkSiteSafety(input({ observations: [obs({ closure: closure({ evidenceSha256: "short" }) })] })));
});

test("an open high-severity observation is always reported; overdue counts whole days, due today is not overdue", () => {
  const result = checkSiteSafety(input({ observations: [
    obs({ observationId: "O1", severity: "high" }),
    obs({ observationId: "O2", correctiveActionDueOn: "2026-10-20" }),
    obs({ observationId: "O3", correctiveActionDueOn: "2026-10-22" }),
    obs({ observationId: "O4", severity: "high", closure: closure() }),
  ] }));
  assert.deepEqual(result.issues, [
    { kind: "open-high-severity-observation", observationId: "O1" },
    { kind: "open-observation-overdue", observationId: "O2", severity: "low", dueOn: "2026-10-20", daysOverdue: 2 },
  ]);
});

test("duplicate permit, work and observation ids are reported once each", () => {
  const result = checkSiteSafety(input({ permits: [permit(), permit()], work: [work(), work()], observations: [obs(), obs()] }));
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["duplicate-permit-id", "duplicate-work-id", "duplicate-observation-id"]);
});

test("a permit ending before it starts, impossible dates and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkSiteSafety(input({ permits: [permit({ validFrom: "2026-10-22", validTo: "2026-10-20" })] })));
  assert.throws(() => checkSiteSafety(input({ work: [work({ workDate: "2026-02-30" })] })));
  assert.throws(() => checkSiteSafety({ ...input(), extra: 1 }));
  assert.throws(() => checkSiteSafety({ permits: [], work: [], observations: [] }));
  const given = input({ observations: [obs({ correctiveActionDueOn: "2026-10-20" })] });
  const snapshot = JSON.stringify(given);
  checkSiteSafety(given);
  assert.equal(JSON.stringify(given), snapshot);
});

test("work that relies on a permit with an unacknowledged condition is reported, not treated as covered", () => {
  // The permit covers the date, but "extinguisher" was never acknowledged, so the work cannot rely on it yet.
  const result = checkSiteSafety(input({ permits: [permit({ acknowledgedConditions: ["fire watch"] })] }));
  assert.deepEqual(result.issues.map((issue) => issue.kind).sort(), ["permit-condition-not-acknowledged", "work-relies-on-permit-with-unacknowledged-conditions"]);
  const reliance = result.issues.find((issue) => issue.kind === "work-relies-on-permit-with-unacknowledged-conditions");
  assert.deepEqual(reliance, { kind: "work-relies-on-permit-with-unacknowledged-conditions", workId: "W1", permitType: "hot work", permitIds: ["P1"] });
  // A second permit of the same type that is fully acknowledged covers the work, so only the first permit's own condition is reported.
  const covered = checkSiteSafety(input({ permits: [permit({ acknowledgedConditions: [] }), permit({ permitId: "P2" })] }));
  assert.ok(!covered.issues.some((issue) => issue.kind === "work-relies-on-permit-with-unacknowledged-conditions"));
  assert.ok(!covered.issues.some((issue) => issue.kind === "work-without-a-covering-permit"));
  // No permit covers the date at all: the original issue, not the new one.
  const none = checkSiteSafety(input({ permits: [permit({ acknowledgedConditions: [] })], work: [work({ workDate: "2026-10-30" })] }));
  assert.ok(none.issues.some((issue) => issue.kind === "work-without-a-covering-permit"));
  assert.ok(!none.issues.some((issue) => issue.kind === "work-relies-on-permit-with-unacknowledged-conditions"));
});
