import { useState, type CSSProperties } from "react";
import {
  adjustClosedTraverseBowditch,
  buildConstrainedTinSurface,
  calculateOrthophotoGsd,
  compareDeformationEpochs,
  exportStakeoutPoints,
  extractContoursAndSpotElevation,
  fitControlRegistration2D,
  importSurveyPointsCsv,
  ingestGnssTotalStationObs,
  parseObsExchange,
  queryGisLayerFeatures,
  recordScanToModelObject,
  serializeObsExchange,
  solveCogoParcel,
  streamIndexPointCloud,
  transformHelmert2DAndGeoid,
  verifyStakeoutReadback,
  type GisLayerFeature,
  type GnssTotalStationObservation,
  type Point2D,
  type Point3D,
  type StakeoutPoint,
  type SurveyLengthUnit,
} from "./geospatialSurvey";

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

const CONTROLS_STYLE: CSSProperties = {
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

const INPUT_STYLE: CSSProperties = {
  maxWidth: "100%",
  minWidth: 0,
  boxSizing: "border-box",
};

const DEFAULT_SURVEY_CSV = [
  "pointId,E,N,Z,code,description",
  'BM-01,500100.250,6958200.400,14.820,BM,"Brass plaque, north kerb"',
  'SP-02,500125.500,6958215.100,15.105,FENCE,"Corner post, timber & steel"',
  'SP-03,500140.000,6958195.750,14.640,KERB,"Gutter invert, chainage 40"',
].join("\n");

const SAMPLE_GNSS_OBS: readonly GnssTotalStationObservation[] = [
  {
    obsId: "OBS-01",
    instrument: "GNSS",
    fixStatus: "RTK-Fixed",
    pdop: 1.6,
    hrmsM: 0.012,
    vrmsM: 0.019,
    ppm: 1.0,
    satellites: 16,
  },
  {
    obsId: "OBS-02",
    instrument: "GNSS",
    fixStatus: "RTK-Float",
    pdop: 2.1,
    hrmsM: 0.045,
    vrmsM: 0.08,
    ppm: 1.5,
    satellites: 11,
  },
  {
    obsId: "OBS-03",
    instrument: "TotalStation",
    fixStatus: "Prism-Lock",
    pdop: 1.0,
    hrmsM: 0.004,
    vrmsM: 0.005,
    ppm: 2.0,
    satellites: 0,
  },
];

const TIN_VERTICES: readonly Point3D[] = [
  { x: 0, y: 0, z: 10 },
  { x: 20, y: 0, z: 10 },
  { x: 20, y: 20, z: 14 },
  { x: 0, y: 20, z: 12 },
  { x: 8, y: 8, z: 11.2 },
  { x: 12, y: 8, z: 11.8 },
  { x: 10, y: 12, z: 12.1 },
  { x: 26, y: 10, z: 13 }, // outside boundary
];

const TIN_BOUNDARY: readonly Point2D[] = [
  { x: 0, y: 0 },
  { x: 20, y: 0 },
  { x: 20, y: 20 },
  { x: 0, y: 20 },
];

const TIN_HOLE: readonly Point2D[] = [
  { x: 7.5, y: 7.5 },
  { x: 12.5, y: 7.5 },
  { x: 12.5, y: 12.5 },
  { x: 7.5, y: 12.5 },
];

const TIN_TRIANGLES_BASE: readonly (readonly [number, number, number])[] = [
  [0, 1, 4],
  [1, 5, 4],
  [1, 2, 5],
  [2, 6, 5],
  [2, 3, 6],
  [3, 4, 6],
  [3, 0, 4],
  [4, 5, 6], // centroid inside hole
  [1, 7, 2], // centroid outside boundary
];

const SAMPLE_CLOUD_POINTS: readonly Point3D[] = Array.from({ length: 48 }, (_, idx) => ({
  x: (idx % 6) * 0.45,
  y: Math.floor(idx / 6) * 0.55,
  z: 10 + (idx % 4) * 0.35,
}));

const SAMPLE_GIS_FEATURES: readonly GisLayerFeature[] = [
  {
    id: "GIS-101",
    layer: "utilities",
    attributes: { assetType: "hydrant", diameterMm: 150 },
    coord: { x: 500110, y: 6958205 },
  },
  {
    id: "GIS-102",
    layer: "utilities",
    attributes: { assetType: "valve", diameterMm: 100 },
    coord: { x: 500145, y: 6958230 },
  },
  {
    id: "GIS-201",
    layer: "cadastral",
    attributes: { assetType: "peg", lot: 14 },
    coord: { x: 500118, y: 6958210 },
  },
];

const STAKEOUT_POINTS: readonly StakeoutPoint[] = [
  { id: "STK-1", e: 500105.125, n: 6958202.5, z: 14.91, code: "SET" },
  { id: "STK-2", e: 500120.75, n: 6958202.5, z: 14.94, code: "SET" },
  { id: "STK-3", e: 500120.75, n: 6958218.0, z: 15.02, code: "COR" },
];

export function GeospatialSurveyPanel() {
  // G-01: CRS, datum and geoid management
  const [geoidNInput, setGeoidNInput] = useState("41.250");
  const parsedGeoidN = Number.isFinite(Number(geoidNInput)) ? Number(geoidNInput) : 41.25;
  const g01Result = transformHelmert2DAndGeoid(
    { eastingM: 500100.0, northingM: 6958200.0, ellipsoidalHeightM: 56.07 },
    {
      txM: 1.0,
      tyM: -0.5,
      scale: 1.0,
      rotationArcSec: 0,
      geoidUndulationM: parsedGeoidN,
      sourceCrs: "GDA2020 / MGA Zone 56 (Australia, 2020)",
      targetCrs: "Local Site Grid + AHD",
      toleranceM: 0.02,
    },
    { expectedE: 500101.0, expectedN: 6958199.5, expectedAHD: 14.82 },
  );

  // G-02: Survey points and coding
  const [csvInput, setCsvInput] = useState(DEFAULT_SURVEY_CSV);
  const [csvUnit, setCsvUnit] = useState<SurveyLengthUnit>("m");
  let g02Result: ReturnType<typeof importSurveyPointsCsv> | null = null;
  let g02Error: string | null = null;
  try {
    g02Result = importSurveyPointsCsv(csvInput, csvUnit);
  } catch (err) {
    g02Error = err instanceof Error ? err.message : String(err);
  }

  // G-03: Traverses and network adjustment
  const [leg1DistInput, setLeg1DistInput] = useState("100.03");
  const parsedLeg1Dist =
    Number.isFinite(Number(leg1DistInput)) && Number(leg1DistInput) > 0 ? Number(leg1DistInput) : 100.03;
  const g03Result = adjustClosedTraverseBowditch(
    { e: 1000, n: 2000 },
    { e: 1000, n: 2000 },
    [
      { stationId: "STN-A", bearingDeg: 0, distanceM: parsedLeg1Dist },
      { stationId: "STN-B", bearingDeg: 90, distanceM: 100.0 },
      { stationId: "STN-C", bearingDeg: 180, distanceM: 100.0 },
      { stationId: "STN-D", bearingDeg: 270, distanceM: 100.0 },
    ],
  );

  // G-04: GNSS and total-station exchange
  const [maxPdopInput, setMaxPdopInput] = useState("2.5");
  const parsedMaxPdop =
    Number.isFinite(Number(maxPdopInput)) && Number(maxPdopInput) > 0 ? Number(maxPdopInput) : 2.5;
  const g04Report = ingestGnssTotalStationObs(SAMPLE_GNSS_OBS, { maxPdop: parsedMaxPdop, maxHrmsM: 0.025 });
  const g04Serialized = serializeObsExchange(g04Report);
  const g04RoundTrip = parseObsExchange(g04Serialized);

  // G-05: COGO and boundaries
  const [cogoMode, setCogoMode] = useState<"closed" | "bowtie">("closed");
  const g05Result = solveCogoParcel(
    { e: 0, n: 0 },
    cogoMode === "closed"
      ? [
          { bearingDeg: 0, distanceM: 25 },
          { bearingDeg: 90, distanceM: 40 },
          { bearingDeg: 180, distanceM: 25 },
          { bearingDeg: 270, distanceM: 40 },
        ]
      : [
          { bearingDeg: 45, distanceM: 28.2842712475 },
          { bearingDeg: 270, distanceM: 20 },
          { bearingDeg: 135, distanceM: 28.2842712475 },
          { bearingDeg: 270, distanceM: 20 },
        ],
  );

  // G-06: Terrain surfaces and breaklines
  const [dropBreakline, setDropBreakline] = useState(false);
  const g06Triangles = dropBreakline
    ? TIN_TRIANGLES_BASE.filter((tri) => !(tri.includes(0) && tri.includes(4)))
    : TIN_TRIANGLES_BASE;
  const g06Result = buildConstrainedTinSurface(
    TIN_VERTICES,
    g06Triangles,
    TIN_BOUNDARY,
    [TIN_HOLE],
    [[0, 4]],
  );

  // G-07: Contours and spot elevations
  const [queryXInput, setQueryXInput] = useState("10");
  const [queryYInput, setQueryYInput] = useState("4");
  const parsedQueryX = Number.isFinite(Number(queryXInput)) ? Number(queryXInput) : 10;
  const parsedQueryY = Number.isFinite(Number(queryYInput)) ? Number(queryYInput) : 4;
  const g07Result = extractContoursAndSpotElevation(
    TIN_VERTICES,
    g06Result.keptTriangles,
    0.5,
    { x: parsedQueryX, y: parsedQueryY },
  );

  // G-08: Point-cloud import and indexing
  const [voxelSizeInput, setVoxelSizeInput] = useState("1.0");
  const [indexOnly, setIndexOnly] = useState(true);
  const parsedVoxelSize =
    Number.isFinite(Number(voxelSizeInput)) && Number(voxelSizeInput) > 0 ? Number(voxelSizeInput) : 1.0;
  const g08Result = streamIndexPointCloud(SAMPLE_CLOUD_POINTS, {
    voxelSizeM: parsedVoxelSize,
    chunkSize: 16,
    declaredAccuracyMm: 4.0,
    indexOnly,
  });

  // G-09: Registration and control fitting
  const [outlierThreshInput, setOutlierThreshInput] = useState("0.15");
  const parsedOutlierThresh =
    Number.isFinite(Number(outlierThreshInput)) && Number(outlierThreshInput) > 0
      ? Number(outlierThreshInput)
      : 0.15;
  let g09Result: ReturnType<typeof fitControlRegistration2D> | null = null;
  let g09Error: string | null = null;
  try {
    g09Result = fitControlRegistration2D(
      [
        { id: "CP-1", src: { x: 0, y: 0 }, dst: { x: 100, y: 200 } },
        { id: "CP-2", src: { x: 100, y: 0 }, dst: { x: 200, y: 200 } },
        { id: "CP-3", src: { x: 100, y: 100 }, dst: { x: 200, y: 300 } },
        { id: "CP-4", src: { x: 0, y: 100 }, dst: { x: 100, y: 300 } },
        { id: "CP-BAD", src: { x: 50, y: 50 }, dst: { x: 150.4, y: 250.3 } },
      ],
      parsedOutlierThresh,
    );
  } catch (err) {
    g09Error = err instanceof Error ? err.message : String(err);
  }

  // G-10: Scan-to-model review
  const [fitRmseInput, setFitRmseInput] = useState("4.2");
  const parsedFitRmse = Number.isFinite(Number(fitRmseInput)) && Number(fitRmseInput) >= 0 ? Number(fitRmseInput) : 4.2;
  const g10Result = recordScanToModelObject({
    objectId: "WALL-N01",
    elementKind: "wall",
    cloudId: "SCAN-2026-12-A",
    regionBounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 12.4, y: 0.3, z: 3.1 } },
    pointSupportCount: 18420,
    fitRmseMm: parsedFitRmse,
    maxAllowedRmseMm: 6.0,
  });

  // G-11: Drone imagery and orthophotos
  const [altitudeInput, setAltitudeInput] = useState("60");
  const parsedAltitude =
    Number.isFinite(Number(altitudeInput)) && Number(altitudeInput) > 0 ? Number(altitudeInput) : 60;
  const g11Result = calculateOrthophotoGsd({
    sensorWidthMm: 13.2,
    imageWidthPx: 5472,
    focalLengthMm: 8.8,
    flightAltitudeAglM: parsedAltitude,
    gcpIds: ["GCP-01", "GCP-02", "GCP-03", "GCP-04"],
    gcpRmseM: 0.018,
  });

  // G-12: GIS layers and spatial queries
  const [gisLayerFilter, setGisLayerFilter] = useState<string>("utilities");
  const g12Result = queryGisLayerFeatures(SAMPLE_GIS_FEATURES, {
    layer: gisLayerFilter === "all" ? undefined : gisLayerFilter,
    bbox: { minX: 500100, minY: 6958200, maxX: 500130, maxY: 6958220 },
  });

  // G-13: Stakeout and machine-control export
  const [stakeoutUnit, setStakeoutUnit] = useState<SurveyLengthUnit>("m");
  const [simulateTamper, setSimulateTamper] = useState(false);
  const g13ScaledPoints: readonly StakeoutPoint[] = STAKEOUT_POINTS.map((p) =>
    stakeoutUnit === "mm" ? { ...p, e: p.e * 1000, n: p.n * 1000, z: p.z * 1000 } : p,
  );
  const g13ExportText = exportStakeoutPoints(g13ScaledPoints, stakeoutUnit);
  const g13ReadbackText = simulateTamper ? g13ExportText.replace("STK-2", "STK-99") : g13ExportText;
  const g13Readback = verifyStakeoutReadback(g13ReadbackText, g13ScaledPoints, stakeoutUnit);

  // G-14: Change and deformation surveys
  const [confidenceKInput, setConfidenceKInput] = useState("2.0");
  const parsedConfidenceK =
    Number.isFinite(Number(confidenceKInput)) && Number(confidenceKInput) > 0 ? Number(confidenceKInput) : 2.0;
  const g14Result = compareDeformationEpochs(
    {
      timestampIso: "2026-11-01T08:00:00Z",
      regRmseM: 0.003,
      points: [
        { id: "MON-A", p: { x: 100.0, y: 200.0, z: 15.0 } },
        { id: "MON-B", p: { x: 120.0, y: 200.0, z: 15.0 } },
      ],
    },
    {
      timestampIso: "2026-12-01T08:00:00Z",
      regRmseM: 0.004,
      points: [
        { id: "MON-A", p: { x: 100.003, y: 200.002, z: 15.001 } },
        { id: "MON-B", p: { x: 120.018, y: 200.005, z: 14.992 } },
      ],
    },
    parsedConfidenceK,
  );

  return (
    <div className="geospatial-survey-panel" data-geospatial-survey-panel="true" style={PANEL_STYLE}>
      <p>
        Draft geospatial, surveying &amp; reality capture calculations (G-01..G-14); requires registered surveyor
        review before field sign-off.
      </p>

      <aside
        data-g-authority-note="true"
        style={{
          ...CARD_STYLE,
          background: "var(--color-context-surface, #faf8f3)",
          color: "var(--color-ink, #1c1812)",
          fontSize: "0.85rem",
        }}
      >
        <strong>Jurisdiction &amp; Authority Reference Aid (Australia vs New Zealand):</strong>{" "}
        <strong>Australia:</strong>{" "}
        ICSM SP1 v2.2:2020 (Australia), ICSM GDA2020 Technical Manual v1.8:2024 &amp; AUSGeoid2020 (Australia) to AHD, AS 5488.1:2019 (Australia/New Zealand) Subsurface Utilities, CASA Part 101 MOS (Australia) UAV, State Survey Regulations (NSW Surveying &amp; Spatial Information Regulation 2024, QLD Surveyors Act 2003, TMR MRTS56, TfNSW G71), and Registered Cadastral Surveyor / Land Registry lodgement.{" "}
        <strong>New Zealand:</strong>{" "}
        LINZ Rules for Cadastral Survey 2021 (New Zealand), NZGD2000 horizontal &amp; NZVD2016 / NZGeoid2016 (New Zealand) vertical datum (never AHD or GDA2020), CAA Part 101/102 (New Zealand) UAV (never CASA for New Zealand), Waka Kotahi NZTA set-out specs, and Licensed Cadastral Surveyor (CSLB / LINZ Landonline) / RMA s223–s224c / BCA site datum verification.{" "}
        This module is a draft survey reference aid only and does not certify cadastral boundaries, datum transformations, or statutory plans without Licensed Cadastral Surveyor sign-off.
      </aside>

      <section data-g01-panel="true" style={CARD_STYLE}>
        <h3>G-01: CRS, datum and geoid management</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <label>
            Geoid undulation N (m)
            <input
              aria-label="Geoid undulation N in metres"
              value={geoidNInput}
              onChange={(e) => setGeoidNInput(e.target.value)}
              style={INPUT_STYLE}
            />
          </label>
        </div>
        <p
          role="status"
          data-g01-status={g01Result.withinTolerance ? "within-tolerance" : "out-of-tolerance"}
          data-g01-ahd={g01Result.orthometricHeightM.toFixed(3)}
        >
          {g01Result.sourceCrs} → {g01Result.targetCrs} · AHD {g01Result.orthometricHeightM.toFixed(3)} m ·
          Horizontal error {(g01Result.horizontalErrorM ?? 0).toFixed(4)} m · Vertical error{" "}
          {(g01Result.verticalErrorM ?? 0).toFixed(4)} m · Within tolerance ({g01Result.toleranceM} m):{" "}
          {String(g01Result.withinTolerance)}.
        </p>
      </section>

      <section data-g02-panel="true" style={CARD_STYLE}>
        <h3>G-02: Survey points and coding</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <button
            type="button"
            className="pill"
            aria-pressed={csvUnit === "m"}
            onClick={() => setCsvUnit("m")}
          >
            Unit: m
          </button>
          <button
            type="button"
            className="pill"
            aria-pressed={csvUnit === "mm"}
            onClick={() => setCsvUnit("mm")}
          >
            Unit: mm
          </button>
        </div>
        <textarea
          aria-label="Survey point CSV input"
          rows={4}
          value={csvInput}
          onChange={(e) => setCsvInput(e.target.value)}
          style={{ width: "100%", marginTop: "6px", ...INPUT_STYLE }}
        />
        <p
          role="status"
          data-g02-status={g02Error ? "error" : "ok"}
          data-g02-count={g02Result ? g02Result.pointCount : 0}
        >
          {g02Error
            ? `Import rejected: ${g02Error}`
            : `Imported ${g02Result!.pointCount} points (${g02Result!.declaredUnit}): ${g02Result!.points
                .map((p) => `${p.pointId}[${p.code}]: "${p.description}" (${p.eastingM.toFixed(3)} m E)`)
                .join(" · ")}`}
        </p>
      </section>

      <section data-g03-panel="true" style={CARD_STYLE}>
        <h3>G-03: Traverses and network adjustment</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <label>
            Leg 1 distance (m)
            <input
              aria-label="Traverse leg 1 distance m"
              value={leg1DistInput}
              onChange={(e) => setLeg1DistInput(e.target.value)}
              style={INPUT_STYLE}
            />
          </label>
        </div>
        <p
          role="status"
          data-g03-misclosure={g03Result.misclosureM.toFixed(4)}
          data-g03-precision={Number.isFinite(g03Result.precisionRatio) ? g03Result.precisionRatio.toFixed(0) : "Inf"}
        >
          Total distance {g03Result.totalDistanceM.toFixed(3)} m · Linear misclosure{" "}
          {g03Result.misclosureM.toFixed(4)} m (1 :{" "}
          {Number.isFinite(g03Result.precisionRatio) ? g03Result.precisionRatio.toFixed(0) : "∞"}) · Adjusted closure
          residual {g03Result.closureErrorAfterAdjustmentM.toExponential(2)} m.
        </p>
      </section>

      <section data-g04-panel="true" style={CARD_STYLE}>
        <h3>G-04: GNSS and total-station exchange</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <label>
            Max PDOP
            <input
              aria-label="Maximum PDOP limit"
              value={maxPdopInput}
              onChange={(e) => setMaxPdopInput(e.target.value)}
              style={INPUT_STYLE}
            />
          </label>
        </div>
        <p
          role="status"
          data-g04-accepted={g04Report.acceptedCount}
          data-g04-roundtrip={String(g04RoundTrip.acceptedCount === g04Report.acceptedCount)}
        >
          Accepted: {g04Report.acceptedCount}/{g04Report.totalCount} · Rejected: {g04Report.rejectedCount} · Exchange
          round-trip preserved: {String(g04RoundTrip.totalCount === g04Report.totalCount)}.
        </p>
      </section>

      <section data-g05-panel="true" style={CARD_STYLE}>
        <h3>G-05: COGO and boundaries</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <button
            type="button"
            className="pill"
            aria-pressed={cogoMode === "closed"}
            onClick={() => setCogoMode("closed")}
          >
            Closed rectangle
          </button>
          <button
            type="button"
            className="pill"
            aria-pressed={cogoMode === "bowtie"}
            onClick={() => setCogoMode("bowtie")}
          >
            Self-intersecting bowtie
          </button>
        </div>
        <p
          role="status"
          data-g05-closed={String(g05Result.closed)}
          data-g05-area={g05Result.areaM2 === null ? "null" : g05Result.areaM2.toFixed(2)}
        >
          Closed: {String(g05Result.closed)} · Self-intersecting: {String(g05Result.selfIntersecting)} · Perimeter{" "}
          {g05Result.perimeterM.toFixed(2)} m · Area:{" "}
          {g05Result.areaM2 === null ? "null (unclosed or self-intersecting)" : `${g05Result.areaM2.toFixed(2)} m²`}.
        </p>
      </section>

      <section data-g06-panel="true" style={CARD_STYLE}>
        <h3>G-06: Terrain surfaces and breaklines</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <button
            type="button"
            className="pill"
            aria-pressed={dropBreakline}
            onClick={() => setDropBreakline((prev) => !prev)}
          >
            {dropBreakline ? "Restore breakline [0,4]" : "Drop triangle with breakline [0,4]"}
          </button>
        </div>
        <p
          role="status"
          data-g06-kept={g06Result.keptTriangles.length}
          data-g06-breaklines={String(g06Result.allBreaklinesPresent)}
        >
          Kept triangles: {g06Result.keptTriangles.length} · Rejected (outside/hole):{" "}
          {g06Result.rejectedOutsideOrHoleIndices.length} · Breaklines intact:{" "}
          {String(g06Result.allBreaklinesPresent)} · 2D surface area {g06Result.surfaceArea2D.toFixed(1)} m².
        </p>
      </section>

      <section data-g07-panel="true" style={CARD_STYLE}>
        <h3>G-07: Contours and spot elevations</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <label>
            Query X (m)
            <input
              aria-label="Spot query X m"
              value={queryXInput}
              onChange={(e) => setQueryXInput(e.target.value)}
              style={INPUT_STYLE}
            />
          </label>
          <label>
            Query Y (m)
            <input
              aria-label="Spot query Y m"
              value={queryYInput}
              onChange={(e) => setQueryYInput(e.target.value)}
              style={INPUT_STYLE}
            />
          </label>
        </div>
        <p
          role="status"
          data-g07-segments={g07Result.contourSegments.length}
          data-g07-spot={
            g07Result.spotElevation.spotElevationM === null
              ? "null"
              : g07Result.spotElevation.spotElevationM.toFixed(3)
          }
        >
          Contour segments (0.5 m interval): {g07Result.contourSegments.length} across levels [
          {g07Result.contourLevels.join(", ")}] · Spot elevation at ({parsedQueryX}, {parsedQueryY}):{" "}
          {g07Result.spotElevation.onSurface
            ? `${g07Result.spotElevation.spotElevationM!.toFixed(3)} m (onSurface=true)`
            : "off-surface / inside hole (null)"}
          .
        </p>
      </section>

      <section data-g08-panel="true" style={CARD_STYLE}>
        <h3>G-08: Point-cloud import and indexing</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <label>
            Voxel size (m)
            <input
              aria-label="Voxel size m"
              value={voxelSizeInput}
              onChange={(e) => setVoxelSizeInput(e.target.value)}
              style={INPUT_STYLE}
            />
          </label>
          <button
            type="button"
            className="pill"
            aria-pressed={indexOnly}
            onClick={() => setIndexOnly((v) => !v)}
          >
            {indexOnly ? "Mode: indexOnly (streamed)" : "Mode: retain points"}
          </button>
        </div>
        <p
          role="status"
          data-g08-voxels={g08Result.voxelCount}
          data-g08-bounds={g08Result.bounds ? `${g08Result.bounds.max.x.toFixed(2)}` : "null"}
        >
          Points: {g08Result.totalPoints} · Chunks: {g08Result.chunksProcessed} · Voxels: {g08Result.voxelCount} ·
          Retained: {g08Result.retainedPoints.length} · Declared accuracy: {g08Result.declaredAccuracyMm} mm.
        </p>
      </section>

      <section data-g09-panel="true" style={CARD_STYLE}>
        <h3>G-09: Registration and control fitting</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <label>
            Outlier threshold (m)
            <input
              aria-label="Registration outlier threshold m"
              value={outlierThreshInput}
              onChange={(e) => setOutlierThreshInput(e.target.value)}
              style={INPUT_STYLE}
            />
          </label>
        </div>
        <p
          role="status"
          data-g09-excluded={g09Result ? g09Result.excludedOutlierIds.join(",") : ""}
          data-g09-rmse={g09Result ? g09Result.rmseM.toFixed(5) : "error"}
        >
          {g09Error
            ? `Registration error: ${g09Error}`
            : `Inliers: ${g09Result!.inlierIds.join(", ")} · Excluded outliers: ${
                g09Result!.excludedOutlierIds.length > 0 ? g09Result!.excludedOutlierIds.join(", ") : "none"
              } · Inlier RMSE: ${g09Result!.rmseM.toFixed(5)} m.`}
        </p>
      </section>

      <section data-g10-panel="true" style={CARD_STYLE}>
        <h3>G-10: Scan-to-model review</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <label>
            Fit RMSE (mm)
            <input
              aria-label="Scan-to-model fit RMSE mm"
              value={fitRmseInput}
              onChange={(e) => setFitRmseInput(e.target.value)}
              style={INPUT_STYLE}
            />
          </label>
        </div>
        <p role="status" data-g10-accepted={String(g10Result.accepted)} data-g10-rmse={g10Result.fitRmseMm.toFixed(2)}>
          Object {g10Result.objectId} ({g10Result.elementKind}) from {g10Result.cloudId} · Support{" "}
          {g10Result.pointSupportCount} pts · RMSE {g10Result.fitRmseMm.toFixed(2)} / {g10Result.maxAllowedRmseMm} mm ·
          Accepted: {String(g10Result.accepted)}.
        </p>
      </section>

      <section data-g11-panel="true" style={CARD_STYLE}>
        <h3>G-11: Drone imagery and orthophotos</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <label>
            Altitude AGL (m)
            <input
              aria-label="Drone flight altitude AGL m"
              value={altitudeInput}
              onChange={(e) => setAltitudeInput(e.target.value)}
              style={INPUT_STYLE}
            />
          </label>
        </div>
        <p
          role="status"
          data-g11-gsd={g11Result.gsdCmPerPx.toFixed(2)}
          data-g11-width={g11Result.groundWidthM.toFixed(2)}
        >
          GSD: {g11Result.gsdCmPerPx.toFixed(2)} cm/px · Footprint width: {g11Result.groundWidthM.toFixed(2)} m · GCPs (
          {g11Result.gcpCount}): {g11Result.gcpIds.join(", ")} (RMSE {g11Result.gcpRmseM.toFixed(3)} m).
        </p>
      </section>

      <section data-g12-panel="true" style={CARD_STYLE}>
        <h3>G-12: GIS layers and spatial queries</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <button
            type="button"
            className="pill"
            aria-pressed={gisLayerFilter === "utilities"}
            onClick={() => setGisLayerFilter("utilities")}
          >
            Layer: utilities
          </button>
          <button
            type="button"
            className="pill"
            aria-pressed={gisLayerFilter === "all"}
            onClick={() => setGisLayerFilter("all")}
          >
            Layer: all
          </button>
        </div>
        <p
          role="status"
          data-g12-count={g12Result.count}
          data-g12-ids={g12Result.features.map((f) => f.id).join(",")}
        >
          Matched features in bbox: {g12Result.count} ({g12Result.features.map((f) => `${f.id}:${f.layer}`).join(", ")}).
        </p>
      </section>

      <section data-g13-panel="true" style={CARD_STYLE}>
        <h3>G-13: Stakeout and machine-control export</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <button
            type="button"
            className="pill"
            aria-pressed={stakeoutUnit === "m"}
            onClick={() => setStakeoutUnit("m")}
          >
            Export unit: m
          </button>
          <button
            type="button"
            className="pill"
            aria-pressed={stakeoutUnit === "mm"}
            onClick={() => setStakeoutUnit("mm")}
          >
            Export unit: mm
          </button>
          <button
            type="button"
            className="pill"
            aria-pressed={simulateTamper}
            onClick={() => setSimulateTamper((v) => !v)}
          >
            {simulateTamper ? "Restore clean export" : "Simulate readback ID tamper"}
          </button>
        </div>
        <p
          role="status"
          data-g13-verified={String(g13Readback.verified)}
          data-g13-unit={g13Readback.unit ?? "invalid"}
        >
          Independent readback verified: {String(g13Readback.verified)} · Unit: {g13Readback.unit} · Rows:{" "}
          {g13Readback.pointCount}
          {g13Readback.mismatches.length > 0 ? ` · Mismatches: ${g13Readback.mismatches.join("; ")}` : ""}.
        </p>
        <div style={TABLE_WRAP_STYLE}>
          <pre style={{ margin: 0 }}>{g13ExportText}</pre>
        </div>
      </section>

      <section data-g14-panel="true" style={CARD_STYLE}>
        <h3>G-14: Change and deformation surveys</h3>
        <div className="settings-actions" style={CONTROLS_STYLE}>
          <label>
            Confidence k
            <input
              aria-label="Deformation confidence k"
              value={confidenceKInput}
              onChange={(e) => setConfidenceKInput(e.target.value)}
              style={INPUT_STYLE}
            />
          </label>
        </div>
        <p
          role="status"
          data-g14-movement={g14Result.measurableMovementCount}
          data-g14-threshold={g14Result.significanceThresholdM.toFixed(4)}
        >
          Combined registration RMSE: {g14Result.combinedRegUncertaintyM.toFixed(4)} m · Threshold (k=
          {g14Result.confidenceK}): {g14Result.significanceThresholdM.toFixed(4)} m · Measurable movement:{" "}
          {g14Result.measurableMovementCount} · Within noise: {g14Result.noiseCount}.
        </p>
        <div style={TABLE_WRAP_STYLE}>
          <table>
            <thead>
              <tr>
                <th>Point</th>
                <th>Displacement (m)</th>
                <th>Classification</th>
              </tr>
            </thead>
            <tbody>
              {g14Result.comparisons.map((c) => (
                <tr key={c.id}>
                  <td>{c.id}</td>
                  <td>{c.displacementM.toFixed(4)}</td>
                  <td>{c.classification}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
