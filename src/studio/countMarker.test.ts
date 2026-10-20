import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createUnverifiedCalibration } from "./calibration.ts";
import { createDefaultJob, fencingJobSchema, type FencingJob } from "./domain.ts";
import { handleStudioKeyDown } from "./shortcuts.ts";
import { useStudio } from "./store.ts";
import { computeTakeoffTotals, listTakeoffMeasurements } from "./takeoffItems.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";

const SHA = "c".repeat(64);
const provenance = { method: "test", evidence: "Supplied for this test.", documentId: "doc-test", sourceSha256: SHA };

function freshStore(options: { lock?: boolean } = {}) {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 2, source: "web", sha256: SHA };
  job.activeDocumentId = "doc-test";
  job.calibrations = [0, 1].map((sheet) => ({
    ...createUnverifiedCalibration(sheet), coordinateSpace: "source-page-v1" as const,
  }));
  useStudio.setState({
    job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1,
    calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null,
    pending: [], markups: [], selectedRunId: null, tool: "none",
  });
  if (options.lock !== false) {
    useStudio.getState().ingestCalibrationCandidate({
      id: "declared", source: "declared", metresPerUnit: 0.5, confidence: 0.95, provenance,
    });
    useStudio.getState().lockCurrentCalibration();
    assert.equal(useStudio.getState().currentCalibration.locked, true);
  }
}

function mark(x: number, y: number) {
  useStudio.getState().setTool("marker");
  useStudio.getState().addPoint({ x, y });
}

const markers = () => (useStudio.getState().job.annotations ?? []).filter((a) => a.kind === "marker");

describe("count markers", () => {
  beforeEach(() => freshStore());

  it("places one numbered marker per click, each worth one each", () => {
    mark(10, 10);
    mark(50, 10);
    mark(90, 10);
    const placed = markers();
    assert.equal(placed.length, 3);
    assert.deepEqual(placed.map((m) => m.label), ["Mark 01", "Mark 02", "Mark 03"]);
    assert.ok(placed.every((m) => m.points.length === 1 && m.value === 1 && m.unit === "ea"));
    assert.equal(useStudio.getState().markups.filter((m) => m.kind === "marker").length, 3);
    assert.equal(useStudio.getState().traceError, null);
  });

  it("records the source binding so a marker counts only on verified coordinates", () => {
    mark(10, 10);
    const [marker] = markers();
    assert.equal(marker.coordinateSpace, "source-page-v1");
    assert.equal(marker.sourceSha256, SHA);
    assert.equal(marker.documentId, "doc-test");
  });

  it("refuses a second marker on the same spot (a double click must not count twice)", () => {
    mark(10, 10);
    mark(10.2, 10.1);
    assert.equal(markers().length, 1);
    assert.equal(useStudio.getState().traceError, null, "no banner: it would shift the canvas under the next click");
    mark(12, 10);
    assert.equal(markers().length, 2, "a genuinely different spot is accepted");
  });

  it("needs the same locked calibration as every other measurement", () => {
    freshStore({ lock: false });
    mark(10, 10);
    assert.equal(markers().length, 0);
    assert.match(useStudio.getState().calibrationError ?? "", /Lock a verified calibration/);
  });

  it("is saved with the job and survives a round trip through validation", () => {
    mark(10, 10);
    mark(60, 40);
    const job = useStudio.getState().job;
    const parsed = fencingJobSchema.parse(JSON.parse(JSON.stringify(job)));
    assert.equal((parsed.annotations ?? []).filter((a) => a.kind === "marker").length, 2);
  });

  it("is removed with its markup and leaves the other markers alone", () => {
    mark(10, 10);
    mark(60, 40);
    const [first, second] = markers();
    useStudio.getState().removeMarkup(first.id);
    assert.deepEqual(markers().map((m) => m.id), [second.id]);
    assert.equal(useStudio.getState().markups.some((m) => m.id === first.id), false);
  });

  it("is placed on the sheet that is open", () => {
    useStudio.getState().setSheet(1);
    useStudio.getState().ingestCalibrationCandidate({
      id: "declared-2", source: "declared", metresPerUnit: 0.5, confidence: 0.95, provenance,
    });
    useStudio.getState().lockCurrentCalibration();
    mark(10, 10);
    assert.deepEqual(markers().map((m) => m.sheet), [1]);
  });
});

describe("numbering", () => {
  beforeEach(() => freshStore());
  it("never reuses a number after a marker is removed", () => {
    mark(10, 10); mark(40, 10); mark(70, 10);
    const [, second] = markers();
    useStudio.getState().removeMarkup(second.id);
    mark(100, 10);
    assert.deepEqual(markers().map((m) => m.label), ["Mark 01", "Mark 03", "Mark 04"]);
  });
  it("removing the last one lets its number come back (nothing else uses it)", () => {
    mark(10, 10); mark(40, 10);
    useStudio.getState().removeMarkup(markers()[1].id);
    mark(70, 10);
    assert.deepEqual(markers().map((m) => m.label), ["Mark 01", "Mark 02"]);
  });
});

describe("validation", () => {
  beforeEach(() => freshStore());

  const withAnnotation = (override: Record<string, unknown>): unknown => {
    mark(10, 10);
    const job = structuredClone(useStudio.getState().job);
    job.annotations = [{ ...job.annotations![0], ...override }];
    return job;
  };

  it("rejects a marker with more than one point", () => {
    const job = withAnnotation({ points: [{ x: 1, y: 1 }, { x: 2, y: 2 }] });
    assert.throws(() => fencingJobSchema.parse(job), /Annotation identity, source binding or page is invalid/);
  });

  it("rejects a sketch with a single point (the minimum moved to the kind, not removed)", () => {
    const job = withAnnotation({ kind: "sketch", points: [{ x: 1, y: 1 }] });
    assert.throws(() => fencingJobSchema.parse(job), /Annotation identity, source binding or page is invalid/);
  });

  it("still rejects an area with fewer than three points", () => {
    const job = withAnnotation({ kind: "area", points: [{ x: 1, y: 1 }, { x: 2, y: 2 }] });
    assert.throws(() => fencingJobSchema.parse(job), /Annotation identity, source binding or page is invalid/);
  });
});

describe("markers as takeoff counts", () => {
  beforeEach(() => freshStore());

  it("count items total markers; a length item cannot take one", () => {
    mark(10, 10); mark(40, 10); mark(70, 10); mark(100, 10); mark(130, 10);
    const store = useStudio.getState();
    const doors = store.addTakeoffItem({ name: "Doors", kind: "count", wastePercent: 10 })!;
    const fence = useStudio.getState().addTakeoffItem({ name: "Fence", kind: "length" })!;
    const ids = markers().map((m) => m.id);
    assert.equal(useStudio.getState().assignTakeoffItem("marker", ids[0], fence), false);
    assert.match(useStudio.getState().takeoffItemError ?? "", /cannot take a count marker/);
    for (const id of ids) assert.equal(useStudio.getState().assignTakeoffItem("marker", id, doors), true);

    const job = useStudio.getState().job;
    const totals = computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady: true }));
    const total = totals.items.find((t) => t.item.id === doors)!;
    assert.equal(total.quantity, 5);
    assert.equal(total.orderQuantity, 6, "5 x 1.1 = 5.5 rounds up to 6");
    assert.equal(total.unit, "ea");
  });

  it("a marker from before its drawing was verified is listed but not counted", () => {
    mark(10, 10);
    const job = structuredClone(useStudio.getState().job);
    job.annotations = job.annotations!.map((a) => ({ ...a, coordinateSpace: "legacy-unverified" as const }));
    const listed = listTakeoffMeasurements(job as FencingJob, { sourceReady: true }).find((m) => m.entityType === "marker")!;
    assert.equal(listed.quantity, null);
    assert.match(listed.reason ?? "", /before its drawing's coordinates were verified/);
  });
});

describe("keyboard", () => {
  it("K selects the marker tool on the measure pane", () => {
    const log: string[] = [];
    handleStudioKeyDown(
      { key: "k", preventDefault: () => {} },
      {
        setPane: (pane) => log.push(`pane:${pane}`), setTool: (tool) => log.push(`tool:${tool}`),
        projectId: useStudio.getState().job.id,
        toggleSnapping: () => {}, cycleAngleLock: () => {}, clearPending: () => {}, commitPending: () => {}, pendingLength: 0,
      },
      [],
    );
    assert.deepEqual(log, ["pane:measure", "tool:marker"]);
  });
});
