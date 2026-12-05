import test from "node:test";
import assert from "node:assert/strict";
import { detectClashes, type ClashBoxElement } from "./clashCheck.ts";

test("Q-06: detects known hard clash and clearance clash without duplicates", () => {
  const elements: ClashBoxElement[] = [
    { id: "beam-1", label: "Beam B1", category: "structural", minX: 0, maxX: 4000, minY: 0, maxY: 200, minZ: 2400, maxZ: 2700 },
    // Hard clash with beam-1: overlaps by 100mm in X, 200mm in Y, 150mm in Z -> penetration = 100mm
    { id: "duct-1", label: "Supply Duct D1", category: "hvac", minX: 1900, maxX: 2000, minY: -50, maxY: 250, minZ: 2550, maxZ: 2800 },
    // Clearance clash with beam-1: separated by 40mm in Z (< 100mm required)
    { id: "pipe-1", label: "Chilled Pipe P1", category: "plumbing", minX: 500, maxX: 600, minY: 50, maxY: 150, minZ: 2260, maxZ: 2360 },
    // Clean element well clear (500mm away)
    { id: "tray-1", label: "Cable Tray T1", category: "electrical", minX: 5000, maxX: 6000, minY: 0, maxY: 300, minZ: 2400, maxZ: 2500 },
  ];

  const report = detectClashes(elements, { hardToleranceMm: 1, clearanceMm: 100 });
  assert.equal(report.checkedElements, 4);
  assert.equal(report.hardCount, 1);
  assert.equal(report.clearanceCount, 1);
  assert.equal(report.findings.length, 2);

  assert.equal(report.findings[0].kind, "hard");
  assert.equal(report.findings[0].pairKey, "beam-1::duct-1");
  assert.equal(report.findings[0].penetrationMm, 100);

  assert.equal(report.findings[1].kind, "clearance");
  assert.equal(report.findings[1].pairKey, "beam-1::pipe-1");
  assert.equal(report.findings[1].clearanceGapMm, 40);
});

test("Q-06: deduplicates repeated element ids and excludes hosted/connected pairs", () => {
  const elements: ClashBoxElement[] = [
    { id: "wall-1", label: "Wall 1", category: "wall", minX: 0, maxX: 3000, minY: 0, maxY: 150, minZ: 0, maxZ: 2700, connectedIds: ["wall-2"] },
    { id: "wall-2", label: "Wall 2", category: "wall", minX: 2850, maxX: 3000, minY: 0, maxY: 3000, minZ: 0, maxZ: 2700, connectedIds: ["wall-1"] },
    { id: "door-1", label: "Door 1", category: "opening", minX: 1000, maxX: 1900, minY: 0, maxY: 150, minZ: 0, maxZ: 2100, hostId: "wall-1" },
    // Duplicate entry of duct-1 should not produce duplicate findings
    { id: "duct-1", label: "Duct 1", category: "hvac", minX: 400, maxX: 700, minY: -50, maxY: 200, minZ: 2200, maxZ: 2500 },
    { id: "duct-1", label: "Duct 1", category: "hvac", minX: 400, maxX: 700, minY: -50, maxY: 200, minZ: 2200, maxZ: 2500 },
  ];

  const report = detectClashes(elements, { hardToleranceMm: 1, clearanceMm: 50 });
  // Only duct-1 vs wall-1 (once, never duplicated; wall-1/wall-2 connected and door-1/wall-1 hosted are excluded)
  assert.equal(report.hardCount, 1);
  assert.equal(report.clearanceCount, 0);
  assert.equal(report.findings.length, 1);
  assert.equal(report.findings[0].pairKey, "duct-1::wall-1");
});

test("Q-06: rejects negative tolerances and NaN", () => {
  assert.throws(() => detectClashes([], { hardToleranceMm: -1 }), /non-negative/);
  assert.throws(() => detectClashes([], { clearanceMm: Number.NaN }), /non-negative/);
});
