import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateAcousticAssessment,
  calculateEmbodiedCarbon,
  calculateNaturalVentilation,
  compareAsDesignedVsInUse,
  compareLifecycleCostNpv,
  evaluateCircularReuse,
  evaluateClimateResilience,
  evaluateDesignRiskRegister,
  evaluatePerformanceTargets,
  reconcileEnergyExchange,
  runDaylightSolarStudy,
  runThermalOperationalSim,
  solveWaterBalance,
  validateEmergencyProposals,
} from "./wholeLifeSustainability.ts";

test("W-01: reconcileEnergyExchange detects missing/extra zones, area mismatches, and U-value mismatches", () => {
  const src = [
    {
      zoneId: "Z-1",
      name: "North",
      floorAreaM2: 100,
      wallAreaM2: 80,
      windowAreaM2: 20,
      roofAreaM2: 100,
      uWall: 0.35,
      uWindow: 1.8,
      uRoof: 0.22,
    },
  ];
  assert.equal(reconcileEnergyExchange(src, src).ok, true);

  const mismatched = reconcileEnergyExchange(src, [
    { ...src[0], windowAreaM2: 25, uWindow: 2.2 },
    { ...src[0], zoneId: "Z-2", name: "Extra" },
  ]);
  assert.equal(mismatched.ok, false);
  assert.equal(mismatched.discrepancies.length, 3);
  assert.throws(() => reconcileEnergyExchange([...src, src[0]], src), /Duplicate zoneId/);
});

test("W-02: runThermalOperationalSim reproduces UA, Hv, heating/cooling kWh, and EUI", () => {
  const res = runThermalOperationalSim({
    floorAreaM2: 100,
    volumeM3: 300,
    wallAreaM2: 80,
    uWall: 0.4,
    windowAreaM2: 20,
    uWindow: 2.0,
    roofAreaM2: 100,
    uRoof: 0.2,
    ach: 0.5,
    heatingDegreeHoursKh: 20000,
    coolingDegreeHoursKh: 10000,
    internalGainsKwh: 500,
    solarGainKwh: 1000,
    copHeat: 3.0,
    copCool: 4.0,
    weatherStation: "Sydney RMY",
    occupancyProfile: "Office",
  });
  // UA = 32 + 40 + 20 = 92; Hv = 0.34 * 0.5 * 300 = 51; UA+Hv = 143
  assert.ok(Math.abs(res.uaWPerK - 92) < 1e-9);
  assert.ok(Math.abs(res.hvWPerK - 51) < 1e-9);
  const expectedHeat = ((143 * 20000) / 1000 - 500) / 3;
  const expectedCool = (1000 + 500 + (143 * 10000) / 1000) / 4;
  assert.ok(Math.abs(res.heatingKwh - expectedHeat) < 1e-6);
  assert.ok(Math.abs(res.coolingKwh - expectedCool) < 1e-6);
  assert.ok(Math.abs(res.euiKwhPerM2Yr - (expectedHeat + expectedCool) / 100) < 1e-6);
});

test("W-03: runDaylightSolarStudy uses BRE Digest 310 formula without *100 and clamps sin(altitude)", () => {
  const res = runDaylightSolarStudy({
    locationName: "Brisbane",
    latitudeDeg: -27.47,
    longitudeDeg: 153.03,
    dayOfYear: 172,
    solarHour: 12,
    windowAreaM2: 20,
    roomSurfaceAreaM2: 250,
    visibleTransmittance: 0.7,
    shgc: 0.4,
    roomMeanReflectance: 0.5,
    skyAngleDeg: 60,
    externalLux: 20000,
    incidentIrradianceWPerM2: 500,
    glareThresholdLux: 800,
  });
  // BRE Digest 310: (0.7 * 20 * 60) / (250 * (1 - 0.25)) = 840 / 187.5 = 4.48 (%)
  assert.ok(Math.abs(res.dfPct - 4.48) < 1e-9);
  assert.ok(Math.abs(res.indoorLux - 896) < 1e-6);
  assert.equal(res.glareRisk, true);
  assert.ok(Math.abs(res.solarHeatGainW - 4000) < 1e-9);
  assert.ok(Number.isFinite(res.solarAltitudeDeg));
});

test("W-04: calculateNaturalVentilation combines wind and stack flow and evaluates target", () => {
  const res = calculateNaturalVentilation({
    openingAreaM2: 4,
    dischargeCoeff: 0.6,
    windSpeedMps: 2,
    deltaCp: 0.5,
    stackHeightM: 3,
    indoorTempC: 26,
    outdoorTempC: 20,
    zoneVolumeM3: 400,
    occupants: 20,
    targetLpsPerPerson: 10,
  });
  assert.ok(res.qWindM3s > 0);
  assert.ok(res.qStackM3s > 0);
  assert.ok(Math.abs(res.totalFlowM3s - Math.hypot(res.qWindM3s, res.qStackM3s)) < 1e-9);
  assert.equal(res.meetsTarget, res.airflowLps >= 200);
});

test("W-05: calculateAcousticAssessment enforces alpha bounds (0,1] and computes Sabine RT60 & receiver dB", () => {
  assert.throws(
    () =>
      calculateAcousticAssessment({
        modelName: "Sabine",
        bandsHz: [500],
        volumeM3: 300,
        surfaceAreaM2: 250,
        avgAlphaByBand: [0],
        partitionAreaM2: 20,
        sourceLevelDbByBand: [75],
        partitionTlDbByBand: [45],
        measuredPpvMmPerS: 1,
        ppvThresholdMmPerS: 5,
      }),
    /avgAlphaByBand/,
  );

  const res = calculateAcousticAssessment({
    modelName: "Sabine ISO 3382-2:2008",
    bandsHz: [125, 500, 4000],
    volumeM3: 300,
    surfaceAreaM2: 250,
    avgAlphaByBand: [0.2, 0.25, 0.3],
    partitionAreaM2: 20,
    sourceLevelDbByBand: [70, 75, 68],
    partitionTlDbByBand: [35, 45, 55],
    measuredPpvMmPerS: 6.2,
    ppvThresholdMmPerS: 5.0,
  });
  assert.equal(res.vibrationExceeded, true);
  assert.deepEqual(res.frequencyRangeHz, { minHz: 125, maxHz: 4000 });
  // At 125 Hz: 0.161 * 300 / (250 * 0.2) = 48.3 / 50 = 0.966
  assert.ok(Math.abs(res.bands[0].rt60Sec - 0.966) < 1e-6);
});

test("W-06: calculateEmbodiedCarbon propagates EPD source provenance and keeps Module D separate from A-C", () => {
  const epds = [
    {
      epdId: "EPD-1",
      materialName: "Steel",
      unit: "kg",
      source: "EPD Australasia S-P-001",
      factorsKgCo2ePerUnit: { "A1-A3": 2.0, A4: 0.1, C: 0.05, D: -1.0 },
    },
  ];
  const rep = calculateEmbodiedCarbon(
    [{ itemId: "I-1", description: "Posts", epdId: "EPD-1", quantity: 100, unit: "kg", declaredStages: ["A1-A3", "A4", "C", "D"] }],
    epds,
  );
  assert.equal(rep.upfrontA1A3KgCo2e, 200);
  assert.equal(rep.totalAC_KgCo2e, 215);
  assert.equal(rep.moduleDCreditKgCo2e, -100);
  assert.equal(rep.lines[0].source, "EPD Australasia S-P-001");

  // Missing EPD source rejected
  assert.throws(
    () =>
      calculateEmbodiedCarbon(
        [{ itemId: "I-1", description: "Posts", epdId: "EPD-1", quantity: 100, unit: "kg", declaredStages: ["A1-A3"] }],
        [{ ...epds[0], source: "   " }],
      ),
    /source provenance/,
  );

  // Undeclared requested stage rejected without silent zeroing
  assert.throws(
    () =>
      calculateEmbodiedCarbon(
        [{ itemId: "I-1", description: "Posts", epdId: "EPD-1", quantity: 100, unit: "kg", declaredStages: ["A5"] }],
        epds,
      ),
    /no declared factor/,
  );
});

test("W-07: compareLifecycleCostNpv discounts maintenance, replacements (< studyYears), and residual value", () => {
  const res = compareLifecycleCostNpv(
    [
      {
        optionId: "A",
        label: "Timber",
        capexAud: 10000,
        annualMaintenanceAud: 500,
        replacementIntervalYears: 10,
        replacementCostAud: 8000,
        residualValueAud: 0,
      },
      {
        optionId: "B",
        label: "Steel",
        capexAud: 16000,
        annualMaintenanceAud: 100,
        replacementIntervalYears: 25,
        replacementCostAud: 9000,
        residualValueAud: 2000,
      },
    ],
    5,
    20,
  );
  // Option A replaces at year 10 only (t < 20); Option B has 0 replacements inside 20 yrs
  const optA = res.options.find((o) => o.optionId === "A")!;
  const optB = res.options.find((o) => o.optionId === "B")!;
  assert.equal(optA.replacementCount, 1);
  assert.equal(optB.replacementCount, 0);
  assert.ok(optB.pvResidualCreditAud > 0);
});

test("W-08: evaluateCircularReuse computes recoverable, high-quality reuse mass, and disposition", () => {
  const rep = evaluateCircularReuse([
    {
      materialId: "M1",
      name: "Bolted steel",
      massKg: 1000,
      recoverabilityPct: 90,
      qualityRetentionPct: 85,
      virginFactorKgCo2ePerKg: 2.0,
      disassemblyMethod: "Unbolt",
      contaminationRisk: "low",
    },
    {
      materialId: "M2",
      name: "Coated timber",
      massKg: 500,
      recoverabilityPct: 80,
      qualityRetentionPct: 60,
      virginFactorKgCo2ePerKg: 0.5,
      disassemblyMethod: "De-nail",
      contaminationRisk: "medium",
    },
  ]);
  assert.equal(rep.items[0].highQualityReuseMassKg, 765);
  assert.equal(rep.items[0].reuseDisposition, "direct-reuse");
  assert.equal(rep.items[1].reuseDisposition, "downcycle-or-remediate");
  assert.equal(rep.totalAvoidedCarbonKgCo2e, 765 * 2 + 240 * 0.5);
});

test("W-09: solveWaterBalance balances supply + greywater against demand and overflow", () => {
  const res = solveWaterBalance({
    potableDemandKl: 120,
    nonPotableDemandKl: 180,
    catchmentM2: 200,
    rainfallMm: 1000,
    runoffCoeff: 0.8,
    tankYieldCapKl: 100,
    greywaterSourceKl: 100,
    treatmentRecoveryPct: 80,
  });
  // Rainwater capped at 100 kL; treated greywater = 80 kL; alt supply = 180 kL = nonPotableDemand
  assert.equal(res.rainwaterCapturedKl, 100);
  assert.equal(res.treatedGreywaterKl, 80);
  assert.equal(res.treatmentLossKl, 20);
  assert.equal(res.altSupplyUsedNonPotableKl, 180);
  assert.equal(res.overflowUnusedKl, 0);
  assert.equal(res.mainsImportKl, 120);
  assert.equal(res.balanced, true);
});

test("W-10: evaluateClimateResilience binds scenario source, pathway, and horizonYear to adjusted outputs", () => {
  const res = evaluateClimateResilience(
    { coolingDegreeHoursKh: 10000, peakRainfallMmHr: 100, groundLevelM: 4.0, baseFloodLevelM: 3.3 },
    {
      scenarioId: "S-2090",
      source: "IPCC AR6",
      pathway: "SSP5-8.5",
      horizonYear: 2090,
      deltaTempC: 3.5,
      rainfallIncreasePct: 25,
      seaLevelRiseM: 0.85,
    },
  );
  assert.equal(res.horizonYear, 2090);
  assert.equal(res.futureRainfallMmHr, 125);
  assert.ok(Math.abs(res.freeboardM - -0.15) < 1e-9);
  assert.equal(res.floodRiskExceeded, true);
});

test("W-11..W-14: risk register blocks mitigation with unresolved assumptions, emergency review requires reviewer, targets require basis, and in-use checks model revision", () => {
  // W-11
  const w11 = evaluateDesignRiskRegister([
    {
      riskId: "R-1",
      title: "Soil reactivity",
      ownerId: "geotech",
      likelihood: 3,
      consequence: 4,
      mitigation: "Deepen piers",
      unresolvedAssumptions: ["Borelog pending"],
      status: "mitigated",
    },
  ]);
  assert.deepEqual(w11.blockedMitigationIds, ["R-1"]);
  assert.equal(w11.risks[0].effectiveStatus, "open");

  // W-12
  assert.throws(
    () =>
      validateEmergencyProposals([
        {
          proposalId: "E-1",
          title: "Gate",
          travelDistanceM: 20,
          clearWidthMm: 1000,
          fireApplianceAccessM: 4,
          reviewStatus: "reviewed-with-notes",
        },
      ]),
    /reviewerName/,
  );

  // W-13
  assert.throws(
    () =>
      evaluatePerformanceTargets([
        {
          metricId: "M-1",
          label: "EUI",
          unit: "kWh/m2/yr",
          direction: "max",
          targetValue: 75,
          actualValue: 65,
          basis: "guessed" as unknown as "measured",
          sourceAttribution: "Model",
        },
      ]),
    /basis/,
  );

  // W-14
  const mismatch = compareAsDesignedVsInUse(
    { modelId: "MOD-1", modelRevision: "R2", euiKwhM2Yr: 64, waterKlYr: 180 },
    { modelId: "MOD-1", modelRevision: "R1", periodLabel: "2026-Q4", euiKwhM2Yr: 70, waterKlYr: 200 },
  );
  assert.equal(mismatch.status, "revision-mismatch");

  const matched = compareAsDesignedVsInUse(
    { modelId: "MOD-1", modelRevision: "R2", euiKwhM2Yr: 64, waterKlYr: 180 },
    { modelId: "MOD-1", modelRevision: "R2", periodLabel: "2026-Q4", euiKwhM2Yr: 70, waterKlYr: 200 },
  );
  assert.equal(matched.status, "matched");
  if (matched.status === "matched") {
    assert.equal(matched.euiGapKwhM2Yr, 6);
    assert.equal(matched.waterGapKlYr, 20);
  }
});
