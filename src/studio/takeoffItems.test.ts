import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createUnverifiedCalibration } from "./calibration.ts";
import { createDefaultJob, fencingJobSchema, type FencingJob, type TakeoffItem } from "./domain.ts";
import { useStudio } from "./store.ts";
import {
  TakeoffItemError,
  addTakeoffItem,
  assignMeasurement,
  computeTakeoffTotals,
  listTakeoffMeasurements,
  pruneAssignments,
  removeTakeoffItem,
  takeoffItemsCsv,
  updateTakeoffItem,
} from "./takeoffItems.ts";

const provenance = { method: "test", evidence: "Supplied for this test.", documentId: "doc-test" };

function lockedStore(metresPerUnit = 0.5) {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 3, source: "web", sha256: "a".repeat(64) };
  job.activeDocumentId = "doc-test";
  job.calibrations = [0, 1, 2].map((sheet) => ({
    ...createUnverifiedCalibration(sheet), coordinateSpace: "source-page-v1" as const,
  }));
  useStudio.setState({
    job, sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1,
    calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null,
    pending: [], markups: [], selectedRunId: null, tool: "none",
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
    assert.equal(run.unit, "m");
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

  it("an unclassified area is listed with its reason and counts for nothing", () => {
    useStudio.getState().setTool("area");
    useStudio.setState({ pending: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] });
    useStudio.getState().commitPending();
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
        }],
        unassigned: [{
          entityType: "run", entityId: "r", label: "Run 03", sheet: 1, kind: "length", unit: "m",
          quantity: 20, reason: null, itemId: null,
        }],
        uncounted: [],
      },
      "house.dxf",
    );
    const lines = csv.replace("﻿", "").trim().split("\r\n");
    assert.equal(lines[0], '"Drawing","Item","Measures","Unit","Sheet","Measurements","Quantity","WastePercent","OrderQuantity","Uncounted"');
    assert.equal(lines[1], '"house.dxf","Boundary fence","length","m","1","2","15","","",""');
    assert.equal(lines[2], '"house.dxf","Boundary fence","length","m","all","2","15","10","16.5","0"');
    assert.equal(lines[3], '"house.dxf","(unassigned)","length","m","2","1","20","","","0"');
    assert.ok(csv.startsWith("﻿"), "UTF-8 BOM so spreadsheets open it correctly");
  });

  it("defuses names that a spreadsheet would run as a formula", () => {
    const evil: TakeoffItem = { id: "i", name: '=HYPERLINK("http://x","click")', kind: "count", wastePercent: 0, note: "" };
    const csv = takeoffItemsCsv(
      { items: [{ item: evil, unit: "ea", quantity: 1, orderQuantity: 1, bySheet: [], measurements: 1, uncounted: 0 }], unassigned: [], uncounted: [] },
      "+cmd|' /C calc'!A0",
    );
    assert.match(csv, /"'=HYPERLINK\(""http:\/\/x"",""click""\)"/);
    assert.match(csv, /"'\+cmd\|' \/C calc'!A0"/);
    assert.doesNotMatch(csv, /(^|,)"=/m);
  });
});
