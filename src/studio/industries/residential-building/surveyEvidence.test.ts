import assert from "node:assert/strict";
import test from "node:test";
import { createEmptyResidentialExcavationEvidenceSection } from "./excavationEvidence.ts";
import { createEmptyResidentialSiteEstablishmentEvidenceSection } from "./siteEstablishmentEvidence.ts";
import { createEmptyResidentialBuildingForm, residentialBuildingFormSchema } from "./residentialBuildingForm.ts";
import {
  createEmptyResidentialSurveyDraft,
  createResidentialSurveyEvidence,
  residentialSurveyEvidenceSchema,
  reviewResidentialSurveyEvidence,
  type ResidentialSurveyDraft,
} from "./surveyEvidence.ts";

const source = { id: "synthetic-survey-plan-a", name: "Synthetic site survey A.pdf", sha256: "a".repeat(64) };
const recordedAt = "2026-10-20T12:00:00.000Z";

function completeDraft(): ResidentialSurveyDraft {
  return {
    ...createEmptyResidentialSurveyDraft(),
    sourceDocumentId: source.id,
    lotReference: "Synthetic Lot 7",
    surveyorOrCompany: "Synthetic Survey Group",
    surveyDate: "2026-10-19",
    surveyRevision: "Synthetic issue B",
    sourceReference: "Synthetic Site Plan S-01, page 1, boundary and benchmark table",
    horizontalCrs: "Synthetic GDA2020 / MGA zone",
    horizontalUnits: "metres",
    verticalDatum: "Synthetic AHD",
    benchmarkReference: "Synthetic BM-01",
    horizontalAccuracy: "Synthetic stated ±0.02 m",
    verticalAccuracy: "Synthetic stated ±0.03 m",
    coverage: "Synthetic parcel and 5 m surrounding strip",
    limitations: "Synthetic note: services not surveyed",
  };
}

test("residential survey evidence is bound to the active project source and exact topic/stage IDs", () => {
  const entry = createResidentialSurveyEvidence({
    projectId: "synthetic-project-a", draft: completeDraft(), sources: [source], id: "survey-a-1", recordedAt,
  });
  assert.equal(entry.projectId, "synthetic-project-a");
  assert.equal(entry.industryCode, "RBL");
  assert.equal(entry.topicId, "RBL.TOP.002");
  assert.equal(entry.stageId, "RBL.STG.003");
  assert.deepEqual(entry.source, { kind: "project-document", documentId: source.id, sha256: source.sha256, name: source.name });
  assert.equal(entry.reviewState, "unreviewed");
  assert.throws(() => createResidentialSurveyEvidence({
    projectId: "synthetic-project-b", draft: completeDraft(), sources: [], id: "survey-b-1", recordedAt,
  }), /current source document from this project/);
});

test("missing CRS, datum, units or accuracy stays on hold and never creates geometry", () => {
  const draft = completeDraft();
  draft.horizontalCrs = "";
  draft.horizontalUnits = "not-stated";
  draft.verticalDatum = "";
  draft.horizontalAccuracy = "";
  draft.verticalAccuracy = "";
  const entry = createResidentialSurveyEvidence({
    projectId: "synthetic-project-a", draft, sources: [source], id: "survey-a-incomplete", recordedAt,
  });
  const review = reviewResidentialSurveyEvidence([entry], [source], "synthetic-project-a");
  assert.equal(review.status, "hold");
  assert.ok(review.findings.some(text => /horizontal CRS is not recorded/.test(text)));
  assert.ok(review.findings.some(text => /vertical datum is not recorded/.test(text)));
  assert.ok(review.findings.some(text => /horizontal accuracy is not recorded/.test(text)));
  assert.ok(review.findings.some(text => /vertical accuracy is not recorded/.test(text)));
  assert.ok(review.findings.some(text => /does not transform coordinates/.test(text)));
  assert.throws(() => residentialSurveyEvidenceSchema.parse({ ...entry, geometry: { coordinates: [] } }));
});

test("changed source revision and wrong project identity are withheld with a hold", () => {
  const entry = createResidentialSurveyEvidence({
    projectId: "synthetic-project-a", draft: completeDraft(), sources: [source], id: "survey-a-stale", recordedAt,
  });
  const changedHash = { ...source, sha256: "b".repeat(64) };
  const staleReview = reviewResidentialSurveyEvidence([entry], [changedHash], "synthetic-project-a");
  assert.equal(staleReview.status, "hold");
  assert.ok(staleReview.findings.some(text => /source is missing or has changed/.test(text)));

  const wrongProjectReview = reviewResidentialSurveyEvidence([entry], [source], "synthetic-project-b");
  assert.equal(wrongProjectReview.status, "hold");
  assert.ok(wrongProjectReview.findings.some(text => /different project and is withheld/.test(text)));
});

test("legacy residential forms open with empty evidence-hold sections and preserve their service records", () => {
  const legacy = createEmptyResidentialBuildingForm();
  const parsed = residentialBuildingFormSchema.parse({ undergroundServices: legacy.undergroundServices });
  assert.deepEqual(parsed.surveyEvidence, { draft: createEmptyResidentialSurveyDraft(), records: [] });
  assert.deepEqual(parsed.excavationEvidence, createEmptyResidentialExcavationEvidenceSection());
  assert.deepEqual(parsed.siteEstablishmentEvidence, createEmptyResidentialSiteEstablishmentEvidenceSection());
  assert.deepEqual(parsed.undergroundServices, legacy.undergroundServices);
});
