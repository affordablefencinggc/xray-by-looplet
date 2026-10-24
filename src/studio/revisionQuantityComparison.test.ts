import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import { createScaleCalibrationCandidate, createUnverifiedCalibration, lockCalibration } from "./calibration.ts";
import {
  createDefaultJob,
  createRunSpecification,
  type DocumentRevision,
  type FencingJob,
} from "./domain.ts";
import {
  applySourceDrawingRegisterCommand,
} from "./sourceDrawingRegisterModel.ts";
import { revisionTakeoffAssessment, revisionTakeoffReadinessIssue } from "./revisionTakeoffEvidence.ts";
import { compareRevisionQuantities } from "./revisionQuantityComparison.ts";
import type { PlanContentStore } from "./documentContract.ts";

const NOW = "2026-10-19T00:00:00.000Z";
const sourceBytesById = new Map<string, Uint8Array>();
const source = (id: string): DocumentRevision => {
  const bytes = new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg"><path id="${id}" d="M0 0L100 0"/></svg>`);
  sourceBytesById.set(id, bytes.slice());
  return {
    id,
    name: `${id}.svg`,
    kind: "svg",
    importedAt: NOW,
    pageCount: 1,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    source: "web",
  };
};

function projectPlanStore(options: { tamperDocumentId?: string } = {}): PlanContentStore {
  return {
    async get() { return null; },
    async getReadOnly(projectId, revision) {
      const sourceBytes = sourceBytesById.get(revision.id);
      if (!sourceBytes || !revision.sha256) return null;
      const bytes = sourceBytes.slice();
      if (revision.id === options.tamperDocumentId) bytes[bytes.length - 1] ^= 1;
      return {
        projectId,
        documentId: revision.id,
        name: revision.name,
        kind: "svg",
        mimeType: "image/svg+xml",
        sizeBytes: bytes.byteLength,
        sha256: revision.sha256,
        bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      };
    },
    async put() {},
    async remove() {},
  };
}

function calibration(document: DocumentRevision) {
  const candidate = createScaleCalibrationCandidate({
    id: `scale-${document.id}`,
    source: "declared",
    metresPerUnit: 1,
    confidence: 1,
    provenance: {
      method: "synthetic source scale",
      evidence: "Known dimension in generated test SVG",
      documentId: document.id,
      sourceSha256: document.sha256,
    },
  });
  return lockCalibration({
    ...createUnverifiedCalibration(0),
    coordinateSpace: "source-page-v1",
    candidates: [candidate],
  });
}

function run(document: DocumentRevision, id: string, length: number): FencingJob["runs"][number] {
  return {
    id,
    revision: 1,
    quantityOrigin: "manual",
    sourceRef: { documentId: document.id, sourceSha256: document.sha256! },
    sheet: 0,
    label: id,
    points: [{ x: 0, y: 0 }, { x: length, y: 0 }],
    lengthM: length,
    specification: createRunSpecification(),
    photoIds: [],
    review: { status: "needs-review", decidedAt: null, decidedBy: "", note: "" },
  };
}

function area(document: DocumentRevision, id: string, width: number, height: number): NonNullable<FencingJob["annotations"]>[number] {
  return {
    id,
    kind: "area",
    label: id,
    value: 999999, // Deliberately stale display cache; measured quantity comes from geometry.
    unit: "m²",
    sheet: 0,
    points: [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }],
    documentId: document.id,
    sourceSha256: document.sha256!,
    coordinateSpace: "source-page-v1",
    measurement: { entityType: "room-area", revision: 1, holes: [], roofSlope: null },
  };
}

function marker(document: DocumentRevision, id: string, x: number): NonNullable<FencingJob["annotations"]>[number] {
  return {
    id,
    kind: "marker",
    label: id,
    value: 1,
    unit: "ea",
    sheet: 0,
    // Fixture markers are spaced 50 source units apart so none is a possible duplicate of another.
    points: [{ x: x * 50, y: 1 }],
    documentId: document.id,
    sourceSha256: document.sha256!,
    coordinateSpace: "source-page-v1",
  };
}

function workspace(
  document: DocumentRevision,
  runs: FencingJob["runs"],
  annotations: NonNullable<FencingJob["annotations"]> = [],
): NonNullable<FencingJob["documentWorkspaces"]>[string] {
  return {
    documentId: document.id,
    sourceSha256: document.sha256,
    sheet: 0,
    calibrations: [calibration(document)],
    runs,
    gates: [],
    annotations,
    photos: [],
    bom: [],
    quoteDraft: null,
    status: "draft",
    revisionHistory: [],
  };
}

function makeProject() {
  const base = source("plan-p1");
  const revised = source("plan-p2");
  const job = createDefaultJob(NOW);
  job.id = "revision-quantity-fixture";
  job.documents = [job.documents[0]!, base, revised];
  job.activeDocumentId = revised.id;
  job.activeSheet = 0;
  const baseRuns = [run(base, "run-fence-p1", 10), run(base, "run-removed-p1", 4), run(base, "run-stable-p1", 5)];
  const revisedRuns = [run(revised, "run-fence-p2", 12), run(revised, "run-added-p2", 3), run(revised, "run-stable-p2", 5)];
  const baseAnnotations = [
    area(base, "area-yard-p1", 4, 5),
    marker(base, "marker-removed-p1-a", 1), marker(base, "marker-removed-p1-b", 2), marker(base, "marker-removed-p1-c", 3),
    marker(base, "marker-stable-p1-a", 4), marker(base, "marker-stable-p1-b", 5),
  ];
  const revisedAnnotations = [
    area(revised, "area-yard-p2", 4, 6),
    marker(revised, "marker-added-p2-a", 1), marker(revised, "marker-added-p2-b", 2),
    marker(revised, "marker-stable-p2-a", 3), marker(revised, "marker-stable-p2-b", 4),
  ];
  job.documentWorkspaces = { [base.id]: workspace(base, baseRuns, baseAnnotations) };
  job.calibrations = [calibration(revised)];
  job.runs = revisedRuns;
  job.gates = [];
  job.annotations = revisedAnnotations;
  job.takeoffItems = [
    { id: "item-fence", name: "Boundary fence", kind: "length", wastePercent: 10, note: "" },
    { id: "item-added", name: "New divider", kind: "length", wastePercent: 0, note: "" },
    { id: "item-removed", name: "Removed return", kind: "length", wastePercent: 0, note: "" },
    { id: "item-stable", name: "Unchanged run", kind: "length", wastePercent: 0, note: "" },
    { id: "item-yard-perimeter", name: "Yard perimeter", kind: "length", wastePercent: 0, note: "" },
    { id: "item-yard", name: "Yard area", kind: "area", wastePercent: 0, note: "" },
    { id: "item-count-added", name: "New fixtures", kind: "count", wastePercent: 0, note: "" },
    { id: "item-count-removed", name: "Removed fixtures", kind: "count", wastePercent: 0, note: "" },
    { id: "item-count-stable", name: "Unchanged fixtures", kind: "count", wastePercent: 0, note: "" },
  ];
  job.takeoffAssignments = [
    { entityType: "run", entityId: "run-fence-p1", itemId: "item-fence" },
    { entityType: "run", entityId: "run-removed-p1", itemId: "item-removed" },
    { entityType: "run", entityId: "run-stable-p1", itemId: "item-stable" },
    { entityType: "run", entityId: "run-fence-p2", itemId: "item-fence" },
    { entityType: "run", entityId: "run-added-p2", itemId: "item-added" },
    { entityType: "run", entityId: "run-stable-p2", itemId: "item-stable" },
    { entityType: "area", entityId: "area-yard-p1", itemId: "item-yard" },
    { entityType: "area", entityId: "area-yard-p2", itemId: "item-yard" },
    { entityType: "perimeter", entityId: "area-yard-p1", itemId: "item-yard-perimeter" },
    { entityType: "perimeter", entityId: "area-yard-p2", itemId: "item-yard-perimeter" },
    ...baseAnnotations.filter((entry) => entry.kind === "marker" && entry.id.includes("removed")).map((entry) => ({ entityType: "marker" as const, entityId: entry.id, itemId: "item-count-removed" })),
    ...baseAnnotations.filter((entry) => entry.kind === "marker" && entry.id.includes("stable")).map((entry) => ({ entityType: "marker" as const, entityId: entry.id, itemId: "item-count-stable" })),
    ...revisedAnnotations.filter((entry) => entry.kind === "marker" && entry.id.includes("added")).map((entry) => ({ entityType: "marker" as const, entityId: entry.id, itemId: "item-count-added" })),
    ...revisedAnnotations.filter((entry) => entry.kind === "marker" && entry.id.includes("stable")).map((entry) => ({ entityType: "marker" as const, entityId: entry.id, itemId: "item-count-stable" })),
  ];

  let next = applySourceDrawingRegisterCommand(job, {
    type: "register-document",
    documentId: base.id,
    title: "Synthetic floor plan",
    drawingNumber: "A-101",
    discipline: "Architectural",
    revisionLabel: "P1",
    issueDateText: "2026-01-01",
  }, NOW);
  const drawingId = next.sourceDrawingRegister!.drawings[0]!.id;
  next = applySourceDrawingRegisterCommand(next, {
    type: "confirm-revision", drawingId, documentId: base.id, revisionLabel: "P1", issueDateText: "2026-01-01", confirmed: true,
  }, NOW);
  next = applySourceDrawingRegisterCommand(next, {
    type: "add-revision", drawingId, documentId: revised.id, supersedesDocumentId: base.id, revisionLabel: "P2", issueDateText: "2026-02-01",
  }, NOW);
  next = applySourceDrawingRegisterCommand(next, {
    type: "confirm-revision", drawingId, documentId: revised.id, revisionLabel: "P2", issueDateText: "2026-02-01", confirmed: true,
  }, NOW);
  next = applySourceDrawingRegisterCommand(next, { type: "set-current", drawingId, documentId: revised.id }, NOW);
  return { job: next, drawingId, base, revised };
}

function attestIssue(job: FencingJob, drawingId: string, documentId: string, coveredItemIds?: string[]): FencingJob {
  const assessment = revisionTakeoffAssessment(job, drawingId, documentId);
  assert.equal(assessment.status, "ready", `fixture issue ${documentId} should have a reviewable takeoff`);
  if (assessment.status !== "ready") return job;
  return applySourceDrawingRegisterCommand(job, {
    type: "confirm-takeoff-completeness",
    drawingId,
    documentId,
    evidenceFingerprint: assessment.evidenceFingerprint,
    coveredItemIds: coveredItemIds ?? assessment.items.map((item) => item.itemId),
  }, NOW);
}

describe("source revision quantity comparison", () => {
  it("compares length, area, and count quantities with additions, removals, changes, and unchanged items", async () => {
    const fixture = makeProject();
    const { drawingId, base, revised } = fixture;
    let job = fixture.job;
    assert.equal(revisionTakeoffReadinessIssue(job, drawingId, base.id), null);
    assert.equal(revisionTakeoffReadinessIssue(job, drawingId, revised.id), null);
    const withoutBothAttestations = await compareRevisionQuantities(job, drawingId, base.id, revised.id, projectPlanStore());
    assert.equal(withoutBothAttestations.status, "unavailable", "saved evidence alone must not imply reviewed completeness");
    job = attestIssue(job, drawingId, base.id);
    const onlyBaseAttested = await compareRevisionQuantities(job, drawingId, base.id, revised.id, projectPlanStore());
    assert.equal(onlyBaseAttested.status, "unavailable", "both issues need independent completeness attestations");
    job = attestIssue(job, drawingId, revised.id);

    const result = await compareRevisionQuantities(job, drawingId, base.id, revised.id, projectPlanStore());
    assert.equal(result.status, "ready");
    if (result.status !== "ready") return;
    assert.deepEqual(result.rows.map(({ itemId, unit, before, after, delta, change }) => ({ itemId, unit, before, after, delta, change })), [
      { itemId: "item-added", unit: "m", before: 0, after: 3, delta: 3, change: "added" },
      { itemId: "item-count-added", unit: "ea", before: 0, after: 2, delta: 2, change: "added" },
      { itemId: "item-count-removed", unit: "ea", before: 3, after: 0, delta: -3, change: "removed" },
      { itemId: "item-count-stable", unit: "ea", before: 2, after: 2, delta: 0, change: "unchanged" },
      { itemId: "item-fence", unit: "m", before: 10, after: 12, delta: 2, change: "changed" },
      { itemId: "item-removed", unit: "m", before: 4, after: 0, delta: -4, change: "removed" },
      { itemId: "item-stable", unit: "m", before: 5, after: 5, delta: 0, change: "unchanged" },
      { itemId: "item-yard", unit: "m²", before: 20, after: 24, delta: 4, change: "changed" },
      { itemId: "item-yard-perimeter", unit: "m", before: 18, after: 20, delta: 2, change: "changed" },
    ]);
    assert.deepEqual(result.base, { documentId: base.id, name: base.name, revisionLabel: "P1", sha256: base.sha256 });
    assert.deepEqual(result.revised, { documentId: revised.id, name: revised.name, revisionLabel: "P2", sha256: revised.sha256 });
  });

  it("does not turn missing assignments into zero or accept a stale completeness review", async () => {
    const fixture = makeProject();
    const { drawingId, base, revised } = fixture;
    let job = fixture.job;
    job = attestIssue(job, drawingId, base.id);
    const unassigned = structuredClone(job);
    unassigned.takeoffAssignments = unassigned.takeoffAssignments!.filter((entry) => entry.entityId !== "run-fence-p2");
    assert.match(revisionTakeoffReadinessIssue(unassigned, drawingId, revised.id) ?? "", /assign every measured quantity/i);

    const duplicateAssignment = structuredClone(job);
    duplicateAssignment.takeoffAssignments!.push({ entityType: "run", entityId: "run-fence-p2", itemId: "item-fence" });
    assert.match(revisionTakeoffReadinessIssue(duplicateAssignment, drawingId, revised.id) ?? "", /duplicate takeoff-item assignments/i);

    const incompatibleAssignment = structuredClone(job);
    incompatibleAssignment.takeoffItems!.find((entry) => entry.id === "item-fence")!.kind = "area";
    assert.match(revisionTakeoffReadinessIssue(incompatibleAssignment, drawingId, revised.id) ?? "", /assigned to an incompatible takeoff item/i);

    job = attestIssue(job, drawingId, revised.id);
    const changedEvidence = structuredClone(job);
    changedEvidence.annotations![0]!.label += " updated";
    const result = await compareRevisionQuantities(changedEvidence, drawingId, base.id, revised.id, projectPlanStore());
    assert.equal(result.status, "unavailable");
    if (result.status === "unavailable") assert.match(result.reason, /confirm review of every named takeoff item/i);
  });

  it("requires exact source verification, both complete workspaces, and explicit revision lineage", async () => {
    const fixture = makeProject();
    const { drawingId, base, revised } = fixture;
    let job = fixture.job;
    job = attestIssue(job, drawingId, base.id);
    job = attestIssue(job, drawingId, revised.id);
    assert.equal((await compareRevisionQuantities(job, drawingId, base.id, revised.id, projectPlanStore({ tamperDocumentId: revised.id }))).status, "unavailable");

    const tamperedBase = await compareRevisionQuantities(job, drawingId, base.id, revised.id, projectPlanStore({ tamperDocumentId: base.id }));
    assert.equal(tamperedBase.status, "unavailable");
    if (tamperedBase.status === "unavailable") assert.match(tamperedBase.reason, /SHA-256 identity/i);

    const withoutBaseWorkspace = structuredClone(job);
    delete withoutBaseWorkspace.documentWorkspaces![base.id];
    assert.equal((await compareRevisionQuantities(withoutBaseWorkspace, drawingId, base.id, revised.id, projectPlanStore())).status, "unavailable");

    const other = source("plan-other");
    const unrelatedJob = structuredClone(job);
    unrelatedJob.documents.push(other);
    unrelatedJob.sourceDrawingRegister!.drawings.push({
      id: "other-drawing",
      title: "Unrelated",
      drawingNumber: null,
      discipline: null,
      revisions: [{ documentId: other.id, sourceSha256: other.sha256!, revisionLabel: "P1", issueDateText: "2026-01-01", metadataConfirmed: true, supersedesDocumentId: null }],
      currentDocumentId: other.id,
    });
    assert.equal((await compareRevisionQuantities(unrelatedJob, "other-drawing", base.id, revised.id, projectPlanStore())).status, "unavailable");
  });

  it("rejects an ambiguous entity ID reused between issue workspaces", () => {
    const { job, drawingId, base, revised } = makeProject();
    const collision = structuredClone(job);
    collision.documentWorkspaces![base.id]!.runs[0] = { ...collision.documentWorkspaces![base.id]!.runs[0]!, id: "run-fence-p2" };
    assert.match(revisionTakeoffReadinessIssue(collision, drawingId, base.id) ?? "", /IDs repeat/i);
    assert.match(revisionTakeoffReadinessIssue(collision, drawingId, revised.id) ?? "", /IDs repeat/i);
  });

  it("requires an explicit per-item confirmation before an empty workspace can mean zero quantities", async () => {
    const { job, drawingId, base, revised } = makeProject();
    job.documentWorkspaces![base.id]!.runs = [];
    job.documentWorkspaces![base.id]!.annotations = [];
    job.takeoffAssignments = job.takeoffAssignments!.filter((entry) => !entry.entityId.endsWith("-p1"));
    const emptyAssessment = revisionTakeoffAssessment(job, drawingId, base.id);
    assert.equal(emptyAssessment.status, "ready");
    if (emptyAssessment.status !== "ready") return;
    assert.ok(emptyAssessment.items.every((item) => item.quantity === 0 && item.measurementCount === 0));

    assert.throws(() => applySourceDrawingRegisterCommand(job, {
      type: "confirm-takeoff-completeness",
      drawingId,
      documentId: base.id,
      evidenceFingerprint: emptyAssessment.evidenceFingerprint,
      coveredItemIds: [],
    }, NOW), /including items with zero measured quantity/i);
    assert.throws(() => attestIssue(job, drawingId, base.id, emptyAssessment.items.slice(1).map((item) => item.itemId)), /including items with zero measured quantity/i);

    const withBaseReviewed = attestIssue(job, drawingId, base.id, emptyAssessment.items.map((item) => item.itemId));
    const beforeCurrentReview = await compareRevisionQuantities(withBaseReviewed, drawingId, base.id, revised.id, projectPlanStore());
    assert.equal(beforeCurrentReview.status, "unavailable");
    const fullyReviewed = attestIssue(withBaseReviewed, drawingId, revised.id);
    const result = await compareRevisionQuantities(fullyReviewed, drawingId, base.id, revised.id, projectPlanStore());
    assert.equal(result.status, "ready");
    if (result.status === "ready") {
      assert.equal(result.rows.find((row) => row.itemId === "item-fence")?.before, 0);
      assert.equal(result.rows.find((row) => row.itemId === "item-fence")?.change, "added");
    }
  });

  it("T-09: markers one unit apart on an earlier issue are a fair refusal, and the refusal names the route that resolves them", () => {
    const fixture = makeProject();
    const { drawingId, base, revised } = fixture;
    // Two count markers one source unit apart: inside the 5-unit duplicate distance, so the T-08 gate holds them for review.
    const job = structuredClone(fixture.job);
    const earlier = job.documentWorkspaces![base.id]!.annotations!.filter((a) => a.kind === "marker").slice(0, 2);
    earlier[0]!.points = [{ x: 100, y: 1 }];
    earlier[1]!.points = [{ x: 101, y: 1 }];
    const issue = revisionTakeoffReadinessIssue(job, drawingId, base.id) ?? "";
    // The earlier issue is not current: the message says Takeoff is paused there and names what to do.
    assert.match(issue, /earlier issue/i);
    assert.match(issue, /set it as the current issue/i);
    // The current issue keeps the plain wording.
    const current = structuredClone(fixture.job);
    current.annotations!.filter((a) => a.kind === "marker" && a.documentId === revised.id).slice(0, 2).forEach((marker, k) => { marker.points = [{ x: 100 + k, y: 1 }]; });
    assert.equal(revisionTakeoffReadinessIssue(current, drawingId, revised.id), "Resolve every overlapping measurement before comparing.");
    // Markers a clear distance apart are not refused for overlap at all.
    assert.doesNotMatch(revisionTakeoffReadinessIssue(fixture.job, drawingId, base.id) ?? "", /overlap/i);
  });
});
