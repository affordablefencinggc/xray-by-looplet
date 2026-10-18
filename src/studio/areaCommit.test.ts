import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createUnverifiedCalibration } from "./calibration.ts";
import { createDefaultJob, type FencingJob } from "./domain.ts";
import { useStudio } from "./store.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";

const provenance = {
  method: "store-test",
  evidence: "A scale explicitly supplied by the estimator for this test.",
  documentId: "doc-test",
  sourceSha256: "a".repeat(64),
};

type Transform = { a: number; b: number; c: number; d: number; e: number; f: number };
const IDENTITY: Transform = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

function sourceJob(transform: Transform = IDENTITY): FencingJob {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 1, source: "web", sha256: "a".repeat(64) };
  job.activeDocumentId = "doc-test";
  job.calibrations = [
    { ...createUnverifiedCalibration(0), coordinateSpace: "source-page-v1" as const, transform },
  ];
  return job;
}

/** A locked sheet at `metresPerUnit` metres per document unit. */
function lockedStore(transform: Transform = IDENTITY, metresPerUnit = 0.5) {
  const job = sourceJob(transform);
  useStudio.setState({
    job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1,
    calibrationCapture: null, calibrationError: null, traceError: null,
    pending: [], markups: [], selectedRunId: null, tool: "none",
  });
  useStudio.getState().ingestCalibrationCandidate({
    id: "declared", source: "declared", metresPerUnit, confidence: 0.95, provenance,
  });
  useStudio.getState().lockCurrentCalibration();
  assert.equal(useStudio.getState().currentCalibration.locked, true);
}

const square = (side: number) => [
  { x: 0, y: 0 }, { x: side, y: 0 }, { x: side, y: side }, { x: 0, y: side },
];

function drawArea(points: { x: number; y: number }[]) {
  useStudio.getState().setTool("area");
  useStudio.setState({ pending: points });
  useStudio.getState().commitPending();
}

describe("area and sketch commits", () => {
  beforeEach(() => lockedStore());

  it("measures a simple outline as before", () => {
    drawArea(square(10));
    const [area] = useStudio.getState().markups;
    assert.equal(area.kind, "area");
    assert.equal(area.value, 100 * 0.5 * 0.5);
    assert.equal(useStudio.getState().job.annotations?.length, 1, "a valid area is recorded as a source annotation");
    assert.equal(useStudio.getState().pending.length, 0);
    assert.equal(useStudio.getState().traceError, null);
  });

  it("refuses a self-crossing outline, keeps the drawn points and says why", () => {
    const bowTie = [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
    drawArea(bowTie);
    const state = useStudio.getState();
    assert.equal(state.markups.length, 0, "no area is recorded");
    assert.equal(state.job.annotations?.length ?? 0, 0, "no source annotation is recorded either");
    assert.deepEqual(state.pending, bowTie, "the user's points are not thrown away");
    assert.match(state.traceError ?? "", /crosses itself/);
  });

  it("refuses a pinched outline and a spike", () => {
    drawArea([{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 5, y: 5 }, { x: 0, y: 10 }]);
    assert.equal(useStudio.getState().markups.length, 0);
    assert.match(useStudio.getState().traceError ?? "", /crosses itself/);
    useStudio.setState({ traceError: null });
    drawArea([{ x: 0, y: 0 }, { x: 8, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }]);
    assert.equal(useStudio.getState().markups.length, 0);
    assert.match(useStudio.getState().traceError ?? "", /folds back/);
  });
});

describe("area, sketch and run share one document space", () => {
  // Document units are twice the canvas units: a canvas distance of 20 is 10 document units.
  const HALF: Transform = { a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 };

  it("an area agrees with the run drawn around the same square", () => {
    lockedStore(HALF, 0.5);
    drawArea(square(20));
    const area = useStudio.getState().markups.find((markup) => markup.kind === "area")!;
    // 20 canvas units = 10 document units = 5 m, so the square is 25 m2.
    assert.equal(area.value, 25);

    useStudio.getState().setTool("length");
    useStudio.setState({ pending: [{ x: 0, y: 0 }, { x: 20, y: 0 }] });
    useStudio.getState().commitPending();
    const run = useStudio.getState().job.runs[0];
    assert.ok(run, "the run was created");
    assert.ok(Math.abs(run.lengthM - 5) < 1e-9, `run is ${run.lengthM} m`);
    assert.ok(Math.abs(Math.sqrt(area.value) - run.lengthM) < 1e-9, "side of the area equals the run");
  });

  it("a sketch trace measures in document space too", () => {
    lockedStore(HALF, 0.5);
    useStudio.getState().setTool("sketch");
    useStudio.setState({ pending: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }] });
    useStudio.getState().commitPending();
    const trace = useStudio.getState().markups.find((markup) => markup.kind === "sketch")!;
    assert.equal(trace.value, 10);
  });
});
