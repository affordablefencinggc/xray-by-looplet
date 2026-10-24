import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createTwoPointCalibrationCandidate, lockCalibration } from "./calibration.ts";
import { createDefaultJob, fencingJobSchema, sourceAnnotationSchema } from "./domain.ts";
import { useStudio } from "./store.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";
import { computeTakeoffTotals, listTakeoffMeasurements, takeoffEvidenceCsv, takeoffItemsCsv } from "./takeoffItems.ts";
import { areaCoverShare } from "./takeoffItems.ts";

type Point = { x: number; y: number };
const SHA = "a".repeat(64);
const rect = (x: number, y: number, width: number, height: number): Point[] =>
  [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }];

/** One source-bound area annotation per ring, all assigned to one area item. */
function slabsWith(rings: Point[][]) {
  const job = createDefaultJob("2026-10-24T00:00:00.000Z");
  job.documents = [{ id: "area-source", name: "Area source.svg", kind: "svg", importedAt: job.createdAt, pageCount: 2, sha256: SHA, source: "web" }];
  job.activeDocumentId = "area-source";
  const candidate = createTwoPointCalibrationCandidate({
    id: "area-scale", source: "manual", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
    distance: { value: 10, unit: "m" }, transform: job.calibrations[0].transform, confidence: 1,
    provenance: { method: "two-point", evidence: "Source dimension 10 metres", documentId: "area-source", sourceSha256: SHA },
  });
  job.calibrations = [lockCalibration({ ...job.calibrations[0], coordinateSpace: "source-page-v1", candidates: [candidate] })];
  job.annotations = rings.map((ring, index) => sourceAnnotationSchema.parse({
    id: `area-${index + 1}`, kind: "area", label: `Slab ${index + 1}`, value: 0, unit: "cached", sheet: 0, points: ring,
    documentId: "area-source", sourceSha256: SHA, coordinateSpace: "source-page-v1",
    measurement: { entityType: "room-area", revision: 1, holes: [], roofSlope: null },
  }));
  useStudio.setState({
    job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1,
    calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null,
    pending: [], markups: [], selectedRunId: null, tool: "none", projectWriteStale: false, persistenceRecoveryBlocked: false,
  });
  const item = useStudio.getState().addTakeoffItem({ name: "Slabs", kind: "area" })!;
  for (const annotation of useStudio.getState().job.annotations ?? [])
    assert.equal(useStudio.getState().assignTakeoffItem("area", annotation.id, item), true);
  return item;
}
const totalsOf = (job = useStudio.getState().job) => computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady: true }));

describe("T-08 area duplicate review", () => {
  beforeEach(() => slabsWith([]));

  it("the cover share is 1 for the same outline, 0 for apart, and the share of the smaller one otherwise", () => {
    assert.ok(areaCoverShare(rect(0, 0, 100, 100), rect(0, 0, 100, 100)) > 0.99);
    assert.equal(areaCoverShare(rect(0, 0, 100, 100), rect(500, 500, 50, 50)), 0);
    const half = areaCoverShare(rect(0, 0, 100, 100), rect(50, 0, 100, 100));
    assert.ok(half > 0.45 && half < 0.55, "half of each is shared: " + half);
    assert.ok(areaCoverShare(rect(0, 0, 100, 100), rect(10, 10, 20, 20)) > 0.99, "a small area inside a large one is wholly covered");
  });

  it("holds two areas drawn over the same space, and leaves a separate area counting", () => {
    slabsWith([rect(0, 0, 100, 100), rect(0, 0, 100, 100), rect(300, 0, 100, 100)]);
    const totals = totalsOf();
    assert.equal(totals.overlapPairs.length, 1);
    assert.equal(totals.overlapPairs[0].left.entityType, "area");
    assert.equal(totals.overlapPairs[0].decision, null);
    const [slabs] = totals.items;
    assert.equal(slabs.overlapHeld, 2);
    assert.equal(slabs.countedMeasurements, 1, "only the separate area is counted");
    assert.ok(slabs.overlapHeldQuantity > 0);
  });

  it("neighbours that share an edge, or overlap in a sliver, are not held", () => {
    slabsWith([rect(0, 0, 100, 100), rect(100, 0, 100, 100), rect(95, 200, 100, 100), rect(0, 200, 100, 100)]);
    assert.equal(totalsOf().overlapPairs.length, 0, "an edge or a 5 percent sliver is not a duplicate");
  });

  it("a small area inside a larger one is held (it may measure the same space twice)", () => {
    slabsWith([rect(0, 0, 200, 200), rect(20, 20, 40, 40)]);
    assert.equal(totalsOf().overlapPairs.length, 1);
  });

  it("excluding one drops it out once, include-both counts both, and the saved job still validates", () => {
    slabsWith([rect(0, 0, 100, 100), rect(0, 0, 100, 100)]);
    const pair = totalsOf().overlapPairs[0];
    assert.equal(useStudio.getState().reviewTakeoffOverlap(pair.id, "exclude-right"), true);
    let totals = totalsOf();
    assert.equal(totals.items[0].overlapExcluded, 1);
    assert.equal(totals.items[0].overlapHeld, 0);
    const oneArea = totals.items[0].quantity;
    assert.ok(oneArea > 0);
    assert.equal(useStudio.getState().reviewTakeoffOverlap(pair.id, "include-both"), true);
    totals = totalsOf();
    assert.ok(Math.abs(totals.items[0].quantity - 2 * oneArea) < 1e-9, "both counted");
    assert.equal(useStudio.getState().reviewTakeoffOverlap(pair.id, "exclude-left"), true);
    assert.ok(Math.abs(totalsOf().items[0].quantity - oneArea) < 1e-9);
    assert.equal(fencingJobSchema.safeParse(useStudio.getState().job).success, true);
  });

  it("a decision binds to the outlines: changing one reopens the review; a hole changes the binding too", () => {
    slabsWith([rect(0, 0, 100, 100), rect(0, 0, 100, 100)]);
    const pair = totalsOf().overlapPairs[0];
    assert.equal(useStudio.getState().reviewTakeoffOverlap(pair.id, "exclude-left"), true);
    assert.equal(totalsOf().overlapPairs[0].decision, "exclude-left");
    const moved = structuredClone(useStudio.getState().job);
    moved.annotations![0].points = rect(1, 0, 100, 100);
    assert.equal(totalsOf(moved).overlapPairs[0].decision, null, "an edited outline needs a fresh decision");
    const holed = structuredClone(useStudio.getState().job);
    holed.annotations![1].measurement = { ...holed.annotations![1].measurement!, holes: [rect(40, 40, 10, 10)] };
    assert.equal(totalsOf(holed).overlapPairs[0].decision, null, "an edited hole needs a fresh decision");
  });

  it("a decision does not carry to another source document", () => {
    slabsWith([rect(0, 0, 100, 100), rect(0, 0, 100, 100)]);
    const pair = totalsOf().overlapPairs[0];
    useStudio.getState().reviewTakeoffOverlap(pair.id, "exclude-left");
    const job = structuredClone(useStudio.getState().job);
    job.takeoffOverlapReviews = job.takeoffOverlapReviews!.map((review) => ({ ...review, sourceSha256: "b".repeat(64) }));
    assert.equal(totalsOf(job).overlapPairs[0].decision, null);
  });

  it("too many areas in one item and sheet fail closed: all are held with a scan-limit issue", () => {
    slabsWith(Array.from({ length: 61 }, (_, i) => rect(i * 150, 0, 100, 100)));
    const totals = totalsOf();
    assert.equal(totals.overlapIssues.length, 1);
    assert.equal(totals.overlapIssues[0].entityKind, "area");
    assert.equal(totals.items[0].countedMeasurements, 0);
    assert.equal(totals.items[0].overlapHeld, 61);
  });

  it("both CSV exports show the held and the decided state", () => {
    slabsWith([rect(0, 0, 100, 100), rect(0, 0, 100, 100)]);
    let totals = totalsOf();
    let job = useStudio.getState().job;
    let evidence = takeoffEvidenceCsv(totals, { measurements: listTakeoffMeasurements(job, { sourceReady: true }), sourceLinks: new Map() });
    assert.equal((evidence.match(/Held pending operator review/g) ?? []).length, 2);
    assert.match(takeoffItemsCsv(totals, "Synthetic"), /Slabs/);
    useStudio.getState().reviewTakeoffOverlap(totals.overlapPairs[0].id, "exclude-left");
    totals = totalsOf();
    job = useStudio.getState().job;
    evidence = takeoffEvidenceCsv(totals, { measurements: listTakeoffMeasurements(job, { sourceReady: true }), sourceLinks: new Map() });
    assert.match(evidence, /Excluded by operator as duplicate/);
  });
});
