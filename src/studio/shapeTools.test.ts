import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { createUnverifiedCalibration } from "./calibration.ts";
import { createDefaultJob, fencingJobSchema } from "./domain.ts";
import { handleStudioKeyDown, type KeyboardShortcutActions } from "./shortcuts.ts";
import { useStudio } from "./store.ts";
import { computeTakeoffTotals, listTakeoffMeasurements } from "./takeoffItems.ts";
import { verifiedPlanRuntime } from "./testPlanRuntime.ts";

const SHA = "e".repeat(64);
const provenance = { method: "test", evidence: "Supplied for this test.", documentId: "doc-test", sourceSha256: SHA };
const MPU = 0.5; // metres per unit

function freshStore(options: { lock?: boolean } = {}) {
  const job = createDefaultJob("2026-09-04T00:00:00.000Z");
  job.documents[0] = { ...job.documents[0], id: "doc-test", pageCount: 2, source: "web", sha256: SHA };
  job.activeDocumentId = "doc-test";
  job.calibrations = [0, 1].map((sheet) => ({ ...createUnverifiedCalibration(sheet), coordinateSpace: "source-page-v1" as const }));
  useStudio.setState({
    job, ...verifiedPlanRuntime(job), sheet: 0, currentCalibration: job.calibrations[0], scaleM: 1,
    calibrationCapture: null, calibrationError: null, traceError: null, takeoffItemError: null,
    pending: [], markups: [], selectedRunId: null, selectedGateId: null, selectedAreaId: null,
    selectedVertexIndex: null, multiSelectedIds: [], tool: "none", traceUndoStack: [], traceRedoStack: [],
  });
  if (options.lock !== false) {
    useStudio.getState().ingestCalibrationCandidate({ id: "declared", source: "declared", metresPerUnit: MPU, confidence: 0.95, provenance });
    useStudio.getState().lockCurrentCalibration();
    assert.equal(useStudio.getState().currentCalibration.locked, true);
  }
}

const S = () => useStudio.getState();
const ann = (kind?: string) => (S().job.annotations ?? []).filter((a) => !kind || a.kind === kind);
const click = (tool: "rect" | "circle" | "arc" | "angle", ...points: Array<[number, number]>) => {
  S().setTool(tool);
  for (const [x, y] of points) S().addPoint({ x, y });
};
const near = (a: number, b: number, rel = 1e-9) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(b)), `${a} vs ${b}`);

describe("rectangle", () => {
  beforeEach(() => freshStore());
  it("is drawn by its second click, with the right area, and needs no finish", () => {
    click("rect", [10, 10], [110, 70]);
    const [r] = ann("area");
    assert.equal(r.points.length, 4);
    assert.equal(r.label, "Rectangle");
    near(r.value, 100 * 60 * MPU * MPU);
    assert.deepEqual(S().pending, []);
    assert.equal(S().traceError, null);
  });
  it("works whichever way the corners are clicked", () => {
    click("rect", [110, 70], [10, 10]);
    near(ann("area")[0].value, 1500);
  });
  it("refuses a rectangle with no width, says why, and draws nothing", () => {
    click("rect", [10, 10], [10, 70]);
    assert.equal(ann("area").length, 0);
    assert.match(S().traceError ?? "", /different width and a different height/);
    assert.deepEqual(S().pending, []);
  });
  it("is one undo step, and is saved as a normal area", () => {
    click("rect", [10, 10], [110, 70]);
    fencingJobSchema.parse(JSON.parse(JSON.stringify(S().job)));
    S().undoTrace();
    assert.equal(ann("area").length, 0);
    S().redoTrace();
    assert.equal(ann("area").length, 1);
  });
});

describe("circle", () => {
  beforeEach(() => freshStore());
  it("has exactly the area of the circle and says its diameter", () => {
    click("circle", [100, 100], [140, 100]);
    const [c] = ann("area");
    near(c.value, Math.PI * 40 * 40 * MPU * MPU, 1e-9);
    assert.match(c.label, /^Circle Ø 40\.00 m$/);
    assert.equal(c.points.length, 96);
  });
  it("is refused without a radius", () => {
    click("circle", [100, 100], [100, 100]);
    assert.equal(ann("area").length, 0);
    assert.match(S().traceError ?? "", /centre/);
  });
  it("stays a true circle on a sheet whose transform is not the identity", () => {
    const job = structuredClone(S().job);
    job.calibrations[0] = { ...job.calibrations[0], transform: { a: 2, b: 0, c: 0, d: 1, e: 0, f: 0 } };
    useStudio.setState({ job, currentCalibration: job.calibrations[0] });
    click("circle", [0, 0], [20, 0]); // 20 canvas units across x is 10 document units
    near(ann("area")[0].value, Math.PI * 10 * 10 * MPU * MPU, 1e-9);
  });
});

describe("arc", () => {
  beforeEach(() => freshStore());
  it("measures the curve, not the chord", () => {
    // a half circle of radius 50 units = 25 m, so 25*pi m
    click("arc", [50, 0], [0, 50], [-50, 0]);
    const [a] = ann("sketch");
    assert.ok(Math.abs(a.value / (25 * Math.PI) - 1) < 2e-4, `${a.value}`);
    assert.match(a.label, /^Arc R 25\.00 m$/);
    assert.ok(a.points.length > 30);
  });
  it("is counted by takeoff on the same rule as any trace", () => {
    click("arc", [50, 0], [0, 50], [-50, 0]);
    const job = S().job;
    const m = listTakeoffMeasurements(job, { sourceReady: true }).find((x) => x.entityType === "sketch")!;
    assert.ok(Math.abs((m.quantity ?? 0) / (25 * Math.PI) - 1) < 2e-4);
  });
  it("is refused when the three points are in a line", () => {
    click("arc", [0, 0], [10, 10], [20, 20]);
    assert.equal(ann("sketch").length, 0);
    assert.match(S().traceError ?? "", /in a line/);
  });
  it("does not draw until its third click", () => {
    click("arc", [50, 0], [0, 50]);
    assert.equal(ann("sketch").length, 0);
    assert.equal(S().pending.length, 2);
    S().addPoint({ x: -50, y: 0 });
    assert.equal(ann("sketch").length, 1);
  });
});

describe("angle", () => {
  beforeEach(() => freshStore());
  it("reads the angle at the corner", () => {
    click("angle", [100, 0], [0, 0], [0, 100]);
    const [a] = ann("angle");
    near(a.value, 90);
    assert.equal(a.unit, "°");
    assert.deepEqual(a.points, [{ x: 100, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 100 }]);
  });
  it("reads 45 and 135 degrees", () => {
    click("angle", [100, 0], [0, 0], [100, 100]); near(ann("angle")[0].value, 45);
    click("angle", [100, 0], [0, 0], [-100, 100]); near(ann("angle")[1].value, 135);
  });
  it("is refused when an arm has no length", () => {
    click("angle", [10, 10], [10, 10], [50, 50]);
    assert.equal(ann("angle").length, 0);
    assert.match(S().traceError ?? "", /arms/);
  });
  it("takes nothing off: it never appears as a quantity", () => {
    click("angle", [100, 0], [0, 0], [0, 100]);
    const listed = listTakeoffMeasurements(S().job, { sourceReady: true });
    assert.equal(listed.length, 0);
  });
  it("is saved and survives validation, and rejects the wrong number of points", () => {
    click("angle", [100, 0], [0, 0], [0, 100]);
    const job = structuredClone(S().job);
    fencingJobSchema.parse(JSON.parse(JSON.stringify(job)));
    job.annotations![0] = { ...job.annotations![0], points: job.annotations![0].points.slice(0, 2) };
    assert.throws(() => fencingJobSchema.parse(job), /Annotation identity, source binding or page is invalid/);
  });
  it("is a recorded step that undoes", () => {
    click("angle", [100, 0], [0, 0], [0, 100]);
    S().undoTrace();
    assert.equal(ann("angle").length, 0);
  });
});

describe("every shape tool needs a locked scale", () => {
  beforeEach(() => freshStore({ lock: false }));
  for (const [tool, points] of [["rect", [[0, 0], [10, 10]]], ["circle", [[0, 0], [10, 0]]], ["arc", [[0, 0], [5, 5], [10, 0]]], ["angle", [[10, 0], [0, 0], [0, 10]]]] as const) {
    it(`${tool}`, () => {
      click(tool, ...(points as unknown as Array<[number, number]>));
      assert.equal(ann().length, 0);
      assert.match(S().calibrationError ?? "", /Lock a verified calibration/);
    });
  }
});

describe("perimeter", () => {
  beforeEach(() => freshStore());
  const rows = () => listTakeoffMeasurements(S().job, { sourceReady: true });

  it("every area lists its perimeter beside its area", () => {
    click("rect", [0, 0], [100, 60]);
    const perimeter = rows().find((r) => r.entityType === "perimeter")!;
    assert.equal(perimeter.kind, "length");
    assert.equal(perimeter.unit, "m");
    near(perimeter.quantity!, 2 * (100 + 60) * MPU);
    assert.match(perimeter.label, /Rectangle perimeter/);
    assert.equal(rows().filter((r) => r.entityType === "area").length, 1);
  });
  it("a circle's perimeter is within 0.02% of the true circumference", () => {
    click("circle", [100, 100], [140, 100]);
    const p = rows().find((r) => r.entityType === "perimeter")!.quantity!;
    assert.ok(Math.abs(p / (2 * Math.PI * 40 * MPU) - 1) < 2e-4, `${p}`);
  });
  it("is counted without the room or roof classification an area total needs", () => {
    click("rect", [0, 0], [100, 60]);
    const j = S().job;
    useStudio.setState({ job: { ...j, annotations: (j.annotations ?? []).map((a) => (a.kind === "area" ? { ...a, measurement: undefined } : a)) } });
    const area = rows().find((r) => r.entityType === "area")!;
    assert.equal(area.quantity, null, "the area is not counted until classified");
    assert.ok(rows().find((r) => r.entityType === "perimeter")!.quantity! > 0);
  });
  it("is not available when the source is not verified", () => {
    click("rect", [0, 0], [100, 60]);
    const p = listTakeoffMeasurements(S().job, { sourceReady: false }).find((r) => r.entityType === "perimeter")!;
    assert.equal(p.quantity, null);
    assert.match(p.reason ?? "", /Verify the original source/);
  });
  it("feeds a length item, never an area item", () => {
    click("rect", [0, 0], [100, 60]);
    const id = ann("area")[0].id;
    const fence = S().addTakeoffItem({ name: "Boundary fence", kind: "length", wastePercent: 10 })!;
    const slab = S().addTakeoffItem({ name: "Slab", kind: "area" })!;
    assert.equal(S().assignTakeoffItem("perimeter", id, slab), false);
    assert.match(S().takeoffItemError ?? "", /cannot take a perimeter/);
    assert.equal(S().assignTakeoffItem("perimeter", id, fence), true);
    const totals = computeTakeoffTotals(S().job, rows());
    const t = totals.items.find((x) => x.item.id === fence)!;
    near(t.quantity, 160);
    near(t.orderQuantity!, 176, 1e-9);
  });
  it("keeps its takeoff line through a delete and an undo", () => {
    click("rect", [0, 0], [100, 60]);
    const id = ann("area")[0].id;
    const fence = S().addTakeoffItem({ name: "Boundary fence", kind: "length" })!;
    S().assignTakeoffItem("perimeter", id, fence);
    S().removeMarkup(id);
    S().undoTrace();
    assert.ok((S().job.takeoffAssignments ?? []).some((a) => a.entityType === "perimeter" && a.entityId === id));
  });
  it("an assignment is dropped when its area goes", () => {
    click("rect", [0, 0], [100, 60]);
    const id = ann("area")[0].id;
    const fence = S().addTakeoffItem({ name: "Boundary fence", kind: "length" })!;
    S().assignTakeoffItem("perimeter", id, fence);
    S().removeMarkup(id);
    const other = S().addTakeoffItem({ name: "Other", kind: "length" })!;
    click("rect", [0, 0], [50, 50]);
    S().assignTakeoffItem("perimeter", ann("area")[0].id, other);
    assert.equal((S().job.takeoffAssignments ?? []).filter((a) => a.entityId === id).length, 0);
  });
});

// -- regressions found by independent review -----------------------------------

describe("roof planes have no plan-length perimeter", () => {
  beforeEach(() => freshStore());
  const classify = (entityType: "room-area" | "roof-plane") => {
    const job = structuredClone(S().job);
    job.annotations = job.annotations!.map((a) => ({ ...a, measurement: { entityType, revision: 1, holes: [], roofSlope: null } }));
    useStudio.setState({ job });
  };
  it("a roof plane is refused with the reason, so a sloped edge is never counted flat", () => {
    click("rect", [0, 0], [100, 60]);
    classify("roof-plane");
    const p = listTakeoffMeasurements(S().job, { sourceReady: true }).find((r) => r.entityType === "perimeter")!;
    assert.equal(p.quantity, null);
    assert.match(p.reason ?? "", /edges slope/);
  });
  it("a room area keeps its perimeter", () => {
    click("rect", [0, 0], [100, 60]);
    classify("room-area");
    const p = listTakeoffMeasurements(S().job, { sourceReady: true }).find((r) => r.entityType === "perimeter")!;
    near(p.quantity!, 160);
  });
});

describe("a drawing in progress does not outlive its project", () => {
  beforeEach(() => freshStore());
  it("loading a project clears the tool and its pending points", () => {
    S().setTool("circle");
    S().addPoint({ x: 5, y: 5 });
    assert.equal(S().pending.length, 1);
    useStudio.setState({ persistenceHydrated: false });
    void S().hydratePersistence().catch(() => {});
    assert.equal(S().tool, "none");
    assert.deepEqual(S().pending, []);
  });
});

describe("shape keys leave the Draftsman view alone", () => {
  const base = { setPane: () => {}, setTool: () => {}, projectId: "shape-tool-test", toggleSnapping: () => {}, cycleAngleLock: () => {}, clearPending: () => {}, commitPending: () => {}, pendingLength: 0 };
  it("R, E, B and N do nothing where they mean something else, and work elsewhere", () => {
    for (const suppress of [true, false]) {
      const log: string[] = [];
      const actions: KeyboardShortcutActions = { ...base, setPane: (p) => log.push(`pane:${p}`), setTool: (t) => log.push(`tool:${t}`), suppressShapeKeys: suppress };
      let prevented = 0;
      for (const key of ["r", "E", "b", "N"]) handleStudioKeyDown({ key, preventDefault: () => { prevented += 1; } }, actions, []);
      assert.equal(log.length, suppress ? 0 : 8);
      assert.equal(prevented, suppress ? 0 : 4, "the key is left to the other handler");
    }
  });
  it("other keys still work while those are suppressed", () => {
    const log: string[] = [];
    const actions: KeyboardShortcutActions = { ...base, setTool: (t) => log.push(`tool:${t}`), suppressShapeKeys: true };
    handleStudioKeyDown({ key: "k", preventDefault: () => {} }, actions, []);
    assert.deepEqual(log, ["tool:marker"]);
  });
});

describe("keys", () => {
  it("R, E, B and N pick the shape tools on the measure pane", () => {
    const seen: string[] = [];
    const actions: KeyboardShortcutActions = {
      setPane: (p) => seen.push(`pane:${p}`), setTool: (t) => seen.push(`tool:${t}`), toggleSnapping: () => {},
      projectId: "shape-tool-test",
      cycleAngleLock: () => {}, clearPending: () => {}, commitPending: () => {}, pendingLength: 0,
    };
    for (const key of ["r", "E", "b", "N"]) handleStudioKeyDown({ key, preventDefault: () => {} }, actions, []);
    assert.deepEqual(seen, ["pane:measure", "tool:rect", "pane:measure", "tool:circle", "pane:measure", "tool:arc", "pane:measure", "tool:angle"]);
  });
});
