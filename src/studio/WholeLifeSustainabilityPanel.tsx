import { useState } from "react";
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
  type CarbonTakeoffItem,
  type CircularMaterialInput,
  type DesignRiskItem,
  type EmergencyProposal,
  type EnergyZoneSnapshot,
  type EpdFactorRecord,
  type LccOptionInput,
  type PerformanceTargetMetric,
} from "./wholeLifeSustainability";

const wrapStyle = { display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center", maxWidth: "100%", minWidth: 0 } as const;
const panelStyle = { maxWidth: "100%", minWidth: 0, overflowWrap: "anywhere", boxSizing: "border-box" } as const;
const tableWrapStyle = { overflowX: "auto", maxWidth: "100%", minWidth: 0 } as const;
const noteCardStyle = {
  border: "1px solid var(--color-line, #d4cbb8)",
  borderRadius: "6px",
  padding: "10px 12px",
  margin: "8px 0 12px",
  background: "var(--color-context-surface, #faf8f3)",
  color: "var(--color-ink, #1c1812)",
  fontSize: "0.85rem",
  maxWidth: "100%",
  minWidth: 0,
  overflowWrap: "anywhere",
  boxSizing: "border-box",
} as const;

const SOURCE_ZONES: readonly EnergyZoneSnapshot[] = [
  {
    zoneId: "Z-01",
    name: "Office North",
    floorAreaM2: 180,
    wallAreaM2: 110,
    windowAreaM2: 32,
    roofAreaM2: 180,
    uWall: 0.35,
    uWindow: 1.8,
    uRoof: 0.22,
  },
];

const SAMPLE_EPDS: readonly EpdFactorRecord[] = [
  {
    epdId: "EPD-STEEL-01",
    materialName: "Structural Galvanised Steel",
    unit: "kg",
    source: "AusLCI / EPD Australasia S-P-04112 (2025)",
    factorsKgCo2ePerUnit: { "A1-A3": 2.45, A4: 0.08, A5: 0.04, B: 0.0, C: 0.05, D: -1.1 },
  },
  {
    epdId: "EPD-CONC-32",
    materialName: "32 MPa Concrete Footing",
    unit: "m3",
    source: "EPD Australasia S-P-02981 (2025)",
    factorsKgCo2ePerUnit: { "A1-A3": 285, A4: 18, A5: 12, B: 0, C: 14, D: -22 },
  },
];

const SAMPLE_CARBON_ITEMS: readonly CarbonTakeoffItem[] = [
  {
    itemId: "C-1",
    description: "Galvanised posts & rails",
    epdId: "EPD-STEEL-01",
    quantity: 1200,
    unit: "kg",
    declaredStages: ["A1-A3", "A4", "A5", "B", "C", "D"],
  },
  {
    itemId: "C-2",
    description: "Strip & pad footings",
    epdId: "EPD-CONC-32",
    quantity: 8,
    unit: "m3",
    declaredStages: ["A1-A3", "A4", "A5", "B", "C", "D"],
  },
];

const LCC_OPTIONS: readonly LccOptionInput[] = [
  {
    optionId: "OPT-TIMBER",
    label: "Treated Pine Option",
    capexAud: 28000,
    annualMaintenanceAud: 1600,
    replacementIntervalYears: 12,
    replacementCostAud: 18000,
    residualValueAud: 1000,
  },
  {
    optionId: "OPT-STEEL",
    label: "Galvanised Steel Option",
    capexAud: 39000,
    annualMaintenanceAud: 450,
    replacementIntervalYears: 35,
    replacementCostAud: 22000,
    residualValueAud: 5000,
  },
];

const CIRCULAR_ITEMS: readonly CircularMaterialInput[] = [
  {
    materialId: "MAT-SHS",
    name: "Bolted SHS Posts",
    massKg: 1200,
    recoverabilityPct: 92,
    qualityRetentionPct: 90,
    virginFactorKgCo2ePerKg: 2.45,
    disassemblyMethod: "Unbolt baseplate anchors",
    contaminationRisk: "low",
  },
  {
    materialId: "MAT-CONC",
    name: "In-situ Footings",
    massKg: 19200,
    recoverabilityPct: 60,
    qualityRetentionPct: 45,
    virginFactorKgCo2ePerKg: 0.12,
    disassemblyMethod: "Hydraulic crush & aggregate screening",
    contaminationRisk: "medium",
  },
];

const RISK_ITEMS: readonly DesignRiskItem[] = [
  {
    riskId: "RSK-01",
    title: "Coastal corrosion exposure",
    ownerId: "lead-structural",
    likelihood: 3,
    consequence: 4,
    mitigation: "Specify hot-dip galvanising + marine powder coat",
    unresolvedAssumptions: ["Final salt-spray distance from tide line unconfirmed"],
    status: "mitigated",
  },
  {
    riskId: "RSK-02",
    title: "Acoustic flanking at soffit",
    ownerId: "acoustic-eng",
    likelihood: 2,
    consequence: 3,
    mitigation: "Install continuous acoustic bulkhead seal",
    unresolvedAssumptions: [],
    status: "mitigated",
  },
];

const EMERGENCY_PROPOSALS: readonly EmergencyProposal[] = [
  {
    proposalId: "EMG-01",
    title: "East Courtyard Exit Gate",
    travelDistanceM: 28,
    clearWidthMm: 1200,
    fireApplianceAccessM: 4.5,
    reviewStatus: "reviewed-with-notes",
    reviewerName: "J. Patel (RPEQ Fire)",
    reviewDate: "2026-12-03",
    reviewNotes: "Hardware must remain panic-release without key.",
  },
  {
    proposalId: "EMG-02",
    title: "West Perimeter Egress",
    travelDistanceM: 34,
    clearWidthMm: 1000,
    fireApplianceAccessM: 3.8,
    reviewStatus: "draft-unreviewed",
  },
];

const PERF_METRICS: readonly PerformanceTargetMetric[] = [
  {
    metricId: "M-EUI",
    label: "Operational EUI",
    unit: "kWh/m2/yr",
    direction: "max",
    targetValue: 75,
    actualValue: 64.2,
    basis: "calculated",
    sourceAttribution: "W-02 Thermal Simulation (TMY2025)",
  },
  {
    metricId: "M-WATER",
    label: "Potable Water Intensity",
    unit: "kL/yr",
    direction: "max",
    targetValue: 220,
    actualValue: 188,
    basis: "measured",
    sourceAttribution: "Sub-meter pulse telemetry log Q4",
  },
];

export function WholeLifeSustainabilityPanel() {
  // W-01
  const [simulateMismatch, setSimulateMismatch] = useState(false);
  const w01Report = reconcileEnergyExchange(
    SOURCE_ZONES,
    simulateMismatch
      ? [{ ...SOURCE_ZONES[0], windowAreaM2: 41.5, uWindow: 2.4 }]
      : SOURCE_ZONES,
  );

  // W-02
  const [uWallInput, setUWallInput] = useState("0.35");
  const parsedUWall = Number.isFinite(Number(uWallInput)) && Number(uWallInput) >= 0 ? Number(uWallInput) : 0.35;
  const w02Result = runThermalOperationalSim({
    floorAreaM2: 180,
    volumeM3: 540,
    wallAreaM2: 110,
    uWall: parsedUWall,
    windowAreaM2: 32,
    uWindow: 1.8,
    roofAreaM2: 180,
    uRoof: 0.22,
    ach: 0.6,
    heatingDegreeHoursKh: 18500,
    coolingDegreeHoursKh: 9200,
    internalGainsKwh: 2200,
    solarGainKwh: 3400,
    copHeat: 3.2,
    copCool: 3.5,
    weatherStation: "Brisbane Airport RMY",
    occupancyProfile: "Commercial 08:00-18:00",
  });

  // W-03
  const [externalLuxInput, setExternalLuxInput] = useState("25000");
  const parsedLux = Number.isFinite(Number(externalLuxInput)) && Number(externalLuxInput) >= 0 ? Number(externalLuxInput) : 25000;
  const w03Result = runDaylightSolarStudy({
    locationName: "Brisbane QLD",
    latitudeDeg: -27.47,
    longitudeDeg: 153.03,
    dayOfYear: 172,
    solarHour: 12,
    windowAreaM2: 32,
    roomSurfaceAreaM2: 470,
    visibleTransmittance: 0.68,
    shgc: 0.42,
    roomMeanReflectance: 0.5,
    skyAngleDeg: 65,
    externalLux: parsedLux,
    incidentIrradianceWPerM2: 650,
    glareThresholdLux: 2000,
  });

  // W-04
  const [openingAreaInput, setOpeningAreaInput] = useState("4.5");
  const parsedOpening = Number.isFinite(Number(openingAreaInput)) && Number(openingAreaInput) > 0 ? Number(openingAreaInput) : 4.5;
  const w04Result = calculateNaturalVentilation({
    openingAreaM2: parsedOpening,
    dischargeCoeff: 0.62,
    windSpeedMps: 2.2,
    deltaCp: 0.45,
    stackHeightM: 2.8,
    indoorTempC: 24.5,
    outdoorTempC: 20.0,
    zoneVolumeM3: 540,
    occupants: 18,
    targetLpsPerPerson: 10,
  });

  // W-05
  const [alpha500Input, setAlpha500Input] = useState("0.22");
  const parsedAlpha500 =
    Number.isFinite(Number(alpha500Input)) && Number(alpha500Input) > 0 && Number(alpha500Input) <= 1
      ? Number(alpha500Input)
      : 0.22;
  const w05Result = calculateAcousticAssessment({
    modelName: "Sabine + ISO 3382-2:2008 (international; draft model)",
    bandsHz: [125, 250, 500, 1000, 2000, 4000],
    volumeM3: 540,
    surfaceAreaM2: 470,
    avgAlphaByBand: [0.12, 0.16, parsedAlpha500, 0.28, 0.31, 0.33],
    partitionAreaM2: 24,
    sourceLevelDbByBand: [72, 74, 76, 75, 72, 68],
    partitionTlDbByBand: [34, 39, 45, 51, 55, 57],
    measuredPpvMmPerS: 1.8,
    ppvThresholdMmPerS: 5.0,
  });

  // W-06
  const w06Report = calculateEmbodiedCarbon(SAMPLE_CARBON_ITEMS, SAMPLE_EPDS);

  // W-07
  const [discountPctInput, setDiscountPctInput] = useState("5");
  const parsedDiscount =
    Number.isFinite(Number(discountPctInput)) && Number(discountPctInput) >= 0 ? Number(discountPctInput) : 5;
  const w07Result = compareLifecycleCostNpv(LCC_OPTIONS, parsedDiscount, 30);

  // W-08
  const w08Report = evaluateCircularReuse(CIRCULAR_ITEMS);

  // W-09
  const [catchmentInput, setCatchmentInput] = useState("240");
  const parsedCatchment =
    Number.isFinite(Number(catchmentInput)) && Number(catchmentInput) >= 0 ? Number(catchmentInput) : 240;
  const w09Result = solveWaterBalance({
    potableDemandKl: 140,
    nonPotableDemandKl: 190,
    catchmentM2: parsedCatchment,
    rainfallMm: 980,
    runoffCoeff: 0.85,
    tankYieldCapKl: 110,
    greywaterSourceKl: 95,
    treatmentRecoveryPct: 75,
  });

  // W-10
  const [horizonYear, setHorizonYear] = useState<2050 | 2090>(2050);
  const w10Result = evaluateClimateResilience(
    { coolingDegreeHoursKh: 9200, peakRainfallMmHr: 95, groundLevelM: 4.1, baseFloodLevelM: 3.15 },
    horizonYear === 2050
      ? {
          scenarioId: "SSP2-4.5-2050",
          source: "IPCC AR6 Regional Atlas",
          pathway: "SSP2-4.5",
          horizonYear: 2050,
          deltaTempC: 1.4,
          rainfallIncreasePct: 12,
          seaLevelRiseM: 0.26,
        }
      : {
          scenarioId: "SSP5-8.5-2090",
          source: "IPCC AR6 Regional Atlas",
          pathway: "SSP5-8.5",
          horizonYear: 2090,
          deltaTempC: 3.8,
          rainfallIncreasePct: 28,
          seaLevelRiseM: 0.82,
        },
  );

  // W-11..W-14
  const w11Report = evaluateDesignRiskRegister(RISK_ITEMS);
  const w12Report = validateEmergencyProposals(EMERGENCY_PROPOSALS);
  const w13Report = evaluatePerformanceTargets(PERF_METRICS);

  const [evidenceRev, setEvidenceRev] = useState<"R1" | "R2">("R1");
  const w14Result = compareAsDesignedVsInUse(
    { modelId: "MOD-01", modelRevision: "R2", euiKwhM2Yr: 64.2, waterKlYr: 188 },
    { modelId: "MOD-01", modelRevision: evidenceRev, periodLabel: "2026-Q4", euiKwhM2Yr: 68.5, waterKlYr: 196 },
  );

  return (
    <div className="whole-life-panel" data-whole-life-panel="true" style={panelStyle}>
      <p>Draft sustainability &amp; whole-life engineering models (reference formulas only; not externally certified).</p>

      <aside data-w-authority-note="true" style={noteCardStyle}>
        <strong>Jurisdiction &amp; Authority Reference Aid (Australia vs New Zealand):</strong>{" "}
        <strong>Australia:</strong> NCC 2022 Volume One Section J (J1V3) &amp; Volume Two Part H6
        (Australia), NABERS Energy v5.0 &amp; NABERS Embodied Carbon (2024, Australia), Green Star
        Buildings v1.0 (GBCA, Australia), AS 1668.2:2024 (Australia), AS/NZS 2107:2016
        (Australia/New Zealand), AS 5334:2013 (Australia) Climate Adaptation, EN 15978:2011 + EN
        15804+A2:2019 (Module D segregated), and Council DA ESD (BASIX NSW / BESS Victoria) /
        Section J Energy Assessor review.{" "}
        <strong>New Zealand:</strong> NZBC Clause H1 (H1/AS1, H1/AS2, H1/VM1–3, New Zealand) &amp;
        Clause G4, MBIE Building for Climate Change (BfCC) Whole-of-Life Embodied Carbon Framework
        (2024, New Zealand), NABERSNZ &amp; NZGBC Green Star / Homestar v5 (New Zealand), NIWA
        Climate Projections (New Zealand), EPD Australasia (2025, Australia/New Zealand), and BCA H1
        Energy Modelling / RMA coastal freeboard review. Do not apply Australia NCC Section J or GBCA
        rules as statutory in New Zealand. These models are reference aids only and do not certify
        NABERS, Green Star, NatHERS, or BCA outcomes without independent assessor review.
      </aside>

      <section data-w01-panel="true">
        <h3>W-01: Energy modeling exchange</h3>
        <div className="settings-actions" style={wrapStyle}>
          <button type="button" className="pill" onClick={() => setSimulateMismatch((v) => !v)}>
            {simulateMismatch ? "Load matching zone exchange" : "Simulate zone mismatch"}
          </button>
        </div>
        <p role="status" data-w01-status={w01Report.ok ? "ok" : "mismatch"} data-w01-zones={w01Report.zoneCount}>
          Zones: {w01Report.zoneCount} ({w01Report.totalFloorAreaM2} m²) · Discrepancies: {w01Report.discrepancies.length}
          {w01Report.discrepancies.length > 0 ? ` (${w01Report.discrepancies.map((d) => d.field).join(", ")})` : ""}.
        </p>
      </section>

      <section data-w02-panel="true">
        <h3>W-02: Thermal &amp; operational simulation</h3>
        <div className="settings-actions" style={wrapStyle}>
          <label>
            Wall U-value (W/m²·K)
            <input aria-label="Wall U-value" value={uWallInput} onChange={(e) => setUWallInput(e.target.value)} />
          </label>
        </div>
        <p role="status" data-w02-eui={w02Result.euiKwhPerM2Yr.toFixed(2)}>
          EUI: {w02Result.euiKwhPerM2Yr.toFixed(2)} kWh/m²/yr (Heating {w02Result.heatingKwh.toFixed(1)} kWh, Cooling{" "}
          {w02Result.coolingKwh.toFixed(1)} kWh) · Weather: {w02Result.weatherStation}.
        </p>
      </section>

      <section data-w03-panel="true">
        <h3>W-03: Daylight, glare &amp; solar studies</h3>
        <div className="settings-actions" style={wrapStyle}>
          <label>
            External lux
            <input
              aria-label="External illuminance lux"
              value={externalLuxInput}
              onChange={(e) => setExternalLuxInput(e.target.value)}
            />
          </label>
        </div>
        <p role="status" data-w03-lux={w03Result.indoorLux.toFixed(1)} data-w03-glare={String(w03Result.glareRisk)}>
          {w03Result.locationName} (Day {w03Result.dayOfYear}, {w03Result.solarHour}:00): DF {w03Result.dfPct.toFixed(2)}% ·
          Indoor {w03Result.indoorLux.toFixed(1)} lux · Glare risk: {w03Result.glareRisk ? "Yes" : "No"}.
        </p>
      </section>

      <section data-w04-panel="true">
        <h3>W-04: Natural ventilation &amp; airflow</h3>
        <div className="settings-actions" style={wrapStyle}>
          <label>
            Opening area (m²)
            <input
              aria-label="Ventilation opening area m2"
              value={openingAreaInput}
              onChange={(e) => setOpeningAreaInput(e.target.value)}
            />
          </label>
        </div>
        <p role="status" data-w04-lps={w04Result.airflowLps.toFixed(1)}>
          Airflow: {w04Result.airflowLps.toFixed(1)} L/s ({w04Result.ach.toFixed(2)} ACH) vs target {w04Result.requiredLps} L/s.
        </p>
      </section>

      <section data-w05-panel="true">
        <h3>W-05: Acoustic &amp; vibration assessments</h3>
        <div className="settings-actions" style={wrapStyle}>
          <label>
            500 Hz mean alpha
            <input
              aria-label="Acoustic mean alpha 500 Hz"
              value={alpha500Input}
              onChange={(e) => setAlpha500Input(e.target.value)}
            />
          </label>
        </div>
        <p role="status" data-w05-rt60={w05Result.bands[2].rt60Sec.toFixed(2)}>
          Model: {w05Result.declaredModel} ({w05Result.frequencyRangeHz.minHz}-{w05Result.frequencyRangeHz.maxHz} Hz) · 500 Hz
          RT60: {w05Result.bands[2].rt60Sec.toFixed(2)} s · Receiver: {w05Result.bands[2].receiverDb.toFixed(1)} dB ·
          Vibration exceeded: {w05Result.vibrationExceeded ? "Yes" : "No"}.
        </p>
      </section>

      <section data-w06-panel="true">
        <h3>W-06: Embodied carbon &amp; EPD mapping (EN 15978:2011 international)</h3>
        <p
          role="status"
          data-w06-ac-total={w06Report.totalAC_KgCo2e.toFixed(1)}
          data-w06-module-d={w06Report.moduleDCreditKgCo2e.toFixed(1)}
        >
          Upfront A1-A3: {w06Report.upfrontA1A3KgCo2e.toFixed(1)} kgCO2e · Total A-C:{" "}
          {w06Report.totalAC_KgCo2e.toFixed(1)} kgCO2e · Separate Module D credit:{" "}
          {w06Report.moduleDCreditKgCo2e.toFixed(1)} kgCO2e.
        </p>
        <div style={tableWrapStyle}>
          <ul>
            {w06Report.lines.map((line) => (
              <li key={line.itemId}>
                {line.description}: A-C {line.totalAC_KgCo2e.toFixed(1)} kgCO2e (D {line.moduleDCreditKgCo2e.toFixed(1)}) ·
                Source: {line.source}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section data-w07-panel="true">
        <h3>W-07: Lifecycle cost comparison (30-year NPV)</h3>
        <div className="settings-actions" style={wrapStyle}>
          <label>
            Discount rate (%)
            <input
              aria-label="LCC discount rate pct"
              value={discountPctInput}
              onChange={(e) => setDiscountPctInput(e.target.value)}
            />
          </label>
        </div>
        <p role="status" data-w07-winner={w07Result.lowestNpvOptionId}>
          Lowest NPV ({w07Result.discountRatePct}% over {w07Result.studyYears} yrs):{" "}
          <strong>{w07Result.options[0].label}</strong> (${w07Result.options[0].totalNpvAud.toFixed(0)} AUD).
        </p>
      </section>

      <section data-w08-panel="true">
        <h3>W-08: Circularity &amp; material reuse</h3>
        <p role="status" data-w08-reusable-kg={w08Report.totalHighQualityReuseMassKg.toFixed(1)}>
          High-quality reuse mass: {w08Report.totalHighQualityReuseMassKg.toFixed(1)} kg · Avoided carbon:{" "}
          {w08Report.totalAvoidedCarbonKgCo2e.toFixed(1)} kgCO2e.
        </p>
      </section>

      <section data-w09-panel="true">
        <h3>W-09: Water consumption &amp; reuse</h3>
        <div className="settings-actions" style={wrapStyle}>
          <label>
            Catchment (m²)
            <input
              aria-label="Rainwater catchment m2"
              value={catchmentInput}
              onChange={(e) => setCatchmentInput(e.target.value)}
            />
          </label>
        </div>
        <p role="status" data-w09-mains={w09Result.mainsImportKl.toFixed(2)}>
          Mains import: {w09Result.mainsImportKl.toFixed(2)} kL · Rainwater captured:{" "}
          {w09Result.rainwaterCapturedKl.toFixed(2)} kL · Treated greywater: {w09Result.treatedGreywaterKl.toFixed(2)} kL ·
          Balanced: {String(w09Result.balanced)}.
        </p>
      </section>

      <section data-w10-panel="true">
        <h3>W-10: Climate &amp; resilience scenarios</h3>
        <div className="settings-actions" style={wrapStyle}>
          <button type="button" className="pill" aria-pressed={horizonYear === 2050} onClick={() => setHorizonYear(2050)}>
            Horizon 2050
          </button>
          <button type="button" className="pill" aria-pressed={horizonYear === 2090} onClick={() => setHorizonYear(2090)}>
            Horizon 2090
          </button>
        </div>
        <p role="status" data-w10-freeboard={w10Result.freeboardM.toFixed(2)}>
          {w10Result.scenarioId} ({w10Result.source}): Freeboard {w10Result.freeboardM.toFixed(2)} m · Flood risk exceeded:{" "}
          {w10Result.floodRiskExceeded ? "Yes" : "No"}.
        </p>
      </section>

      <section data-w11-panel="true">
        <h3>W-11: Design risk register</h3>
        <p role="status" data-w11-blocked={w11Report.blockedMitigationIds.join(",")}>
          Blocked mitigations (unresolved assumptions):{" "}
          {w11Report.blockedMitigationIds.length > 0 ? w11Report.blockedMitigationIds.join(", ") : "none"} · Max inherent
          score: {w11Report.maxInherentScore}.
        </p>
      </section>

      <section data-w12-panel="true">
        <h3>W-12: Hazard &amp; emergency planning</h3>
        <p role="status" data-w12-review-status={`${w12Report.reviewedCount}/${w12Report.proposals.length}`}>
          Reviewed proposals: {w12Report.reviewedCount}, Draft unreviewed: {w12Report.unreviewedCount}.
        </p>
      </section>

      <section data-w13-panel="true">
        <h3>W-13: Performance targets &amp; dashboards</h3>
        <p role="status" data-w13-within-count={w13Report.withinTargetCount}>
          Within target: {w13Report.withinTargetCount} / {w13Report.totalCount} (
          {w13Report.metrics.map((m) => `${m.label}: ${m.basis} [${m.sourceAttribution}]`).join("; ")}).
        </p>
      </section>

      <section data-w14-panel="true">
        <h3>W-14: As-designed versus in-use review</h3>
        <div className="settings-actions" style={wrapStyle}>
          <button type="button" className="pill" aria-pressed={evidenceRev === "R1"} onClick={() => setEvidenceRev("R1")}>
            Compare R1 evidence (mismatch)
          </button>
          <button type="button" className="pill" aria-pressed={evidenceRev === "R2"} onClick={() => setEvidenceRev("R2")}>
            Compare R2 evidence (matched)
          </button>
        </div>
        <p role="status" data-w14-status={w14Result.status}>
          {w14Result.status === "matched"
            ? `Matched ${w14Result.modelId}@${w14Result.modelRevision} (${w14Result.periodLabel}): EUI gap +${w14Result.euiGapKwhM2Yr.toFixed(1)} kWh/m²/yr, Water gap +${w14Result.waterGapKlYr.toFixed(1)} kL/yr.`
            : w14Result.error}
        </p>
      </section>
    </div>
  );
}
