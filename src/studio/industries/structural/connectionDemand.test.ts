import assert from "node:assert/strict";
import test from "node:test";
import { bindConnectionDemand, evaluateConnectionDemand } from "./connectionDemand.ts";
import { createEmptyConnectionDemandForm, connectionDemandFormSchema, type ConnectionDemandForm } from "./connectionDemandForm.ts";
import { createEmptyStructuralForm, type StructuralForm } from "./structuralForm.ts";
import { recordStructuralReview } from "./structuralReport.ts";

function schedule(): StructuralForm {
  return {
    ...createEmptyStructuralForm(),
    sections: [{ sectionId: "SEC-A", description: "Synthetic section A" }],
    members: [{ memberId: "M-1", sectionId: "SEC-A", length: { value: "4", sourceReference: "Synthetic member list R1" } }],
    loadCases: [{ caseId: "L-1", description: "Synthetic vertical load", unit: "kN", magnitude: "18", massKg: "", gravityMPerS2: "", sourceReference: "Synthetic case R3" }],
    combinations: [{ combinationId: "C-1", description: "Synthetic check" }],
    combinationFactors: [{ combinationId: "C-1", caseId: "L-1", factor: { value: "1", sourceReference: "Synthetic combination A" } }],
  };
}
const context = (form = schedule(), projectId = "SYN-P1") => ({
  projectId, structuralForm: recordStructuralReview(form, "Synthetic checker", "2026-12-04"),
});
function draft(): ConnectionDemandForm {
  return {
    ...createEmptyConnectionDemandForm(), detailKind: "connection", detailId: "CON-1", memberId: "M-1", caseId: "L-1",
    directionBasis: "Member-local axes, tension positive",
    forces: [
      { component: "Axial", value: "-3.25", unit: "kN", sourceReference: "Synthetic end-force schedule", sourceRevision: "R6" },
      { component: "Vy", value: "0", unit: "kN", sourceReference: "Synthetic end-force schedule", sourceRevision: "R6" },
    ],
  };
}
function bound(input = draft(), ctx = context()) {
  const result = bindConnectionDemand(input, ctx);
  assert.ok(result.ok, result.ok ? "" : result.error);
  return result.value;
}
function refused(result: { ok: boolean; error?: string }, reason: RegExp) {
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", reason);
  assert.equal("forces" in result, false);
}

test("a checked member and load case link separately supplied signed and zero forces to this project", () => {
  for (const detailKind of ["connection", "base-plate", "anchor"]) {
    const ctx = context(), input = { ...draft(), detailKind };
    const linked = bound(input, ctx);
    const result = evaluateConnectionDemand(connectionDemandFormSchema.parse(JSON.parse(JSON.stringify(linked))), ctx);
    assert.ok(result.ok, result.ok ? "" : result.error);
    assert.equal(result.projectId, "SYN-P1");
    assert.equal(result.member.memberId, "M-1");
    assert.equal(result.member.sectionId, "SEC-A");
    assert.equal(result.member.length.sourceReference, "Synthetic member list R1");
    assert.equal(result.loadCase.magnitude, "18");
    assert.equal(result.loadCase.sourceReference, "Synthetic case R3");
    assert.deepEqual(result.forces, input.forces);
    assert.equal(result.review.fingerprint, ctx.structuralForm.review!.fingerprint);
    assert.equal(result.review.reviewer, "Synthetic checker");
    assert.equal(result.review.reviewedAt, "2026-12-04");
    assert.equal(result.status, "draft-unverified");
    assert.equal(result.verifiedQuoteEligible, false);
    assert.equal(linked.calculated, true);
  }
});

test("missing, cross-project and stale or replaced schedule reviews refuse previously bound demands", () => {
  const ctx = context(), linked = bound(draft(), ctx);
  refused(evaluateConnectionDemand(linked, { ...ctx, projectId: "SYN-P2" }), /different project/i);
  refused(bindConnectionDemand(linked, { ...ctx, projectId: "SYN-P2" }), /different project/i);
  refused(evaluateConnectionDemand(linked, { ...ctx, projectId: "" }), /active project/i);
  refused(bindConnectionDemand(draft(), { projectId: ctx.projectId, structuralForm: schedule() }), /record.*review|record.*check/i);
  refused(bindConnectionDemand(draft(), { projectId: ctx.projectId, structuralForm: { ...schedule(), review: true } }), /worksheet|schedule/i);
  const edited: StructuralForm = { ...ctx.structuralForm, members: [{ ...ctx.structuralForm.members[0], length: { value: "5", sourceReference: "R2" } }] };
  refused(evaluateConnectionDemand(linked, { ...ctx, structuralForm: edited }), /out of date|outdated/i);
  refused(evaluateConnectionDemand(linked, context(edited)), /different.*review|changed.*review/i);
  const another = recordStructuralReview(ctx.structuralForm, "Second checker", "2026-12-05");
  refused(evaluateConnectionDemand(linked, { ...ctx, structuralForm: another }), /different.*review|changed.*review/i);
  const blankReviewer = { ...ctx.structuralForm, review: { ...ctx.structuralForm.review!, reviewer: "  " } };
  refused(evaluateConnectionDemand(linked, { ...ctx, structuralForm: blankReviewer }), /reviewer/i);
});

test("demand identity, direction, force, source and revision cannot transfer to a previous binding", () => {
  const ctx = context(), linked = bound(draft(), ctx);
  refused(evaluateConnectionDemand(draft(), ctx), /bind|link/i);
  for (const changed of [
    { ...linked, detailId: "CON-2" }, { ...linked, directionBasis: "World axes" },
    { ...linked, forces: [{ ...linked.forces[0], value: "-3.250" }, linked.forces[1]] },
    { ...linked, forces: [{ ...linked.forces[0], sourceReference: "Different schedule" }, linked.forces[1]] },
    { ...linked, forces: [{ ...linked.forces[0], sourceRevision: "R7" }, linked.forces[1]] },
  ]) {
    refused(evaluateConnectionDemand(changed, ctx), /demand.*changed|changed.*demand/i);
    assert.equal(evaluateConnectionDemand(bound(changed, ctx), ctx).ok, true);
  }
  linked.forces[0].value = "99";
  assert.equal(linked.binding!.demand.forces[0].value, "-3.25");
  refused(evaluateConnectionDemand(linked, ctx), /demand.*changed|changed.*demand/i);
});

test("exact unique member, section and load-case matches are required", () => {
  for (const patch of [{ memberId: "m-1" }, { caseId: "missing" }]) {
    refused(bindConnectionDemand({ ...draft(), ...patch }, context()), /member|case/i);
  }
  const input = schedule();
  for (const [key, entries] of [
    ["members", [input.members[0], { ...input.members[0], memberId: " M-1 " }]],
    ["sections", [input.sections[0], { ...input.sections[0], sectionId: "SEC-A " }]],
    ["loadCases", [input.loadCases[0], { ...input.loadCases[0], caseId: "L-1 " }]],
  ] as const) {
    const duplicate = { ...input, [key]: entries };
    refused(bindConnectionDemand(draft(), context(duplicate)), /duplicate|ambiguous|exactly one/i);
  }
  refused(bindConnectionDemand(draft(), context({ ...input, members: [{ ...input.members[0], sectionId: "MISSING" }] })), /section/i);
});

test("a force needs a direction, explicit force unit matching its case and dated or versioned evidence", () => {
  const input = draft(), ctx = context();
  for (const patch of [
    { component: " " }, { value: "" }, { value: "NaN" }, { value: "1e4" }, { value: "1,200" }, { unit: "N" },
    { unit: "kN/m" }, { sourceReference: " " }, { sourceRevision: "" },
  ]) {
    refused(bindConnectionDemand({ ...input, forces: [{ ...input.forces[0], ...patch }] }, ctx), /component|force|source|revision|unit/i);
  }
  refused(bindConnectionDemand({ ...input, forces: [input.forces[0], { ...input.forces[0], component: " axial " }] }, ctx), /duplicate/i);
  refused(bindConnectionDemand({ ...input, directionBasis: " " }, ctx), /direction/i);
  const model = schedule(), lineLoad = { ...model, loadCases: [{ ...model.loadCases[0], unit: "kN/m" }] };
  refused(bindConnectionDemand(input, context(lineLoad)), /force unit/i);
  const imperial = { ...model, loadCases: [{ ...model.loadCases[0], unit: "lbf" }] };
  const imperialDraft = { ...input, forces: [{ ...input.forces[0], value: "100.125", unit: "lbf" }] };
  assert.equal(evaluateConnectionDemand(bound(imperialDraft, context(imperial)), context(imperial)).ok, true);
});

test("partial drafts round-trip and a mass-derived force case retains its supplied gravity record", () => {
  const empty = createEmptyConnectionDemandForm();
  assert.deepEqual(connectionDemandFormSchema.parse(JSON.parse(JSON.stringify(empty))), empty);
  const model = schedule(), loadCase = { ...model.loadCases[0], magnitude: "", massKg: "12", gravityMPerS2: "5" };
  const ctx = context({ ...model, loadCases: [loadCase] });
  const result = evaluateConnectionDemand(bound(draft(), ctx), ctx);
  assert.ok(result.ok);
  assert.deepEqual(result.loadCase, loadCase);
  assert.equal(result.forces[0].value, "-3.25");
});
