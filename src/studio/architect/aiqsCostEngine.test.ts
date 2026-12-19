import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject } from "./model.ts";
import { generateParametricTower } from "./parametricTower.ts";
import { autoSizeFailingStructuralMembers } from "./structuralSolver.ts";
import { compareAiqsCostPlans, runAiqsCostPlan } from "./aiqsCostEngine.ts";

test("EP-04: produces composite AIQS trade cost plan (concrete/formwork/rebar/facade/lifts/MEP) with live revision $ delta", () => {
  const base = emptyProject("ep04-qs");
  let seq = 1;
  const { project: tower } = generateParametricTower(
    base,
    { name: "QS Benchmark Tower", occupancy: "mixed-use", basementLevels: 2, podiumLevels: 3, towerLevels: 20, pierDiameterMm: 600, pierDepthMm: 6000 },
    () => `qs-${seq++}`,
  );

  const planBefore = runAiqsCostPlan(tower, { occupancy: "mixed-use" });
  assert.equal(planBefore.tradePackages.length, 5);
  assert.ok(planBefore.metrics.gfaM2 > 15000);
  assert.ok(planBefore.metrics.netToGrossPercent > 65 && planBefore.metrics.netToGrossPercent < 95);
  assert.ok(planBefore.metrics.totalConcreteM3 > 4000);
  assert.ok(planBefore.metrics.totalReinforcementTonnes > 500);
  assert.ok(planBefore.metrics.costPerM2GfaExGst > 2500 && planBefore.metrics.costPerM2GfaExGst < 9500, `realistic SE QLD $/m2 GFA, got $${planBefore.metrics.costPerM2GfaExGst}`);
  assert.ok(planBefore.tradePackages.every((pkg) => pkg.lines.every((l) => l.elementIds.length > 0)), "every cost line carries exact element ID traceability");

  // Run structural auto-sizing (upsizes undersized piers/columns) -> verify live $ delta captures exact concrete/rebar cost impact!
  const sized = autoSizeFailingStructuralMembers(tower, { occupancy: "mixed-use", windRegion: "B", soilProfile: "greywacke-rock" });
  const planAfter = runAiqsCostPlan(sized.project, { occupancy: "mixed-use" });
  const delta = compareAiqsCostPlans(planBefore, planAfter);
  assert.ok(delta.deltaExGstAud > 0, `upsizing piers/columns must produce positive $ delta, got ${delta.deltaExGstAud}`);
  assert.equal(delta.fromRevision, tower.revision);
  assert.equal(delta.toRevision, sized.project.revision);
});
