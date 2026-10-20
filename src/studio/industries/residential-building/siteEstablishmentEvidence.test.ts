import assert from "node:assert/strict";
import test from "node:test";
import {
  createEmptySiteEstablishmentEvidenceDraft,
  createSiteEstablishmentEvidence,
  createSiteEstablishmentEvidenceState,
  residentialSiteEstablishmentEvidenceSectionSchema,
  reviewSiteEstablishmentEvidence,
  siteEstablishmentEvidenceDraftSchema,
  siteEstablishmentEvidenceRecordSchema,
  type SiteEstablishmentEvidenceDraft,
} from "./siteEstablishmentEvidence.ts";

const source = {
  id: "synthetic-site-establishment-plan-a",
  name: "Synthetic site establishment plan A.pdf",
  sha256: "c".repeat(64),
  projectId: "synthetic-project-a",
};
const recordedAt = "2026-10-21T12:00:00.000Z";

function completeLookingDraft(): SiteEstablishmentEvidenceDraft {
  return {
    ...createEmptySiteEstablishmentEvidenceDraft(),
    sourceDocumentId: source.id,
    siteEstablishmentScope: "full-site-establishment",
    siteAccessAndEgressReference: "Synthetic site access plan AC-01, page 1",
    fencingAndSignageReference: "Synthetic temporary fencing and signage layout F-01, page 2",
    erosionAndSedimentControlReference: "Synthetic erosion and sediment control plan ESC-01, page 4",
    clearingAndDemolitionReference: "Synthetic scoped clearing note CL-01, page 2",
    isolationAndHazardReference: "Synthetic retained-tree isolation and hazard register H-01, page 5",
    temporaryWorksReference: "Synthetic temporary works schedule TW-01, section 3",
    siteOfficeWelfareAndFacilitiesReference: "Synthetic site office and welfare layout W-01, page 6",
    surveyControlDependencyReference: "Synthetic survey control RBL.TOP.002 evidence, survey record SV-01",
    datumAndLevelDependencyReference: "Synthetic AHD datum note on SV-01, to be confirmed by the surveyor.",
    responsiblePartyReference: "Synthetic site establishment supervisor reference RP-01",
    verificationOrCheckReference: "Synthetic pre-start verification checklist VC-01, item 4",
    approvalReference: "Synthetic site establishment approval SA-01, condition 3",
    inspectionReference: "Synthetic inspection schedule IS-01, establishment stage",
    conditionsAndConflictsReference: "Synthetic unresolved access constraint C-02, to be checked by the project team.",
  };
}

test("creates an RBL.TOP.003 / RBL.STG.007 record with exact project-source hash and hold-only state", () => {
  const entry = createSiteEstablishmentEvidence({
    projectId: "synthetic-project-a",
    draft: completeLookingDraft(),
    sources: [source],
    id: "synthetic-site-establishment-a-1",
    recordedAt,
  });

  assert.equal(entry.projectId, "synthetic-project-a");
  assert.equal(entry.industryCode, "RBL");
  assert.equal(entry.topicId, "RBL.TOP.003");
  assert.equal(entry.stageId, "RBL.STG.007");
  assert.deepEqual(entry.source, {
    kind: "project-document",
    documentId: source.id,
    sha256: source.sha256,
    name: source.name,
  });
  assert.equal(entry.reviewState, "unreviewed");
  assert.equal(entry.reviewResult, "hold-only");
  assert.equal(entry.recordedAt, recordedAt);

  assert.deepEqual(createSiteEstablishmentEvidenceState(), {
    draft: createEmptySiteEstablishmentEvidenceDraft(),
    records: [],
  });
  assert.deepEqual(residentialSiteEstablishmentEvidenceSectionSchema.parse({}), createSiteEstablishmentEvidenceState());
  assert.throws(() => siteEstablishmentEvidenceRecordSchema.parse({ ...entry, setOutCoordinates: { easting: 1, northing: 2 } }));
  assert.throws(() => siteEstablishmentEvidenceRecordSchema.parse({ ...entry, cutFillQuantity: 42 }));
});

test("legacy drafts and records migrate into explicit unresolved fields without invented source or timestamp", () => {
  const legacyDraft = siteEstablishmentEvidenceDraftSchema.parse({ sourceDocumentId: "legacy-source-label" });
  assert.equal(legacyDraft.siteEstablishmentScope, "not-recorded");
  assert.equal(legacyDraft.siteAccessAndEgressReference, "");
  assert.equal(legacyDraft.temporaryWorksReference, "");
  assert.equal(legacyDraft.conditionsAndConflictsReference, "");

  const legacyRecord = siteEstablishmentEvidenceRecordSchema.parse({
    id: "synthetic-legacy-site-establishment",
    projectId: "synthetic-project-a",
    sourceDocumentId: "legacy-source-label",
  });
  assert.deepEqual(legacyRecord.source, { kind: "declared-reference", reference: "legacy-source-label" });
  assert.equal(legacyRecord.recordedAt, null);
  assert.equal(legacyRecord.surveyControlDependencyReference, "");
  assert.equal(legacyRecord.isolationAndHazardReference, "");
  assert.equal(legacyRecord.reviewState, "unreviewed");
  assert.equal(legacyRecord.reviewResult, "hold-only");

  const review = reviewSiteEstablishmentEvidence([legacyRecord], [source], "synthetic-project-a");
  assert.equal(review.status, "hold");
  assert.equal(review.result, "hold-only");
  assert.ok(review.findings.some(text => /only a declared reference/.test(text)));
  assert.ok(review.findings.some(text => /no timestamp/.test(text)));
});

test("cross-project records and foreign, missing, or changed sources are withheld on hold", () => {
  const entry = createSiteEstablishmentEvidence({
    projectId: "synthetic-project-a",
    draft: completeLookingDraft(),
    sources: [source],
    id: "synthetic-site-establishment-a-cross-project",
    recordedAt,
  });

  const crossProject = reviewSiteEstablishmentEvidence([entry], [source], "synthetic-project-b");
  assert.equal(crossProject.status, "hold");
  assert.ok(crossProject.findings.some(text => /different project and is withheld/.test(text)));

  const foreignSource = reviewSiteEstablishmentEvidence([
    entry,
  ], [{ ...source, projectId: "synthetic-project-b" }], "synthetic-project-a");
  assert.equal(foreignSource.status, "hold");
  assert.ok(foreignSource.findings.some(text => /source belongs to a different project/.test(text)));

  const missingSource = reviewSiteEstablishmentEvidence([entry], [], "synthetic-project-a");
  assert.equal(missingSource.status, "hold");
  assert.ok(missingSource.findings.some(text => /source is missing/.test(text)));

  const changedSource = reviewSiteEstablishmentEvidence([
    entry,
  ], [{ ...source, sha256: "d".repeat(64) }], "synthetic-project-a");
  assert.equal(changedSource.status, "hold");
  assert.ok(changedSource.findings.some(text => /source has changed/.test(text)));
});

test("missing references remain held and never create set-out, geometry, quantities, clearance, engineering, approval, or completion", () => {
  const incomplete = createSiteEstablishmentEvidence({
    projectId: "synthetic-project-a",
    draft: {
      ...createEmptySiteEstablishmentEvidenceDraft(),
      sourceDocumentId: source.id,
    },
    sources: [source],
    id: "synthetic-site-establishment-a-missing-inputs",
    recordedAt,
  });
  const review = reviewSiteEstablishmentEvidence([incomplete], [source], "synthetic-project-a");

  assert.equal(review.status, "hold");
  assert.equal(review.result, "hold-only");
  assert.ok(review.findings.some(text => /site access and egress reference is not recorded/.test(text)));
  assert.ok(review.findings.some(text => /erosion and sediment control reference is not recorded/.test(text)));
  assert.ok(review.findings.some(text => /isolation or hazard reference is not recorded/.test(text)));
  assert.ok(review.findings.some(text => /site establishment scope is not recorded/.test(text)));
  assert.ok(review.findings.some(text => /does not infer set-out coordinates, offsets, levels, geometry, quantities, clearances, engineering, approval, inspection, site sequencing, or project completion/.test(text)));
});

test("recorded survey control stays a pointer and never discharges RBL.STG.006 set-out binding", () => {
  const entry = createSiteEstablishmentEvidence({
    projectId: "synthetic-project-a",
    draft: completeLookingDraft(),
    sources: [source],
    id: "synthetic-site-establishment-a-setout-boundary",
    recordedAt,
  });
  const review = reviewSiteEstablishmentEvidence([entry], [source], "synthetic-project-a");

  assert.equal(review.status, "hold");
  assert.ok(review.findings.some(text => /does not bind a footprint or level and does not discharge RBL\.STG\.006 set-out evidence/.test(text)));
});

test("a stale selected source is rejected while an explicit declared reference remains a held record", () => {
  assert.throws(() => createSiteEstablishmentEvidence({
    projectId: "synthetic-project-a",
    draft: { ...completeLookingDraft(), sourceDocumentId: "missing-project-source" },
    sources: [source],
    id: "synthetic-site-establishment-a-missing-source",
    recordedAt,
  }), /no longer part of this project/);

  assert.throws(() => createSiteEstablishmentEvidence({
    projectId: "synthetic-project-a",
    draft: completeLookingDraft(),
    sources: [{ ...source, projectId: "synthetic-project-b" }],
    id: "synthetic-site-establishment-a-foreign-source",
    recordedAt,
  }), /belongs to a different project/);

  assert.throws(() => createSiteEstablishmentEvidence({
    projectId: "synthetic-project-a",
    draft: { ...createEmptySiteEstablishmentEvidenceDraft(), sourceDocumentId: "" },
    sources: [source],
    id: "synthetic-site-establishment-a-no-source",
    recordedAt,
  }), /Choose a current project source or record a declared source reference/);

  const declared = createSiteEstablishmentEvidence({
    projectId: "synthetic-project-a",
    draft: { ...completeLookingDraft(), sourceDocumentId: "", declaredSourceReference: "Synthetic issued site establishment notes, page 4" },
    sources: [source],
    id: "synthetic-site-establishment-a-declared-source",
    recordedAt,
  });
  assert.deepEqual(declared.source, { kind: "declared-reference", reference: "Synthetic issued site establishment notes, page 4" });
  assert.equal(reviewSiteEstablishmentEvidence([declared], [source], "synthetic-project-a").status, "hold");
});

test("a stated complete-looking record remains explicitly hold-only", () => {
  const entry = createSiteEstablishmentEvidence({
    projectId: "synthetic-project-a",
    draft: completeLookingDraft(),
    sources: [source],
    id: "synthetic-site-establishment-a-complete-looking",
    recordedAt,
  });
  const review = reviewSiteEstablishmentEvidence([entry], [source], "synthetic-project-a");

  assert.equal(review.status, "hold");
  assert.equal(review.result, "hold-only");
  assert.ok(review.findings.some(text => /unreviewed and its review result is hold-only/.test(text)));
  assert.throws(() => siteEstablishmentEvidenceRecordSchema.parse({ ...entry, reviewResult: "complete" }));
});

test("42 valid source-bound records retain a permanent hold when findings reach the display cap", () => {
  const entries = Array.from({ length: 42 }, (_, index) => createSiteEstablishmentEvidence({
    projectId: "synthetic-project-a",
    draft: {
      ...createEmptySiteEstablishmentEvidenceDraft(),
      sourceDocumentId: source.id,
    },
    sources: [source],
    id: `synthetic-site-establishment-a-source-only-${index + 1}`,
    recordedAt,
  }));

  let review: ReturnType<typeof reviewSiteEstablishmentEvidence> | undefined;
  assert.doesNotThrow(() => {
    review = reviewSiteEstablishmentEvidence(entries, [source], "synthetic-project-a");
  });

  assert.ok(review);
  assert.equal(review.status, "hold");
  assert.equal(review.result, "hold-only");
  assert.equal(review.findings.length, 500);
  assert.match(review.findings.at(-2) ?? "", /^Review findings truncated: \d+ additional site establishment evidence hold findings remain unresolved/);
  assert.match(review.findings.at(-1) ?? "", /does not infer set-out coordinates, offsets, levels, geometry, quantities, clearances, engineering, approval, inspection, site sequencing, or project completion/);
});