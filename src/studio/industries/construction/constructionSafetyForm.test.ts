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
import { EMPTY_PROJECT_RECORDS, industryProjectRecordsFrom, type IndustryProjectRecords, type ProjectPhoto, type ProjectSupportingDocument } from "../projectRecords.ts";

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

// F-11: a permit is its document in the project's supporting documents; an observation closes with a photo stored in the project.
const permitDoc = (over: Partial<ProjectSupportingDocument> = {}): ProjectSupportingDocument => ({
  entryId: "sup-p1", documentId: "doc-p1", title: "Hot work permit P1", type: "approval", reviewState: "confirmed-current",
  sha256: "e".repeat(64), fileName: "Synthetic-P1-hot-work.pdf", fileMatches: true, ...over,
});
const photo: ProjectPhoto = { photoId: "ph-o1", name: "Synthetic-cable-fixed.png", sha256: "f".repeat(64), capturedAt: null, addedAt: "2026-10-21T00:00:00.000Z", caption: "" };
const recordsWith = (documents: ProjectSupportingDocument[], photos: ProjectPhoto[] = []): IndustryProjectRecords => ({ ...EMPTY_PROJECT_RECORDS, supportingDocuments: documents, photos });

test("F-11: a permit resting on its confirmed, unchanged document covers its work, and the document is listed", () => {
  const result = calculateConstructionForm(form({ safetyPermits: [permit({ permitEntryId: "sup-p1" })] }), recordsWith([permitDoc()]));
  assert.deepEqual(result.siteSafety!.issues, []);
  assert.equal(result.siteSafety!.permitCount, 1);
  assert.equal(calculateConstructionForm(form({ safetyPermits: [permit({ permitEntryId: "sup-p1" })] }), recordsWith([])).siteSafety!.permitCount, 1, "a permit that covers no work is still counted");
  assert.deepEqual(result.siteSafety!.permitDocuments, [{ permitId: "P1", entryId: "sup-p1", title: "Hot work permit P1", fileName: "Synthetic-P1-hot-work.pdf", sha256: "e".repeat(64), status: "confirmed" }]);
});

test("F-11: a permit whose document is not confirmed, changed or gone does not cover work, so the work is reported", () => {
  const cases: Array<[IndustryProjectRecords, string, string]> = [
    [recordsWith([permitDoc({ reviewState: "needs-review" })]), "permit-document-not-confirmed", "not-confirmed"],
    [recordsWith([permitDoc({ fileMatches: false })]), "permit-document-file-changed", "file-changed"],
    [recordsWith([]), "permit-document-missing", "missing"],
  ];
  for (const [records, kind, status] of cases) {
    const result = calculateConstructionForm(form({ safetyPermits: [permit({ permitEntryId: "sup-p1" })] }), records);
    const kinds: string[] = result.siteSafety!.issues.map((issue) => issue.kind);
    assert.ok(kinds.includes(kind) && kinds.includes("work-without-a-covering-permit"), `${kind}: ${kinds}`);
    assert.equal(result.siteSafety!.permitDocuments[0].status, status);
  }
  assert.equal(constructionIssueSentence({ kind: "permit-document-not-confirmed", permitId: "P1", title: "Hot work permit P1" }), "Permit P1 rests on Hot work permit P1, which is not confirmed as current in the project's supporting documents, so it covers no work.");
  assert.equal(constructionIssueSentence({ kind: "permit-document-file-changed", permitId: "P1", title: "Hot work permit P1" }), "Permit P1 rests on Hot work permit P1, whose file no longer matches the fingerprint recorded when it was added, so it covers no work.");
  assert.equal(constructionIssueSentence({ kind: "permit-document-missing", permitId: "P1", entryId: "sup-p1" }), "Permit P1 rests on a document that is no longer in the project's supporting documents, so it covers no work.");
});

test("F-11: an observation closes with a photo stored in the project; a photo no longer there is said and closes nothing", () => {
  const closed = observation({ severity: "high" as const, closedOn: "2026-10-21", closedBy: "Supervisor", evidencePhotoId: "ph-o1", evidenceSha256: "f".repeat(64) });
  const result = calculateConstructionForm(form({ safetyObservations: [closed] }), recordsWith([], [photo]));
  assert.deepEqual(result.siteSafety!.issues, []);
  assert.deepEqual(result.siteSafety!.observationPhotos, [{ observationId: "O1", photoId: "ph-o1", name: "Synthetic-cable-fixed.png", sha256: "f".repeat(64) }]);
  // Chief point 2 (2026-10-29): evidence that no longer exists proves nothing, so the fingerprint stored when the photo was chosen
  // does not close the observation. It stays open, and a high-severity one is flagged as open.
  const gone = calculateConstructionForm(form({ safetyObservations: [closed] }), recordsWith([], []));
  assert.ok(gone.siteSafety!.issues.some((issue) => issue.kind === "open-high-severity-observation"), "the observation stays open");
  assert.deepEqual(gone.siteSafety!.observationPhotos, []);
  const missing = gone.siteSafety!.issues.find((issue) => issue.kind === "observation-photo-missing");
  assert.deepEqual(missing, { kind: "observation-photo-missing", observationId: "O1", photoId: "ph-o1" });
  assert.equal(constructionIssueSentence(missing!), "Observation O1's closing photo is no longer in the project, so the observation is not closed.");
});

test("F-11: typed permits and evidence behave as before, and an older draft opens unlinked", () => {
  assert.deepEqual(calculateConstructionForm(form(), recordsWith([permitDoc()])).siteSafety!.issues, []);
  const { permitEntryId, ...olderPermit } = createEmptyConstructionSafetyPermit();
  void permitEntryId;
  const { evidencePhotoId, ...olderObservation } = createEmptyConstructionSafetyObservation();
  void evidencePhotoId;
  const parsed = constructionFormSchema.parse({ ...createEmptyConstructionForm(), safetyPermits: [olderPermit], safetyObservations: [olderObservation] });
  assert.deepEqual([parsed.safetyPermits[0].permitEntryId, parsed.safetyObservations[0].evidencePhotoId], ["", ""]);
});

// Review finding 6 (2026-10-29): the project's records are told what this device's own storage holds, each file read back and
// hash-checked (documents) or verified when the project opened (photos). Metadata alone never confirms a permit or closes an observation.
test("F-11 finding 6: a permit whose confirmed document is missing or changed on this device covers no work; an observation whose photo is missing or damaged is not closed", () => {
  const H = "e".repeat(64);
  const records = (files: ReadonlyMap<string, { state: "missing" } | { state: "present"; sha256: string }> | undefined, photoState: string | undefined) => industryProjectRecordsFrom({
    documents: [{ id: "doc-p1", name: "Synthetic-P1-hot-work.pdf", sha256: H }],
    supportingDocumentRegister: { schemaVersion: 1, requirements: [], entries: [{ id: "sup-p1", documentId: "doc-p1", sourceSha256: H, type: "approval", title: "Hot work permit P1", reviewState: "confirmed-current", scope: { kind: "project" }, drawingReferences: [], note: "" }] },
    photos: [{ id: "ph-o1", name: "Synthetic-cable-fixed.png", sha256: "f".repeat(64), capturedAt: null, addedAt: "2026-10-21T00:00:00.000Z", caption: "" }],
    ...(files ? { documentFiles: files } : {}), ...(photoState ? { photoStates: { "ph-o1": photoState } } : {}),
  });
  const closed = observation({ severity: "high" as const, closedOn: "2026-10-21", closedBy: "Supervisor", evidencePhotoId: "ph-o1", evidenceSha256: "f".repeat(64) });
  const work = form({ safetyPermits: [permit({ permitEntryId: "sup-p1" })], safetyObservations: [closed] });
  const cases: Array<[ReadonlyMap<string, { state: "missing" } | { state: "present"; sha256: string }> | undefined, string | undefined, string, string, string]> = [
    // The finding's input: the register and the document metadata both hold H and say confirmed current, but the file is not on this device.
    [new Map([["doc-p1", { state: "missing" as const }]]), "missing", "missing",
      "Permit P1 rests on Hot work permit P1, whose file is not in this device's storage, so it covers no work.",
      "Observation O1's closing photo is not in this device's storage, so the observation is not closed."],
    [new Map([["doc-p1", { state: "present" as const, sha256: "a".repeat(64) }]]), "corrupt", "changed",
      "Permit P1 rests on Hot work permit P1, whose file no longer matches the fingerprint recorded when it was added, so it covers no work.",
      "Observation O1's closing photo no longer matches the fingerprint recorded with it, so the observation is not closed."],
    [undefined, undefined, "unchecked",
      "Permit P1 rests on Hot work permit P1, whose file has not yet been read back and checked on this device, so it covers no work.",
      "Observation O1's closing photo has not yet been checked on this device, so the observation is not closed."],
  ];
  for (const [files, photoState, fileState, permitSentence, observationSentence] of cases) {
    const built = records(files, photoState);
    assert.deepEqual([built.supportingDocuments[0].fileMatches, built.supportingDocuments[0].fileState], [false, fileState]);
    const result = calculateConstructionForm(work, built);
    const kinds: string[] = result.siteSafety!.issues.map((issue) => issue.kind);
    assert.ok(kinds.includes("permit-document-file-changed") && kinds.includes("work-without-a-covering-permit"), `${fileState}: ${kinds}`);
    assert.equal(result.siteSafety!.permitDocuments[0].status, "file-changed");
    assert.ok(kinds.includes("observation-photo-unverified") && kinds.includes("open-high-severity-observation"), `${fileState}: the observation stays open: ${kinds}`);
    assert.deepEqual(result.siteSafety!.observationPhotos, []);
    assert.equal(constructionIssueSentence(result.siteSafety!.issues.find((issue) => issue.kind === "permit-document-file-changed")!), permitSentence);
    assert.equal(constructionIssueSentence(result.siteSafety!.issues.find((issue) => issue.kind === "observation-photo-unverified")!), observationSentence);
  }
  const unreadable = calculateConstructionForm(work, records(new Map([["doc-p1", { state: "present" as const, sha256: H }]]), "unverified"));
  assert.equal(constructionIssueSentence(unreadable.siteSafety!.issues.find((issue) => issue.kind === "observation-photo-unverified")!), "Observation O1's closing photo could not be read back and checked on this device, so the observation is not closed.");
  // Read back and matching on this device: the permit covers its work and the observation closes, as before.
  const verified = calculateConstructionForm(work, records(new Map([["doc-p1", { state: "present" as const, sha256: H }]]), "ready"));
  assert.deepEqual(verified.siteSafety!.issues, []);
  assert.equal(verified.siteSafety!.permitDocuments[0].status, "confirmed");
  assert.equal(verified.siteSafety!.observationPhotos.length, 1);
});
