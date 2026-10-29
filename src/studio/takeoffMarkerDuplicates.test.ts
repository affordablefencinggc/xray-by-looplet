import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import { createUnverifiedCalibration } from "./calibration.ts";
import { createDefaultJob, fencingJobSchema } from "./domain.ts";
import { useStudio } from "./store.ts";
import { parseCsv } from "./construction/takeoffTransfer.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";
import { MARKER_DUPLICATE_DISTANCE, computeTakeoffTotals, listTakeoffMeasurements, markerGroupKey, takeoffEvidenceCsv, takeoffItemsCsv } from "./takeoffItems.ts";

const SHA = "a".repeat(64);

function freshStore() {
  const job = createDefaultJob("2026-10-22T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 2, source: "web", sha256: SHA };
  job.activeDocumentId = "doc-test";
  job.calibrations = [0, 1].map((sheet) => ({ ...createUnverifiedCalibration(sheet), coordinateSpace: "source-page-v1" as const }));
  useStudio.setState({
    job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1,
    calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null,
    pending: [], markups: [], selectedRunId: null, tool: "none",
    projectWriteStale: false, persistenceRecoveryBlocked: false,
  });
  useStudio.getState().ingestCalibrationCandidate({
    id: "declared", source: "declared", metresPerUnit: 0.5, confidence: 0.95,
    provenance: { method: "test", evidence: "Supplied for this test.", documentId: "doc-test", sourceSha256: SHA },
  });
  useStudio.getState().lockCurrentCalibration();
}

function mark(x: number, y: number) {
  useStudio.getState().setTool("marker");
  useStudio.getState().addPoint({ x, y });
}

const markers = () => (useStudio.getState().job.annotations ?? []).filter((a) => a.kind === "marker");
const totalsOf = () => {
  const job = useStudio.getState().job;
  return computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady: true }));
};

function doorsWith(positions: [number, number][]) {
  for (const [x, y] of positions) mark(x, y);
  const item = useStudio.getState().addTakeoffItem({ name: "Doors", kind: "count" })!;
  for (const marker of markers()) assert.equal(useStudio.getState().assignTakeoffItem("marker", marker.id, item), true);
  return item;
}

describe("T-08 count-marker duplicate review", () => {
  beforeEach(() => freshStore());

  it("holds two markers on the same spot until the operator decides, and leaves distant markers alone", () => {
    doorsWith([[100, 100], [100.5, 100], [200, 100], [100 + MARKER_DUPLICATE_DISTANCE + 1, 100]]);
    const totals = totalsOf();
    assert.equal(totals.overlapPairs.length, 1, "only the close pair is a possible duplicate");
    assert.equal(totals.overlapPairs[0].left.entityType, "marker");
    assert.equal(totals.overlapPairs[0].decision, null);
    const [doors] = totals.items;
    assert.equal(doors.overlapHeld, 2);
    assert.equal(doors.quantity, 2, "the two markers that are not near anything still count");
    assert.equal(doors.countedMeasurements, 2);
  });

  it("an excluded marker drops out once and the other keeps its own count; include-both counts both", () => {
    doorsWith([[100, 100], [100.5, 100], [300, 300]]);
    const pair = totalsOf().overlapPairs[0];
    assert.equal(useStudio.getState().reviewTakeoffOverlap(pair.id, "exclude-right"), true);
    let totals = totalsOf();
    assert.equal(totals.items[0].quantity, 2, "the kept marker and the unrelated one");
    assert.equal(totals.items[0].overlapExcluded, 1);
    assert.equal(totals.items[0].overlapExcludedQuantity, 1);
    assert.equal(totals.items[0].overlapHeld, 0);
    const keptLabel = totals.overlapPairs[0].left.label;
    assert.equal(useStudio.getState().reviewTakeoffOverlap(pair.id, "include-both"), true);
    totals = totalsOf();
    assert.equal(totals.items[0].quantity, 3);
    assert.equal(totals.items[0].overlapExcluded, 0);
    assert.equal(useStudio.getState().reviewTakeoffOverlap(pair.id, "exclude-left"), true);
    totals = totalsOf();
    assert.equal(totals.items[0].quantity, 2);
    assert.equal(totals.items[0].overlapExcluded, 1);
    assert.ok(keptLabel);
    assert.equal(fencingJobSchema.safeParse(useStudio.getState().job).success, true, "the saved job with a marker review still validates");
  });

  it("a decision binds to the marker positions: moving one reopens the review", () => {
    doorsWith([[100, 100], [100.5, 100]]);
    const pair = totalsOf().overlapPairs[0];
    assert.equal(useStudio.getState().reviewTakeoffOverlap(pair.id, "exclude-left"), true);
    assert.equal(totalsOf().overlapPairs[0].decision, "exclude-left");
    const job = structuredClone(useStudio.getState().job);
    const moved = job.annotations!.find((a) => a.kind === "marker")!;
    moved.points = [{ x: moved.points[0].x, y: moved.points[0].y + 0.25 }];
    const reopened = computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady: true }));
    assert.equal(reopened.overlapPairs[0].decision, null, "a moved marker needs a fresh decision");
    assert.equal(reopened.items[0].overlapHeld, 2);
    const elsewhere = structuredClone(job);
    elsewhere.annotations!.find((a) => a.kind === "marker")!.points = [{ x: 500, y: 500 }];
    assert.equal(computeTakeoffTotals(elsewhere, listTakeoffMeasurements(elsewhere, { sourceReady: true })).overlapPairs.length, 0, "no longer close, no review");
  });

  it("a decision does not carry to another source document", () => {
    doorsWith([[100, 100], [100.5, 100]]);
    const pair = totalsOf().overlapPairs[0];
    useStudio.getState().reviewTakeoffOverlap(pair.id, "exclude-left");
    const job = structuredClone(useStudio.getState().job);
    job.takeoffOverlapReviews = job.takeoffOverlapReviews!.map((review) => ({ ...review, sourceSha256: "b".repeat(64) }));
    assert.equal(computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady: true })).overlapPairs[0].decision, null);
  });

  it("markers on different sheets or in different items are not compared", () => {
    mark(100, 100);
    useStudio.getState().setSheet(1);
    mark(100, 100);
    const item = useStudio.getState().addTakeoffItem({ name: "Doors", kind: "count" })!;
    for (const marker of markers()) useStudio.getState().assignTakeoffItem("marker", marker.id, item);
    assert.equal(totalsOf().overlapPairs.length, 0);
  });

  it("both CSV exports show the held and the decided state", () => {
    doorsWith([[100, 100], [100.5, 100], [300, 300]]);
    let totals = totalsOf();
    let job = useStudio.getState().job;
    let summary = parseCsv(takeoffItemsCsv(totals, "Synthetic"));
    assert.deepEqual(summary.find(row => row[1] === "Doors" && row[4] === "all")?.slice(4, 14), ["all", "1", "1", "0", "1", "0", "2", "2", "0", "0"], "1 counted, 2 held, 0 excluded");
    let evidence = takeoffEvidenceCsv(totals, { measurements: listTakeoffMeasurements(job, { sourceReady: true }), sourceLinks: new Map() });
    assert.equal((evidence.match(/Held pending operator review/g) ?? []).length, 2, "both close markers are listed as held");
    useStudio.getState().reviewTakeoffOverlap(totals.overlapPairs[0].id, "exclude-left");
    totals = totalsOf();
    job = useStudio.getState().job;
    summary = parseCsv(takeoffItemsCsv(totals, "Synthetic"));
    assert.deepEqual(summary.find(row => row[1] === "Doors" && row[4] === "all")?.slice(4, 14), ["all", "2", "2", "0", "2", "0", "0", "0", "1", "1"], "2 counted, none held, 1 excluded");
    evidence = takeoffEvidenceCsv(totals, { measurements: listTakeoffMeasurements(job, { sourceReady: true }), sourceLinks: new Map() });
    assert.match(evidence, /Excluded by operator as duplicate/);
    assert.match(evidence, /no · duplicate excluded/);
  });
});

// ---- the marker group key and the source file's own bytes -----------------------------------------------------------------------------------------

describe("marker group key", () => {
  const NUL = String.fromCharCode(0);

  it("is the sheet number, a NUL character and the item id: the value it had when the separator was a raw byte in the source", () => {
    assert.equal(markerGroupKey(3, "item-1"), "3" + NUL + "item-1");
    assert.equal(markerGroupKey(0, "a").length, "0".length + 1 + "a".length);
    assert.equal(markerGroupKey(12, "x").charCodeAt(2), 0, "the separator is the code point 0");
  });

  it("never gives one key for two different sheet and item pairs that would read alike run together", () => {
    assert.notEqual(markerGroupKey(1, "2x"), markerGroupKey(12, "x"));
    assert.notEqual(markerGroupKey(1, "1"), markerGroupKey(11, ""));
    assert.equal(markerGroupKey(4, "same"), markerGroupKey(4, "same"));
  });

  it("takeoffItems.ts holds no raw NUL byte, so grep and other search tools read the file as text", () => {
    const bytes = readFileSync(new URL("./takeoffItems.ts", import.meta.url));
    assert.equal(bytes.includes(0), false, "a NUL byte in the source makes grep and ripgrep treat the whole file as binary and show no lines, and a tool that rewrites the file can drop it");
  });
});
