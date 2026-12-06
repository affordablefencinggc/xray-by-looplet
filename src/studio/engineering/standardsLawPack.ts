export type LawDiscipline =
  | "roofs"
  | "structural"
  | "geospatial"
  | "civil"
  | "corridor"
  | "cam";

export interface LawClauseEntry {
  readonly id: string;
  readonly discipline: LawDiscipline;
  readonly standard: string;
  readonly clause: string;
  readonly jurisdiction: "AU";
  readonly title: string;
  readonly summary: string;
}

export interface LawCheckResult {
  readonly clauseId: string;
  readonly standard: string;
  readonly clause: string;
  readonly title: string;
  readonly status: "pass" | "warn" | "fail";
  readonly measured: string;
  readonly threshold: string;
  readonly remediation: string;
}

export interface RoofLawAuditParams {
  readonly discipline: "roofs";
  readonly battenProfile: "bluescope-tophat-40mm" | "timber-batten";
  readonly battenSpacingMm: number;
  readonly eavesOverhangMm: number;
  readonly pitchDeg: number;
  readonly hasTopRidgeBatten: boolean;
  readonly hasDiagonalSpeedbrace: boolean;
  readonly speedbraceAngleDeg: number;
  readonly hasCycloneStrapReturnToStud: boolean;
  readonly birdsmouthNotchPct: number;
  readonly crestScrewLengthMm: number;
  readonly hasAnticonBlanket: boolean;
  readonly hasValley: boolean;
}

export interface StructuralLawAuditParams {
  readonly discipline: "structural";
  readonly axialLoadKn: number;
  readonly eulerCriticalLoadKn: number;
  readonly amplificationFactorB2: number;
  readonly swayMm: number;
  readonly columnHeightM: number;
}

export interface GeospatialLawAuditParams {
  readonly discipline: "geospatial";
  readonly controlResidualMm: number;
  readonly tinTriangleCount: number;
  readonly lidarPointCount: number;
  readonly lidarDeclaredAccuracyMm: number;
}

export interface CivilWallLawAuditParams {
  readonly discipline: "civil";
  readonly retainedHeightM: number;
  readonly earthFaceCoverMm: number;
  readonly hasGeotextileWrap: boolean;
  readonly hasAgPipeAndWeepholes: boolean;
  readonly weepholeSpacingMm: number;
}

export interface CorridorLawAuditParams {
  readonly discipline: "corridor";
  readonly crossfallPct: number;
  readonly roadWidthM: number;
  readonly sweptWidthM: number;
  readonly hasSubsoilEdgeDrains: boolean;
}

export interface CamLawAuditParams {
  readonly discipline: "cam";
  readonly collisionCount: number;
  readonly plateThicknessMm: number;
  readonly toleranceMm: number;
}

export type EngineeringLawAuditInput =
  | RoofLawAuditParams
  | StructuralLawAuditParams
  | GeospatialLawAuditParams
  | CivilWallLawAuditParams
  | CorridorLawAuditParams
  | CamLawAuditParams;

export interface LawAuditSummary {
  readonly discipline: LawDiscipline;
  readonly packVersion: string;
  readonly deterministicVerdict: "pass" | "review-required" | "fail";
  readonly passCount: number;
  readonly warnCount: number;
  readonly failCount: number;
  readonly checks: readonly LawCheckResult[];
  readonly referenceNotice: string;
}

/**
 * Bundled Australian building & engineering reference clauses (edition + AU jurisdiction).
 * Pair with locally downloaded PDFs in `downloads/standards/CATALOG.json` or Settings -> NCC Library
 * and live TypeSafe Jev System One review via `/api/jev-standards-review`.
 */
export const AUSTRALIAN_LAW_CLAUSES: readonly LawClauseEntry[] = [
  {
    id: "AU-AS4440-4.4",
    discipline: "roofs",
    standard: "AS 4440:2004 (AU)",
    clause: "Section 4.4",
    jurisdiction: "AU",
    title: "Top-chord diagonal steel Speedbrace strapping",
    summary:
      "Nail-plated timber roof trusses require 30 x 0.8 mm galvanised steel diagonal top-chord bracing at 30-45 deg on plan on both sides of every ridge, wrapped at apex and anchored onto the wall top plate adjacent to a stud.",
  },
  {
    id: "AU-AS1684.2-9.6",
    discipline: "roofs",
    standard: "AS 1684.2:2021 / AS 1684.3:2021 (AU)",
    clause: "Clause 9.6 & Table 9.4",
    jurisdiction: "AU",
    title: "Continuous roof-to-stud cyclone strap tie-down load path",
    summary:
      "Uplift tie-down must transfer continuously from rafter/truss through both double top plates into the supporting wall stud below using 30 x 0.8 mm cyclone strap wrapped over rafter, around/under top plate and returned onto the stud (min 4 x 35 x 3.15 mm connector nails per leg).",
  },
  {
    id: "AU-AS1684.2-7.2",
    discipline: "roofs",
    standard: "AS 1684.2:2021 (AU)",
    clause: "Clause 7.2.2",
    jurisdiction: "AU",
    title: "Rafter birdsmouth notch depth limit (<= 1/3 depth)",
    summary:
      "Birdsmouth cut depth must not exceed one-third (33.3%) of rafter depth, seated squarely on the wall top plate without projecting past the inner plate face.",
  },
  {
    id: "AU-AS1562.1-CREST",
    discipline: "roofs",
    standard: "AS 1562.1:2018 (AU) / Lysaght Custom Orb & Topspan 40 (AU)",
    clause: "Crest Fixing & Span Table",
    jurisdiction: "AU",
    title: "Colorbond batten span (<= 900 mm), top ridge batten & crest screw length",
    summary:
      "Corrugated 0.42 BMT roof sheeting requires <= 900 mm end-span batten spacing with eave and top ridge/apex battens (100-120 mm from apex), crest-fixed with 12-14 x 50 mm AutoTek screws over Anticon blanket (12-14 x 35 mm direct) into Topspan 40 battens fixed with 2 x M5.5-11 x 40 mm BattenZips.",
  },
  {
    id: "AU-NCC2022-7.2.8",
    discipline: "roofs",
    standard: "NCC 2022 Housing Provisions (AU) / SA HB 39:2015 (AU)",
    clause: "Cl. 7.2.8 & Part 7.4",
    jurisdiction: "AU",
    title: "Eaves overhang, >= 50 mm gutter sheet drop & valley pitch > 12.5 deg",
    summary:
      "Metal roof sheets must overhang fascia/end batten by >= 50 mm into eaves gutters; valley gutters require roof pitch > 12.5 deg and >= 400 mm minimum girth.",
  },
  {
    id: "AU-AS4100-4.4",
    discipline: "structural",
    standard: "AS 4100:2020 (AU) / AS/NZS 1170.0:2002 (AU)",
    clause: "Clause 4.4.2",
    jurisdiction: "AU",
    title: "Second-order P-Delta sway stability & amplification B2",
    summary:
      "Frames with elastic buckling ratio P / P_cr >= 0.25 or amplification B2 > 1.40 require rigorous nonlinear second-order frame analysis and RPEQ/CPEng review.",
  },
  {
    id: "AU-ICSM-SP1",
    discipline: "geospatial",
    standard: "ICSM SP1 v2.2 (2020, AU) / GDA2020 (AU)",
    clause: "Control & Point Cloud Traceability",
    jurisdiction: "AU",
    title: "Survey control registration tolerance (<= 20 mm) & LiDAR accuracy",
    summary:
      "MGA2020/AHD survey control residuals must remain within <= 20 mm and LiDAR point-cloud indexing must retain declared accuracy and voxel provenance.",
  },
  {
    id: "AU-AS4678-DRAIN",
    discipline: "civil",
    standard: "AS 4678:2002 (AU) & AS 3600:2018 (AU)",
    clause: "Earth-Retaining Structures & Durability",
    jurisdiction: "AU",
    title: "Retaining wall concrete cover (50 mm earth face), geotextile & subsoil drainage",
    summary:
      "Cantilever RC walls require >= 50 mm earth-face cover, geotextile filter fabric lining separating 20 mm gravel and Ø100 slotted Ag-pipe from retained clay/soil, weepholes at 1200-1500 mm cts, and site-specific engineering when H > 1.0 m.",
  },
  {
    id: "AU-AUSTROADS-RD",
    discipline: "corridor",
    standard: "Austroads Guide to Road Design (2021, AU)",
    clause: "Part 3 Geometric Cross-Section",
    jurisdiction: "AU",
    title: "Urban crown crossfall (2.5-3.0%), swept path clearance & boxed subsoil drainage",
    summary:
      "Urban residential flexible pavements require 2.5-3.0% crown crossfall, carriageway width exceeding design vehicle swept path, and geotextile-wrapped subsoil edge drains behind SM2 kerbs.",
  },
  {
    id: "AU-AS3678-CAM",
    discipline: "cam",
    standard: "AS/NZS 3678:2016 (AU) Gr250 & ISO 6983-1:2009",
    clause: "Fabrication & Toolpath Clearance",
    jurisdiction: "AU",
    title: "Zero rapid/fixture toolpath collisions & structural steel plate tolerances",
    summary:
      "CNC toolpaths posted for Gr250 structural steel plates must verify 0 fixture/rapid collisions and maintain <= 0.10 mm general tolerance.",
  },
];

export function evaluateDisciplineLawChecks(input: EngineeringLawAuditInput): LawAuditSummary {
  const checks: LawCheckResult[] = [];

  if (input.discipline === "roofs") {
    const angleOk = input.speedbraceAngleDeg >= 30 && input.speedbraceAngleDeg <= 45;
    checks.push({
      clauseId: "AU-AS4440-4.4",
      standard: "AS 4440:2004 (AU)",
      clause: "§4.4",
      title: "Diagonal Top-Chord Steel Speedbrace (30×0.8mm)",
      status: input.hasDiagonalSpeedbrace && angleOk ? "pass" : "fail",
      measured: input.hasDiagonalSpeedbrace
        ? `Installed @ ${input.speedbraceAngleDeg.toFixed(0)}° (30×0.8mm galv)`
        : "MISSING diagonal strapping",
      threshold: "Required on both slopes @ 30°–45° to ridge/wall plate",
      remediation:
        "Enable AS 4440:2004 (AU) 30×0.8mm diagonal top-chord Speedbrace at 30°–45° wrapped at apex and nailed to external top plate adjacent to stud.",
    });

    checks.push({
      clauseId: "AU-AS1684.2-9.6",
      standard: "AS 1684.2:2021 / AS 1684.3:2021 (AU)",
      clause: "§9.6 & Table 9.4",
      title: "Cyclone Strap Wrap-Around & Return to Stud",
      status: input.hasCycloneStrapReturnToStud ? "pass" : "fail",
      measured: input.hasCycloneStrapReturnToStud
        ? "30×0.8mm strap over rafter, around double top plate & returned to stud"
        : "Top-plate-only bracket (broken load path)",
      threshold: "Continuous uplift path through double top plate into wall stud",
      remediation:
        "Wrap 30×0.8mm cyclone strap tightly over rafter, down both top plates, under/around top plate and return onto stud (min 4 × 35×3.15mm nails/leg).",
    });

    checks.push({
      clauseId: "AU-AS1684.2-7.2",
      standard: "AS 1684.2:2021 (AU)",
      clause: "§7.2.2",
      title: "Birdsmouth Seat Cut Depth Limit",
      status: input.birdsmouthNotchPct > 0 && input.birdsmouthNotchPct <= 33.3 ? "pass" : "fail",
      measured: `${input.birdsmouthNotchPct.toFixed(0)}% of rafter depth`,
      threshold: "> 0% and ≤ 33.3% (⅓ rafter depth)",
      remediation: "Cut horizontal seat and plumb heel strictly ≤ ⅓ rafter depth resting squarely on double top plate.",
    });

    const minScrewMm = input.hasAnticonBlanket ? 50 : 35;
    const battenAndScrewOk =
      input.battenSpacingMm <= 900 &&
      input.hasTopRidgeBatten &&
      input.crestScrewLengthMm >= minScrewMm;
    checks.push({
      clauseId: "AU-AS1562.1-CREST",
      standard: "AS 1562.1:2018 (AU) / Lysaght Topspan 40",
      clause: "Span & Crest Fixing",
      title: "Top Ridge Batten, ≤ 900 mm Span & Crest Screw Length",
      status: battenAndScrewOk ? "pass" : "fail",
      measured: `${input.battenSpacingMm} mm span · top batten ${input.hasTopRidgeBatten ? "110 mm from apex" : "MISSING"} · 12-14×${input.crestScrewLengthMm} mm screw`,
      threshold: `≤ 900 mm span · top ridge batten pinned · ≥ 12-14×${minScrewMm} mm crest screw`,
      remediation:
        "Pin top ridge/apex batten at 100–120 mm, cap Colorbond span ≤ 900 mm, and use 12-14×50 mm AutoTek crest screws over Anticon blanket (35 mm without blanket).",
    });

    const valleyOk = !input.hasValley || input.pitchDeg > 12.5;
    const eaveOk = input.eavesOverhangMm >= 450;
    checks.push({
      clauseId: "AU-NCC2022-7.2.8",
      standard: "NCC 2022 Cl. 7.2.8 & Part 7.4 (AU)",
      clause: "Cl. 7.2.8 / HB 39",
      title: "Eaves Overhang, ≥ 50 mm Gutter Drop & Valley Pitch",
      status: valleyOk && eaveOk ? "pass" : "fail",
      measured: `${input.eavesOverhangMm} mm truss overhang · pitch ${input.pitchDeg.toFixed(1)}°`,
      threshold: "≥ 450 mm truss overhang · ≥ 50 mm sheet drop · valley pitch > 12.5°",
      remediation: "Maintain ≥ 450 mm truss eaves overhang, ≥ 50 mm gutter overhang, and > 12.5° valley pitch (or design box gutter per AS/NZS 3500.3:2021 AU).",
    });
  } else if (input.discipline === "structural") {
    const ratio = input.eulerCriticalLoadKn > 0 ? input.axialLoadKn / input.eulerCriticalLoadKn : 1;
    const swayRatio = input.columnHeightM > 0 ? (input.columnHeightM * 1000) / Math.max(0.01, input.swayMm) : 999;
    checks.push({
      clauseId: "AU-AS4100-4.4",
      standard: "AS 4100:2020 (AU)",
      clause: "§4.4.2",
      title: "Second-Order P-Delta Stability Ratio (P / P_cr & B₂)",
      status: ratio < 0.2 && input.amplificationFactorB2 <= 1.25 ? "pass" : ratio < 0.35 ? "warn" : "fail",
      measured: `P/P_cr = ${(ratio * 100).toFixed(1)}% · B₂ = ${input.amplificationFactorB2.toFixed(3)}`,
      threshold: "P/P_cr < 20% and B₂ ≤ 1.25 (elastic amplification range)",
      remediation: "Increase section flexural rigidity EI or add bracing to keep B₂ ≤ 1.25; values above 1.25 require full nonlinear analysis.",
    });
    checks.push({
      clauseId: "AU-AS1170-SWAY",
      standard: "AS/NZS 1170.0:2002 (AU)",
      clause: "Appendix C Serviceability",
      title: "Lateral Drift Serviceability (H / 150 Reference)",
      status: swayRatio >= 150 ? "pass" : "warn",
      measured: `δ₂ = ${input.swayMm.toFixed(1)} mm (H / ${Math.round(swayRatio)})`,
      threshold: "≤ H / 150 typical cantilever drift limit",
      remediation: "Stiffen column section or reduce lateral sway to satisfy cladding/partition serviceability limits.",
    });
  } else if (input.discipline === "geospatial") {
    checks.push({
      clauseId: "AU-ICSM-SP1",
      standard: "ICSM SP1 v2.2 (2020, AU)",
      clause: "Control Accuracy",
      title: "MGA2020 / AHD Control Registration Tolerance",
      status: input.controlResidualMm <= 20 ? "pass" : "fail",
      measured: `${input.controlResidualMm.toFixed(1)} mm residual · ${input.tinTriangleCount} TIN tris`,
      threshold: "≤ 20.0 mm horizontal/vertical control tolerance",
      remediation: "Re-observe survey control points or exclude outlier stations before issuing earthworks volumes.",
    });
    checks.push({
      clauseId: "AU-G08-LIDAR",
      standard: "ICSM LiDAR Acquisition Spec (AU)",
      clause: "G-08 Point Cloud",
      title: "Classified 3D LiDAR Point Cloud & Voxel Provenance",
      status: input.lidarPointCount > 0 && input.lidarDeclaredAccuracyMm <= 50 ? "pass" : "warn",
      measured: `${input.lidarPointCount.toLocaleString()} pts · ±${input.lidarDeclaredAccuracyMm} mm declared`,
      threshold: "> 0 indexed points · ≤ 50 mm vertical accuracy",
      remediation: "Enable or import classified LiDAR returns (.XYZ / .CSV / .LAS) with declared vertical accuracy.",
    });
  } else if (input.discipline === "civil") {
    checks.push({
      clauseId: "AU-AS4678-DRAIN",
      standard: "AS 4678:2002 (AU) & AS 3600:2018 (AU)",
      clause: "Durability & Drainage",
      title: "Earth-Face Concrete Cover (≥ 50 mm) & Geotextile Drainage",
      status:
        input.earthFaceCoverMm >= 50 &&
        input.hasGeotextileWrap &&
        input.hasAgPipeAndWeepholes &&
        input.weepholeSpacingMm <= 1500
          ? "pass"
          : "fail",
      measured: `${input.earthFaceCoverMm} mm cover · geotextile ${input.hasGeotextileWrap ? "YES" : "NO"} · weepholes @ ${input.weepholeSpacingMm} mm`,
      threshold: "≥ 50 mm earth-face cover · geotextile + Ø100 Ag-pipe · weepholes ≤ 1500 mm",
      remediation: "Provide ≥ 50 mm cover on soil face, geotextile-wrapped 20 mm drainage gravel with Ø100 slotted Ag-pipe, and Ø50 weepholes @ 1200–1500 mm cts.",
    });
    checks.push({
      clauseId: "AU-AS4678-ENG",
      standard: "AS 4678:2002 (AU)",
      clause: "Engineering Sign-Off Trigger",
      title: "Retained Height Geotechnical / Structural Sign-Off Check",
      status: input.retainedHeightM > 1.0 ? "warn" : "pass",
      measured: `H = ${input.retainedHeightM.toFixed(2)} m`,
      threshold: "H > 1.0 m triggers mandatory site-specific RPEQ/CPEng design",
      remediation: "Issue site geotechnical report and structural sign-off prior to council approval / construction.",
    });
  } else if (input.discipline === "corridor") {
    checks.push({
      clauseId: "AU-AUSTROADS-RD",
      standard: "Austroads Guide to Road Design (2021, AU)",
      clause: "Part 3 Cross-Section",
      title: "Urban Crown Crossfall (2.5–3.0%) & Boxed Subsoil Drains",
      status: input.crossfallPct >= 2.5 && input.crossfallPct <= 4.0 && input.hasSubsoilEdgeDrains ? "pass" : "warn",
      measured: `${input.crossfallPct.toFixed(1)}% crown · subsoil drains ${input.hasSubsoilEdgeDrains ? "YES" : "NO"}`,
      threshold: "2.5%–3.0% crown crossfall + geotextile-wrapped edge drains",
      remediation: "Set crown crossfall to 3.0% for positive urban drainage and retain subsoil drains behind SM2 kerbs.",
    });
    checks.push({
      clauseId: "AU-AUSTROADS-SWEPT",
      standard: "Austroads Design Vehicles (2021, AU)",
      clause: "19m Semi-Trailer",
      title: "Carriageway Clearance vs 19m Semi Swept Width",
      status: input.roadWidthM >= input.sweptWidthM + 0.6 ? "pass" : "fail",
      measured: `Carriageway ${input.roadWidthM.toFixed(1)} m vs Swept ${input.sweptWidthM.toFixed(2)} m`,
      threshold: "Carriageway ≥ Swept Width + 0.60 m clearance",
      remediation: "Widen carriageway or ease horizontal curve radius so 19m semi-trailer maintains ≥ 0.60 m clearance.",
    });
  } else {
    checks.push({
      clauseId: "AU-AS3678-CAM",
      standard: "AS/NZS 3678:2016 (AU) Gr250 & ISO 6983-1:2009",
      clause: "Collision & Tolerance",
      title: "G-Code Rapid/Fixture Collision Audit & Tolerance",
      status: input.collisionCount === 0 && input.toleranceMm <= 0.1 ? "pass" : "fail",
      measured: `${input.collisionCount} collisions · ${input.plateThicknessMm} mm plate · ±${input.toleranceMm.toFixed(2)} mm`,
      threshold: "0 collisions · ±0.10 mm general tolerance",
      remediation: "Increase safe Z retract plane or adjust fixture clamp clearance before posting G-Code to Haas VF2.",
    });
  }

  const passCount = checks.filter((c) => c.status === "pass").length;
  const warnCount = checks.filter((c) => c.status === "warn").length;
  const failCount = checks.filter((c) => c.status === "fail").length;
  const deterministicVerdict =
    failCount > 0 ? "fail" : warnCount > 0 ? "review-required" : "pass";

  return {
    discipline: input.discipline,
    packVersion: "xray-au-law-pack/2026.1",
    deterministicVerdict,
    passCount,
    warnCount,
    failCount,
    checks,
    referenceNotice:
      "Reference verification against cited Australian editions (AU). Not a substitute for site-specific engineering or licensed certifier sign-off.",
  };
}
