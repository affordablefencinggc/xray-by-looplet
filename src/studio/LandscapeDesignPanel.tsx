import { useState, type CSSProperties } from "react";
import { RetainingWallDetailSvg } from "./engineering/RetainingWallDetailSvg";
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
  type AccessibleCriteriaId,
  type ErosionStage,
  type LandscapeHandoverRecord,
  type PlacedStreetFurniture,
} from "./landscapeDesign";

const panelStyle: CSSProperties = {
  boxSizing: "border-box",
  maxWidth: "100%",
  minWidth: 0,
  display: "flex",
  flexDirection: "column",
  gap: "12px",
};

const sectionStyle: CSSProperties = {
  boxSizing: "border-box",
  maxWidth: "100%",
  minWidth: 0,
  padding: "8px 0",
  borderBottom: "1px solid var(--color-line, #d4cbb8)",
};

const wrapStyle: CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: "8px",
  alignItems: "flex-end",
  maxWidth: "100%",
  minWidth: 0,
};

const labelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "4px",
  minWidth: 0,
  maxWidth: "100%",
  fontSize: "12px",
};

const inputStyle: CSSProperties = {
  boxSizing: "border-box",
  maxWidth: "100%",
  minWidth: 0,
  width: "110px",
};

const wideSelectStyle: CSSProperties = {
  boxSizing: "border-box",
  maxWidth: "100%",
  minWidth: 0,
};

const textWrapStyle: CSSProperties = {
  overflowWrap: "anywhere",
  maxWidth: "100%",
  minWidth: 0,
  margin: "4px 0",
};

const tableWrapStyle: CSSProperties = {
  overflowX: "auto",
  maxWidth: "100%",
  minWidth: 0,
};

const EXISTING_GRID: readonly (readonly number[])[] = [
  [10.0, 10.2, 10.4],
  [9.8, 10.0, 10.1],
];

const BASE_FURNITURE: readonly PlacedStreetFurniture[] = [
  { instanceId: "BN-01", code: "BENCH-TIMBER-1800", kind: "bench", xM: 4.0, yM: 2.5, wattageW: 0 },
  { instanceId: "LUM-01", code: "POLE-LED-40W", kind: "luminaire", xM: 8.0, yM: 3.0, wattageW: 40 },
  { instanceId: "LUM-02", code: "POLE-LED-40W", kind: "luminaire", xM: 16.0, yM: 3.0, wattageW: 40 },
  { instanceId: "BIN-01", code: "LITTER-240L", kind: "bin", xM: 6.0, yM: 2.5, wattageW: 0 },
];

const SCHEDULED_FURNITURE_IDS: readonly string[] = ["BN-01", "LUM-01", "LUM-02", "BIN-01"];

const BASE_HANDOVER_ASSETS: readonly string[] = ["PLT-ZONE-A", "IRR-ZONE-1", "IRR-ZONE-2"];

const BASE_HANDOVER_RECORDS: readonly LandscapeHandoverRecord[] = [
  {
    recordId: "HO-01",
    linkedAssetId: "PLT-ZONE-A",
    kind: "planting-establishment",
    warrantyMonths: 12,
    careSpec: "Fortnightly weeding, mulch top-up, and seasonal slow-release fertiliser.",
  },
  {
    recordId: "HO-02",
    linkedAssetId: "IRR-ZONE-1",
    kind: "irrigation-warranty",
    warrantyMonths: 24,
    careSpec: "Quarterly filter flush, pressure check, and solenoid valve test.",
  },
];

export function LandscapeDesignPanel() {
  // L-01 state
  const [footprintMinX, setFootprintMinX] = useState("2.5");
  const [footprintMaxX, setFootprintMaxX] = useState("15.0");

  // L-02 state
  const [highPointM, setHighPointM] = useState("12.4");
  const [lowPointM, setLowPointM] = useState("12.1");
  const [gradingRunM, setGradingRunM] = useState("20");
  const [intensityMmHr, setIntensityMmHr] = useState("65");

  // L-03 state
  const [proposedCell00, setProposedCell00] = useState("10.5");
  const [swellFactor, setSwellFactor] = useState("1.2");

  // L-04 state
  const [plantingLayout, setPlantingLayout] = useState<"square" | "triangular">("triangular");
  const [plantingSpacingM, setPlantingSpacingM] = useState("0.5");

  // L-05 state
  const [supplyKpa, setSupplyKpa] = useState("340");
  const [mainlineCapLpm, setMainlineCapLpm] = useState("45");

  // L-06 state
  const [pavingPattern, setPavingPattern] = useState<"running" | "stack">("running");
  const [pavingWidthM, setPavingWidthM] = useState("2.1");
  const [pavingLengthM, setPavingLengthM] = useState("1.8");

  // L-07 state
  const [wallBaseElevM, setWallBaseElevM] = useState("10.0");
  const [wallTopElevM, setWallTopElevM] = useState("11.8");

  // L-08 state
  const [accessKind, setAccessKind] = useState<"ramp" | "walkway" | "landing">("ramp");
  const [accessCriteria, setAccessCriteria] = useState<AccessibleCriteriaId>("AS-1428.1-2021-AU");
  const [accessRunM, setAccessRunM] = useState("6.5");
  const [accessRiseM, setAccessRiseM] = useState("0.5");
  const [accessClearWidthMm, setAccessClearWidthMm] = useState("1200");
  const [accessLandingLengthMm, setAccessLandingLengthMm] = useState("1500");

  // L-09 state
  const [includeExtraBollard, setIncludeExtraBollard] = useState(false);

  // L-10 state
  const [treeDbhMm, setTreeDbhMm] = useState("650");
  const [treeWorksDistM, setTreeWorksDistM] = useState("6.0");

  // L-11 state
  const [erosionStage, setErosionStage] = useState<ErosionStage>("clearing-bulk-earthworks");
  const [designRainfallMm, setDesignRainfallMm] = useState("45");

  // L-12 state
  const [swingClearanceM, setSwingClearanceM] = useState("1.9");

  // L-13 state
  const [habitatCondition, setHabitatCondition] = useState("0.72");
  const [habitatAreaHa, setHabitatAreaHa] = useState("2.5");

  // L-14 state
  const [coverZone2, setCoverZone2] = useState(false);

  // --- Computations with error capture ---

  let l01Error: string | null = null;
  let l01Res: ReturnType<typeof evaluateSiteSetbacks> | null = null;
  try {
    l01Res = evaluateSiteSetbacks(
      { widthM: 18, depthM: 32 },
      { frontM: 6, rearM: 4, leftM: 2, rightM: 2 },
      { minX: Number(footprintMinX), maxX: Number(footprintMaxX), minY: 6.5, maxY: 22.0 },
    );
  } catch (err) {
    l01Error = err instanceof Error ? err.message : String(err);
  }

  let l02Error: string | null = null;
  let l02Res: ReturnType<typeof evaluateGradingAndCatchment> | null = null;
  try {
    l02Res = evaluateGradingAndCatchment({
      highPointM: Number(highPointM),
      lowPointM: Number(lowPointM),
      runM: Number(gradingRunM),
      minSlopePct: 1.5,
      catchmentAreaM2: 450,
      runoffCoeff: 0.75,
      intensityMmHr: Number(intensityMmHr),
    });
  } catch (err) {
    l02Error = err instanceof Error ? err.message : String(err);
  }

  let l03Error: string | null = null;
  let l03Res: ReturnType<typeof calculateGridCutFill> | null = null;
  try {
    const proposedGrid = [
      [Number(proposedCell00), 10.0, 10.1],
      [10.0, 10.0, 9.9],
    ];
    l03Res = calculateGridCutFill(EXISTING_GRID, proposedGrid, 25, Number(swellFactor));
  } catch (err) {
    l03Error = err instanceof Error ? err.message : String(err);
  }

  let l04Error: string | null = null;
  let l04Res: ReturnType<typeof calculatePlantingSchedule> | null = null;
  try {
    l04Res = calculatePlantingSchedule([
      {
        zoneId: "Z-A",
        areaM2: 36,
        speciesCode: "LOM-TAN",
        botanicalName: "Lomandra longifolia 'Tanika'",
        spacingM: Number(plantingSpacingM),
        layout: plantingLayout,
        matureHeightM: 0.6,
        stockSize: "140mm pot",
      },
      {
        zoneId: "Z-B",
        areaM2: 18,
        speciesCode: "LOM-TAN",
        botanicalName: "Lomandra longifolia 'Tanika'",
        spacingM: Number(plantingSpacingM),
        layout: plantingLayout,
        matureHeightM: 0.6,
        stockSize: "140mm pot",
      },
    ]);
  } catch (err) {
    l04Error = err instanceof Error ? err.message : String(err);
  }

  let l05Error: string | null = null;
  let l05Res: ReturnType<typeof evaluateIrrigationNetwork> | null = null;
  try {
    l05Res = evaluateIrrigationNetwork(
      [
        {
          zoneId: "IRR-1",
          areaM2: 120,
          emitterCount: 40,
          emitterFlowLph: 30,
          supplyKpa: Number(supplyKpa),
          frictionLossKpa: 55,
          staticHeadKpa: 30,
          minOperatingKpa: 210,
        },
        {
          zoneId: "IRR-2",
          areaM2: 90,
          emitterCount: 30,
          emitterFlowLph: 25,
          supplyKpa: Number(supplyKpa),
          frictionLossKpa: 45,
          staticHeadKpa: 25,
          minOperatingKpa: 210,
        },
      ],
      Number(mainlineCapLpm),
    );
  } catch (err) {
    l05Error = err instanceof Error ? err.message : String(err);
  }

  let l06Error: string | null = null;
  let l06Res: ReturnType<typeof calculateHardscapePaving> | null = null;
  try {
    l06Res = calculateHardscapePaving({
      zoneWidthM: Number(pavingWidthM),
      zoneLengthM: Number(pavingLengthM),
      paverWidthMm: 300,
      paverLengthMm: 300,
      jointMm: 0,
      pattern: pavingPattern,
    });
  } catch (err) {
    l06Error = err instanceof Error ? err.message : String(err);
  }

  let l07Error: string | null = null;
  let l07Res: ReturnType<typeof calculateRetainingWallQuantities> | null = null;
  try {
    l07Res = calculateRetainingWallQuantities({
      wallId: "RW-01",
      lengthM: 14,
      baseElevationM: Number(wallBaseElevM),
      topElevationM: Number(wallTopElevM),
      stemThicknessM: 0.25,
      footingWidthM: 1.1,
      footingDepthM: 0.35,
    });
  } catch (err) {
    l07Error = err instanceof Error ? err.message : String(err);
  }

  let l08Error: string | null = null;
  let l08Res: ReturnType<typeof evaluateAccessiblePathSegment> | null = null;
  try {
    l08Res = evaluateAccessiblePathSegment(
      {
        segmentId: "PATH-01",
        kind: accessKind,
        runM: Number(accessRunM),
        riseM: Number(accessRiseM),
        clearWidthMm: Number(accessClearWidthMm),
        landingLengthMm: Number(accessLandingLengthMm),
      },
      accessCriteria,
    );
  } catch (err) {
    l08Error = err instanceof Error ? err.message : String(err);
  }

  const l09Placed = includeExtraBollard
    ? [
        ...BASE_FURNITURE,
        { instanceId: "BOL-99", code: "BOLLARD-SS-900", kind: "bollard" as const, xM: 2.0, yM: 1.5, wattageW: 0 },
      ]
    : BASE_FURNITURE;
  const l09Res = reconcileStreetFurnitureSchedule(l09Placed, SCHEDULED_FURNITURE_IDS);

  let l10Error: string | null = null;
  let l10Res: ReturnType<typeof evaluateTreeProtectionZone> | null = null;
  try {
    l10Res = evaluateTreeProtectionZone(
      {
        treeId: "TREE-04",
        species: "Eucalyptus microcorys (Tallowwood)",
        dbhMm: Number(treeDbhMm),
        rootPlateRadiusM: 2.7,
        condition: "good",
        decisionHistory: [
          { date: "2026-10-14", decision: "Retain; install protective fencing outside TPZ", arborist: "M. Chen" },
        ],
      },
      Number(treeWorksDistM),
    );
  } catch (err) {
    l10Error = err instanceof Error ? err.message : String(err);
  }

  let l11Error: string | null = null;
  let l11Res: ReturnType<typeof sizeSedimentAndWsud> | null = null;
  try {
    l11Res = sizeSedimentAndWsud({
      catchmentHa: 1.4,
      imperviousFraction: 0.55,
      designRainfallMm: Number(designRainfallMm),
      runoffCoeff: erosionStage === "clearing-bulk-earthworks" ? 0.8 : 0.55,
      stage: erosionStage,
      wsudBioAreaPctOfImpervious: 2.0,
    });
  } catch (err) {
    l11Error = err instanceof Error ? err.message : String(err);
  }

  let l12Error: string | null = null;
  let l12Res: ReturnType<typeof auditPlaygroundClearances> | null = null;
  try {
    l12Res = auditPlaygroundClearances([
      {
        equipmentId: "PG-SWING-1",
        name: "Double-bay swing frame",
        freeHeightOfFallM: 2.35,
        requiredFallZoneM: 2.25,
        actualClearanceM: Number(swingClearanceM),
        inspectionIntervalDays: 7,
      },
      {
        equipmentId: "PG-SLIDE-1",
        name: "Embankment slide",
        freeHeightOfFallM: 1.5,
        requiredFallZoneM: 2.0,
        actualClearanceM: 2.4,
        inspectionIntervalDays: 7,
      },
    ]);
  } catch (err) {
    l12Error = err instanceof Error ? err.message : String(err);
  }

  let l13Error: string | null = null;
  let l13Res: ReturnType<typeof calculateHabitatSchedule> | null = null;
  try {
    l13Res = calculateHabitatSchedule([
      {
        patchId: "HAB-01",
        vegetationCommunity: "PCT 3176 Coastal Swamp Sclerophyll Forest",
        areaHa: Number(habitatAreaHa),
        conditionScore: Number(habitatCondition),
        assessmentMethod: "BAM 2020 (NSW, Australia)",
      },
      {
        patchId: "HAB-02",
        vegetationCommunity: "PCT 3992 Estuarine Mangrove Shrubland",
        areaHa: 1.1,
        conditionScore: 0.85,
        assessmentMethod: "BAM 2020 (NSW, Australia)",
      },
    ]);
  } catch (err) {
    l13Error = err instanceof Error ? err.message : String(err);
  }

  const handoverRecords: readonly LandscapeHandoverRecord[] = coverZone2
    ? [
        ...BASE_HANDOVER_RECORDS,
        {
          recordId: "HO-03",
          linkedAssetId: "IRR-ZONE-2",
          kind: "irrigation-warranty",
          warrantyMonths: 24,
          careSpec: "Drip lateral flush and pressure-compensating emitter audit.",
        },
      ]
    : BASE_HANDOVER_RECORDS;
  const l14Res = buildLandscapeHandoverPackage(BASE_HANDOVER_ASSETS, handoverRecords);

  return (
    <div className="landscape-design-panel" data-landscape-design-panel="true" style={panelStyle}>
      <h3>Landscape, land development &amp; public realm (L-01..L-14)</h3>

      <aside
        data-l-authority-note="true"
        style={{
          border: "1px solid var(--color-line, #d4cbb8)",
          borderRadius: "6px",
          padding: "10px 12px",
          background: "var(--color-context-surface, #faf8f3)",
          color: "var(--color-ink, #1c1812)",
          fontSize: "0.85rem",
          maxWidth: "100%",
          overflowWrap: "anywhere",
          boxSizing: "border-box",
        }}
      >
        <strong>Jurisdiction &amp; Authority Reference Aid (Australia vs New Zealand):</strong>{" "}
        <strong>Australia:</strong>{" "}
        AS 4678:2002 (Australia) retaining walls, AS 1428.1:2021 (Australia) access (1:14 max ramp), AS 4970:2009 (Australia) tree protection, AS 4685.0:2017 / AS 4685.1:2021 (Australia/New Zealand) playgrounds, AS 3727.1:2016 (Australia) paving, ARR 2019 (Australia) &amp; IECA BPESC (Australia), plus Local Council / Private Certifier / RPEQ approvals (note retaining wall permits above 1.0 m per state rules).{" "}
        <strong>New Zealand:</strong>{" "}
        NZBC B1/VM4 &amp; NZS 4229:2013 / NZS 3101.1:2006 (New Zealand) retaining walls, NZBC D1/AS1 &amp; NZS 4121:2001 (New Zealand) access (1:12 max ramp), NZS 5828:2015 (New Zealand) playgrounds, TP108 / Council Stormwater Codes (New Zealand), and BCA Building Consent (above 1.5 m or surcharge per NZBC Schedule 1, New Zealand) with CPEng PS1/PS4 &amp; RMA Resource Consent.{" "}
        Do not apply Australia-only AS 4678:2002, AS 1428.1:2021, AS 4970:2009, or NCC 2022 Vol 2 to New Zealand projects.{" "}
        These draft calculations are reference aids only and do not certify statutory or BCA/council consent.
      </aside>

      {/* L-01 */}
      <section data-l01-panel="true" style={sectionStyle}>
        <h4>L-01: Site constraints &amp; setbacks (18 m x 32 m lot)</h4>
        <div className="settings-actions" style={wrapStyle}>
          <label style={labelStyle}>
            Footprint min X (m)
            <input
              type="number"
              step="0.5"
              aria-label="Footprint min X (m)"
              style={inputStyle}
              value={footprintMinX}
              onChange={(e) => setFootprintMinX(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Footprint max X (m)
            <input
              type="number"
              step="0.5"
              aria-label="Footprint max X (m)"
              style={inputStyle}
              value={footprintMaxX}
              onChange={(e) => setFootprintMaxX(e.target.value)}
            />
          </label>
        </div>
        {l01Error && (
          <p role="alert" style={textWrapStyle} data-l01-error="true">
            {l01Error}
          </p>
        )}
        {l01Res && (
          <div
            data-l01-result="true"
            data-l01-within={String(l01Res.withinSetbacks)}
            data-l01-out-of-lot={String(l01Res.outOfLot)}
          >
            <p role="status" style={textWrapStyle}>
              Buildable zone: {l01Res.buildableZone.widthM.toFixed(1)} m x {l01Res.buildableZone.depthM.toFixed(1)} m (
              {l01Res.buildableZone.areaM2.toFixed(1)} m2) ·{" "}
              {l01Res.withinSetbacks ? "Inside setbacks" : "Encroachment detected"}
              {l01Res.outOfLot ? " · OUT OF LOT" : ""}.
            </p>
            <div style={wrapStyle}>
              <div data-l01-design-sheet={String(l01Res.designSheetVisible)} style={textWrapStyle}>
                <strong>Design sheet constraints:</strong> {l01Res.mappedConstraints.join(" | ")}
              </div>
              <div data-l01-issue-sheet={String(l01Res.issueSheetVisible)} style={textWrapStyle}>
                <strong>Issue sheet constraints:</strong> {l01Res.mappedConstraints.join(" | ")}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* L-02 */}
      <section data-l02-panel="true" style={sectionStyle}>
        <h4>L-02: Grading &amp; catchment runoff</h4>
        <div className="settings-actions" style={wrapStyle}>
          <label style={labelStyle}>
            High point (m)
            <input
              type="number"
              step="0.05"
              aria-label="Grading high point (m)"
              style={inputStyle}
              value={highPointM}
              onChange={(e) => setHighPointM(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Low point (m)
            <input
              type="number"
              step="0.05"
              aria-label="Grading low point (m)"
              style={inputStyle}
              value={lowPointM}
              onChange={(e) => setLowPointM(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Run (m)
            <input
              type="number"
              step="1"
              aria-label="Grading run (m)"
              style={inputStyle}
              value={gradingRunM}
              onChange={(e) => setGradingRunM(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Intensity (mm/hr)
            <input
              type="number"
              step="5"
              aria-label="Rainfall intensity (mm/hr)"
              style={inputStyle}
              value={intensityMmHr}
              onChange={(e) => setIntensityMmHr(e.target.value)}
            />
          </label>
        </div>
        {l02Error && (
          <p role="alert" style={textWrapStyle} data-l02-error="true">
            {l02Error}
          </p>
        )}
        {l02Res && (
          <p
            role="status"
            style={textWrapStyle}
            data-l02-slope={l02Res.slopePct.toFixed(2)}
            data-l02-ponding={String(l02Res.pondingRisk)}
            data-l02-runoff={l02Res.peakRunoffLps.toFixed(2)}
          >
            Slope: {l02Res.slopePct.toFixed(2)}% ({l02Res.pondingRisk ? "Ponding risk below 1.5%" : "Drains >= 1.5%"}) ·
            Peak runoff: {l02Res.peakRunoffLps.toFixed(2)} L/s.
          </p>
        )}
      </section>

      {/* L-03 */}
      <section data-l03-panel="true" style={sectionStyle}>
        <h4>L-03: Grid cut/fill earthworks</h4>
        <div className="settings-actions" style={wrapStyle}>
          <label style={labelStyle}>
            Proposed cell [0][0] (m)
            <input
              type="number"
              step="0.1"
              aria-label="Proposed cell [0][0] (m)"
              style={inputStyle}
              value={proposedCell00}
              onChange={(e) => setProposedCell00(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Swell factor
            <input
              type="number"
              step="0.05"
              aria-label="Earthworks swell factor"
              style={inputStyle}
              value={swellFactor}
              onChange={(e) => setSwellFactor(e.target.value)}
            />
          </label>
        </div>
        {l03Error && (
          <p role="alert" style={textWrapStyle} data-l03-error="true">
            {l03Error}
          </p>
        )}
        {l03Res && (
          <p
            role="status"
            style={textWrapStyle}
            data-l03-cut={l03Res.cutVolumeM3.toFixed(2)}
            data-l03-fill={l03Res.fillVolumeM3.toFixed(2)}
            data-l03-bulked={l03Res.bulkedCutHaulM3.toFixed(2)}
          >
            Cut: {l03Res.cutVolumeM3.toFixed(2)} m3 (bulked haul {l03Res.bulkedCutHaulM3.toFixed(2)} m3) · Fill:{" "}
            {l03Res.fillVolumeM3.toFixed(2)} m3 · Net check: {l03Res.netVolumeCheckM3.toFixed(2)} m3.
          </p>
        )}
      </section>

      {/* L-04 */}
      <section data-l04-panel="true" style={sectionStyle}>
        <h4>L-04: Planting &amp; species schedule</h4>
        <div className="settings-actions" style={wrapStyle}>
          <label style={labelStyle}>
            Planting layout
            <select
              aria-label="Planting layout"
              style={wideSelectStyle}
              value={plantingLayout}
              onChange={(e) => setPlantingLayout(e.target.value as "square" | "triangular")}
            >
              <option value="triangular">triangular</option>
              <option value="square">square</option>
            </select>
          </label>
          <label style={labelStyle}>
            Spacing (m)
            <input
              type="number"
              step="0.1"
              aria-label="Planting spacing (m)"
              style={inputStyle}
              value={plantingSpacingM}
              onChange={(e) => setPlantingSpacingM(e.target.value)}
            />
          </label>
        </div>
        {l04Error && (
          <p role="alert" style={textWrapStyle} data-l04-error="true">
            {l04Error}
          </p>
        )}
        {l04Res && (
          <div data-l04-total={l04Res.totalScheduleCount}>
            <p role="status" style={textWrapStyle}>
              Total plants: {l04Res.totalScheduleCount} across {l04Res.zones.length} zones (reconciled{" "}
              {l04Res.totalZoneCount} = {l04Res.totalScheduleCount}).
            </p>
            <div style={tableWrapStyle}>
              <table>
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Botanical name</th>
                    <th>Mature ht</th>
                    <th>Stock</th>
                    <th>Count</th>
                  </tr>
                </thead>
                <tbody>
                  {l04Res.schedule.map((row) => (
                    <tr key={`${row.speciesCode}-${row.stockSize}`}>
                      <td>{row.speciesCode}</td>
                      <td>{row.botanicalName}</td>
                      <td>{row.matureHeightM} m</td>
                      <td>{row.stockSize}</td>
                      <td>{row.totalCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* L-05 */}
      <section data-l05-panel="true" style={sectionStyle}>
        <h4>L-05: Irrigation hydraulics</h4>
        <div className="settings-actions" style={wrapStyle}>
          <label style={labelStyle}>
            Supply pressure (kPa)
            <input
              type="number"
              step="10"
              aria-label="Irrigation supply pressure (kPa)"
              style={inputStyle}
              value={supplyKpa}
              onChange={(e) => setSupplyKpa(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Mainline cap (L/min)
            <input
              type="number"
              step="5"
              aria-label="Mainline capacity (L/min)"
              style={inputStyle}
              value={mainlineCapLpm}
              onChange={(e) => setMainlineCapLpm(e.target.value)}
            />
          </label>
        </div>
        {l05Error && (
          <p role="alert" style={textWrapStyle} data-l05-error="true">
            {l05Error}
          </p>
        )}
        {l05Res && (
          <p
            role="status"
            style={textWrapStyle}
            data-l05-flow={l05Res.totalFlowLpm.toFixed(2)}
            data-l05-pressure-ok={String(l05Res.allZonesPressureAdequate)}
            data-l05-capacity-ok={String(l05Res.withinMainlineCapacity)}
          >
            Total flow: {l05Res.totalFlowLpm.toFixed(2)} / {l05Res.mainlineCapacityLpm} L/min (
            {l05Res.withinMainlineCapacity ? "within mainline capacity" : "EXCEEDS capacity"}) · Zones pressure{" "}
            {l05Res.allZonesPressureAdequate ? "adequate" : "LOW"} (min residual{" "}
            {Math.min(...l05Res.zones.map((z) => z.residualKpa)).toFixed(0)} kPa).
          </p>
        )}
      </section>

      {/* L-06 */}
      <section data-l06-panel="true" style={sectionStyle}>
        <h4>L-06: Hardscape paving patterns (300 x 300 mm)</h4>
        <div className="settings-actions" style={wrapStyle}>
          <label style={labelStyle}>
            Paving pattern
            <select
              aria-label="Paving pattern"
              style={wideSelectStyle}
              value={pavingPattern}
              onChange={(e) => setPavingPattern(e.target.value as "running" | "stack")}
            >
              <option value="running">running</option>
              <option value="stack">stack</option>
            </select>
          </label>
          <label style={labelStyle}>
            Zone width (m)
            <input
              type="number"
              step="0.1"
              aria-label="Paving zone width (m)"
              style={inputStyle}
              value={pavingWidthM}
              onChange={(e) => setPavingWidthM(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Zone length (m)
            <input
              type="number"
              step="0.1"
              aria-label="Paving zone length (m)"
              style={inputStyle}
              value={pavingLengthM}
              onChange={(e) => setPavingLengthM(e.target.value)}
            />
          </label>
        </div>
        {l06Error && (
          <p role="alert" style={textWrapStyle} data-l06-error="true">
            {l06Error}
          </p>
        )}
        {l06Res && (
          <p
            role="status"
            style={textWrapStyle}
            data-l06-full={l06Res.fullPavers}
            data-l06-cut={l06Res.cutPavers}
            data-l06-net={l06Res.netAreaM2.toFixed(2)}
          >
            Pattern {l06Res.pattern}: {l06Res.fullPavers} full + {l06Res.cutPavers} cut ({l06Res.totalPavers} total) ·
            Net area {l06Res.netAreaM2.toFixed(2)} m2 · Gross paver area {l06Res.grossPaverAreaM2.toFixed(2)} m2.
          </p>
        )}
      </section>

      {/* L-07 */}
      <section data-l07-panel="true" style={sectionStyle}>
        <h4>L-07: Retaining wall quantities &amp; cross-section</h4>
        <div className="settings-actions" style={wrapStyle}>
          <label style={labelStyle}>
            Base elevation (m)
            <input
              type="number"
              step="0.2"
              aria-label="Retaining wall base elevation (m)"
              style={inputStyle}
              value={wallBaseElevM}
              onChange={(e) => setWallBaseElevM(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Top elevation (m)
            <input
              type="number"
              step="0.2"
              aria-label="Retaining wall top elevation (m)"
              style={inputStyle}
              value={wallTopElevM}
              onChange={(e) => setWallTopElevM(e.target.value)}
            />
          </label>
        </div>
        {l07Error && (
          <p role="alert" style={textWrapStyle} data-l07-error="true">
            {l07Error}
          </p>
        )}
        {l07Res && (
          <div
            data-l07-height={l07Res.retainedHeightM.toFixed(2)}
            data-l07-total-vol={l07Res.totalConcreteVolumeM3.toFixed(2)}
          >
            <p role="status" style={textWrapStyle}>
              Retained height: {l07Res.retainedHeightM.toFixed(2)} m · Face area: {l07Res.faceAreaM2.toFixed(2)} m2 ·
              Stem: {l07Res.stemVolumeM3.toFixed(2)} m3 · Footing: {l07Res.footingVolumeM3.toFixed(2)} m3 · Total:{" "}
              {l07Res.totalConcreteVolumeM3.toFixed(2)} m3.
            </p>
            <RetainingWallDetailSvg
              baseElevationM={l07Res.baseElevationM}
              topElevationM={l07Res.topElevationM}
              retainedHeightM={l07Res.retainedHeightM}
              stemVolumeM3={l07Res.stemVolumeM3}
              footingVolumeM3={l07Res.footingVolumeM3}
              totalConcreteVolumeM3={l07Res.totalConcreteVolumeM3}
              onOpen3D={() =>
                window.dispatchEvent(
                  new CustomEvent("xray:open-engineering-3d", { detail: { discipline: "civil" } })
                )
              }
            />
          </div>
        )}
      </section>

      {/* L-08 */}
      <section data-l08-panel="true" style={sectionStyle}>
        <h4>L-08: Accessible paths, ramps &amp; landings</h4>
        <div className="settings-actions" style={wrapStyle}>
          <label style={labelStyle}>
            Segment kind
            <select
              aria-label="Accessible segment kind"
              style={wideSelectStyle}
              value={accessKind}
              onChange={(e) => setAccessKind(e.target.value as "ramp" | "walkway" | "landing")}
            >
              <option value="ramp">ramp</option>
              <option value="walkway">walkway</option>
              <option value="landing">landing</option>
            </select>
          </label>
          <label style={labelStyle}>
            Criteria preset
            <select
              aria-label="Accessible criteria preset"
              style={wideSelectStyle}
              value={accessCriteria}
              onChange={(e) => setAccessCriteria(e.target.value as AccessibleCriteriaId)}
            >
              <option value="AS-1428.1-2021-AU">AS 1428.1:2021 (Australia)</option>
              <option value="NZS-4121-2001-NZ">NZS 4121:2001 / NZBC D1/AS1 (New Zealand)</option>
              <option value="ISO-21542-2021-INT">ISO 21542:2021 (international)</option>
            </select>
          </label>
          <label style={labelStyle}>
            Run (m)
            <input
              type="number"
              step="0.5"
              aria-label="Accessible run (m)"
              style={inputStyle}
              value={accessRunM}
              onChange={(e) => setAccessRunM(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Rise (m)
            <input
              type="number"
              step="0.05"
              aria-label="Accessible rise (m)"
              style={inputStyle}
              value={accessRiseM}
              onChange={(e) => setAccessRiseM(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Clear width (mm)
            <input
              type="number"
              step="50"
              aria-label="Accessible clear width (mm)"
              style={inputStyle}
              value={accessClearWidthMm}
              onChange={(e) => setAccessClearWidthMm(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Landing length (mm)
            <input
              type="number"
              step="100"
              aria-label="Accessible landing length (mm)"
              style={inputStyle}
              value={accessLandingLengthMm}
              onChange={(e) => setAccessLandingLengthMm(e.target.value)}
            />
          </label>
        </div>
        {l08Error && (
          <p role="alert" style={textWrapStyle} data-l08-error="true">
            {l08Error}
          </p>
        )}
        {l08Res && (
          <div
            data-l08-within={String(l08Res.withinSelectedCriteria)}
            data-l08-criteria={l08Res.criteriaId}
          >
            <p role="status" style={textWrapStyle}>
              Slope: {l08Res.slopeRatio !== null ? `1:${l08Res.slopeRatio.toFixed(1)}` : "flat"} (
              {l08Res.slopePct.toFixed(2)}%) ·{" "}
              {l08Res.withinSelectedCriteria
                ? "Within selected draft geometry thresholds"
                : `Outside thresholds: ${l08Res.findings.join(" ")}`}
            </p>
            <p style={textWrapStyle}>{l08Res.basisNote}</p>
          </div>
        )}
      </section>

      {/* L-09 */}
      <section data-l09-panel="true" style={sectionStyle}>
        <h4>L-09: Street furniture &amp; lighting schedule</h4>
        <div className="settings-actions" style={wrapStyle}>
          <button
            type="button"
            className="pill"
            onClick={() => setIncludeExtraBollard((prev) => !prev)}
          >
            {includeExtraBollard ? "Remove unscheduled bollard" : "Add unscheduled bollard"}
          </button>
        </div>
        <p
          role="status"
          style={textWrapStyle}
          data-l09-reconciled={String(l09Res.reconciled)}
          data-l09-watts={l09Res.totalLuminaireWatts}
        >
          Placed: {l09Res.placedCount} / Scheduled: {l09Res.scheduledCount} · Luminaire load:{" "}
          {l09Res.totalLuminaireWatts} W ·{" "}
          {l09Res.reconciled
            ? "Schedule reconciled"
            : `Unscheduled: ${l09Res.unscheduledPlacedIds.join(", ") || "none"}`}
          .
        </p>
      </section>

      {/* L-10 */}
      <section data-l10-panel="true" style={sectionStyle}>
        <h4>L-10: Arboriculture &amp; Tree Protection Zone (AS 4970:2009 (Australia))</h4>
        <div className="settings-actions" style={wrapStyle}>
          <label style={labelStyle}>
            DBH (mm)
            <input
              type="number"
              step="50"
              aria-label="Tree DBH (mm)"
              style={inputStyle}
              value={treeDbhMm}
              onChange={(e) => setTreeDbhMm(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Nearest works (m)
            <input
              type="number"
              step="0.5"
              aria-label="Nearest works distance (m)"
              style={inputStyle}
              value={treeWorksDistM}
              onChange={(e) => setTreeWorksDistM(e.target.value)}
            />
          </label>
        </div>
        {l10Error && (
          <p role="alert" style={textWrapStyle} data-l10-error="true">
            {l10Error}
          </p>
        )}
        {l10Res && (
          <div data-l10-tpz={l10Res.tpzRadiusM.toFixed(2)} data-l10-encroached={String(l10Res.encroached)}>
            <p role="status" style={textWrapStyle}>
              {l10Res.species} ({l10Res.condition}): TPZ radius {l10Res.tpzRadiusM.toFixed(2)} m (
              {l10Res.tpzAreaM2.toFixed(1)} m2) ·{" "}
              {l10Res.encroached
                ? `ENCROACHED by ${l10Res.encroachmentM.toFixed(2)} m`
                : "No TPZ encroachment"}
              .
            </p>
            <p style={textWrapStyle}>
              {l10Res.basisNote} History: {l10Res.decisionHistory.map((h) => `${h.date}: ${h.decision} (${h.arborist})`).join("; ")}
            </p>
          </div>
        )}
      </section>

      {/* L-11 */}
      <section data-l11-panel="true" style={sectionStyle}>
        <h4>L-11: Erosion, sediment &amp; WSUD sizing</h4>
        <div className="settings-actions" style={wrapStyle}>
          <label style={labelStyle}>
            Construction stage
            <select
              aria-label="Erosion stage"
              style={wideSelectStyle}
              value={erosionStage}
              onChange={(e) => setErosionStage(e.target.value as ErosionStage)}
            >
              <option value="clearing-bulk-earthworks">clearing-bulk-earthworks</option>
              <option value="stabilised-landscape">stabilised-landscape</option>
            </select>
          </label>
          <label style={labelStyle}>
            Design rainfall (mm)
            <input
              type="number"
              step="5"
              aria-label="WSUD design rainfall (mm)"
              style={inputStyle}
              value={designRainfallMm}
              onChange={(e) => setDesignRainfallMm(e.target.value)}
            />
          </label>
        </div>
        {l11Error && (
          <p role="alert" style={textWrapStyle} data-l11-error="true">
            {l11Error}
          </p>
        )}
        {l11Res && (
          <p
            role="status"
            style={textWrapStyle}
            data-l11-basin={l11Res.basinVolumeM3.toFixed(1)}
            data-l11-wsud={l11Res.wsudBioretentionM2.toFixed(1)}
          >
            Sediment basin: {l11Res.basinVolumeM3.toFixed(1)} m3 · WSUD bioretention:{" "}
            {l11Res.wsudBioretentionM2.toFixed(1)} m2 · {l11Res.treatmentAssumptions.summary}
          </p>
        )}
      </section>

      {/* L-12 */}
      <section data-l12-panel="true" style={sectionStyle}>
        <h4>L-12: Playground fall-zone clearances</h4>
        <div className="settings-actions" style={wrapStyle}>
          <label style={labelStyle}>
            Swing clearance (m)
            <input
              type="number"
              step="0.1"
              aria-label="Swing actual clearance (m)"
              style={inputStyle}
              value={swingClearanceM}
              onChange={(e) => setSwingClearanceM(e.target.value)}
            />
          </label>
        </div>
        {l12Error && (
          <p role="alert" style={textWrapStyle} data-l12-error="true">
            {l12Error}
          </p>
        )}
        {l12Res && (
          <div data-l12-all-within={String(l12Res.allWithinClearance)} data-l12-deficits={l12Res.deficitCount}>
            <p role="status" style={textWrapStyle}>
              Equipment audited: {l12Res.items.length} · Deficits: {l12Res.deficitCount} (
              {l12Res.items.map((i) => `${i.equipmentId}: ${i.clearanceDeficitM.toFixed(2)} m`).join("; ")}).
            </p>
          </div>
        )}
      </section>

      {/* L-13 */}
      <section data-l13-panel="true" style={sectionStyle}>
        <h4>L-13: Habitat &amp; biodiversity schedule</h4>
        <div className="settings-actions" style={wrapStyle}>
          <label style={labelStyle}>
            Patch 1 area (ha)
            <input
              type="number"
              step="0.1"
              aria-label="Habitat patch 1 area (ha)"
              style={inputStyle}
              value={habitatAreaHa}
              onChange={(e) => setHabitatAreaHa(e.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Condition score (0-1)
            <input
              type="number"
              step="0.05"
              aria-label="Habitat patch 1 condition score"
              style={inputStyle}
              value={habitatCondition}
              onChange={(e) => setHabitatCondition(e.target.value)}
            />
          </label>
        </div>
        {l13Error && (
          <p role="alert" style={textWrapStyle} data-l13-error="true">
            {l13Error}
          </p>
        )}
        {l13Res && (
          <p
            role="status"
            style={textWrapStyle}
            data-l13-total-ha={l13Res.totalAreaHa.toFixed(2)}
            data-l13-habitat-ha={l13Res.totalHabitatHectares.toFixed(3)}
          >
            Total area: {l13Res.totalAreaHa.toFixed(2)} ha · Habitat hectares:{" "}
            {l13Res.totalHabitatHectares.toFixed(3)} · Method: {l13Res.assessmentMethods.join(", ")}.
          </p>
        )}
      </section>

      {/* L-14 */}
      <section data-l14-panel="true" style={sectionStyle}>
        <h4>L-14: Landscape maintenance handover</h4>
        <div className="settings-actions" style={wrapStyle}>
          <button type="button" className="pill" onClick={() => setCoverZone2((prev) => !prev)}>
            {coverZone2 ? "Remove IRR-ZONE-2 warranty record" : "Link IRR-ZONE-2 warranty record"}
          </button>
        </div>
        <p
          role="status"
          style={textWrapStyle}
          data-l14-complete={String(l14Res.handoverComplete)}
          data-l14-uncovered={l14Res.uncoveredAssetIds.join(",")}
        >
          Covered assets: {l14Res.coveredAssetIds.length}/{l14Res.installedAssetIds.length} · Uncovered:{" "}
          {l14Res.uncoveredAssetIds.join(", ") || "none"} · {l14Res.records.length} warranty/care record(s).
        </p>
      </section>
    </div>
  );
}
