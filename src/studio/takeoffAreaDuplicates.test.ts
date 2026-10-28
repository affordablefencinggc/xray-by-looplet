import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createTwoPointCalibrationCandidate, lockCalibration } from "./calibration.ts";
import { createDefaultJob, fencingJobSchema, sourceAnnotationSchema } from "./domain.ts";
import { useStudio } from "./store.ts";
import { sha256 } from "@noble/hashes/sha2.js";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";
import { computeTakeoffTotals, listTakeoffMeasurements, takeoffEvidenceCsv, takeoffItemsCsv } from "./takeoffItems.ts";
import { areaCoverShare } from "./takeoffItems.ts";

type Point = { x: number; y: number };
const SHA = "a".repeat(64);
/** The hash the scan gives a pair and an outline: SHA-256 of the JSON text, in hex. */
const sha256Hex = (value: unknown) => Array.from(sha256(new TextEncoder().encode(JSON.stringify(value))), (byte) => byte.toString(16).padStart(2, "0")).join("");
const rect = (x: number, y: number, width: number, height: number): Point[] =>
  [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }];

/** One source-bound area annotation per ring, all assigned to one area item. */
function slabsWith(rings: Point[][], holes: Record<number, Point[][]> = {}) {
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
    measurement: { entityType: "room-area", revision: 1, holes: holes[index] ?? [], roofSlope: null },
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

/** T-08 second pass: the overlap is measured exactly, with deduction holes taken out, instead of estimated on a grid over the outer outlines. */
describe("T-08 exact area overlap", () => {
  beforeEach(() => slabsWith([]));
  const close = (a: number, b: number, tolerance = 1e-12) => Math.abs(a - b) < tolerance;
  const frame = rect(10, 10, 80, 80); // a deduction 10 in from every edge of a 100 x 100 area: the area is a frame 3600 in size

  it("the share is exact, so 49.5 percent is not held, 50.5 percent is, and exactly half is (a 64 by 64 grid held all three)", () => {
    assert.ok(close(areaCoverShare(rect(0, 0, 100, 100), rect(50.5, 0, 100, 100)), 0.495));
    assert.ok(close(areaCoverShare(rect(0, 0, 100, 100), rect(49.5, 0, 100, 100)), 0.505));
    slabsWith([rect(0, 0, 100, 100), rect(50.5, 0, 100, 100)]);
    assert.equal(totalsOf().overlapPairs.length, 0, "49.5 percent is under the half line");
    slabsWith([rect(0, 0, 100, 100), rect(49.5, 0, 100, 100)]);
    assert.equal(totalsOf().overlapPairs.length, 1, "50.5 percent is over it");
    slabsWith([rect(0, 0, 100, 100), rect(50, 0, 100, 100)]);
    assert.equal(totalsOf().overlapPairs.length, 1, "exactly half is held, because the rule is at least half");
  });

  it("an area measured inside another area's deduction is not the same space, whatever its outline overlaps", () => {
    assert.equal(areaCoverShare(rect(0, 0, 100, 100), rect(20, 20, 60, 60), [frame], []), 0);
    slabsWith([rect(0, 0, 100, 100), rect(20, 20, 60, 60)], { 0: [frame] });
    assert.equal(totalsOf().overlapPairs.length, 0, "the small area lies wholly in the opening; nothing of it is on the frame");
  });

  it("an area straddling a deduction is judged on the part that is left: 25 percent is not held, exactly half is", () => {
    // A 40 x 20 area at the left edge: only its first 10 of 40 length lies on the frame (10 x 20 of 40 x 20).
    assert.ok(close(areaCoverShare(rect(0, 0, 100, 100), rect(0, 40, 40, 20), [frame], []), 0.25));
    slabsWith([rect(0, 0, 100, 100), rect(0, 40, 40, 20)], { 0: [frame] });
    assert.equal(totalsOf().overlapPairs.length, 0);
    slabsWith([rect(0, 0, 100, 100), rect(0, 40, 20, 20)], { 0: [frame] });
    assert.equal(totalsOf().overlapPairs.length, 1, "10 of 20 length on the frame is exactly half");
  });

  it("the smaller one is the smaller NET area: a large outline with a large deduction is the smaller of the two", () => {
    // The frame is 3600 net (10000 outer); the 60 x 100 area is 6000. The frame covers 2000 of itself.
    assert.ok(close(areaCoverShare(rect(0, 0, 100, 100), rect(0, 0, 60, 100), [frame], []), 2000 / 3600));
    assert.ok(close(areaCoverShare(rect(0, 0, 60, 100), rect(0, 0, 100, 100), [], [frame]), 2000 / 3600), "the order of the two does not matter");
  });

  it("the share does not depend on which outline is first, for shapes that are not rectangles", () => {
    const triangle: Point[] = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }];
    const lShape: Point[] = [{ x: 20, y: 20 }, { x: 120, y: 20 }, { x: 120, y: 60 }, { x: 60, y: 60 }, { x: 60, y: 120 }, { x: 20, y: 120 }];
    for (const [a, b] of [[triangle, lShape], [triangle, rect(10, 10, 50, 50)], [lShape, rect(0, 0, 70, 70)]] as const)
      assert.ok(close(areaCoverShare(a, b), areaCoverShare(b, a)), "symmetric");
    assert.ok(close(areaCoverShare(triangle, rect(0, 0, 100, 100)), 1), "a triangle in its own bounding box is wholly covered");
  });

  it("an outline that cannot be measured throws; it is never reported as zero overlap", () => {
    assert.throws(() => areaCoverShare([{ x: 0, y: 0 }, { x: 1, y: 0 }], rect(0, 0, 1, 1)), /at least three/);
    assert.throws(() => areaCoverShare(rect(0, 0, 1, 1), [{ x: 0, y: 0 }, { x: Number.NaN, y: 1 }, { x: 1, y: 1 }]), /finite/);
    assert.throws(() => areaCoverShare(rect(0, 0, 10, 10), rect(0, 0, 5, 5), [[{ x: 1, y: 1 }, { x: 2, y: 1 }]], []), /at least three/);
  });

  it("deduction corners count toward the scan limit: an area with too many corners in all fails closed", () => {
    const circle = (n: number, r: number, cx: number, cy: number): Point[] =>
      Array.from({ length: n }, (_, i) => ({ x: cx + r * Math.cos((2 * Math.PI * i) / n), y: cy + r * Math.sin((2 * Math.PI * i) / n) }));
    slabsWith([rect(0, 0, 400, 400), rect(500, 0, 100, 100)], { 0: [circle(600, 100, 200, 200)] });
    const totals = totalsOf();
    assert.equal(totals.overlapIssues.length, 1, "4 outline corners and a 600-corner deduction are over the 500-corner limit");
    assert.equal(totals.overlapIssues[0].entityKind, "area");
    assert.equal(totals.items[0].overlapHeld, 2, "every area of the item and sheet is held, as with the area-count limit");
    assert.equal(totals.items[0].countedMeasurements, 0);
  });

  it("an area with a deduction that is not a duplicate is still counted at its net quantity, and a real duplicate is still held", () => {
    slabsWith([rect(0, 0, 100, 100), rect(20, 20, 60, 60), rect(300, 0, 100, 100), rect(300, 0, 100, 100)], { 0: [frame] });
    const totals = totalsOf();
    assert.equal(totals.overlapPairs.length, 1, "only the two areas drawn over each other");
    assert.equal(totals.items[0].overlapHeld, 2);
    assert.equal(totals.items[0].countedMeasurements, 2, "the frame and the area in its opening both count");
  });

  it("near the half line the grid erred both ways: it let a 50.44 percent pair through and held a 49.98 percent one", () => {
    // Equal 100 x 100 squares, the second shifted by (3, 48): 97 x 52 shared, 50.44 percent. A 64 by 64 grid estimated 49.95 percent and did not hold the pair.
    assert.ok(close(areaCoverShare(rect(0, 0, 100, 100), rect(3, 48, 100, 100)), 0.5044));
    slabsWith([rect(0, 0, 100, 100), rect(3, 48, 100, 100)]);
    assert.equal(totalsOf().overlapPairs.length, 1, "50.44 percent is a possible duplicate and must not reach the total unreviewed");
    // Shifted by (2, 49): 98 x 51 shared, 49.98 percent. The grid estimated 50.76 percent and held a pair that is under the line.
    assert.ok(close(areaCoverShare(rect(0, 0, 100, 100), rect(2, 49, 100, 100)), 0.4998));
    slabsWith([rect(0, 0, 100, 100), rect(2, 49, 100, 100)]);
    assert.equal(totalsOf().overlapPairs.length, 0, "49.98 percent is a neighbour");
  });

  it("an overlap that is exactly half in mathematics but a hair under in floating point is still held", () => {
    // 0.1 + 0.2 is 0.30000000000000004, so a 0.6 wide area and one starting there share 0.4999999999999999 of the smaller.
    const share = areaCoverShare(rect(0, 0, 0.6, 1), rect(0.1 + 0.2, 0, 0.6, 1));
    assert.ok(share < 0.5 && share > 0.5 - 1e-9, "the float noise is real: " + share);
    slabsWith([rect(0, 0, 0.6, 1), rect(0.1 + 0.2, 0, 0.6, 1)]);
    assert.equal(totalsOf().overlapPairs.length, 1);
  });
});

/**
 * T-08 review fixes (2026-10-28): the fail-closed paths of the scan are executed rather than read, the cost of the exact measure is bounded, and a decision the operator saved on a
 * pair that the exact measure no longer detects keeps applying and stays visible.
 */
describe("T-08 scan limits, unmeasurable areas and saved decisions", () => {
  beforeEach(() => slabsWith([]));

  /** Two thin triangles whose exact clip makes polygon-clipping 0.15.7 throw "Unable to complete output ring ..." (found by a fuzz run; see proof/growth/2026-10-28-t08-fixes). */
  const sliverA: Point[] = [{ x: 30.000000000442377, y: 39.999990300417586 }, { x: 39.99999692418075, y: 40 }, { x: 9.999999999645256, y: 40 }];
  const sliverB: Point[] = [{ x: 30, y: 50 }, { x: 29.999999999184393, y: 9.99999999962761 }, { x: 30.00000504430741, y: 10 }];
  /** A simple outline with `corners` corners: a sawtooth line between y = 0 and y = 1000, closed along y = -10. Turned: x and y swapped. Every edge of one crosses every edge of the other. */
  const sawtooth = (corners: number, turned: boolean): Point[] => {
    const teeth = corners - 2, dx = 1000 / (teeth - 1);
    const ring: Point[] = Array.from({ length: teeth }, (_, i) => ({ x: i * dx, y: (i % 2) * 1000 }));
    ring.push({ x: (teeth - 1) * dx, y: -10 }, { x: 0, y: -10 });
    return turned ? ring.map((p) => ({ x: p.y, y: p.x })) : ring;
  };
  const csvOf = (job: ReturnType<typeof useStudio.getState>["job"]) =>
    takeoffEvidenceCsv(totalsOf(job), { measurements: listTakeoffMeasurements(job, { sourceReady: true }), sourceLinks: new Map() });

  it("an area whose deduction the overlap code cannot clip is held, never counted, and says why", () => {
    slabsWith([rect(0, 0, 100, 100), rect(300, 0, 100, 100)]);
    const valid = structuredClone(useStudio.getState().job);
    // No area the app measures reaches this branch: a deduction that cannot be clipped is refused earlier ("Every boundary must be a positive, simple ring ...") and the area has no quantity at all.
    // So the scan is fed a record that disagrees with itself: the measurements of the valid job, and a job whose first area has since been given a deduction of two corners.
    const measurements = listTakeoffMeasurements(valid, { sourceReady: true });
    const job = structuredClone(valid);
    job.annotations![0].measurement = { ...job.annotations![0].measurement!, holes: [[{ x: 1, y: 1 }, { x: 2, y: 1 }]] };
    const totals = computeTakeoffTotals(job, measurements);
    assert.equal(totals.overlapIssues.length, 1);
    assert.equal(totals.overlapIssues[0].entityKind, "area");
    assert.match(totals.overlapIssues[0].reason, /could not be measured/);
    assert.deepEqual(totals.overlapIssues[0].entityKeys, ["area:area-1"]);
    assert.equal(totals.items[0].overlapHeld, 1, "the unmeasurable area is held");
    assert.equal(totals.items[0].countedMeasurements, 1, "the other area still counts");
    assert.match(takeoffEvidenceCsv(totals, { measurements, sourceLinks: new Map() }), /Held . overlap scan incomplete/, "and the evidence CSV says it is held");
  });

  it("an area that cannot be measured at all never reaches the scan: it has no quantity, is not counted, and the reason is the measurement's own", () => {
    // The app refuses a deduction that cannot be clipped before the scan sees the area, so what a person gets is an uncounted area with the reason, not a held one.
    slabsWith([rect(0, 0, 100, 100), rect(300, 0, 100, 100)]);
    const job = structuredClone(useStudio.getState().job);
    job.annotations![0].measurement = { ...job.annotations![0].measurement!, holes: [[{ x: 40, y: 20 }, { x: 40, y: 99.99999 }, { x: 100, y: 30 }, { x: 40, y: 30 }]] };
    const measurements = listTakeoffMeasurements(job, { sourceReady: true });
    const broken = measurements.find((m) => m.entityType === "area" && m.entityId === "area-1")!;
    assert.equal(broken.quantity, null);
    assert.match(broken.reason ?? "", /positive, simple ring/);
    const totals = computeTakeoffTotals(job, measurements);
    assert.equal(totals.overlapIssues.length, 0, "the scan was never asked about it");
    assert.equal(totals.items[0].uncounted, 1);
    assert.equal(totals.items[0].countedMeasurements, 1, "only the other area counts");
  });

  it("a pair whose exact overlap makes the clip fail is held as a pair: the clip is inside the fail-closed path, and the totals still render", () => {
    assert.throws(() => areaCoverShare(sliverA, sliverB), /Unable to complete output ring/, "the premise: this input really does make the clip throw");
    slabsWith([sliverA, sliverB, rect(300, 0, 100, 100)]);
    const job = useStudio.getState().job;
    let totals: ReturnType<typeof totalsOf> | null = null;
    assert.doesNotThrow(() => { totals = totalsOf(job); });
    assert.equal(totals!.overlapIssues.length, 1);
    assert.match(totals!.overlapIssues[0].reason, /could not be measured/);
    assert.deepEqual([...totals!.overlapIssues[0].entityKeys].sort(), ["area:area-1", "area:area-2"]);
    assert.equal(totals!.items[0].overlapHeld, 2, "both areas of the failing pair are held");
    assert.equal(totals!.items[0].countedMeasurements, 1, "the separate area still counts");
  });

  it("a group whose exact measure would exceed the calculation budget is held without being clipped", () => {
    // Four 498-corner sawtooth outlines, two turned a quarter: every edge of one crosses every edge of another, 248,004 edge pairs a pair, over a 150,000 budget on the first.
    slabsWith([sawtooth(498, false), sawtooth(498, true), sawtooth(498, false), sawtooth(498, true)]);
    const started = performance.now();
    const totals = totalsOf();
    const elapsed = performance.now() - started;
    assert.equal(totals.overlapIssues.length, 1);
    assert.match(totals.overlapIssues[0].reason, /calculation budget/);
    assert.equal(totals.overlapIssues[0].measurementCount, 4);
    assert.equal(totals.items[0].overlapHeld, 4, "every area of the item and sheet is held");
    assert.equal(totals.items[0].countedMeasurements, 0);
    assert.equal(totals.overlapPairs.length, 0);
    assert.ok(elapsed < 2000, `held without clipping: ${Math.round(elapsed)} ms (one such pair takes about 2 s to clip)`);
  });

  it("a group just under the budget is still measured: ordinary outlines never reach it", () => {
    const circle = (n: number, r: number, cx: number, cy: number): Point[] =>
      Array.from({ length: n }, (_, i) => ({ x: cx + r * Math.cos((2 * Math.PI * i) / n), y: cy + r * Math.sin((2 * Math.PI * i) / n) }));
    // 100 corners each: 10,000 edge pairs a pair, six pairs, 60,000 in all.
    slabsWith([circle(100, 50, 100, 100), circle(100, 50, 110, 100), circle(100, 50, 120, 100), circle(100, 50, 130, 100)]);
    const totals = totalsOf();
    assert.equal(totals.overlapIssues.length, 0);
    assert.ok(totals.overlapPairs.length >= 3, "overlapping circles are found as pairs: " + totals.overlapPairs.length);
  });

  it("areas whose bounding boxes do not overlap are never clipped and use none of the budget", () => {
    const shifted = (ring: Point[], dx: number) => ring.map((p) => ({ x: p.x + dx, y: p.y }));
    // Three 498-corner outlines far apart: their bounding boxes never overlap, so no pair is clipped and the budget is untouched.
    slabsWith([sawtooth(498, false), shifted(sawtooth(498, false), 2000), shifted(sawtooth(498, false), 4000)]);
    const totals = totalsOf();
    assert.equal(totals.overlapIssues.length, 0);
    assert.equal(totals.overlapPairs.length, 0);
    assert.equal(totals.items[0].countedMeasurements, 3);
  });

  it("the calculation budget is spent across the pairs of a group, not pair by pair", () => {
    // 300-corner outlines: a pair is 90,000 edge pairs, under the 150,000 budget, but four of them make six pairs and the second already goes over it.
    slabsWith([sawtooth(300, false), sawtooth(300, true), sawtooth(300, false).map((p) => ({ x: p.x + 5, y: p.y + 5 })), sawtooth(300, true).map((p) => ({ x: p.x + 5, y: p.y + 5 }))]);
    const totals = totalsOf();
    assert.equal(totals.overlapIssues.length, 1);
    assert.match(totals.overlapIssues[0].reason, /calculation budget/);
    assert.equal(totals.items[0].overlapHeld, 4);
  });

  it("a group held by the calculation budget lists no pair and applies no decision, even for a pair found before the budget ran out", () => {
    // Two identical small slabs are a duplicate and are visited first; the two 498-corner outlines after them then use up the budget.
    slabsWith([rect(0, 0, 50, 50), rect(0, 0, 50, 50), sawtooth(498, false), sawtooth(498, true)]);
    const { job } = savedExclusion("exclude-right");
    const totals = totalsOf(job);
    assert.equal(totals.overlapIssues.length, 1);
    assert.match(totals.overlapIssues[0].reason, /calculation budget/);
    assert.equal(totals.overlapPairs.length, 0, "no pair is listed from a group that is held");
    assert.equal(totals.items[0].overlapHeld, 4);
    assert.equal(totals.items[0].overlapExcluded, 0, "and the saved Exclude is not applied while the group is held");
  });

  /** A review as the app saved it when it held a pair that the exact measure does not hold: the pair id and the geometry fingerprints are what the scan computes. */
  function savedExclusion(decision: "exclude-left" | "exclude-right" | "include-both", leftIndex = 0, rightIndex = 1) {
    const job = structuredClone(useStudio.getState().job);
    const sha = job.documents[0].sha256!;
    const annotation = (index: number) => job.annotations![index];
    const fingerprint = (index: number) => sha256Hex([annotation(index).points.map((p) => [p.x, p.y]), (annotation(index).measurement?.holes ?? []).map((hole) => hole.map((p) => [p.x, p.y]))]);
    const ref = (index: number) => ({ entityType: "area" as const, entityId: annotation(index).id, geometryFingerprint: fingerprint(index) });
    const scope = { projectId: job.id, documentId: job.documents[0].id, sourceSha256: sha, sheet: 0, itemId: job.takeoffItems![0].id, left: ref(leftIndex), right: ref(rightIndex) };
    job.takeoffOverlapReviews = [{ ...scope, pairId: sha256Hex(scope), decision, reviewedAt: "2026-10-01T00:00:00.000Z", reviewedBy: "Operator" }];
    return { job, pairId: sha256Hex(scope) };
  }

  it("a saved Exclude on a pair the exact measure no longer detects keeps applying, and the pair is listed with the share now measured", () => {
    // 49.98 percent shared: the 64 by 64 grid held this pair, the exact measure does not. Under the old estimate the operator chose Exclude on the second slab.
    slabsWith([rect(0, 0, 100, 100), rect(2, 49, 100, 100)]);
    assert.equal(totalsOf().overlapPairs.length, 0, "the pair is not detected now");
    const { job, pairId } = savedExclusion("exclude-right");
    const totals = totalsOf(job);
    const [slabs] = totals.items;
    assert.equal(totals.overlapPairs.length, 1, "the earlier decision is still listed");
    assert.equal(totals.overlapPairs[0].id, pairId);
    assert.equal(totals.overlapPairs[0].decision, "exclude-right");
    assert.ok(Math.abs(totals.overlapPairs[0].share! - 0.4998) < 1e-9, "with the share measured now: " + totals.overlapPairs[0].share);
    assert.equal(slabs.overlapExcluded, 1, "Slab 2 stays out of the total");
    assert.ok(Math.abs(slabs.quantity - 100) < 1e-6, "the item total is one slab, 100 m2, as it was before the exact measure: " + slabs.quantity);
    assert.match(csvOf(job), /Excluded by operator as duplicate/, "and the evidence CSV still says so");
  });

  it("reopening a decision that is carried over removes it, and both areas count", () => {
    slabsWith([rect(0, 0, 100, 100), rect(2, 49, 100, 100)]);
    const { job, pairId } = savedExclusion("exclude-right");
    useStudio.setState({ job });
    assert.equal(useStudio.getState().reviewTakeoffOverlap(pairId, null), true);
    const totals = totalsOf();
    assert.equal(totals.overlapPairs.length, 0);
    assert.ok(Math.abs(totals.items[0].quantity - 200) < 1e-6, "both slabs count once the decision is reopened: " + totals.items[0].quantity);
    assert.deepEqual(useStudio.getState().job.takeoffOverlapReviews ?? [], []);
  });

  it("a decision that is carried over is dropped when an outline changes, when it only said both are distinct, and while the group is held", () => {
    slabsWith([rect(0, 0, 100, 100), rect(2, 49, 100, 100)]);
    const moved = savedExclusion("exclude-right");
    moved.job.annotations![1].points = rect(3, 49, 100, 100);
    assert.equal(totalsOf(moved.job).overlapPairs.length, 0, "an edited outline needs a fresh decision, as for a detected pair");
    assert.ok(Math.abs(totalsOf(moved.job).items[0].quantity - 200) < 1e-6);
    const distinct = savedExclusion("include-both");
    assert.equal(totalsOf(distinct.job).overlapPairs.length, 0, "both are distinct changes no total, so there is nothing to carry");
    slabsWith([rect(0, 0, 100, 100), rect(2, 49, 100, 100), ...Array.from({ length: 59 }, (_, i) => rect(300 + i * 150, 0, 100, 100))]);
    const held = savedExclusion("exclude-right");
    assert.equal(totalsOf(held.job).overlapIssues.length, 1, "sixty-one areas: the scan limit holds the group");
    assert.equal(totalsOf(held.job).overlapPairs.length, 0, "and no decision is applied while the group is held");
  });

  it("the evidence CSV names an area scan issue as an area scan, not a line scan", () => {
    slabsWith(Array.from({ length: 61 }, (_, i) => rect(i * 150, 0, 100, 100)));
    const csv = csvOf(useStudio.getState().job);
    const row = csv.split(/\r?\n/).find((line) => line.startsWith('"overlap-scan-issue"')) ?? "";
    assert.notEqual(row, "", "the evidence CSV has a row for the scan issue");
    assert.match(row, /Duplicate area scan incomplete/);
    assert.match(row, /source-linked areas held/);
    assert.doesNotMatch(row, /Line overlap scan incomplete|run\/sketch|source-linked lines held/);
  });
});
