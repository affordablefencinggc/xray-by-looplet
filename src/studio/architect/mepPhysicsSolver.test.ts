import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject } from "./model.ts";
import { generateParametricTower } from "./parametricTower.ts";
import { runMepPhysicsSizing, verticalRisersToStudyRoutes } from "./mepPhysicsSolver.ts";

test("EP-03b: sizes HVAC, gravity-fall plumbing, fire pump/tank, electrical MSB/generator, and 4 continuous vertical risers across a 30-storey tower", () => {
  const base = emptyProject("ep03-mep");
  let seq = 1;
  const { project } = generateParametricTower(
    base,
    { name: "MEP Physics Tower", occupancy: "office", basementLevels: 2, podiumLevels: 3, towerLevels: 25 },
    () => `mep-${seq++}`,
  );

  const report = runMepPhysicsSizing(project, { occupancy: "office", rainfallIntensityMmHr: 240, gravityFallRatio: 60 });
  assert.equal(report.summary.overallStatus, "PASS", `unexpected MEP issues: ${report.issues.join("; ")}`);
  assert.equal(report.floors.length, 30);
  assert.ok(report.summary.chillerPlantKwWithN1 > 1500, `expected >1500 kW chiller plant, got ${report.summary.chillerPlantKwWithN1}`);
  assert.ok(report.summary.firePumpHeadKpa > 1200, `30-storey fire pump head should exceed 1200 kPa, got ${report.summary.firePumpHeadKpa}`);
  assert.ok(report.summary.mainSwitchboardAmps >= 1500);
  assert.equal(report.summary.gravityFallFailures, 0);
  assert.equal(report.risers.length, 4);

  const routes = verticalRisersToStudyRoutes(report.risers);
  assert.equal(routes.length, 4);
  assert.ok(routes.every((r) => r.lengthMm > 90000), "every vertical riser spans > 90 m from basement to roof");

  // Deliberately remove downpipes -> stormwater catchment solver must catch it!
  const noDp = structuredClone(project);
  noDp.servicePoints = (noDp.servicePoints ?? []).filter((sp) => sp.type !== "downpipe");
  const bad = runMepPhysicsSizing(noDp, { occupancy: "office" });
  assert.equal(bad.summary.stormwaterStatus, "FAIL");
  assert.equal(bad.summary.overallStatus, "FAIL");
});
