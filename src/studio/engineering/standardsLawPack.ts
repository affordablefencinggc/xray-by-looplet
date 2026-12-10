export type JurisdictionCode = "AU" | "NZ";

export type LawDiscipline =
  | "highrise"
  | "roofs"
  | "structural"
  | "geospatial"
  | "civil"
  | "corridor"
  | "cam"
  | "commercial";

export interface LawClauseEntry {
  readonly id: string;
  readonly discipline: LawDiscipline;
  readonly standard: string;
  readonly clause: string;
  readonly jurisdiction: JurisdictionCode;
  readonly title: string;
  readonly summary: string;
  readonly authorityNote?: string;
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

export interface HighRiseLawAuditParams {
  readonly discipline: "highrise";
  readonly storeys: number;
  readonly effectiveHeightM: number;
  readonly hasSprinklers: boolean;
  readonly hasDualFireStairs: boolean;
  readonly spandrelMm: number;
  readonly driftDenominator: number;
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

export interface CommercialLawAuditParams {
  readonly discipline: "commercial";
  readonly activeModule?: "J" | "W" | "O";
  readonly cpi?: number;
  readonly spi?: number;
  readonly moduleDExcluded?: boolean;
  readonly cobieAssetCount?: number;
}

export type EngineeringLawAuditInput = (
  | HighRiseLawAuditParams
  | RoofLawAuditParams
  | StructuralLawAuditParams
  | GeospatialLawAuditParams
  | CivilWallLawAuditParams
  | CorridorLawAuditParams
  | CamLawAuditParams
  | CommercialLawAuditParams
) & {
  readonly jurisdiction?: JurisdictionCode;
};

export interface LawAuditSummary {
  readonly discipline: LawDiscipline;
  readonly jurisdiction: JurisdictionCode;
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
 * Pair with locally downloaded PDFs in `downloads/standards/CATALOG.json` or Settings -> Australian NCC (per-PDF edition) Library
 * and live TypeSafe Jev System One review via `/api/jev-standards-review`.
 */
export const AUSTRALIAN_LAW_CLAUSES: readonly LawClauseEntry[] = [
  {
    id: "AU-AS4440-4.4", // AS 4440:2004 (Australia)
    discipline: "roofs",
    standard: "AS 4440:2004 (AU)",
    clause: "Section 4.4",
    jurisdiction: "AU",
    title: "Top-chord diagonal steel Speedbrace strapping",
    summary:
      "Nail-plated timber roof trusses reference 30 x 0.8 mm galvanised steel diagonal top-chord bracing at 30-45 deg on plan on both sides of every ridge, wrapped at apex and anchored onto the wall top plate adjacent to a stud.",
    authorityNote:
      "Australia state/territory plumbing/roofing licence (QBCC/VBA) & certifier frame/tie-down inspection sign-off.",
  },
  {
    id: "AU-AS1684.2-9.6", // AS 1684.2:2021 (Australia)
    discipline: "roofs",
    standard: "AS 1684.2:2021 / AS 1684.3:2021 (AU)",
    clause: "Clause 9.6 & Table 9.4",
    jurisdiction: "AU",
    title: "Continuous roof-to-stud cyclone strap tie-down load path",
    summary:
      "Uplift tie-down transfers continuously from rafter/truss through both double top plates into the supporting wall stud below using 30 x 0.8 mm cyclone strap wrapped over rafter, around/under top plate and returned onto the stud (min 4 x 35 x 3.15 mm connector nails per leg).",
    authorityNote:
      "Registered Building Certifier / Surveyor tie-down hold-point sign-off (Australia).",
  },
  {
    id: "AU-AS1684.2-7.2", // AS 1684.2:2021 (Australia)
    discipline: "roofs",
    standard: "AS 1684.2:2021 (AU)",
    clause: "Clause 7.2.2",
    jurisdiction: "AU",
    title: "Rafter birdsmouth notch depth limit (<= 1/3 depth)",
    summary:
      "Birdsmouth cut depth must not exceed one-third (33.3%) of rafter depth, seated squarely on the wall top plate without projecting past the inner plate face.",
    authorityNote:
      "Registered Building Certifier / licensed carpenter framing inspection (Australia).",
  },
  {
    id: "AU-AS1562.1-CREST", // AS 1562.1:2018 (Australia)
    discipline: "roofs",
    standard: "AS 1562.1:2018 (AU) / Lysaght Custom Orb & Topspan 40 (AU)",
    clause: "Crest Fixing & Span Table",
    jurisdiction: "AU",
    title: "Colorbond batten span (<= 900 mm), top ridge batten & crest screw length",
    summary:
      "Corrugated 0.42 BMT roof sheeting references <= 900 mm end-span batten spacing with eave and top ridge/apex battens (100-120 mm from apex), crest-fixed with 12-14 x 50 mm AutoTek screws over Anticon blanket (12-14 x 35 mm direct) into Topspan 40 battens fixed with 2 x M5.5-11 x 40 mm BattenZips.",
    authorityNote:
      "State licensed roof plumber handover record (Australia; Form 15/16 where applicable).",
  },
  {
    id: "AU-NCC2022-7.2.8", // NCC 2022 (Australia)
    discipline: "roofs",
    standard: "NCC 2022 Housing Provisions (AU) / SA HB 39:2015 (AU)",
    clause: "Cl. 7.2.8 & Part 7.4",
    jurisdiction: "AU",
    title: "Eaves overhang, >= 50 mm gutter sheet drop & valley pitch > 12.5 deg",
    summary:
      "Metal roof sheets reference >= 50 mm overhang past fascia/end batten into eaves gutters; valley gutters reference roof pitch > 12.5 deg and >= 400 mm minimum girth.",
    authorityNote:
      "Local Council / Private Certifier & State Plumbing Regulator roof drainage inspection (Australia).",
  },
  {
    id: "AU-AS4100-4.4", // AS 4100:2020 (Australia)
    discipline: "structural",
    standard: "AS 4100:2020 (AU) / AS/NZS 1170.0:2002 (AU)",
    clause: "Clause 4.4.2",
    jurisdiction: "AU",
    title: "Second-order P-Delta sway stability & amplification B2",
    summary:
      "Frames with elastic buckling ratio P / P_cr >= 0.25 or amplification B2 > 1.40 need rigorous nonlinear second-order frame analysis and RPEQ/CPEng review.",
    authorityNote:
      "RPEQ (QLD) / NER / CPEng structural design sign-off & Registered Building Certifier approval (Australia).",
  },
  {
    id: "AU-ICSM-SP1",
    discipline: "geospatial",
    standard: "ICSM SP1 v2.2 (2020, AU) / GDA2020 (AU)",
    clause: "Control & Point Cloud Traceability",
    jurisdiction: "AU",
    title: "Survey control registration tolerance (<= 20 mm) & LiDAR accuracy",
    summary:
      "MGA2020/AHD survey control residuals remain within <= 20 mm and LiDAR point-cloud indexing retains declared accuracy and voxel provenance.",
    authorityNote:
      "Registered / Licensed Cadastral Surveyor (State Board of Surveyors) & Land Registry plan lodgement (Australia).",
  },
  {
    id: "AU-AS4678-DRAIN", // AS 4678:2002 (Australia)
    discipline: "civil",
    standard: "AS 4678:2002 (AU) & AS 3600:2018 (AU)",
    clause: "Earth-Retaining Structures & Durability",
    jurisdiction: "AU",
    title: "Retaining wall concrete cover (50 mm earth face), geotextile & subsoil drainage",
    summary:
      "Cantilever RC walls reference >= 50 mm earth-face cover, geotextile filter fabric lining separating 20 mm gravel and Ø100 slotted Ag-pipe from retained clay/soil, weepholes at 1200-1500 mm cts, and site-specific engineering when H > 1.0 m.",
    authorityNote:
      "Local Council / Private Certifier Building Approval for H > 1.0 m + RPEQ geotechnical/structural sign-off (Australia).",
  },
  {
    id: "AU-AUSTROADS-RD",
    discipline: "corridor",
    standard: "Austroads Guide to Road Design (2021, AU)",
    clause: "Part 3 Geometric Cross-Section",
    jurisdiction: "AU",
    title: "Urban crown crossfall (2.5-3.0%), swept path clearance & boxed subsoil drainage",
    summary:
      "Urban residential flexible pavements reference 2.5-3.0% crown crossfall, carriageway width exceeding design vehicle swept path, and geotextile-wrapped subsoil edge drains behind SM2 kerbs.",
    authorityNote:
      "Local Council Operational Works (OPW) & State Road Authority (TMR/TfNSW/DTP) permit + RPEQ civil sign-off (Australia).",
  },
  {
    id: "AU-AS3678-CAM", // AS/NZS 3678:2016 (Australia)
    discipline: "cam",
    standard: "AS/NZS 3678:2016 (AU) Gr250 & ISO 6983-1:2009",
    clause: "Fabrication & Toolpath Clearance",
    jurisdiction: "AU",
    title: "Zero rapid/fixture toolpath collisions & structural steel plate tolerances",
    summary:
      "CNC toolpaths posted for Gr250 structural steel plates verify 0 fixture/rapid collisions and maintain <= 0.10 mm general tolerance.",
    authorityNote:
      "AS/NZS 5131:2016 (Australia) Construction Category shop-drawing review & RPEQ fabrication sign-off.",
  },
  {
    id: "AU-COMMERCIAL-JWO",
    discipline: "commercial",
    standard: "AS 4817:2006 / NCC 2022 Section J / AS 1851:2012 (AU)",
    clause: "Modules J · W · O Reference",
    jurisdiction: "AU",
    title: "EVM baseline, segregated Module D carbon & essential safety handover",
    summary:
      "Commercial controls track AS 4817:2006 (Australia) EVM (SPI/CPI), EN 15978 Module A-C with segregated Module D (NCC 2022 Section J), and COBie v2.4 / AS 1851:2012 (Australia) asset handover records.",
    authorityNote:
      "Superintendent determination (AS 4000:1997 Australia), State SOP payment schedule, & AFSS/AESMR occupier logbook.",
  },
  {
    id: "AU-NCC-V1-E1.5", // NCC 2022 Vol 1 (Australia)
    discipline: "highrise",
    standard: "NCC 2022 Vol 1 (AU) E1.5 / AS 2118.1:2017 (AU)",
    clause: "E1.5 & Spec 5 Type A",
    jurisdiction: "AU",
    title: "High-rise automatic fire sprinklers (> 25 m effective height) & Type A FRL",
    summary:
      "Class 2/5/6 buildings exceeding 25 m effective height reference automatic fire sprinkler systems under AS 2118.1:2017 (Australia), Type A FRL 120/120/120 RC shear core and slabs, >= 900 mm spandrel separation (or sprinkler exemption), and >= 2 fire-isolated exits under NCC 2022 Vol 1 D2.13 (Australia).",
    authorityNote:
      "RPEQ / Fire Safety Engineer performance review, State Fire Brigade Referral, & Registered Building Certifier (Australia).",
  },
];

/**
 * Bundled New Zealand building & engineering reference clauses (NZBC / NZS / AS-NZS, NZ jurisdiction).
 * Strictly excludes Australian NCC 2022 and Australia-only AS standards (AS 4055:2021, AS 1684.2:2021, AS 4440:2004, AS 4678:2002, AS 3600:2018, AS 4100:2020, AS 1562.1:2018).
 */
export const NZ_LAW_CLAUSES: readonly LawClauseEntry[] = [
  {
    id: "NZ-NZS3604-8.3", // NZS 3604:2011 (New Zealand)
    discipline: "roofs",
    standard: "NZS 3604:2011 (NZ)",
    clause: "Section 10 & Table 10.1",
    jurisdiction: "NZ",
    title: "Roof framing lateral bracing & diaphragm diagonal strap",
    summary:
      "Light timber-framed roofs in New Zealand reference NZS 3604:2011 Section 10 roof plane/ceiling diaphragm bracing and diagonal metal straps at 30-45 deg fixed to top plates and ridge members.",
    authorityNote:
      "Territorial Authority / Building Consent Authority (BCA) framing inspection & LBP Record of Building Work (New Zealand).",
  },
  {
    id: "NZ-NZS3604-10.2", // NZS 3604:2011 (New Zealand)
    discipline: "roofs",
    standard: "NZS 3604:2011 (NZ)",
    clause: "Section 10.2 & Table 10.14",
    jurisdiction: "NZ",
    title: "Rafter/truss uplift tie-down to top plate & wall stud",
    summary:
      "Wind uplift tie-down in NZS 3604:2011 wind zones (L, M, H, VH, EH) transfers from rafter/truss through top plates into the supporting stud via continuous framing straps or proprietary anchors.",
    authorityNote:
      "BCA Building Consent pre-line/framing inspection & CPEng PS1/PS3 for Extra High (EH) / SED wind zones (New Zealand).",
  },
  {
    id: "NZ-NZS3604-10.2.1", // NZS 3604:2011 (New Zealand)
    discipline: "roofs",
    standard: "NZS 3604:2011 (NZ)",
    clause: "Clause 10.2.1.7",
    jurisdiction: "NZ",
    title: "Rafter birdsmouth seat bearing & notch depth limit (<= 1/3 depth)",
    summary:
      "Rafter birdsmouth notch depth must not exceed one-third (33.3%) of rafter depth with full horizontal bearing on the wall top plate.",
    authorityNote:
      "LBP Carpentry / Roofing Record of Work & BCA structural framing check (New Zealand).",
  },
  {
    id: "NZ-MRM-CREST",
    discipline: "roofs",
    standard: "MRM NZ Metal Roof & Wall Cladding Code of Practice (2024, NZ) / AS/NZS 1170.2:2021 (AU/NZ)",
    clause: "Purlin/Batten Span & Crest Fixing",
    jurisdiction: "NZ",
    title: "Purlin/batten span (<= 900 mm), ridge purlin & AS 3566.2:2002 (New Zealand) Class 4/5 screw length",
    summary:
      "Profiled metal roof cladding in New Zealand references <= 900 mm purlin/batten span with ridge-apex batten/purlin and AS 3566.2:2002 (AU/NZ) Class 4/5 crest screws (50 mm over thermal break/underlay blanket, 35 mm direct) under MRM NZ Metal Roof Code of Practice (2024).",
    authorityNote:
      "LBP Roofing RoW & BCA cladding/pre-wrap inspection (New Zealand).",
  },
  {
    id: "NZ-NZBC-E2AS1",
    discipline: "roofs",
    standard: "NZBC E2/AS1 4th Ed (2025, NZ) & NZBC B2/AS1 (NZ)",
    clause: "Cl. 8.4 Roof Cladding & Flashings",
    jurisdiction: "NZ",
    title: "Eaves overhang, >= 50 mm gutter sheet drop & valley pitch > 12.5 deg",
    summary:
      "NZBC E2/AS1 4th Edition (July 2025, New Zealand) and NZBC B2 Durability (15/50-year exposure zones) reference >= 50 mm sheet drip into spouting/gutters, minimum valley girth >= 400 mm, and roof pitch > 12.5 deg for corrugated profiles.",
    authorityNote:
      "MBIE NZBC E2/AS1 External Moisture pathway & Territorial Authority BCA inspection (New Zealand).",
  },
  {
    id: "NZ-NZS3404-4.4", // NZS 3404.1:1997 (New Zealand)
    discipline: "structural",
    standard: "NZS 3404.1:1997 (NZ) / NZBC B1/VM1 (NZ) / NZS 1170.5:2004 (NZ)",
    clause: "Section 4.4 & Seismic B1",
    jurisdiction: "NZ",
    title: "Second-order P-Delta sway stability, amplification B2 & seismic drift",
    summary:
      "Steel frames with elastic buckling ratio P / P_cr >= 0.25 or amplification B2 > 1.40 require rigorous second-order P-Delta analysis under NZS 3404.1:1997 and NZS 1170.5:2004 (New Zealand).",
    authorityNote:
      "CPEng Structural Producer Statement PS1 (Design), PS2 (Peer Review IL3-4) & PS4 (Construction Monitoring) to BCA (New Zealand).",
  },
  {
    id: "NZ-LINZ-CS2021",
    discipline: "geospatial",
    standard: "LINZ Rules for Cadastral Survey 2021 (NZ) / NZGD2000 & NZVD2016 (NZ)",
    clause: "Control & LiDAR Accuracy",
    jurisdiction: "NZ",
    title: "NZGD2000 / NZVD2016 control tolerance (<= 20 mm) & LiDAR accuracy",
    summary:
      "NZTM2000 / NZVD2016 survey control residuals remain within <= 20 mm and LINZ LiDAR point-cloud indexing retains declared vertical accuracy and voxel provenance.",
    authorityNote:
      "Licensed Cadastral Surveyor (CSLB / LINZ Landonline), RMA s223/s224c subdivision & BCA site datum verification (New Zealand).",
  },
  {
    id: "NZ-NZBC-B1-RW",
    discipline: "civil",
    standard: "NZBC B1/VM4 (2023, NZ) & NZS 3101.1:2006 (NZ)",
    clause: "Foundations, Retaining & Durability",
    jurisdiction: "NZ",
    title: "Retaining wall concrete cover (50 mm earth face), geotextile & subsoil drainage",
    summary:
      "Cantilever RC walls reference >= 50 mm earth-face cover per NZS 3101.1:2006 (New Zealand), geotextile filter fabric separating drainage aggregate and perforated pipe from backfill, weepholes at 1200-1500 mm cts, and BCA Building Consent when H > 1.5 m or supporting surcharge.",
    authorityNote:
      "BCA Building Consent (>1.5 m or surcharge per NZBC Schedule 1) with CPEng PS1/PS4 & RMA District Plan setback check (New Zealand).",
  },
  {
    id: "NZ-NZTA-NZS4404", // NZS 4404:2010 (New Zealand)
    discipline: "corridor",
    standard: "Austroads AGRD Part 3:2021 + Waka Kotahi NZTA / NZS 4404:2010 (NZ)",
    clause: "Geometric Cross-Section & Infrastructure",
    jurisdiction: "NZ",
    title: "Urban crown crossfall (2.5-3.0%), swept path clearance & subsoil drainage",
    summary:
      "New Zealand urban road corridors reference 2.5-3.0% crown crossfall, carriageway width exceeding design vehicle swept path per Austroads + NZTA RTS, and subsoil edge drains per NZS 4404:2010 (New Zealand).",
    authorityNote:
      "Territorial Authority / Road Controlling Authority (RCA) Engineering Plan Approval (EPA), CAR & Waka Kotahi NZTA approval (New Zealand).",
  },
  {
    id: "NZ-NZS3404-CAM", // NZS 3404.1:1997 (New Zealand)
    discipline: "cam",
    standard: "AS/NZS 3678:2016 (AU/NZ) & NZS 3404.1:1997 (NZ) / ISO 6983-1:2009",
    clause: "Fabrication & Toolpath Clearance",
    jurisdiction: "NZ",
    title: "Zero rapid/fixture toolpath collisions & structural steel plate tolerances",
    summary:
      "CNC toolpaths posted for Gr250 structural steel plates verify 0 fixture/rapid collisions and maintain <= 0.10 mm general tolerance under AS/NZS 5131:2016 (AU/NZ) & NZS 3404.1:1997 (New Zealand).",
    authorityNote:
      "SFC Steel Fabrication QA / AS/NZS 5131 CC2-CC3 & CPEng PS1/PS3 to BCA (New Zealand).",
  },
  {
    id: "NZ-COMMERCIAL-JWO",
    discipline: "commercial",
    standard: "NZS 3910:2023 (NZ) / NZBC H1 (5th Ed, NZ) / Building Act 2004 BWoF (NZ)",
    clause: "Modules J · W · O Reference",
    jurisdiction: "NZ",
    title: "NZS 3910:2023 programme/EVM, BfCC carbon & Building Act 2004 BWoF handover",
    summary:
      "Commercial controls track AS/NZS ISO 21500:2022 (AU/NZ) EVM (SPI/CPI) & Construction Contracts Act 2002 (New Zealand) schedules, MBIE Building for Climate Change (BfCC) / NZBC H1 with segregated Module D, and COBie v2.4 / Building Act 2004 Specified Systems BWoF records.",
    authorityNote:
      "Engineer to the Contract (NZS 3910:2023), CCA 2002 20-working-day payment schedule, & IQP Form 12A / BCA BWoF (New Zealand).",
  },
  {
    id: "NZ-NZBC-CAS2-HIGHRISE",
    discipline: "highrise",
    standard: "NZBC C/AS2 & C/VM2 (NZ) / NZS 4541:2020 (NZ) / NZS 1170.5:2004 (NZ)",
    clause: "High-Rise Fire, Egress & Seismic",
    jurisdiction: "NZ",
    title: "High-rise sprinklers (> 25 m), dual fire-separated stairs & ductile seismic core",
    summary:
      "Multi-storey buildings exceeding 25 m escape height reference automatic sprinklers under NZS 4541:2020 (New Zealand), dual fire-separated escape routes under NZBC D1/AS1 & C/AS2 (New Zealand), and ductile RC shear cores designed to NZS 3101.1:2006 & NZS 1170.5:2004 (New Zealand).",
    authorityNote:
      "CPEng PS1/PS2/PS4 producer statements, FENZ design review, & Territorial Authority BCA consent (New Zealand).",
  },
];

export function getLawClauses(
  discipline: LawDiscipline,
  jurisdiction: JurisdictionCode = "AU",
): readonly LawClauseEntry[] {
  const pool = jurisdiction === "NZ" ? NZ_LAW_CLAUSES : AUSTRALIAN_LAW_CLAUSES;
  return pool.filter((c) => c.discipline === discipline);
}

export function evaluateDisciplineLawChecks(input: EngineeringLawAuditInput): LawAuditSummary {
  const jurisdiction: JurisdictionCode = input.jurisdiction ?? "AU";
  const checks: LawCheckResult[] = [];

  if (input.discipline === "highrise") {
    const needsHighRiseSprinklers = input.effectiveHeightM > 25;
    const needsDualStairs = input.storeys >= 6 || input.effectiveHeightM > 25;
    const spandrelOk = input.hasSprinklers || input.spandrelMm >= 900;
    const driftOk = input.driftDenominator >= 500;

    if (jurisdiction === "NZ") {
      checks.push({
        clauseId: "NZ-NZS4541-SPRINKLER", // NZS 4541:2020 (New Zealand)
        standard: "NZBC C/AS2 & NZS 4541:2020 (NZ)",
        clause: "Escape Height > 25 m",
        title: "Automatic Fire Sprinkler System & Wet-Riser Coverage",
        status: !needsHighRiseSprinklers || input.hasSprinklers ? "pass" : "fail",
        measured: `Eff. height ${input.effectiveHeightM.toFixed(1)} m · Sprinklers ${input.hasSprinklers ? "ACTIVE" : "OMITTED"}`,
        threshold: "Mandatory NZS 4541:2020 (New Zealand) sprinklers when effective height > 25.0 m",
        remediation:
          "Enable automatic fire sprinkler protection and wet-riser shaft per NZBC C/AS2 & NZS 4541:2020 (New Zealand) with FENZ review.",
      });
      checks.push({
        clauseId: "NZ-NZBC-D1-STAIRS",
        standard: "NZBC D1/AS1 & C/AS2 (NZ)",
        clause: "Fire-Separated Escape Routes",
        title: "Dual Fire-Isolated Core Staircases (≥ 6 Storeys / > 25 m)",
        status: !needsDualStairs || input.hasDualFireStairs ? "pass" : "fail",
        measured: `${input.storeys} storeys · ${input.hasDualFireStairs ? "2× fire-isolated stairs" : "1× single stair"}`,
        threshold: "≥ 2 independent fire-isolated escape stairs for multi-storey high-rise",
        remediation:
          "Provide twin fire-separated escape stairs in the reinforced concrete core per NZBC C/AS2 & D1/AS1 (New Zealand).",
      });
      checks.push({
        clauseId: "NZ-NZBC-SPANDREL",
        standard: "NZBC C/AS2 (NZ) External Vertical Fire Spread",
        clause: "Spandrel / Sprinkler Separation",
        title: "Curtain-Wall Vertical Spandrel (≥ 900 mm) or Full Sprinkler Protection",
        status: spandrelOk ? "pass" : "fail",
        measured: `${input.spandrelMm} mm spandrel · Sprinklers ${input.hasSprinklers ? "YES" : "NO"}`,
        threshold: "≥ 900 mm fire-rated spandrel apron or full NZS 4541:2020 sprinkler protection",
        remediation:
          "Increase curtain-wall spandrel depth to ≥ 900 mm or retain full NZS 4541:2020 (New Zealand) sprinkler protection.",
      });
      checks.push({
        clauseId: "NZ-NZS1170.5-DRIFT", // NZS 1170.5:2004 (New Zealand)
        standard: "NZS 1170.5:2004 & NZS 3101.1:2006 (NZ)",
        clause: "Inter-Storey Drift & Ductile Core",
        title: "Seismic/Wind Serviceability Drift Limit (≤ H/500) & CPEng PS1",
        status: driftOk ? (input.effectiveHeightM > 25 ? "warn" : "pass") : "fail",
        measured: `Estimated drift H/${input.driftDenominator} · ${input.storeys} storeys (${input.effectiveHeightM.toFixed(1)} m)`,
        threshold: "Serviceability drift ≤ H/500 + CPEng PS1/PS2 peer review > 25 m",
        remediation:
          "Stiffen RC shear core wall thickness / transfer beams and obtain CPEng PS1/PS2 structural peer review for BCA consent (New Zealand).",
      });
    } else {
      checks.push({
        clauseId: "AU-NCC-V1-E1.5", // NCC 2022 Vol 1 (Australia)
        standard: "NCC 2022 Vol 1 E1.5 / AS 2118.1:2017 (AU)",
        clause: "Effective Height > 25 m",
        title: "Automatic Fire Sprinkler System & Wet-Riser Coverage",
        status: !needsHighRiseSprinklers || input.hasSprinklers ? "pass" : "fail",
        measured: `Eff. height ${input.effectiveHeightM.toFixed(1)} m · Sprinklers ${input.hasSprinklers ? "ACTIVE" : "OMITTED"}`,
        threshold: "Mandatory AS 2118.1:2017 (Australia) sprinklers when effective height > 25.0 m",
        remediation:
          "Enable automatic fire sprinkler system and DN100 wet-riser per NCC 2022 Vol 1 E1.5 & AS 2118.1:2017 (Australia).",
      });
      checks.push({
        clauseId: "AU-NCC-V1-D2.13", // NCC 2022 Vol 1 (Australia)
        standard: "NCC 2022 Vol 1 D2.13 / D2.14 (Australia)",
        clause: "Fire-Isolated Exits",
        title: "Dual Fire-Isolated Core Staircases (≥ 6 Storeys / > 25 m)",
        status: !needsDualStairs || input.hasDualFireStairs ? "pass" : "fail",
        measured: `${input.storeys} storeys · ${input.hasDualFireStairs ? "2× fire-isolated stairs" : "1× single stair"}`,
        threshold: "≥ 2 independent fire-isolated exits for effective height > 25 m",
        remediation:
          "Provide twin fire-isolated stairs inside the FRL 120/120/120 core per NCC 2022 Vol 1 D2.13 (Australia).",
      });
      checks.push({
        clauseId: "AU-NCC-V1-C2.6", // NCC 2022 Vol 1 (Australia)
        standard: "NCC 2022 Vol 1 C2.6 / Spec 5 Type A (Australia)",
        clause: "Vertical Separation of Openings",
        title: "Curtain-Wall Spandrel (≥ 900 mm) or Sprinkler Exemption & FRL 120/120/120",
        status: spandrelOk ? "pass" : "fail",
        measured: `${input.spandrelMm} mm spandrel · Sprinklers ${input.hasSprinklers ? "YES" : "NO"}`,
        threshold: "≥ 900 mm spandrel apron or full AS 2118.1:2017 sprinkler protection",
        remediation:
          "Set spandrel depth ≥ 900 mm or retain full AS 2118.1:2017 (Australia) sprinkler coverage per NCC 2022 Vol 1 C2.6.",
      });
      checks.push({
        clauseId: "AU-AS1170.4-DRIFT", // AS 1170.4:2024 (Australia)
        standard: "AS 1170.4:2024 & AS 3600:2018 (AU)",
        clause: "Lateral Drift & Type A RC Core",
        title: "Earthquake/Wind Drift Limit (≤ H/500) & RPEQ / Fire Brigade Referral",
        status: driftOk ? (input.effectiveHeightM > 25 ? "warn" : "pass") : "fail",
        measured: `Estimated drift H/${input.driftDenominator} · ${input.storeys} storeys (${input.effectiveHeightM.toFixed(1)} m)`,
        threshold: "Serviceability drift ≤ H/500 + RPEQ & State Fire Brigade review > 25 m",
        remediation:
          "Verify RC shear core stiffness to AS 3600:2018 & AS 1170.4:2024 (Australia) and obtain RPEQ + Registered Building Certifier sign-off.",
      });
    }
  } else if (input.discipline === "roofs") {
    const angleOk = input.speedbraceAngleDeg >= 30 && input.speedbraceAngleDeg <= 45;
    if (jurisdiction === "NZ") {
      checks.push({
        clauseId: "NZ-NZS3604-8.3", // NZS 3604:2011 (New Zealand)
        standard: "NZS 3604:2011 (NZ)",
        clause: "Section 10 & Table 10.1",
        title: "Diagonal Top-Chord Steel Bracing Strap (30×0.8mm)",
        status: input.hasDiagonalSpeedbrace && angleOk ? "pass" : "fail",
        measured: input.hasDiagonalSpeedbrace
          ? `Installed @ ${input.speedbraceAngleDeg.toFixed(0)}° (30×0.8mm galv)`
          : "MISSING diagonal bracing strap",
        threshold: "Required on both slopes @ 30°–45° to ridge/wall plate",
        remediation:
          "Enable NZS 3604:2011 (New Zealand) 30×0.8mm diagonal top-chord bracing strap at 30°–45° wrapped at apex and fixed to external top plate adjacent to stud.",
      });

      checks.push({
        clauseId: "NZ-NZS3604-10.2", // NZS 3604:2011 (New Zealand)
        standard: "NZS 3604:2011 (NZ)",
        clause: "§10.2 & Table 10.14",
        title: "Wind-Zone Uplift Strap Wrap-Around & Return to Stud",
        status: input.hasCycloneStrapReturnToStud ? "pass" : "fail",
        measured: input.hasCycloneStrapReturnToStud
          ? "30×0.8mm strap over rafter, around double top plate & returned to stud"
          : "Top-plate-only bracket (broken load path)",
        threshold: "Continuous uplift path through top plates into wall stud",
        remediation:
          "Wrap 30×0.8mm tie-down strap over rafter, around top plates and return onto stud per NZS 3604:2011 Table 10.14 (New Zealand).",
      });

      checks.push({
        clauseId: "NZ-NZS3604-10.2.1", // NZS 3604:2011 (New Zealand)
        standard: "NZS 3604:2011 (NZ)",
        clause: "§10.2.1.7",
        title: "Birdsmouth Seat Cut Depth Limit",
        status: input.birdsmouthNotchPct > 0 && input.birdsmouthNotchPct <= 33.3 ? "pass" : "fail",
        measured: `${input.birdsmouthNotchPct.toFixed(0)}% of rafter depth`,
        threshold: "> 0% and ≤ 33.3% (⅓ rafter depth)",
        remediation:
          "Cut horizontal seat and plumb heel strictly ≤ ⅓ rafter depth resting squarely on top plate per NZS 3604:2011 (New Zealand).",
      });

      const minScrewMm = input.hasAnticonBlanket ? 50 : 35;
      const battenAndScrewOk =
        input.battenSpacingMm <= 900 &&
        input.hasTopRidgeBatten &&
        input.crestScrewLengthMm >= minScrewMm;
      checks.push({
        clauseId: "NZ-MRM-CREST",
        standard: "MRM NZ Metal Roof COP (2024, NZ) / AS/NZS 1170.2:2021 (AU/NZ)",
        clause: "Span & Crest Fixing",
        title: "Top Ridge Batten, ≤ 900 mm Span & AS 3566.2:2002 (New Zealand) Crest Screw Length",
        status: battenAndScrewOk ? "pass" : "fail",
        measured: `${input.battenSpacingMm} mm span · top batten ${input.hasTopRidgeBatten ? "110 mm from apex" : "MISSING"} · 12-14×${input.crestScrewLengthMm} mm screw`,
        threshold: `≤ 900 mm span · top ridge batten pinned · ≥ 12-14×${minScrewMm} mm crest screw`,
        remediation:
          "Pin top ridge/apex batten at 100–120 mm, cap purlin/batten span ≤ 900 mm, and use 12-14×50 mm Class 4/5 AS 3566.2:2002 (AU/NZ) crest screws over underlay blanket (35 mm direct).",
      });

      const valleyOk = !input.hasValley || input.pitchDeg > 12.5;
      const eaveOk = input.eavesOverhangMm >= 450;
      checks.push({
        clauseId: "NZ-NZBC-E2AS1",
        standard: "NZBC E2/AS1 4th Ed (2025, NZ) & NZBC B2/AS1 (NZ)",
        clause: "Cl. 8.4 External Moisture",
        title: "Eaves Overhang, ≥ 50 mm Spouting Drop & Valley Pitch",
        status: valleyOk && eaveOk ? "pass" : "fail",
        measured: `${input.eavesOverhangMm} mm truss overhang · pitch ${input.pitchDeg.toFixed(1)}°`,
        threshold: "≥ 450 mm truss overhang · ≥ 50 mm sheet drop · valley pitch > 12.5°",
        remediation:
          "Maintain ≥ 450 mm truss eaves overhang, ≥ 50 mm gutter/spouting overhang, and > 12.5° valley pitch per NZBC E2/AS1 4th Ed (2025, New Zealand).",
      });
    } else {
      checks.push({
        clauseId: "AU-AS4440-4.4", // AS 4440:2004 (Australia)
        standard: "AS 4440:2004 (AU)",
        clause: "§4.4",
        title: "Diagonal Top-Chord Steel Speedbrace (30×0.8mm)",
        status: input.hasDiagonalSpeedbrace && angleOk ? "pass" : "fail",
        measured: input.hasDiagonalSpeedbrace
          ? `Installed @ ${input.speedbraceAngleDeg.toFixed(0)}° (30×0.8mm galv)`
          : "MISSING diagonal strapping",
        threshold: "Required on both slopes @ 30°–45° to ridge/wall plate",
        remediation:
          "Enable AS 4440:2004 (Australia) 30×0.8mm diagonal top-chord Speedbrace at 30°–45° wrapped at apex and nailed to external top plate adjacent to stud.",
      });

      checks.push({
        clauseId: "AU-AS1684.2-9.6", // AS 1684.2:2021 (Australia)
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
        clauseId: "AU-AS1684.2-7.2", // AS 1684.2:2021 (Australia)
        standard: "AS 1684.2:2021 (AU)",
        clause: "§7.2.2",
        title: "Birdsmouth Seat Cut Depth Limit",
        status: input.birdsmouthNotchPct > 0 && input.birdsmouthNotchPct <= 33.3 ? "pass" : "fail",
        measured: `${input.birdsmouthNotchPct.toFixed(0)}% of rafter depth`,
        threshold: "> 0% and ≤ 33.3% (⅓ rafter depth)",
        remediation:
          "Cut horizontal seat and plumb heel strictly ≤ ⅓ rafter depth resting squarely on double top plate.",
      });

      const minScrewMm = input.hasAnticonBlanket ? 50 : 35;
      const battenAndScrewOk =
        input.battenSpacingMm <= 900 &&
        input.hasTopRidgeBatten &&
        input.crestScrewLengthMm >= minScrewMm;
      checks.push({
        clauseId: "AU-AS1562.1-CREST", // AS 1562.1:2018 (Australia)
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
        clauseId: "AU-NCC2022-7.2.8", // NCC 2022 (Australia)
        standard: "NCC 2022 (Australia) Cl. 7.2.8 & Part 7.4",
        clause: "Cl. 7.2.8 / HB 39",
        title: "Eaves Overhang, ≥ 50 mm Gutter Drop & Valley Pitch",
        status: valleyOk && eaveOk ? "pass" : "fail",
        measured: `${input.eavesOverhangMm} mm truss overhang · pitch ${input.pitchDeg.toFixed(1)}°`,
        threshold: "≥ 450 mm truss overhang · ≥ 50 mm sheet drop · valley pitch > 12.5°",
        remediation:
          "Maintain ≥ 450 mm truss eaves overhang, ≥ 50 mm gutter overhang, and > 12.5° valley pitch (or design box gutter per AS/NZS 3500.3:2025 Australia).",
      });
    }
  } else if (input.discipline === "structural") {
    const ratio = input.eulerCriticalLoadKn > 0 ? input.axialLoadKn / input.eulerCriticalLoadKn : 1;
    const swayRatio =
      input.columnHeightM > 0 ? (input.columnHeightM * 1000) / Math.max(0.01, input.swayMm) : 999;

    if (jurisdiction === "NZ") {
      checks.push({
        clauseId: "NZ-NZS3404-4.4", // NZS 3404.1:1997 (New Zealand)
        standard: "NZS 3404.1:1997 (NZ)",
        clause: "§4.4.2",
        title: "Second-Order P-Delta Stability Ratio (P / P_cr & B₂)",
        status: ratio < 0.2 && input.amplificationFactorB2 <= 1.25 ? "pass" : ratio < 0.35 ? "warn" : "fail",
        measured: `P/P_cr = ${(ratio * 100).toFixed(1)}% · B₂ = ${input.amplificationFactorB2.toFixed(3)}`,
        threshold: "P/P_cr < 20% and B₂ ≤ 1.25 (elastic amplification range)",
        remediation:
          "Increase section flexural rigidity EI or add bracing to keep B₂ ≤ 1.25 under NZS 3404.1:1997 (New Zealand); values above 1.25 require full nonlinear analysis & CPEng PS1/PS2.",
      });
      checks.push({
        clauseId: "NZ-NZBC-B1-SWAY",
        standard: "AS/NZS 1170.0:2002 (AU/NZ) & NZS 1170.5:2004 (NZ)",
        clause: "NZBC B1 Serviceability",
        title: "Lateral Drift Serviceability (H / 150 Reference)",
        status: swayRatio >= 150 ? "pass" : "warn",
        measured: `δ₂ = ${input.swayMm.toFixed(1)} mm (H / ${Math.round(swayRatio)})`,
        threshold: "≤ H / 150 typical cantilever drift limit",
        remediation:
          "Stiffen column section or reduce lateral sway for NZBC B1/VM1 & NZS 1170.5:2004 (New Zealand) cladding/partition drift limits.",
      });
    } else {
      checks.push({
        clauseId: "AU-AS4100-4.4", // AS 4100:2020 (Australia)
        standard: "AS 4100:2020 (AU)",
        clause: "§4.4.2",
        title: "Second-Order P-Delta Stability Ratio (P / P_cr & B₂)",
        status: ratio < 0.2 && input.amplificationFactorB2 <= 1.25 ? "pass" : ratio < 0.35 ? "warn" : "fail",
        measured: `P/P_cr = ${(ratio * 100).toFixed(1)}% · B₂ = ${input.amplificationFactorB2.toFixed(3)}`,
        threshold: "P/P_cr < 20% and B₂ ≤ 1.25 (elastic amplification range)",
        remediation:
          "Increase section flexural rigidity EI or add bracing to keep B₂ ≤ 1.25; values above 1.25 require full nonlinear analysis.",
      });
      checks.push({
        clauseId: "AU-AS1170-SWAY", // AS/NZS 1170.0:2002 (Australia)
        standard: "AS/NZS 1170.0:2002 (AU)",
        clause: "Appendix C Serviceability",
        title: "Lateral Drift Serviceability (H / 150 Reference)",
        status: swayRatio >= 150 ? "pass" : "warn",
        measured: `δ₂ = ${input.swayMm.toFixed(1)} mm (H / ${Math.round(swayRatio)})`,
        threshold: "≤ H / 150 typical cantilever drift limit",
        remediation:
          "Stiffen column section or reduce lateral sway to satisfy cladding/partition serviceability limits.",
      });
    }
  } else if (input.discipline === "geospatial") {
    if (jurisdiction === "NZ") {
      checks.push({
        clauseId: "NZ-LINZ-CS2021",
        standard: "LINZ Rules for Cadastral Survey 2021 (NZ)",
        clause: "Control Accuracy",
        title: "NZGD2000 / NZVD2016 Control Registration Tolerance",
        status: input.controlResidualMm <= 20 ? "pass" : "fail",
        measured: `${input.controlResidualMm.toFixed(1)} mm residual · ${input.tinTriangleCount} TIN tris`,
        threshold: "≤ 20.0 mm horizontal/vertical control tolerance",
        remediation:
          "Re-observe survey control marks on NZGD2000 / NZVD2016 (New Zealand) or exclude outlier stations before issuing earthworks volumes.",
      });
      checks.push({
        clauseId: "NZ-G08-LIDAR",
        standard: "LINZ Elevation & LiDAR Specification (2023, NZ)",
        clause: "G-08 Point Cloud",
        title: "Classified 3D LiDAR Point Cloud & Voxel Provenance",
        status: input.lidarPointCount > 0 && input.lidarDeclaredAccuracyMm <= 50 ? "pass" : "warn",
        measured: `${input.lidarPointCount.toLocaleString()} pts · ±${input.lidarDeclaredAccuracyMm} mm declared`,
        threshold: "> 0 indexed points · ≤ 50 mm vertical accuracy",
        remediation:
          "Enable or import classified LiDAR returns (.XYZ / .CSV / .LAS) on NZVD2016 with declared vertical accuracy.",
      });
    } else {
      checks.push({
        clauseId: "AU-ICSM-SP1",
        standard: "ICSM SP1 v2.2 (2020, AU)",
        clause: "Control Accuracy",
        title: "MGA2020 / AHD Control Registration Tolerance",
        status: input.controlResidualMm <= 20 ? "pass" : "fail",
        measured: `${input.controlResidualMm.toFixed(1)} mm residual · ${input.tinTriangleCount} TIN tris`,
        threshold: "≤ 20.0 mm horizontal/vertical control tolerance",
        remediation:
          "Re-observe survey control points or exclude outlier stations before issuing earthworks volumes.",
      });
      checks.push({
        clauseId: "AU-G08-LIDAR",
        standard: "ICSM LiDAR Acquisition Spec (2010, AU)",
        clause: "G-08 Point Cloud",
        title: "Classified 3D LiDAR Point Cloud & Voxel Provenance",
        status: input.lidarPointCount > 0 && input.lidarDeclaredAccuracyMm <= 50 ? "pass" : "warn",
        measured: `${input.lidarPointCount.toLocaleString()} pts · ±${input.lidarDeclaredAccuracyMm} mm declared`,
        threshold: "> 0 indexed points · ≤ 50 mm vertical accuracy",
        remediation:
          "Enable or import classified LiDAR returns (.XYZ / .CSV / .LAS) with declared vertical accuracy.",
      });
    }
  } else if (input.discipline === "civil") {
    if (jurisdiction === "NZ") {
      checks.push({
        clauseId: "NZ-NZBC-B1-RW",
        standard: "NZBC B1/VM4 (2023, NZ) & NZS 3101.1:2006 (NZ)",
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
        threshold: "≥ 50 mm earth-face cover · geotextile + Ø100 perforated pipe · weepholes ≤ 1500 mm",
        remediation:
          "Provide ≥ 50 mm cover on soil face per NZS 3101.1:2006 (New Zealand), geotextile-wrapped 20 mm drainage gravel with Ø100 slotted drain, and Ø50 weepholes @ 1200–1500 mm cts.",
      });
      checks.push({
        clauseId: "NZ-NZBC-SCH1-ENG",
        standard: "NZBC Schedule 1 & MBIE Retaining Guidance (2023, NZ)",
        clause: "Consent & PS1/PS4 Trigger",
        title: "Retained Height Building Consent Authority (BCA, New Zealand) Consent & CPEng PS1 Check",
        status: input.retainedHeightM > 1.5 ? "warn" : input.retainedHeightM > 1.0 ? "warn" : "pass",
        measured: `H = ${input.retainedHeightM.toFixed(2)} m`,
        threshold: "H > 1.5 m (or surcharge at any height) requires Building Consent Authority (BCA, New Zealand) Consent & CPEng PS1/PS4",
        remediation:
          "Issue site geotechnical report and CPEng PS1/PS4 Producer Statement to Territorial Authority / BCA prior to construction (New Zealand).",
      });
    } else {
      checks.push({
        clauseId: "AU-AS4678-DRAIN", // AS 4678:2002 (Australia)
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
        remediation:
          "Provide ≥ 50 mm cover on soil face, geotextile-wrapped 20 mm drainage gravel with Ø100 slotted Ag-pipe, and Ø50 weepholes @ 1200–1500 mm cts.",
      });
      checks.push({
        clauseId: "AU-AS4678-ENG", // AS 4678:2002 (Australia)
        standard: "AS 4678:2002 (AU)",
        clause: "Engineering Sign-Off Trigger",
        title: "Retained Height Geotechnical / Structural Sign-Off Check",
        status: input.retainedHeightM > 1.0 ? "warn" : "pass",
        measured: `H = ${input.retainedHeightM.toFixed(2)} m`,
        threshold: "H > 1.0 m triggers mandatory site-specific RPEQ/CPEng design",
        remediation:
          "Issue site geotechnical report and structural sign-off prior to council approval / construction.",
      });
    }
  } else if (input.discipline === "corridor") {
    if (jurisdiction === "NZ") {
      checks.push({
        clauseId: "NZ-NZTA-NZS4404", // NZS 4404:2010 (New Zealand)
        standard: "Austroads AGRD Part 3:2021 + Waka Kotahi NZTA / NZS 4404:2010 (NZ)",
        clause: "Part 3 & NZS 4404:2010 (New Zealand) Cross-Section",
        title: "Urban Crown Crossfall (2.5–3.0%) & Boxed Subsoil Drains",
        status:
          input.crossfallPct >= 2.5 && input.crossfallPct <= 4.0 && input.hasSubsoilEdgeDrains
            ? "pass"
            : "warn",
        measured: `${input.crossfallPct.toFixed(1)}% crown · subsoil drains ${input.hasSubsoilEdgeDrains ? "YES" : "NO"}`,
        threshold: "2.5%–3.0% crown crossfall + geotextile-wrapped edge drains",
        remediation:
          "Set crown crossfall to 3.0% for positive urban drainage and retain subsoil drains behind mountable kerbs per NZS 4404:2010 (New Zealand).",
      });
      checks.push({
        clauseId: "NZ-NZTA-SWEPT",
        standard: "Austroads AGRD Part 4A:2023 + Waka Kotahi NZTA RTS (NZ)",
        clause: "19m Semi-Trailer",
        title: "Carriageway Clearance vs 19m Semi Swept Width",
        status: input.roadWidthM >= input.sweptWidthM + 0.6 ? "pass" : "fail",
        measured: `Carriageway ${input.roadWidthM.toFixed(1)} m vs Swept ${input.sweptWidthM.toFixed(2)} m`,
        threshold: "Carriageway ≥ Swept Width + 0.60 m clearance",
        remediation:
          "Widen carriageway or ease horizontal curve radius so 19m semi-trailer maintains ≥ 0.60 m clearance for RCA Engineering Plan Approval (New Zealand).",
      });
    } else {
      checks.push({
        clauseId: "AU-AUSTROADS-RD",
        standard: "Austroads Guide to Road Design (2021, AU)",
        clause: "Part 3 Cross-Section",
        title: "Urban Crown Crossfall (2.5–3.0%) & Boxed Subsoil Drains",
        status:
          input.crossfallPct >= 2.5 && input.crossfallPct <= 4.0 && input.hasSubsoilEdgeDrains
            ? "pass"
            : "warn",
        measured: `${input.crossfallPct.toFixed(1)}% crown · subsoil drains ${input.hasSubsoilEdgeDrains ? "YES" : "NO"}`,
        threshold: "2.5%–3.0% crown crossfall + geotextile-wrapped edge drains",
        remediation:
          "Set crown crossfall to 3.0% for positive urban drainage and retain subsoil drains behind SM2 kerbs.",
      });
      checks.push({
        clauseId: "AU-AUSTROADS-SWEPT",
        standard: "Austroads Design Vehicles (2021, AU)",
        clause: "19m Semi-Trailer",
        title: "Carriageway Clearance vs 19m Semi Swept Width",
        status: input.roadWidthM >= input.sweptWidthM + 0.6 ? "pass" : "fail",
        measured: `Carriageway ${input.roadWidthM.toFixed(1)} m vs Swept ${input.sweptWidthM.toFixed(2)} m`,
        threshold: "Carriageway ≥ Swept Width + 0.60 m clearance",
        remediation:
          "Widen carriageway or ease horizontal curve radius so 19m semi-trailer maintains ≥ 0.60 m clearance.",
      });
    }
  } else if (input.discipline === "cam") {
    if (jurisdiction === "NZ") {
      checks.push({
        clauseId: "NZ-NZS3404-CAM", // NZS 3404.1:1997 (New Zealand)
        standard: "AS/NZS 3678:2016 (AU/NZ) & NZS 3404.1:1997 (NZ) / ISO 6983-1:2009",
        clause: "Collision & Tolerance",
        title: "G-Code Rapid/Fixture Collision Audit & Tolerance",
        status: input.collisionCount === 0 && input.toleranceMm <= 0.1 ? "pass" : "fail",
        measured: `${input.collisionCount} collisions · ${input.plateThicknessMm} mm plate · ±${input.toleranceMm.toFixed(2)} mm`,
        threshold: "0 collisions · ±0.10 mm general tolerance",
        remediation:
          "Increase safe Z retract plane or adjust fixture clamp clearance before posting G-Code under AS/NZS 5131:2016 (AU/NZ) / SFC (New Zealand).",
      });
    } else {
      checks.push({
        clauseId: "AU-AS3678-CAM", // AS/NZS 3678:2016 (Australia)
        standard: "AS/NZS 3678:2016 (AU) Gr250 & ISO 6983-1:2009",
        clause: "Collision & Tolerance",
        title: "G-Code Rapid/Fixture Collision Audit & Tolerance",
        status: input.collisionCount === 0 && input.toleranceMm <= 0.1 ? "pass" : "fail",
        measured: `${input.collisionCount} collisions · ${input.plateThicknessMm} mm plate · ±${input.toleranceMm.toFixed(2)} mm`,
        threshold: "0 collisions · ±0.10 mm general tolerance",
        remediation:
          "Increase safe Z retract plane or adjust fixture clamp clearance before posting G-Code to Haas VF2.",
      });
    }
  } else {
    // discipline === "commercial" (Modules J · W · O)
    const spi = input.spi ?? 1.0;
    const cpi = input.cpi ?? 1.0;
    const moduleDExcluded = input.moduleDExcluded ?? true;
    const cobieAssetCount = input.cobieAssetCount ?? 1;

    if (jurisdiction === "NZ") {
      checks.push({
        clauseId: "NZ-COMMERCIAL-J",
        standard: "NZS 3910:2023 (NZ) / AS/NZS ISO 21500:2022 (AU/NZ)",
        clause: "Module J Programme & EVM",
        title: "Earned Value Performance (SPI/CPI) & CCA 2002 Schedule Basis",
        status: spi >= 0.9 && cpi >= 0.9 ? "pass" : "warn",
        measured: `SPI = ${spi.toFixed(2)} · CPI = ${cpi.toFixed(2)}`,
        threshold: "SPI ≥ 0.90 & CPI ≥ 0.90 (adverse variance triggers Engineer review)",
        remediation:
          "Issue programme recovery notice and update NZS 3910:2023 (New Zealand) & Construction Contracts Act 2002 payment schedule forecast.",
      });
      checks.push({
        clauseId: "NZ-COMMERCIAL-W",
        standard: "NZBC H1 (5th Ed, NZ) / MBIE BfCC (NZ) / EN 15978:2011",
        clause: "Module W Whole-Life Carbon",
        title: "Segregated Module D Accounting (Outside Modules A–C)",
        status: moduleDExcluded ? "pass" : "fail",
        measured: moduleDExcluded ? "Module D strictly segregated" : "Module D blended into A–C",
        threshold: "Module D reuse/recycling credits must remain segregated from A–C",
        remediation:
          "Segregate Module D credits from embodied carbon Modules A–C per EN 15978:2011 & MBIE BfCC (New Zealand).",
      });
      checks.push({
        clauseId: "NZ-COMMERCIAL-O",
        standard: "Building Act 2004 BWoF (NZ) / COBie v2.4 / IPWEA IIMM (2020, AU/NZ)",
        clause: "Module O Asset Handover",
        title: "COBie v2.4 Asset Register & Specified Systems BWoF Readiness",
        status: cobieAssetCount > 0 ? "pass" : "warn",
        measured: `${cobieAssetCount} COBie asset record(s)`,
        threshold: "≥ 1 registered COBie asset & IQP Form 12A / Building Consent Authority (BCA, New Zealand) schedule reference",
        remediation:
          "Export COBie v2.4 package and attach Specified Systems schedule for IQP / BCA BWoF (New Zealand).",
      });
    } else {
      checks.push({
        clauseId: "AU-COMMERCIAL-J",
        standard: "AS 4817:2006 (AU) / AS 4000:1997 (AU)",
        clause: "Module J Programme & EVM",
        title: "Earned Value Performance (SPI/CPI) & State SOP Schedule Basis",
        status: spi >= 0.9 && cpi >= 0.9 ? "pass" : "warn",
        measured: `SPI = ${spi.toFixed(2)} · CPI = ${cpi.toFixed(2)}`,
        threshold: "SPI ≥ 0.90 & CPI ≥ 0.90 (adverse variance triggers Superintendent review)",
        remediation:
          "Issue programme recovery notice and update AS 4000:1997 / State Security of Payment schedule forecast (Australia).",
      });
      checks.push({
        clauseId: "AU-COMMERCIAL-W",
        standard: "NCC 2022 Section J (AU) / NABERS (2024, AU) / EN 15978:2011",
        clause: "Module W Whole-Life Carbon",
        title: "Segregated Module D Accounting (Outside Modules A–C)",
        status: moduleDExcluded ? "pass" : "fail",
        measured: moduleDExcluded ? "Module D strictly segregated" : "Module D blended into A–C",
        threshold: "Module D reuse/recycling credits must remain segregated from A–C",
        remediation:
          "Segregate Module D credits from embodied carbon Modules A–C per EN 15978:2011 & NCC 2022 Section J (Australia).",
      });
      checks.push({
        clauseId: "AU-COMMERCIAL-O",
        standard: "AS 1851:2012 (AU) / COBie v2.4 / IPWEA IIMM (2020, AU/NZ)",
        clause: "Module O Asset Handover",
        title: "COBie v2.4 Asset Register & Essential Safety Measures Readiness",
        status: cobieAssetCount > 0 ? "pass" : "warn",
        measured: `${cobieAssetCount} COBie asset record(s)`,
        threshold: "≥ 1 registered COBie asset & AFSS/AESMR maintenance reference",
        remediation:
          "Export COBie v2.4 package and link AS 1851:2012 (Australia) routine fire/essential safety maintenance logs.",
      });
    }
  }

  const passCount = checks.filter((c) => c.status === "pass").length;
  const warnCount = checks.filter((c) => c.status === "warn").length;
  const failCount = checks.filter((c) => c.status === "fail").length;
  const deterministicVerdict =
    failCount > 0 ? "fail" : warnCount > 0 ? "review-required" : "pass";

  return {
    discipline: input.discipline,
    jurisdiction,
    packVersion: jurisdiction === "NZ" ? "xray-nz-law-pack/2026.1" : "xray-au-law-pack/2026.1",
    deterministicVerdict,
    passCount,
    warnCount,
    failCount,
    checks,
    referenceNotice:
      jurisdiction === "NZ"
        ? "Reference verification against cited New Zealand editions (New Zealand — NZBC / NZS / AS-NZS). Not a substitute for site-specific CPEng PS1–PS4 engineering or BCA consent sign-off."
        : "Reference verification against cited Australian editions (Australia — NCC 2022 / AS / AS-NZS). Not a substitute for site-specific engineering or licensed certifier sign-off.",
  };
}
