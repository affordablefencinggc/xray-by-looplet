import assert from "node:assert/strict";
import test from "node:test";
import { calculateContainmentDraft, containmentPlanRouteBindingFromSource, containmentPlanRouteIssue } from "./containmentRoute.ts";
import { electricalContainmentPlanRoutes } from "./containmentPlanSource.ts";
import { createDefaultJob, createRunSpecification } from "../../domain.ts";
import { createTwoPointCalibrationCandidate, lockCalibration } from "../../calibration.ts";
import { calculateVoltageDropDraft } from "./voltageDrop.ts";

const operand = (value: number) => ({ value, sourceReference: "Synthetic containment plan, revision A" });
const segment = (segmentId: string, lengthM: number) => ({ segmentId, lengthM: operand(lengthM) });
const route = (routeId: string, circuitIds: string[], segments: Array<ReturnType<typeof segment>>, allowanceM?: number) => ({
  routeId, circuitIds, segments, ...(allowanceM === undefined ? {} : { allowanceM: operand(allowanceM) }),
});

test("a route totals its segments plus the supplied allowance", () => {
  const result = calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 12.5), segment("S2", 7.5)], 3)] });
  assert.equal(result.routes[0].segmentsM, 20);
  assert.equal(result.routes[0].allowanceM, 3);
  assert.equal(result.routes[0].lengthM, 23);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
});

test("no allowance means none is added", () => {
  const result = calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 10)])] });
  assert.equal(result.routes[0].allowanceM, 0);
  assert.equal(result.circuits[0].routeLengthM, 10);
});

test("order length rounds up to a whole metre, never down", () => {
  const result = calculateContainmentDraft({ routes: [route("R1", ["C1", "C2"], [segment("S1", 10.01)]), route("R2", ["C3"], [segment("S1", 10)])] });
  assert.equal(result.circuits.find((c) => c.circuitId === "C1")!.orderLengthM, 11);
  assert.equal(result.circuits.find((c) => c.circuitId === "C3")!.orderLengthM, 10);
});

test("a circuit on two routes sums them in series, one route listing two circuits gives each the full length", () => {
  const result = calculateContainmentDraft({ routes: [route("R1", ["C1", "C2"], [segment("S1", 10)]), route("R2", ["C1"], [segment("S1", 5)], 1)] });
  const c1 = result.circuits.find((c) => c.circuitId === "C1")!;
  assert.equal(c1.routeLengthM, 16);
  assert.deepEqual(c1.routeIds, ["R1", "R2"]);
  assert.equal(result.circuits.find((c) => c.circuitId === "C2")!.routeLengthM, 10);
});

test("the route length feeds the voltage-drop check unchanged", () => {
  const { circuits } = calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 50)])] });
  const drop = calculateVoltageDropDraft({ runs: [{
    circuitId: "C1",
    nominalVoltageV: operand(230),
    loadCurrentA: operand(20),
    routeLengthM: operand(circuits[0].routeLengthM),
    cableMvPerAmpM: operand(4),
    maxDropPercent: operand(5),
  }] });
  assert.equal(drop.runs[0].dropV, 4);
});

test("duplicate ids, empty routes, non-positive lengths and extra keys are rejected, input unchanged", () => {
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 1)]), route("R1", ["C2"], [segment("S1", 1)])] }));
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 1), segment("S1", 2)])] }));
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", ["C1", "C1"], [segment("S1", 1)])] }));
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", [], [segment("S1", 1)])] }));
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", ["C1"], [])] }));
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 0)])] }));
  assert.throws(() => calculateContainmentDraft({ routes: [route("R1", ["C1"], [segment("S1", 1)])], extra: true }));
  const input = { routes: [route("R1", ["C1"], [segment("S1", 3)], 1)] };
  const snapshot = JSON.stringify(input);
  calculateContainmentDraft(input);
  assert.equal(JSON.stringify(input), snapshot);
});


const routeBinding = (over = {}) => ({
  entityId: "RUN-1", revision: 3, sheet: 0, documentId: "DOC-1", sourceSha256: "a".repeat(64),
  calibrationId: "cal:0:manual:1:CAL-1", calibrationFingerprint: "b".repeat(64), points: [{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 6, y: 4 }], ...over,
});

const livePlanRoutes = (over = {}) => ({
  sheet: 0, unavailableReason: null, routes: [{ ...routeBinding(), label: "Feeder route", sourceName: "Synthetic plan",
    available: true, unavailableReason: null, segmentLengthsM: [5, 3], ...over }],
});

test("a live calibrated plan route supplies its current segment lengths, fill and typed clearance findings", () => {
  const input = { routes: [{ routeId: "R1", circuitIds: ["C1"], segments: [], allowanceM: operand(2), planBinding: routeBinding(),
    usableAreaMm2: operand(100), maximumFillPercent: { value: 20, sourceReference: "Synthetic project note 4" },
    clearances: [{ clearanceId: "CL1", label: "Lighting tray", measuredMm: { value: 12, sourceReference: "Synthetic plan dimension A" }, requiredMm: { value: 15, sourceReference: "Synthetic project note B" } }] }],
    cableTable: { tableId: "T-1", revision: "rev C", sourceReference: "Synthetic cable table p 8", cables: [
      { cableId: "TYPE-A", circuitId: "C1", count: 2, diameterMm: operand(4) },
    ] },
  };
  const result = calculateContainmentDraft(input, { planRoutes: livePlanRoutes(), circuitIds: ["C1"] });
  assert.deepEqual(result.routes[0].segmentLengthsM, [5, 3]);
  assert.equal(result.routes[0].segmentsM, 8);
  assert.equal(result.routes[0].lengthM, 10);
  assert.equal(result.routes[0].fill!.cableAreaMm2, 2 * Math.PI * 4);
  assert.equal(result.routes[0].fill!.withinMaximum, false);
  assert.equal(result.routes[0].clearanceFindings[0].status, "below-required");
});

test("a changed or uncalibrated plan route is refused instead of reusing its saved length", () => {
  const input = { routes: [{ routeId: "R1", circuitIds: ["C1"], segments: [], planBinding: routeBinding(),
    usableAreaMm2: operand(100), maximumFillPercent: { value: 40, sourceReference: "Synthetic note" }, clearances: [] }],
    cableTable: { tableId: "T-1", revision: "A", sourceReference: "Synthetic table", cables: [{ cableId: "TYPE-A", circuitId: "C1", count: 1, diameterMm: operand(4) }] },
  };
  const changed = livePlanRoutes({ revision: 4, segmentLengthsM: [50, 30] });
  assert.throws(() => calculateContainmentDraft(input, { planRoutes: changed, circuitIds: ["C1"] }), /no longer matches current plan geometry/i);
  const uncalibrated = livePlanRoutes({ available: false, unavailableReason: "Set the scale first: Run and other measuring tools need a locked scale for this sheet.", segmentLengthsM: null });
  assert.throws(() => calculateContainmentDraft(input, { planRoutes: uncalibrated, circuitIds: ["C1"] }), /Set the scale first/);
});

test("a plan route rejects circuit ids that are absent from the electrical schedule", () => {
  const input = { routes: [{ routeId: "R1", circuitIds: ["C9"], segments: [], planBinding: routeBinding(),
    usableAreaMm2: operand(100), maximumFillPercent: { value: 40, sourceReference: "Synthetic note" }, clearances: [] }],
    cableTable: { tableId: "T-1", revision: "A", sourceReference: "Synthetic table", cables: [{ cableId: "TYPE-A", circuitId: "C9", count: 1, diameterMm: operand(4) }] },
  };
  assert.throws(() => calculateContainmentDraft(input, { planRoutes: livePlanRoutes(), circuitIds: ["C1"] }), /C9 is not listed in the electrical circuit records/);
});


test("plan route sources remeasure current source-bound points and refuse an unlocked scale", () => {
  const job = createDefaultJob("2026-10-26T00:00:00.000Z");
  job.documents = [{ id: "DOC-1", name: "Synthetic plan", kind: "svg", importedAt: job.createdAt, pageCount: 1, sha256: "a".repeat(64), source: "web" }];
  job.activeDocumentId = "DOC-1";
  const candidate = createTwoPointCalibrationCandidate({
    id: "SCALE-1", source: "manual", points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], distance: { value: 10, unit: "m" },
    transform: job.calibrations[0].transform, confidence: 1,
    provenance: { method: "two-point", evidence: "Synthetic stated plan dimension", documentId: "DOC-1", sourceSha256: "a".repeat(64) },
  });
  job.calibrations = [lockCalibration({ ...job.calibrations[0], coordinateSpace: "source-page-v1", candidates: [candidate] })];
  job.runs = [{ id: "RUN-1", revision: 2, sourceRef: { documentId: "DOC-1", sourceSha256: "a".repeat(64) }, sheet: 0, label: "Feeder route",
    points: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 40 }], lengthM: 7, grossLengthM: 7, gateDeductionM: 0, netLengthM: 7,
    specification: createRunSpecification(), photoIds: [], review: { status: "needs-review", decidedBy: "", decidedAt: null, note: "" } }];
  const live = electricalContainmentPlanRoutes(job, 0, true);
  assert.equal(live.routes[0].available, true);
  assert.deepEqual(live.routes[0].segmentLengthsM, [3, 4]);
  assert.equal(live.routes[0].calibrationId, "cal:0:manual:0.1:SCALE-1");
  const bound = containmentPlanRouteBindingFromSource(live.routes[0]);
  job.calibrations[0].transform.e = 12;
  const recalibrated = electricalContainmentPlanRoutes(job, 0, true);
  assert.equal(recalibrated.routes[0].available, true, "the revised transform remains internally measured");
  assert.match(containmentPlanRouteIssue(bound, recalibrated) ?? "", /no longer matches current plan geometry or calibration/i);

  job.calibrations[0].locked = false;
  const unlocked = electricalContainmentPlanRoutes(job, 0, true);
  assert.equal(unlocked.routes[0].available, false);
  assert.match(unlocked.unavailableReason ?? "", /^Set the scale first:/);
  assert.equal(unlocked.routes[0].segmentLengthsM, null);
});
