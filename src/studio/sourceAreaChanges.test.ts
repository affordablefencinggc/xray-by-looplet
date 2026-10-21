import assert from "node:assert/strict";
import { test } from "node:test";
import { createDefaultJob, type SourceAreaMeasurement } from "./domain.ts";
import { createTwoPointCalibrationCandidate, lockCalibration } from "./calibration.ts";
import { changeSourceArea } from "./sourceAreaChanges.ts";
import { qsMeasuredGeometry } from "./industries/quantity-surveying/qsMeasuredGeometry.ts";

function fixture() {
  const job = createDefaultJob("2026-09-20T00:00:00.000Z");
  job.documents = [{ id: "area-source", name: "Room and roof.svg", kind: "svg", source: "web", sha256: "a".repeat(64), importedAt: job.createdAt, pageCount: 1 }];
  job.activeDocumentId = "area-source";
  const base = job.calibrations[0];
  const candidate = createTwoPointCalibrationCandidate({ id: "area-scale", source: "manual", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
    distance: { value: 10, unit: "m" }, transform: base.transform, confidence: 1,
    provenance: { method: "two-point", evidence: "10 metre source dimension", documentId: "area-source", sourceSha256: "a".repeat(64) } });
  job.calibrations = [lockCalibration({ ...base, coordinateSpace: "source-page-v1", candidates: [candidate] })];
  job.runs = [];
  job.annotations = [{ id: "room", kind: "area", label: "Traced polygon", value: 999, unit: "m²", sheet: 0,
    points: [{ x: 10, y: 10 }, { x: 50, y: 10 }, { x: 50, y: 50 }, { x: 10, y: 50 }],
    documentId: "area-source", sourceSha256: "a".repeat(64), coordinateSpace: "source-page-v1" }];
  return job;
}
const room: SourceAreaMeasurement = { entityType: "room-area", revision: 1, holes: [], roofSlope: null };

test("source area classification is explicit, revisioned, immutable, and geometry-derived", () => {
  const original = fixture(), before = JSON.stringify(original);
  assert.deepEqual(qsMeasuredGeometry(original, 0, true), []);
  const next = changeSourceArea(original, "room", 0, { kind: "basis", label: "Measured room", measurement: room });
  assert.equal(JSON.stringify(original), before);
  assert.equal(next.annotations![0].measurement?.revision, 1);
  assert.ok(Math.abs(next.annotations![0].value - 16) < 1e-12);
  assert.equal(qsMeasuredGeometry(next, 0, true)[0].measuredQuantity, String(next.annotations![0].value));
  assert.equal(next.revision, original.revision + 1);
  assert.match(next.revisionHistory.at(-1)?.summary ?? "", /explicit review/);
});

test("source area vertex edit changes only its entity and leaves invalid geometry visibly unverified", () => {
  let job = changeSourceArea(fixture(), "room", 0, { kind: "basis", label: "Measured room", measurement: room });
  job.annotations!.push({ ...structuredClone(job.annotations![0]), id: "untouched" });
  const untouched = JSON.stringify(job.annotations![1]);
  job = changeSourceArea(job, "room", 1, { kind: "vertex", ringIndex: 0, vertexIndex: 1, point: { x: 60, y: 10 } });
  assert.ok(Math.abs(Number(qsMeasuredGeometry(job, 0, true)[0].measuredQuantity) - 18) < 1e-12);
  assert.equal(job.annotations![0].measurement?.revision, 2);
  assert.equal(JSON.stringify(job.annotations![1]), untouched);
  job = changeSourceArea(job, "room", 2, { kind: "vertex", ringIndex: 0, vertexIndex: 1, point: { x: 10, y: 50 } });
  assert.equal(job.annotations![0].measurement?.revision, 3);
  assert.equal(qsMeasuredGeometry(job, 0, true)[0].calibrationId, null);
});

test("source area changes refuse stale gestures, foreign source, unlocked scale and invalid vertices", () => {
  const job = changeSourceArea(fixture(), "room", 0, { kind: "basis", label: "Room", measurement: room });
  const move = { kind: "vertex" as const, ringIndex: 0, vertexIndex: 1, point: { x: 60, y: 10 } };
  assert.throws(() => changeSourceArea(job, "room", 0, move), /changed/);
  for (const mutate of [
    (value: typeof job) => { value.documents[0].sha256 = "b".repeat(64); },
    (value: typeof job) => { value.documents[0].source = "sample"; },
    (value: typeof job) => { value.calibrations[0].locked = false; },
  ]) {
    const other = structuredClone(job); mutate(other); const before = JSON.stringify(other);
    assert.throws(() => changeSourceArea(other, "room", 1, move));
    assert.equal(JSON.stringify(other), before);
  }
  assert.throws(() => changeSourceArea(job, "room", 1, { ...move, ringIndex: -1 }), /valid/);
  assert.throws(() => changeSourceArea(job, "room", 1, { ...move, vertexIndex: 999 }), /no longer exists/);
  assert.throws(() => changeSourceArea(job, "room", 1, { ...move, point: { x: NaN, y: 10 } }), /valid/);
});

test("roof basis remains unknown without explicit slope and source; later pitch changes are revisioned", () => {
  let job = changeSourceArea(fixture(), "room", 0, { kind: "basis", label: "Roof", measurement: { ...room, entityType: "roof-plane" } });
  assert.equal(qsMeasuredGeometry(job, 0, true)[0].calibrationId, null);
  const slope = { pitchDegrees: 60, azimuthDegrees: 0, source: { documentId: "area-source", sourceSha256: "a".repeat(64), sheet: 0, reference: "Section A: 60 degree roof rises up page" } };
  job = changeSourceArea(job, "room", 1, { kind: "basis", label: "Roof", measurement: { ...room, entityType: "roof-plane", roofSlope: slope } });
  const roof = qsMeasuredGeometry(job, 0, true)[0];
  assert.ok(Math.abs(Number(roof.measuredQuantity) - 32) < 1e-12);
  assert.notEqual(roof.calibrationId, null);
  assert.equal(job.annotations![0].measurement?.revision, 2);
  assert.equal(roof.areaGeometry?.basis.roofSlope?.source.reference, slope.source.reference);
});

const square = (x: number, y: number, size: number) => [{ x, y }, { x: x + size, y }, { x: x + size, y: y + size }, { x, y: y + size }];
const area = (job: ReturnType<typeof fixture>) => Number(qsMeasuredGeometry(job, 0, true)[0].measuredQuantity);

test("T-04: a drawn opening is subtracted once, a second opening again, and removing one restores its area", () => {
  let job = changeSourceArea(fixture(), "room", 0, { kind: "basis", label: "Measured room", measurement: room });
  assert.ok(Math.abs(area(job) - 16) < 1e-12);
  job = changeSourceArea(job, "room", 1, { kind: "hole", points: square(20, 20, 10) });
  assert.ok(Math.abs(area(job) - 15) < 1e-12, "10 x 10 canvas units is 1 m2 at 0.1 m per unit");
  assert.equal(job.annotations![0].measurement?.revision, 2);
  assert.equal(job.annotations![0].measurement?.holes.length, 1);
  assert.ok(Math.abs(job.annotations![0].value - 15) < 1e-12);
  job = changeSourceArea(job, "room", 2, { kind: "hole", points: square(35, 20, 5) });
  assert.ok(Math.abs(area(job) - 14.75) < 1e-12, "each opening is deducted once");
  assert.match(job.revisionHistory.at(-1)?.summary ?? "", /Added a deduction/);
  job = changeSourceArea(job, "room", 3, { kind: "remove-hole", holeIndex: 0 });
  assert.ok(Math.abs(area(job) - 15.75) < 1e-12);
  assert.equal(job.annotations![0].measurement?.holes.length, 1);
});

test("T-04: an opening that touches or crosses the outline, overlaps another, repeats one or crosses itself is refused and changes nothing", () => {
  const job = changeSourceArea(changeSourceArea(fixture(), "room", 0, { kind: "basis", label: "Room", measurement: room }), "room", 1, { kind: "hole", points: square(20, 20, 10) });
  const before = JSON.stringify(job);
  const refused: [string, { x: number; y: number }[], RegExp][] = [
    ["touching the outline", square(10, 20, 10), /strictly inside/],
    ["crossing the outline", square(45, 20, 10), /strictly inside/],
    ["outside the outline", square(60, 60, 5), /strictly inside/],
    ["overlapping another opening", square(25, 25, 10), /overlap, touch, or contain/],
    ["repeating another opening", square(20, 20, 10), /overlap, touch, or contain/],
    ["containing another opening", square(15, 15, 25), /overlap, touch, or contain/],
    ["crossing itself", [{ x: 12, y: 12 }, { x: 18, y: 18 }, { x: 18, y: 12 }, { x: 12, y: 18 }], /simple ring/],
  ];
  for (const [name, points, reason] of refused) {
    assert.throws(() => changeSourceArea(job, "room", 2, { kind: "hole", points }), reason, name);
    assert.equal(JSON.stringify(job), before, name + " must not change the job");
  }
  assert.throws(() => changeSourceArea(job, "room", 2, { kind: "hole", points: square(12, 12, 4).slice(0, 2) }), /three valid corners/);
  assert.throws(() => changeSourceArea(job, "room", 2, { kind: "hole", points: [{ x: NaN, y: 1 }, { x: 2, y: 3 }, { x: 4, y: 5 }] }), /three valid corners/);
  assert.throws(() => changeSourceArea(job, "room", 1, { kind: "hole", points: square(12, 12, 4) }), /changed/, "a stale gesture is refused");
  assert.throws(() => changeSourceArea(job, "room", 2, { kind: "remove-hole", holeIndex: 5 }), /no longer exists/);
  assert.throws(() => changeSourceArea(fixture(), "room", 0, { kind: "hole", points: square(20, 20, 10) }), /Classify/, "an unclassified area takes no deduction");
});
