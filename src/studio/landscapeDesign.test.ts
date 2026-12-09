import test from "node:test";
import assert from "node:assert/strict";
import {
  auditPlaygroundClearances,
  buildLandscapeHandoverPackage,
  calculateGridCutFill,
  calculateHabitatSchedule,
  calculateHardscapePaving,
  calculatePlantingSchedule,
  calculateRetainingWallQuantities,
  evaluateAccessiblePathSegment,
  evaluateGradingAndCatchment,
  evaluateIrrigationNetwork,
  evaluateSiteSetbacks,
  evaluateTreeProtectionZone,
  reconcileStreetFurnitureSchedule,
  sizeSedimentAndWsud,
} from "./landscapeDesign.ts";

test("L-01: evaluates buildable zone, setback encroachments, out-of-lot footprints, and design+issue sheet visibility", () => {
  const clear = evaluateSiteSetbacks(
    { widthM: 18, depthM: 32 },
    { frontM: 6, rearM: 4, leftM: 2, rightM: 2 },
    { minX: 2.5, maxX: 15.5, minY: 6.5, maxY: 27.5 },
  );
  assert.equal(clear.withinSetbacks, true);
  assert.equal(clear.outOfLot, false);
  assert.equal(clear.buildableZone.widthM, 14);
  assert.equal(clear.buildableZone.depthM, 22);
  assert.equal(clear.buildableZone.areaM2, 308);
  assert.equal(clear.designSheetVisible, true);
  assert.equal(clear.issueSheetVisible, true);

  const encroaching = evaluateSiteSetbacks(
    { widthM: 18, depthM: 32 },
    { frontM: 6, rearM: 4, leftM: 2, rightM: 2 },
    { minX: -0.5, maxX: 17.0, minY: 5.0, maxY: 33.0 },
  );
  assert.equal(encroaching.withinSetbacks, false);
  assert.equal(encroaching.outOfLot, true);
  assert.equal(encroaching.outOfLotEdges.left, 0.5);
  assert.equal(encroaching.outOfLotEdges.rear, 1.0);
  assert.equal(encroaching.encroachments.left, 2.5);
  assert.equal(encroaching.encroachments.right, 1.0);
  assert.equal(encroaching.encroachments.front, 1.0);
  assert.equal(encroaching.encroachments.rear, 5.0);

  // Zero setbacks still flags out-of-lot footprints
  const zeroSetbackOutOfLot = evaluateSiteSetbacks(
    { widthM: 10, depthM: 10 },
    { frontM: 0, rearM: 0, leftM: 0, rightM: 0 },
    { minX: 0, maxX: 10.2, minY: 0, maxY: 10 },
  );
  assert.equal(zeroSetbackOutOfLot.outOfLot, true);
  assert.equal(zeroSetbackOutOfLot.withinSetbacks, false);

  assert.throws(
    () =>
      evaluateSiteSetbacks(
        { widthM: 10, depthM: 20 },
        { frontM: 5, rearM: 5, leftM: 6, rightM: 4 },
        { minX: 1, maxX: 5, minY: 6, maxY: 10 },
      ),
    /strictly less than lot\.widthM/i,
  );
});

test("L-02: evaluates grading slope, ponding risk, and Rational Method peak runoff", () => {
  const ok = evaluateGradingAndCatchment({
    highPointM: 12.6,
    lowPointM: 12.0,
    runM: 20,
    minSlopePct: 1.5,
    catchmentAreaM2: 600,
    runoffCoeff: 0.75,
    intensityMmHr: 60,
  });
  assert.ok(Math.abs(ok.slopePct - 3.0) < 1e-9);
  assert.equal(ok.pondingRisk, false);
  // Q = 0.75 * 60 * 600 / 3600 = 7.5 L/s
  assert.ok(Math.abs(ok.peakRunoffLps - 7.5) < 1e-9);

  const flat = evaluateGradingAndCatchment({
    highPointM: 10.1,
    lowPointM: 10.0,
    runM: 20,
    minSlopePct: 1.5,
    catchmentAreaM2: 600,
    runoffCoeff: 0.75,
    intensityMmHr: 60,
  });
  assert.ok(Math.abs(flat.slopePct - 0.5) < 1e-9);
  assert.equal(flat.pondingRisk, true);

  assert.throws(
    () =>
      evaluateGradingAndCatchment({
        highPointM: 10,
        lowPointM: 9,
        runM: 10,
        minSlopePct: 1,
        catchmentAreaM2: 100,
        runoffCoeff: 1.2,
        intensityMmHr: 50,
      }),
    /runoffCoeff/i,
  );
});

test("L-03: reconciles cut/fill volumes with relative tolerance and rejects jagged grids", () => {
  const existing = [
    [10.0, 10.2, 10.4],
    [9.8, 10.0, 10.1],
  ];
  const proposed = [
    [10.5, 10.0, 10.1],
    [10.0, 10.0, 9.9],
  ];
  // dz: [+0.5, -0.2, -0.3; +0.2, 0.0, -0.2] * 25 m2
  // fill = 0.7 * 25 = 17.5 m3, cut = 0.7 * 25 = 17.5 m3, net = 0
  const res = calculateGridCutFill(existing, proposed, 25, 1.25);
  assert.ok(Math.abs(res.fillVolumeM3 - 17.5) < 1e-9);
  assert.ok(Math.abs(res.cutVolumeM3 - 17.5) < 1e-9);
  assert.ok(Math.abs(res.netVolumeCheckM3) < 1e-9);
  assert.ok(Math.abs(res.bulkedCutHaulM3 - 21.875) < 1e-9);
  assert.equal(res.fillCellCount, 2);
  assert.equal(res.cutCellCount, 3);
  assert.equal(res.balancedCellCount, 1);

  // Large-elevation grid exercises relative tolerance cleanly
  const largeExisting = [[1000000.0, 1000000.5]];
  const largeProposed = [[1000002.0, 999999.5]];
  const largeRes = calculateGridCutFill(largeExisting, largeProposed, 1000, 1.2);
  assert.ok(Math.abs(largeRes.fillVolumeM3 - 2000) < 1e-6);
  assert.ok(Math.abs(largeRes.cutVolumeM3 - 1000) < 1e-6);

  assert.throws(
    () =>
      calculateGridCutFill(
        [
          [10, 10],
          [10],
        ],
        [
          [10, 10],
          [10, 10],
        ],
        25,
      ),
    /jagged/i,
  );
  assert.throws(
    () =>
      calculateGridCutFill(
        [
          [10, 10],
          [10, 10],
        ],
        [
          [10, 10],
          [10, 10, 10],
        ],
        25,
      ),
    /jagged/i,
  );
});

test("L-04: reconciles square/triangular planting schedules and rejects conflicting species metadata", () => {
  const sq = calculatePlantingSchedule([
    {
      zoneId: "Z-1",
      areaM2: 25,
      speciesCode: "LOM-01",
      botanicalName: "Lomandra longifolia",
      spacingM: 0.5,
      layout: "square",
      matureHeightM: 0.6,
      stockSize: "140mm",
    },
    {
      zoneId: "Z-2",
      areaM2: 10,
      speciesCode: "LOM-01",
      botanicalName: "Lomandra longifolia",
      spacingM: 0.5,
      layout: "square",
      matureHeightM: 0.6,
      stockSize: "140mm",
    },
  ]);
  assert.equal(sq.totalZoneCount, 140);
  assert.equal(sq.totalScheduleCount, 140);
  assert.equal(sq.schedule.length, 1);
  assert.equal(sq.schedule[0].matureHeightM, 0.6);

  const tri = calculatePlantingSchedule([
    {
      zoneId: "Z-1",
      areaM2: 25,
      speciesCode: "LOM-01",
      botanicalName: "Lomandra longifolia",
      spacingM: 0.5,
      layout: "triangular",
      matureHeightM: 0.6,
      stockSize: "140mm",
    },
  ]);
  assert.equal(tri.totalZoneCount, Math.ceil(25 / ((Math.sqrt(3) / 2) * 0.25)));

  assert.throws(
    () =>
      calculatePlantingSchedule([
        {
          zoneId: "Z-1",
          areaM2: 10,
          speciesCode: "LOM-01",
          botanicalName: "Lomandra longifolia",
          spacingM: 0.5,
          layout: "square",
          matureHeightM: 0.6,
          stockSize: "140mm",
        },
        {
          zoneId: "Z-2",
          areaM2: 10,
          speciesCode: "LOM-01",
          botanicalName: "Lomandra hystrix",
          spacingM: 0.5,
          layout: "square",
          matureHeightM: 0.6,
          stockSize: "140mm",
        },
      ]),
    /conflicting species metadata/i,
  );
});

test("L-05: checks irrigation flow, precipitation rate, residual pressure, and mainline capacity", () => {
  const ok = evaluateIrrigationNetwork(
    [
      {
        zoneId: "IRR-1",
        areaM2: 100,
        emitterCount: 30,
        emitterFlowLph: 40,
        supplyKpa: 320,
        frictionLossKpa: 50,
        staticHeadKpa: 30,
        minOperatingKpa: 210,
      },
    ],
    25,
  );
  assert.equal(ok.zones[0].flowLpm, 20);
  assert.equal(ok.zones[0].precipMmHr, 12);
  assert.equal(ok.zones[0].residualKpa, 240);
  assert.equal(ok.zones[0].pressureAdequate, true);
  assert.equal(ok.withinMainlineCapacity, true);

  const lowPress = evaluateIrrigationNetwork(
    [
      {
        zoneId: "IRR-1",
        areaM2: 100,
        emitterCount: 30,
        emitterFlowLph: 40,
        supplyKpa: 250,
        frictionLossKpa: 50,
        staticHeadKpa: 30,
        minOperatingKpa: 210,
      },
    ],
    15,
  );
  assert.equal(lowPress.zones[0].pressureAdequate, false);
  assert.equal(lowPress.allZonesPressureAdequate, false);
  assert.equal(lowPress.withinMainlineCapacity, false);

  assert.throws(
    () =>
      evaluateIrrigationNetwork(
        [
          {
            zoneId: "IRR-BAD",
            areaM2: 50,
            emitterCount: 1.5,
            emitterFlowLph: 20,
            supplyKpa: 300,
            frictionLossKpa: 20,
            staticHeadKpa: 10,
            minOperatingKpa: 150,
          },
        ],
        20,
      ),
    /emitterCount/i,
  );
});

test("L-06: integer-mm paving avoids float ceiling overshoot and reconciles running-bond starter/end cuts", () => {
  // 2.1m x 0.6m with 300x300mm pavers and 0mm joint: exact 7x2 = 14 full pavers, 0 cuts
  const stackExact = calculateHardscapePaving({
    zoneWidthM: 2.1,
    zoneLengthM: 0.6,
    paverWidthMm: 300,
    paverLengthMm: 300,
    jointMm: 0,
    pattern: "stack",
  });
  assert.equal(stackExact.rows, 2);
  assert.equal(stackExact.fullPavers, 14);
  assert.equal(stackExact.cutPavers, 0);
  assert.ok(Math.abs(stackExact.netAreaM2 - 1.26) < 1e-9);
  assert.ok(Math.abs(stackExact.grossPaverAreaM2 - 1.26) < 1e-9);

  // Running bond on same 2.1m x 0.6m: row 0 has 7 full, row 1 has 150mm left starter + 6 full + 150mm right cut = 13 full + 2 cuts
  const running = calculateHardscapePaving({
    zoneWidthM: 2.1,
    zoneLengthM: 0.6,
    paverWidthMm: 300,
    paverLengthMm: 300,
    jointMm: 0,
    pattern: "running",
  });
  assert.equal(running.fullPavers, 13);
  assert.equal(running.cutPavers, 2);
  assert.equal(running.totalPavers, 15);
  assert.ok(Math.abs(running.netAreaM2 - 1.26) < 1e-9);
  assert.ok(Math.abs(running.grossPaverAreaM2 - 15 * 0.09) < 1e-9);

  // Jointed paving: 2 pavers + 1 joint = 605 mm fits cleanly as 2 full pavers
  const jointed = calculateHardscapePaving({
    zoneWidthM: 0.605,
    zoneLengthM: 0.3,
    paverWidthMm: 300,
    paverLengthMm: 300,
    jointMm: 5,
    pattern: "stack",
  });
  assert.equal(jointed.fullPavers, 2);
  assert.equal(jointed.cutPavers, 0);
  assert.ok(Math.abs(jointed.netAreaM2 - 0.18) < 1e-9);
});

test("L-07: retaining wall height changes update concrete quantities and 2D section coordinates", () => {
  const lowWall = calculateRetainingWallQuantities({
    wallId: "RW-1",
    lengthM: 10,
    baseElevationM: 10.0,
    topElevationM: 11.2,
    stemThicknessM: 0.25,
    footingWidthM: 1.0,
    footingDepthM: 0.3,
  });
  const tallWall = calculateRetainingWallQuantities({
    wallId: "RW-1",
    lengthM: 10,
    baseElevationM: 10.0,
    topElevationM: 12.4,
    stemThicknessM: 0.25,
    footingWidthM: 1.0,
    footingDepthM: 0.3,
  });

  assert.ok(Math.abs(lowWall.retainedHeightM - 1.2) < 1e-9);
  assert.ok(Math.abs(lowWall.stemVolumeM3 - 3.0) < 1e-9);
  assert.ok(Math.abs(lowWall.footingVolumeM3 - 3.0) < 1e-9);
  assert.ok(Math.abs(tallWall.retainedHeightM - 2.4) < 1e-9);
  assert.ok(Math.abs(tallWall.stemVolumeM3 - 6.0) < 1e-9);
  assert.equal(lowWall.sectionProfile.stemPolygon[2].zM, 11.2);
  assert.equal(tallWall.sectionProfile.stemPolygon[2].zM, 12.4);

  assert.throws(
    () =>
      calculateRetainingWallQuantities({
        wallId: "RW-BAD",
        lengthM: 10,
        baseElevationM: 12,
        topElevationM: 12,
        stemThicknessM: 0.25,
        footingWidthM: 1.0,
        footingDepthM: 0.3,
      }),
    /topElevationM/i,
  );
});

test("L-08: accessible path evaluator distinguishes ramp, walkway, landing and AU vs ISO criteria with null flat ratio", () => {
  const flatLanding = evaluateAccessiblePathSegment(
    {
      segmentId: "LND-1",
      kind: "landing",
      runM: 1.5,
      riseM: 0,
      clearWidthMm: 1200,
      landingLengthMm: 1500,
    },
    "AS-1428.1-2021-AU",
  );
  assert.equal(flatLanding.slopeRatio, null);
  assert.equal(flatLanding.slopePct, 0);
  assert.equal(flatLanding.withinSelectedCriteria, true);
  assert.ok(flatLanding.basisNote.includes("AS 1428.1:2021 (Australia)"));

  // Exact 1:14 (2.8 / 0.2) immune to IEEE-754 13.999999999999998
  const exact14 = evaluateAccessiblePathSegment(
    {
      segmentId: "RMP-14",
      kind: "ramp",
      runM: 2.8,
      riseM: 0.2,
      clearWidthMm: 1000,
      landingLengthMm: 1200,
    },
    "AS-1428.1-2021-AU",
  );
  assert.equal(exact14.withinSelectedCriteria, true);

  // 1:13 ramp fails AS 1428.1:2021 (1:14 max) but passes ISO 21542:2021 (1:12 max)
  const ramp13Au = evaluateAccessiblePathSegment(
    {
      segmentId: "RMP-13",
      kind: "ramp",
      runM: 6.5,
      riseM: 0.5,
      clearWidthMm: 1200,
      landingLengthMm: 1500,
    },
    "AS-1428.1-2021-AU",
  );
  const ramp13Iso = evaluateAccessiblePathSegment(
    {
      segmentId: "RMP-13",
      kind: "ramp",
      runM: 6.5,
      riseM: 0.5,
      clearWidthMm: 1200,
      landingLengthMm: 1500,
    },
    "ISO-21542-2021-INT",
  );
  assert.equal(ramp13Au.withinSelectedCriteria, false);
  assert.equal(ramp13Iso.withinSelectedCriteria, true);
  assert.ok(ramp13Iso.basisNote.includes("ISO 21542:2021 (international)"));

  // Walkway steeper than 1:20 fails; landing shorter than 1500mm fails ISO
  const steepWalkway = evaluateAccessiblePathSegment(
    {
      segmentId: "WLK-16",
      kind: "walkway",
      runM: 8.0,
      riseM: 0.5,
      clearWidthMm: 1200,
      landingLengthMm: 0,
    },
    "AS-1428.1-2021-AU",
  );
  assert.equal(steepWalkway.withinSelectedCriteria, false);

  const shortIsoLanding = evaluateAccessiblePathSegment(
    {
      segmentId: "LND-SHORT",
      kind: "landing",
      runM: 1.3,
      riseM: 0,
      clearWidthMm: 1200,
      landingLengthMm: 1300,
    },
    "ISO-21542-2021-INT",
  );
  assert.equal(shortIsoLanding.withinSelectedCriteria, false);

  // NZS 4121:2001 / NZBC D1/AS1 (New Zealand): 1:12 max ramp gradient, 1200 mm min clear width
  const ramp12Nz = evaluateAccessiblePathSegment(
    {
      segmentId: "RMP-NZ-12",
      kind: "ramp",
      runM: 6.0,
      riseM: 0.5,
      clearWidthMm: 1200,
      landingLengthMm: 1200,
    },
    "NZS-4121-2001-NZ",
  );
  assert.equal(ramp12Nz.withinSelectedCriteria, true);
  assert.ok(ramp12Nz.basisNote.includes("NZS 4121:2001"));
  assert.ok(ramp12Nz.basisNote.includes("New Zealand"));

  const ramp11NzSteep = evaluateAccessiblePathSegment(
    {
      segmentId: "RMP-NZ-11",
      kind: "ramp",
      runM: 5.5,
      riseM: 0.5,
      clearWidthMm: 1100,
      landingLengthMm: 1200,
    },
    "NZS-4121-2001-NZ",
  );
  assert.equal(ramp11NzSteep.withinSelectedCriteria, false);
  assert.equal(ramp11NzSteep.findings.length, 2);
});

test("L-09: reconciles street furniture schedule, missing/unscheduled IDs, and luminaire watts", () => {
  const res = reconcileStreetFurnitureSchedule(
    [
      { instanceId: "BN-1", code: "BENCH-1", kind: "bench", xM: 1, yM: 2, wattageW: 0 },
      { instanceId: "LUM-1", code: "POLE-40", kind: "luminaire", xM: 5, yM: 2, wattageW: 40 },
      { instanceId: "BOL-EXTRA", code: "BOL-1", kind: "bollard", xM: 8, yM: 2, wattageW: 0 },
    ],
    ["BN-1", "LUM-1", "BIN-MISSING"],
  );
  assert.equal(res.reconciled, false);
  assert.deepEqual(res.unscheduledPlacedIds, ["BOL-EXTRA"]);
  assert.deepEqual(res.missingPlacedIds, ["BIN-MISSING"]);
  assert.equal(res.totalLuminaireWatts, 40);
  assert.equal(res.countsByKind.bench, 1);
  assert.equal(res.countsByKind.luminaire, 1);
  assert.equal(res.countsByKind.bollard, 1);
  assert.equal(res.countsByKind.bin, 0);
});

test("L-10: evaluates AS 4970:2009 (Australia) TPZ radius clamped to 2..15 m and preserves decision history", () => {
  const small = evaluateTreeProtectionZone(
    {
      treeId: "T-1",
      species: "Callistemon viminalis",
      dbhMm: 100,
      rootPlateRadiusM: 1.5,
      condition: "good",
      decisionHistory: [{ date: "2026-11-01", decision: "Retain", arborist: "A. Lee" }],
    },
    2.5,
  );
  assert.equal(small.tpzRadiusM, 2.0);
  assert.equal(small.encroached, false);
  assert.equal(small.decisionHistory.length, 1);

  const giant = evaluateTreeProtectionZone(
    {
      treeId: "T-2",
      species: "Ficus macrophylla",
      dbhMm: 1600,
      rootPlateRadiusM: 4.0,
      condition: "fair",
      decisionHistory: [{ date: "2026-11-02", decision: "Protect TPZ", arborist: "A. Lee" }],
    },
    10.0,
  );
  assert.equal(giant.tpzRadiusM, 15.0);
  assert.equal(giant.encroached, true);
  assert.equal(giant.encroachmentM, 5.0);
  assert.ok(giant.basisNote.includes("AS 4970:2009 (Australia)"));
});

test("L-11: sizes sediment basin and WSUD bioretention while retaining staging and assumptions", () => {
  const res = sizeSedimentAndWsud({
    catchmentHa: 2.0,
    imperviousFraction: 0.6,
    designRainfallMm: 50,
    runoffCoeff: 0.8,
    stage: "clearing-bulk-earthworks",
    wsudBioAreaPctOfImpervious: 2.5,
  });
  // 10 * 2 * 50 * 0.8 = 800 m3
  assert.ok(Math.abs(res.basinVolumeM3 - 800) < 1e-9);
  // 2 * 10000 * 0.6 * 0.025 = 300 m2
  assert.ok(Math.abs(res.wsudBioretentionM2 - 300) < 1e-9);
  assert.equal(res.treatmentAssumptions.stage, "clearing-bulk-earthworks");
  assert.ok(res.treatmentAssumptions.summary.includes("clearing-bulk-earthworks"));
});

test("L-12: audits playground fall-zone clearances and inspection intervals", () => {
  const report = auditPlaygroundClearances([
    {
      equipmentId: "EQ-1",
      name: "Swing",
      freeHeightOfFallM: 2.3,
      requiredFallZoneM: 2.25,
      actualClearanceM: 1.85,
      inspectionIntervalDays: 7,
    },
    {
      equipmentId: "EQ-2",
      name: "Slide",
      freeHeightOfFallM: 1.5,
      requiredFallZoneM: 2.0,
      actualClearanceM: 2.4,
      inspectionIntervalDays: 14,
    },
  ]);
  assert.equal(report.allWithinClearance, false);
  assert.equal(report.deficitCount, 1);
  assert.ok(Math.abs(report.items[0].clearanceDeficitM - 0.4) < 1e-9);
  assert.equal(report.items[1].withinClearance, true);

  assert.throws(
    () =>
      auditPlaygroundClearances([
        {
          equipmentId: "EQ-BAD",
          name: "Bad",
          freeHeightOfFallM: 1,
          requiredFallZoneM: 1.5,
          actualClearanceM: 1.5,
          inspectionIntervalDays: 0,
        },
      ]),
    /inspectionIntervalDays/i,
  );
});

test("L-13: calculates habitat hectares and keeps stated assessment methods inspectable", () => {
  const res = calculateHabitatSchedule([
    {
      patchId: "H-1",
      vegetationCommunity: "Coastal Swamp Forest",
      areaHa: 2.0,
      conditionScore: 0.75,
      assessmentMethod: "BAM 2020 (NSW, Australia)",
    },
    {
      patchId: "H-2",
      vegetationCommunity: "Estuarine Shrubland",
      areaHa: 1.0,
      conditionScore: 0.9,
      assessmentMethod: "BAM 2020 (NSW, Australia)",
    },
  ]);
  assert.ok(Math.abs(res.totalAreaHa - 3.0) < 1e-9);
  assert.ok(Math.abs(res.totalHabitatHectares - 2.4) < 1e-9);
  assert.ok(Math.abs((res.weightedMeanCondition ?? 0) - 0.8) < 1e-9);
  assert.deepEqual(res.assessmentMethods, ["BAM 2020 (NSW, Australia)"]);

  assert.throws(
    () =>
      calculateHabitatSchedule([
        {
          patchId: "H-BAD",
          vegetationCommunity: "Forest",
          areaHa: 1.0,
          conditionScore: 0.5,
          assessmentMethod: "   ",
        },
      ]),
    /assessmentMethod/i,
  );
});

test("L-14: links handover records to installed assets, reports uncovered assets, and blocks orphans", () => {
  const partial = buildLandscapeHandoverPackage(
    ["ASSET-1", "ASSET-2"],
    [
      {
        recordId: "REC-1",
        linkedAssetId: "ASSET-1",
        kind: "planting-establishment",
        warrantyMonths: 12,
        careSpec: "Monthly mulch and irrigation check",
      },
    ],
  );
  assert.equal(partial.handoverComplete, false);
  assert.deepEqual(partial.coveredAssetIds, ["ASSET-1"]);
  assert.deepEqual(partial.uncoveredAssetIds, ["ASSET-2"]);

  assert.throws(
    () =>
      buildLandscapeHandoverPackage(
        ["ASSET-1"],
        [
          {
            recordId: "REC-ORPHAN",
            linkedAssetId: "ASSET-UNKNOWN",
            kind: "surface-warranty",
            warrantyMonths: 24,
            careSpec: "Reseal joints every 24 months",
          },
        ],
      ),
    /orphaned/i,
  );
});
