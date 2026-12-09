import { useState, type CSSProperties } from "react";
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
  type BrownfieldAssetInput,
  type IsoLineInput,
  type PidLineInput,
} from "./specialistAssets";

const PANEL_STYLE: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "12px",
  maxWidth: "100%",
  minWidth: 0,
  overflowWrap: "anywhere",
  boxSizing: "border-box",
};

const CARD_STYLE: CSSProperties = {
  border: "1px solid var(--color-line, #d4cbb8)",
  borderRadius: "6px",
  padding: "10px 12px",
  maxWidth: "100%",
  minWidth: 0,
  overflowWrap: "anywhere",
  boxSizing: "border-box",
};

const WRAP_ROW_STYLE: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "8px",
  alignItems: "center",
  maxWidth: "100%",
  minWidth: 0,
};

const TABLE_WRAP_STYLE: CSSProperties = {
  overflowX: "auto",
  maxWidth: "100%",
  minWidth: 0,
};

function parseNumOr(raw: string, fallback: number, minExclusive?: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  if (minExclusive !== undefined && n <= minExclusive) return fallback;
  return n;
}

const PID_BASELINE: readonly PidLineInput[] = [
  { lineTag: "100-PW-001", dn: 100, spec: "CS150" },
  { lineTag: "150-RW-002", dn: 150, spec: "SS316" },
];

const ISO_MATCHED: readonly IsoLineInput[] = [
  { lineTag: "100-PW-001", dn: 100, spec: "CS150", spoolCount: 4 },
  { lineTag: "150-RW-002", dn: 150, spec: "SS316", spoolCount: 6 },
];

const ISO_MISMATCHED: readonly IsoLineInput[] = [
  { lineTag: "100-PW-001", dn: 80, spec: "CS150", spoolCount: 4 },
  { lineTag: "200-DR-009", dn: 200, spec: "HDPE", spoolCount: 2 },
];

const BASE_BROWNFIELD_ASSETS: readonly BrownfieldAssetInput[] = [
  {
    assetId: "BF-01",
    name: "Existing Yard Substation Pad",
    lifecycle: "existing-retained",
    sourceEvidenceRef: "SURV-2026-011",
  },
  {
    assetId: "BF-02",
    name: "Legacy Timber Loading Dock",
    lifecycle: "decommissioned-removed",
    sourceEvidenceRef: "DEMO-PLN-04",
  },
  {
    assetId: "BF-03",
    name: "New Modular Gantry Footing",
    lifecycle: "new-retrofit",
    sourceEvidenceRef: "DWG-Y-204-R2",
  },
];

export function SpecialistAssetsPanel() {
  // Y-01: Road corridor cut/fill
  const [y01EndDepth, setY01EndDepth] = useState("-1.2");
  const parsedEndDepth = parseNumOr(y01EndDepth, -1.2);
  const y01Report = evaluateRoadCorridor([
    { chainageM: 0, gradePct: 2.0, roadWidthM: 8, cutFillDepthM: 1.8, batterSlopeHPerV: 1.5 },
    { chainageM: 100, gradePct: -1.0, roadWidthM: 8, cutFillDepthM: parsedEndDepth, batterSlopeHPerV: 1.5 },
    { chainageM: 200, gradePct: 0.5, roadWidthM: 8, cutFillDepthM: -0.6, batterSlopeHPerV: 1.5 },
  ]);

  // Y-02: Swept path
  const [y02Radius, setY02Radius] = useState("14");
  const [y02TurnAngle, setY02TurnAngle] = useState("90");
  const parsedRadius = Math.max(3.0, parseNumOr(y02Radius, 14, 1.5));
  const parsedTurnAngle = Math.min(180, Math.max(5, parseNumOr(y02TurnAngle, 90, 0)));
  const y02Report = simulateVehicleSweptPath(
    {
      name: "19 m Semi-Trailer",
      wheelbaseM: 9.2,
      frontOverhangM: 1.4,
      rearOverhangM: 2.2,
      widthM: 2.5,
      maxSteerDeg: 38,
    },
    { radiusM: parsedRadius, turnAngleDeg: parsedTurnAngle, speedKmh: 15 },
  );

  // Y-03: Rail alignment
  const [y03Speed, setY03Speed] = useState("110");
  const [y03AppliedCant, setY03AppliedCant] = useState("90");
  const parsedRailSpeed = Math.max(0, parseNumOr(y03Speed, 110));
  const parsedAppliedCant = Math.max(0, parseNumOr(y03AppliedCant, 90));
  const y03Report = evaluateRailAlignment({
    ruleVersion: "TRK-V4.2",
    chainageStartM: 1200,
    chainageEndM: 2450,
    curveRadiusM: 600,
    speedKmh: parsedRailSpeed,
    appliedCantMm: parsedAppliedCant,
    maxCantDeficiencyMm: 110,
    structureOffsetM: 2.15,
    kinematicHalfWidthMm: 1620,
    trackGaugeMm: 1435,
  });

  // Y-04: Aviation / Marine switch
  const [y04Mode, setY04Mode] = useState<"marine-berth" | "airport-runway">("marine-berth");
  const [y04ChartDepth, setY04ChartDepth] = useState("13.2");
  const [y04RunwayLen, setY04RunwayLen] = useState("2450");
  const y04Report =
    y04Mode === "marine-berth"
      ? evaluateAviationMarineAsset({
          mode: "marine-berth",
          criteriaRef: "PORT-BERTH-2026",
          chartDepthM: parseNumOr(y04ChartDepth, 13.2, 0),
          vesselDraftM: 10.6,
          squatM: 0.45,
          waveAllowanceM: 0.4,
          minUnderKeelClearanceM: 1.2,
          bollardDemandKn: 820,
          bollardCapacityKn: 1000,
        })
      : evaluateAviationMarineAsset({
          mode: "airport-runway",
          criteriaRef: "RWY-CAT-4D",
          runwayLengthM: parseNumOr(y04RunwayLen, 2450, 0),
          requiredLengthM: 2400,
          longitudinalSlopePct: 0.85,
          maxSlopePct: 1.25,
          resaLengthM: 240,
          minResaM: 90,
        });

  // Y-05: Utility network
  const [y05DownInvert, setY05DownInvert] = useState("9.1");
  const y05Report = reconcileUtilityNetwork(
    [
      { nodeId: "MH-01", gisId: "GIS-MH-101", invertM: 10.0 },
      { nodeId: "MH-02", gisId: "GIS-MH-102", invertM: parseNumOr(y05DownInvert, 9.1) },
    ],
    [
      {
        pipeId: "P-101",
        gisId: "GIS-SW-501",
        fromNode: "MH-01",
        toNode: "MH-02",
        lengthM: 75,
        diameterMm: 375,
        manningN: 0.013,
      },
    ],
  );

  // Y-06: P&ID vs Isometrics
  const [y06SimulateMismatch, setY06SimulateMismatch] = useState(false);
  const y06Report = reconcilePidAndIsometrics(
    PID_BASELINE,
    y06SimulateMismatch ? ISO_MISMATCHED : ISO_MATCHED,
  );

  // Y-07: Piping stress
  const [y07Pressure, setY07Pressure] = useState("2.4");
  const y07Report = evaluatePipingStress({
    loadCase: "OPE-MAX-TEMP",
    boundaryCondition: "Anchor-Guide-01",
    designPressureMpa: Math.max(0, parseNumOr(y07Pressure, 2.4)),
    outerDiameterMm: 219.1,
    wallThicknessMm: 8.18,
    allowableStressMpa: 137.9,
    lengthM: 48,
    deltaTempC: 65,
    alphaPerC: 1.2e-5,
    actualSupportSpanM: 5.5,
    maxAllowableSpanM: 6.2,
  });

  // Y-08: Stockpile volume & calendar date
  const [y08Height, setY08Height] = useState("6.5");
  const [y08Date, setY08Date] = useState("2026-11-28");
  let y08Output:
    | { ok: true; data: ReturnType<typeof calculateStockpileVolume> }
    | { ok: false; error: string };
  try {
    y08Output = {
      ok: true,
      data: calculateStockpileVolume({
        stockpileId: "SP-GRAN-01",
        material: "20 mm Crushed Aggregate",
        surveyDate: y08Date,
        baseAreaM2: 1450,
        topAreaM2: 420,
        heightM: parseNumOr(y08Height, 6.5, 0),
        bulkDensityTPerM3: 1.65,
      }),
    };
  } catch (err) {
    y08Output = {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid stockpile input.",
    };
  }

  // Y-09: Power sag clearance
  const [y09Span, setY09Span] = useState("180");
  const y09Report = evaluateTransmissionSagAndClearance({
    routeId: "TX-33KV-NORTH",
    equipmentIds: ["POLE-14", "INS-33-A"],
    spanM: parseNumOr(y09Span, 180, 0),
    conductorWeightNPerM: 12.4,
    horizontalTensionN: 18500,
    attachmentHeightM: 13.8,
    thermalExtraSagM: 0.85,
    minGroundClearanceM: 7.0,
    reviewerName: "M. Chen (RPEQ Elec)",
  });

  // Y-10: Telecom corridor crossings
  const [y10SepMm, setY10SepMm] = useState("350");
  const y10Report = evaluateTelecomCorridor([
    {
      segId: "FIB-SEG-01",
      lengthM: 420,
      accessConstraint: "Night pit access only via Gate B",
      crossings: [
        {
          id: "X-WTR-01",
          utility: "DN300 Potable Water",
          verticalSeparationMm: Math.max(0, parseNumOr(y10SepMm, 350)),
          minRequiredMm: 300,
        },
      ],
    },
    {
      segId: "FIB-SEG-02",
      lengthM: 280,
      accessConstraint: "Escort required in rail reserve",
      crossings: [
        {
          id: "X-PWR-02",
          utility: "11 kV Underground Conduit",
          verticalSeparationMm: 520,
          minRequiredMm: 450,
        },
      ],
    },
  ]);

  // Y-11: Warehouse & logistics yard
  const [y11Aisle, setY11Aisle] = useState("3.4");
  const [y11Ped, setY11Ped] = useState("1.5");
  const y11Report = auditWarehouseLogisticsYard({
    bayCount: 24,
    rackBayAreaM2: 42,
    aisleWidthM: Math.max(0, parseNumOr(y11Aisle, 3.4)),
    minForkliftAisleM: 3.2,
    pedWalkwayClearM: Math.max(0, parseNumOr(y11Ped, 1.5)),
    minPedClearM: 1.2,
    dockApronDepthM: 32,
    minDockApronM: 28,
  });

  // Y-12: Rural reconciliation
  const [y12FenceKm, setY12FenceKm] = useState("2.4");
  const [y12IrrigDemand, setY12IrrigDemand] = useState("38");
  const y12Report = reconcileRuralInfrastructure(
    {
      fencingKm: Math.max(0, parseNumOr(y12FenceKm, 2.4)),
      shedAreaM2: 640,
      irrigationAllocationMlYr: 45,
      gateClearWidthM: 5.2,
    },
    {
      fenceRunsM: [950, 850, 600],
      shedFootprintsM2: [400, 240],
      irrigationDemandMlYr: Math.max(0, parseNumOr(y12IrrigDemand, 38)),
      minAccessWidthM: 4.5,
    },
  );

  // Y-13: Modular ballast
  const [y13BallastKg, setY13BallastKg] = useState("4200");
  const y13Report = evaluateModularStageBallast({
    configId: "STG-MOD-09",
    windUpliftKn: 14.5,
    leverArmM: 3.2,
    ballastMassKg: parseNumOr(y13BallastKg, 4200, 0),
    ballastArmM: 2.1,
    safetyFactor: 1.5,
    loadReviewRef: "STR-WIND-2026-08",
    installerReviewRef: "INST-SIGN-04",
  });

  // Y-14: Brownfield partition
  const [y14IncludeExtraRetrofit, setY14IncludeExtraRetrofit] = useState(true);
  const y14Assets: readonly BrownfieldAssetInput[] = y14IncludeExtraRetrofit
    ? [
        ...BASE_BROWNFIELD_ASSETS,
        {
          assetId: "BF-04",
          name: "New Acoustic Baffle Wall",
          lifecycle: "new-retrofit",
          sourceEvidenceRef: "DWG-Y-209-R1",
        },
      ]
    : BASE_BROWNFIELD_ASSETS;
  const y14Report = partitionBrownfieldAssets(y14Assets);

  return (
    <div
      className="specialist-assets-panel"
      data-specialist-assets-panel="true"
      style={PANEL_STYLE}
    >
      <h3>Module Y · Yards, Infrastructure &amp; Specialist Assets</h3>
      <p style={{ margin: 0, opacity: 0.85 }}>
        Draft engineering workspace for infrastructure, yards, linear corridors, and brownfield assets; requires registered engineer review before issue.
      </p>

      <aside
        data-y-authority-note="true"
        style={{
          ...CARD_STYLE,
          background: "var(--color-context-surface, #faf8f3)",
          color: "var(--color-ink, #1c1812)",
          fontSize: "0.85rem",
        }}
      >
        <strong>Jurisdiction &amp; Authority Reference Aid (Australia vs New Zealand):</strong>{" "}
        <strong>Australia:</strong> Austroads AGRD Part 3:2021 / Part 4A:2023 (Australia/New
        Zealand), AS 7633:2022 &amp; AS 7635:2022 (Australia) Rail (ONRSR), AS 4997:2005 (Australia)
        Maritime, CASA Part 139 MOS (Australia) Aerodromes, WSA 02-2014-3.1 (Australia) Sewerage, AS
        4041:2006 (Australia) Piping, JORC Code 2012 (Australia), AS/NZS 7000:2016 (Australia/New
        Zealand) Overhead Lines, AS/CA S009:2020 (Australia) Telecoms, AS 4084.1:2023 &amp; AS
        2890.2:2018 (Australia), AS 1725.1:2010 (Australia), AS 2601:2001 (Australia) Demolition,
        plus TMR/TfNSW/DTP &amp; RPEQ review.{" "}
        <strong>New Zealand:</strong> Waka Kotahi NZTA &amp; KiwiRail T200 (New Zealand), CAA Part
        139 (New Zealand) Aerodromes, NZS 4404:2010 (New Zealand) Sewerage/Stormwater, AS/NZS
        7000:2016 + NZECP 34 (New Zealand), AS/NZS 2890.1:2004 (Australia/New Zealand), WorkSafe
        New Zealand temporary structures, and RCA / RMA / CPEng PS1–PS4 review. Do not apply
        Australia-only AS 7633, CASA, WSA 02, or AS/CA S009 rules to New Zealand assets. These
        models are draft reference aids only and do not certify statutory or authority approval.
      </aside>

      <section data-y01-panel="true" style={CARD_STYLE}>
        <h4>Y-01: Road alignments and corridors</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <label>
            Mid-station cut/fill depth (m, +cut / -fill)
            <input
              aria-label="Y-01 mid-station cut fill depth m"
              value={y01EndDepth}
              onChange={(e) => setY01EndDepth(e.target.value)}
            />
          </label>
        </div>
        <p
          role="status"
          data-y01-cut={y01Report.cutVolumeM3.toFixed(1)}
          data-y01-fill={y01Report.fillVolumeM3.toFixed(1)}
        >
          Length: {y01Report.totalLengthM.toFixed(0)} m · Cut: {y01Report.cutVolumeM3.toFixed(1)} m³ ·
          Fill: {y01Report.fillVolumeM3.toFixed(1)} m³ · Final elevation:{" "}
          {y01Report.finalElevationM.toFixed(2)} m.
        </p>
      </section>

      <section data-y02-panel="true" style={CARD_STYLE}>
        <h4>Y-02: Intersections and swept paths</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <label>
            Rear-axle radius (m)
            <input
              aria-label="Y-02 rear axle radius m"
              value={y02Radius}
              onChange={(e) => setY02Radius(e.target.value)}
            />
          </label>
          <label>
            Turn angle (deg)
            <input
              aria-label="Y-02 turn angle deg"
              value={y02TurnAngle}
              onChange={(e) => setY02TurnAngle(e.target.value)}
            />
          </label>
        </div>
        <p
          role="status"
          data-y02-swept-width={y02Report.sweptWidthM.toFixed(2)}
          data-y02-steer-ok={String(y02Report.steerWithinLimit)}
        >
          {y02Report.vehicleName}: Swept width {y02Report.sweptWidthM.toFixed(2)} m · Steer angle{" "}
          {y02Report.requiredSteerDeg.toFixed(1)}° / {y02Report.maxSteerDeg.toFixed(1)}° (within limit:{" "}
          {y02Report.steerWithinLimit ? "Yes" : "No"}) · Arc {y02Report.arcLengthM.toFixed(2)} m.{" "}
          {y02Report.criteriaNote}
        </p>
      </section>

      <section data-y03-panel="true" style={CARD_STYLE}>
        <h4>Y-03: Rail and transit infrastructure (EN 13848-1:2019 (EU/International))</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <label>
            Speed (km/h)
            <input
              aria-label="Y-03 rail speed kmh"
              value={y03Speed}
              onChange={(e) => setY03Speed(e.target.value)}
            />
          </label>
          <label>
            Applied cant (mm)
            <input
              aria-label="Y-03 applied cant mm"
              value={y03AppliedCant}
              onChange={(e) => setY03AppliedCant(e.target.value)}
            />
          </label>
        </div>
        <p
          role="status"
          data-y03-cant-def={y03Report.cantDeficiencyMm.toFixed(1)}
          data-y03-cant-ok={String(y03Report.cantOk)}
        >
          Rule {y03Report.ruleVersion} ({y03Report.referenceStandard}) · Gauge {y03Report.trackGaugeMm} mm ·
          Eq. cant {y03Report.eqCantMm.toFixed(1)} mm · Deficiency {y03Report.cantDeficiencyMm.toFixed(1)} mm
          (Cant OK: {y03Report.cantOk ? "Yes" : "No"}) · Structure clearance {y03Report.clearanceMm.toFixed(0)} mm.
        </p>
      </section>

      <section data-y04-panel="true" style={CARD_STYLE}>
        <h4>Y-04: Airports, ports and marine works</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <button
            type="button"
            className="pill"
            aria-pressed={y04Mode === "marine-berth"}
            onClick={() => setY04Mode("marine-berth")}
          >
            Marine berth mode
          </button>
          <button
            type="button"
            className="pill"
            aria-pressed={y04Mode === "airport-runway"}
            onClick={() => setY04Mode("airport-runway")}
          >
            Airport runway mode
          </button>
          {y04Mode === "marine-berth" ? (
            <label>
              Chart depth (m)
              <input
                aria-label="Y-04 chart depth m"
                value={y04ChartDepth}
                onChange={(e) => setY04ChartDepth(e.target.value)}
              />
            </label>
          ) : (
            <label>
              Runway length (m)
              <input
                aria-label="Y-04 runway length m"
                value={y04RunwayLen}
                onChange={(e) => setY04RunwayLen(e.target.value)}
              />
            </label>
          )}
        </div>
        <p
          role="status"
          data-y04-mode={y04Report.mode}
          data-y04-criteria-met={String(y04Report.criteriaMet)}
        >
          {y04Report.mode === "marine-berth"
            ? `${y04Report.criteriaRef}: Under-keel clearance ${y04Report.ukcM.toFixed(2)} m (min ${y04Report.minUnderKeelClearanceM.toFixed(2)} m) · Criteria met: ${y04Report.criteriaMet ? "Yes" : "No"}.`
            : `${y04Report.criteriaRef}: Runway length margin ${y04Report.lengthMarginM.toFixed(0)} m · RESA margin ${y04Report.resaMarginM.toFixed(0)} m · Criteria met: ${y04Report.criteriaMet ? "Yes" : "No"}.`}
        </p>
      </section>

      <section data-y05-panel="true" style={CARD_STYLE}>
        <h4>Y-05: Water, sewer and utility networks</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <label>
            Downstream invert (m)
            <input
              aria-label="Y-05 downstream invert m"
              value={y05DownInvert}
              onChange={(e) => setY05DownInvert(e.target.value)}
            />
          </label>
        </div>
        <p
          role="status"
          data-y05-flow-lps={y05Report.pipes[0].fullFlowLps.toFixed(1)}
          data-y05-positive-slope={String(y05Report.allGravitySlopesPositive)}
        >
          {y05Report.pipes[0].pipeId} ({y05Report.pipes[0].gisId}): Slope{" "}
          {(y05Report.pipes[0].slope * 100).toFixed(2)}% · Full-pipe Manning flow{" "}
          {y05Report.pipes[0].fullFlowLps.toFixed(1)} L/s · Gravity positive:{" "}
          {y05Report.allGravitySlopesPositive ? "Yes" : "No"}.
        </p>
      </section>

      <section data-y06-panel="true" style={CARD_STYLE}>
        <h4>Y-06: Plant P&amp;IDs and isometrics</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <button
            type="button"
            className="pill"
            aria-pressed={!y06SimulateMismatch}
            onClick={() => setY06SimulateMismatch(false)}
          >
            Reconciled ISO set
          </button>
          <button
            type="button"
            className="pill"
            aria-pressed={y06SimulateMismatch}
            onClick={() => setY06SimulateMismatch(true)}
          >
            Simulate ISO mismatch
          </button>
        </div>
        <p
          role="status"
          data-y06-reconciled={String(y06Report.reconciled)}
          data-y06-mismatches={y06Report.attributeMismatches.length}
        >
          Matched: {y06Report.matchedCount} · Missing in ISO: {y06Report.missingInIso.length} · Missing in P&amp;ID:{" "}
          {y06Report.missingInPid.length} · Attribute mismatches: {y06Report.attributeMismatches.length} · Total spools:{" "}
          {y06Report.totalSpools}.
        </p>
      </section>

      <section data-y07-panel="true" style={CARD_STYLE}>
        <h4>Y-07: Piping stress and support design (ASME B31.3:2022 (International))</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <label>
            Design pressure (MPa)
            <input
              aria-label="Y-07 design pressure MPa"
              value={y07Pressure}
              onChange={(e) => setY07Pressure(e.target.value)}
            />
          </label>
        </div>
        <p
          role="status"
          data-y07-hoop={y07Report.hoopStressMpa.toFixed(2)}
          data-y07-ok={String(y07Report.overallOk)}
        >
          {y07Report.loadCase} [{y07Report.boundaryCondition}]: Hoop {y07Report.hoopStressMpa.toFixed(2)} MPa ·
          Thermal expansion {y07Report.expansionMm.toFixed(1)} mm · Within limits:{" "}
          {y07Report.overallOk ? "Yes" : "No"}. {y07Report.criteriaNote}
        </p>
      </section>

      <section data-y08-panel="true" style={CARD_STYLE}>
        <h4>Y-08: Mining, quarries and bulk materials</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <label>
            Height (m)
            <input
              aria-label="Y-08 stockpile height m"
              value={y08Height}
              onChange={(e) => setY08Height(e.target.value)}
            />
          </label>
          <label>
            Survey date (YYYY-MM-DD)
            <input
              aria-label="Y-08 survey date"
              value={y08Date}
              onChange={(e) => setY08Date(e.target.value)}
            />
          </label>
        </div>
        <p
          role="status"
          data-y08-valid={String(y08Output.ok)}
          data-y08-volume={y08Output.ok ? y08Output.data.volumeM3.toFixed(1) : "invalid"}
        >
          {y08Output.ok
            ? `${y08Output.data.stockpileId} (${y08Output.data.surveyDate}): Volume ${y08Output.data.volumeM3.toFixed(1)} m³ · Mass ${y08Output.data.massTonnes.toFixed(1)} t.`
            : y08Output.error}
        </p>
      </section>

      <section data-y09-panel="true" style={CARD_STYLE}>
        <h4>Y-09: Power generation and transmission</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <label>
            Span (m)
            <input
              aria-label="Y-09 span m"
              value={y09Span}
              onChange={(e) => setY09Span(e.target.value)}
            />
          </label>
        </div>
        <p
          role="status"
          data-y09-clearance={y09Report.minClearanceActualM.toFixed(2)}
          data-y09-adequate={String(y09Report.clearanceAdequate)}
        >
          {y09Report.routeId} (Reviewer: {y09Report.reviewerName}): Sag {y09Report.sagM.toFixed(2)} m · Ground
          clearance {y09Report.minClearanceActualM.toFixed(2)} m · Clearance adequate:{" "}
          {y09Report.clearanceAdequate ? "Yes" : "No"}.
        </p>
      </section>

      <section data-y10-panel="true" style={CARD_STYLE}>
        <h4>Y-10: Telecom and linear utility corridors</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <label>
            Water crossing separation (mm)
            <input
              aria-label="Y-10 crossing separation mm"
              value={y10SepMm}
              onChange={(e) => setY10SepMm(e.target.value)}
            />
          </label>
        </div>
        <p
          role="status"
          data-y10-cleared={String(y10Report.cleared)}
          data-y10-conflicts={y10Report.conflictCrossings.length}
        >
          Total length: {y10Report.totalLengthM} m · Crossings: {y10Report.totalCrossings} · Conflict crossings:{" "}
          {y10Report.conflictCrossings.length} · All crossings cleared: {y10Report.cleared ? "Yes" : "No"}.
        </p>
      </section>

      <section data-y11-panel="true" style={CARD_STYLE}>
        <h4>Y-11: Warehouses and logistics yards</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <label>
            Forklift aisle (m)
            <input
              aria-label="Y-11 forklift aisle m"
              value={y11Aisle}
              onChange={(e) => setY11Aisle(e.target.value)}
            />
          </label>
          <label>
            Pedestrian clear (m)
            <input
              aria-label="Y-11 pedestrian clear m"
              value={y11Ped}
              onChange={(e) => setY11Ped(e.target.value)}
            />
          </label>
        </div>
        <p
          role="status"
          data-y11-storage-m2={y11Report.totalStorageAreaM2.toFixed(0)}
          data-y11-all-clear={String(y11Report.allZonesClear)}
        >
          Storage area: {y11Report.totalStorageAreaM2.toFixed(0)} m² ({y11Report.bayCount} bays) · Deficits:{" "}
          {y11Report.zoneDeficits.length} · All zones clear: {y11Report.allZonesClear ? "Yes" : "No"}.
        </p>
      </section>

      <section data-y12-panel="true" style={CARD_STYLE}>
        <h4>Y-12: Agricultural and rural infrastructure</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <label>
            Site record fencing (km)
            <input
              aria-label="Y-12 recorded fencing km"
              value={y12FenceKm}
              onChange={(e) => setY12FenceKm(e.target.value)}
            />
          </label>
          <label>
            Irrigation demand (ML/yr)
            <input
              aria-label="Y-12 irrigation demand ML/yr"
              value={y12IrrigDemand}
              onChange={(e) => setY12IrrigDemand(e.target.value)}
            />
          </label>
        </div>
        <p
          role="status"
          data-y12-reconciled={String(y12Report.allReconciled)}
          data-y12-fence-km={y12Report.measuredFencingKm.toFixed(2)}
        >
          Measured fencing: {y12Report.measuredFencingKm.toFixed(2)} km (recorded{" "}
          {y12Report.recordedFencingKm.toFixed(2)} km) · Irrigation headroom:{" "}
          {y12Report.irrigationHeadroomMlYr.toFixed(1)} ML/yr · All reconciled:{" "}
          {y12Report.allReconciled ? "Yes" : "No"}.
        </p>
      </section>

      <section data-y13-panel="true" style={CARD_STYLE}>
        <h4>Y-13: Temporary events and modular facilities</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <label>
            Ballast mass (kg)
            <input
              aria-label="Y-13 ballast mass kg"
              value={y13BallastKg}
              onChange={(e) => setY13BallastKg(e.target.value)}
            />
          </label>
        </div>
        <p
          role="status"
          data-y13-ratio={y13Report.stabilityRatio.toFixed(2)}
          data-y13-adequate={String(y13Report.ballastAdequate)}
        >
          {y13Report.configId}: Stability ratio {y13Report.stabilityRatio.toFixed(2)} (min{" "}
          {y13Report.safetyFactor.toFixed(2)}) · Ballast adequate: {y13Report.ballastAdequate ? "Yes" : "No"} ·
          Reviews: {y13Report.loadReviewRef}, {y13Report.installerReviewRef}.
        </p>
      </section>

      <section data-y14-panel="true" style={CARD_STYLE}>
        <h4>Y-14: Brownfield retrofit and decommissioning</h4>
        <div className="settings-actions" style={WRAP_ROW_STYLE}>
          <button
            type="button"
            className="pill"
            aria-pressed={y14IncludeExtraRetrofit}
            onClick={() => setY14IncludeExtraRetrofit((prev) => !prev)}
          >
            {y14IncludeExtraRetrofit ? "Remove BF-04 retrofit" : "Include BF-04 retrofit"}
          </button>
        </div>
        <p
          role="status"
          data-y14-total={y14Report.totalCount}
          data-y14-disjoint={String(y14Report.disjointVerified)}
        >
          Retained: {y14Report.existingRetained.length} · Removed: {y14Report.decommissionedRemoved.length} ·
          New retrofit: {y14Report.newRetrofit.length} · Disjoint verified:{" "}
          {y14Report.disjointVerified ? "Yes" : "No"}.
        </p>
        <div style={TABLE_WRAP_STYLE}>
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Asset</th>
                <th>Lifecycle</th>
                <th>Evidence</th>
              </tr>
            </thead>
            <tbody>
              {[
                ...y14Report.existingRetained,
                ...y14Report.decommissionedRemoved,
                ...y14Report.newRetrofit,
              ].map((item) => (
                <tr key={item.assetId}>
                  <td>{item.assetId}</td>
                  <td>{item.name}</td>
                  <td>{item.lifecycle}</td>
                  <td>{item.sourceEvidenceRef}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
