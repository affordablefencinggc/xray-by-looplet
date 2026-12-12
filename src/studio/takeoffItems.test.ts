import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createTwoPointCalibrationCandidate, createUnverifiedCalibration, lockCalibration } from "./calibration.ts";
import { createDefaultJob, fencingJobSchema, sourceAnnotationSchema, type FencingJob, type TakeoffItem, type TakeoffModelPartAssociationDraft } from "./domain.ts";
import { useStudio } from "./store.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";
import {
  TakeoffItemError,
  addTakeoffItem,
  assignMeasurement,
  computeTakeoffTotals,
  detectTakeoffOverlapPairs,
  listTakeoffMeasurements,
  pruneAssignments,
  removeTakeoffItem,
  takeoffEvidenceCsv,
  takeoffItemsCsv,
  TAKEOFF_EVIDENCE_CSV_FILENAME,
  updateTakeoffItem,
  type TakeoffMeasurement,
} from "./takeoffItems.ts";

const provenance = { method: "test", evidence: "Supplied for this test.", documentId: "doc-test", sourceSha256: "a".repeat(64) };

function lockedStore(metresPerUnit = 0.5) {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 3, source: "web", sha256: "a".repeat(64) };
  job.activeDocumentId = "doc-test";
  job.calibrations = [0, 1, 2].map((sheet) => ({
    ...createUnverifiedCalibration(sheet), coordinateSpace: "source-page-v1" as const,
  }));
  useStudio.setState({
    job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1,
    calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null,
    pending: [], markups: [], selectedRunId: null, tool: "none",
    projectWriteStale: false, persistenceRecoveryBlocked: false,
  });
  useStudio.getState().ingestCalibrationCandidate({
    id: "declared", source: "declared", metresPerUnit, confidence: 0.95, provenance,
  });
  useStudio.getState().lockCurrentCalibration();
  assert.equal(useStudio.getState().currentCalibration.locked, true);
}

function drawRun(points: { x: number; y: number }[]) {
  useStudio.getState().setTool("length");
  useStudio.setState({ pending: points });
  useStudio.getState().commitPending();
}

function drawSketch(points: { x: number; y: number }[]) {
  useStudio.getState().setTool("sketch");
  useStudio.setState({ pending: points });
  useStudio.getState().commitPending();
}

const items = (...names: [string, TakeoffItem["kind"]][]): TakeoffItem[] => {
  let list: TakeoffItem[] = [];
  for (const [name, kind] of names) list = addTakeoffItem(list, { name, kind }).items;
  return list;
};

describe("item definitions", () => {
  it("adds trimmed, typed items with an allowance", () => {
    const { items: list, item } = addTakeoffItem([], { name: "  Boundary fence ", kind: "length", wastePercent: 7.5 });
    assert.equal(list.length, 1);
    assert.equal(item.name, "Boundary fence");
    assert.equal(item.kind, "length");
    assert.equal(item.wastePercent, 7.5);
    assert.match(item.id, /^item-/);
  });

  it("refuses empty names, duplicates in any case, bad kinds and bad waste", () => {
    const [existing] = items(["Slab", "area"]);
    assert.throws(() => addTakeoffItem([], { name: "   ", kind: "length" }), TakeoffItemError);
    assert.throws(() => addTakeoffItem([existing], { name: "slab", kind: "area" }), /already an item called "Slab"/);
    assert.throws(() => addTakeoffItem([], { name: "X", kind: "weight" as never }), /length, an area or a count/);
    for (const wastePercent of [-1, 101, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(() => addTakeoffItem([], { name: "W", kind: "length", wastePercent }), /between 0 and 100/);
    }
  });

  it("renames within the uniqueness rule and blocks changing kind while measurements are assigned", () => {
    const list = items(["Fence", "length"], ["Wall", "length"]);
    assert.throws(() => updateTakeoffItem(list, [], list[0].id, { name: "WALL" }), /already an item/);
    const renamed = updateTakeoffItem(list, [], list[0].id, { name: "Fence line", wastePercent: 10 });
    assert.equal(renamed[0].name, "Fence line");
    assert.equal(renamed[0].wastePercent, 10);
    const assignments = [{ entityType: "run" as const, entityId: "run-1", itemId: list[0].id }];
    assert.throws(() => updateTakeoffItem(list, assignments, list[0].id, { kind: "area" }), /Unassign them/);
    assert.equal(updateTakeoffItem(list, [], list[0].id, { kind: "area" })[0].kind, "area");
  });

  it("removing an item drops its assignments and only its assignments", () => {
    const list = items(["A", "length"], ["B", "length"]);
    const assignments = [
      { entityType: "run" as const, entityId: "r1", itemId: list[0].id },
      { entityType: "run" as const, entityId: "r2", itemId: list[1].id },
    ];
    const result = removeTakeoffItem(list, assignments, list[0].id);
    assert.deepEqual(result.items.map((item) => item.name), ["B"]);
    assert.deepEqual(result.assignments.map((a) => a.entityId), ["r2"]);
    assert.throws(() => removeTakeoffItem(result.items, result.assignments, list[0].id), /no longer exists/);
  });
});

describe("assignment rules", () => {
  it("only lets a measurement go to an item of the same kind", () => {
    const list = items(["Fence", "length"], ["Slab", "area"], ["Posts", "count"]);
    const [fence, slab, posts] = list;
    assert.equal(assignMeasurement(list, [], "run", "r", fence.id).length, 1);
    assert.equal(assignMeasurement(list, [], "sketch", "s", fence.id).length, 1);
    assert.equal(assignMeasurement(list, [], "area", "a", slab.id).length, 1);
    assert.equal(assignMeasurement(list, [], "gate", "g", posts.id).length, 1);
    assert.throws(() => assignMeasurement(list, [], "run", "r", slab.id), /measures area, so it cannot take a length/);
    assert.throws(() => assignMeasurement(list, [], "area", "a", fence.id), /measures length, so it cannot take an area/);
    assert.throws(() => assignMeasurement(list, [], "gate", "g", fence.id), /cannot take a gate/);
  });

  it("reassigning replaces, and null unassigns", () => {
    const list = items(["A", "length"], ["B", "length"]);
    let assignments = assignMeasurement(list, [], "run", "r1", list[0].id);
    assignments = assignMeasurement(list, assignments, "run", "r1", list[1].id);
    assert.deepEqual(assignments, [{ entityType: "run", entityId: "r1", itemId: list[1].id }]);
    assert.deepEqual(assignMeasurement(list, assignments, "run", "r1", null), []);
  });

  it("refuses an item that no longer exists", () => {
    assert.throws(() => assignMeasurement([], [], "run", "r", "item-gone"), /no longer exists/);
  });
});

describe("totals from real measurements", () => {
  beforeEach(() => lockedStore(0.5));

  it("lists runs, sketches and gates with the authority the studio uses", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);                 // 10 units * 0.5 = 5 m
    drawSketch([{ x: 0, y: 4 }, { x: 0, y: 14 }]);              // 5 m
    const job = useStudio.getState().job;
    const listed = listTakeoffMeasurements(job, { sourceReady: true });
    const run = listed.find((m) => m.entityType === "run")!;
    const sketch = listed.find((m) => m.entityType === "sketch")!;
    assert.ok(Math.abs(run.quantity! - 5) < 1e-9);
    assert.ok(Math.abs(sketch.quantity! - 5) < 1e-9);
    assert.equal(run.quantityOrigin, "manual");
    assert.equal(sketch.quantityOrigin, "manual");
    assert.equal(run.unit, "m");
  });

  it("keeps old measurement origin absent instead of relabeling it as manual", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const job = structuredClone(useStudio.getState().job);
    delete job.runs[0].quantityOrigin;
    const row = listTakeoffMeasurements(job, { sourceReady: true }).find((entry) => entry.entityType === "run")!;
    assert.equal(row.quantityOrigin, "unrecorded");
  });

  it("recomputes runs from current points and linked gate widths, withholding stale persisted lengths", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const run = useStudio.getState().job.runs[0];
    useStudio.getState().upsertGate({ runId: run.id, point: { x: 5, y: 0 }, widthM: 1 });
    const job = structuredClone(useStudio.getState().job);
    assert.equal(job.gates[0].quantityOrigin, "manual");
    const expectedRun = listTakeoffMeasurements(job, { sourceReady: true }).find((entry) => entry.entityType === "run")!;
    assert.equal(expectedRun.quantity, 4, "5 m gross minus the 1 m linked gate opening");

    const changedGeometry = structuredClone(job);
    changedGeometry.runs[0].points[1].x = 20;
    const staleGeometryMeasurement = listTakeoffMeasurements(changedGeometry, { sourceReady: true }).find((entry) => entry.entityType === "run")!;
    assert.equal(staleGeometryMeasurement.quantity, null);
    assert.match(staleGeometryMeasurement.reason ?? "", /stored run lengths do not match its current drawing geometry and linked gates/i);

    const changedGateWidth = structuredClone(job);
    changedGateWidth.gates[0].widthM = 2;
    const staleGateMeasurement = listTakeoffMeasurements(changedGateWidth, { sourceReady: true }).find((entry) => entry.entityType === "run")!;
    assert.equal(staleGateMeasurement.quantity, null);
    assert.match(staleGateMeasurement.reason ?? "", /stored run lengths do not match its current drawing geometry and linked gates/i);
  });

  it("excludes stored and recalculated sample measurements from takeoff totals and CSV", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    drawSketch([{ x: 0, y: 4 }, { x: 0, y: 14 }]);
    const run = useStudio.getState().job.runs[0];
    useStudio.getState().upsertGate({ runId: run.id, point: { x: 5, y: 0 }, widthM: 1 });
    useStudio.getState().setTool("area");
    useStudio.setState({ pending: [{ x: 0, y: 20 }, { x: 10, y: 20 }, { x: 10, y: 30 }, { x: 0, y: 30 }] });
    useStudio.getState().commitPending();
    useStudio.getState().setTool("marker");
    useStudio.getState().addPoint({ x: 15, y: 15 });

    const job = structuredClone(useStudio.getState().job);
    job.documents[0].source = "sample";
    job.runs[0].lengthM = 123.45;
    job.runs[0].netLengthM = 234.56;
    job.takeoffItems = [{ id: "item-sample-check", name: "Boundary fence", kind: "length", wastePercent: 0, note: "" }];
    job.takeoffAssignments = [{ entityType: "run", entityId: run.id, itemId: "item-sample-check" }];

    const measurements = listTakeoffMeasurements(job, { sourceReady: false });
    assert.deepEqual(new Set(measurements.map((measurement) => measurement.entityType)), new Set([
      "run", "sketch", "gate", "area", "perimeter", "marker",
    ]));
    assert.ok(measurements.length >= 6);
    for (const measurement of measurements) {
      assert.equal(measurement.quantity, null, `${measurement.entityType} must not expose a sample quantity`);
      assert.match(measurement.reason ?? "", /source is marked as a sample/i);
    }

    const totals = computeTakeoffTotals(job, measurements);
    assert.equal(totals.items[0].quantity, 0);
    assert.equal(totals.items[0].orderQuantity, 0);
    assert.equal(totals.items[0].uncounted, 1);
    const csv = takeoffItemsCsv(totals, "Synthetic drawing");
    assert.doesNotMatch(csv, /123\.45|234\.56/);
  });

  it("recomputes a sketch from its points rather than trusting the stored value", () => {
    drawSketch([{ x: 0, y: 0 }, { x: 20, y: 0 }]);
    const job = useStudio.getState().job;
    const tampered: FencingJob = {
      ...job,
      annotations: (job.annotations ?? []).map((annotation) => ({ ...annotation, value: 9999 })),
    };
    const sketch = listTakeoffMeasurements(tampered, { sourceReady: true }).find((m) => m.entityType === "sketch")!;
    assert.ok(Math.abs(sketch.quantity! - 10) < 1e-9, `got ${sketch.quantity}`);
  });

  it("does not calculate a sketch or run with calibration from another active drawing", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    drawSketch([{ x: 0, y: 4 }, { x: 0, y: 14 }]);
    const job = useStudio.getState().job;
    const wrongScale = {
      ...job.calibrations[0],
      candidates: job.calibrations[0].candidates.map((candidate) => ({
        ...candidate,
        provenance: { ...candidate.provenance, documentId: "another-drawing" },
      })),
    };
    const contaminated = { ...job, calibrations: [wrongScale, ...job.calibrations.slice(1)] };
    const measurements = listTakeoffMeasurements(contaminated, { sourceReady: true });
    for (const type of ["run", "sketch"] as const) {
      const result = measurements.find((measurement) => measurement.entityType === type)!;
      assert.equal(result.quantity, null);
      assert.match(result.reason ?? "", /tied to the active source drawing/i);
    }
  });

  function supersededJob() {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const runRecord = useStudio.getState().job.runs[0];
    useStudio.getState().upsertGate({ runId: runRecord.id, point: { x: 5, y: 0 }, widthM: 1 });
    const job = structuredClone(useStudio.getState().job);
    job.documents.push({ ...job.documents[0], id: "doc-current", name: "Synthetic-plan-current.pdf", sha256: "b".repeat(64) });
    job.sourceDrawingRegister = {
      schemaVersion: 1,
      drawings: [{
        id: "drawing-ground-floor",
        title: "Synthetic ground floor plan",
        drawingNumber: "A-01",
        discipline: "Architecture",
        revisions: [
          { documentId: "doc-test", sourceSha256: "a".repeat(64), revisionLabel: "A", issueDateText: null, metadataConfirmed: true, supersedesDocumentId: null },
          { documentId: "doc-current", sourceSha256: "b".repeat(64), revisionLabel: "B", issueDateText: null, metadataConfirmed: true, supersedesDocumentId: "doc-test" },
        ],
        currentDocumentId: "doc-current",
      }],
    };
    job.takeoffItems = items(["Fence", "length"]);
    job.takeoffAssignments = [{ entityType: "run", entityId: runRecord.id, itemId: job.takeoffItems[0].id }];
    return fencingJobSchema.parse(JSON.parse(JSON.stringify(job)));
  }

  it("withholds quantities when the active file is an explicitly superseded drawing issue", () => {
    const job = supersededJob();
    const quantities = listTakeoffMeasurements(job, { sourceReady: true });
    for (const entityType of ["run", "gate"] as const) {
      const measurement = quantities.find((entry) => entry.entityType === entityType)!;
      assert.equal(measurement.quantity, null);
      assert.match(measurement.reason ?? "", /not confirmed as current/);
    }
  });

  it("recomputes a historical run on a reopened superseded issue without adding it to current totals", () => {
    const job = supersededJob();
    const measurements = listTakeoffMeasurements(job, { sourceReady: true });
    const run = measurements.find(entry => entry.entityType === "run")!;
    assert.deepEqual(run.historicalRun, { grossLengthM: 5, gateDeductionM: 1, netLengthM: 4 });
    assert.equal(run.quantity, null);
    assert.equal(measurements.find(entry => entry.entityType === "gate")?.historicalRun, undefined);
    const total = computeTakeoffTotals(job, measurements).items[0];
    assert.equal(total.quantity, 0);
    assert.equal(total.countedMeasurements, 0);
    assert.equal(total.uncounted, 1);
    assert.equal(job.sourceDrawingRegister!.drawings[0].currentDocumentId, "doc-current");
  });

  it("withholds a historical run with broken lineage, calibration, source evidence, gate or geometry", () => {
    const valid = supersededJob();
    const run = (job: FencingJob, sourceReady = true) =>
      listTakeoffMeasurements(job, { sourceReady }).find(m => m.entityType === "run")!;
    assert.equal(run(valid, false).historicalRun, undefined);
    for (const tamper of [
      (job: FencingJob) => { job.sourceDrawingRegister!.drawings[0].revisions[1].supersedesDocumentId = null; },
      (job: FencingJob) => { job.sourceDrawingRegister!.drawings[0].revisions[0].metadataConfirmed = false; },
      (job: FencingJob) => { job.sourceDrawingRegister!.drawings[0].revisions[1].sourceSha256 = "e".repeat(64); },
      (job: FencingJob) => { job.calibrations[0].candidates[0].provenance.documentId = "doc-current"; },
      (job: FencingJob) => { job.calibrations[0].locked = false; },
      (job: FencingJob) => { job.runs[0].sourceRef = null; },
      (job: FencingJob) => { job.runs[0].points[1].x += 2; },
      (job: FencingJob) => { job.runs[0].lengthM = 999; },
      (job: FencingJob) => { job.gates[0].sourceRef!.sourceSha256 = "b".repeat(64); },
    ]) {
      const job = structuredClone(valid);
      tamper(job);
      assert.equal(run(job).historicalRun, undefined, String(tamper));
      assert.equal(run(job).quantity, null, String(tamper));
    }
  });

  it("withholds run and sketch quantities from an inferred locked calibration", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    drawSketch([{ x: 0, y: 4 }, { x: 0, y: 14 }]);
    const job = structuredClone(useStudio.getState().job);
    const calibration = job.calibrations[0];
    calibration.source = "inferred";
    calibration.candidates[0].source = "inferred";

    const measurements = listTakeoffMeasurements(job, { sourceReady: true });
    for (const type of ["run", "sketch"] as const) {
      const result = measurements.find((measurement) => measurement.entityType === type)!;
      assert.equal(result.quantity, null);
      assert.match(result.reason ?? "", /non-inferred/i);
    }
  });

  it("withholds run and sketch quantities when a scale-only calibration transform changes", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    drawSketch([{ x: 0, y: 4 }, { x: 0, y: 14 }]);
    const job = structuredClone(useStudio.getState().job);
    job.calibrations[0].transform.a = 2;

    const measurements = listTakeoffMeasurements(job, { sourceReady: true });
    for (const type of ["run", "sketch"] as const) {
      const result = measurements.find((measurement) => measurement.entityType === type)!;
      assert.equal(result.quantity, null);
      assert.match(result.reason ?? "", /no reviewed two-point evidence/i);
    }
  });

  it("withholds quantities when selected calibration scale metadata or transformed evidence drifts", () => {
    const verifyWithheld = (job: FencingJob, expectedReason: RegExp) => {
      const measurements = listTakeoffMeasurements(job, { sourceReady: true });
      for (const type of ["run", "sketch"] as const) {
        const result = measurements.find((measurement) => measurement.entityType === type)!;
        assert.equal(result.quantity, null);
        assert.match(result.reason ?? "", expectedReason);
      }
    };

    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    drawSketch([{ x: 0, y: 4 }, { x: 0, y: 14 }]);
    const changedScale = structuredClone(useStudio.getState().job);
    changedScale.calibrations[0].metresPerUnit *= 2;
    verifyWithheld(changedScale, /scale no longer matches its reviewed candidate/i);

    lockedStore(0.5);
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    drawSketch([{ x: 0, y: 4 }, { x: 0, y: 14 }]);
    const changedTransform = structuredClone(useStudio.getState().job);
    const original = changedTransform.calibrations[0];
    const candidate = createTwoPointCalibrationCandidate({
      id: "manual-reference",
      source: "manual",
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
      distance: { value: 5, unit: "m" },
      transform: original.transform,
      confidence: 1,
      provenance,
    });
    changedTransform.calibrations[0] = lockCalibration({
      ...original,
      locked: false,
      candidates: [candidate],
      selectedCandidateId: candidate.id,
    }, candidate.id);
    changedTransform.calibrations[0].transform = { ...original.transform, a: 2 };
    verifyWithheld(changedTransform, /transform no longer matches its reviewed distance/i);
  });

  it("withholds a run quantity and gate count when the linked gate belongs to another source revision", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const run = useStudio.getState().job.runs[0];
    useStudio.getState().upsertGate({ runId: run.id, point: { x: 5, y: 0 }, widthM: 1 });
    const job = structuredClone(useStudio.getState().job);
    job.gates[0].sourceRef = { documentId: "doc-test", sourceSha256: "b".repeat(64) };

    const measurements = listTakeoffMeasurements(job, { sourceReady: true });
    const runMeasurement = measurements.find((measurement) => measurement.entityType === "run")!;
    const gate = measurements.find((measurement) => measurement.entityType === "gate")!;
    assert.equal(runMeasurement.quantity, null);
    assert.match(runMeasurement.reason ?? "", /same drawing revision as its run/i);
    assert.equal(gate.quantity, null);
    assert.match(gate.reason ?? "", /same drawing revision as its run/i);
  });

  it("withholds a run quantity when a linked gate belongs to a different source sheet", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const run = useStudio.getState().job.runs[0];
    useStudio.getState().upsertGate({ runId: run.id, point: { x: 5, y: 0 }, widthM: 1 });
    const job = structuredClone(useStudio.getState().job);
    job.gates[0].sheet = 1;

    const measurements = listTakeoffMeasurements(job, { sourceReady: true });
    const runMeasurement = measurements.find((measurement) => measurement.entityType === "run")!;
    assert.equal(runMeasurement.quantity, null);
    assert.match(runMeasurement.reason ?? "", /different source sheet/i);
  });

  it("withholds both run and gate after the same document ID is reused for changed bytes", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const run = useStudio.getState().job.runs[0];
    useStudio.getState().upsertGate({ runId: run.id, point: { x: 5, y: 0 }, widthM: 1 });
    const job = structuredClone(useStudio.getState().job);
    job.documents[0].sha256 = "b".repeat(64);

    const measurements = listTakeoffMeasurements(job, { sourceReady: true });
    for (const type of ["run", "gate"] as const) {
      const measurement = measurements.find((entry) => entry.entityType === type)!;
      assert.equal(measurement.quantity, null);
      assert.match(measurement.reason ?? "", /active source drawing revision/i);
    }
  });

  it("withholds imported drawing quantities while the matching source bytes are not open", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const run = useStudio.getState().job.runs[0];
    useStudio.getState().upsertGate({ runId: run.id, point: { x: 5, y: 0 }, widthM: 1 });
    const measurements = listTakeoffMeasurements(useStudio.getState().job, { sourceReady: false });
    for (const type of ["run", "gate"] as const) {
      const measurement = measurements.find((entry) => entry.entityType === type)!;
      assert.equal(measurement.quantity, null);
      assert.match(measurement.reason ?? "", /Open and verify the matching original source/i);
    }
  });

  it("an unclassified area is listed with its reason and counts for nothing", () => {
    useStudio.getState().setTool("area");
    useStudio.setState({ pending: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] });
    useStudio.getState().commitPending();
    // Simulate a legacy/unclassified area annotation (post-#87 calibrated areas auto-default to room-area).
    const j = useStudio.getState().job;
    useStudio.setState({ job: { ...j, annotations: (j.annotations ?? []).map((a) => (a.kind === "area" ? { ...a, measurement: undefined } : a)) } });
    const area = listTakeoffMeasurements(useStudio.getState().job, { sourceReady: true }).find((m) => m.entityType === "area")!;
    assert.equal(area.quantity, null);
    assert.match(area.reason ?? "", /classify/i);
  });

  it("totals an item across sheets with each sheet's own scale, applies the allowance, and keeps unassigned work visible", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);                 // sheet 1 at 0.5 m/unit: 5 m
    drawRun([{ x: 0, y: 20 }, { x: 20, y: 20 }]);               // sheet 1: 10 m
    // Sheet 2 has its own scale; calibrate it the way a user must before measuring.
    useStudio.getState().setSheet(1);
    useStudio.getState().ingestCalibrationCandidate({
      id: "declared-2", source: "declared", metresPerUnit: 0.25, confidence: 0.95, provenance,
    });
    useStudio.getState().lockCurrentCalibration();
    assert.equal(useStudio.getState().currentCalibration.locked, true);
    drawRun([{ x: 0, y: 0 }, { x: 40, y: 0 }]);                 // sheet 2 at 0.25 m/unit: 10 m
    drawRun([{ x: 0, y: 8 }, { x: 16, y: 8 }]);                 // sheet 2: 4 m, left unassigned

    const itemId = useStudio.getState().addTakeoffItem({ name: "Boundary fence", kind: "length", wastePercent: 10 })!;
    assert.ok(itemId);
    const runs = useStudio.getState().job.runs;
    assert.equal(runs.length, 4);
    for (const run of runs.slice(0, 3)) {
      assert.equal(useStudio.getState().assignTakeoffItem("run", run.id, itemId), true);
    }

    const job = useStudio.getState().job;
    const totals = computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady: true }));
    const fence = totals.items[0];
    assert.equal(fence.measurements, 3);
    assert.deepEqual(fence.bySheet.map((row) => row.sheet), [0, 1]);
    assert.ok(Math.abs(fence.bySheet[0].quantity - 15) < 1e-9, "sheet 1: 5 + 10");
    assert.ok(Math.abs(fence.bySheet[1].quantity - 10) < 1e-9, "sheet 2 uses its own scale");
    assert.ok(Math.abs(fence.quantity - 25) < 1e-9);
    assert.ok(Math.abs(fence.orderQuantity - 27.5) < 1e-9, "10% allowance on 25 m");
    assert.equal(totals.unassigned.length, 1, "the fourth run is still visible, not silently dropped");
    assert.ok(Math.abs(totals.unassigned[0].quantity! - 4) < 1e-9);
  });

  it("holds reversed, fully overlapping source lines until the operator confirms intent", () => {
    const itemId = useStudio.getState().addTakeoffItem({ name: "External wall", kind: "length" })!;
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    drawRun([{ x: 10, y: 0 }, { x: 0, y: 0 }]);
    const [left, right] = useStudio.getState().job.runs;
    assert.equal(useStudio.getState().assignTakeoffItem("run", left.id, itemId), true);
    assert.equal(useStudio.getState().assignTakeoffItem("run", right.id, itemId), true);

    const job = useStudio.getState().job;
    const measurements = listTakeoffMeasurements(job, { sourceReady: true });
    const totals = computeTakeoffTotals(job, measurements);
    assert.equal(totals.overlapPairs.length, 1);
    assert.equal(totals.overlapPairs[0]!.decision, null);
    assert.equal(totals.items[0]!.quantity, 0, "both implicated lines are withheld pending review");
    assert.equal(totals.items[0]!.overlapHeld, 2);
    assert.equal(totals.items[0]!.countedMeasurements, 0);
    const summary = takeoffItemsCsv(totals, "Synthetic drawing");
    assert.match(summary, /"all",0,0,0,0,0,2,10,0,0/);
    const evidence = takeoffEvidenceCsv(totals, { measurements, sourceLinks: new Map() });
    assert.match(evidence, /Held pending operator review/);
    assert.match(evidence, /no · overlap review pending/);
    const evidenceRows = parseCsv(evidence);
    assert.equal(evidenceRows[0]!.length, 36, "the 28 evidence columns, the four pack columns and the four area-basis columns");
    const evidenceTotal = evidenceRows.find((row) => row[0] === "item-total")!;
    assert.equal(evidenceTotal[24], "2");
    assert.equal(evidenceTotal[25], "10");
    assert.equal(evidenceTotal[26], "0");
    assert.equal(evidenceTotal[27], "0");
    assert.equal(useStudio.getState().reviewTakeoffOverlap(totals.overlapPairs[0]!.id, "include-both"), true);

    const reviewedJob = useStudio.getState().job;
    assert.equal(fencingJobSchema.safeParse(reviewedJob).success, true);
    const reviewed = computeTakeoffTotals(reviewedJob, listTakeoffMeasurements(reviewedJob, { sourceReady: true }));
    assert.equal(reviewed.overlapPairs[0]!.decision, "include-both");
    assert.ok(Math.abs(reviewed.items[0]!.quantity - 10) < 1e-9);
    assert.equal(reviewed.items[0]!.countedMeasurements, 2);
    assert.equal(useStudio.getState().reviewTakeoffOverlap(totals.overlapPairs[0]!.id, null), true);
    const reopened = computeTakeoffTotals(useStudio.getState().job, listTakeoffMeasurements(useStudio.getState().job, { sourceReady: true }));
    assert.equal(reopened.overlapPairs[0]!.decision, null);
    assert.equal(reopened.items[0]!.quantity, 0);
    assert.equal(useStudio.getState().reviewTakeoffOverlap(totals.overlapPairs[0]!.id, "exclude-left"), true);
    const excludedJob = useStudio.getState().job;
    const excludedMeasurements = listTakeoffMeasurements(excludedJob, { sourceReady: true });
    const excluded = computeTakeoffTotals(excludedJob, excludedMeasurements);
    assert.equal(excluded.items[0]!.quantity, 5);
    assert.equal(excluded.items[0]!.overlapExcluded, 1);
    assert.equal(excluded.items[0]!.overlapExcludedQuantity, 5);
    assert.match(takeoffEvidenceCsv(excluded, { measurements: excludedMeasurements, sourceLinks: new Map() }), /Excluded by operator as duplicate/);
  });

  it("detects partial overlaps while ignoring endpoint-only and crossing lines", () => {
    const itemId = useStudio.getState().addTakeoffItem({ name: "Wall length", kind: "length" })!;
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    drawRun([{ x: 5, y: 0 }, { x: 15, y: 0 }]);
    const [left, right] = useStudio.getState().job.runs;
    for (const run of [left, right]) useStudio.getState().assignTakeoffItem("run", run.id, itemId);
    const partialJob = useStudio.getState().job;
    const partialTotals = computeTakeoffTotals(partialJob, listTakeoffMeasurements(partialJob, { sourceReady: true }));
    assert.equal(partialTotals.overlapPairs.length, 1, "a positive collinear subsegment is reviewable");
    assert.equal(partialTotals.items[0]!.overlapHeld, 2);

    lockedStore(0.5);
    const endpointItemId = useStudio.getState().addTakeoffItem({ name: "Separate runs", kind: "length" })!;
    drawRun([{ x: 0, y: 0 }, { x: 5, y: 0 }]);
    drawRun([{ x: 5, y: 0 }, { x: 10, y: 0 }]);
    drawRun([{ x: 5, y: -2 }, { x: 5, y: 2 }]);
    for (const run of useStudio.getState().job.runs) useStudio.getState().assignTakeoffItem("run", run.id, endpointItemId);
    const endpointJob = useStudio.getState().job;
    const endpointMeasurements = listTakeoffMeasurements(endpointJob, { sourceReady: true });
    const endpointTotals = computeTakeoffTotals(endpointJob, endpointMeasurements);
    assert.deepEqual(endpointTotals.overlapPairs, [], "touching only at a shared endpoint is not positive overlap");
    assert.equal(endpointTotals.items[0]!.overlapHeld, 0);
    assert.ok(Math.abs(endpointTotals.items[0]!.quantity - 7) < 1e-9, "crossing lines remain separate measured work");
  });

  it("fails closed when the line-set overlap scan reaches its configured limit", () => {
    const itemId = useStudio.getState().addTakeoffItem({ name: "Large line set", kind: "length" })!;
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const job = structuredClone(useStudio.getState().job);
    const template = job.runs[0]!;
    const runCount = 301;
    const ids = Array.from({ length: runCount }, (_, index) => `synthetic-run-${index + 1}`);
    job.runs = ids.map((id) => ({ ...structuredClone(template), id }));
    const measurement: TakeoffMeasurement = {
      entityType: "run", entityId: "", label: "Synthetic run", sheet: 0, kind: "length", unit: "m",
      quantity: 5, reason: null, itemId,
    };
    const measurements = ids.map((entityId) => ({ ...measurement, entityId }));
    const totals = computeTakeoffTotals(job, measurements);
    assert.equal(totals.overlapPairs.length, 0, "the partial scan never emits partial decisions");
    assert.equal(totals.overlapIssues.length, 1);
    assert.equal(totals.items[0]!.overlapHeld, runCount);
    assert.equal(totals.items[0]!.overlapHeldQuantity, runCount * 5);
    assert.equal(totals.items[0]!.quantity, 0);
    const csv = takeoffEvidenceCsv(totals, { measurements, sourceLinks: new Map() });
    assert.match(csv, /Held · overlap scan incomplete/);
    const csvRows = parseCsv(csv);
    assert.ok(csvRows.every((row) => row.length === csvRows[0]!.length), "every evidence row uses the same export columns");
  });

  it("keeps a line held when it has both an explicit exclusion and another unresolved overlap", () => {
    const itemId = useStudio.getState().addTakeoffItem({ name: "Shared wall line", kind: "length" })!;
    for (let index = 0; index < 3; index += 1) drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const runs = useStudio.getState().job.runs;
    for (const run of runs) useStudio.getState().assignTakeoffItem("run", run.id, itemId);
    const job = useStudio.getState().job;
    const before = computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady: true }));
    assert.equal(before.overlapPairs.length, 3);
    const pair = before.overlapPairs[0]!;
    assert.equal(useStudio.getState().reviewTakeoffOverlap(pair.id, "exclude-left"), true);
    const reviewedJob = useStudio.getState().job;
    const totals = computeTakeoffTotals(reviewedJob, listTakeoffMeasurements(reviewedJob, { sourceReady: true }));
    assert.equal(totals.items[0]!.quantity, 0, "unresolved overlap still blocks quantity even where another pair excluded a line");
    assert.equal(totals.items[0]!.overlapHeld, 3);
    assert.equal(totals.items[0]!.overlapExcluded, 0, "held status takes precedence until all related pairs are resolved");
  });

  it("keeps overlap scope separate by takeoff item and sheet, and invalidates decisions after geometry changes", () => {
    const firstItemId = useStudio.getState().addTakeoffItem({ name: "Wall group A", kind: "length" })!;
    const secondItemId = useStudio.getState().addTakeoffItem({ name: "Wall group B", kind: "length" })!;
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const [first, second] = useStudio.getState().job.runs;
    useStudio.getState().assignTakeoffItem("run", first.id, firstItemId);
    useStudio.getState().assignTakeoffItem("run", second.id, secondItemId);
    useStudio.getState().setSheet(1);
    useStudio.getState().ingestCalibrationCandidate({
      id: "declared-overlap-sheet-2", source: "declared", metresPerUnit: 0.5, confidence: 0.95, provenance,
    });
    useStudio.getState().lockCurrentCalibration();
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const third = useStudio.getState().job.runs.at(-1)!;
    useStudio.getState().assignTakeoffItem("run", third.id, firstItemId);
    let job = useStudio.getState().job;
    assert.equal(computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady: true })).overlapPairs.length, 0);

    useStudio.getState().assignTakeoffItem("run", second.id, firstItemId);
    job = useStudio.getState().job;
    const original = computeTakeoffTotals(job, listTakeoffMeasurements(job, { sourceReady: true })).overlapPairs[0]!;
    assert.ok(original);
    assert.equal(useStudio.getState().reviewTakeoffOverlap(original.id, "include-both"), true);

    const reviewedJob = useStudio.getState().job;
    const changedGeometry: FencingJob = {
      ...reviewedJob,
      runs: reviewedJob.runs.map((run) => ({ ...run, points: run.id === second.id ? [{ x: 0, y: 0 }, { x: 12, y: 0 }] : run.points })),
    };
    const changedPair = detectTakeoffOverlapPairs(changedGeometry, listTakeoffMeasurements(reviewedJob, { sourceReady: true })).pairs[0]!;
    assert.notEqual(changedPair.id, original.id, "geometry fingerprint changes the review identity");
    assert.equal(changedPair.decision, null, "a review for old geometry cannot approve changed geometry");
  });

  it("rounds a count up to whole units after the allowance", () => {
    const job: FencingJob = {
      ...useStudio.getState().job,
      takeoffItems: [{ id: "i", name: "Posts", kind: "count", wastePercent: 10, note: "" }],
    };
    const measurements = [1, 2, 3, 4, 5, 6, 7].map((n) => ({
      entityType: "gate" as const, entityId: `g${n}`, label: `G${n}`, sheet: 0, kind: "count" as const,
      unit: "ea" as const, quantity: 1, reason: null, itemId: "i",
    }));
    const totals = computeTakeoffTotals(job, measurements);
    assert.equal(totals.items[0].quantity, 7);
    assert.equal(totals.items[0].orderQuantity, 8, "7 x 1.1 = 7.7 rounds up to 8");
  });

  it("an assigned measurement that cannot be counted is reported and never added", () => {
    const job: FencingJob = {
      ...useStudio.getState().job,
      takeoffItems: [{ id: "i", name: "Slab", kind: "area", wastePercent: 0, note: "" }],
    };
    const measurements = [
      { entityType: "area" as const, entityId: "a1", label: "Slab A", sheet: 0, kind: "area" as const, unit: "m²" as const, quantity: 40, reason: null, itemId: "i" },
      { entityType: "area" as const, entityId: "a2", label: "Slab B", sheet: 0, kind: "area" as const, unit: "m²" as const, quantity: null, reason: "Classify it.", itemId: "i" },
    ];
    const totals = computeTakeoffTotals(job, measurements);
    assert.equal(totals.items[0].quantity, 40);
    assert.equal(totals.items[0].uncounted, 1);
    assert.deepEqual(totals.uncounted.map((m) => m.entityId), ["a2"]);
  });

  it("an assignment to a deleted item is treated as unassigned, not lost", () => {
    const job = useStudio.getState().job;
    const measurements = [{
      entityType: "run" as const, entityId: "r", label: "Run", sheet: 0, kind: "length" as const,
      unit: "m" as const, quantity: 3, reason: null, itemId: "item-deleted",
    }];
    const totals = computeTakeoffTotals(job, measurements);
    assert.equal(totals.items.length, 0);
    assert.equal(totals.unassigned.length, 1);
  });
});

describe("source-bound model-part associations", () => {
  beforeEach(() => lockedStore(0.5));

  function draft(over: Partial<TakeoffModelPartAssociationDraft> = {}): TakeoffModelPartAssociationDraft {
    const job = useStudio.getState().job;
    return {
      projectId: job.id,
      documentId: "doc-test",
      sourceSha256: "a".repeat(64),
      modelFingerprint: "b".repeat(64),
      modelKind: "plan-trace",
      entityType: "run",
      entityId: useStudio.getState().job.runs[0]?.id ?? "run-not-yet-drawn",
      modelPartId: "wall-01",
      modelPartLabel: "Wall 01",
      modelPartType: "wall",
      modelPartPage: 1,
      ...over,
    };
  }

  it("stores an operator link on the exact active project and source without changing the measured quantity", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const beforeJob = useStudio.getState().job;
    const before = listTakeoffMeasurements(beforeJob, { sourceReady: true }).find((entry) => entry.entityType === "run")!;
    assert.equal(draft().entityId, before.entityId);
    assert.equal(before.quantityOrigin, "manual");
    assert.equal(useStudio.getState().associateTakeoffModelPart(draft()), true);

    const saved = useStudio.getState().job;
    const association = saved.takeoffModelPartAssociations?.[0];
    assert.ok(association);
    assert.equal(association.projectId, saved.id);
    assert.equal(association.documentId, "doc-test");
    assert.equal(association.sourceSha256, "a".repeat(64));
    assert.equal(association.modelFingerprint, "b".repeat(64));
    assert.equal(association.modelPartId, "wall-01");
    assert.equal(fencingJobSchema.safeParse(saved).success, true);

    const after = listTakeoffMeasurements(saved, { sourceReady: true }).find((entry) => entry.entityType === "run")!;
    assert.equal(after.quantity, before.quantity);
    assert.equal(after.quantityOrigin, "manual", "a model reference does not rewrite how the quantity was created");
  });

  it("rejects a part from another project, source revision, or missing measurement", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const action = useStudio.getState().associateTakeoffModelPart;
    assert.equal(action(draft({ projectId: "another-project" })), false);
    assert.match(useStudio.getState().takeoffItemError ?? "", /different project or drawing revision/);
    assert.equal(useStudio.getState().associateTakeoffModelPart(draft({ sourceSha256: "c".repeat(64) })), false);
    assert.equal(useStudio.getState().associateTakeoffModelPart(draft({ entityId: "missing-run" })), false);
    assert.equal(useStudio.getState().job.takeoffModelPartAssociations?.length ?? 0, 0);
  });

  it("refreshes the same part link in place and permits its removal", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    const store = useStudio.getState();
    assert.equal(store.associateTakeoffModelPart(draft()), true);
    const first = useStudio.getState().job.takeoffModelPartAssociations?.[0];
    assert.ok(first);
    assert.equal(useStudio.getState().associateTakeoffModelPart(draft({
      modelFingerprint: "d".repeat(64),
      modelPartLabel: "Wall 01 refreshed",
    })), true);
    const updated = useStudio.getState().job.takeoffModelPartAssociations ?? [];
    assert.equal(updated.length, 1, "same source part refreshes rather than duplicating its link");
    assert.equal(updated[0]!.id, first.id);
    assert.equal(updated[0]!.modelFingerprint, "d".repeat(64));
    assert.equal(updated[0]!.modelPartLabel, "Wall 01 refreshed");
    assert.equal(useStudio.getState().removeTakeoffModelPartAssociation(first.id, useStudio.getState().job.id), true);
    assert.equal(useStudio.getState().job.takeoffModelPartAssociations?.length ?? 0, 0);
  });

  it("fails closed while the source write is stale", () => {
    drawRun([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
    useStudio.setState({ projectWriteStale: true });
    assert.equal(useStudio.getState().associateTakeoffModelPart(draft()), false);
    assert.match(useStudio.getState().takeoffItemError ?? "", /Open and verify the active project's original drawing/);
    assert.equal(useStudio.getState().job.takeoffModelPartAssociations?.length ?? 0, 0);
  });
});

describe("store actions", () => {
  beforeEach(() => lockedStore(0.5));

  it("records items and assignments in the job with a revision event, and the job still validates", () => {
    const before = useStudio.getState().job.revision;
    const id = useStudio.getState().addTakeoffItem({ name: "Wall", kind: "length" })!;
    drawRun([{ x: 0, y: 0 }, { x: 8, y: 0 }]);
    const runId = useStudio.getState().job.runs[0].id;
    assert.equal(useStudio.getState().assignTakeoffItem("run", runId, id), true);
    const job = useStudio.getState().job;
    assert.ok(job.revision > before);
    assert.equal(job.takeoffItems?.length, 1);
    assert.deepEqual(job.takeoffAssignments, [{ entityType: "run", entityId: runId, itemId: id }]);
    assert.ok(job.revisionHistory.some((event) => /takeoff item/i.test(event.summary)));
    assert.doesNotThrow(() => fencingJobSchema.parse(JSON.parse(JSON.stringify(job))));
  });

  it("a refused edit changes nothing and says why", () => {
    useStudio.getState().addTakeoffItem({ name: "Wall", kind: "length" });
    const before = JSON.stringify(useStudio.getState().job);
    assert.equal(useStudio.getState().addTakeoffItem({ name: "wall", kind: "length" }), null);
    assert.match(useStudio.getState().takeoffItemError ?? "", /already an item/);
    assert.equal(JSON.stringify(useStudio.getState().job), before);
    useStudio.getState().clearTakeoffItemError();
    assert.equal(useStudio.getState().takeoffItemError, null);
  });

  it("removing a measurement leaves no stale assignment after the next assignment", () => {
    const id = useStudio.getState().addTakeoffItem({ name: "Wall", kind: "length" })!;
    drawRun([{ x: 0, y: 0 }, { x: 8, y: 0 }]);
    drawRun([{ x: 0, y: 5 }, { x: 8, y: 5 }]);
    const [first, second] = useStudio.getState().job.runs;
    useStudio.getState().assignTakeoffItem("run", first.id, id);
    useStudio.getState().assignTakeoffItem("run", second.id, id);
    useStudio.getState().removeRun(first.id);
    useStudio.getState().assignTakeoffItem("run", second.id, id);
    const kept = useStudio.getState().job.takeoffAssignments ?? [];
    assert.deepEqual(kept.map((a) => a.entityId), [second.id]);
  });

  it("pruneAssignments keeps what another drawing's workspace still owns", () => {
    const job: FencingJob = {
      ...useStudio.getState().job,
      takeoffItems: [{ id: "i", name: "Wall", kind: "length", wastePercent: 0, note: "" }],
      takeoffAssignments: [
        { entityType: "run", entityId: "live", itemId: "i" },
        { entityType: "run", entityId: "other-drawing", itemId: "i" },
        { entityType: "run", entityId: "deleted", itemId: "i" },
        { entityType: "run", entityId: "live", itemId: "item-gone" },
      ],
    };
    const withRun = { ...job, runs: [{ ...({} as FencingJob["runs"][number]), id: "live" }] };
    const withWorkspace = {
      ...withRun,
      documentWorkspaces: {
        other: { runs: [{ id: "other-drawing" }], gates: [], annotations: [] },
      } as unknown as FencingJob["documentWorkspaces"],
    };
    const kept = pruneAssignments(withWorkspace);
    assert.deepEqual(kept.map((a) => `${a.entityId}:${a.itemId}`).sort(), ["live:i", "other-drawing:i"]);
  });
});

describe("csv export", () => {
  it("writes sheet rows, an item total and the unassigned remainder", () => {
    const item: TakeoffItem = { id: "i", name: "Boundary fence", kind: "length", wastePercent: 10, note: "" };
    const csv = takeoffItemsCsv(
      {
        items: [{
          item, unit: "m", quantity: 15, orderQuantity: 16.5,
          bySheet: [{ sheet: 0, quantity: 15, measurements: 2 }], measurements: 2, uncounted: 0,
          overlapHeld: 2, overlapHeldQuantity: 6, overlapExcluded: 1, overlapExcludedQuantity: 3, countedMeasurements: 2,
        }],
        unassigned: [{
          entityType: "run", entityId: "r", label: "Run 03", sheet: 1, kind: "length", unit: "m",
          quantity: 20, reason: null, itemId: null,
        }],
        uncounted: [], overlapPairs: [], overlapIssues: [],
      },
      "house.dxf",
    );
    const lines = csv.trim().split("\r\n");
    assert.equal(lines[0], '"Drawing","Item","Measures","Unit","Sheet","Measurements","Quantity (m or m2 or ea per Unit)","WastePercent","OrderQuantity (m or m2 or ea per Unit)","Uncounted","OverlapHeldMeasurements","OverlapHeldQuantity (m or m2 or ea per Unit)","OverlapExcludedMeasurements","OverlapExcludedQuantity (m or m2 or ea per Unit)","PackSize (m or m2 or ea per Unit)","PacksToBuy","PurchasedQuantity (m or m2 or ea per Unit)","SurplusQuantity (m or m2 or ea per Unit)","RowType"');
    assert.match(lines[1], /^"house\.dxf","Boundary fence","length","m","1",2,15,.*,"item-sheet"$/);
    assert.match(lines[2], /^"house\.dxf","Boundary fence","length","m","all",2,15,10,16\.5,0,2,6,1,3,.*,"item-total"$/);
    assert.match(lines[3], /^"house\.dxf","\(unassigned\)","length","m","2",1,20,.*,"unassigned"$/);
    assert.ok(!csv.startsWith("﻿"), "typed CSV uses the shared UTF-8 table writer");

    // #148: totals-only and by-sheet modes never mix per-sheet rows with "all" totals, so summing never double-counts.
    const totalsOnly = takeoffItemsCsv(
      {
        items: [{
          item, unit: "m", quantity: 15, orderQuantity: 16.5,
          bySheet: [{ sheet: 0, quantity: 15, measurements: 2 }], measurements: 2, uncounted: 0,
          overlapHeld: 0, overlapHeldQuantity: 0, overlapExcluded: 0, overlapExcludedQuantity: 0, countedMeasurements: 2,
        }],
        unassigned: [], uncounted: [], overlapPairs: [], overlapIssues: [],
      },
      "house.dxf",
      undefined,
      { rowMode: "totals-only" },
    ).trim().split("\r\n");
    assert.equal(totalsOnly.length, 2, "totals-only summary CSV writes header + 1 item-total row (no double-counting)");
    assert.match(totalsOnly[1], /"all",2,15,10,16\.5,.*,"item-total"$/);

    const bySheetOnly = takeoffItemsCsv(
      {
        items: [{
          item, unit: "m", quantity: 15, orderQuantity: 16.5,
          bySheet: [{ sheet: 0, quantity: 15, measurements: 2 }], measurements: 2, uncounted: 0,
          overlapHeld: 0, overlapHeldQuantity: 0, overlapExcluded: 0, overlapExcludedQuantity: 0, countedMeasurements: 2,
        }],
        unassigned: [], uncounted: [], overlapPairs: [], overlapIssues: [],
      },
      "house.dxf",
      undefined,
      { rowMode: "by-sheet" },
    ).trim().split("\r\n");
    assert.equal(bySheetOnly.length, 2, "by-sheet CSV writes header + 1 item-sheet row (no 'all' row)");
    assert.match(bySheetOnly[1], /"1",2,15,.*,"item-sheet"$/);
  });

  it("defuses names that a spreadsheet would run as a formula", () => {
    const evil: TakeoffItem = { id: "i", name: '=HYPERLINK("http://x","click")', kind: "count", wastePercent: 0, note: "" };
    const csv = takeoffItemsCsv(
      { items: [{ item: evil, unit: "ea", quantity: 1, orderQuantity: 1, bySheet: [], measurements: 1, uncounted: 0,
        overlapHeld: 0, overlapHeldQuantity: 0, overlapExcluded: 0, overlapExcludedQuantity: 0, countedMeasurements: 1 }], unassigned: [], uncounted: [], overlapPairs: [], overlapIssues: [] },
      "+cmd|' /C calc'!A0",
    );
    assert.match(csv, /"'=HYPERLINK\(""http:\/\/x"",""click""\)"/);
    assert.match(csv, /"'\+cmd\|' \/C calc'!A0"/);
    assert.doesNotMatch(csv, /(^|,)"=/m);
  });

  it("adds measurement evidence without changing the summary export", () => {
    const item: TakeoffItem = { id: "i", name: "Boundary fence", kind: "length", wastePercent: 10, note: "" };
    const counted = {
      entityType: "run" as const, entityId: "r1", label: "West boundary", sheet: 0, kind: "length" as const, unit: "m" as const,
      quantity: 10.1234567, quantityOrigin: "manual" as const, reason: null, itemId: "i",
    };
    const countedAgain = {
      entityType: "run" as const, entityId: "r2", label: "East boundary", sheet: 0, kind: "length" as const, unit: "m" as const,
      quantity: 0.3333333, quantityOrigin: "assistant" as const, reason: null, itemId: "i",
    };
    const uncounted = {
      entityType: "sketch" as const, entityId: "s1", label: "Needs calibration", sheet: 1, kind: "length" as const, unit: "m" as const,
      quantity: null, quantityOrigin: "unrecorded" as const, reason: "Lock a calibration first.", itemId: "i",
    };
    const unassigned = {
      entityType: "gate" as const, entityId: "g1", label: "=unassigned gate", sheet: 0, kind: "count" as const, unit: "ea" as const,
      quantity: 1, quantityOrigin: "model" as const, reason: null, itemId: null,
    };
    const totals = {
      items: [{ item, unit: "m" as const, quantity: counted.quantity + countedAgain.quantity, orderQuantity: 11.502469,
        bySheet: [{ sheet: 0, quantity: counted.quantity + countedAgain.quantity, measurements: 2 }], measurements: 3, uncounted: 1,
        overlapHeld: 0, overlapHeldQuantity: 0, overlapExcluded: 0, overlapExcludedQuantity: 0, countedMeasurements: 2 }],
      unassigned: [unassigned], uncounted: [uncounted],
      overlapPairs: [], overlapIssues: [],
    };
    const oldCsv = takeoffItemsCsv(totals, "Synthetic drawing");
    const csv = takeoffEvidenceCsv(totals, {
      measurements: [counted, countedAgain, uncounted, unassigned],
      sourceLinks: new Map([
        ["run:r1", { entityType: "run", entityId: "r1", sheet: 0, region: { x: 3.5, y: 4.5, width: 0, height: 10 } }],
        ["sketch:s1", { entityType: "sketch", entityId: "s1", sheet: 9, region: { x: 1, y: 2, width: 3, height: 4 } }],
      ]),
      relatedParts: new Map([
        ["run:r1", { ids: ["wall-01", "wall-02"], status: "operator-linked to exact current model; quantity unchanged" }],
        ["run:r2", { ids: [], status: "saved link needs model-part recheck" }],
      ]),
    });
    const rows = parseCsv(csv);
    const header = rows[0]!;
    const records = rows.slice(1).map((row) => Object.fromEntries(header.map((column, index) => [column, row[index] ?? ""])));
    const measurementRows = records.filter((record) => record["Record type"] === "measurement");
    const sourceRow = measurementRows.find((record) => record["Entity ID"] === "r1")!;
    const uncountedRow = measurementRows.find((record) => record["Entity ID"] === "s1")!;
    const unassignedRow = measurementRows.find((record) => record["Entity ID"] === "g1")!;
    const totalRow = records.find((record) => record["Record type"] === "item-total")!;

    assert.match(oldCsv, /"Synthetic drawing","Boundary fence","length","m","all",2,10\.457,10,11\.502,1/);
    assert.equal(totalRow["Quantity (m or m2 or ea per Unit)"], "10.457");
    assert.equal(totalRow.Drawing, "Active drawing", "new evidence export uses a neutral project label");
    assert.equal(TAKEOFF_EVIDENCE_CSV_FILENAME, "takeoff-evidence.csv", "download filename does not expose the active source name");
    assert.doesNotMatch(csv, /Synthetic drawing/, "source display names are not accepted by the evidence export API");
    assert.equal(sourceRow["Quantity (m or m2 or ea per Unit)"], "10.1234567", "detail retains full precision while summary rounds after aggregation");
    assert.equal(sourceRow["Evidence status"], "source region verified for current revision");
    assert.equal(sourceRow["Source page"], "1");
    assert.equal(sourceRow["Source region"], '{"x":3.5,"y":4.5,"width":0,"height":10}');
    assert.equal(sourceRow["Related part status"], "operator-linked to exact current model; quantity unchanged");
    assert.equal(sourceRow["Related part ID"], "wall-01; wall-02");
    assert.equal(measurementRows.find((record) => record["Entity ID"] === "r2")!["Related part ID"], "");
    assert.equal(measurementRows.find((record) => record["Entity ID"] === "r2")!["Related part status"], "saved link needs model-part recheck");
    assert.equal(sourceRow["Quantity origin"], "manual");
    assert.equal(measurementRows.find((record) => record["Entity ID"] === "r2")!["Quantity origin"], "assistant");
    assert.equal(unassignedRow["Quantity origin"], "model");
    assert.equal(uncountedRow["Review reason"], "Lock a calibration first.");
    assert.equal(uncountedRow["Source region"], "", "sheet-mismatched links are omitted");
    assert.equal(unassignedRow.Item, "(unassigned)");
    assert.equal(unassignedRow.Measurement, "'=unassigned gate", "formula-leading measurement labels are escaped");
    assert.equal(unassignedRow["Evidence status"], "source reference unavailable");
    assert.equal(unassignedRow["Review reason"], "The current source revision could not be verified for this measurement.");
    assert.ok(records.some((record) => record["Record type"] === "unassigned-total" && record.Unit === "ea" && record["Quantity (m or m2 or ea per Unit)"] === "1"));
    const detailedLength = measurementRows.filter((record) => record.Item === "Boundary fence" && record["Quantity (m or m2 or ea per Unit)"])
      .reduce((sum, record) => sum + Number(record["Quantity (m or m2 or ea per Unit)"]), 0);
    assert.equal(Math.round(detailedLength * 1000) / 1000, Number(totalRow["Quantity (m or m2 or ea per Unit)"]), "full-precision details reproduce the rounded item total");
    assert.ok(!rows.flat().some((cell) => /^[a-f0-9]{64}$/i.test(cell)), "source checksums are not exported");
    assert.ok(records.every((record) => record["Rounding rule"]), "the export declares its rounding policy");
  });
});

function parseCsv(csv: string): string[][] {
  const text = csv.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(cell); cell = ""; }
    else if (char === "\r" && text[i + 1] === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; i += 1; }
    else if (char !== "\r" && char !== "\n") cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// ---- T-05: what an area quantity is ----------------------------------------------------------------------------------------------------------------

describe("T-05 area basis", () => {
  const SHA = "a".repeat(64);
  const rect = (x: number, y: number, width: number, height: number) => [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }];
  const near = (actual: number | null | undefined, expected: number, message?: string) =>
    assert.ok(typeof actual === "number" && Math.abs(actual - expected) < 1e-9 * Math.max(1, Math.abs(expected)), `${message ?? "value"}: ${actual} vs ${expected}`);

  /** 100 source units are 10 m, so a 50 x 40 outline is 2000 units squared: 20 m2 on plan. */
  function areaBasisJob(): FencingJob {
    const job = createDefaultJob("2026-10-27T00:00:00.000Z");
    job.documents = [{ id: "area-source", name: "Area source.svg", kind: "svg", importedAt: job.createdAt, pageCount: 2, sha256: SHA, source: "web" }];
    job.activeDocumentId = "area-source";
    const candidate = createTwoPointCalibrationCandidate({
      id: "area-scale", source: "manual", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
      distance: { value: 10, unit: "m" }, transform: job.calibrations[0].transform, confidence: 1,
      provenance: { method: "two-point", evidence: "Source dimension 10 metres", documentId: "area-source", sourceSha256: SHA },
    });
    job.calibrations = [lockCalibration({ ...job.calibrations[0], coordinateSpace: "source-page-v1", candidates: [candidate] })];
    const slope = { pitchDegrees: 30, azimuthDegrees: 90, source: { documentId: "area-source", sourceSha256: SHA, sheet: 0, reference: "Roof plan note 3" } };
    const area = (id: string, label: string, entityType: "room-area" | "roof-plane", roofSlope: typeof slope | null, ring: { x: number; y: number }[]) =>
      sourceAnnotationSchema.parse({
        id, kind: "area", label, value: 0, unit: "cached", sheet: 0, points: ring, documentId: "area-source", sourceSha256: SHA, coordinateSpace: "source-page-v1",
        measurement: { entityType, revision: 1, holes: [], roofSlope },
      });
    job.annotations = [
      area("area-room", "Room", "room-area", null, rect(0, 0, 50, 40)),
      area("area-roof", "Roof 30", "roof-plane", slope, rect(100, 0, 50, 40)),
      area("area-bare", "Roof no pitch", "roof-plane", null, rect(200, 0, 50, 40)),
    ];
    return job;
  }
  const measurementsOf = (job: FencingJob) => listTakeoffMeasurements(job, { sourceReady: true });

  it("T-05: each area says what its quantity is: plan area for a room, the sloped surface for a roof plane with pitch evidence, nothing established for a roof plane without it", () => {
    const all = measurementsOf(areaBasisJob());
    const areas = Object.fromEntries(all.filter((m) => m.entityType === "area").map((m) => [m.label, m]));
    const room = areas["Room"]!, roof = areas["Roof 30"]!, bare = areas["Roof no pitch"]!;

    assert.equal(room.areaBasis?.basis, "plan");
    near(room.quantity, 20, "room quantity");
    near(room.areaBasis!.projectedAreaM2, 20, "room plan area");
    assert.equal(room.areaBasis!.pitchDegrees, null);

    assert.equal(roof.areaBasis?.basis, "sloped-surface");
    near(roof.areaBasis!.projectedAreaM2, 20, "roof plan area");
    near(roof.quantity, 20 / Math.cos(Math.PI / 6), "roof quantity is the plan area over the cosine of the pitch");
    assert.ok(roof.quantity! > roof.areaBasis!.projectedAreaM2!, "the sloped surface is larger than the plan area");
    assert.equal(roof.areaBasis!.pitchDegrees, 30);
    assert.match(roof.areaBasis!.formula, /cos\(30/);

    assert.equal(bare.areaBasis?.basis, "not-established");
    assert.equal(bare.quantity, null, "a roof plane without pitch evidence is not counted at its plan area");
    near(bare.areaBasis!.projectedAreaM2, 20, "the plan area is still shown");
    assert.equal(bare.areaBasis!.pitchDegrees, null);
    assert.match(bare.reason ?? "", /pitch/i);

    assert.ok(all.filter((m) => m.entityType !== "area").every((m) => m.areaBasis === undefined), "a perimeter, a run or a marker states no area basis");
  });

  it("T-05: an area that cannot be measured at all is not established and has no plan area", () => {
    const job = areaBasisJob();
    job.calibrations = [];
    const room = measurementsOf(job).find((m) => m.entityType === "area" && m.label === "Room")!;
    assert.equal(room.quantity, null);
    assert.equal(room.areaBasis?.basis, "not-established");
    assert.equal(room.areaBasis?.projectedAreaM2, null);
    assert.equal(room.areaBasis?.formula, "");
  });

  it("T-05: the evidence CSV states the basis in four columns added after the existing ones, and the existing columns have not moved", () => {
    const job = areaBasisJob(), measurements = measurementsOf(job), totals = computeTakeoffTotals(job, measurements);
    const rows = parseCsv(takeoffEvidenceCsv(totals, { measurements, sourceLinks: new Map() }));
    const header = rows[0]!;
    assert.deepEqual(header.slice(0, 32), [
      "Record type", "Drawing", "Item", "Measurement", "Entity type", "Entity ID", "Unit", "Sheet", "Measurement count", "Quantity (m or m2 or ea per Unit)", "Waste percent", "Order quantity (m or m2 or ea per Unit)",
      "Uncounted", "Evidence status", "Source page", "Source region", "Related part ID", "Related part status", "Review reason", "Rounding rule", "Quantity origin",
      "Overlap review", "Overlap partners", "Included in total", "Overlap held measurement count", "Overlap held quantity (m or m2 or ea per Unit)", "Overlap excluded measurement count",
      "Overlap excluded quantity (m or m2 or ea per Unit)", "Pack size (m or m2 or ea per Unit)", "Packs to buy", "Purchased quantity (m or m2 or ea per Unit)", "Surplus quantity (m or m2 or ea per Unit)",
    ], "the existing columns keep their names and places");
    assert.deepEqual(header.slice(32), ["Area basis", "Plan (projected) area m2", "Roof pitch degrees", "Area formula"]);
    assert.ok(rows.every((row) => row.length === 36), "every row has all 36 cells");

    const col = (row: string[], name: string) => row[header.indexOf(name)]!;
    const measurement = (label: string) => rows.find((row) => row[0] === "measurement" && col(row, "Measurement") === label)!;
    const room = measurement("Room"), roof = measurement("Roof 30"), bare = measurement("Roof no pitch");

    assert.equal(col(room, "Area basis"), "plan area (this is the quantity)");
    near(Number(col(room, "Quantity (m or m2 or ea per Unit)")), 20, "room quantity column");
    near(Number(col(room, "Plan (projected) area m2")), 20, "room plan area column");
    assert.equal(col(room, "Roof pitch degrees"), "");
    assert.match(col(room, "Area formula"), /outer/);

    assert.equal(col(roof, "Area basis"), "sloped roof surface (this is the quantity)");
    near(Number(col(roof, "Quantity (m or m2 or ea per Unit)")), 20 / Math.cos(Math.PI / 6), "roof quantity column");
    near(Number(col(roof, "Plan (projected) area m2")), 20, "roof plan area column");
    assert.equal(col(roof, "Roof pitch degrees"), "30");
    assert.match(col(roof, "Area formula"), /cos\(30/);

    assert.equal(col(bare, "Area basis"), "roof surface not established (the plan area is not the quantity)");
    assert.equal(col(bare, "Quantity (m or m2 or ea per Unit)"), "", "no quantity is exported for a roof without pitch evidence");
    near(Number(col(bare, "Plan (projected) area m2")), 20, "the plan area is exported but not as the quantity");
    assert.equal(col(bare, "Roof pitch degrees"), "");
    assert.match(col(bare, "Review reason"), /pitch/i);

    for (const row of rows.slice(1).filter((r) => !(r[0] === "measurement" && col(r, "Entity type") === "area")))
      assert.deepEqual(row.slice(32), ["", "", "", ""], `a ${row[0]} row states no area basis`);
  });

  it("T-05: every area row states a basis, on a sample drawing and when no single drawing is active as well as on an imported one, and no other row does", () => {
    const cases: [string, (job: FencingJob) => void][] = [
      ["a sample drawing", (job) => { job.documents[0].source = "sample"; }],
      ["no single active drawing", (job) => { job.activeDocumentId = "no-such-document"; }],
      ["an imported drawing with no calibration", (job) => { job.calibrations = []; }],
    ];
    for (const [name, edit] of cases) {
      const job = areaBasisJob();
      edit(job);
      const all = measurementsOf(job);
      const areas = all.filter((m) => m.entityType === "area");
      assert.equal(areas.length, 3, name);
      for (const area of areas) {
        assert.equal(area.quantity, null, `${name}: ${area.label} has no quantity`);
        assert.equal(area.areaBasis?.basis, "not-established", `${name}: ${area.label} says its basis is not established`);
        assert.equal(area.areaBasis?.projectedAreaM2, null, `${name}: ${area.label} has no plan area`);
      }
      assert.ok(all.filter((m) => m.entityType !== "area").every((m) => m.areaBasis === undefined), `${name}: no other row states a basis`);
    }
  });

  it("T-05: the evidence CSV says 'not established' for an area that could not be measured at all, and the long roof wording only for a roof that has a plan area", () => {
    const columns = (job: FencingJob) => {
      const measurements = measurementsOf(job), rows = parseCsv(takeoffEvidenceCsv(computeTakeoffTotals(job, measurements), { measurements, sourceLinks: new Map() }));
      const header = rows[0]!, col = (row: string[], name: string) => row[header.indexOf(name)]!;
      return rows.filter((row) => row[0] === "measurement" && col(row, "Entity type") === "area").map((row) => ({
        name: col(row, "Measurement"), basis: col(row, "Area basis"), plan: col(row, "Plan (projected) area m2"), pitch: col(row, "Roof pitch degrees"), formula: col(row, "Area formula"),
      }));
    };
    for (const [name, edit] of [["a sample drawing", (job: FencingJob) => { job.documents[0].source = "sample"; }], ["no calibration", (job: FencingJob) => { job.calibrations = []; }]] as const) {
      const job = areaBasisJob();
      edit(job);
      const rows = columns(job);
      assert.equal(rows.length, 3, name);
      for (const row of rows) assert.deepEqual([row.basis, row.plan, row.pitch, row.formula], ["not established", "", "", ""], `${name}: ${row.name} is a room or a roof that could not be measured, not 'roof surface not established'`);
    }
    const measured = columns(areaBasisJob());
    assert.equal(measured.find((row) => row.name === "Roof no pitch")?.basis, "roof surface not established (the plan area is not the quantity)", "an unpitched roof that has a plan area keeps the long wording");
    assert.equal(measured.find((row) => row.name === "Room")?.basis, "plan area (this is the quantity)");
  });
});
