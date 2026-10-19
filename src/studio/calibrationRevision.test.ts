import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createScaleCalibrationCandidate, createUnverifiedCalibration, lockCalibration } from "./calibration.ts";
import { createDefaultJob, type FencingJob } from "./domain.ts";
import {
  calibrationLineageForSheet,
  calibrationMeasurementIssue,
  sourceDrawingRevisionContext,
} from "./calibrationRevision.ts";

const sourceSha256 = "a".repeat(64);
const otherSha256 = "b".repeat(64);

function importedJob(): FencingJob {
  const job = createDefaultJob();
  const document = {
    id: "drawing-revision-b",
    name: "Synthetic-plan.pdf",
    kind: "pdf" as const,
    importedAt: "2026-10-19T00:00:00.000Z",
    pageCount: 2,
    sha256: sourceSha256,
    source: "web" as const,
  };
  job.documents = [document];
  job.activeDocumentId = document.id;
  const candidate = createScaleCalibrationCandidate({
    id: "scale-rev-b-sheet-0",
    pageRotationDeg: 0,
    source: "declared",
    metresPerUnit: 0.01,
    confidence: 0.98,
    provenance: {
      method: "synthetic title-block scale",
      evidence: "Synthetic drawing records 1:100",
      documentId: document.id,
      sourceSha256,
    },
  });
  job.calibrations = [lockCalibration({
    ...createUnverifiedCalibration(0),
    coordinateSpace: "source-page-v1",
    candidates: [candidate],
  }, candidate.id)];
  return job;
}

function registerCurrent(job: FencingJob) {
  job.sourceDrawingRegister = {
    schemaVersion: 1,
    drawings: [{
      id: "drawing-ground-floor",
      title: "Synthetic ground floor plan",
      drawingNumber: "A-01",
      discipline: "Architecture",
      revisions: [{
        documentId: "drawing-revision-b",
        sourceSha256,
        revisionLabel: "B",
        issueDateText: "2026-10-19",
        metadataConfirmed: true,
        supersedesDocumentId: null,
      }],
      currentDocumentId: "drawing-revision-b",
    }],
  };
}

describe("per-sheet calibration source lineage", () => {
  it("shows the explicitly confirmed drawing and revision while accepting its matching calibration", () => {
    const job = importedJob();
    registerCurrent(job);
    const context = sourceDrawingRevisionContext(job);
    const lineage = calibrationLineageForSheet(job, 0);

    assert.equal(context.status, "current");
    assert.equal(context.revisionLabel, "B");
    assert.equal(context.drawingNumber, "A-01");
    assert.equal(context.issue, null);
    assert.equal(lineage.state, "locked");
    assert.equal(lineage.candidateMatchesActiveSource, true);
    assert.equal(lineage.measurementIssue, null);
  });

  it("keeps an exact but unregistered import explicit without inventing a revision label", () => {
    const job = importedJob();
    const context = sourceDrawingRevisionContext(job);
    const lineage = calibrationLineageForSheet(job, 0);

    assert.equal(context.status, "unregistered");
    assert.equal(context.revisionLabel, null);
    assert.equal(context.issue, null);
    assert.equal(lineage.candidateMatchesActiveSource, true);
    assert.equal(lineage.measurementIssue, null);
  });

  it("blocks measurements when a registered older issue is active", () => {
    const job = importedJob();
    registerCurrent(job);
    job.sourceDrawingRegister!.drawings[0].currentDocumentId = "drawing-revision-c";

    const issue = calibrationMeasurementIssue(job, 0);
    const lineage = calibrationLineageForSheet(job, 0);
    assert.equal(sourceDrawingRevisionContext(job).status, "not-current");
    assert.match(issue ?? "", /not confirmed as current/);
    assert.equal(lineage.state, "stale");
    assert.equal(lineage.candidateMatchesActiveSource, true);
  });

  it("blocks source-byte mismatch and unconfirmed current revision metadata", () => {
    const mismatched = importedJob();
    registerCurrent(mismatched);
    mismatched.documents[0].sha256 = otherSha256;
    assert.equal(sourceDrawingRevisionContext(mismatched).status, "hash-mismatch");
    assert.match(calibrationMeasurementIssue(mismatched, 0) ?? "", /do not match the registered/);

    const unconfirmed = importedJob();
    registerCurrent(unconfirmed);
    unconfirmed.sourceDrawingRegister!.drawings[0].revisions[0].metadataConfirmed = false;
    assert.equal(sourceDrawingRevisionContext(unconfirmed).status, "unconfirmed");
    assert.match(calibrationMeasurementIssue(unconfirmed, 0) ?? "", /details are not confirmed/);
  });

  it("reports unresolved scale conflicts before the generic locked-scale message", () => {
    const job = importedJob();
    const calibration = { ...job.calibrations[0], locked: false, conflict: {
      candidateIds: ["scale-rev-b-sheet-0", "scale-other"],
      maxRelativeDifference: 0.02,
    } };
    assert.match(calibrationMeasurementIssue(job, 0, calibration) ?? "", /candidates conflict/);
    job.calibrations[0] = calibration;
    assert.equal(calibrationLineageForSheet(job, 0).state, "conflict");
  });
});
