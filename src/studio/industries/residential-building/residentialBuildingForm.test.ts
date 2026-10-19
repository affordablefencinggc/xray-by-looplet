import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  createEmptyResidentialBuildingForm,
  createUndergroundServiceEvidence,
  reviewUndergroundServiceEvidence,
  undergroundServiceDraftSchema,
  undergroundServiceEvidenceSchema,
  type UndergroundServiceDraft,
} from "./residentialBuildingForm.ts";

const source = { id: "synthetic-plan-a", name: "Synthetic service plan A.pdf", sha256: "a".repeat(64) };
const swmsSource = { id: "synthetic-swms-a", name: "Synthetic SWMS A.pdf", sha256: "c".repeat(64) };
const recordedAt = "2026-10-20T12:00:00.000Z";

function validDraft(overrides: Partial<UndergroundServiceDraft> = {}): UndergroundServiceDraft {
  return {
    ...createEmptyResidentialBuildingForm().undergroundServices.draft,
    assetOwner: "Synthetic water authority",
    sourceReference: "Sheet U-01, note 3",
    sourceDocumentId: source.id,
    receivedDate: "2026-10-19",
    sourceValidUntil: "2026-11-19",
    workAreaDescription: "Synthetic proposed trench along the west boundary and adjacent work strip.",
    locationDepthNote: "Owner plan U-01 marks the water lead at the west boundary; depth not stated.",
    fieldStatus: "location-recorded",
    fieldMethod: "non-mechanical-exposure",
    fieldReference: "Synthetic pothole record PH-01",
    workConditions: "Owner requires hand exposure within the marked tolerance zone.",
    sharedWith: "Synthetic excavation crew lead",
    sharedDate: "2026-10-20",
    managementControlConsideration: "Synthetic controller record: current plans were considered before the excavation direction.",
    receivingPcbusConsideration: "Synthetic PCBU record: the receiving excavation PCBU considered the marked service and restriction.",
    considerationNote: "Crew brief notes the owner's hand-exposure restriction and unresolved depth before work planning.",
    ...overrides,
  };
}

test("underground-service evidence is bound to the current project source and exact workflow IDs", () => {
  const entry = createUndergroundServiceEvidence({
    projectId: "synthetic-project-a",
    draft: validDraft(), sources: [source], id: "service-a-1", recordedAt,
  });
  assert.equal(entry.projectId, "synthetic-project-a");
  assert.equal(entry.industryCode, "RBL");
  assert.equal(entry.topicId, "RBL.TOP.004");
  assert.equal(entry.stageId, "RBL.STG.008");
  assert.deepEqual(entry.source, { kind: "project-document", documentId: source.id, sha256: source.sha256, name: source.name });
  assert.equal(entry.managementControlConsideration, "Synthetic controller record: current plans were considered before the excavation direction.");
  assert.equal(entry.receivingPcbusConsideration, "Synthetic PCBU record: the receiving excavation PCBU considered the marked service and restriction.");
  assert.equal(entry.reviewState, "unreviewed");
  assert.throws(() => createUndergroundServiceEvidence({
    projectId: "synthetic-project-b", draft: validDraft(), sources: [], id: "service-a-2", recordedAt,
  }), /no longer part of this project/);
  assert.throws(() => createUndergroundServiceEvidence({
    projectId: "synthetic-project-a", draft: validDraft({ fieldReference: "" }), sources: [source], id: "service-a-3", recordedAt,
  }), /field observation/);
});

test("declared references remain unverified and the review always preserves a hold point", () => {
  const entry = createUndergroundServiceEvidence({
    projectId: "synthetic-project-a",
    draft: validDraft({ sourceDocumentId: "", fieldStatus: "not-checked", fieldReference: "" }),
    sources: [source], id: "service-a-1", recordedAt,
  });
  assert.deepEqual(entry.source, { kind: "declared-reference" });
  const result = reviewUndergroundServiceEvidence([entry], [source]);
  assert.equal(result.status, "hold");
  assert.ok(result.findings.some(text => /no project source document is linked/.test(text)));
  assert.ok(result.findings.some(text => /field location is not recorded/.test(text)));
  assert.ok(result.findings.some(text => /cannot clear excavation/.test(text)));
});

test("changed source hashes and recorded conflicts remain visible, never a pass", () => {
  const entry = createUndergroundServiceEvidence({
    projectId: "synthetic-project-a",
    draft: validDraft({ fieldStatus: "discrepancy", fieldReference: "Synthetic mismatch note" }),
    sources: [source], id: "service-a-1", recordedAt,
  });
  const result = reviewUndergroundServiceEvidence([entry], [{ ...source, sha256: "b".repeat(64) }]);
  assert.equal(result.status, "hold");
  assert.ok(result.findings.some(text => /source is missing or has changed/.test(text)));
  assert.ok(result.findings.some(text => /field discrepancy/.test(text)));
});

test("future received or shared dates remain unresolved, and mismatched project records are flagged without being treated as current", () => {
  const future = createUndergroundServiceEvidence({
    projectId: "synthetic-project-a",
    draft: validDraft({ receivedDate: "2026-10-21", sharedDate: "2026-10-22" }),
    sources: [source], id: "service-a-future", recordedAt,
  });
  const futureReview = reviewUndergroundServiceEvidence([future], [source], "2026-10-20", "synthetic-project-a");
  assert.ok(futureReview.findings.some(text => /information received date is in the future/.test(text)));
  assert.ok(futureReview.findings.some(text => /date shared is in the future/.test(text)));

  const mismatchReview = reviewUndergroundServiceEvidence([future], [source], "2026-10-20", "synthetic-project-b");
  assert.ok(mismatchReview.findings.some(text => /different project identity and was withheld/.test(text)));
  assert.ok(!mismatchReview.findings.some(text => /2026-10-21|SYNTHETIC/.test(text)));
});

test("service evidence review shows missing statutory information and stale owner responses as unresolved holds", () => {
  const entry = createUndergroundServiceEvidence({
    projectId: "synthetic-project-a",
    draft: validDraft({ sourceDocumentId: "", sourceValidUntil: "", locationDepthNote: "", sharedWith: "", sharedDate: "", managementControlConsideration: "", receivingPcbusConsideration: "", considerationNote: "", fieldStatus: "not-checked", fieldMethod: "not-recorded", fieldReference: "", workConditions: "" }),
    sources: [source], id: "service-a-1", recordedAt,
  });
  const result = reviewUndergroundServiceEvidence([entry], [source], "2026-10-20");
  assert.equal(result.status, "hold");
  assert.ok(result.findings.some(text => /owner validity or expiry is not recorded/.test(text)));
  assert.ok(result.findings.some(text => /source-reported location and depth are not recorded/.test(text)));
  assert.ok(result.findings.some(text => /excavation conditions.*not recorded/.test(text)));
  assert.ok(result.findings.some(text => /receiving work team is not recorded as having received/.test(text)));
  assert.ok(result.findings.some(text => /date this information was shared/.test(text)));
  assert.ok(result.findings.some(text => /person with management or control.*not recorded/.test(text)));
  assert.ok(result.findings.some(text => /receiving PCBU.*not recorded/.test(text)));
  assert.ok(result.findings.some(text => /considered in planning the excavation/.test(text)));
  assert.ok(result.findings.some(text => /field location is not recorded/.test(text)));

  const stale = createUndergroundServiceEvidence({
    projectId: "synthetic-project-a", draft: validDraft({ sourceValidUntil: "2026-10-19" }),
    sources: [source], id: "service-a-2", recordedAt,
  });
  assert.ok(reviewUndergroundServiceEvidence([stale], [source], "2026-10-20").findings.some(text => /validity date has expired/.test(text)));
});

test("older saved service drafts and records migrate with explicit unresolved values", () => {
  const draft = validDraft();
  const legacyDraft: Record<string, unknown> = { ...draft };
  delete legacyDraft.sourceValidUntil;
  delete legacyDraft.workAreaDescription;
  delete legacyDraft.locationDepthNote;
  delete legacyDraft.fieldMethod;
  delete legacyDraft.workConditions;
  delete legacyDraft.sharedWith;
  delete legacyDraft.sharedDate;
  delete legacyDraft.managementControlConsideration;
  delete legacyDraft.receivingPcbusConsideration;
  delete legacyDraft.considerationNote;
  delete legacyDraft.swmsStatus;
  delete legacyDraft.swmsSourceDocumentId;
  delete legacyDraft.swmsReference;
  delete legacyDraft.swmsApplicabilityBasis;
  const migratedDraft = undergroundServiceDraftSchema.parse(legacyDraft);
  assert.equal(migratedDraft.sourceValidUntil, "");
  assert.equal(migratedDraft.workAreaDescription, "");
  assert.equal(migratedDraft.locationDepthNote, "");
  assert.equal(migratedDraft.fieldMethod, "not-recorded");
  assert.equal(migratedDraft.workConditions, "");
  assert.equal(migratedDraft.sharedWith, "");
  assert.equal(migratedDraft.sharedDate, "");
  assert.equal(migratedDraft.managementControlConsideration, "");
  assert.equal(migratedDraft.receivingPcbusConsideration, "");
  assert.equal(migratedDraft.considerationNote, "");
  assert.equal(migratedDraft.swmsStatus, "not-assessed");
  assert.equal(migratedDraft.swmsSourceDocumentId, "");
  assert.equal(migratedDraft.swmsReference, "");
  assert.equal(migratedDraft.swmsApplicabilityBasis, "");

  const current = createUndergroundServiceEvidence({
    projectId: "synthetic-project-a", draft, sources: [source], id: "service-a-legacy", recordedAt,
  });
  const legacyRecord: Record<string, unknown> = { ...current };
  delete legacyRecord.sourceValidUntil;
  delete legacyRecord.workAreaDescription;
  delete legacyRecord.locationDepthNote;
  delete legacyRecord.fieldMethod;
  delete legacyRecord.workConditions;
  delete legacyRecord.sharedWith;
  delete legacyRecord.sharedDate;
  delete legacyRecord.managementControlConsideration;
  delete legacyRecord.receivingPcbusConsideration;
  delete legacyRecord.considerationNote;
  delete legacyRecord.swmsStatus;
  delete legacyRecord.swmsSource;
  delete legacyRecord.swmsReference;
  delete legacyRecord.swmsApplicabilityBasis;
  const migratedRecord = undergroundServiceEvidenceSchema.parse(legacyRecord);
  assert.equal(migratedRecord.sourceValidUntil, null);
  assert.equal(migratedRecord.workAreaDescription, "");
  assert.equal(migratedRecord.locationDepthNote, "");
  assert.equal(migratedRecord.fieldMethod, "not-recorded");
  assert.equal(migratedRecord.workConditions, "");
  assert.equal(migratedRecord.sharedWith, "");
  assert.equal(migratedRecord.sharedDate, null);
  assert.equal(migratedRecord.managementControlConsideration, "");
  assert.equal(migratedRecord.receivingPcbusConsideration, "");
  assert.equal(migratedRecord.considerationNote, "");
  assert.equal(migratedRecord.swmsStatus, "not-assessed");
  assert.deepEqual(migratedRecord.swmsSource, { kind: "declared-reference" });
  assert.equal(migratedRecord.swmsReference, "");
  assert.equal(migratedRecord.swmsApplicabilityBasis, "");
});

test("partial topic drafts remain editable while the final evidence action enforces dependencies", () => {
  const incomplete = undergroundServiceDraftSchema.parse(validDraft({
    receivedDate: "2026-10-0",
    swmsStatus: "document-linked",
    swmsApplicabilityBasis: "",
    swmsSourceDocumentId: "",
    swmsReference: "",
  }));
  assert.equal(incomplete.receivedDate, "2026-10-0");
  assert.equal(incomplete.swmsStatus, "document-linked");
  assert.equal(incomplete.swmsSourceDocumentId, "");
  assert.throws(() => createUndergroundServiceEvidence({
    projectId: "synthetic-project-a", draft: incomplete, sources: [source], id: "service-a-incomplete", recordedAt,
  }), /real calendar date/);

  const missingSwmsSource = undergroundServiceDraftSchema.parse(validDraft({
    swmsStatus: "document-linked",
    swmsApplicabilityBasis: "Synthetic duty-holder basis",
    swmsSourceDocumentId: "",
    swmsReference: "Synthetic SWMS section 4",
  }));
  assert.throws(() => createUndergroundServiceEvidence({
    projectId: "synthetic-project-a", draft: missingSwmsSource, sources: [source], id: "service-a-missing-swms", recordedAt,
  }), /Link a project source reported as the SWMS/);

  const invalidDate = validDraft({ receivedDate: "2026-02-30" });
  assert.throws(() => createUndergroundServiceEvidence({
    projectId: "synthetic-project-a", draft: invalidDate, sources: [source], id: "service-a-invalid-date", recordedAt,
  }), /real calendar date/);
});

test("SWMS status and revision are project-linked, explained, and always remain on hold", () => {
  const documented = createUndergroundServiceEvidence({
    projectId: "synthetic-project-a",
    draft: validDraft({
      swmsStatus: "document-linked",
      swmsSourceDocumentId: swmsSource.id,
      swmsReference: "Synthetic SWMS A.pdf, section 4",
      swmsApplicabilityBasis: "Synthetic duty-holder review: excavation involving services; test fixture only.",
    }),
    sources: [source, swmsSource], id: "service-a-swms", recordedAt,
  });
  assert.deepEqual(documented.swmsSource, { kind: "project-document", documentId: swmsSource.id, sha256: swmsSource.sha256, name: swmsSource.name });
  assert.equal(reviewUndergroundServiceEvidence([documented], [source, swmsSource], "2026-10-20").status, "hold");
  const changed = reviewUndergroundServiceEvidence([documented], [source, { ...swmsSource, sha256: "d".repeat(64) }], "2026-10-20");
  assert.ok(changed.findings.some(text => /linked SWMS document is missing or changed/.test(text)));
  assert.equal(changed.status, "hold");
  assert.throws(() => createUndergroundServiceEvidence({
    projectId: "synthetic-project-b",
    draft: validDraft({ swmsStatus: "document-linked", swmsSourceDocumentId: swmsSource.id, swmsReference: "Synthetic section 4", swmsApplicabilityBasis: "Synthetic basis" }),
    sources: [source], id: "service-b-swms", recordedAt,
  }), /selected project source reported as the SWMS is no longer part of this project/);
  assert.equal(undergroundServiceDraftSchema.parse(validDraft({ swmsStatus: "document-linked", swmsApplicabilityBasis: "Synthetic basis" })).swmsStatus, "document-linked");
  assert.equal(undergroundServiceDraftSchema.parse(validDraft({ swmsStatus: "not-applicable" })).swmsStatus, "not-applicable");
  for (const swmsStatus of ["not-assessed", "required-not-recorded", "not-applicable"] as const) {
    const entry = createUndergroundServiceEvidence({
      projectId: "synthetic-project-a",
      draft: validDraft({ swmsStatus, swmsApplicabilityBasis: swmsStatus === "not-assessed" ? "" : "Synthetic duty-holder basis; test only." }),
      sources: [source], id: `service-a-${swmsStatus}`, recordedAt,
    });
    const result = reviewUndergroundServiceEvidence([entry], [source]);
    assert.equal(result.status, "hold", `${swmsStatus} must not clear excavation`);
    if (swmsStatus === "not-assessed") assert.ok(result.findings.some(text => /not been assessed/.test(text)));
    if (swmsStatus === "required-not-recorded") assert.ok(result.findings.some(text => /required but no linked SWMS document/.test(text)));
    if (swmsStatus === "not-applicable") assert.ok(result.findings.some(text => /duty holder's work-specific basis/.test(text)));
  }
});

test("sharing, consideration and retention evidence do not release the excavation hold", () => {
  const entry = createUndergroundServiceEvidence({
    projectId: "synthetic-project-a", draft: validDraft(), sources: [source], id: "service-a-shared", recordedAt,
  });
  assert.equal(entry.sharedWith, "Synthetic excavation crew lead");
  assert.equal(entry.sharedDate, "2026-10-20");
  assert.match(entry.managementControlConsideration, /controller record/);
  assert.match(entry.receivingPcbusConsideration, /receiving excavation PCBU/);
  assert.match(entry.considerationNote, /owner's hand-exposure restriction/);
  const review = reviewUndergroundServiceEvidence([entry], [source], "2026-10-20");
  assert.equal(review.status, "hold");
  assert.ok(review.findings.some(text => /cannot clear excavation/.test(text)));
});

test("visible Queensland excavation guidance preserves s304 duties, conditional retention, and no-clearance limits", () => {
  const panel = readFileSync(new URL("./ResidentialBuildingDraftPanel.tsx", import.meta.url), "utf8");
  assert.match(panel, /person with management or control of the workplace must take <strong>all reasonable steps<\/strong>/);
  assert.match(panel, /Under s304\(3\), that person must provide the information to any person they engage to carry out the excavation/);
  assert.match(panel, /Under s304\(4\), the controller and any PCBU given the information under s304\(3\) must have regard to it/);
  assert.match(panel, /other relevant parties, including subcontractors and plant operators, should also receive them/);
  assert.match(panel, /made available to any worker, principal contractor and subcontractor/);
  assert.match(panel, /BYDA plans are indicative and do not show exact service locations or depths/);
  assert.match(panel, /They cover participating asset owners and may omit non-member, domestic or privately installed services/);
  assert.match(panel, /Never assume depth/);
  assert.match(panel, /RBL.TOP.004.REF.BYDA-COVERAGE/);
  assert.match(panel, /https:\/\/www\.byda\.com\.au\/faqs\//);
  assert.match(panel, /A BYDA response is not excavation approval/);
  assert.match(panel, /if a notifiable incident occurs in connection with that excavation, for at least two years after the incident/);
  assert.match(panel, /The two-year minimum is conditional on that related incident/);
  assert.match(panel, /does not determine which duties apply or prove that they were met/);
  assert.match(panel, /This device-only draft does not ensure information remains available for inspection for the applicable period/);
  assert.match(panel, /Excavation Work Code of Practice 2021 says in section 3\.6, PDF page 24 \(footer: Page 24 of 62\), that a SWMS must be prepared/);
  assert.match(panel, /section 3\.3, PDF page 18/);
  assert.match(panel, /WHS Act 2011 s26A/);
  assert.match(panel, /WHS Regulation ss291 and 299 require a PCBU whose undertaking includes HRCW to ensure a SWMS is prepared before that work starts/);
  assert.match(panel, /does not inspect or verify the source contents/);
  assert.match(panel, /If an underground electrical cable is found or contacted, do not move it; contact the electricity distributor immediately and follow its advice/);
  assert.match(panel, /Queensland only/);
});
