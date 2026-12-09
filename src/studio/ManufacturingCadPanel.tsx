import { useState, type CSSProperties } from "react";
import {
  buildWeldmentCutList,
  calculateSheetMetalFlatPattern,
  evaluateAssemblyMotionAndInterference,
  evaluateMetrologyInspection,
  generateCabinetManufacturePackage,
  generateFanucGcode,
  nestSheetPartsWithGrain,
  regenerateParametricPlate,
  releaseManufacturingPackage,
  resolveVariantBom,
  simulateAndVerifyGcode,
  validateAdditiveBuildPrep,
  validateFixtureSetup,
  validateGdtCallout,
  verifyReleasedPackage,
  verifyWeldMapTraceability,
  type CamMoveInput,
  type GdtCalloutInput,
  type NestPartInput,
  type VariantBomCatalogEntry,
  type WeldmentMemberInput,
  type WeldTraceabilityInput,
} from "./manufacturingCad";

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

const ROW_STYLE: CSSProperties = {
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

const WELDMENT_MEMBERS: readonly WeldmentMemberInput[] = [
  { memberId: "WM-01", profile: "75x50x3 RHS", centerLengthMm: 1200, startAngleDeg: 45, endAngleDeg: 45, profileDepthMm: 75 },
  { memberId: "WM-02", profile: "75x50x3 RHS", centerLengthMm: 1200, startAngleDeg: 45, endAngleDeg: 45, profileDepthMm: 75 },
  { memberId: "WM-03", profile: "75x50x3 RHS", centerLengthMm: 800, startAngleDeg: 0, endAngleDeg: 45, profileDepthMm: 75 },
];

const VARIANT_CATALOG: readonly VariantBomCatalogEntry[] = [
  { partNumber: "PN-BASE-FRAME", name: "Main Welded Frame", qty: 1, optionGroup: "base", optionValue: null },
  { partNumber: "PN-FAST-M10", name: "M10 Hex Bolt Kit", qty: 8, optionGroup: "base", optionValue: null },
  { partNumber: "PN-FINISH-GALV", name: "Hot-Dip Galvanised Coat", qty: 1, optionGroup: "finish", optionValue: "galv" },
  { partNumber: "PN-FINISH-POWDER", name: "Monument Powder Coat", qty: 1, optionGroup: "finish", optionValue: "powder" },
  { partNumber: "PN-DRIVE-AUTO", name: "24V Brushless Actuator", qty: 1, optionGroup: "drive", optionValue: "auto" },
  { partNumber: "PN-DRIVE-MANUAL", name: "Manual Latch Handle", qty: 1, optionGroup: "drive", optionValue: "manual" },
];

const BASE_NEST_PARTS: readonly NestPartInput[] = [
  { id: "P-1", widthMm: 1100, heightMm: 600, grainLocked: true },
  { id: "P-2", widthMm: 900, heightMm: 500, grainLocked: false },
  { id: "P-3", widthMm: 1000, heightMm: 550, grainLocked: false },
  { id: "P-4", widthMm: 850, heightMm: 450, grainLocked: true },
];

const BASE_CAM_MOVES: readonly CamMoveInput[] = [
  { type: "rapid", x: 10, y: 10, z: 25 },
  { type: "feed", x: 10, y: 10, z: -5, feedMmMin: 600 },
  { type: "feed", x: 120, y: 10, z: -5 },
  { type: "feed", x: 120, y: 80, z: -5 },
  { type: "rapid", x: 120, y: 80, z: 25 },
];

const BASE_WELDS: readonly WeldTraceabilityInput[] = [
  {
    weldId: "W-01",
    wpsNumber: "WPS-GMAW-01",
    welderStamp: "WS-402",
    materialHeatNo: "HT-88412",
    serialNo: "SN-2026-001",
    ndtMethod: "VT",
    ndtStatus: "accepted",
  },
  {
    weldId: "W-02",
    wpsNumber: "WPS-GMAW-01",
    welderStamp: "WS-402",
    materialHeatNo: "HT-88412",
    serialNo: "SN-2026-001",
    ndtMethod: "UT",
    ndtStatus: "accepted",
  },
];

export function ManufacturingCadPanel() {
  // M-01: Parametric plate
  const [holeDiaText, setHoleDiaText] = useState("24");
  const [filletRadText, setFilletRadText] = useState("10");
  const holeDia = Number.isFinite(Number(holeDiaText)) && Number(holeDiaText) > 0 ? Number(holeDiaText) : 24;
  const filletRad = Number.isFinite(Number(filletRadText)) && Number(filletRadText) > 0 ? Number(filletRadText) : 10;
  const m01Result = regenerateParametricPlate({
    lengthMm: 200,
    widthMm: 100,
    thicknessMm: 10,
    holeDiameterMm: holeDia,
    edgeMarginMm: 15,
    filletRadiusMm: filletRad,
  });

  // M-02: Assembly motion & interference
  const [slideTravelText, setSlideTravelText] = useState("110");
  const slideTravel = Number.isFinite(Number(slideTravelText)) ? Number(slideTravelText) : 110;
  const m02Result = evaluateAssemblyMotionAndInterference(
    { id: "BRACKET-A", size: { x: 80, y: 60, z: 40 }, origin: { x: 0, y: 0, z: 0 } },
    {
      id: "CARRIAGE-B",
      size: { x: 60, y: 60, z: 40 },
      baseOrigin: { x: 0, y: 0, z: 0 },
      slideAxis: "x",
      slideTravelMm: slideTravel,
    },
  );

  // M-03: GD&T callouts
  const [gdtIncludeInvalid, setGdtIncludeInvalid] = useState(false);
  const gdtCallouts: readonly GdtCalloutInput[] = gdtIncludeInvalid
    ? [
        {
          calloutId: "GD-01",
          featureId: "FACE-TOP",
          symbol: "flatness",
          toleranceMm: 0.05,
          datumRefs: ["A"],
          materialCondition: "RFS",
        },
        {
          calloutId: "GD-02",
          featureId: "BORE-1",
          symbol: "position",
          toleranceMm: 0.1,
          datumRefs: ["A", "Z"],
          materialCondition: "MMC",
        },
      ]
    : [
        {
          calloutId: "GD-01",
          featureId: "FACE-TOP",
          symbol: "flatness",
          toleranceMm: 0.05,
          datumRefs: [],
          materialCondition: "RFS",
        },
        {
          calloutId: "GD-02",
          featureId: "BORE-1",
          symbol: "position",
          toleranceMm: 0.1,
          datumRefs: ["A", "B"],
          materialCondition: "MMC",
        },
      ];
  const m03Result = validateGdtCallout(gdtCallouts, ["FACE-TOP", "BORE-1"], ["A", "B"]);

  // M-04: Sheet metal flat pattern
  const [bendAngleText, setBendAngleText] = useState("90");
  const parsedAngle = Number.isFinite(Number(bendAngleText)) ? Number(bendAngleText) : 90;
  let m04Result: ReturnType<typeof calculateSheetMetalFlatPattern> | null = null;
  let m04Error: string | null = null;
  try {
    m04Result = calculateSheetMetalFlatPattern({
      leg1OutsideMm: 60,
      leg2OutsideMm: 45,
      thicknessMm: 3,
      insideRadiusMm: 3,
      bendAngleDeg: parsedAngle,
      kFactor: 0.4,
    });
  } catch (err) {
    m04Error = err instanceof Error ? err.message : String(err);
  }

  // M-05: Weldment cut list
  const [extraBrace, setExtraBrace] = useState(false);
  const m05Members: readonly WeldmentMemberInput[] = extraBrace
    ? [
        ...WELDMENT_MEMBERS,
        { memberId: "WM-04", profile: "75x50x3 RHS", centerLengthMm: 800, startAngleDeg: 0, endAngleDeg: 45, profileDepthMm: 75 },
      ]
    : WELDMENT_MEMBERS;
  const m05Result = buildWeldmentCutList(m05Members);

  // M-06: Cabinet joinery
  const [doorCount, setDoorCount] = useState<0 | 1 | 2>(2);
  const [shelfCount, setShelfCount] = useState(3);
  const m06Result = generateCabinetManufacturePackage({
    widthMm: 900,
    heightMm: 1400,
    depthMm: 580,
    boardThickMm: 18,
    shelfCount,
    doorCount,
  });

  // M-07: Variant BOM
  const [finishOpt, setFinishOpt] = useState<"galv" | "powder">("galv");
  const [driveOpt, setDriveOpt] = useState<"auto" | "manual">("auto");
  const m07Result = resolveVariantBom(VARIANT_CATALOG, { finish: finishOpt, drive: driveOpt });

  // M-08: Nesting & stock optimization
  const [kerfText, setKerfText] = useState("4");
  const parsedKerf = Number.isFinite(Number(kerfText)) && Number(kerfText) >= 0 ? Number(kerfText) : 4;
  const m08Result = nestSheetPartsWithGrain(BASE_NEST_PARTS, {
    widthMm: 2400,
    heightMm: 1200,
    kerfMm: parsedKerf,
    minRemnantAreaMm2: 150000,
  });

  // M-09: CAM toolpaths & Fanuc post + simulator
  const [injectRapidCrash, setInjectRapidCrash] = useState(false);
  const postConfig = {
    machineId: "HAAS-VF2-01",
    safeZMm: 15,
    maxFeedMmMin: 2400,
    stockBounds: { minX: 0, minY: 0, maxX: 300, maxY: 200, minZ: -15 },
  };
  const camMoves: readonly CamMoveInput[] = injectRapidCrash
    ? [
        { type: "rapid", x: 10, y: 10, z: -2 },
        ...BASE_CAM_MOVES.slice(1),
      ]
    : BASE_CAM_MOVES;
  const generatedGcode = generateFanucGcode(camMoves, postConfig);
  const m09Report = simulateAndVerifyGcode(generatedGcode, postConfig);

  // M-10: Additive manufacturing prep
  const [buildOrientation, setBuildOrientation] = useState<"flat-XY" | "upright-Z">("flat-XY");
  const [minWallText, setMinWallText] = useState("1.5");
  const parsedWall = Number.isFinite(Number(minWallText)) && Number(minWallText) > 0 ? Number(minWallText) : 1.5;
  const m10Result = validateAdditiveBuildPrep(
    {
      xMm: 180,
      yMm: 240,
      zMm: 95,
      minWallMm: parsedWall,
      maxOverhangDeg: 52,
      buildOrientation,
    },
    {
      maxX: 250,
      maxY: 210,
      maxZ: 250,
      processMinWallMm: 1.2,
      supportThresholdDeg: 45,
    },
  );

  // M-11: Tooling, jigs & fixtures
  const [collinearDatums, setCollinearDatums] = useState(false);
  const m11Result = validateFixtureSetup({
    fixtureId: "FIX-MILL-04",
    datumPoints: collinearDatums
      ? [
          { x: 0, y: 0, z: 0 },
          { x: 50, y: 0, z: 0 },
          { x: 100, y: 0, z: 0 },
        ]
      : [
          { x: 0, y: 0, z: 0 },
          { x: 150, y: 0, z: 0 },
          { x: 0, y: 120, z: 0 },
        ],
    clamps: [
      { id: "CLAMP-L", boxMin: { x: 0, y: 0, z: 0 }, boxMax: { x: 25, y: 25, z: 30 } },
      { id: "CLAMP-R", boxMin: { x: 175, y: 95, z: 0 }, boxMax: { x: 200, y: 120, z: 30 } },
    ],
    toolSweptBox: { min: { x: 40, y: 35, z: -5 }, max: { x: 160, y: 85, z: 40 } },
    minClearanceMm: 10,
  });

  // M-12: Weld maps & traceability
  const [weldNdtOverride, setWeldNdtOverride] = useState<"accepted" | "rejected">("accepted");
  const m12Result = verifyWeldMapTraceability([
    BASE_WELDS[0],
    { ...BASE_WELDS[1], ndtStatus: weldNdtOverride },
  ]);

  // M-13: Metrology inspection
  const [measuredBoreText, setMeasuredBoreText] = useState("25.018");
  const measuredBore = Number.isFinite(Number(measuredBoreText)) ? Number(measuredBoreText) : 25.018;
  const m13Result = evaluateMetrologyInspection([
    { featureId: "BORE-MAIN", nominalMm: 25.0, lowerTolMm: -0.02, upperTolMm: 0.03, measuredMm: measuredBore },
    { featureId: "LEN-TOTAL", nominalMm: 200.0, lowerTolMm: -0.1, upperTolMm: 0.1, measuredMm: 200.04 },
  ]);

  // M-14: Engineering change & frozen release
  const [draftRev, setDraftRev] = useState("Rev B");
  const [releasedPkg, setReleasedPkg] = useState(() =>
    releaseManufacturingPackage(
      "Rev A",
      [
        { partNumber: "PN-BASE-FRAME", qty: 1 },
        { partNumber: "PN-FAST-M10", qty: 8 },
      ],
      generatedGcode,
    ),
  );
  const m14Verify = verifyReleasedPackage(releasedPkg);

  return (
    <div style={PANEL_STYLE} data-manufacturing-cad-panel="true">
      <h3>Module M · Manufacturing, Mechanical Design &amp; Fabrication</h3>

      <aside
        data-m-authority-note="true"
        style={{
          ...CARD_STYLE,
          background: "var(--color-context-surface, #faf8f3)",
          color: "var(--color-ink, #1c1812)",
          fontSize: "0.85rem",
        }}
      >
        <strong>Jurisdiction &amp; Authority Reference Aid (Australia vs New Zealand):</strong>{" "}
        <strong>Joint Australia/New Zealand:</strong>{" "}
        AS/NZS 3678:2016 (Australia/New Zealand) Structural Steel Plates Gr250, AS/NZS 1163:2016 (Australia/New Zealand) RHS, AS/NZS 1554.1:2014 (Australia/New Zealand) Welding &amp; NDT, AS/NZS 4024.1201:2019 (Australia/New Zealand) Machinery Safety, AS/NZS 4386:2018 (Australia/New Zealand) Joinery, AS/NZS 5131:2016 (Australia/New Zealand) Construction Category (CC2/CC3), ISO 128-3:2022, ISO 2768-mK, and ISO 6983-1:2009 Fanuc G-Code (Australia/New Zealand).{" "}
        <strong>Australia:</strong>{" "}
        AS 1100.101:1992 (Australia) &amp; AS 4100:2020 (Australia) Clause 9.6 edge margins with RPEQ shop-drawing sign-off.{" "}
        <strong>New Zealand:</strong>{" "}
        NZS 3404:1997 (New Zealand) Clause 9.6 edge distance with SFC (New Zealand Steel Fabrication scheme) &amp; CPEng PS1/PS3 Producer Statements for BCA review.{" "}
        Do not apply Australia-only AS 4100:2020 (Australia) to New Zealand assemblies.{" "}
        This module is a draft CAM reference aid only and does not certify machine safety, NDT, or structural fabrication without qualified engineer review.
      </aside>

      {/* M-01 */}
      <section data-m01-panel="true" style={CARD_STYLE}>
        <h4>M-01: Parametric parts &amp; feature history</h4>
        <div style={ROW_STYLE}>
          <label>
            Hole dia (mm)
            <input
              type="number"
              aria-label="Parametric hole diameter mm"
              value={holeDiaText}
              onChange={(e) => setHoleDiaText(e.target.value)}
            />
          </label>
          <label>
            Fillet R (mm)
            <input
              type="number"
              aria-label="Parametric fillet radius mm"
              value={filletRadText}
              onChange={(e) => setFilletRadText(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="pill"
            onClick={() => {
              setHoleDiaText("80");
              setFilletRadText("10");
            }}
          >
            Trigger hole failure
          </button>
          <button
            type="button"
            className="pill"
            onClick={() => {
              setHoleDiaText("24");
              setFilletRadText("10");
            }}
          >
            Restore valid plate
          </button>
        </div>
        <p role="status">
          Status: <strong data-m01-ok={String(m01Result.ok)}>{m01Result.ok ? "regenerated" : `failed (${m01Result.failedFeature})`}</strong>
          {m01Result.ok ? (
            <>
              {" "}· Volume: <strong>{m01Result.volumeMm3.toFixed(1)} mm³</strong> · Mass:{" "}
              <strong>{m01Result.massKg.toFixed(3)} kg</strong>
            </>
          ) : (
            <> · Reason: {m01Result.reason}</>
          )}
        </p>
      </section>

      {/* M-02 */}
      <section data-m02-panel="true" style={CARD_STYLE}>
        <h4>M-02: Assemblies, mates &amp; 3D interference</h4>
        <div style={ROW_STYLE}>
          <label>
            Slide travel X (mm)
            <input
              type="number"
              aria-label="Assembly slide travel mm"
              value={slideTravelText}
              onChange={(e) => setSlideTravelText(e.target.value)}
            />
          </label>
          <button type="button" className="pill" onClick={() => setSlideTravelText("40")}>
            Test collision (40 mm)
          </button>
          <button type="button" className="pill" onClick={() => setSlideTravelText("110")}>
            Test clearance (110 mm)
          </button>
        </div>
        <p role="status">
          Colliding: <strong data-m02-colliding={String(m02Result.colliding)}>{String(m02Result.colliding)}</strong> ·
          3D Clearance: <strong data-m02-clearance={m02Result.clearanceMm.toFixed(3)}>{m02Result.clearanceMm.toFixed(2)} mm</strong> ·
          Penetration: [{m02Result.penetrationMm.map((v) => v.toFixed(1)).join(", ")}] mm
        </p>
      </section>

      {/* M-03 */}
      <section data-m03-panel="true" style={CARD_STYLE}>
        <h4>M-03: Tolerances &amp; GD&amp;T datum bindings</h4>
        <div style={ROW_STYLE}>
          <button type="button" className="pill" onClick={() => setGdtIncludeInvalid((v) => !v)}>
            {gdtIncludeInvalid ? "Use valid GD&T bindings" : "Inject invalid datum binding"}
          </button>
        </div>
        <p role="status">
          GD&amp;T valid: <strong data-m03-valid={String(m03Result.valid)}>{String(m03Result.valid)}</strong> ({m03Result.validCount}/{m03Result.results.length} callouts)
        </p>
      </section>

      {/* M-04 */}
      <section data-m04-panel="true" style={CARD_STYLE}>
        <h4>M-04: Sheet metal &amp; flat patterns</h4>
        <div style={ROW_STYLE}>
          <label>
            Bend angle (deg)
            <input
              type="number"
              aria-label="Sheet metal bend angle deg"
              value={bendAngleText}
              onChange={(e) => setBendAngleText(e.target.value)}
            />
          </label>
          <button type="button" className="pill" onClick={() => setBendAngleText("135")}>
            Obtuse 135°
          </button>
          <button type="button" className="pill" onClick={() => setBendAngleText("90")}>
            90°
          </button>
        </div>
        {m04Result ? (
          <p role="status">
            Outside setback: <strong>{m04Result.outsideSetbackMm.toFixed(3)} mm</strong> ·
            BA: <strong>{m04Result.bendAllowanceMm.toFixed(3)} mm</strong> ·
            BD: <strong>{m04Result.bendDeductionMm.toFixed(3)} mm</strong> ·
            Flat length: <strong data-m04-flat={m04Result.flatPatternLengthMm.toFixed(3)}>{m04Result.flatPatternLengthMm.toFixed(3)} mm</strong>
          </p>
        ) : (
          <p role="alert" data-m04-error="true">{m04Error}</p>
        )}
      </section>

      {/* M-05 */}
      <section data-m05-panel="true" style={CARD_STYLE}>
        <h4>M-05: Weldments &amp; structural cut list</h4>
        <div style={ROW_STYLE}>
          <button type="button" className="pill" onClick={() => setExtraBrace((v) => !v)}>
            {extraBrace ? "Remove duplicate brace" : "Add matching brace"}
          </button>
        </div>
        <p role="status">
          Members: <strong>{m05Result.totalMembers}</strong> · BOM groups: <strong>{m05Result.consolidatedBom.length}</strong> ·
          Total cut length: <strong data-m05-total={m05Result.totalCutLengthMm.toFixed(2)}>{m05Result.totalCutLengthMm.toFixed(2)} mm</strong>
        </p>
      </section>

      {/* M-06 */}
      <section data-m06-panel="true" style={CARD_STYLE}>
        <h4>M-06: Joinery &amp; cabinet manufacture</h4>
        <div style={ROW_STYLE}>
          <label>
            Doors
            <select
              aria-label="Cabinet door count"
              value={doorCount}
              onChange={(e) => setDoorCount(Number(e.target.value) as 0 | 1 | 2)}
            >
              <option value={0}>0</option>
              <option value={1}>1</option>
              <option value={2}>2</option>
            </select>
          </label>
          <label>
            Shelves
            <input
              type="number"
              min={0}
              max={10}
              aria-label="Cabinet shelf count"
              value={shelfCount}
              onChange={(e) => setShelfCount(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
            />
          </label>
        </div>
        <p role="status">
          Panels: <strong data-m06-panels={m06Result.totalPanelCount}>{m06Result.totalPanelCount}</strong> ·
          Edge tape: <strong>{m06Result.totalEdgeTapeLengthMm.toFixed(0)} mm</strong> ·
          Hinges: <strong>{m06Result.hardware.hinges}</strong> ·
          Shelf pins: <strong>{m06Result.hardware.shelfPins}</strong> ·
          32 mm drill holes: <strong>{m06Result.drillingPoints32mm.length}</strong>
        </p>
      </section>

      {/* M-07 */}
      <section data-m07-panel="true" style={CARD_STYLE}>
        <h4>M-07: Part numbers, BOM &amp; configurations</h4>
        <div style={ROW_STYLE}>
          <label>
            Finish
            <select
              aria-label="BOM finish option"
              value={finishOpt}
              onChange={(e) => setFinishOpt(e.target.value as "galv" | "powder")}
            >
              <option value="galv">galv</option>
              <option value="powder">powder</option>
            </select>
          </label>
          <label>
            Drive
            <select
              aria-label="BOM drive option"
              value={driveOpt}
              onChange={(e) => setDriveOpt(e.target.value as "auto" | "manual")}
            >
              <option value="auto">auto</option>
              <option value="manual">manual</option>
            </select>
          </label>
        </div>
        <p role="status">
          Resolved lines: <strong data-m07-lines={m07Result.totalLines}>{m07Result.totalLines}</strong> ·
          Excluded variants: <strong>{m07Result.excludedCount}</strong> ·
          Parts: {m07Result.items.map((i) => i.partNumber).join(", ")}
        </p>
      </section>

      {/* M-08 */}
      <section data-m08-panel="true" style={CARD_STYLE}>
        <h4>M-08: Nesting &amp; stock optimization</h4>
        <div style={ROW_STYLE}>
          <label>
            Kerf (mm)
            <input
              type="number"
              min={0}
              step="0.5"
              aria-label="Nesting kerf mm"
              value={kerfText}
              onChange={(e) => setKerfText(e.target.value)}
            />
          </label>
        </div>
        <p role="status">
          Sheets: <strong data-m08-sheets={m08Result.sheetCount}>{m08Result.sheetCount}</strong> ·
          Yield: <strong data-m08-yield={m08Result.yieldPct.toFixed(2)}>{m08Result.yieldPct.toFixed(2)}%</strong> ·
          Kerf: <strong>{m08Result.kerfAreaMm2.toFixed(0)} mm²</strong> ·
          Reusable remnant: <strong>{m08Result.reusableRemnantMm2.toFixed(0)} mm²</strong> ·
          Scrap: <strong>{m08Result.scrapMm2.toFixed(0)} mm²</strong>
        </p>
        <div style={TABLE_WRAP_STYLE}>
          <table>
            <thead>
              <tr>
                <th>Part</th>
                <th>Sheet</th>
                <th>X, Y (mm)</th>
                <th>Size (mm)</th>
                <th>Rotated</th>
              </tr>
            </thead>
            <tbody>
              {m08Result.placements.map((p) => (
                <tr key={p.partId}>
                  <td>{p.partId}</td>
                  <td>{p.sheetIndex + 1}</td>
                  <td>{p.xMm}, {p.yMm}</td>
                  <td>{p.placedWidthMm} × {p.placedHeightMm}</td>
                  <td>{p.rotated90 ? "90°" : "0°"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* M-09 */}
      <section data-m09-panel="true" style={CARD_STYLE}>
        <h4>M-09: CAM toolpaths &amp; Fanuc post verification</h4>
        <div style={ROW_STYLE}>
          <button type="button" className="pill" onClick={() => setInjectRapidCrash((v) => !v)}>
            {injectRapidCrash ? "Restore safe rapid height" : "Inject rapid plunge (Z < safeZ)"}
          </button>
        </div>
        <p role="status">
          Simulator status: <strong data-m09-ok={String(m09Report.ok)}>{m09Report.ok ? "verified" : "flagged"}</strong> ·
          Machine ID: <strong>{postConfig.machineId}</strong> ·
          Cut distance: <strong>{m09Report.cutDistanceMm.toFixed(1)} mm</strong> ·
          Cycle time: <strong>{m09Report.cycleTimeMin.toFixed(3)} min</strong>
        </p>
        {m09Report.violations.length > 0 && (
          <p role="alert" data-m09-violations={m09Report.violations.length}>
            {m09Report.violations.join(" | ")}
          </p>
        )}
      </section>

      {/* M-10 */}
      <section data-m10-panel="true" style={CARD_STYLE}>
        <h4>M-10: Additive manufacturing preparation</h4>
        <div style={ROW_STYLE}>
          <label>
            Orientation
            <select
              aria-label="Additive build orientation"
              value={buildOrientation}
              onChange={(e) => setBuildOrientation(e.target.value as "flat-XY" | "upright-Z")}
            >
              <option value="flat-XY">flat-XY</option>
              <option value="upright-Z">upright-Z</option>
            </select>
          </label>
          <label>
            Min wall (mm)
            <input
              type="number"
              step="0.1"
              aria-label="Additive min wall mm"
              value={minWallText}
              onChange={(e) => setMinWallText(e.target.value)}
            />
          </label>
        </div>
        <p role="status">
          Fits volume: <strong data-m10-fits={String(m10Result.fitsVolume)}>{String(m10Result.fitsVolume)}</strong> ·
          Wall ok: <strong>{String(m10Result.wallThicknessOk)}</strong> ·
          Supports required: <strong>{String(m10Result.supportsRequired)}</strong> ·
          Oriented: {m10Result.orientedSizeMm.x} × {m10Result.orientedSizeMm.y} × {m10Result.orientedSizeMm.z} mm
        </p>
      </section>

      {/* M-11 */}
      <section data-m11-panel="true" style={CARD_STYLE}>
        <h4>M-11: Tooling, jigs &amp; 3-2-1 fixtures</h4>
        <div style={ROW_STYLE}>
          <button type="button" className="pill" onClick={() => setCollinearDatums((v) => !v)}>
            {collinearDatums ? "Restore non-collinear locators" : "Test collinear datum points"}
          </button>
        </div>
        <p role="status">
          Setup valid: <strong data-m11-ok={String(m11Result.ok)}>{String(m11Result.ok)}</strong> ·
          Datum triangle area: <strong>{m11Result.datumTriangleAreaMm2.toFixed(1)} mm²</strong> ·
          Min clamp clearance: <strong>{Math.min(...m11Result.clampResults.map((c) => c.clearanceMm)).toFixed(2)} mm</strong>
        </p>
      </section>

      {/* M-12 */}
      <section data-m12-panel="true" style={CARD_STYLE}>
        <h4>M-12: Weld maps &amp; traceability</h4>
        <div style={ROW_STYLE}>
          <button
            type="button"
            className="pill"
            onClick={() => setWeldNdtOverride((s) => (s === "accepted" ? "rejected" : "accepted"))}
          >
            {weldNdtOverride === "accepted" ? "Flag W-02 UT rejected" : "Mark W-02 UT accepted"}
          </button>
        </div>
        <p role="status">
          Release allowed: <strong data-m12-release={String(m12Result.releaseAllowed)}>{String(m12Result.releaseAllowed)}</strong> ·
          Accepted: <strong>{m12Result.acceptedCount}/{m12Result.totalWelds}</strong> ·
          Rejected: {m12Result.rejectedWeldIds.join(", ") || "none"}
        </p>
      </section>

      {/* M-13 */}
      <section data-m13-panel="true" style={CARD_STYLE}>
        <h4>M-13: Quality inspection &amp; metrology</h4>
        <div style={ROW_STYLE}>
          <label>
            Measured BORE-MAIN (mm)
            <input
              type="number"
              step="0.005"
              aria-label="Measured bore mm"
              value={measuredBoreText}
              onChange={(e) => setMeasuredBoreText(e.target.value)}
            />
          </label>
        </div>
        <p role="status">
          All passed: <strong data-m13-passed={String(m13Result.allPassed)}>{String(m13Result.allPassed)}</strong> ·
          Pass count: <strong>{m13Result.passCount}/{m13Result.totalFeatures}</strong> ·
          Max |deviation|: <strong>{m13Result.maxAbsDeviationMm.toFixed(4)} mm</strong>
        </p>
      </section>

      {/* M-14 */}
      <section data-m14-panel="true" style={CARD_STYLE}>
        <h4>M-14: Engineering change &amp; immutable release</h4>
        <div style={ROW_STYLE}>
          <label>
            Working draft rev
            <input
              aria-label="Working draft revision"
              value={draftRev}
              onChange={(e) => setDraftRev(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="pill"
            onClick={() =>
              setReleasedPkg(
                releaseManufacturingPackage(
                  draftRev,
                  m07Result.items.map((i) => ({ partNumber: i.partNumber, qty: i.qty })),
                  generatedGcode,
                ),
              )
            }
          >
            Release snapshot
          </button>
        </div>
        <p role="status">
          Released rev: <strong data-m14-rev={releasedPkg.partRev}>{releasedPkg.partRev}</strong> ·
          Digest intact: <strong data-m14-valid={String(m14Verify.valid)}>{String(m14Verify.valid)}</strong> ·
          SHA-256: <code data-m14-digest={releasedPkg.packageDigest}>{releasedPkg.packageDigest.slice(0, 16)}…</code>
        </p>
      </section>
    </div>
  );
}
