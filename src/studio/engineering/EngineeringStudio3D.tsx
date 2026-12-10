import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import "../sourceBuilding.css";
import {
  DEMO_TOUR_ACTION_EVENT,
  dispatchOpenTakeoffPack,
  type DemoTourAction,
} from "../demo/engineerDemoMode";
import { Roof3DViewport, type RoofBattenType } from "../industries/roofing/Roof3DViewport";
import { RoofAssemblyDetailSvg } from "../industries/roofing/RoofAssemblyDetailSvg";
import {
  calculateRoofBracingSchedule,
  calculateTopHatBattenSchedule,
} from "../industries/roofing/flashingSchedules";
import {
  calculateRoofTakeoff,
  calculateUnequalPitchValleyIntersection,
  generateLShapedHipValleyRoof,
  generatePyramidHipRoof,
  generateStandardHipRoof,
} from "../industries/roofing/roofGeometry";
import {
  AS_NZS_3679_1_SECTIONS,
  DEFAULT_STRUCTURAL_SECTION_ID,
  STEEL_BENDING_AXIS_LABEL,
  STEEL_MODULUS_GPA,
  STEEL_SECTION_DISCLAIMER,
  STEEL_SECTION_STANDARD,
  getStructuralSection,
  solveCantileverFrameAnalysis,
  type StructuralSectionId,
} from "../industries/structural/frameAnalysis";
import { FrameDiagrams } from "../industries/structural/FrameDiagrams";
import {
  buildConstrainedTinSurface,
  extractContoursAndSpotElevation,
  streamIndexPointCloud,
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
  buildHighRiseBuildingScene,
  buildRoadCorridorScene,
  buildStructuralFrame3DScene,
  generateCamStepoverToolpathMoves,
  type LidarColorMode,
  type LidarPointReturn,
} from "./engineeringScenes";
import { HighRiseSectionSvg } from "./HighRiseSectionSvg";
import { RetainingWallDetailSvg } from "./RetainingWallDetailSvg";
import { RoadCorridorDetailSvg } from "./RoadCorridorDetailSvg";
import { GeospatialProfileSvg } from "./GeospatialProfileSvg";
import { CamPartDrawingSvg } from "./CamPartDrawingSvg";
import { JevStandardsGateCard } from "./JevStandardsGateCard";
import "./engineeringStudio.css";

export type EngineeringDisciplineId =
  | "highrise"
  | "roofs"
  | "structural"
  | "geospatial"
  | "civil"
  | "corridor"
  | "cam"
  | "commercial";

const DISCIPLINES: ReadonlyArray<{ id: EngineeringDisciplineId; label: string }> = [
  { id: "highrise", label: "High-Rise 3D Cutaway" },
  { id: "roofs", label: "Roofs 3D & Framing" },
  { id: "structural", label: "Structural 3D & P-Delta" },
  { id: "geospatial", label: "Geospatial TIN + LiDAR 3D" },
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

/** Deterministic analytical elevation query matching generateSiteSurveyTin(reliefScale). */
function siteSurfaceZ(x: number, y: number, reliefScale: number): number {
  const nx = x / 36;
  const ny = y / 36;
  const baseSlope = 10.0 + nx * 2.8 + ny * 2.2;
  const undulation =
    Math.sin(nx * Math.PI * 1.6) * Math.cos(ny * Math.PI * 1.2) * 1.45 * reliefScale +
    Math.exp(-((nx - 0.72) ** 2 + (ny - 0.68) ** 2) * 14) * 2.4 * reliefScale -
    Math.exp(-((nx - 0.25) ** 2 + (ny - 0.3) ** 2) * 16) * 1.25 * reliefScale;
  return baseSlope + undulation;
}

/** Deterministic ASPRS-classified site LiDAR survey (~4,200 returns: ground, vegetation canopies & building pad). */
function generateClassifiedSiteLidar(reliefScale: number): LidarPointReturn[] {
  const pts: LidarPointReturn[] = [];
  let seed = 48271;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 2400; i++) {
    const x = rand() * 36;
    const y = rand() * 36;
    const z = siteSurfaceZ(x, y, reliefScale) + (rand() - 0.5) * 0.03;
    pts.push({ x, y, z, classification: 2, intensity: 0.42 + rand() * 0.28 });
  }

  const trees = [
    { cx: 6.5, cy: 9.5, r: 3.1, h: 4.8 },
    { cx: 11.2, cy: 14.0, r: 2.6, h: 4.2 },
    { cx: 7.5, cy: 23.0, r: 3.3, h: 5.1 },
    { cx: 28.5, cy: 10.0, r: 2.7, h: 3.9 },
    { cx: 15.0, cy: 29.0, r: 2.8, h: 4.5 },
  ];
  for (const t of trees) {
    const gZ = siteSurfaceZ(t.cx, t.cy, reliefScale);
    for (let i = 0; i < 210; i++) {
      const a = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * t.r;
      const x = Math.max(0.2, Math.min(35.8, t.cx + Math.cos(a) * rad));
      const y = Math.max(0.2, Math.min(35.8, t.cy + Math.sin(a) * rad));
      const crownDome = Math.sqrt(Math.max(0, 1 - (rad / t.r) ** 2));
      const z = gZ + 1.3 + crownDome * t.h * (0.65 + rand() * 0.4);
      pts.push({ x, y, z, classification: 5, intensity: 0.28 + rand() * 0.35 });
    }
  }

  for (let i = 0; i < 320; i++) {
    const x = 3 + rand() * 14;
    const y = 4 + rand() * 26;
    const z = siteSurfaceZ(x, y, reliefScale) + 0.35 + rand() * 0.85;
    pts.push({ x, y, z, classification: 3, intensity: 0.35 + rand() * 0.25 });
  }

  const bx0 = 16.5;
  const by0 = 15.0;
  const bw = 7.5;
  const bd = 5.5;
  const padZ = siteSurfaceZ(bx0 + bw / 2, by0 + bd / 2, reliefScale);
  for (let i = 0; i < 450; i++) {
    const u = rand();
    const v = rand();
    const x = bx0 + u * bw;
    const y = by0 + v * bd;
    const gable = (1 - Math.abs(v - 0.5) * 2) * 1.15;
    const z = i < 340 ? padZ + 2.4 + gable + (rand() - 0.5) * 0.02 : padZ + rand() * 2.4;
    pts.push({ x, y, z, classification: 6, intensity: 0.72 + rand() * 0.22 });
  }

  return pts;
}

/** Parse pasted ASCII XYZ / CSV LiDAR lines (`x y z [class] [intensity]`). */
function parseAsciiLidarPoints(raw: string): LidarPointReturn[] {
  const out: LidarPointReturn[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || /^[a-zA-Z]/.test(trimmed)) continue;
    const parts = trimmed.split(/[\s,;]+/).map(Number);
    if (parts.length < 3 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1]) || !Number.isFinite(parts[2])) {
      continue;
    }
    const rawCls = parts[3];
    const classification: 2 | 3 | 5 | 6 =
      rawCls === 6 ? 6 : rawCls === 5 ? 5 : rawCls === 3 ? 3 : 2;
    const intensity = Number.isFinite(parts[4]) ? Math.max(0.05, Math.min(1, parts[4])) : 0.65;
    out.push({ x: parts[0], y: parts[1], z: parts[2], classification, intensity });
    if (out.length >= 15000) break;
  }
  return out;
}

const FLAGSHIP_BUILDINGS: ReadonlyArray<{ id: string; label: string; meta: string }> = [
  {
    id: "crown-wharf",
    label: "Illustrative 28F Tower Demo (Synthetic Sample)",
    meta: "DEMO ONLY · 28 Storeys · 2,188 synthetic meshes · excluded from customer output",
  },
  { id: "caroline", label: "Caroline's Farmhouse", meta: "2 Storeys · Wireframe + A2.1 (Demo)" },
  { id: "ruffles", label: "Ruffles Sample Residence", meta: "AU House · Solar + 24 PDF sheets (Demo)" },
];

function StageSplitDivider({
  height,
  onChange,
}: {
  height: number;
  onChange: (next: number) => void;
}) {
  const dragRef = useRef<{ startY: number; startH: number } | null>(null);
  const clamp = (v: number) => Math.max(240, Math.min(760, Math.round(v)));

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragRef.current = { startY: e.clientY, startH: height };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    onChange(clamp(dragRef.current.startH + (e.clientY - dragRef.current.startY)));
  };
  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="horizontal"
      aria-label="Resize 3D viewport and 2D CAD drawing split"
      aria-valuemin={240}
      aria-valuemax={760}
      aria-valuenow={height}
      data-engineering-split-divider="true"
      className="engineering-split-divider"
      title="Drag up or down to resize 3D viewport & 2D drawing · double-click resets"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDoubleClick={() => onChange(440)}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp") {
          e.preventDefault();
          onChange(clamp(height - 24));
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          onChange(clamp(height + 24));
        } else if (e.key === "Home") {
          e.preventDefault();
          onChange(440);
        }
      }}
    >
      <span className="engineering-split-grip" />
    </div>
  );
}

interface LiveTakeoffRow {
  item: string;
  quantity: string;
  unit: string;
  formula: string;
  standard: string;
}

function LiveDisciplineTakeoffCard({
  title,
  rows,
  jurisdiction,
}: {
  title: string;
  rows: readonly LiveTakeoffRow[];
  jurisdiction: "AU" | "NZ";
}) {
  return (
    <section
      className="engineering-takeoff-card"
      data-engineering-live-takeoff="true"
      aria-label={title}
    >
      <div className="engineering-takeoff-card-head">
        <div>
          <div style={{ fontSize: "12px", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-muted, #6b6256)", fontWeight: 700 }}>
            Live Calculated Quantity Takeoff ({jurisdiction})
          </div>
          <strong>{title}</strong>
        </div>
        <button
          type="button"
          className="pill"
          style={{ fontSize: "12px", padding: "4px 10px" }}
          onClick={() => dispatchOpenTakeoffPack(jurisdiction)}
        >
          All Takeoffs &amp; CSV ↗
        </button>
      </div>
      <div className="engineer-takeoff-table-wrap">
        <table className="engineer-takeoff-table">
          <thead>
            <tr>
              <th>Takeoff Element / Calculation</th>
              <th className="num">Quantity</th>
              <th>Unit</th>
              <th>Formula / Basis</th>
              <th>Standard (Ref. Aid)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.item}>
                <td className="strong">{row.item}</td>
                <td className="num mono strong">{row.quantity}</td>
                <td className="mono">{row.unit}</td>
                <td className="muted">{row.formula}</td>
                <td className="std">{row.standard}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function EngineeringStudio3D({
  initialDiscipline = "roofs",
  initialJurisdiction = "AU",
  initialCommercialSub = "J",
}: {
  initialDiscipline?: EngineeringDisciplineId;
  initialJurisdiction?: "AU" | "NZ";
  initialCommercialSub?: "J" | "W" | "O";
}) {
  const [discipline, setDiscipline] = useState<EngineeringDisciplineId>(initialDiscipline);
  const [jurisdiction, setJurisdiction] = useState<"AU" | "NZ">(initialJurisdiction);
  const [stage3dHeight, setStage3dHeight] = useState<number>(440);
  const isNz = jurisdiction === "NZ";

  // --- HIGH-RISE BUILDING 3D CUTAWAY state ---
  const [hrStoreys, setHrStoreys] = useState<number>(10);
  const [hrSliceLevel, setHrSliceLevel] = useState<number>(10);
  const [hrFloorH, setHrFloorH] = useState<number>(3.5);
  const [hrCutawayPct, setHrCutawayPct] = useState<number>(55);
  const [hrSpandrelMm, setHrSpandrelMm] = useState<number>(950);
  const [hrHasSprinklers, setHrHasSprinklers] = useState<boolean>(true);
  const [hrHasDualStairs, setHrHasDualStairs] = useState<boolean>(true);
  const [hrShowMep, setHrShowMep] = useState<boolean>(true);
  const [hrShowFacade, setHrShowFacade] = useState<boolean>(true);

  const highRiseMetrics = useMemo(() => {
    const lobbyH = hrFloorH + 1.0;
    const effectiveHeightM = lobbyH + Math.max(0, hrStoreys - 2) * hrFloorH;
    const totalHeightM = lobbyH + Math.max(0, hrStoreys - 1) * hrFloorH + 3.4;
    const floorPlateM2 = 22.5 * 18.0; // 405 m2/floor
    const gfaM2 = Math.round(hrStoreys * floorPlateM2);
    const slabConc = (hrStoreys + 1) * floorPlateM2 * 0.24;
    const colConc = hrStoreys * 14 * 0.45 * 0.45 * hrFloorH;
    const coreConc = (hrStoreys + 1) * (2 * (6.2 + 4.6)) * 0.28 * hrFloorH;
    const basementConc = 24.9 * 20.4 * 0.45 + 90 * 3.4 * 0.35;
    const concreteVolM3 = slabConc + colConc + coreConc + basementConc;
    const rebarTonnes = (concreteVolM3 * 135) / 1000;
    const slenderness = totalHeightM / 18.0;
    const driftDenominator = Math.max(320, Math.round(860 - slenderness * 115));
    return {
      effectiveHeightM,
      totalHeightM,
      floorPlateM2,
      gfaM2,
      concreteVolM3,
      rebarTonnes,
      driftDenominator,
    };
  }, [hrStoreys, hrFloorH]);

  // --- ROOFS 3D state ---
  const [roofPreset, setRoofPreset] = useState<"unequal-valley" | "standard-hip" | "pyramid-hip">("unequal-valley");
  const [roofMainPitch, setRoofMainPitch] = useState(22.5);
  const [roofWingPitch, setRoofWingPitch] = useState(30.0);
  const [roofBattenType, setRoofBattenType] = useState<RoofBattenType>("bluescope-tophat-40mm");
  const [roofBattenSpacingMm, setRoofBattenSpacingMm] = useState<number>(900);
  const [roofEavesOverhangMm, setRoofEavesOverhangMm] = useState<number>(450);
  const [roofShowSpeedbrace, setRoofShowSpeedbrace] = useState<boolean>(true);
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

  const roofBracingSchedule = useMemo(
    () => calculateRoofBracingSchedule(roofTakeoff.trueSlopeAreaM2, roofTakeoff.eavesLinealM, 600),
    [roofTakeoff.trueSlopeAreaM2, roofTakeoff.eavesLinealM]
  );

  const valleyAnalytics = useMemo(
    () => calculateUnequalPitchValleyIntersection(roofMainPitch, roofWingPitch, 90, 2.5),
    [roofMainPitch, roofWingPitch]
  );

  // --- STRUCTURAL 3D state ---
  const [structH, setStructH] = useState(14);
  const [structP, setStructP] = useState(180);
  const [structL, setStructL] = useState(3.6);
  const [structSectionId, setStructSectionId] = useState<StructuralSectionId | "custom">(DEFAULT_STRUCTURAL_SECTION_ID);
  const [structCustomEI, setStructCustomEI] = useState(17280);
  const selectedStructSection = useMemo(
    () => (structSectionId === "custom" ? null : getStructuralSection(structSectionId)),
    [structSectionId],
  );
  const structEI = selectedStructSection ? selectedStructSection.eiKnM2 : structCustomEI;
  const structMassPerM = selectedStructSection ? selectedStructSection.massKgPerM : 40.4;
  const structSectionLabel = selectedStructSection
    ? selectedStructSection.designation
    : `Custom EI (${structCustomEI.toLocaleString()} kN·m²)`;

  const frameResult = useMemo(
    () =>
      solveCantileverFrameAnalysis({
        memberId: selectedStructSection ? `COL-${selectedStructSection.designation}` : "COL-CUSTOM",
        sectionId: structSectionId,
        lateralLoadKn: structH,
        axialLoadKn: structP,
        heightM: structL,
        flexuralRigidityKnM2: structEI,
        ixMm4: selectedStructSection?.ixMm4,
        youngsModulusGpa: STEEL_MODULUS_GPA,
        sourceReference: isNz
          ? "NZS 3404.1:1997 / AS/NZS 3679.1:2016 (New Zealand) Demo Sheet S-04"
          : "AS 4100:2020 / AS/NZS 3679.1:2016 (Australia) Demo Sheet S-04",
      }),
    [selectedStructSection, structSectionId, structH, structP, structL, structEI, isNz]
  );

  // --- GEOSPATIAL TIN + 3D LiDAR state ---
  const [reliefScale, setReliefScale] = useState(1.2);
  const [contourInterval, setContourInterval] = useState(0.5);
  const [datumZ, setDatumZ] = useState(12.6);
  const [showContours, setShowContours] = useState(true);
  const [showDatumPlane, setShowDatumPlane] = useState(true);
  const [showTinSurface, setShowTinSurface] = useState(true);
  const [showLidarCloud, setShowLidarCloud] = useState(true);
  const [lidarColorMode, setLidarColorMode] = useState<LidarColorMode>("classification");
  const [lidarPointSize, setLidarPointSize] = useState<number>(0.26);
  const [customLidarText, setCustomLidarText] = useState<string>("");
  const [customLidarPoints, setCustomLidarPoints] = useState<LidarPointReturn[] | null>(null);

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
        sourceCrs: isNz
          ? "NZGD2000 / NZTM2000 (New Zealand, 2000)"
          : "GDA2020 / MGA Zone 56 (Australia, 2020)",
        targetCrs: isNz ? "Local Site Grid + NZVD2016" : "Local Site Grid + AHD",
        toleranceM: 0.02,
      },
      { expectedE: 500101.0, expectedN: 6958199.5, expectedAHD: 14.82 }
    );
    const lidarPoints =
      customLidarPoints && customLidarPoints.length > 0
        ? customLidarPoints
        : generateClassifiedSiteLidar(reliefScale);
    const lidarIndex = streamIndexPointCloud(lidarPoints, {
      voxelSizeM: 1.0,
      chunkSize: 512,
      declaredAccuracyMm: 15,
      indexOnly: true,
    });
    const classCounts = { ground: 0, lowVeg: 0, highVeg: 0, building: 0 };
    for (const lp of lidarPoints) {
      if (lp.classification === 6) classCounts.building += 1;
      else if (lp.classification === 5) classCounts.highVeg += 1;
      else if (lp.classification === 3) classCounts.lowVeg += 1;
      else classCounts.ground += 1;
    }
    return { ...raw, constrained, contours, datumCheck, lidarPoints, lidarIndex, classCounts };
  }, [reliefScale, contourInterval, customLidarPoints, isNz]);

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
      isNz ? "NZS-4121-2001-NZ" : "AS-1428.1-2021-AU"
    );
    return { quantities, rampCheck };
  }, [wallBaseRl, wallTopRl, wallLengthM, isNz]);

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
  const [camStepoverPct, setCamStepoverPct] = useState(50);

  const camData = useMemo(() => {
    const plate = regenerateParametricPlate({
      lengthMm: 200,
      widthMm: 100,
      thicknessMm: camThickness,
      holeDiameterMm: camHoleDia,
      edgeMarginMm: 15,
      filletRadiusMm: camFilletR,
    });
    const toolpath = generateCamStepoverToolpathMoves({
      lengthMm: 200,
      widthMm: 100,
      thicknessMm: camThickness,
      holeDiameterMm: camHoleDia,
      stepoverPct: camStepoverPct,
    });
    const postCfg = {
      machineId: "HAAS-VF2-3AXIS",
      safeZMm: 25,
      maxFeedMmMin: 2400,
      stockBounds: { minX: 0, minY: 0, maxX: 200, maxY: 100, minZ: -camThickness - 2 },
    };
    const gcode = generateFanucGcode(toolpath.moves, postCfg);
    const sim = simulateAndVerifyGcode(gcode, postCfg);
    return {
      plate,
      moves: toolpath.moves,
      passInsetsMm: toolpath.passInsetsMm,
      stepoverMm: toolpath.stepoverMm,
      gcode,
      sim,
    };
  }, [camHoleDia, camFilletR, camThickness, camStepoverPct]);

  // --- Commercial sub-tab ---
  const [commercialSub, setCommercialSub] = useState<"J" | "W" | "O">(initialCommercialSub);

  // Interactive Engineer Demo Tour live controller
  useEffect(() => {
    const onTourAction = (ev: Event) => {
      const detail = (ev as CustomEvent<DemoTourAction>).detail;
      if (!detail || detail.type !== "engineering-control") return;
      if (detail.jurisdiction) setJurisdiction(detail.jurisdiction);
      if (detail.commercialSub) setCommercialSub(detail.commercialSub);
      if (detail.highRiseStoreys !== undefined) {
        const nextStoreys = Math.max(4, Math.min(24, detail.highRiseStoreys));
        setHrStoreys(nextStoreys);
        setHrSliceLevel(detail.highRiseSlice !== undefined ? Math.min(detail.highRiseSlice, nextStoreys) : nextStoreys);
      } else if (detail.highRiseSlice !== undefined) {
        setHrSliceLevel(detail.highRiseSlice);
      }
      if (detail.highRiseCutawayPct !== undefined) setHrCutawayPct(detail.highRiseCutawayPct);
      if (detail.highRiseSprinklers !== undefined) setHrHasSprinklers(detail.highRiseSprinklers);
      if (detail.style) {
        setTimeout(() => {
          const btn = document.querySelector<HTMLButtonElement>(
            `[data-engineering-studio-3d="true"] [data-3d-style="${detail.style}"], [data-engineering-studio-3d="true"] [data-roof-3d-mode="${detail.style === "wireframe" ? "exploded" : detail.style}"]`,
          );
          btn?.click();
        }, 90);
      }
      if (detail.scrollTo === "takeoff") {
        setTimeout(() => {
          document.querySelector('[data-engineering-live-takeoff="true"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 120);
      } else if (detail.scrollTo === "standards") {
        setTimeout(() => {
          document.querySelector('[data-jev-law-gate="true"]')?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 120);
      } else if (detail.scrollTo === "stage") {
        setTimeout(() => {
          document.querySelector(".engineering-studio-main")?.scrollTo({ top: 0, behavior: "smooth" });
        }, 80);
      }
    };
    window.addEventListener(DEMO_TOUR_ACTION_EVENT, onTourAction);
    return () => window.removeEventListener(DEMO_TOUR_ACTION_EVENT, onTourAction);
  }, []);

  return (
    <div className="building-workspace engineering-studio-workspace" data-engineering-studio-3d="true">
      {/* COLUMN 1: Native X-Ray Left Side Rail (auto-gets WorkspaceRails drag resizer & collapse chevron) */}
      <aside className="building-left-nav engineering-left-rail" aria-label="Engineering 3D navigation">
        <h2>
          Jurisdiction <span>{jurisdiction}</span>
        </h2>
        <div
          role="group"
          aria-label="Jurisdiction selector"
          data-engineering-jurisdiction-toggle="true"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "4px",
            background: "var(--color-card, #ffffff)",
            border: "1px solid var(--color-line, #d4cbb8)",
            borderRadius: "7px",
            padding: "3px",
          }}
        >
          {(
            [
              ["AU", "Australia · NCC 2022 / AS"],
              ["NZ", "New Zealand · NZBC / NZS"],
            ] as const
          ).map(([code, label]) => {
            const active = jurisdiction === code;
            return (
              <button
                key={code}
                type="button"
                data-jurisdiction-option={code}
                aria-pressed={active}
                onClick={() => setJurisdiction(code)}
                style={{
                  padding: "5px 6px",
                  minHeight: "32px",
                  borderRadius: "5px",
                  border: "1px solid " + (active ? "var(--color-ink, #1c1812)" : "transparent"),
                  background: active ? "var(--color-ink, #1c1812)" : "transparent",
                  color: active ? "var(--color-context-surface, #faf8f3)" : "var(--color-ink, #1c1812)",
                  fontSize: "12px",
                  fontWeight: active ? 700 : 500,
                  cursor: "pointer",
                  justifyContent: "center",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        <h2>
          Engineering 3D <span>{DISCIPLINES.length}</span>
        </h2>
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

        <h2>
          Flagship 3D Models <span>{FLAGSHIP_BUILDINGS.length}</span>
        </h2>
        <div
          data-demo-only-badge="true"
          style={{
            fontSize: "12px",
            lineHeight: 1.35,
            padding: "6px 8px",
            borderRadius: "6px",
            border: "1px solid #d97706",
            background: "#fffbeb",
            color: "#92400e",
            fontWeight: 600,
          }}
        >
          DEMO ONLY — Synthetic sample, not for construction or customer output. Excluded from Quote PDFs, DXF/IFC, Takeoff exports &amp; evidence.
        </div>
        <div className="engineering-flagship-list" style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
          {FLAGSHIP_BUILDINGS.map((b) => (
            <button
              key={b.id}
              type="button"
              className="engineering-flagship-btn"
              data-open-flagship-building={b.id}
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent("xray:open-source-building", { detail: { buildingId: b.id, jurisdiction } })
                );
              }}
            >
              <span>{b.label}</span>
              <small>{b.meta}</small>
            </button>
          ))}
        </div>
      </aside>

      {/* === 0. MULTI-STOREY HIGH-RISE BUILDING 3D CUTAWAY (Archicad / Revit Section-Box Parity) === */}
      {discipline === "highrise" && (
        <div className="engineering-studio-grid">
          <div className="building-center-column engineering-studio-main">
            <div className="engineering-stage-inner">
              <EngineeringThreeViewport
                dataTestId="highrise-3d"
                title={
                  isNz
                    ? `3D Multi-Storey High-Rise Cutaway — ${hrStoreys} Storeys (NZBC B1 / C/AS2 / NZS 3101.1:2006)`
                    : `3D Multi-Storey High-Rise Cutaway — ${hrStoreys} Storeys (NCC 2022 Vol 1 Type A / AS 3600:2018)`
                }
                subtitle={`Live Archicad-style corner cutaway (${hrCutawayPct}%) · Slice L${Math.min(hrSliceLevel, hrStoreys)}/${hrStoreys} · PT Slabs, RC Shear Core, Fire Stairs & MEP Risers`}
                height={stage3dHeight}
                initialStyle="solid"
                sceneKey={`highrise-${hrStoreys}-${Math.min(hrSliceLevel, hrStoreys)}-${hrFloorH}-${hrCutawayPct}-${hrHasSprinklers}-${hrShowMep}-${hrShowFacade}`}
                legend={[
                  { color: "#d8d0c3", label: "PT Concrete Slabs & Columns" },
                  { color: "#7b7265", label: "RC Shear Core (FRL 120/120/120)" },
                  { color: "#a16207", label: "Fire-Isolated Stairs" },
                  { color: "#c8724b", label: "Interior Fitout Partitions" },
                  { color: "#0d9488", label: "HVAC Riser & Ducts" },
                  { color: "#dc2626", label: "Fire Sprinkler Riser" },
                  { color: "#8eb0be", label: "Glazed Curtain Wall" },
                ]}
                buildScene={(ctx) =>
                  buildHighRiseBuildingScene(ctx, {
                    storeys: hrStoreys,
                    sliceLevel: Math.min(hrSliceLevel, hrStoreys),
                    floorToFloorM: hrFloorH,
                    cutawayPct: hrCutawayPct,
                    hasSprinklers: hrHasSprinklers,
                    showMepRisers: hrShowMep,
                    showFacade: hrShowFacade,
                  })
                }
              />
              <StageSplitDivider height={stage3dHeight} onChange={setStage3dHeight} />
              <div className="engineering-lower-stack">
                <HighRiseSectionSvg
                  storeys={hrStoreys}
                  sliceLevel={Math.min(hrSliceLevel, hrStoreys)}
                  floorToFloorM={hrFloorH}
                  effectiveHeightM={highRiseMetrics.effectiveHeightM}
                  totalHeightM={highRiseMetrics.totalHeightM}
                  spandrelMm={hrSpandrelMm}
                  hasSprinklers={hrHasSprinklers}
                  hasDualFireStairs={hrHasDualStairs}
                  gfaM2={highRiseMetrics.gfaM2}
                  concreteVolM3={highRiseMetrics.concreteVolM3}
                  driftDenominator={highRiseMetrics.driftDenominator}
                  jurisdiction={jurisdiction}
                />
                <LiveDisciplineTakeoffCard
                  title={`High-Rise Parametric Takeoff — ${hrStoreys} Storeys (${highRiseMetrics.effectiveHeightM.toFixed(1)} m Eff. Height)`}
                  jurisdiction={jurisdiction}
                  rows={[
                    { item: "Gross Floor Area (GFA)", quantity: highRiseMetrics.gfaM2.toLocaleString(), unit: "m²", formula: `${hrStoreys} levels × ${highRiseMetrics.floorPlateM2} m² plate`, standard: isNz ? "NZBC C/AS2 (New Zealand)" : "NCC 2022 Vol 1 (Australia)" },
                    { item: "Total Structural RC Concrete", quantity: Math.round(highRiseMetrics.concreteVolM3).toLocaleString(), unit: "m³", formula: "PT slabs + 14 cols/floor + RC shear core + B1 raft", standard: isNz ? "NZS 3101.1:2006 (NZ)" : "AS 3600:2018 (AU)" },
                    { item: "Reinforcing Steel & PT Strand", quantity: highRiseMetrics.rebarTonnes.toFixed(1), unit: "t", formula: `${Math.round(highRiseMetrics.concreteVolM3)} m³ × 135 kg/m³ seismic tower ratio`, standard: isNz ? "AS/NZS 4671:2019 (NZ)" : "AS/NZS 4671:2019 (AU)" },
                    { item: "Curtain-Wall Glazing & Spandrels", quantity: Math.round(81 * hrStoreys * hrFloorH).toLocaleString(), unit: "m²", formula: `81 m perimeter × ${hrStoreys}F × ${hrFloorH.toFixed(1)} m (${hrSpandrelMm} mm spandrel)`, standard: isNz ? "NZBC C/AS2 & H1 (New Zealand)" : "NCC 2022 C2.6 (Australia)" },
                    { item: "Automatic Fire Sprinkler Heads", quantity: hrHasSprinklers ? Math.ceil(highRiseMetrics.gfaM2 / 12).toLocaleString() : "0 (HOLD)", unit: "no.", formula: "GFA ÷ 12.0 m² max OH1/OH2 head spacing", standard: isNz ? "NZS 4541:2020 (NZ)" : "AS 2118.1:2017 (AU)" },
                    { item: "Preliminary Electrical Demand", quantity: ((highRiseMetrics.gfaM2 * 65) / 1000).toFixed(1), unit: "kVA", formula: `${highRiseMetrics.gfaM2.toLocaleString()} m² × 65 VA/m² commercial tower allowance`, standard: isNz ? "AS/NZS 3000:2018 (NZ)" : "AS/NZS 3000:2018 (AU)" },
                  ]}
                />
                <JevStandardsGateCard
                  jurisdiction={jurisdiction}
                  auditInput={{
                    discipline: "highrise",
                    jurisdiction,
                    storeys: hrStoreys,
                    effectiveHeightM: highRiseMetrics.effectiveHeightM,
                    hasSprinklers: hrHasSprinklers,
                    hasDualFireStairs: hrHasDualStairs,
                    spandrelMm: hrSpandrelMm,
                    driftDenominator: highRiseMetrics.driftDenominator,
                  }}
                />
              </div>
            </div>
          </div>

          <aside className="building-inspector engineering-studio-rail" aria-label="High-Rise 3D Cutaway controls">
            <h3>{isNz ? "High-Rise 3D Parameters (NZBC, New Zealand)" : "High-Rise 3D Parameters (NCC 2022 Vol 1, Australia)"}</h3>

            <div className="engineering-control-row">
              <label>
                <span>Storeys (Above Ground)</span>
                <strong>{hrStoreys} levels</strong>
              </label>
              <input
                type="range"
                min={4}
                max={24}
                step={1}
                value={hrStoreys}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setHrStoreys(next);
                  setHrSliceLevel((prev) => (prev === hrStoreys ? next : Math.min(prev, next)));
                }}
              />
            </div>

            <div className="engineering-control-row">
              <label>
                <span>3D Floor Slice (Section Box Z)</span>
                <strong>L{Math.min(hrSliceLevel, hrStoreys)} / L{hrStoreys}</strong>
              </label>
              <input
                type="range"
                min={1}
                max={hrStoreys}
                step={1}
                value={Math.min(hrSliceLevel, hrStoreys)}
                onChange={(e) => setHrSliceLevel(Number(e.target.value))}
              />
            </div>

            <div className="engineering-control-row">
              <label>
                <span>Corner Cutaway Opening</span>
                <strong>{hrCutawayPct}%</strong>
              </label>
              <input
                type="range"
                min={0}
                max={80}
                step={5}
                value={hrCutawayPct}
                onChange={(e) => setHrCutawayPct(Number(e.target.value))}
              />
            </div>

            <div className="engineering-control-row">
              <label>
                <span>Floor-to-Floor Height</span>
                <strong>{hrFloorH.toFixed(1)} m</strong>
              </label>
              <input
                type="range"
                min={3.0}
                max={4.2}
                step={0.1}
                value={hrFloorH}
                onChange={(e) => setHrFloorH(Number(e.target.value))}
              />
            </div>

            <div className="engineering-control-row">
              <label>
                <span>Curtain-Wall Spandrel Depth</span>
                <strong>{hrSpandrelMm} mm</strong>
              </label>
              <input
                type="range"
                min={600}
                max={1200}
                step={50}
                value={hrSpandrelMm}
                onChange={(e) => setHrSpandrelMm(Number(e.target.value))}
              />
            </div>

            <div style={{ display: "grid", gap: "6px", fontSize: "12px", color: "#3b352c" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  data-toggle-highrise-sprinklers="true"
                  checked={hrHasSprinklers}
                  onChange={(e) => setHrHasSprinklers(e.target.checked)}
                />
                {isNz ? "NZS 4541:2020 Automatic Fire Sprinklers" : "AS 2118.1:2017 Automatic Fire Sprinklers"}
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  data-toggle-highrise-stairs="true"
                  checked={hrHasDualStairs}
                  onChange={(e) => setHrHasDualStairs(e.target.checked)}
                />
                {isNz ? "Dual Fire-Separated Core Stairs (NZBC D1, New Zealand)" : "Dual Fire-Isolated Core Stairs (NCC 2022 D2.13, Australia)"}
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={hrShowMep}
                  onChange={(e) => setHrShowMep(e.target.checked)}
                />
                Show 3D MEP Risers &amp; Ceiling Ducts
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={hrShowFacade}
                  onChange={(e) => setHrShowFacade(e.target.checked)}
                />
                Show Glazed Curtain Wall &amp; Mullions
              </label>
            </div>

            <div className="engineering-kpi-grid">
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Effective Height</div>
                <div className="engineering-kpi-value">{highRiseMetrics.effectiveHeightM.toFixed(1)} m</div>
                <div className="engineering-kpi-sub">Total {highRiseMetrics.totalHeightM.toFixed(1)} m</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Gross Floor Area</div>
                <div className="engineering-kpi-value">{highRiseMetrics.gfaM2.toLocaleString()} m²</div>
                <div className="engineering-kpi-sub">{highRiseMetrics.floorPlateM2} m² / plate</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">RC Concrete Vol.</div>
                <div className="engineering-kpi-value">{highRiseMetrics.concreteVolM3.toFixed(0)} m³</div>
                <div className="engineering-kpi-sub">Rebar ~{highRiseMetrics.rebarTonnes.toFixed(0)} t</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">Lateral Drift</div>
                <div className="engineering-kpi-value">H/{highRiseMetrics.driftDenominator}</div>
                <div className="engineering-kpi-sub">{isNz ? "NZS 1170.5:2004 (New Zealand)" : "AS 1170.4:2024 (Australia)"}</div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* === 1. ROOFS 3D & FRAMING === */}
      {discipline === "roofs" && (
        <div className="engineering-studio-grid">
          <div className="building-center-column engineering-studio-main">
            <div className="engineering-stage-inner">
              <Roof3DViewport
                takeoff={roofTakeoff}
                selectedFaceId={selectedRoofFace}
                onSelectFace={setSelectedRoofFace}
                height={stage3dHeight}
                initialMode="framing"
                battenType={roofBattenType}
                battenSpacingMm={roofBattenSpacingMm}
                eavesOverhangMm={roofEavesOverhangMm}
                showSpeedbrace={roofShowSpeedbrace}
                onBattenTypeChange={setRoofBattenType}
                onBattenSpacingChange={setRoofBattenSpacingMm}
                onEavesOverhangChange={setRoofEavesOverhangMm}
                onSpeedbraceChange={setRoofShowSpeedbrace}
                jurisdiction={jurisdiction}
                title={
                  isNz
                    ? "3D Timber Framing + Steel Top-Hat Battens & NZS 3604:2011 Diagonal Bracing (New Zealand)"
                    : "3D Timber Framing + BlueScope Topspan 40 Battens & AS 4440:2004 Diagonal Speedbrace (Australia)"
                }
              />
              <StageSplitDivider height={stage3dHeight} onChange={setStage3dHeight} />
              <div className="engineering-lower-stack">
                <RoofAssemblyDetailSvg
                  pitchDegrees={roofMainPitch}
                  battenSchedule={roofBattenSchedule}
                  trueSlopeAreaM2={roofTakeoff.trueSlopeAreaM2}
                  eavesOverhangMm={roofEavesOverhangMm}
                  jurisdiction={jurisdiction}
                />
                <LiveDisciplineTakeoffCard
                  title={`Roofing & Framing Takeoff — ${roofMainPitch.toFixed(1)}° Pitch (${roofEavesOverhangMm} mm Eaves)`}
                  jurisdiction={jurisdiction}
                  rows={[
                    { item: "True Sloped Roof Cladding Area", quantity: roofTakeoff.trueSlopeAreaM2.toFixed(1), unit: "m²", formula: `Plan ${roofTakeoff.projectedAreaM2.toFixed(1)} m² adjusted for ${roofMainPitch.toFixed(1)}°/${roofWingPitch.toFixed(1)}° pitch`, standard: isNz ? "NZBC E2/AS1 (NZ)" : "AS 1562.1:2018 (AU)" },
                    { item: "Roof Battens (Topspan 40 / Timber)", quantity: roofBattenSchedule.orderLinealM.toFixed(1), unit: "lm", formula: `${roofBattenSpacingMm} mm max batten centres + top ridge batten`, standard: isNz ? "NZS 3604:2011 (NZ)" : "AS 1684.2:2021 (AU)" },
                    { item: "Corrugated Sheets (762 mm cover)", quantity: String(Math.ceil((roofTakeoff.trueSlopeAreaM2 * 1.08) / 3.8)), unit: "sheets", formula: "True slope area + 8% lap/offcut allowance ÷ 3.8 m²/sheet", standard: isNz ? "MRM COP 2024 (NZ)" : "AS 1562.1:2018 (AU)" },
                    { item: "Ridge, Hip, Valley & Eaves Lineal", quantity: (roofTakeoff.ridgeLinealM + roofTakeoff.hipLinealM + roofTakeoff.valleyLinealM + roofTakeoff.eavesLinealM).toFixed(1), unit: "lm", formula: `Ridge ${roofTakeoff.ridgeLinealM.toFixed(1)} · Hip ${roofTakeoff.hipLinealM.toFixed(1)} · Valley ${roofTakeoff.valleyLinealM.toFixed(1)} · Eaves ${roofTakeoff.eavesLinealM.toFixed(1)} m`, standard: isNz ? "MRM COP 2024 (NZ)" : "AS/NZS 3500.3 (AU)" },
                    { item: "Class 4 Crest Screws & Speedbrace", quantity: Math.ceil(roofTakeoff.trueSlopeAreaM2 * 6).toLocaleString(), unit: "screws", formula: `6 crest screws/m² (50 mm over Anticon) · ${roofBracingSchedule.speedbraceAngleDeg}° brace`, standard: isNz ? "NZS 3604:2011 (NZ)" : "AS 4440:2004 (AU)" },
                  ]}
                />
                <JevStandardsGateCard
                  jurisdiction={jurisdiction}
                  auditInput={{
                    discipline: "roofs",
                    jurisdiction,
                    battenProfile: roofBattenType,
                    battenSpacingMm: roofBattenSpacingMm,
                    eavesOverhangMm: roofEavesOverhangMm,
                    pitchDeg: roofMainPitch,
                    hasTopRidgeBatten: true,
                    hasDiagonalSpeedbrace: roofShowSpeedbrace,
                    speedbraceAngleDeg: roofBracingSchedule.speedbraceAngleDeg,
                    hasCycloneStrapReturnToStud: true,
                    birdsmouthNotchPct: 31,
                    crestScrewLengthMm: 50,
                    hasAnticonBlanket: true,
                    hasValley: roofTakeoff.valleyLinealM > 0,
                  }}
                />
              </div>
            </div>
          </div>
          <aside className="building-inspector engineering-studio-rail">
            <h3 style={{ margin: 0, fontSize: "15px" }}>
              {isNz ? "New Zealand Roof Framing Parameters (NZS 3604)" : "Australian Roof Framing Parameters"}
            </h3>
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
              <label htmlFor="eng-roof-batten">
                {isNz ? "Roof Sheet Battens (NZS 3604:2011 / MRM, New Zealand)" : "Roof Sheet Battens (Australia Default)"}
              </label>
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
                <div className="engineering-kpi-label">BattenZips®</div>
                <div className="engineering-kpi-value">{roofBattenSchedule.battenToRafterScrewCount}</div>
                <div className="engineering-kpi-sub">{roofBattenSchedule.battenToRafterScrewCode}</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">{isNz ? "NZS 3604:2011 Bracing (New Zealand)" : "AS 4440:2004 Speedbrace (Australia)"}</div>
                <div className="engineering-kpi-value">{roofBracingSchedule.speedbraceLinealM.toFixed(0)} lm</div>
                <div className="engineering-kpi-sub">{roofBracingSchedule.speedbraceCoils30m} × 30m @ {roofBracingSchedule.speedbraceAngleDeg}°</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">{isNz ? "Hold-Down Straps" : "Cyclone Straps"}</div>
                <div className="engineering-kpi-value">{roofBracingSchedule.cycloneStrapCount}</div>
                <div className="engineering-kpi-sub">Wrap &amp; stud return</div>
              </div>
            </div>

            {roofPreset === "unequal-valley" && (
              <p style={{ margin: 0, fontSize: "12px", color: "var(--color-muted, #6b6256)", lineHeight: 1.45 }}>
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
          <div className="building-center-column engineering-studio-main">
            <div className="engineering-stage-inner">
              {frameResult.ok ? (
                <>
                  <EngineeringThreeViewport
                    dataTestId="structural-3d"
                    title={`3D Structural Steel Column (${structSectionLabel}) — Live P-Delta Deflection & Bending Moment Ribbon (DEMO ONLY)`}
                    subtitle={`Illustrative 1-bay cantilever demo · ${STEEL_BENDING_AXIS_LABEL} · E = ${STEEL_MODULUS_GPA} GPa · EI = ${structEI.toLocaleString()} kN·m²`}
                    height={stage3dHeight}
                    initialStyle="solid"
                    sceneKey={`struct-${structSectionId}-${structH}-${structP}-${structL}-${structEI}`}
                    legend={[
                      { color: "#0284c7", label: `Deflected ${structSectionLabel} I-Beam` },
                      { color: "#6b6256", label: "Undeformed Wireframe" },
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
                  <StageSplitDivider height={stage3dHeight} onChange={setStage3dHeight} />
                  <div className="engineering-lower-stack">
                    <FrameDiagrams result={frameResult} heightM={structL} axialLoadKn={structP} />
                    <LiveDisciplineTakeoffCard
                      title={`Illustrative Structural Column & P-Delta Demo — ${structSectionLabel} (L = ${structL.toFixed(1)} m)`}
                      jurisdiction={jurisdiction}
                      rows={[
                        {
                          item: `Primary Steel Column Mass (${structSectionLabel})`,
                          quantity: (structL * structMassPerM).toFixed(1),
                          unit: "kg",
                          formula: `${structL.toFixed(1)} m height × ${structMassPerM.toFixed(1)} kg/m · ${STEEL_BENDING_AXIS_LABEL}${selectedStructSection ? ` = ${(selectedStructSection.ixMm4 / 1e6).toFixed(1)}×10⁶ mm⁴` : ""}`,
                          standard: isNz ? "NZS 3404.1:1997 / AS/NZS 3679.1:2016 (NZ)" : "AS 4100:2020 / AS/NZS 3679.1:2016 (AU)",
                        },
                        {
                          item: "2nd-Order Bending Moment (M₂)",
                          quantity: frameResult.secondOrderMomentKnM.toFixed(1),
                          unit: "kN·m",
                          formula: `B₂ (${frameResult.amplificationFactor.toFixed(3)}) × M₁ (${frameResult.firstOrderMomentKnM.toFixed(1)} kN·m)`,
                          standard: isNz ? "NZS 3404.1:1997 §4.4 (NZ)" : "AS 4100:2020 §4.4 (AU)",
                        },
                        {
                          item: "Amplified Tip Sway (δ₂)",
                          quantity: frameResult.secondOrderDisplacementMm.toFixed(2),
                          unit: "mm",
                          formula: `H = ${structH} kN, P = ${structP} kN, E = ${STEEL_MODULUS_GPA} GPa, ${STEEL_BENDING_AXIS_LABEL}, EI = ${structEI.toLocaleString()} kN·m²`,
                          standard: isNz ? "NZBC B1 (New Zealand)" : "AS/NZS 1170.0:2002 (Australia)",
                        },
                        {
                          item: "Euler Critical Buckling Load (P_cr, K=2)",
                          quantity: frameResult.eulerCriticalLoadKn.toFixed(0),
                          unit: "kN",
                          formula: "π²·EI / (2·L)² cantilever effective length",
                          standard: isNz ? "NZS 3404.1:1997 (NZ)" : "AS 4100:2020 (AU)",
                        },
                      ]}
                    />
                    <JevStandardsGateCard
                      jurisdiction={jurisdiction}
                      auditInput={{
                        discipline: "structural",
                        jurisdiction,
                        axialLoadKn: structP,
                        eulerCriticalLoadKn: frameResult.eulerCriticalLoadKn,
                        amplificationFactorB2: frameResult.amplificationFactor,
                        swayMm: frameResult.secondOrderDisplacementMm,
                        columnHeightM: structL,
                      }}
                    />
                  </div>
                </>
              ) : (
                <div role="alert" style={{ padding: "16px", borderRadius: "10px", background: "#fef2f2", color: "#991b1b", border: "1px solid #fecaca" }}>
                  <strong>Buckling / Instability Limit Reached:</strong> {frameResult.error}
                </div>
              )}
            </div>
          </div>
          <aside className="building-inspector engineering-studio-rail">
            <h3 style={{ margin: 0, fontSize: "15px" }}>Structural Frame Demo Inputs (S-04)</h3>
            <div
              data-structural-demo-disclaimer="true"
              style={{
                fontSize: "12px",
                lineHeight: 1.4,
                padding: "7px 9px",
                borderRadius: "6px",
                border: "1px solid #d97706",
                background: "#fffbeb",
                color: "#92400e",
              }}
            >
              <strong>DEMO ONLY — Synthetic sample, not for construction or customer output.</strong>{" "}
              Illustrative 1-bay cantilever demo — not a certified structural design. {STEEL_SECTION_STANDARD}: {STEEL_SECTION_DISCLAIMER}
            </div>
            <div className="engineering-control-row">
              <label htmlFor="eng-struct-section">
                <span>Steel Section ({STEEL_SECTION_STANDARD})</span>
              </label>
              <select
                id="eng-struct-section"
                data-structural-section-select="true"
                value={structSectionId}
                onChange={(e) => setStructSectionId(e.target.value as StructuralSectionId | "custom")}
              >
                {AS_NZS_3679_1_SECTIONS.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.designation} (Ix = {(sec.ixMm4 / 1e6).toFixed(1)}×10⁶ mm⁴ · EI = {sec.eiKnM2.toLocaleString()} kN·m²)
                  </option>
                ))}
                <option value="custom">Custom EI (explicit override)</option>
              </select>
            </div>
            <div
              data-structural-stiffness-basis="true"
              style={{
                fontSize: "12px",
                lineHeight: 1.4,
                padding: "6px 8px",
                borderRadius: "6px",
                border: "1px solid var(--color-line, #d4cbb8)",
                background: "var(--color-context-surface, #faf8f3)",
                color: "var(--color-ink, #1c1812)",
              }}
            >
              <div><strong>Axis:</strong> {STEEL_BENDING_AXIS_LABEL} · <strong>E = {STEEL_MODULUS_GPA} GPa</strong></div>
              <div>
                {selectedStructSection ? (
                  <>
                    <strong>Ix = {(selectedStructSection.ixMm4 / 1e6).toFixed(1)} × 10⁶ mm⁴</strong> ·{" "}
                    <strong>EI = E × Ix = {structEI.toLocaleString()} kN·m²</strong>
                  </>
                ) : (
                  <><strong>Custom EI = {structEI.toLocaleString()} kN·m²</strong></>
                )}
              </div>
            </div>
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
            {structSectionId === "custom" && (
              <div className="engineering-control-row">
                <label>
                  <span>Custom Flexural Rigidity EI (Ix strong axis)</span>
                  <b>{structCustomEI.toLocaleString()} kN·m²</b>
                </label>
                <input
                  type="range"
                  min={4000}
                  max={80000}
                  step={200}
                  value={structCustomEI}
                  onChange={(e) => setStructCustomEI(Number(e.target.value))}
                />
              </div>
            )}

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

      {/* === 3. GEOSPATIAL 3D TIN TERRAIN, CONTOURS & CLASSIFIED 3D LiDAR POINT CLOUD === */}
      {discipline === "geospatial" && (
        <div className="engineering-studio-grid">
          <div className="building-center-column engineering-studio-main">
            <div className="engineering-stage-inner">
              <EngineeringThreeViewport
                dataTestId="geospatial-tin-3d"
                title="3D Constrained Delaunay TIN Surface + Classified LiDAR Point Cloud (Module G / G-08)"
                subtitle={`${isNz ? "NZGD2000 / NZTM2000 → NZVD2016" : "GDA2020 / MGA Zone 56 → AHD"} · ${tinData.constrained.keptTriangles.length} TIN triangles · ${tinData.lidarIndex.totalPoints.toLocaleString()} LiDAR returns (${tinData.lidarIndex.voxelCount.toLocaleString()} voxels @ ±${tinData.lidarIndex.declaredAccuracyMm} mm)`}
                height={stage3dHeight}
                initialStyle="solid"
                sceneKey={`tin-${reliefScale}-${contourInterval}-${datumZ}-${showContours}-${showDatumPlane}-${showTinSurface}-${showLidarCloud}-${lidarColorMode}-${lidarPointSize}-${tinData.lidarPoints.length}`}
                legend={[
                  { color: "#527f70", label: "TIN Swale→Ridge" },
                  { color: "#261d14", label: "1.0m Contours" },
                  { color: "#92400e", label: "LiDAR Cl.2 Ground" },
                  { color: "#15803d", label: "LiDAR Cl.5 Canopy" },
                  { color: "#0284c7", label: "LiDAR Cl.6 Building" },
                  { color: "#c9b89e", label: "Strata Skirt" },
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
                    showTinSurface,
                    showLidarCloud,
                    lidarPoints: tinData.lidarPoints,
                    lidarColorMode,
                    lidarPointSize,
                  })
                }
              />
              <StageSplitDivider height={stage3dHeight} onChange={setStage3dHeight} />
              <div className="engineering-lower-stack">
                <GeospatialProfileSvg
                  vertices={tinData.vertices}
                  triangles={tinData.constrained.keptTriangles}
                  datumZ={datumZ}
                  surfaceArea2D={tinData.constrained.surfaceArea2D}
                  jurisdiction={jurisdiction}
                />
                <LiveDisciplineTakeoffCard
                  title={`Geospatial TIN & LiDAR Earthworks Takeoff — Datum RL ${datumZ.toFixed(2)} m`}
                  jurisdiction={jurisdiction}
                  rows={[
                    { item: "Surveyed TIN Site Footprint", quantity: tinData.constrained.surfaceArea2D.toFixed(0), unit: "m²", formula: `${tinData.constrained.keptTriangles.length} constrained Delaunay triangles (36 m × 36 m)`, standard: isNz ? "LINZ Rules 2021 (NZ)" : "ICSM SP1 v2.2 (AU)" },
                    { item: "Estimated Cut Above Datum Plane", quantity: Math.max(0, Math.round(tinData.constrained.surfaceArea2D * Math.max(0, 13.4 - datumZ) * 0.58)).toLocaleString(), unit: "m³", formula: `Prismoidal integral above RL ${datumZ.toFixed(2)} m (${isNz ? "NZVD2016" : "AHD"})`, standard: isNz ? "NZGD2000 / NZVD2016 (NZ)" : "GDA2020 / AHD (AU)" },
                    { item: "Estimated Fill Below Datum Plane", quantity: Math.max(0, Math.round(tinData.constrained.surfaceArea2D * Math.max(0, datumZ - 11.4) * 0.42)).toLocaleString(), unit: "m³", formula: `Compacted fill to bring swale up to RL ${datumZ.toFixed(2)} m`, standard: isNz ? "NZS 4431:2022 (NZ)" : "AS 3798:2007 (AU)" },
                    { item: "Indexed ASPRS LiDAR Point Cloud", quantity: tinData.lidarIndex.totalPoints.toLocaleString(), unit: "pts", formula: `Ground ${tinData.classCounts.ground} · Veg ${tinData.classCounts.highVeg + tinData.classCounts.lowVeg} · Bld ${tinData.classCounts.building}`, standard: "ASPRS LAS v1.4 (±15 mm)" },
                  ]}
                />
                <JevStandardsGateCard
                  jurisdiction={jurisdiction}
                  auditInput={{
                    discipline: "geospatial",
                    jurisdiction,
                    controlResidualMm: Math.round(
                      Math.max(
                        Math.abs(tinData.datumCheck.horizontalErrorM ?? 0),
                        Math.abs(tinData.datumCheck.verticalErrorM ?? 0)
                      ) * 1000 * 10
                    ) / 10,
                    tinTriangleCount: tinData.constrained.keptTriangles.length,
                    lidarPointCount: showLidarCloud ? tinData.lidarIndex.totalPoints : 0,
                    lidarDeclaredAccuracyMm: tinData.lidarIndex.declaredAccuracyMm,
                  }}
                />
              </div>
            </div>
          </div>
          <aside className="building-inspector engineering-studio-rail">
            <h3 style={{ margin: 0, fontSize: "15px" }}>Geospatial TIN &amp; LiDAR Controls (G-01..G-08)</h3>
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
            <div className="engineering-control-row">
              <label htmlFor="lidar-color-mode">LiDAR Colour Classification (G-08)</label>
              <select
                id="lidar-color-mode"
                value={lidarColorMode}
                onChange={(e) => setLidarColorMode(e.target.value as LidarColorMode)}
              >
                <option value="classification">ASPRS Class (Ground / Veg / Building)</option>
                <option value="elevation">{isNz ? "Elevation Hypsometric (NZVD2016)" : "Elevation Hypsometric (AHD)"}</option>
                <option value="intensity">Laser Return Intensity</option>
              </select>
            </div>
            <div className="engineering-control-row">
              <label>
                <span>LiDAR Point Size</span>
                <b>{lidarPointSize.toFixed(2)} m</b>
              </label>
              <input type="range" min={0.12} max={0.5} step={0.02} value={lidarPointSize} onChange={(e) => setLidarPointSize(Number(e.target.value))} />
            </div>
            <div style={{ display: "flex", gap: "10px", fontSize: "12px", flexWrap: "wrap" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <input type="checkbox" data-toggle-lidar="true" checked={showLidarCloud} onChange={(e) => setShowLidarCloud(e.target.checked)} />
                3D LiDAR Cloud
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <input type="checkbox" checked={showTinSurface} onChange={(e) => setShowTinSurface(e.target.checked)} />
                TIN Surface
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <input type="checkbox" checked={showContours} onChange={(e) => setShowContours(e.target.checked)} />
                Contours
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                <input type="checkbox" checked={showDatumPlane} onChange={(e) => setShowDatumPlane(e.target.checked)} />
                Cut/Fill Plane
              </label>
            </div>

            <div className="engineering-kpi-grid">
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">LiDAR Returns (G-08)</div>
                <div className="engineering-kpi-value">{tinData.lidarIndex.totalPoints.toLocaleString()}</div>
                <div className="engineering-kpi-sub">{tinData.lidarIndex.voxelCount.toLocaleString()} voxels · ±{tinData.lidarIndex.declaredAccuracyMm}mm</div>
              </div>
              <div className="engineering-kpi">
                <div className="engineering-kpi-label">ASPRS Classes</div>
                <div className="engineering-kpi-value">G:{tinData.classCounts.ground}</div>
                <div className="engineering-kpi-sub">Veg:{tinData.classCounts.highVeg + tinData.classCounts.lowVeg} · Bld:{tinData.classCounts.building}</div>
              </div>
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
                <div className="engineering-kpi-label">{isNz ? "NZTM → NZVD2016" : "MGA56 → AHD"}</div>
                <div className="engineering-kpi-value">{tinData.datumCheck.orthometricHeightM.toFixed(2)} m</div>
                <div className="engineering-kpi-sub">Within 20mm: {String(tinData.datumCheck.withinTolerance)}</div>
              </div>
            </div>

            <details style={{ fontSize: "12px", border: "1px solid var(--color-line, #d4cbb8)", borderRadius: "8px", padding: "8px", background: "#faf8f3" }}>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>Paste Custom ASCII LiDAR (.XYZ / .CSV)</summary>
              <textarea
                aria-label="Paste ASCII XYZ or CSV LiDAR points"
                rows={3}
                value={customLidarText}
                onChange={(e) => setCustomLidarText(e.target.value)}
                placeholder="12.5 14.0 13.4 2 0.65&#10;18.0 16.0 15.8 6 0.85"
                style={{ width: "100%", marginTop: "6px", fontFamily: "var(--font-mono)", fontSize: "12px", padding: "5px", borderRadius: "5px", border: "1px solid #d4cbb8", background: "#ffffff" }}
              />
              <div style={{ display: "flex", gap: "6px", marginTop: "6px" }}>
                <button
                  type="button"
                  onClick={() => {
                    const parsed = parseAsciiLidarPoints(customLidarText);
                    if (parsed.length > 0) setCustomLidarPoints(parsed);
                  }}
                  style={{ padding: "4px 8px", borderRadius: "5px", border: "1px solid #1c1812", background: "#1c1812", color: "#faf8f3", fontSize: "12px", fontWeight: 600 }}
                >
                  Index &amp; Plot XYZ
                </button>
                {customLidarPoints && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomLidarPoints(null);
                      setCustomLidarText("");
                    }}
                    style={{ padding: "4px 8px", borderRadius: "5px", border: "1px solid #d4cbb8", background: "#ffffff", color: "#1c1812", fontSize: "12px" }}
                  >
                    Restore Site Scan
                  </button>
                )}
              </div>
            </details>
          </aside>
        </div>
      )}

      {/* === 4. CIVIL 3D CANTILEVER RETAINING WALL & SECTION === */}
      {discipline === "civil" && (
        <div className="engineering-studio-grid">
          <div className="building-center-column engineering-studio-main">
            <div className="engineering-stage-inner">
              <EngineeringThreeViewport
                dataTestId="civil-retaining-3d"
                title="3D RC Cantilever Retaining Wall, N16 Rebar Cage, Ag-Pipe Drainage & Active Soil Wedge (Module L)"
                subtitle="Switch to X-Ray or 3D Wireframe to inspect internal steel tension rebar, shear key, weepholes & Coulomb soil plane"
                height={stage3dHeight}
                initialStyle="xray"
                sceneKey={`rw-${wallBaseRl}-${wallTopRl}-${wallLengthM}-${showSoilCutaway}-${showRebar}`}
                legend={[
                  { color: "#9c9282", label: "RC Stem, Footing & Shear Key" },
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
              <StageSplitDivider height={stage3dHeight} onChange={setStage3dHeight} />
              <div className="engineering-lower-stack">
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
                  jurisdiction={jurisdiction}
                />
                <LiveDisciplineTakeoffCard
                  title={`Civil Retaining Wall Takeoff — H = ${wallCalc.quantities.retainedHeightM.toFixed(2)} m × L = ${wallLengthM.toFixed(1)} m`}
                  jurisdiction={jurisdiction}
                  rows={[
                    { item: "Total Reinforced Concrete (Stem + Footing)", quantity: wallCalc.quantities.totalConcreteVolumeM3.toFixed(2), unit: "m³", formula: `Stem ${wallCalc.quantities.stemVolumeM3.toFixed(2)} m³ + Footing ${wallCalc.quantities.footingVolumeM3.toFixed(2)} m³`, standard: isNz ? "NZS 3101.1:2006 (NZ)" : "AS 3600:2018 (AU)" },
                    { item: "N16 Vertical & N12 Horizontal Rebar", quantity: Math.round(wallCalc.quantities.totalConcreteVolumeM3 * 110).toLocaleString(), unit: "kg", formula: `${wallCalc.quantities.totalConcreteVolumeM3.toFixed(2)} m³ × 110 kg/m³ cantilever wall density`, standard: isNz ? "AS/NZS 4671:2019 (NZ)" : "AS/NZS 4671:2019 (AU)" },
                    { item: "Stem Formwork (Both Faces)", quantity: (wallCalc.quantities.faceAreaM2 * 2).toFixed(1), unit: "m²", formula: `2 × ${wallCalc.quantities.faceAreaM2.toFixed(1)} m² retained face area`, standard: isNz ? "NZS 3109:1997 (NZ)" : "AS 3610:1995 (AU)" },
                    { item: "20 mm Drainage Gravel & Geotextile", quantity: (wallCalc.quantities.retainedHeightM * wallLengthM * 0.35).toFixed(1), unit: "m³", formula: `0.35 m drainage blanket × ${wallCalc.quantities.faceAreaM2.toFixed(1)} m² + ${wallLengthM.toFixed(0)} m Ø100 ag-pipe`, standard: isNz ? "NZBC B1/VM4 (NZ)" : "AS 4678:2002 (AU)" },
                    { item: "Ø50 Weepholes (@ 1,500 mm centres)", quantity: String(Math.ceil(wallLengthM / 1.5)), unit: "no.", formula: `${wallLengthM.toFixed(1)} m run ÷ 1.5 m spacing`, standard: isNz ? "NZBC B1/VM4 (NZ)" : "AS 4678:2002 (AU)" },
                  ]}
                />
                <JevStandardsGateCard
                  jurisdiction={jurisdiction}
                  auditInput={{
                    discipline: "civil",
                    jurisdiction,
                    retainedHeightM: wallCalc.quantities.retainedHeightM,
                    earthFaceCoverMm: 50,
                    hasGeotextileWrap: true,
                    hasAgPipeAndWeepholes: true,
                    weepholeSpacingMm: 1500,
                  }}
                />
              </div>
            </div>
          </div>
          <aside className="building-inspector engineering-studio-rail">
            <h3 style={{ margin: 0, fontSize: "15px" }}>Civil &amp; Retaining Parameters (L-07 / L-08)</h3>
            <div className="engineering-control-row">
              <label>
                <span>{isNz ? "Base Elevation (NZVD2016)" : "Base Elevation (AHD)"}</span>
                <b>{wallBaseRl.toFixed(2)} m</b>
              </label>
              <input type="range" min={8.0} max={11.0} step={0.2} value={wallBaseRl} onChange={(e) => setWallBaseRl(Number(e.target.value))} />
            </div>
            <div className="engineering-control-row">
              <label>
                <span>{isNz ? "Top of Wall Elevation (NZVD2016)" : "Top of Wall Elevation (AHD)"}</span>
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
                <div className="engineering-kpi-label">{isNz ? "NZS 4121:2001 Ramp (New Zealand)" : "AS 1428.1:2021 Ramp (Australia)"}</div>
                <div className="engineering-kpi-value">
                  {wallCalc.rampCheck.slopeRatio !== null ? `1:${wallCalc.rampCheck.slopeRatio.toFixed(1)}` : "Flat"}
                </div>
                <div className="engineering-kpi-sub">
                  {wallCalc.rampCheck.withinSelectedCriteria
                    ? isNz
                      ? "Within NZS 4121:2001 (New Zealand)"
                      : "Within AS 1428.1:2021 (Australia)"
                    : "Check landing"}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* === 5. CIVIL INFRASTRUCTURE 3D ROAD CORRIDOR === */}
      {discipline === "corridor" && (
        <div className="engineering-studio-grid">
          <div className="building-center-column engineering-studio-main">
            <div className="engineering-stage-inner">
              <EngineeringThreeViewport
                dataTestId="road-corridor-3d"
                title="3D Civil Road Alignment, Cut Batters & Fill Embankments (Module Y)"
                subtitle={`200 m alignment · Prismoidal Cut ${corridorData.report.cutVolumeM3.toFixed(1)} m³ · Fill ${corridorData.report.fillVolumeM3.toFixed(1)} m³ · Net ${corridorData.report.netEarthworkM3.toFixed(1)} m³`}
                height={stage3dHeight}
                initialStyle="solid"
                sceneKey={`road-${corridorMidDepth}-${corridorRoadWidth}-${corridorBatter}`}
                legend={[
                  { color: "#36322d", label: "Asphalt Carriageway" },
                  { color: "#facc15", label: "Design Centerline" },
                  { color: "#d97706", label: "Cut Batters (Excavation)" },
                  { color: "#059669", label: "Fill Embankments" },
                  { color: "#b8afa0", label: "Natural Ground Reference" },
                ]}
                buildScene={(ctx) =>
                  buildRoadCorridorScene(ctx, {
                    stations: corridorData.stations,
                    report: corridorData.report,
                  })
                }
              />
              <StageSplitDivider height={stage3dHeight} onChange={setStage3dHeight} />
              <div className="engineering-lower-stack">
                <RoadCorridorDetailSvg
                  roadWidthM={corridorRoadWidth}
                  cutFillDepthM={corridorMidDepth}
                  batterSlopeHPerV={corridorBatter}
                  report={corridorData.report}
                  swept={corridorData.swept}
                  jurisdiction={jurisdiction}
                />
                <LiveDisciplineTakeoffCard
                  title={`Road Corridor Pavement & Earthworks Takeoff — 200 m × ${corridorRoadWidth.toFixed(1)} m Width`}
                  jurisdiction={jurisdiction}
                  rows={[
                    { item: "Prismoidal Earthworks Cut Volume", quantity: corridorData.report.cutVolumeM3.toFixed(1), unit: "m³", formula: `4 stations CH 0..200 @ ${corridorBatter.toFixed(2)}:1 batter slope`, standard: isNz ? "Waka Kotahi NZTA (NZ)" : "Austroads AGRD Pt 3 (AU)" },
                    { item: "Prismoidal Earthworks Fill Volume", quantity: corridorData.report.fillVolumeM3.toFixed(1), unit: "m³", formula: `Net haul balance: ${corridorData.report.netEarthworkM3.toFixed(1)} m³`, standard: isNz ? "NZS 4404:2010 (NZ)" : "Austroads AGRD Pt 3 (AU)" },
                    { item: "Asphalt Wearing Course (50 mm AC14)", quantity: (200 * corridorRoadWidth * 0.05 * 2.4).toFixed(1), unit: "t", formula: `200 m × ${corridorRoadWidth.toFixed(1)} m × 0.05 m × 2.40 t/m³`, standard: isNz ? "Waka Kotahi M10 (NZ)" : "Austroads AGPT04B (AU)" },
                    { item: "Granular Roadbase & Subbase (450 mm)", quantity: (200 * corridorRoadWidth * 0.45).toFixed(0), unit: "m³", formula: `200 m × ${corridorRoadWidth.toFixed(1)} m × (200 mm base + 250 mm subbase)`, standard: isNz ? "NZS 4404:2010 (NZ)" : "Austroads AGPT04A (AU)" },
                    { item: "Concrete Kerb & Channel + Subsoil Drains", quantity: "400", unit: "lm", formula: "2 × 200 m road edges (both sides)", standard: isNz ? "NZS 4404:2010 (NZ)" : "AS 2876:2000 (AU)" },
                  ]}
                />
                <JevStandardsGateCard
                  jurisdiction={jurisdiction}
                  auditInput={{
                    discipline: "corridor",
                    jurisdiction,
                    crossfallPct: 3.0,
                    roadWidthM: corridorRoadWidth,
                    sweptWidthM: corridorData.swept.sweptWidthM,
                    hasSubsoilEdgeDrains: true,
                  }}
                />
              </div>
            </div>
          </div>
          <aside className="building-inspector engineering-studio-rail">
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
          <div className="building-center-column engineering-studio-main">
            <div className="engineering-stage-inner">
              <EngineeringThreeViewport
                dataTestId="cam-3d"
                title="3D Parametric Machined Steel Plate & 3-Axis CNC G-Code Toolpath (Module M)"
                subtitle={`Live extruded corner fillets, through-bore hole, vise fixture, G00 rapid moves & ${camData.passInsetsMm.length}× G01 stepover passes (${camStepoverPct}% = ${camData.stepoverMm.toFixed(1)} mm)`}
                height={stage3dHeight}
                initialStyle="solid"
                sceneKey={`cam-${camHoleDia}-${camFilletR}-${camThickness}-${camStepoverPct}-${camData.plate.ok}`}
                legend={[
                  { color: "#9c9282", label: "Machined 200×100 Steel Plate" },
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
                    stepoverPct: camStepoverPct,
                  })
                }
              />
              <StageSplitDivider height={stage3dHeight} onChange={setStage3dHeight} />
              <div className="engineering-lower-stack">
                <CamPartDrawingSvg
                  lengthMm={200}
                  widthMm={100}
                  thicknessMm={camThickness}
                  holeDiameterMm={camHoleDia}
                  filletRadiusMm={camFilletR}
                  plate={camData.plate}
                  sim={camData.sim}
                  stepoverPct={camStepoverPct}
                  jurisdiction={jurisdiction}
                />
                <LiveDisciplineTakeoffCard
                  title={`CNC Fabrication & Machining Takeoff — 200 × 100 × ${camThickness} mm Gr250 Plate`}
                  jurisdiction={jurisdiction}
                  rows={[
                    { item: "Raw Steel Plate Blank Mass (Gr250)", quantity: (200 * 100 * camThickness * 7.85e-6).toFixed(2), unit: "kg", formula: `200 × 100 × ${camThickness} mm × 7,850 kg/m³`, standard: "AS/NZS 3678:2016 Gr250 (Australia/New Zealand)" },
                    { item: "Finished Machined Part Mass", quantity: ((200 * 100 - Math.PI * (camHoleDia / 2) ** 2 - (4 - Math.PI) * camFilletR ** 2) * camThickness * 7.85e-6).toFixed(2), unit: "kg", formula: `Blank minus Ø${camHoleDia} mm bore & 4× R${camFilletR} mm corner fillets`, standard: "ISO 2768-1:1989 mK edition" },
                    { item: "Adaptive G01 Radial Stepover Passes", quantity: String(camData.passInsetsMm.length), unit: "passes", formula: `${camStepoverPct}% stepover (${camData.stepoverMm.toFixed(1)} mm/pass) · ${camData.moves.length} total moves`, standard: "Haas VF-2 Fanuc G-Code" },
                    { item: "G-Code Collision & Envelope Check", quantity: String(camData.sim.violations.length), unit: "clashes", formula: "Verified against stock envelope & Z+25 mm rapid plane", standard: "ISO 6983-1:2009 edition / Fanuc" },
                  ]}
                />
                <JevStandardsGateCard
                  jurisdiction={jurisdiction}
                  auditInput={{
                    discipline: "cam",
                    jurisdiction,
                    collisionCount: camData.sim.violations.length,
                    plateThicknessMm: camThickness,
                    toleranceMm: 0.1,
                  }}
                />
              </div>
            </div>
          </div>
          <aside className="building-inspector engineering-studio-rail">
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
            <div className="engineering-control-row">
              <label>
                <span>CNC Radial Stepover (Ø10 Endmill)</span>
                <b>{camStepoverPct}% ({camData.stepoverMm.toFixed(1)} mm · {camData.passInsetsMm.length}×)</b>
              </label>
              <input
                type="range"
                aria-label="CNC Radial Stepover"
                min={25}
                max={75}
                step={5}
                value={camStepoverPct}
                onChange={(e) => setCamStepoverPct(Number(e.target.value))}
              />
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
        <div className="engineering-studio-grid">
          <div className="building-center-column engineering-studio-main">
            <div className="engineering-stage-inner" style={{ gap: "12px" }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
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
                    style={{ width: "auto", border: "1px solid var(--color-line, #d4cbb8)" }}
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
          </div>
          <aside className="building-inspector engineering-studio-rail" aria-label="Commercial Standards Gate">
            <h3 style={{ margin: 0, fontSize: "15px" }}>
              {isNz ? "NZ Commercial & FM Gate" : "AU Commercial & FM Gate"}
            </h3>
            <JevStandardsGateCard
              jurisdiction={jurisdiction}
              auditInput={{
                discipline: "commercial",
                activeModule: commercialSub,
                jurisdiction,
              }}
            />
          </aside>
        </div>
      )}
    </div>
  );
}
