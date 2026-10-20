import assert from "node:assert/strict";
import test from "node:test";
import {
  createEmptyExcavationEvidenceDraft,
  createExcavationEvidence,
  createExcavationEvidenceState,
  excavationEvidenceDraftSchema,
  excavationEvidenceRecordSchema,
  residentialExcavationEvidenceSectionSchema,
  reviewExcavationEvidence,
  type ExcavationEvidenceDraft,
} from "./excavationEvidence.ts";

const source = {
  id: "synthetic-excavation-plan-a",
  name: "Synthetic excavation plan A.pdf",
  sha256: "a".repeat(64),
  projectId: "synthetic-project-a",
};
const recordedAt = "2026-10-20T12:00:00.000Z";

function completeLookingDraft(): ExcavationEvidenceDraft {
  return {
    ...createEmptyExcavationEvidenceDraft(),
    sourceDocumentId: source.id,
    existingSurfaceReference: "Synthetic existing surface plan S-01, page 1",
    proposedSurfaceReference: "Synthetic proposed surface plan C-02, page 3",
    datumReference: "Synthetic AHD datum note on C-02",
    excavationAreaAndLimitsReference: "Synthetic excavation limits cloud E-01, page 3",
    excavationScope: "cut-fill-and-foundation",
    cutFillOrFoundationExcavationDescription: "Synthetic cut/fill and footing excavation description, test fixture only.",
    affectedServiceDependency: "Synthetic underground-service evidence record US-01 must be checked before excavation.",
    geotechnicalReference: "Synthetic geotechnical report G-01, section 4",
    approvalReference: "Synthetic building approval BA-01, condition 7",
    inspectionReference: "Synthetic inspection schedule IS-01, excavation stage",
    conditionsAndConflictsReference: "Synthetic unresolved access constraint C-01, to be checked by the project team.",
  };
}

test("creates an RBL.TOP.003 / RBL.STG.009 record with exact project-source hash and hold-only state", () => {
  const entry = createExcavationEvidence({
    projectId: "synthetic-project-a",
    draft: completeLookingDraft(),
    sources: [source],
    id: "synthetic-excavation-a-1",
    recordedAt,
  });

  assert.equal(entry.projectId, "synthetic-project-a");
  assert.equal(entry.industryCode, "RBL");
  assert.equal(entry.topicId, "RBL.TOP.003");
  assert.equal(entry.stageId, "RBL.STG.009");
  assert.deepEqual(entry.source, {
    kind: "project-document",
    documentId: source.id,
    sha256: source.sha256,
    name: source.name,
  });
  assert.equal(entry.reviewState, "unreviewed");
  assert.equal(entry.reviewResult, "hold-only");
  assert.equal(entry.recordedAt, recordedAt);

  assert.deepEqual(createExcavationEvidenceState(), {
    draft: createEmptyExcavationEvidenceDraft(),
    records: [],
  });
  assert.deepEqual(residentialExcavationEvidenceSectionSchema.parse({}), createExcavationEvidenceState());
  assert.throws(() => excavationEvidenceRecordSchema.parse({ ...entry, geometry: { coordinates: [] } }));
});

test("legacy drafts and records migrate into explicit unresolved fields without invented source or timestamp", () => {
  const legacyDraft = excavationEvidenceDraftSchema.parse({ sourceDocumentId: "legacy-source-label" });
  assert.equal(legacyDraft.existingSurfaceReference, "");
  assert.equal(legacyDraft.excavationScope, "not-recorded");
  assert.equal(legacyDraft.approvalReference, "");
  assert.equal(legacyDraft.conditionsAndConflictsReference, "");

  const legacyRecord = excavationEvidenceRecordSchema.parse({
    id: "synthetic-legacy-excavation",
    projectId: "synthetic-project-a",
    sourceDocumentId: "legacy-source-label",
  });
  assert.deepEqual(legacyRecord.source, { kind: "declared-reference", reference: "legacy-source-label" });
  assert.equal(legacyRecord.recordedAt, null);
  assert.equal(legacyRecord.datumReference, "");
  assert.equal(legacyRecord.affectedServiceDependency, "");
  assert.equal(legacyRecord.conditionsAndConflictsReference, "");
  assert.equal(legacyRecord.reviewState, "unreviewed");
  assert.equal(legacyRecord.reviewResult, "hold-only");

  const review = reviewExcavationEvidence([legacyRecord], [source], "synthetic-project-a");
  assert.equal(review.status, "hold");
  assert.equal(review.result, "hold-only");
  assert.ok(review.findings.some(text => /only a declared reference/.test(text)));
  assert.ok(review.findings.some(text => /no timestamp/.test(text)));
});

test("cross-project records and foreign, missing, or changed sources are withheld on hold", () => {
  const entry = createExcavationEvidence({
    projectId: "synthetic-project-a",
    draft: completeLookingDraft(),
    sources: [source],
    id: "synthetic-excavation-a-cross-project",
    recordedAt,
  });

  const crossProject = reviewExcavationEvidence([entry], [source], "synthetic-project-b");
  assert.equal(crossProject.status, "hold");
  assert.ok(crossProject.findings.some(text => /different project and is withheld/.test(text)));

  const foreignSource = reviewExcavationEvidence([
    entry,
  ], [{ ...source, projectId: "synthetic-project-b" }], "synthetic-project-a");
  assert.equal(foreignSource.status, "hold");
  assert.ok(foreignSource.findings.some(text => /source belongs to a different project/.test(text)));

  const missingSource = reviewExcavationEvidence([entry], [], "synthetic-project-a");
  assert.equal(missingSource.status, "hold");
  assert.ok(missingSource.findings.some(text => /source is missing/.test(text)));

  const changedSource = reviewExcavationEvidence([
    entry,
  ], [{ ...source, sha256: "b".repeat(64) }], "synthetic-project-a");
  assert.equal(changedSource.status, "hold");
  assert.ok(changedSource.findings.some(text => /source has changed/.test(text)));
});

test("missing references remain held and never create inferred geometry, quantities, clearance, engineering, approval, or completion", () => {
  const incomplete = createExcavationEvidence({
    projectId: "synthetic-project-a",
    draft: {
      ...createEmptyExcavationEvidenceDraft(),
      sourceDocumentId: source.id,
    },
    sources: [source],
    id: "synthetic-excavation-a-missing-inputs",
    recordedAt,
  });
  const review = reviewExcavationEvidence([incomplete], [source], "synthetic-project-a");

  assert.equal(review.status, "hold");
  assert.equal(review.result, "hold-only");
  assert.ok(review.findings.some(text => /existing surface reference is not recorded/.test(text)));
  assert.ok(review.findings.some(text => /cut\/fill or foundation excavation description is not recorded/.test(text)));
  assert.ok(review.findings.some(text => /affected-service dependency is not recorded/.test(text)));
  assert.ok(review.findings.some(text => /conditions or conflicts reference is not recorded/.test(text)));
  assert.ok(review.findings.some(text => /does not infer geometry, quantities, clearances, engineering, approval, inspection, excavation sequencing, or project completion/.test(text)));
});

test("a stale selected source is rejected while an explicit declared reference remains a held record", () => {
  assert.throws(() => createExcavationEvidence({
    projectId: "synthetic-project-a",
    draft: { ...completeLookingDraft(), sourceDocumentId: "missing-project-source" },
    sources: [source],
    id: "synthetic-excavation-a-missing-source",
    recordedAt,
  }), /no longer part of this project/);

  const declared = createExcavationEvidence({
    projectId: "synthetic-project-a",
    draft: { ...completeLookingDraft(), sourceDocumentId: "", declaredSourceReference: "Synthetic issued site notes, page 3" },
    sources: [source],
    id: "synthetic-excavation-a-declared-source",
    recordedAt,
  });
  assert.deepEqual(declared.source, { kind: "declared-reference", reference: "Synthetic issued site notes, page 3" });
  assert.equal(reviewExcavationEvidence([declared], [source], "synthetic-project-a").status, "hold");
});

test("a stated complete-looking record remains explicitly hold-only", () => {
  const entry = createExcavationEvidence({
    projectId: "synthetic-project-a",
    draft: completeLookingDraft(),
    sources: [source],
    id: "synthetic-excavation-a-complete-looking",
    recordedAt,
  });
  const review = reviewExcavationEvidence([entry], [source], "synthetic-project-a");

  assert.equal(review.status, "hold");
  assert.equal(review.result, "hold-only");
  assert.ok(review.findings.some(text => /unreviewed and its review result is hold-only/.test(text)));
  assert.throws(() => excavationEvidenceRecordSchema.parse({ ...entry, reviewResult: "complete" }));
});

test("42 valid source-bound records retain a permanent hold when findings reach the display cap", () => {
  const entries = Array.from({ length: 42 }, (_, index) => createExcavationEvidence({
    projectId: "synthetic-project-a",
    draft: {
      ...createEmptyExcavationEvidenceDraft(),
      sourceDocumentId: source.id,
    },
    sources: [source],
    id: `synthetic-excavation-a-source-only-${index + 1}`,
    recordedAt,
  }));

  let review: ReturnType<typeof reviewExcavationEvidence> | undefined;
  assert.doesNotThrow(() => {
    review = reviewExcavationEvidence(entries, [source], "synthetic-project-a");
  });

  assert.ok(review);
  assert.equal(review.status, "hold");
  assert.equal(review.result, "hold-only");
  assert.equal(review.findings.length, 500);
  assert.match(review.findings.at(-2) ?? "", /^Review findings truncated: 6 additional excavation evidence hold findings remain unresolved/);
  assert.match(review.findings.at(-1) ?? "", /does not infer geometry, quantities, clearances, engineering, approval, inspection, excavation sequencing, or project completion/);
});
