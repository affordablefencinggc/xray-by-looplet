import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject } from "./model.ts";
import { generateParametricTower } from "./parametricTower.ts";
import {
  buildEngineeringOverlayData,
  dcrTone,
  formatAudCompact,
} from "./engineeringOverlay.ts";

test("dcrTone classifies safe (<0.70), warn (0.70..0.95), and fail (>0.95) deterministically", () => {
  assert.equal(dcrTone(0.42).band, "safe");
  assert.equal(dcrTone(0.42).color, "#15803d");
  assert.equal(dcrTone(0.84).band, "warn");
  assert.equal(dcrTone(0.84).color, "#d97706");
  assert.equal(dcrTone(1.12).band, "fail");
  assert.equal(dcrTone(1.12).color, "#dc2626");
  assert.equal(dcrTone(0.6, "FAIL").band, "fail");
  assert.equal(formatAudCompact(53_045_535), "AUD $53.05M");
  assert.equal(formatAudCompact(482_100), "AUD $482K");
  assert.equal(formatAudCompact(0), "AUD $0");
});

test("buildEngineeringOverlayData builds 3D/2D DCR heat-map colors and 2D Dijkstra egress polylines across all storeys", () => {
  const { project } = generateParametricTower(emptyProject("ep08-overlay-test"), {
    name: "Pacifica 25 Overlay Tower",
    occupancy: "office",
    basementLevels: 2,
    podiumLevels: 2,
    towerLevels: 12,
    baysX: 5,
    baysY: 4,
    gridBayXMm: 7500,
    gridBayYMm: 7500,
    passengerLifts: 3,
    includePiers: true,
  });

  const data = buildEngineeringOverlayData(project, {
    occupancy: "office",
    windRegion: "B",
    terrainCategory: "TC3",
    soilProfile: "greywacke-rock",
  });

  // Every column, beam and bored pier has a live DCR color entry
  const expectedTotal =
    (project.columns?.length ?? 0) +
    (project.beams?.length ?? 0) +
    (project.footings?.length ?? 0);
  assert.equal(data.dcrColorById.size, expectedTotal);
  assert.equal(data.counts.total, expectedTotal);
  assert.equal(data.counts.safe + data.counts.warn + data.counts.fail, expectedTotal);
  assert.ok(data.membersSorted[0]!.dcr >= data.membersSorted[data.membersSorted.length - 1]!.dcr, "Members must be sorted worst DCR first");

  // Every floor has a real multi-vertex 2D Dijkstra egress polyline starting at worstPointMm
  assert.equal(data.egressByLevelId.size, project.levels.length);
  for (const lv of project.levels) {
    const fl = data.egressByLevelId.get(lv.id);
    assert.ok(fl, `Missing egress result for ${lv.name}`);
    assert.ok(fl.worstPathMm.length >= 2, `Expected 2D Dijkstra polyline >= 2 vertices for ${lv.name}, got ${fl.worstPathMm.length}`);
    assert.deepEqual(fl.worstPathMm[0], fl.worstPointMm, `Polyline must start at worstPointMm on ${lv.name}`);
  }
});
