import { useMemo, useState } from "react";
import { Roof3DViewport, type RoofBattenType } from "../industries/roofing/Roof3DViewport";
import { RoofAssemblyDetailSvg } from "../industries/roofing/RoofAssemblyDetailSvg";
import { calculateTopHatBattenSchedule } from "../industries/roofing/flashingSchedules";
import {
  calculateRoofTakeoff,
  calculateUnequalPitchValleyIntersection,
  generateLShapedHipValleyRoof,
  generatePyramidHipRoof,
  generateStandardHipRoof,
} from "../industries/roofing/roofGeometry";
import { solveCantileverFrameAnalysis } from "../industries/structural/frameAnalysis";
import { FrameDiagrams } from "../industries/structural/FrameDiagrams";
import {
  buildConstrainedTinSurface,
  extractContoursAndSpotElevation,
  transformHelmert2DAndGeoid,
  type Point2D as SurveyPoint2D,
  type Point3D as SurveyPoint3D,
} from "../geospatialSurvey";
import { calculateRetainingWallQuantities, evaluateAccessiblePathSegment } from "../landscapeDesign";
import { evaluateRoadCorridor, simulateVehicleSweptPath, type CorridorStationInput } from "../specialistAssets";
import {
  generateFanucGcode,
  regenerateParametricPlate,
  simulateAndVerifyGcode,
  type CamMoveInput,
} from "../manufacturingCad";
import { ProgrammeCommercialPanel } from "../ProgrammeCommercialPanel";
import { WholeLifeSustainabilityPanel } from "../WholeLifeSustainabilityPanel";
import { OperationsFmPanel } from "../OperationsFmPanel";
import { EngineeringThreeViewport } from "./EngineeringThreeViewport";
import {
  buildCamPartToolpathScene,
  buildCivilRetainingWallScene,
  buildGeospatialTinScene,
  buildRoadCorridorScene,
  buildStructuralFrame3DScene,
} from "./engineeringScenes";
import { RetainingWallDetailSvg } from "./RetainingWallDetailSvg";
import { RoadCorridorDetailSvg } from "./RoadCorridorDetailSvg";
import { GeospatialProfileSvg } from "./GeospatialProfileSvg";
import { CamPartDrawingSvg } from "./CamPartDrawingSvg";
import "./engineeringStudio.css";

export type EngineeringDisciplineId =
  | "roofs"
  | "structural"
  | "geospatial"
  | "civil"
  | "corridor"
  | "cam"
  | "commercial";

const DISCIPLINES: ReadonlyArray<{ id: EngineeringDisciplineId; label: string }> = [
  { id: "roofs", label: "Roofs 3D & Framing" },
  { id: "structural", label: "Structural 3D & P-Delta" },
  { id: "geospatial", label: "Geospatial TIN 3D" },
  { id: "civil", label: "Civil Retaining Wall 3D" },
  { id: "corridor", label: "Road Corridor 3D" },
  { id: "cam", label: "Manufacturing & CAM 3D" },
  { id: "commercial", label: "Programme · Carbon · FM (J·W·O)" },
];

/** Deterministic 13x13 high-resolution undulating terrain survey grid (36m x 36m site, 288 smooth TIN triangles). */
function generateSiteSurveyTin(reliefScale: number) {
  const cols = 13;
  const rows = 13;
  const spacing = 3; // 36m x 36m site at crisp 3m survey spacing
  const vertices: SurveyPoint3D[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * spacing;
      const y = r * spacing;
      const nx = x / 36;
      const ny = y / 36;
      // Smooth realistic site topography: ridge on NE corner, creek swale on SW
      const baseSlope = 10.0 + nx * 2.8 + ny * 2.2;
      const undulation =
        Math.sin(nx * Math.PI * 1.6) * Math.cos(ny * Math.PI * 1.2) * 1.45 * reliefScale +
        Math.exp(-((nx - 0.72) ** 2 + (ny - 0.68) ** 2) * 14) * 2.4 * reliefScale -
        Math.exp(-((nx - 0.25) ** 2 + (ny - 0.3) ** 2) * 16) * 1.25 * reliefScale;
      vertices.push({ x, y, z: Math.round((baseSlope + undulation) * 1000) / 1000 });
    }
  }
  const triangles: [number, number, number][] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const i00 = r * cols + c;
      const i10 = r * cols + (c + 1);
      const i01 = (r + 1) * cols + c;
      const i11 = (r + 1) * cols + (c + 1);
      // Alternate diagonal orientation for smooth isotropic surface curvature
      if ((r + c) % 2 === 0) {
        triangles.push([i00, i10, i11]);
        triangles.push([i00, i11, i01]);
      } else {
        triangles.push([i00, i10, i01]);
        triangles.push([i10, i11, i01]);
      }
    }
  }
  const boundary: SurveyPoint2D[] = [
    { x: -0.01, y: -0.01 },
    { x: 36.01, y: -0.01 },
    { x: 36.01, y: 36.01 },
    { x: -0.01, y: 36.01 },
  ];
  return { vertices, triangles, boundary };
}

export function EngineeringStudio3D({
  initialDiscipline = "roofs",
}: {
  initialDiscipline?: EngineeringDisciplineId;
}) {
  const [discipline, setDiscipline] = useState<EngineeringDisciplineId>(initialDiscipline);

  // --- ROOFS 3D state ---
  const [roofPreset, setRoofPreset] = useState<"unequal-valley" | "standard-hip" | "pyramid-hip">("unequal-valley");
  const [roofMainPitch, setRoofMainPitch] = useState(22.5);
  const [roofWingPitch, setRoofWingPitch] = useState(30.0);
  const [roofBattenType, setRoofBattenType] = useState<RoofBattenType>("bluescope-tophat-40mm");
  const [roofBattenSpacingMm, setRoofBattenSpacingMm] = useState<number>(900);
  const [roofEavesOverhangMm, setRoofEavesOverhangMm] = useState<number>(450);
  const [selectedRoofFace, setSelectedRoofFace] = useState<string | null>(null);

  const roofTakeoff = useMemo(() => {
    const overhangM = roofEavesOverhangMm / 1000;
    if (roofPreset === "standard-hip") {
      return calculateRoofTakeoff(generateStandardHipRoof(14, 8, roofMainPitch, overhangM));
    }
    if (roofPreset === "pyramid-hip") {
      return calculateRoofTakeoff(generatePyramidHipRoof(10, roofMainPitch, overhangM));
    }
    return calculateRoofTakeoff(generateLShapedHipValleyRoof(14, 8, 7, 5, roofMainPitch, roofWingPitch));
  }, [roofPreset, roofMainPitch, roofWingPitch, roofEavesOverhangMm]);

  const roofBattenSchedule = useMemo(
    () =>
      calculateTopHatBattenSchedule(roofTakeoff.trueSlopeAreaM2, {
        battenSpacingMm: Math.min(900, Math.max(450, roofBattenSpacingMm)),
        rafterSpacingMm: 600,
        battenProfile: roofBattenType,
      }),
    [roofTakeoff.trueSlopeAreaM2, roofBattenSpacingMm, roofBattenType]
  );

  const valleyAnalytics = useMemo(
    () => calculateUnequalPitchValleyIntersection(roofMainPitch, roofWingPitch, 90, 2.5),
    [roofMainPitch, roofWingPitch]
  );

  // --- STRUCTURAL 3D state ---
  const [structH, setStructH] = useState(14);
  const [structP, setStructP] = useState(180);
  const [structL, setStructL] = useState(3.6);
  const [structEI, setStructEI] = useState(10000);

  const frameResult = useMemo(
    () =>
      solveCantileverFrameAnalysis({
        memberId: "COL-310UB40",
        lateralLoadKn: structH,
        axialLoadKn: structP,
        heightM: structL,
        flexuralRigidityKnM2: structEI,
        sourceReference: "AS 4100 Portal Frame Column Sheet S-04",
      }),
    [structH, structP, structL, structEI]
  );

  // --- GEOSPATIAL TIN 3D state ---
  const [reliefScale, setReliefScale] = useState(1.2);
  const [contourInterval, setContourInterval] = useState(0.5);
  const [datumZ, setDatumZ] = useState(12.6);
  const [showContours, setShowContours] = useState(true);
  const [showDatumPlane, setShowDatumPlane] = useState(true);

  const tinData = useMemo(() => {
    const raw = generateSiteSurveyTin(reliefScale);
    const constrained = buildConstrainedTinSurface(raw.vertices, raw.triangles, raw.boundary, [], [[0, 1]]);
    const contours = extractContoursAndSpotElevation(
      raw.vertices,
      constrained.keptTriangles,
      contourInterval,
      { x: 18, y: 18 }
    );
    const datumCheck = transformHelmert2DAndGeoid(
      { eastingM: 500100.0, northingM: 6958200.0, ellipsoidalHeightM: 56.07 },
      {
        txM: 1.0,
        tyM: -0.5,
        scale: 1.0,
        rotationArcSec: 0,
        geoidUndulationM: 41.25,
        sourceCrs: "GDA2020 / MGA Zone 56 (Australia, 2020)",
        targetCrs: "Local Site Grid + AHD",
        toleranceM: 0.02,
      },
      { expectedE: 500101.0, expectedN: 6958199.5, expectedAHD: 14.82 }
    );
    return { ...raw, constrained, contours, datumCheck };
  }, [reliefScale, contourInterval]);

  // --- CIVIL RETAINING WALL 3D state ---
  const [wallBaseRl, setWallBaseRl] = useState(10.0);
  const [wallTopRl, setWallTopRl] = useState(12.2);
  const [wallLengthM, setWallLengthM] = useState(14.0);
  const [showSoilCutaway, setShowSoilCutaway] = useState(true);
  const [showRebar, setShowRebar] = useState(true);

  const wallCalc = useMemo(() => {
    const safeTop = Math.max(wallBaseRl + 0.6, wallTopRl);
    const quantities = calculateRetainingWallQuantities({
      wallId: "RW-01",
      baseElevationM: wallBaseRl,
      topElevationM: safeTop,
      lengthM: wallLengthM,
      stemThicknessM: 0.25,
      footingWidthM: 1.2,
      footingDepthM: 0.35,
    });
    const rampCheck = evaluateAccessiblePathSegment(
      {
        segmentId: "RAMP-01",
        kind: "ramp",
        runM: 7.5,
        riseM: 0.5,
        clearWidthMm: 1200,
        landingLengthMm: 1500,
      },
      "AS-1428.1-2021-AU"
    );
    return { quantities, rampCheck };
  }, [wallBaseRl, wallTopRl, wallLengthM]);

  // --- INFRASTRUCTURE ROAD CORRIDOR 3D state ---
  const [corridorMidDepth, setCorridorMidDepth] = useState(-1.4);
  const [corridorRoadWidth, setCorridorRoadWidth] = useState(8.5);
  const [corridorBatter, setCorridorBatter] = useState(1.5);

  const corridorData = useMemo(() => {
    const stations: CorridorStationInput[] = [
      { chainageM: 0, gradePct: 2.2, roadWidthM: corridorRoadWidth, cutFillDepthM: 2.1, batterSlopeHPerV: corridorBatter },
      { chainageM: 65, gradePct: 0.8, roadWidthM: corridorRoadWidth, cutFillDepthM: 0.9, batterSlopeHPerV: corridorBatter },
      { chainageM: 130, gradePct: -1.2, roadWidthM: corridorRoadWidth, cutFillDepthM: corridorMidDepth, batterSlopeHPerV: corridorBatter },
      { chainageM: 200, gradePct: 0.4, roadWidthM: corridorRoadWidth, cutFillDepthM: -0.7, batterSlopeHPerV: corridorBatter },
    ];
    const report = evaluateRoadCorridor(stations);
    const swept = simulateVehicleSweptPath(
      {
        name: "19 m Semi-Trailer",
        wheelbaseM: 9.2,
        frontOverhangM: 1.4,
        rearOverhangM: 2.2,
        widthM: 2.5,
        maxSteerDeg: 38,
      },
      { radiusM: 14, turnAngleDeg: 90, speedKmh: 15 }
    );
    return { stations, report, swept };
  }, [corridorMidDepth, corridorRoadWidth, corridorBatter]);

  // --- MANUFACTURING & CAM 3D state ---
  const [camHoleDia, setCamHoleDia] = useState(32);
  const [camFilletR, setCamFilletR] = useState(14);
  const [camThickness, setCamThickness] = useState(12);

  const camData = useMemo(() => {
    const plate = regenerateParametricPlate({
      lengthMm: 200,
      widthMm: 100,
      thicknessMm: camThickness,
      holeDiameterMm: camHoleDia,
      edgeMarginMm: 15,
      filletRadiusMm: camFilletR,
    });
    const moves: CamMoveInput[] = [
      { type: "rapid", x: 16, y: 16, z: 25 },
      { type: "feed", x: 16, y: 16, z: -4, feedMmMin: 650 },
      { type: "feed", x: 184, y: 16, z: -4 },
      { type: "feed", x: 184, y: 84, z: -4 },
      { type: "feed", x: 16, y: 84, z: -4 },
      { type: "feed", x: 16, y: 16, z: -4 },
      { type: "rapid", x: 16, y: 16, z: 25 },
      { type: "rapid", x: 100, y: 50, z: 25 },
      { type: "feed", x: 100, y: 50, z: -camThickness, feedMmMin: 320 },
      { type: "rapid", x: 100, y: 50, z: 25 },
    ];
    const postCfg = {
      machineId: "HAAS-VF2-3AXIS",
      safeZMm: 25,
      maxFeedMmMin: 2400,
      stockBounds: { minX: 0, minY: 0, maxX: 200, maxY: 100, minZ: -camThickness - 2 },
    };
    const gcode = generateFanucGcode(moves, postCfg);
    const sim = simulateAndVerifyGcode(gcode, postCfg);
    return { plate, moves, gcode, sim };
  }, [camHoleDia, camFilletR, camThickness]);

  // --- Commercial sub-tab ---
  const [commercialSub, setCommercialSub] = useState<"J" | "W" | "O">("J");

  return (
    <div className="engineering-studio-shell" data-engineering-studio-3d="true">
      {/* Discipline Selector Bar */}
      <div className="engineering-studio-tabs" role="tablist" aria-label="3D Engineering disciplines">
        {DISCIPLINES.map((d) => (
          <button
            key={d.id}
            type="button"
            role="tab"
            className="engineering-studio-tab"
            aria-selected={discipline === d.id}
            data-engineering-discipline={d.id}
            onClick={() => setDiscipline(d.id)}
          >
            {d.label}
          </button>
        ))}
      </div>

      {/* === 1. ROOFS 3D & FRAMING === */}
      {discipline === "roofs" && (
        <div className="engineering-studio-grid">
          <div className="engineering-studio-main">
            <Roof3DViewport
              takeoff={roofTakeoff}
              selectedFaceId={selectedRoofFace}
              onSelectFace={setSelectedRoofFace}
              height={460}
              initialMode="framing"
              battenType={roofBattenType}
              battenSpacingMm={roofBattenSpacingMm}
              eavesOverhangMm={roofEavesOverhangMm}
              onBattenTypeChange={setRoofBattenType}
              onBattenSpacingChange={setRoofBattenSpacingMm}
              onEavesOverhangChange={setRoofEavesOverhangMm}
              title="3D Timber Framing + BlueScope 40mm Steel Top-Hat Battens & Standing-Seam Cladding"
            />
            <RoofAssemblyDetailSvg
              pitchDegrees={roofMainPitch}
              battenSchedule={roofBattenSchedule}
              trueSlopeAreaM2={roofTakeoff.trueSlopeAreaM2}
              eavesOverhangMm={roofEavesOverhangMm}
            />
          </div>
          <aside className="engineering-studio-rail">
            <h3 style={{ margin: 0, fontSize: "15px" }}>Australian Roof Framing Parameters</h3>
            <div className="engineering-control-row">
              <label htmlFor="eng-roof-preset">Roof Assembly</label>
              <select
                id="eng-roof-preset"
                value={roofPreset}
                onChange={(e) => setRoofPreset(e.target.value as typeof roofPreset)}
              >
                <option value="unequal-valley">Intersecting Hip &amp; Asymmetrical Valley</option>
                <option value="standard-hip">Standard Elongated Hip (14m × 8m)</option>
                <option value="pyramid-hip">Pyramid Hip (10m × 10m)</option>
              </select>
            </div>
            <div className="engineering-control-row">
              <label htmlFor="eng-roof-batten">Roof Sheet Battens (AU Default)</label>
              <select
                id="eng-roof-batten"
                value={roofBattenType}
                onChange={(e) => setRoofBattenType(e.target.value as RoofBattenType)}
              >
                <option value="bluescope-tophat-40mm">BlueScope 40mm Steel Top-Hat (G550)</option>
                <option value="timber-batten">MGP10 Timber Roof Battens (70×35)</option>
              </select>
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Colorbond Batten Span (≤ 900 mm max)</span>
                <b>{roofBattenSpacingMm} mm</b>
              </label>
              <input
                type="range"
                min={600}
                max={900}
                step={50}
                value={roofBattenSpacingMm}
                onChange={(e) => setRoofBattenSpacingMm(Math.min(900, Number(e.target.value)))}
              />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Truss Eaves Overhang</span>
                <b>{roofEavesOverhangMm} mm</b>
              </label>
              <input
                type="range"
                min={450}
                max={900}
                step={50}
                value={roofEavesOverhangMm}
                onChange={(e) => setRoofEavesOverhangMm(Math.max(450, Number(e.target.value)))}
              />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Main Pitch</span>
                <b>{roofMainPitch.toFixed(1)}°</b>
              </label>
              <input
                type="range"
                min={10}
                max={45}
                step={0.5}
                value={roofMainPitch}
                onChange={(e) => setRoofMainPitch(Number(e.target.value))}
              />
            </div>
            {roofPreset === "unequal-valley" && (
              <div className="engineering-control-row">
                <label>
                  <span>Return Wing Pitch</span>
                  <b>{roofWingPitch.toFixed(1)}°</b>
                </label>
                <input
                  type="range"
                  min={15}
                  max={45}
                  step={0.5}
                  value={roofWingPitch}
                  onChange={(e) => setRoofWingPitch(Number(e.target.value))}
                />
              </div>
            )}

            <div className="engineering-kpi-grid">
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">True Slope Area</div>
                <div className="engineering-kpi-value">{roofTakeoff.trueSlopeAreaM2.toFixed(2)} m²</div>
                <div className="engineering-kpi-sub">Proj {roofTakeoff.projectedAreaM2.toFixed(2)} m²</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Top-Hat Battens</div>
                <div className="engineering-kpi-value">{roofBattenSchedule.orderLinealM.toFixed(1)} lm</div>
                <div className="engineering-kpi-sub">{roofBattenSchedule.stockLengthsRequired} × 6.1m (@ {roofBattenSpacingMm}mm)</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Hip Rafters</div>
                <div className="engineering-kpi-value">{roofTakeoff.hipLinealM.toFixed(2)} m</div>
                <div className="engineering-kpi-sub">{roofTakeoff.edges.filter((e) => e.kind === "hip").length} runs</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Valley Troughs</div>
                <div className="engineering-kpi-value">{roofTakeoff.valleyLinealM.toFixed(2)} m</div>
                <div className="engineering-kpi-sub">{roofTakeoff.edges.filter((e) => e.kind === "valley").length} troughs</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Ridges &amp; Eaves</div>
                <div className="engineering-kpi-value">{roofTakeoff.ridgeLinealM.toFixed(2)} m</div>
                <div className="engineering-kpi-sub">Eaves {roofTakeoff.eavesLinealM.toFixed(2)} m</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Flange Screws</div>
                <div className="engineering-kpi-value">{roofBattenSchedule.battenToRafterScrewCount}</div>
                <div className="engineering-kpi-sub">{roofBattenSchedule.battenToRafterScrewCode}</div>
              </div>
            </div>

            {roofPreset === "unequal-valley" && (
              <p style={{ margin: 0, fontSize: "12px", color: "var(--color-muted, #475569)", lineHeight: 1.45 }}>
                <strong>Asymmetrical valley geometry:</strong> plan sweep{" "}
                <b>{valleyAnalytics.planIntersectionAngle1Deg.toFixed(1)}°</b>, valley pitch{" "}
                <b>{valleyAnalytics.valleyPitchDeg.toFixed(1)}°</b>, slope factor{" "}
                <b>{valleyAnalytics.valleySlopeFactor.toFixed(3)}</b>. Switch to <b>Exploded</b> in the 3D toolbar to inspect rafters &amp; battens under sheeting.
              </p>
            )}
          </aside>
        </div>
      )}

      {/* === 2. STRUCTURAL 3D STEEL FRAME & P-DELTA === */}
      {discipline === "structural" && (
        <div className="engineering-studio-grid">
          <div className="engineering-studio-main">
            {frameResult.ok ? (
              <>
                <EngineeringThreeViewport
                  dataTestId="structural-3d"
                  title="3D Structural Steel Column (310UB40) — Live P-Delta Deflection & Bending Moment Ribbon"
                  subtitle="Exact Euler-Bernoulli deflected shape vs undeformed wireframe ghost + 3D M₂(x) moment envelope"
                  height={440}
                  initialStyle="solid"
                  sceneKey={`struct-${structH}-${structP}-${structL}-${structEI}`}
                  legend={[
                    { color: "#0284c7", label: "Deflected 310UB40 I-Beam" },
                    { color: "#64748b", label: "Undeformed Wireframe" },
                    { color: "#f59e0b", label: "3D Bending Moment M₂(x)" },
                    { color: "#06b6d4", label: "Lateral Load H" },
                    { color: "#f43f5e", label: "Axial Load P" },
                  ]}
                  buildScene={(ctx) =>
                    buildStructuralFrame3DScene(ctx, {
                      result: frameResult,
                      heightM: structL,
                      axialLoadKn: structP,
                    })
                  }
                />
                <FrameDiagrams result={frameResult} heightM={structL} axialLoadKn={structP} />
              </>
            ) : (
              <div role="alert" style={{ padding: "16px", borderRadius: "10px", background: "#fef2f2", color: "#991b1b", border: "1px solid #fecaca" }}>
                <strong>Buckling / Instability Limit Reached:</strong> {frameResult.error}
              </div>
            )}
          </div>
          <aside className="engineering-studio-rail">
            <h3 style={{ margin: 0, fontSize: "15px" }}>Structural Frame Inputs (S-04)</h3>
            <div className="engineering-control-row">
              <label>
                <span>Lateral Load H</span>
                <b>{structH} kN</b>
              </label>
              <input type="range" min={2} max={40} step={1} value={structH} onChange={(e) => setStructH(Number(e.target.value))} />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Axial Compression P</span>
                <b>{structP} kN</b>
              </label>
              <input type="range" min={0} max={1400} step={20} value={structP} onChange={(e) => setStructP(Number(e.target.value))} />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Column Height L</span>
                <b>{structL.toFixed(1)} m</b>
              </label>
              <input type="range" min={2.0} max={6.0} step={0.2} value={structL} onChange={(e) => setStructL(Number(e.target.value))} />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Flexural Rigidity EI</span>
                <b>{structEI} kN·m²</b>
              </label>
              <input type="range" min={4000} max={24000} step={500} value={structEI} onChange={(e) => setStructEI(Number(e.target.value))} />
            </div>

            {frameResult.ok && (
              <div className="engineering-kpi-grid">
                <div className="engineering-kpi">
                  <div className="engineering-kpi-label">Base Shear V</div>
                  <div className="engineering-kpi-value">{frameResult.baseShearKn} kN</div>
                </div>
                <div className="engineering-kpi">
                  <div className="engineering-kpi-label">2nd-Order M₂</div>
                  <div className="engineering-kpi-value">{frameResult.secondOrderMomentKnM} kN·m</div>
                  <div className="engineering-kpi-sub">M₁ = {frameResult.firstOrderMomentKnM} kN·m</div>
                </div>
                <div className="engineering-kpi">
                  <div className="engineering-kpi-label">Tip Sway δ₂</div>
                  <div className="engineering-kpi-value">{frameResult.secondOrderDisplacementMm} mm</div>
                  <div className="engineering-kpi-sub">δ₁ = {frameResult.firstOrderDisplacementMm} mm</div>
                </div>
                <div className="engineering-kpi">
                  <div className="engineering-kpi-label">Euler P_cr / B₂</div>
                  <div className="engineering-kpi-value">{frameResult.eulerCriticalLoadKn.toFixed(0)} kN</div>
                  <div className="engineering-kpi-sub">B₂ = {frameResult.amplificationFactor.toFixed(4)}</div>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* === 3. GEOSPATIAL 3D TIN TERRAIN & CONTOURS === */}
      {discipline === "geospatial" && (
        <div className="engineering-studio-grid">
          <div className="engineering-studio-main">
            <EngineeringThreeViewport
              dataTestId="geospatial-tin-3d"
              title="3D Constrained Delaunay TIN Surface, Draped Contours & Survey Control (Module G)"
              subtitle={`GDA2020 / MGA Zone 56 → Local Site Grid + AHD · ${tinData.constrained.keptTriangles.length} constrained TIN triangles · ${tinData.contours.contourSegments.length} contour segments`}
              height={440}
              initialStyle="solid"
              sceneKey={`tin-${reliefScale}-${contourInterval}-${datumZ}-${showContours}-${showDatumPlane}`}
              legend={[
                { color: "#527f70", label: "Low Swale RL" },
                { color: "#88ab7d", label: "Mid Grade" },
                { color: "#b86b49", label: "High Ridge RL" },
                { color: "#261d14", label: "Major 1.0m Contours" },
                { color: "#0284c7", label: "Cut/Fill Design Datum" },
                { color: "#c9b89e", label: "Extruded Strata Skirt" },
              ]}
              buildScene={(ctx) =>
                buildGeospatialTinScene(ctx, {
                  vertices: tinData.vertices,
                  triangles: tinData.constrained.keptTriangles,
                  contours: tinData.contours.contourSegments,
                  datumZ,
                  verticalExaggeration: 1.85,
                  showContours,
                  showDatumPlane,
                })
              }
            />
            <GeospatialProfileSvg
              vertices={tinData.vertices}
              triangles={tinData.constrained.keptTriangles}
              datumZ={datumZ}
              surfaceArea2D={tinData.constrained.surfaceArea2D}
            />
          </div>
          <aside className="engineering-studio-rail">
            <h3 style={{ margin: 0, fontSize: "15px" }}>Geospatial Surface Controls (G-01..G-07)</h3>
            <div className="engineering-control-row">
              <label>
                <span>Terrain Relief Factor</span>
                <b>{reliefScale.toFixed(2)}×</b>
              </label>
              <input type="range" min={0.4} max={2.0} step={0.1} value={reliefScale} onChange={(e) => setReliefScale(Number(e.target.value))} />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Contour Interval</span>
                <b>{contourInterval.toFixed(2)} m</b>
              </label>
              <select value={contourInterval} onChange={(e) => setContourInterval(Number(e.target.value))}>
                <option value={0.25}>0.25 m (Fine Detail)</option>
                <option value={0.5}>0.50 m (Standard Civil)</option>
                <option value={1.0}>1.00 m (Index Contours)</option>
              </select>
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Cut / Fill Design Datum Plane</span>
                <b>RL {datumZ.toFixed(2)} m</b>
              </label>
              <input type="range" min={10.2} max={15.2} step={0.1} value={datumZ} onChange={(e) => setDatumZ(Number(e.target.value))} />
            </div>
            <div style={{ display: "flex", gap: "12px", fontSize: "12px", flexWrap: "wrap" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <input type="checkbox" checked={showContours} onChange={(e) => setShowContours(e.target.checked)} />
                Draped Contours
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <input type="checkbox" checked={showDatumPlane} onChange={(e) => setShowDatumPlane(e.target.checked)} />
                Cut/Fill Plane
              </label>
            </div>

            <div className="engineering-kpi-grid">
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">TIN Area (2D)</div>
                <div className="engineering-kpi-value">{tinData.constrained.surfaceArea2D.toFixed(0)} m²</div>
                <div className="engineering-kpi-sub">{tinData.constrained.keptTriangles.length} triangles</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Centre Spot RL</div>
                <div className="engineering-kpi-value">
                  {tinData.contours.spotElevation.spotElevationM?.toFixed(3) ?? "—"} m
                </div>
                <div className="engineering-kpi-sub">Residual {tinData.contours.spotElevation.planeResidualM?.toFixed(4) ?? "0"} m</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Contour Isolines</div>
                <div className="engineering-kpi-value">{tinData.contours.contourLevels.length} levels</div>
                <div className="engineering-kpi-sub">{tinData.contours.contourSegments.length} segments</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">MGA56 → AHD</div>
                <div className="engineering-kpi-value">{tinData.datumCheck.orthometricHeightM.toFixed(2)} m</div>
                <div className="engineering-kpi-sub">Within 20mm: {String(tinData.datumCheck.withinTolerance)}</div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* === 4. CIVIL 3D CANTILEVER RETAINING WALL & SECTION === */}
      {discipline === "civil" && (
        <div className="engineering-studio-grid">
          <div className="engineering-studio-main">
            <EngineeringThreeViewport
              dataTestId="civil-retaining-3d"
              title="3D RC Cantilever Retaining Wall, N16 Rebar Cage, Ag-Pipe Drainage & Active Soil Wedge (Module L)"
              subtitle="Switch to X-Ray or 3D Wireframe to inspect internal steel tension rebar, shear key, weepholes & Coulomb soil plane"
              height={460}
              initialStyle="xray"
              sceneKey={`rw-${wallBaseRl}-${wallTopRl}-${wallLengthM}-${showSoilCutaway}-${showRebar}`}
              legend={[
                { color: "#94a3b8", label: "RC Stem, Footing & Shear Key" },
                { color: "#dc2626", label: "N16 Steel Rebar Cage" },
                { color: "#2563eb", label: "20mm Gravel + Ø100 Ag-Pipe" },
                { color: "#a98467", label: "Retained Backfill Soil" },
                { color: "#f59e0b", label: "Coulomb Failure Plane" },
              ]}
              buildScene={(ctx) =>
                buildCivilRetainingWallScene(ctx, {
                  retainedHeightM: wallCalc.quantities.retainedHeightM,
                  wallLengthM,
                  stemThicknessM: 0.25,
                  footingWidthM: 1.2,
                  footingDepthM: 0.35,
                  showSoilCutaway,
                  showRebar,
                })
              }
            />
            <RetainingWallDetailSvg
              baseElevationM={wallCalc.quantities.baseElevationM}
              topElevationM={wallCalc.quantities.topElevationM}
              retainedHeightM={wallCalc.quantities.retainedHeightM}
              stemVolumeM3={wallCalc.quantities.stemVolumeM3}
              footingVolumeM3={wallCalc.quantities.footingVolumeM3}
              totalConcreteVolumeM3={wallCalc.quantities.totalConcreteVolumeM3}
              stemThicknessM={0.25}
              footingWidthM={1.2}
              footingDepthM={0.35}
            />
          </div>
          <aside className="engineering-studio-rail">
            <h3 style={{ margin: 0, fontSize: "15px" }}>Civil &amp; Retaining Parameters (L-07 / L-08)</h3>
            <div className="engineering-control-row">
              <label>
                <span>Base Elevation (AHD)</span>
                <b>{wallBaseRl.toFixed(2)} m</b>
              </label>
              <input type="range" min={8.0} max={11.0} step={0.2} value={wallBaseRl} onChange={(e) => setWallBaseRl(Number(e.target.value))} />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Top of Wall Elevation (AHD)</span>
                <b>{Math.max(wallBaseRl + 0.6, wallTopRl).toFixed(2)} m</b>
              </label>
              <input type="range" min={10.8} max={14.0} step={0.2} value={wallTopRl} onChange={(e) => setWallTopRl(Number(e.target.value))} />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Wall Run Length</span>
                <b>{wallLengthM.toFixed(1)} m</b>
              </label>
              <input type="range" min={6} max={24} step={1} value={wallLengthM} onChange={(e) => setWallLengthM(Number(e.target.value))} />
            </div>
            <div style={{ display: "flex", gap: "12px", fontSize: "12px", flexWrap: "wrap" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <input type="checkbox" checked={showRebar} onChange={(e) => setShowRebar(e.target.checked)} />
                N16 Rebar Cage
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <input type="checkbox" checked={showSoilCutaway} onChange={(e) => setShowSoilCutaway(e.target.checked)} />
                Backfill Cutaway
              </label>
            </div>

            <div className="engineering-kpi-grid">
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Retained H</div>
                <div className="engineering-kpi-value">{wallCalc.quantities.retainedHeightM.toFixed(2)} m</div>
                <div className="engineering-kpi-sub">Face {wallCalc.quantities.faceAreaM2.toFixed(1)} m²</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Total Concrete</div>
                <div className="engineering-kpi-value">{wallCalc.quantities.totalConcreteVolumeM3.toFixed(2)} m³</div>
                <div className="engineering-kpi-sub">Stem {wallCalc.quantities.stemVolumeM3.toFixed(2)} · Foot {wallCalc.quantities.footingVolumeM3.toFixed(2)}</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">AS 1428 Ramp</div>
                <div className="engineering-kpi-value">
                  {wallCalc.rampCheck.slopeRatio !== null ? `1:${wallCalc.rampCheck.slopeRatio.toFixed(1)}` : "Flat"}
                </div>
                <div className="engineering-kpi-sub">
                  {wallCalc.rampCheck.withinSelectedCriteria ? "Within AS 1428" : "Check landing"}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* === 5. CIVIL INFRASTRUCTURE 3D ROAD CORRIDOR === */}
      {discipline === "corridor" && (
        <div className="engineering-studio-grid">
          <div className="engineering-studio-main">
            <EngineeringThreeViewport
              dataTestId="road-corridor-3d"
              title="3D Civil Road Alignment, Cut Batters & Fill Embankments (Module Y)"
              subtitle={`200 m alignment · Prismoidal Cut ${corridorData.report.cutVolumeM3.toFixed(1)} m³ · Fill ${corridorData.report.fillVolumeM3.toFixed(1)} m³ · Net ${corridorData.report.netEarthworkM3.toFixed(1)} m³`}
              height={440}
              initialStyle="solid"
              sceneKey={`road-${corridorMidDepth}-${corridorRoadWidth}-${corridorBatter}`}
              legend={[
                { color: "#334155", label: "Asphalt Carriageway" },
                { color: "#facc15", label: "Design Centerline" },
                { color: "#d97706", label: "Cut Batters (Excavation)" },
                { color: "#059669", label: "Fill Embankments" },
                { color: "#94a3b8", label: "Natural Ground Reference" },
              ]}
              buildScene={(ctx) =>
                buildRoadCorridorScene(ctx, {
                  stations: corridorData.stations,
                  report: corridorData.report,
                })
              }
            />
            <RoadCorridorDetailSvg
              roadWidthM={corridorRoadWidth}
              cutFillDepthM={corridorMidDepth}
              batterSlopeHPerV={corridorBatter}
              report={corridorData.report}
              swept={corridorData.swept}
            />
          </div>
          <aside className="engineering-studio-rail">
            <h3 style={{ margin: 0, fontSize: "15px" }}>Corridor Alignment Controls (Y-01 / Y-02)</h3>
            <div className="engineering-control-row">
              <label>
                <span>CH 130 Cut / Fill Depth (+Cut / −Fill)</span>
                <b>{corridorMidDepth.toFixed(1)} m</b>
              </label>
              <input type="range" min={-3.0} max={2.5} step={0.1} value={corridorMidDepth} onChange={(e) => setCorridorMidDepth(Number(e.target.value))} />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Carriageway Width</span>
                <b>{corridorRoadWidth.toFixed(1)} m</b>
              </label>
              <input type="range" min={6.0} max={14.0} step={0.5} value={corridorRoadWidth} onChange={(e) => setCorridorRoadWidth(Number(e.target.value))} />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Batter Slope (H:1V)</span>
                <b>{corridorBatter.toFixed(1)} : 1</b>
              </label>
              <input type="range" min={0.5} max={3.0} step={0.25} value={corridorBatter} onChange={(e) => setCorridorBatter(Number(e.target.value))} />
            </div>

            <div className="engineering-kpi-grid">
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Cut Volume</div>
                <div className="engineering-kpi-value">{corridorData.report.cutVolumeM3.toFixed(1)} m³</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Fill Volume</div>
                <div className="engineering-kpi-value">{corridorData.report.fillVolumeM3.toFixed(1)} m³</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Net Balance</div>
                <div className="engineering-kpi-value">{corridorData.report.netEarthworkM3.toFixed(1)} m³</div>
                <div className="engineering-kpi-sub">Final RL {corridorData.report.finalElevationM.toFixed(2)} m</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">19m Semi Swept</div>
                <div className="engineering-kpi-value">{corridorData.swept.sweptWidthM.toFixed(2)} m</div>
                <div className="engineering-kpi-sub">Steer {corridorData.swept.requiredSteerDeg.toFixed(1)}°</div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* === 6. MANUFACTURING 3D PARAMETRIC PLATE & CNC CAM TOOLPATH === */}
      {discipline === "cam" && (
        <div className="engineering-studio-grid">
          <div className="engineering-studio-main">
            <EngineeringThreeViewport
              dataTestId="cam-3d"
              title="3D Parametric Machined Steel Plate & 3-Axis CNC G-Code Toolpath (Module M)"
              subtitle="Live extruded corner fillets, through-bore hole, vise fixture, G00 rapid moves & G01 cutting contour"
              height={430}
              initialStyle="solid"
              sceneKey={`cam-${camHoleDia}-${camFilletR}-${camThickness}-${camData.plate.ok}`}
              legend={[
                { color: "#94a3b8", label: "Machined 200×100 Steel Plate" },
                { color: "#06b6d4", label: "G00 Rapid Traverse (Z+25)" },
                { color: "#f59e0b", label: "G01 Cutting Feed Path" },
                { color: "#fbbf24", label: "Carbide Endmill & Spindle" },
              ]}
              buildScene={(ctx) =>
                buildCamPartToolpathScene(ctx, {
                  lengthMm: 200,
                  widthMm: 100,
                  thicknessMm: camThickness,
                  holeDiameterMm: camHoleDia,
                  filletRadiusMm: camFilletR,
                  moves: camData.moves,
                  plateValid: camData.plate.ok,
                })
              }
            />
            <CamPartDrawingSvg
              lengthMm={200}
              widthMm={100}
              thicknessMm={camThickness}
              holeDiameterMm={camHoleDia}
              filletRadiusMm={camFilletR}
              plate={camData.plate}
              sim={camData.sim}
            />
          </div>
          <aside className="engineering-studio-rail">
            <h3 style={{ margin: 0, fontSize: "15px" }}>Parametric Feature &amp; CAM Controls (M-01 / M-09)</h3>
            <div className="engineering-control-row">
              <label>
                <span>Through-Bore Diameter</span>
                <b>Ø{camHoleDia} mm</b>
              </label>
              <input type="range" min={8} max={76} step={2} value={camHoleDia} onChange={(e) => setCamHoleDia(Number(e.target.value))} />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Corner Fillet Radius</span>
                <b>R{camFilletR} mm</b>
              </label>
              <input type="range" min={2} max={44} step={2} value={camFilletR} onChange={(e) => setCamFilletR(Number(e.target.value))} />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>Plate Thickness</span>
                <b>{camThickness} mm</b>
              </label>
              <input type="range" min={6} max={24} step={2} value={camThickness} onChange={(e) => setCamThickness(Number(e.target.value))} />
            </div>

            {!camData.plate.ok ? (
              <div role="alert" style={{ padding: "8px 10px", borderRadius: "6px", background: "#fef2f2", color: "#991b1b", fontSize: "12px" }}>
                <strong>Feature regeneration blocked ({camData.plate.failedFeature}):</strong> {camData.plate.reason}
              </div>
            ) : (
              <div className="engineering-kpi-grid">
                <div className="engineering-kpi">
                  <div className="engineering-kpi-label">Net Volume</div>
                  <div className="engineering-kpi-value">{camData.plate.volumeMm3.toFixed(0)} mm³</div>
                </div>
                <div className="engineering-kpi">
                  <div className="engineering-kpi-label">Steel Mass</div>
                  <div className="engineering-kpi-value">{camData.plate.massKg.toFixed(3)} kg</div>
                </div>
                <div className="engineering-kpi">
                  <div className="engineering-kpi-label">Cut Distance</div>
                  <div className="engineering-kpi-value">{camData.sim.cutDistanceMm.toFixed(0)} mm</div>
                  <div className="engineering-kpi-sub">Cycle {camData.sim.cycleTimeMin.toFixed(2)} min</div>
                </div>
                <div className="engineering-kpi">
                  <div className="engineering-kpi-label">G-Code Audit</div>
                  <div className="engineering-kpi-value">{camData.sim.ok ? "PASS" : "BLOCKED"}</div>
                  <div className="engineering-kpi-sub">{camData.sim.violations.length} collisions</div>
                </div>
              </div>
            )}

            <pre className="engineering-gcode-pre" aria-label="Generated Fanuc G-Code">
              {camData.gcode}
            </pre>
          </aside>
        </div>
      )}

      {/* === 7. FULL-WIDTH PROGRAMME, SUSTAINABILITY & FM (J, W, O) === */}
      {discipline === "commercial" && (
        <div
          style={{
            background: "var(--color-paper, #ffffff)",
            border: "1px solid var(--color-line, #cbd5e1)",
            borderRadius: "12px",
            padding: "14px",
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }}>
            {(
              [
                ["J", "Module J · Programme & Commercial"],
                ["W", "Module W · Whole-life & Sustainability"],
                ["O", "Module O · Operations & FM"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className="engineering-studio-tab"
                aria-selected={commercialSub === id}
                onClick={() => setCommercialSub(id)}
              >
                {label}
              </button>
            ))}
          </div>
          {commercialSub === "J" && <ProgrammeCommercialPanel />}
          {commercialSub === "W" && <WholeLifeSustainabilityPanel />}
          {commercialSub === "O" && <OperationsFmPanel />}
        </div>
      )}
    </div>
  );
}
