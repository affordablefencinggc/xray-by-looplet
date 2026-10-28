import test from "node:test";
import assert from "node:assert/strict";
import { calculateHvacSchedules, createHvacPackage, hvacPackageCsv, hvacPackagePdf, verifyHvacPackage } from "./hvacSchedules.ts";
import { hvacNetworkSchema, type HvacNetwork } from "./hvacNetwork.ts";
import { HVAC_ESTIMATE_LABEL } from "./hvacPolicy.ts";

const fixture = (): HvacNetwork => ({ reference: "Synthetic arithmetic, not design values", evidence: "sample", occupancy: "residential", beams: [],
  nodes: [{ id: "A", kind: "equipment", zone: "Plant", x: 0, y: 0, z: 0, designAirflowLs: null, equipmentTag: "" },
    { id: "B", kind: "diffuser", zone: "East", x: 5, y: 0, z: 0, designAirflowLs: null, equipmentTag: "" }],
  edges: [{ id: "AB", from: "A", to: "B", shape: "rectangular", widthM: .2, heightM: .1, insulationM: 0, availablePlenumM: null,
    airflowLs: 140, pressureAllowancePaPerM: 1.5, fluidDensityKgM3: 1.2, darcyFrictionFactor: .02, pressureSourceReference: "Synthetic fluid and Darcy f" }] });
const near = (actual: number | null, expected: number) => assert.ok(actual !== null && Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
const pressure = (n: HvacNetwork) => calculateHvacSchedules(n).pressureLoss;
const fitting = (): HvacNetwork => {
  const n = fixture(); n.nodes[1].kind = "elbow"; n.nodes[1].fitting = { reference: "Synthetic bend", radiusM: 1, lengthM: null };
  n.nodes[1].lossPaths = [{ inletEdgeId: "AB", outletEdgeId: "BC", velocityEdgeId: "AB", coefficientK: .5, reference: "Synthetic K based on upstream velocity" }];
  n.nodes.push({ ...n.nodes[0], id: "C", kind: "diffuser", x: 5, z: 5 }); n.edges.push({ ...n.edges[0], id: "BC", from: "B", to: "C" }); return n;
};
test("Darcy estimate converts L/s, uses rectangular hydraulic diameter and keeps entered allowance separate", () => {
  const result = calculateHvacSchedules(fixture()), r = result.pressureLoss.straight[0];
  near(r.velocityMs, 7); near(r.hydraulicDiameterM, .13333333333333333); near(r.lossPa, 22.05);
  assert.deepEqual(r.reasons, []); assert.equal(result.airflow[0].pressureAllowancePa, 7.5); assert.equal(result.estimateLabel, HVAC_ESTIMATE_LABEL);
});
test("round duct uses diameter and pipe uses inside diameter and liquid flow", () => {
  const n = fixture(); Object.assign(n.edges[0], { shape: "round", widthM: .4, airflowLs: Math.PI * .4 ** 2 / 4 * 7 * 1000 }); near(pressure(n).straight[0].lossPa, 7.35);
  n.nodes[0].kind = "pump"; n.nodes[1].kind = "pipe-terminal";
  Object.assign(n.edges[0], { service: "pipe", widthM: .12, innerDiameterM: .1, pipeFlowLs: 2, fluidDensityKgM3: 1000, darcyFrictionFactor: .03 });
  const r = pressure(n).straight[0]; near(r.hydraulicDiameterM, .1); near(r.lossPa, .03 * 5 / .1 * 1000 * (.002 / (Math.PI * .1 ** 2 / 4)) ** 2 / 2);
  n.edges[0].innerDiameterM = null; assert.equal(pressure(n).straight[0].lossPa, null);
});
test("missing pressure operands stay unknown; a Pa/m allowance never supplies a friction factor", () => {
  for (const field of ["fluidDensityKgM3", "darcyFrictionFactor", "airflowLs", "pressureSourceReference"] as const) {
    const n = fixture(); Object.assign(n.edges[0], { [field]: field === "pressureSourceReference" ? "" : null });
    const r = pressure(n).straight[0]; assert.equal(r.lossPa, null); assert.ok(r.reasons.length);
  }
});
test("fitting K uses its selected velocity basis and straight losses exclude fitting cutbacks", () => {
  const n = fitting(), result = pressure(n); near(result.straight[0].straightLengthM, 4); near(result.straight[0].lossPa, 17.64); near(result.fittings[0].lossPa, 14.7);
  n.edges[1].airflowLs = 70; n.nodes[1].lossPaths![0].velocityEdgeId = "BC"; near(pressure(n).fittings[0].lossPa, 3.675);
  n.nodes[1].lossPaths![0].coefficientK = 0; near(pressure(n).fittings[0].lossPa, 0);
  assert.ok(!("totalLossPa" in result), "Parallel branches must not be summed as a series circuit");
});
test("bad paths, duplicate IDs, missing K/source and unreviewable fitting geometry never imply zero loss", () => {
  for (const mutate of [
    (n: HvacNetwork) => { n.nodes[1].lossPaths = []; },
    (n: HvacNetwork) => { n.nodes[1].lossPaths![0].coefficientK = null; },
    (n: HvacNetwork) => { n.nodes[1].lossPaths![0].reference = ""; },
    (n: HvacNetwork) => { n.nodes[1].lossPaths![0].velocityEdgeId = "missing"; },
    (n: HvacNetwork) => { n.nodes[1].lossPaths![0].inletEdgeId = "BC"; },
    (n: HvacNetwork) => { n.nodes[1].lossPaths!.push(structuredClone(n.nodes[1].lossPaths![0])); },
    (n: HvacNetwork) => { n.edges.push(structuredClone(n.edges[0])); },
    (n: HvacNetwork) => { n.nodes[1].fitting!.radiusM = null; },
    (n: HvacNetwork) => { n.edges[0].fluidDensityKgM3 = null; },
  ]) { const n = fitting(); mutate(n); const r = pressure(n).fittings[0]; assert.equal(r.lossPa, null); assert.ok(r.reasons.length); }
});
test("invalid coefficients are rejected and overflow is withheld", () => {
  for (const field of ["fluidDensityKgM3", "darcyFrictionFactor"] as const) for (const value of [0, -1, NaN, Infinity]) {
    const n = fixture(); n.edges[0][field] = value; assert.throws(() => hvacNetworkSchema.parse(n));
  }
  const n = fitting(); n.nodes[1].lossPaths![0].coefficientK = -1; assert.throws(() => hvacNetworkSchema.parse(n));
  const huge = fixture(); huge.edges[0].widthM = Number.MIN_VALUE; assert.equal(pressure(huge).straight[0].lossPa, null);
});
test("pressure inputs, results, labels and sources survive the sealed exports and tampering fails", async () => {
  const pack = await createHvacPackage(fitting(), "pressure-proof", null); await verifyHvacPackage(pack);
  const csv = await hvacPackageCsv(pack); for (const text of [HVAC_ESTIMATE_LABEL, "Darcy f", "Fitting pressure loss estimate", "Synthetic K based on upstream velocity", "Velocity basis run"]) assert.ok(csv.includes(text), text);
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await getDocument({ data: await hvacPackagePdf(pack), useSystemFonts: true }).promise; let text = "";
  for (let page = 1; page <= document.numPages; page++) text += (await (await document.getPage(page)).getTextContent()).items.map(item => "str" in item ? item.str : "").join(" ");
  for (const expected of ["Estimate - not engineering sign-off", "14.700 Pa", "17.640 Pa", "declared Darcy", "velocity basis AB"]) assert.ok(text.includes(expected), expected);
  const tampered = structuredClone(pack); tampered.content.network.nodes[1].lossPaths![0].coefficientK = 1; await assert.rejects(verifyHvacPackage(tampered));
});

// H-03: the computed velocity and straight-run loss of each run against a checked design
// calculation's own figures, within the tolerance the designer states.
const checkedRun = (over: Record<string, unknown>) => { const n = fixture(); Object.assign(n.edges[0], { checkedTolerancePercent: 1, checkedReference: "QA synthetic checked calculation, sheet 2", ...over }); return n; };
test("a run whose computed figures agree with the checked calculation matches", () => {
  const checks = pressure(checkedRun({ checkedVelocityMs: 7, checkedLossPa: 22.05 })).designChecks;
  assert.equal(checks.length, 1);
  const c = checks[0];
  assert.equal(c.id, "AB"); assert.equal(c.status, "matches"); assert.equal(c.reference, "QA synthetic checked calculation, sheet 2");
  assert.equal(c.velocity.status, "matches"); near(c.velocity.computed, 7); assert.equal(c.velocity.checked, 7);
  assert.equal(c.loss.status, "matches"); near(c.loss.computed, 22.05); assert.equal(c.loss.checked, 22.05);
  assert.deepEqual(pressure(checkedRun({ checkedVelocityMs: 7, checkedLossPa: 22.05 })).designCheckIssues, []);
});
test("a run that differs from the checked calculation by more than the tolerance is reported with the difference", () => {
  const result = pressure(checkedRun({ checkedLossPa: 20 }));
  const c = result.designChecks[0];
  assert.equal(c.status, "differs"); assert.equal(c.loss.status, "differs"); near(c.loss.differencePercent, 10.25);
  assert.equal(c.velocity.status, "not-checked");
  assert.equal(result.designCheckIssues.length, 1);
  assert.equal(result.designCheckIssues[0].code, "differs-from-checked-calculation"); assert.equal(result.designCheckIssues[0].target, "AB");
  assert.match(result.designCheckIssues[0].message, /computed straight-run loss 22\.05 Pa differs from the checked 20 Pa by 10\.25%, outside the 1% tolerance/);
  // A difference equal to the tolerance is within it: 22.05 against 22.05 / 1.01 is not exact in binary, so use 2.05 / 20 = 10.25%.
  assert.equal(pressure(checkedRun({ checkedLossPa: 20, checkedTolerancePercent: 10.25 })).designChecks[0].loss.status, "matches");
});
test("a computed figure that is unknown, or a check with no tolerance or reference, is not comparable, never a match", () => {
  const unknownLoss = checkedRun({ checkedVelocityMs: 7, checkedLossPa: 22.05 }); unknownLoss.edges[0].darcyFrictionFactor = null;
  const c = pressure(unknownLoss).designChecks[0];
  assert.equal(c.loss.status, "not-comparable"); assert.equal(c.velocity.status, "matches"); assert.equal(c.status, "incomplete");
  for (const over of [{ checkedTolerancePercent: null }, { checkedReference: "" }]) {
    const d = pressure(checkedRun({ checkedVelocityMs: 7, ...over })).designChecks[0];
    assert.equal(d.status, "incomplete"); assert.equal(d.velocity.status, "not-comparable");
    assert.match(d.reason!, /tolerance and the checked calculation's reference/);
  }
  assert.deepEqual(pressure(fixture()).designChecks, []);
});
test("the checked figures travel in the sealed package and its CSV, and tampering is refused", async () => {
  const p = await createHvacPackage(checkedRun({ checkedLossPa: 20 }), "project-test", null);
  const csv = await hvacPackageCsv(p);
  assert.ok(csv.includes('"Checked calculation","Figure","Computed","Checked","Difference %","Tolerance %","Result","Reference"'));
  const lossRow = csv.split(String.fromCharCode(13, 10)).find(line => line.startsWith('"AB","straight-run loss Pa",'));
  assert.ok(lossRow, "the CSV has the straight-run loss check row");
  assert.match(lossRow!, /^"AB","straight-run loss Pa","22\.0\d*","20","10\.2\d*","1","differs","QA synthetic checked calculation, sheet 2"$/);
  const copy = structuredClone(p); copy.content.network.edges[0].checkedLossPa = 22; await assert.rejects(verifyHvacPackage(copy));
});
