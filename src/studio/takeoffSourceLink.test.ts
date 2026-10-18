import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createDefaultJob,
  createGateSpecification,
  createNewRunSpecification,
  createReviewDecision,
} from "./domain.ts";
import { sourceToCanvas, sourceViewport } from "./documentViewport.ts";
import { resolveTakeoffSourceTarget, sameTakeoffSourceTarget, sourceFocusTransform } from "./takeoffSourceLink.ts";

const sourceSha256 = "a".repeat(64);
const activeSource = { projectId: "", documentId: "drawing-a", sourceSha256, ready: true };

function linkedJob() {
  const job = createDefaultJob("2026-10-19T00:00:00.000Z");
  job.documents = [{
    ...job.documents[0]!, id: "drawing-a", name: "Synthetic-Sheet-Set.svg", source: "web", sha256: sourceSha256, pageCount: 3,
  }];
  job.activeDocumentId = "drawing-a";
  job.runs = [{
    id: "run-a", sourceRef: { documentId: "drawing-a", sourceSha256 }, sheet: 1, label: "Boundary run",
    points: [{ x: 120, y: 200 }, { x: 320, y: 200 }], lengthM: 20, specification: createNewRunSpecification(job),
    photoIds: [], review: createReviewDecision(),
  }];
  job.gates = [{
    ...createGateSpecification(), id: "gate-a", sourceRef: { documentId: "drawing-a", sourceSha256 }, sheet: 1,
    label: "Access gate", point: { x: 330, y: 200 }, runId: null, photoIds: [], review: createReviewDecision(),
  }];
  job.annotations = [
    {
      id: "area-a", kind: "area", label: "Slab", value: 0, unit: "m²", sheet: 1,
      points: [{ x: 80, y: 80 }, { x: 220, y: 80 }, { x: 220, y: 180 }, { x: 80, y: 180 }],
      documentId: "drawing-a", sourceSha256, coordinateSpace: "source-page-v1",
    },
    {
      id: "sketch-a", kind: "sketch", label: "Service route", value: 0, unit: "m", sheet: 1,
      points: [{ x: 40, y: 350 }, { x: 180, y: 350 }],
      documentId: "drawing-a", sourceSha256, coordinateSpace: "source-page-v1",
    },
    {
      id: "marker-a", kind: "marker", label: "Downpipe", value: 1, unit: "ea", sheet: 1,
      points: [{ x: 400, y: 240 }], documentId: "drawing-a", sourceSha256, coordinateSpace: "source-page-v1",
    },
  ];
  return job;
}

function sourceFor(job: ReturnType<typeof linkedJob>) {
  return { ...activeSource, projectId: job.id };
}

describe("takeoff source links", () => {
  it("resolves the exact source page and geometry for all six takeoff entity types", () => {
    const job = linkedJob();
    const source = sourceFor(job);
    const cases = [
      { entityType: "run", entityId: "run-a", sheet: 1, expected: { x: 120, y: 200, width: 200, height: 0 } },
      { entityType: "gate", entityId: "gate-a", sheet: 1, expected: { x: 330, y: 200, width: 0, height: 0 } },
      { entityType: "area", entityId: "area-a", sheet: 1, expected: { x: 80, y: 80, width: 140, height: 100 } },
      { entityType: "perimeter", entityId: "area-a", sheet: 1, expected: { x: 80, y: 80, width: 140, height: 100 } },
      { entityType: "sketch", entityId: "sketch-a", sheet: 1, expected: { x: 40, y: 350, width: 140, height: 0 } },
      { entityType: "marker", entityId: "marker-a", sheet: 1, expected: { x: 400, y: 240, width: 0, height: 0 } },
    ] as const;

    for (const measurement of cases) {
      const target = resolveTakeoffSourceTarget(job, measurement, source);
      assert.ok(target, `${measurement.entityType} should resolve`);
      assert.equal(target.documentId, "drawing-a");
      assert.equal(target.sourceSha256, sourceSha256);
      assert.equal(target.sheet, 1);
      assert.deepEqual(target.region, measurement.expected);
    }
  });

  it("fails closed when loaded bytes, project, sample state, or source readiness differs", () => {
    const job = linkedJob();
    const measurement = { entityType: "run" as const, entityId: "run-a", sheet: 1 };
    const source = sourceFor(job);
    assert.equal(resolveTakeoffSourceTarget(job, measurement, { ...source, ready: false }), null);
    assert.equal(resolveTakeoffSourceTarget(job, measurement, { ...source, projectId: "project-b" }), null);
    assert.equal(resolveTakeoffSourceTarget(job, measurement, { ...source, documentId: "other-doc" }), null);
    assert.equal(resolveTakeoffSourceTarget(job, measurement, { ...source, sourceSha256: "b".repeat(64) }), null);
    job.documents[0] = { ...job.documents[0]!, source: "sample" };
    assert.equal(resolveTakeoffSourceTarget(job, measurement, source), null);
  });

  it("refuses stale, legacy-unbound, wrong-sheet, wrong-kind, duplicate, and missing entities", () => {
    const job = linkedJob();
    const source = sourceFor(job);
    assert.equal(resolveTakeoffSourceTarget(job, { entityType: "run", entityId: "run-a", sheet: 0 }, source), null);
    job.runs[0] = { ...job.runs[0]!, sourceRef: { documentId: "drawing-a", sourceSha256: "b".repeat(64) } };
    assert.equal(resolveTakeoffSourceTarget(job, { entityType: "run", entityId: "run-a", sheet: 1 }, source), null);
    job.runs[0] = { ...job.runs[0]!, sourceRef: null };
    assert.equal(resolveTakeoffSourceTarget(job, { entityType: "run", entityId: "run-a", sheet: 1 }, source), null);
    assert.equal(resolveTakeoffSourceTarget(job, { entityType: "area", entityId: "sketch-a", sheet: 1 }, source), null);
    assert.equal(resolveTakeoffSourceTarget(job, { entityType: "marker", entityId: "missing", sheet: 1 }, source), null);
    job.runs.push({ ...job.runs[0]! });
    assert.equal(resolveTakeoffSourceTarget(job, { entityType: "run", entityId: "run-a", sheet: 1 }, source), null);
    job.annotations = job.annotations!.map((annotation) => annotation.id === "sketch-a"
      ? { ...annotation, coordinateSpace: "legacy-unverified" }
      : annotation);
    assert.equal(resolveTakeoffSourceTarget(job, { entityType: "sketch", entityId: "sketch-a", sheet: 1 }, source), null);
  });

  it("detects a changed source page, revision, entity, or region before opening a cached link", () => {
    const job = linkedJob();
    const target = resolveTakeoffSourceTarget(job, { entityType: "run", entityId: "run-a", sheet: 1 }, sourceFor(job));
    assert.ok(target);
    assert.equal(sameTakeoffSourceTarget(target, { ...target }), true);
    assert.equal(sameTakeoffSourceTarget(target, { ...target, sourceSha256: "b".repeat(64) }), false);
    assert.equal(sameTakeoffSourceTarget(target, { ...target, sheet: 2 }), false);
    assert.equal(sameTakeoffSourceTarget(target, { ...target, entityId: "run-b" }), false);
    assert.equal(sameTakeoffSourceTarget(target, { ...target, region: { ...target.region, x: target.region.x + 1 } }), false);
  });

  it("centers and fits the selected source region using the page viewport transform", () => {
    const page = { x: 0, y: 0, width: 1000, height: 700 };
    const region = { x: 210, y: 170, width: 130, height: 70 };
    const width = 800;
    const height = 600;
    const transform = sourceFocusTransform(page, region, width, height);
    assert.ok(transform);
    const viewport = sourceViewport(page, width, height, transform.zoom, transform.pan);
    assert.ok(viewport);
    const center = sourceToCanvas({ x: region.x + region.width / 2, y: region.y + region.height / 2 }, viewport);
    assert.ok(Math.abs(center.x - width / 2) < 1e-6);
    assert.ok(Math.abs(center.y - height / 2) < 1e-6);
    const first = sourceToCanvas({ x: region.x, y: region.y }, viewport);
    const last = sourceToCanvas({ x: region.x + region.width, y: region.y + region.height }, viewport);
    assert.ok(Math.min(first.x, last.x) >= 55);
    assert.ok(Math.max(first.x, last.x) <= width - 55);
    assert.ok(Math.min(first.y, last.y) >= 55);
    assert.ok(Math.max(first.y, last.y) <= height - 55);
  });

  it("focuses zero-area points and rejects non-finite or off-page regions", () => {
    const page = { x: 0, y: 0, width: 1000, height: 700 };
    const point = { x: 250, y: 150, width: 0, height: 0 };
    const focus = sourceFocusTransform(page, point, 800, 600);
    assert.ok(focus);
    assert.ok(focus.zoom >= 0.1 && focus.zoom <= 20);
    assert.equal(sourceFocusTransform(page, { ...point, x: -1 }, 800, 600), null);
    assert.equal(sourceFocusTransform(page, { ...point, width: Number.NaN }, 800, 600), null);
  });
});
