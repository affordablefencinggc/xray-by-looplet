import test from "node:test";
import assert from "node:assert/strict";
import {
  addReviewComment,
  buildSelectivePackage,
  compareRevisions,
  createConflictEnvelope,
  isConstructionIssue,
  resolveConflict,
  transitionApprovalStage,
} from "./changeControl.ts";

test("V-02: compareRevisions detects changed objects, quantities, documents and rates", () => {
  const base = { revision: 1, objects: { "W-1": "4000mm" }, quantities: { "Boundary fence": 4 }, documents: ["A101.pdf"], rates: { "POST-65": 45 } };
  const next = { revision: 2, objects: { "W-1": "4500mm", "W-2": "2000mm" }, quantities: { "Boundary fence": 4.5 }, documents: ["A101.pdf", "A102.pdf"], rates: { "POST-65": 48 } };
  const diff = compareRevisions(base, next);
  assert.equal(diff.length, 5);
  assert.ok(diff.some((d) => d.domain === "object" && d.id === "W-1" && d.kind === "modified"));
  assert.ok(diff.some((d) => d.domain === "object" && d.id === "W-2" && d.kind === "added"));
  assert.ok(diff.some((d) => d.domain === "quantity" && d.before === 4 && d.after === 4.5));
  assert.ok(diff.some((d) => d.domain === "document" && d.id === "A102.pdf" && d.kind === "added"));
  assert.ok(diff.some((d) => d.domain === "rate" && d.before === 45 && d.after === 48));
});

test("V-04: selective packaging excludes private rates and unrelated documents", () => {
  const res = buildSelectivePackage(
    [
      { id: "doc-plan", label: "Site Plan A101", kind: "document" },
      { id: "doc-internal", label: "Internal Margin Notes", kind: "document" },
      { id: "rate-private", label: "Supplier Rebate Sheet", kind: "private-rate" },
    ],
    { includePrivateRates: false, selectedIds: ["doc-plan", "rate-private"] },
  );
  assert.deepEqual(res.included.map((x) => x.id), ["doc-plan"]);
  assert.deepEqual(res.excluded.map((x) => x.id), ["doc-internal", "rate-private"]);
});

test("V-09: review comments retain authorship, decision and referenced revision", () => {
  const list = addReviewComment([], { author: "Lead Estimator", revision: 2, decision: "approved", body: "Verified quantities against A102." }, "2026-12-06T00:00:00Z");
  assert.equal(list.length, 1);
  assert.equal(list[0].author, "Lead Estimator");
  assert.equal(list[0].revision, 2);
  assert.equal(list[0].decision, "approved");
});

test("V-11: conflict envelope keeps both stored and incoming versions recoverable until resolved", () => {
  const env = createConflictEnvelope(
    "c-1",
    1,
    { revision: 2, author: "Alice", payload: { lengthMm: 4200 } },
    { revision: 2, author: "Bob", payload: { lengthMm: 4500 } },
  );
  assert.equal(env.resolution, null);
  assert.equal(env.stored.payload.lengthMm, 4200);
  assert.equal(env.incoming.payload.lengthMm, 4500);

  const resolved = resolveConflict(env, "accept-incoming", "Project Manager", "2026-12-06T00:00:00Z");
  assert.equal(resolved.winningPayload.lengthMm, 4500);
  // Both original versions remain recoverable in the resolved conflict envelope
  assert.equal(resolved.envelope.stored.payload.lengthMm, 4200);
  assert.equal(resolved.envelope.incoming.payload.lengthMm, 4500);
});

test("V-12: WIP cannot jump directly to approved-for-construction; requires review stage first", () => {
  const wip = { documentId: "SHEET-01", stage: "wip" as const, updatedBy: "Drafter", updatedAt: "2026-12-06T00:00:00Z" };
  assert.equal(isConstructionIssue(wip), false);

  const blocked = transitionApprovalStage(wip, "approved-for-construction", "Drafter");
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.match(blocked.error, /WIP.*Approved for Construction/i);

  const reviewed = transitionApprovalStage(wip, "review", "Checker");
  assert.equal(reviewed.ok, true);
  if (!reviewed.ok) return;
  assert.equal(isConstructionIssue(reviewed.record), false);

  const issued = transitionApprovalStage(reviewed.record, "approved-for-construction", "Principal Engineer");
  assert.equal(issued.ok, true);
  if (!issued.ok) return;
  assert.equal(isConstructionIssue(issued.record), true);
});
