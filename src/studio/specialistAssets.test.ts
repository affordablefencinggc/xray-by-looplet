import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  auditWarehouseLogisticsYard,
  calculateStockpileVolume,
  evaluateAviationMarineAsset,
  evaluateModularStageBallast,
  evaluatePipingStress,
  evaluateRailAlignment,
  evaluateRoadCorridor,
  evaluateTelecomCorridor,
  evaluateTransmissionSagAndClearance,
  partitionBrownfieldAssets,
  reconcilePidAndIsometrics,
  reconcileRuralInfrastructure,
  reconcileUtilityNetwork,
  simulateVehicleSweptPath,
} from "./specialistAssets.ts";

test("Y-01: evaluateRoadCorridor requires >=2 stations and interpolates zero-crossing cut/fill and grade elevations", () => {
  assert.throws(
    () =>
      evaluateRoadCorridor([
        { chainageM: 0, gradePct: 2, roadWidthM: 8, cutFillDepthM: 1, batterSlopeHPerV: 1 },
      ]),
    /at least 2 stations/,
  );

  assert.throws(
    () =>
      evaluateRoadCorridor([
        { chainageM: 100, gradePct: 0, roadWidthM: 8, cutFillDepthM: 1, batterSlopeHPerV: 1 },
        { chainageM: 100, gradePct: 0, roadWidthM: 8, cutFillDepthM: 1, batterSlopeHPerV: 1 },
      ]),
    /strictly increasing/,
  );

  // Zero-crossing from +2m cut at ch 0 to -1m fill at ch 90 -> crosses 0 at ch 60m
  // A0 = 2 * (10 + 1.5 * 2) = 26 m2; L_cut = 60m -> V_cut = 0.5 * 26 * 60 = 780 m3
  // A1 = 1 * (10 + 1.5 * 1) = 11.5 m2; L_fill = 30m -> V_fill = 0.5 * 11.5 * 30 = 172.5 m3
  const res = evaluateRoadCorridor([
    { chainageM: 0, gradePct: 3.0, roadWidthM: 10, cutFillDepthM: 2.0, batterSlopeHPerV: 1.5 },
    { chainageM: 90, gradePct: -2.0, roadWidthM: 10, cutFillDepthM: -1.0, batterSlopeHPerV: 1.5 },
    { chainageM: 140, gradePct: 0, roadWidthM: 10, cutFillDepthM: -1.0, batterSlopeHPerV: 1.5 },
  ]);

  assert.equal(res.segments[0].zeroCrossingChainageM, 60);
  assert.ok(Math.abs(res.segments[0].cutVolumeM3 - 780) < 1e-9);
  assert.ok(Math.abs(res.segments[0].fillVolumeM3 - 172.5) < 1e-9);
  // Segment 2: constant fill area 11.5 m2 over 50m = 575 m3
  assert.ok(Math.abs(res.cutVolumeM3 - 780) < 1e-9);
  assert.ok(Math.abs(res.fillVolumeM3 - (172.5 + 575)) < 1e-9);
  // Elevation: 0 + 90*0.03 + 50*(-0.02) = 2.7 - 1.0 = 1.7 m
  assert.ok(Math.abs(res.finalElevationM - 1.7) < 1e-9);
});

test("Y-02: simulateVehicleSweptPath uses unified rear-axle centerline radius, turnAngleDeg and rearOverhangM", () => {
  assert.throws(
    () =>
      simulateVehicleSweptPath(
        {
          name: "Rigid Truck",
          wheelbaseM: 5,
          frontOverhangM: 1,
          rearOverhangM: 2,
          widthM: 2.5,
          maxSteerDeg: 40,
        },
        { radiusM: 1.25, turnAngleDeg: 90, speedKmh: 15 },
      ),
    /exceed vehicle\.widthM \/ 2/,
  );

  assert.throws(
    () =>
      simulateVehicleSweptPath(
        {
          name: "Rigid Truck",
          wheelbaseM: 5,
          frontOverhangM: 1,
          rearOverhangM: 2,
          widthM: 2.5,
          maxSteerDeg: 40,
        },
        { radiusM: 12, turnAngleDeg: 200, speedKmh: 15 },
      ),
    /at most 180/,
  );

  // Case where rearOverhangM dominates outer swept radius over wheelbase + frontOverhangM
  const rearDominated = simulateVehicleSweptPath(
    {
      name: "Long Rear-Swing Bus",
      wheelbaseM: 4.0,
      frontOverhangM: 1.0,
      rearOverhangM: 6.5,
      widthM: 2.4,
      maxSteerDeg: 35,
    },
    { radiusM: 10, turnAngleDeg: 90, speedKmh: 10 },
  );

  const expectedInner = 10 - 1.2;
  const expectedOuterRear = Math.hypot(10 + 1.2, 6.5);
  const expectedOuterFront = Math.hypot(10 + 1.2, 5.0);
  assert.ok(expectedOuterRear > expectedOuterFront);
  assert.ok(Math.abs(rearDominated.innerRadiusM - expectedInner) < 1e-9);
  assert.ok(Math.abs(rearDominated.outerRadiusM - expectedOuterRear) < 1e-9);
  assert.ok(Math.abs(rearDominated.sweptWidthM - (expectedOuterRear - expectedInner)) < 1e-9);
  assert.ok(Math.abs(rearDominated.arcLengthM - 10 * (Math.PI / 2)) < 1e-9);
  assert.equal(rearDominated.steerWithinLimit, true);
});

test("Y-03: evaluateRailAlignment scales equilibrium cant by track gauge and validates chainageEndM > chainageStartM", () => {
  assert.throws(
    () =>
      evaluateRailAlignment({
        ruleVersion: "TRK-V1",
        chainageStartM: 500,
        chainageEndM: 500,
        curveRadiusM: 600,
        speedKmh: 100,
        appliedCantMm: 80,
        maxCantDeficiencyMm: 110,
        structureOffsetM: 2.2,
        kinematicHalfWidthMm: 1600,
      }),
    /chainageEndM must be greater than chainageStartM/,
  );

  const std = evaluateRailAlignment({
    ruleVersion: "TRK-STD-2026",
    chainageStartM: 1000,
    chainageEndM: 2000,
    curveRadiusM: 500,
    speedKmh: 100,
    appliedCantMm: 100,
    maxCantDeficiencyMm: 120,
    structureOffsetM: 2.1,
    kinematicHalfWidthMm: 1600,
  });
  const narrow = evaluateRailAlignment({
    ruleVersion: "TRK-NG-2026",
    chainageStartM: 1000,
    chainageEndM: 2000,
    curveRadiusM: 500,
    speedKmh: 100,
    appliedCantMm: 100,
    maxCantDeficiencyMm: 120,
    structureOffsetM: 2.1,
    kinematicHalfWidthMm: 1600,
    trackGaugeMm: 1067,
  });

  // Standard rail centers = 1500 mm, narrow = 1132 mm
  assert.equal(std.trackGaugeMm, 1435);
  assert.equal(std.railCentersMm, 1500);
  assert.ok(Math.abs(narrow.eqCantMm / std.eqCantMm - 1132 / 1500) < 1e-9);
  assert.equal(std.ruleVersion, "TRK-STD-2026");
  assert.equal(std.clearanceMm, 500);
  assert.equal(std.clearanceOk, true);
});

test("Y-04: evaluateAviationMarineAsset handles discriminated airport-runway and marine-berth modes", () => {
  const berth = evaluateAviationMarineAsset({
    mode: "marine-berth",
    criteriaRef: "BERTH-02",
    chartDepthM: 13.0,
    vesselDraftM: 10.5,
    squatM: 0.4,
    waveAllowanceM: 0.3,
    minUnderKeelClearanceM: 1.5,
    bollardDemandKn: 800,
    bollardCapacityKn: 1000,
  });
  assert.equal(berth.mode, "marine-berth");
  assert.ok(Math.abs(berth.ukcM - 1.8) < 1e-9);
  assert.equal(berth.criteriaMet, true);

  const runway = evaluateAviationMarineAsset({
    mode: "airport-runway",
    criteriaRef: "RWY-01",
    runwayLengthM: 2100,
    requiredLengthM: 2400,
    longitudinalSlopePct: 0.9,
    maxSlopePct: 1.2,
    resaLengthM: 120,
    minResaM: 90,
  });
  assert.equal(runway.mode, "airport-runway");
  assert.equal(runway.lengthAdequate, false);
  assert.equal(runway.criteriaMet, false);
});

test("Y-05: reconcileUtilityNetwork flags adverse/flat gravity slopes and computes Manning flow", () => {
  assert.throws(
    () =>
      reconcileUtilityNetwork(
        [{ nodeId: "N1", gisId: "", invertM: 10 }],
        [],
      ),
    /non-empty string/,
  );

  const rep = reconcileUtilityNetwork(
    [
      { nodeId: "N1", gisId: "GIS-1", invertM: 10.0 },
      { nodeId: "N2", gisId: "GIS-2", invertM: 9.5 },
      { nodeId: "N3", gisId: "GIS-3", invertM: 9.8 },
    ],
    [
      {
        pipeId: "P1",
        gisId: "GIS-P1",
        fromNode: "N1",
        toNode: "N2",
        lengthM: 50,
        diameterMm: 300,
        manningN: 0.013,
      },
      {
        pipeId: "P2",
        gisId: "GIS-P2",
        fromNode: "N2",
        toNode: "N3",
        lengthM: 30,
        diameterMm: 300,
        manningN: 0.013,
      },
    ],
  );

  assert.equal(rep.allGravitySlopesPositive, false);
  assert.deepEqual(rep.adverseOrFlatPipeIds, ["P2"]);
  assert.ok(rep.pipes[0].fullFlowLps > 90 && rep.pipes[0].fullFlowLps < 105);
  assert.equal(rep.pipes[1].fullFlowLps, 0);
});

test("Y-06: reconcilePidAndIsometrics detects missing tags and DN/spec mismatches", () => {
  const rep = reconcilePidAndIsometrics(
    [
      { lineTag: "L-100", dn: 100, spec: "CS150" },
      { lineTag: "L-200", dn: 150, spec: "SS316" },
      { lineTag: "L-300", dn: 50, spec: "CS150" },
    ],
    [
      { lineTag: "L-100", dn: 100, spec: "CS150", spoolCount: 3 },
      { lineTag: "L-200", dn: 200, spec: "CS300", spoolCount: 5 },
      { lineTag: "L-400", dn: 80, spec: "HDPE", spoolCount: 2 },
    ],
  );

  assert.equal(rep.reconciled, false);
  assert.equal(rep.matchedCount, 1);
  assert.deepEqual(rep.missingInIso, ["L-300"]);
  assert.deepEqual(rep.missingInPid, ["L-400"]);
  assert.equal(rep.attributeMismatches.length, 2);
  assert.equal(rep.totalSpools, 10);
});

test("Y-07: evaluatePipingStress computes Barlow hoop stress, longitudinal stress, and thermal expansion", () => {
  const rep = evaluatePipingStress({
    loadCase: "SUS-OPE",
    boundaryCondition: "Fixed-Guide",
    designPressureMpa: 2.0,
    outerDiameterMm: 200,
    wallThicknessMm: 10,
    allowableStressMpa: 120,
    lengthM: 50,
    deltaTempC: 40,
    alphaPerC: 1.2e-5,
    actualSupportSpanM: 5.0,
    maxAllowableSpanM: 6.0,
  });

  // hoop = (2 * 200) / (2 * 10) = 20 MPa; long = 10 MPa; exp = 50*1000*1.2e-5*40 = 24 mm
  assert.ok(Math.abs(rep.hoopStressMpa - 20) < 1e-9);
  assert.ok(Math.abs(rep.longStressMpa - 10) < 1e-9);
  assert.ok(Math.abs(rep.expansionMm - 24) < 1e-9);
  assert.equal(rep.overallOk, true);
});

test("Y-08: calculateStockpileVolume validates real UTC calendar dates and computes prismoidal frustum volume", () => {
  assert.throws(
    () =>
      calculateStockpileVolume({
        stockpileId: "SP-1",
        material: "Basalt",
        surveyDate: "2026-02-30",
        baseAreaM2: 1000,
        topAreaM2: 400,
        heightM: 6,
        bulkDensityTPerM3: 1.6,
      }),
    /not a real calendar date/,
  );

  assert.throws(
    () =>
      calculateStockpileVolume({
        stockpileId: "SP-1",
        material: "Basalt",
        surveyDate: "2025-02-29",
        baseAreaM2: 1000,
        topAreaM2: 400,
        heightM: 6,
        bulkDensityTPerM3: 1.6,
      }),
    /not a real calendar date/,
  );

  const leapOk = calculateStockpileVolume({
    stockpileId: "SP-LEAP",
    material: "Gravel",
    surveyDate: "2024-02-29",
    baseAreaM2: 900,
    topAreaM2: 400,
    heightM: 6,
    bulkDensityTPerM3: 1.5,
  });

  // V = (6/3)*(900 + 400 + sqrt(360000)) = 2 * (1300 + 600) = 3800 m3
  assert.equal(leapOk.surveyDate, "2024-02-29");
  assert.ok(Math.abs(leapOk.volumeM3 - 3800) < 1e-9);
  assert.ok(Math.abs(leapOk.massTonnes - 5700) < 1e-9);
});

test("Y-09: evaluateTransmissionSagAndClearance preserves equipment IDs, reviewer and ground clearance", () => {
  const rep = evaluateTransmissionSagAndClearance({
    routeId: "LINE-66KV",
    equipmentIds: ["TWR-01", "COND-ACSR"],
    spanM: 200,
    conductorWeightNPerM: 10,
    horizontalTensionN: 20000,
    attachmentHeightM: 14.0,
    thermalExtraSagM: 0.7,
    minGroundClearanceM: 8.0,
    reviewerName: "A. Nguyen",
  });

  // sag = (10 * 40000) / (8 * 20000) = 2.5 m; total = 3.2 m; clearance = 10.8 m
  assert.ok(Math.abs(rep.sagM - 2.5) < 1e-9);
  assert.ok(Math.abs(rep.minClearanceActualM - 10.8) < 1e-9);
  assert.equal(rep.clearanceAdequate, true);
  assert.deepEqual(rep.equipmentIds, ["TWR-01", "COND-ACSR"]);
});

test("Y-10: evaluateTelecomCorridor detects crossing conflicts without any compliant/nonCompliant terms", () => {
  const rep = evaluateTelecomCorridor([
    {
      segId: "SEG-A",
      lengthM: 350,
      accessConstraint: "Permit at gate 3",
      crossings: [
        { id: "X-1", utility: "Gas", verticalSeparationMm: 220, minRequiredMm: 300 },
        { id: "X-2", utility: "Water", verticalSeparationMm: 400, minRequiredMm: 300 },
      ],
    },
  ]);

  assert.equal(rep.totalLengthM, 350);
  assert.equal(rep.totalCrossings, 2);
  assert.equal(rep.cleared, false);
  assert.equal(rep.conflictCrossings.length, 1);
  assert.equal(rep.conflictCrossings[0].deficitMm, 80);

  const srcDomain = readFileSync(join(import.meta.dirname, "specialistAssets.ts"), "utf8");
  const srcPanel = readFileSync(join(import.meta.dirname, "SpecialistAssetsPanel.tsx"), "utf8");
  for (const content of [srcDomain, srcPanel]) {
    assert.equal(/\b(?:non-?)?compliant\b|nonCompliant/i.test(content), false);
  }
});

test("Y-11: auditWarehouseLogisticsYard reports storage area and zone deficits", () => {
  const rep = auditWarehouseLogisticsYard({
    bayCount: 20,
    rackBayAreaM2: 50,
    aisleWidthM: 2.8,
    minForkliftAisleM: 3.2,
    pedWalkwayClearM: 1.5,
    minPedClearM: 1.2,
    dockApronDepthM: 25,
    minDockApronM: 28,
  });

  assert.equal(rep.totalStorageAreaM2, 1000);
  assert.equal(rep.allZonesClear, false);
  assert.equal(rep.zoneDeficits.length, 2);
  assert.equal(rep.zoneDeficits[0].zone, "forklift-aisle");
  assert.equal(rep.zoneDeficits[1].zone, "dock-apron");
});

test("Y-12: reconcileRuralInfrastructure reconciles fencing, sheds, irrigation and gate access", () => {
  const ok = reconcileRuralInfrastructure(
    { fencingKm: 2.5, shedAreaM2: 500, irrigationAllocationMlYr: 40, gateClearWidthM: 5.0 },
    { fenceRunsM: [1500, 1000], shedFootprintsM2: [300, 200], irrigationDemandMlYr: 35, minAccessWidthM: 4.5 },
  );
  assert.equal(ok.allReconciled, true);

  const mismatch = reconcileRuralInfrastructure(
    { fencingKm: 2.0, shedAreaM2: 500, irrigationAllocationMlYr: 30, gateClearWidthM: 4.0 },
    { fenceRunsM: [1500, 1000], shedFootprintsM2: [300, 200], irrigationDemandMlYr: 35, minAccessWidthM: 4.5 },
  );
  assert.equal(mismatch.fencingReconciled, false);
  assert.equal(mismatch.irrigationWithinAllocation, false);
  assert.equal(mismatch.gateAccessAdequate, false);
  assert.equal(mismatch.allReconciled, false);
});

test("Y-13: evaluateModularStageBallast calculates overturning vs ballast stability ratio", () => {
  const rep = evaluateModularStageBallast({
    configId: "MOD-01",
    windUpliftKn: 10,
    leverArmM: 3,
    ballastMassKg: 5000,
    ballastArmM: 2,
    safetyFactor: 1.5,
    loadReviewRef: "LOAD-1",
    installerReviewRef: "INST-1",
  });

  // M_over = 30 kNm; M_stab = (5000*9.81/1000)*2 = 98.1 kNm; ratio = 3.27
  assert.ok(Math.abs(rep.overturningMomentKnm - 30) < 1e-9);
  assert.ok(Math.abs(rep.stabilizingMomentKnm - 98.1) < 1e-9);
  assert.ok(Math.abs(rep.stabilityRatio - 3.27) < 1e-9);
  assert.equal(rep.ballastAdequate, true);
});

test("Y-14: partitionBrownfieldAssets partitions into disjoint retained, removed and new arrays", () => {
  assert.throws(
    () =>
      partitionBrownfieldAssets([
        { assetId: "A-1", name: "Pump", lifecycle: "existing-retained", sourceEvidenceRef: "REF-1" },
        { assetId: "A-1", name: "Valve", lifecycle: "new-retrofit", sourceEvidenceRef: "REF-2" },
      ]),
    /Duplicate brownfield assetId/,
  );

  const rep = partitionBrownfieldAssets([
    { assetId: "A-1", name: "Existing Pad", lifecycle: "existing-retained", sourceEvidenceRef: "SURV-1" },
    { assetId: "A-2", name: "Old Tank", lifecycle: "decommissioned-removed", sourceEvidenceRef: "DEMO-1" },
    { assetId: "A-3", name: "New Skid", lifecycle: "new-retrofit", sourceEvidenceRef: "DWG-3" },
  ]);

  assert.equal(rep.totalCount, 3);
  assert.equal(rep.existingRetained.length, 1);
  assert.equal(rep.decommissionedRemoved.length, 1);
  assert.equal(rep.newRetrofit.length, 1);
  assert.equal(rep.disjointVerified, true);
});
