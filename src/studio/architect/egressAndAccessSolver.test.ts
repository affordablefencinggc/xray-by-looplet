import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject } from "./model.ts";
import { generateParametricTower } from "./parametricTower.ts";
import { runEgressAndAccessAudit } from "./egressAndAccessSolver.ts";

test("EP-03a: navigable-grid Dijkstra egress & AS 1428.1 audit passes on 30-storey parametric tower and catches narrow doors / missing fire exits", () => {
  const base = emptyProject("ep03-egress");
  let seq = 1;
  const { project } = generateParametricTower(
    base,
    { name: "Egress Audit Tower", occupancy: "office", basementLevels: 2, podiumLevels: 3, towerLevels: 25 },
    () => `eg-${seq++}`,
  );

  const report = runEgressAndAccessAudit(project, { occupancy: "office" });
  assert.equal(report.summary.floorsChecked, 30);
  assert.equal(report.summary.overallStatus, "PASS", `expected PASS, issues: ${JSON.stringify({ floors: report.floors.filter((f) => f.status === "FAIL").slice(0, 3), access: report.accessibilityFindings.slice(0, 3) })}`);
  assert.ok(report.summary.worstTravelDistanceM > 5 && report.summary.worstTravelDistanceM <= 36, `worst travel ${report.summary.worstTravelDistanceM} m should satisfy both 40 m NCC D1.4 and 36 m AS 2419`);

  // Now deliberately break compliance: narrow a door to 720 mm and remove all fire stairs -> solver must FAIL both!
  const broken = structuredClone(project);
  broken.openings[1]!.width = 720;
  broken.stairs = [];
  const badReport = runEgressAndAccessAudit(broken, { occupancy: "office" });
  assert.equal(badReport.summary.overallStatus, "FAIL");
  assert.ok(badReport.summary.floorsFailed >= 25);
  assert.ok(badReport.accessibilityFindings.some((f) => f.code === "door-clear-width"));
});

test("a storey with no exit reports no travel distance, not a made-up 999 m", () => {
  let seq = 1;
  const { project } = generateParametricTower(
    emptyProject("ep03-no-exit"),
    { name: "No Exit Tower", occupancy: "office", basementLevels: 0, podiumLevels: 1, towerLevels: 2 },
    () => `nx-${seq++}`,
  );
  project.stairs = [];

  const report = runEgressAndAccessAudit(project, { occupancy: "office" });
  const noExit = report.floors.filter((f) => f.exitCount === 0);
  assert.equal(noExit.length, 2, "the two tower floors have no stair and no outside door");
  for (const f of noExit) {
    assert.equal(Number.isFinite(f.maxTravelDistanceM), false, `${f.levelName}: nothing was measured, got ${f.maxTravelDistanceM} m`);
    assert.doesNotMatch(f.issues.join(" "), /999|Infinity|path-of-travel/);
    assert.match(f.issues.join(" "), /No fire-isolated escape stair or egress door/);
    assert.equal(f.status, "FAIL");
    assert.ok(f.worstPathMm.length < 2, "no path, so the plan overlay draws no travel label");
  }
  assert.equal(Number.isFinite(report.summary.worstTravelDistanceM), false);
  assert.equal(report.summary.worstTravelLevel, noExit[0]!.levelName);
});
