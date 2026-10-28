// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-19-revision-quantity-comparison/evidence-r4/make-synthetic-ui-fixture.mjs.
// Change: the count markers, 1 unit (1 m) apart in the original, are now 100 m apart at y = 300. Since 10-19 the app holds markers that close
// together as possible duplicate counts for review, which blocked the comparison. Everything else (runs, lengths, counts, items,
// assignments, register commands) is unchanged.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createDefaultJob, createRunSpecification } from "../../../../src/studio/domain.ts";
import { createScaleCalibrationCandidate, createUnverifiedCalibration, lockCalibration } from "../../../../src/studio/calibration.ts";
import { applySourceDrawingRegisterCommand } from "../../../../src/studio/sourceDrawingRegisterModel.ts";

const now = "2026-10-19T00:00:00.000Z";
const projectId = "synthetic-revision-ui-project";

function source(id, revisionLabel) {
  const bytes = new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><metadata>${revisionLabel}</metadata><path d="M0 0L100 0"/></svg>`);
  return {
    document: {
      id,
      name: `${id}.svg`,
      kind: "svg",
      importedAt: now,
      pageCount: 1,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      source: "web",
    },
    bytes,
    revisionLabel,
  };
}

function calibration(document) {
  const candidate = createScaleCalibrationCandidate({
    id: `scale-${document.id}`,
    source: "declared",
    metresPerUnit: 1,
    confidence: 1,
    provenance: {
      method: "synthetic source scale",
      evidence: "Known dimension in generated UI fixture SVG",
      documentId: document.id,
      sourceSha256: document.sha256,
    },
  });
  return lockCalibration({ ...createUnverifiedCalibration(0), coordinateSpace: "source-page-v1", candidates: [candidate] });
}

function run(document, id, length) {
  return {
    id,
    revision: 1,
    quantityOrigin: "manual",
    sourceRef: { documentId: document.id, sourceSha256: document.sha256 },
    sheet: 0,
    label: id,
    points: [{ x: 0, y: 0 }, { x: length, y: 0 }],
    lengthM: length,
    specification: createRunSpecification(),
    photoIds: [],
    review: { status: "needs-review", decidedAt: null, decidedBy: "", note: "" },
  };
}

function area(document, id, width, height) {
  return {
    id,
    kind: "area",
    label: id,
    value: 999999,
    unit: "m²",
    sheet: 0,
    points: [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }],
    documentId: document.id,
    sourceSha256: document.sha256,
    coordinateSpace: "source-page-v1",
    measurement: { entityType: "room-area", revision: 1, holes: [], roofSlope: null },
  };
}

function marker(document, id, x) {
  return {
    id,
    kind: "marker",
    label: id,
    value: 1,
    unit: "ea",
    sheet: 0,
    points: [{ x: x * 100, y: 300 }], // re-proof: markers 100 m apart; 1 m apart they are now held as possible duplicate counts
    documentId: document.id,
    sourceSha256: document.sha256,
    coordinateSpace: "source-page-v1",
  };
}

function workspace(document, runs, annotations = []) {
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

const base = source("synthetic-plan-p1", "P1");
const revised = source("synthetic-plan-p2", "P2");
let job = createDefaultJob(now);
job.id = projectId;
job.name = "Synthetic revision comparison";
job.documents = [job.documents[0], base.document, revised.document];
job.activeDocumentId = revised.document.id;
job.activeSheet = 0;
const baseRuns = [
  run(base.document, "synthetic-boundary-p1", 10),
  run(base.document, "synthetic-removed-p1", 4),
  run(base.document, "synthetic-stable-p1", 5),
];
const revisedRuns = [
  run(revised.document, "synthetic-boundary-p2", 12),
  run(revised.document, "synthetic-added-p2", 3),
  run(revised.document, "synthetic-stable-p2", 5),
];
const baseAnnotations = [
  area(base.document, "synthetic-yard-area-p1", 4, 5),
  ...[1, 2, 3].map((x) => marker(base.document, `synthetic-removed-fixture-p1-${x}`, x)),
  ...[4, 5].map((x) => marker(base.document, `synthetic-stable-fixture-p1-${x}`, x)),
];
const revisedAnnotations = [
  area(revised.document, "synthetic-yard-area-p2", 4, 6),
  ...[1, 2].map((x) => marker(revised.document, `synthetic-new-fixture-p2-${x}`, x)),
  ...[3, 4].map((x) => marker(revised.document, `synthetic-stable-fixture-p2-${x}`, x)),
];
job.documentWorkspaces = { [base.document.id]: workspace(base.document, baseRuns, baseAnnotations) };
job.calibrations = [calibration(revised.document)];
job.runs = revisedRuns;
job.gates = [];
job.annotations = revisedAnnotations;
job.takeoffItems = [
  { id: "synthetic-boundary", name: "Boundary fence", kind: "length", wastePercent: 0, note: "" },
  { id: "synthetic-added", name: "New divider", kind: "length", wastePercent: 0, note: "" },
  { id: "synthetic-removed", name: "Removed return", kind: "length", wastePercent: 0, note: "" },
  { id: "synthetic-stable-run", name: "Unchanged run", kind: "length", wastePercent: 0, note: "" },
  { id: "synthetic-yard-perimeter", name: "Yard perimeter", kind: "length", wastePercent: 0, note: "" },
  { id: "synthetic-yard-area", name: "Yard area", kind: "area", wastePercent: 0, note: "" },
  { id: "synthetic-new-fixtures", name: "New fixtures", kind: "count", wastePercent: 0, note: "" },
  { id: "synthetic-removed-fixtures", name: "Removed fixtures", kind: "count", wastePercent: 0, note: "" },
  { id: "synthetic-stable-fixtures", name: "Unchanged fixtures", kind: "count", wastePercent: 0, note: "" },
];
job.takeoffAssignments = [
  { entityType: "run", entityId: "synthetic-boundary-p1", itemId: "synthetic-boundary" },
  { entityType: "run", entityId: "synthetic-removed-p1", itemId: "synthetic-removed" },
  { entityType: "run", entityId: "synthetic-stable-p1", itemId: "synthetic-stable-run" },
  { entityType: "run", entityId: "synthetic-boundary-p2", itemId: "synthetic-boundary" },
  { entityType: "run", entityId: "synthetic-added-p2", itemId: "synthetic-added" },
  { entityType: "run", entityId: "synthetic-stable-p2", itemId: "synthetic-stable-run" },
  { entityType: "area", entityId: "synthetic-yard-area-p1", itemId: "synthetic-yard-area" },
  { entityType: "area", entityId: "synthetic-yard-area-p2", itemId: "synthetic-yard-area" },
  { entityType: "perimeter", entityId: "synthetic-yard-area-p1", itemId: "synthetic-yard-perimeter" },
  { entityType: "perimeter", entityId: "synthetic-yard-area-p2", itemId: "synthetic-yard-perimeter" },
  ...baseAnnotations.filter((entry) => entry.kind === "marker" && entry.id.includes("removed")).map((entry) => ({ entityType: "marker", entityId: entry.id, itemId: "synthetic-removed-fixtures" })),
  ...baseAnnotations.filter((entry) => entry.kind === "marker" && entry.id.includes("stable")).map((entry) => ({ entityType: "marker", entityId: entry.id, itemId: "synthetic-stable-fixtures" })),
  ...revisedAnnotations.filter((entry) => entry.kind === "marker" && entry.id.includes("new")).map((entry) => ({ entityType: "marker", entityId: entry.id, itemId: "synthetic-new-fixtures" })),
  ...revisedAnnotations.filter((entry) => entry.kind === "marker" && entry.id.includes("stable")).map((entry) => ({ entityType: "marker", entityId: entry.id, itemId: "synthetic-stable-fixtures" })),
];

job = applySourceDrawingRegisterCommand(job, {
  type: "register-document",
  documentId: base.document.id,
  title: "Synthetic floor plan",
  drawingNumber: "A-101",
  discipline: "Architectural",
  revisionLabel: "P1",
  issueDateText: "2026-01-01",
}, now);
const drawingId = job.sourceDrawingRegister.drawings[0].id;
job = applySourceDrawingRegisterCommand(job, {
  type: "confirm-revision", drawingId, documentId: base.document.id,
  revisionLabel: "P1", issueDateText: "2026-01-01", confirmed: true,
}, now);
job = applySourceDrawingRegisterCommand(job, {
  type: "add-revision", drawingId, documentId: revised.document.id,
  supersedesDocumentId: base.document.id, revisionLabel: "P2", issueDateText: "2026-02-01",
}, now);
job = applySourceDrawingRegisterCommand(job, {
  type: "confirm-revision", drawingId, documentId: revised.document.id,
  revisionLabel: "P2", issueDateText: "2026-02-01", confirmed: true,
}, now);
job = applySourceDrawingRegisterCommand(job, { type: "set-current", drawingId, documentId: revised.document.id }, now);

const fixture = {
  job,
  sources: [base, revised].map(({ document, bytes }) => ({
    projectId,
    documentId: document.id,
    name: document.name,
    kind: "svg",
    mimeType: "image/svg+xml",
    sizeBytes: bytes.byteLength,
    sha256: document.sha256,
    bytesBase64: Buffer.from(bytes).toString("base64"),
  })),
  expected: { projectId, drawingId, baseDocumentId: base.document.id, revisedDocumentId: revised.document.id },
};
writeFileSync(new URL("./synthetic-ui-fixture.json", import.meta.url), JSON.stringify(fixture, null, 2));
console.log(JSON.stringify({ projectId, drawingId, revisionCount: job.sourceDrawingRegister.drawings[0].revisions.length, sourceCount: fixture.sources.length, itemCount: job.takeoffItems.length }));
