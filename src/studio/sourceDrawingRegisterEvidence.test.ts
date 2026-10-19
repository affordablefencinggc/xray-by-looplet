import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import {
  createDefaultJob,
  createGateSpecification,
  createRunSpecification,
  type FencingJob,
  type SourceDrawingRecord,
  type SourceDrawingRevisionEntry,
} from "./domain.ts";
import {
  applySourceDrawingRegisterCommand,
  sourceRevisionEvidenceInventory,
} from "./sourceDrawingRegisterModel.ts";

const NOW = "2026-10-19T00:00:00.000Z";

function source(id: string, bytes: string) {
  return {
    id,
    name: `${id}.svg`,
    kind: "svg" as const,
    importedAt: NOW,
    pageCount: 1,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    source: "web" as const,
  };
}

function registerTwoIssues(job: FencingJob, first: ReturnType<typeof source>, second: ReturnType<typeof source>) {
  let next: FencingJob = { ...job, documents: [...job.documents, first, second], activeDocumentId: first.id };
  next = applySourceDrawingRegisterCommand(next, {
    type: "register-document",
    documentId: first.id,
    title: "Synthetic floor plan",
    drawingNumber: "A-101",
    discipline: "Architectural",
    revisionLabel: "P1",
    issueDateText: "2026-01-02",
  }, NOW);
  const drawingId = next.sourceDrawingRegister!.drawings[0]!.id;
  next = applySourceDrawingRegisterCommand(next, {
    type: "add-revision",
    drawingId,
    documentId: second.id,
    supersedesDocumentId: first.id,
    revisionLabel: "P2",
    issueDateText: "2026-02-03",
  }, NOW);
  return { job: next, drawingId };
}

function revision(documentId: string, sourceSha256: string, supersedesDocumentId: string | null = null): SourceDrawingRevisionEntry {
  return {
    documentId,
    sourceSha256,
    revisionLabel: documentId.endsWith("a") ? "P1" : "P2",
    issueDateText: "2026-01-02",
    metadataConfirmed: true,
    supersedesDocumentId,
  };
}

function drawingWithIssues(first: ReturnType<typeof source>, second: ReturnType<typeof source>): SourceDrawingRecord {
  return {
    id: "drawing-fixture",
    title: "Synthetic drawing",
    drawingNumber: "A-101",
    discipline: "Architectural",
    revisions: [
      revision(first.id, first.sha256!, null),
      revision(second.id, second.sha256!, first.id),
    ],
    currentDocumentId: second.id,
  };
}

describe("source drawing revision evidence inventory", () => {
  it("counts only explicit exact-source links and supporting references for the selected issue", () => {
    const first = source("plan-a", "first synthetic plan");
    const second = source("plan-b", "second synthetic plan");
    const supportingFile = source("spec-c", "synthetic specification");
    const job = createDefaultJob(NOW);
    job.id = "project-fixture";
    job.documents = [job.documents[0]!, first, second, supportingFile];
    job.activeDocumentId = first.id;

    const drawing = drawingWithIssues(first, second);
    job.sourceDrawingRegister = { schemaVersion: 1, drawings: [drawing] };
    const calibrationCandidate: FencingJob["calibrations"][number]["candidates"][number] = {
      id: "calibration-a",
      pageRotationDeg: 0,
      source: "manual",
      metresPerUnit: 1,
      confidence: 1,
      inputDistance: { value: 2, unit: "m" },
      knownDistanceM: 2,
      points: [{ x: 0, y: 0 }, { x: 2, y: 0 }],
      provenance: {
        method: "manual calibration",
        evidence: "Synthetic 2 m dimension",
        documentId: first.id,
        sourceSha256: first.sha256!,
      },
    };
    job.calibrations = [{ ...job.calibrations[0]!, candidates: [calibrationCandidate] }];

    const exactRun: FencingJob["runs"][number] = {
      id: "run-a",
      revision: 1,
      quantityOrigin: "manual",
      sourceRef: { documentId: first.id, sourceSha256: first.sha256! },
      sheet: 0,
      label: "Boundary",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
      lengthM: 10,
      specification: createRunSpecification(),
      photoIds: [],
      review: { status: "needs-review", decidedAt: null, decidedBy: "", note: "" },
    };
    const wrongHashRun: FencingJob["runs"][number] = {
      ...exactRun,
      id: "run-a-wrong-hash",
      sourceRef: { documentId: first.id, sourceSha256: second.sha256! },
    };
    job.runs = [exactRun, wrongHashRun];
    job.gates = [{
      ...createGateSpecification(),
      id: "gate-a",
      revision: 1,
      sourceRef: { documentId: first.id, sourceSha256: first.sha256! },
      sheet: 0,
      label: "Entry gate",
      point: { x: 5, y: 0 },
      runId: exactRun.id,
      photoIds: [],
      review: { status: "needs-review", decidedAt: null, decidedBy: "", note: "" },
    }];
    job.annotations = [{
      id: "sketch-a",
      quantityOrigin: "manual",
      kind: "sketch",
      label: "Measured return",
      value: 3,
      unit: "m",
      sheet: 0,
      points: [{ x: 1, y: 1 }, { x: 4, y: 1 }],
      documentId: first.id,
      sourceSha256: first.sha256!,
      coordinateSpace: "source-page-v1",
    }];
    job.takeoffItems = [{ id: "item-a", name: "Boundary", kind: "length", wastePercent: 0, note: "" }];
    job.takeoffAssignments = [
      { entityType: "run", entityId: "run-a", itemId: "item-a" },
      { entityType: "run", entityId: "run-a", itemId: "item-a" },
      { entityType: "sketch", entityId: "sketch-a", itemId: "item-a" },
      { entityType: "run", entityId: "run-a-wrong-hash", itemId: "item-a" },
    ];
    job.takeoffModelPartAssociations = [{
      id: "part-link-a",
      projectId: job.id,
      documentId: first.id,
      sourceSha256: first.sha256!,
      modelFingerprint: "b".repeat(64),
      modelKind: "framing",
      entityType: "run",
      entityId: "run-a",
      modelPartId: "stud-1",
      modelPartLabel: "Stud 1",
      modelPartType: "stud",
      modelPartPage: null,
      linkedAt: NOW,
    }];
    job.takeoffOverlapReviews = [{
      pairId: "c".repeat(64),
      projectId: job.id,
      documentId: first.id,
      sourceSha256: first.sha256!,
      sheet: 0,
      itemId: "item-a",
      left: { entityType: "run", entityId: "run-a", geometryFingerprint: "d".repeat(64) },
      right: { entityType: "sketch", entityId: "sketch-a", geometryFingerprint: "e".repeat(64) },
      decision: "include-both",
      reviewedAt: NOW,
      reviewedBy: "synthetic reviewer",
    }];
    job.supportingDocumentRegister = {
      schemaVersion: 1,
      entries: [{
        id: "support-entry-a",
        documentId: supportingFile.id,
        sourceSha256: supportingFile.sha256!,
        type: "specification",
        title: "Synthetic specification",
        reviewState: "confirmed-current",
        scope: { kind: "drawings", drawingIds: [drawing.id] },
        drawingReferences: [
          { drawingId: drawing.id, sourceDocumentId: first.id, sourceSha256: first.sha256! },
          { drawingId: drawing.id, sourceDocumentId: first.id, sourceSha256: second.sha256! },
        ],
        note: "Fixture only",
      }],
      requirements: [],
    };

    const inventory = sourceRevisionEvidenceInventory(job, drawing.id, first.id);
    assert.equal(inventory.sourceState, "exact");
    assert.equal(inventory.workspaceState, "active");
    assert.deepEqual(inventory.counts, {
      calibrationCandidates: 1,
      measuredRuns: 1,
      gates: 1,
      sourceAnnotations: 1,
      assignedMeasurements: 2,
      modelPartLinks: 1,
      overlapReviews: 1,
      supportingDocumentReferences: 1,
    });
  });

  it("keeps each saved issue workspace bound to its own hash when the current issue changes", () => {
    const first = source("plan-a", "first synthetic plan");
    const second = source("plan-b", "second synthetic plan");
    const { job, drawingId } = registerTwoIssues(createDefaultJob(NOW), first, second);
    job.documentWorkspaces = {
      [second.id]: {
        documentId: second.id,
        sourceSha256: second.sha256!,
        sheet: 0,
        calibrations: [],
        runs: [{
          id: "run-b",
          revision: 1,
          sourceRef: { documentId: second.id, sourceSha256: second.sha256! },
          sheet: 0,
          label: "P2 boundary",
          points: [{ x: 0, y: 0 }, { x: 8, y: 0 }],
          lengthM: 8,
          specification: createRunSpecification(),
          photoIds: [],
          review: { status: "needs-review", decidedAt: null, decidedBy: "", note: "" },
        }],
        gates: [],
        annotations: [],
        photos: [],
        bom: [],
        quoteDraft: null,
        status: "draft",
        revisionHistory: [],
      } as NonNullable<FencingJob["documentWorkspaces"]>[string],
    };

    const before = sourceRevisionEvidenceInventory(job, drawingId, second.id);
    assert.equal(before.workspaceState, "saved");
    assert.equal(before.counts.measuredRuns, 1);

    const changedCurrent = applySourceDrawingRegisterCommand(job, {
      type: "set-current",
      drawingId,
      documentId: second.id,
    }, NOW);
    const after = sourceRevisionEvidenceInventory(changedCurrent, drawingId, second.id);
    assert.deepEqual(after.counts, before.counts);
    assert.equal(after.workspaceState, "saved");
  });

  it("withholds measurements from a workspace whose saved hash differs from the registered issue", () => {
    const first = source("plan-a", "first synthetic plan");
    const second = source("plan-b", "second synthetic plan");
    const { job, drawingId } = registerTwoIssues(createDefaultJob(NOW), first, second);
    job.documentWorkspaces = {
      [second.id]: {
        documentId: second.id,
        sourceSha256: first.sha256!,
        sheet: 0,
        calibrations: [],
        runs: [],
        gates: [],
        annotations: [],
        photos: [],
        bom: [],
        quoteDraft: null,
        status: "draft",
        revisionHistory: [],
      } as NonNullable<FencingJob["documentWorkspaces"]>[string],
    };

    const inventory = sourceRevisionEvidenceInventory(job, drawingId, second.id);
    assert.equal(inventory.sourceState, "exact");
    assert.equal(inventory.workspaceState, "hash-mismatch");
    assert.equal(inventory.counts.measuredRuns, 0);
  });

  it("rejects comparisons across different registered drawings", () => {
    const first = source("plan-a", "first synthetic plan");
    const second = source("plan-b", "second synthetic plan");
    const job = createDefaultJob(NOW);
    job.documents = [job.documents[0]!, first, second];
    const revisions = [revision(first.id, first.sha256!), revision(second.id, second.sha256!)];
    job.sourceDrawingRegister = {
      schemaVersion: 1,
      drawings: [
        { id: "drawing-a", title: "A", drawingNumber: null, discipline: null, revisions: [revisions[0]!], currentDocumentId: first.id },
        { id: "drawing-b", title: "B", drawingNumber: null, discipline: null, revisions: [revisions[1]!], currentDocumentId: second.id },
      ],
    };
    assert.throws(() => sourceRevisionEvidenceInventory(job, "drawing-a", second.id), /registered drawing/i);
  });

  it("withholds all linked-work counts if the imported document hash no longer matches the registered issue", () => {
    const first = source("plan-a", "first synthetic plan");
    const second = source("plan-b", "second synthetic plan");
    const { job, drawingId } = registerTwoIssues(createDefaultJob(NOW), first, second);
    job.documents = job.documents.map((document) => document.id === first.id
      ? { ...document, sha256: second.sha256! }
      : document);

    const inventory = sourceRevisionEvidenceInventory(job, drawingId, first.id);
    assert.equal(inventory.sourceState, "hash-mismatch");
    assert.equal(inventory.counts.measuredRuns, 0);
    assert.equal(inventory.counts.modelPartLinks, 0);
  });
});
