import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject } from "./model.ts";
import { generateParametricTower } from "./parametricTower.ts";
import { checkModel } from "./modelCheck.ts";
import { detectClashes } from "./clashCheck.ts";
import { projectToClashBoxes } from "./clashBoxes.ts";

test("EP-01: generates a 30-storey mixed-use high-rise (3 basements + 3 podium + 24 tower) with zero overlapping slabs, zero structural clashes, and full vertical cores", () => {
  const base = emptyProject("ep01-tower-30");
  let seq = 1;
  const { project, summary } = generateParametricTower(
    base,
    {
      name: "Broadbeach Enterprise Tower",
      occupancy: "mixed-use",
      basementLevels: 3,
      podiumLevels: 3,
      towerLevels: 24,
      baysX: 5,
      baysY: 4,
    },
    () => `ep01-${seq++}`,
  );

  assert.equal(summary.totalLevels, 30);
  assert.equal(summary.lowestBasementRLMm, -9600);
  assert.ok(summary.aboveGroundHeightMm > 90000);
  assert.equal(summary.gridAxesX.length, 6);
  assert.equal(summary.gridAxesY.length, 5);
  assert.equal(summary.elevatorCount, 4, "3 passenger + 1 NCC E3.4 firefighter emergency lift");
  assert.equal(summary.fireStairCores, 2);
  assert.equal(summary.fireStairFlights, 58, "2 remote cores x 29 storey transitions");
  assert.ok(summary.estimatedCarparkBays >= 60, `expected >= 60 AS 2890.1 carpark bays, got ${summary.estimatedCarparkBays}`);

  // Zero geometric defects, zero overlapping slabs/walls, and zero high-rise vertical-core issues
  const modelIssues = checkModel(project, { includeAdvisories: true });
  const severeCodes = modelIssues
    .map((i) => i.code)
    .filter((c) =>
      c === "overlapping-slabs" ||
      c === "duplicate-wall" ||
      c === "overlapping-walls" ||
      c.startsWith("high-rise-") ||
      c === "vertical-core-incomplete",
    );
  assert.deepEqual(severeCodes, [], `unexpected severe issues: ${severeCodes.join(", ")}`);

  // Zero hard clashes and zero false-positive inter-storey clearance clashes!
  const clashes = detectClashes(projectToClashBoxes(project), { hardToleranceMm: 1, clearanceMm: 100 });
  assert.equal(clashes.hardCount, 0, "zero hard structural clashes");
  assert.equal(clashes.clearanceCount, 0, "zero inter-storey false clearance clashes");
});
