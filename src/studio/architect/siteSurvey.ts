import { z } from "zod";
import type { Point } from "./model.ts";

export const SITE_SURVEY_SCHEMA = "xray.site-survey/1";
export const MAX_SITE_SURVEY_CHARS = 512 * 1024;
export const SITE_SURVEY_CHANGED_EVENT = "xray:site-survey-changed";

export function siteSurveyStorageKey(projectId: string): string {
  return `xray:architect:site-survey:v1:${encodeURIComponent(projectId)}`;
}

const finiteNum = z.number().finite();
const pointMmSchema = z.tuple([finiteNum, finiteNum]);

export const surveyBearingLegSchema = z
  .object({
    id: z.string().min(1).max(80),
    label: z.string().max(80).default(""),
    bearingDeg: finiteNum.min(0).max(360),
    distanceM: finiteNum.positive().max(10000),
  })
  .strict();

export const surveyContourPointSchema = z
  .object({
    id: z.string().min(1).max(80),
    xMm: finiteNum,
    yMm: finiteNum,
    rlAhdM: finiteNum.min(-500).max(9000),
  })
  .strict();

export const surveyTpzZoneSchema = z
  .object({
    id: z.string().min(1).max(80),
    label: z.string().min(1).max(120),
    species: z.string().max(160).default(""),
    centerMm: pointMmSchema,
    radiusMm: finiteNum.positive().max(100000),
    noWorks: z.boolean().default(true),
  })
  .strict();

export const surveyEasementSchema = z
  .object({
    id: z.string().min(1).max(80),
    label: z.string().min(1).max(120),
    authority: z.string().max(120).default(""),
    polygonMm: z.array(pointMmSchema).min(3).max(200),
  })
  .strict();

export const siteSurveySchema = z
  .object({
    schema: z.literal(SITE_SURVEY_SCHEMA),
    projectId: z.string().min(1).max(200),
    updatedAt: z.string().datetime({ offset: true }),
    lotPlan: z.string().max(120).default(""),
    address: z.string().max(240).default(""),
    council: z.string().max(160).default(""),
    datum: z.string().max(120).default("GDA2020 MGA / AHD"),
    surveyorRef: z.string().max(160).default(""),
    surveySigned: z.boolean().default(false),
    bushfireOverlay: z.string().max(120).default(""),
    landslideOverlay: z.string().max(160).default(""),
    siteClass: z.string().max(160).default(""),
    maxSiteCoverPct: finiteNum.min(1).max(100).default(50),
    eaveIncludedInSiteCover: z.boolean().default(true),
    maxBuildingHeightM: finiteNum.min(1).max(300).default(9.0),
    frontSetbackMm: finiteNum.min(0).max(100000).default(6000),
    rearSetbackMm: finiteNum.min(0).max(100000).default(6000),
    sideSetbackMm: finiteNum.min(0).max(100000).default(1500),
    entryMode: z.enum(["bearings", "vertices"]).default("bearings"),
    originMm: pointMmSchema.default([0, 0]),
    bearingLegs: z.array(surveyBearingLegSchema).max(120).default([]),
    boundaryVerticesMm: z.array(pointMmSchema).max(200).default([]),
    contours: z.array(surveyContourPointSchema).max(500).default([]),
    tpzZones: z.array(surveyTpzZoneSchema).max(64).default([]),
    easements: z.array(surveyEasementSchema).max(64).default([]),
    notes: z.string().max(4000).default(""),
  })
  .strict();

export type SurveyBearingLeg = z.infer<typeof surveyBearingLegSchema>;
export type SurveyContourPoint = z.infer<typeof surveyContourPointSchema>;
export type SurveyTpzZone = z.infer<typeof surveyTpzZoneSchema>;
export type SurveyEasement = z.infer<typeof surveyEasementSchema>;
export type SiteSurvey = z.infer<typeof siteSurveySchema>;

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/**
 * Solve Australian survey bearings (clockwise from North: 0° = -Y North, 90° = +X East,
 * 180° = +Y South, 270° = -X West) into exact CAD millimetre polygon vertices and closure error.
 */
export function polygonFromBearings(
  originMm: Point,
  legs: readonly Pick<SurveyBearingLeg, "bearingDeg" | "distanceM">[],
): { verticesMm: Point[]; miscloseMm: number; perimeterM: number } {
  if (legs.length === 0) {
    return { verticesMm: [], miscloseMm: 0, perimeterM: 0 };
  }
  const verticesMm: Point[] = [[Math.round(originMm[0]), Math.round(originMm[1])]];
  let x = originMm[0];
  let y = originMm[1];
  let perimeterM = 0;
  for (const leg of legs) {
    const rad = (leg.bearingDeg * Math.PI) / 180;
    const distMm = leg.distanceM * 1000;
    x += distMm * Math.sin(rad);
    y -= distMm * Math.cos(rad);
    perimeterM += leg.distanceM;
    verticesMm.push([Math.round(x), Math.round(y)]);
  }
  const miscloseMm = Math.round(Math.hypot(x - originMm[0], y - originMm[1]));
  // Drop closing vertex duplicating origin so polygon ring has N distinct corners
  const ring = verticesMm.length > 1 ? verticesMm.slice(0, -1) : verticesMm;
  return { verticesMm: ring, miscloseMm, perimeterM: Math.round(perimeterM * 1000) / 1000 };
}

/** Exact Shoelace polygon area in square metres for vertices in millimetres. */
export function polygonAreaM2(verticesMm: readonly Point[]): number {
  if (verticesMm.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < verticesMm.length; i++) {
    const [x1, y1] = verticesMm[i]!;
    const [x2, y2] = verticesMm[(i + 1) % verticesMm.length]!;
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2_000_000;
}

/** Effective lot boundary vertices in mm (solved from bearings or explicit vertex list). */
export function effectiveBoundaryPolygon(survey: SiteSurvey): {
  verticesMm: Point[];
  areaM2: number;
  miscloseMm: number;
  perimeterM: number;
} {
  if (survey.entryMode === "bearings" && survey.bearingLegs.length >= 3) {
    const solved = polygonFromBearings(survey.originMm, survey.bearingLegs);
    return {
      verticesMm: solved.verticesMm,
      areaM2: Math.round(polygonAreaM2(solved.verticesMm) * 100) / 100,
      miscloseMm: solved.miscloseMm,
      perimeterM: solved.perimeterM,
    };
  }
  const verts = survey.boundaryVerticesMm;
  let perimeterM = 0;
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i]!;
    const b = verts[(i + 1) % verts.length]!;
    perimeterM += Math.hypot(b[0] - a[0], b[1] - a[1]) / 1000;
  }
  return {
    verticesMm: verts,
    areaM2: Math.round(polygonAreaM2(verts) * 100) / 100,
    miscloseMm: 0,
    perimeterM: Math.round(perimeterM * 1000) / 1000,
  };
}

/** Parse pasted coordinate text (`x_m, y_m` or `x_m y_m` per line) into mm vertices. */
export function parseCoordinateLinesToMm(text: string): Point[] {
  const out: Point[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/[,\s;]+/).filter(Boolean);
    if (parts.length < 2) continue;
    const xm = Number(parts[0]);
    const ym = Number(parts[1]);
    if (!Number.isFinite(xm) || !Number.isFinite(ym)) continue;
    out.push([Math.round(xm * 1000), Math.round(ym * 1000)]);
  }
  return out;
}

/** Summarize site contour / spot-level fall and max slope across the lot. */
export function summarizeContours(contours: readonly SurveyContourPoint[]): {
  count: number;
  minRlM: number | null;
  maxRlM: number | null;
  fallM: number;
  maxSlopePct: number;
} {
  if (contours.length === 0) {
    return { count: 0, minRlM: null, maxRlM: null, fallM: 0, maxSlopePct: 0 };
  }
  let minRl = Number.POSITIVE_INFINITY;
  let maxRl = Number.NEGATIVE_INFINITY;
  for (const c of contours) {
    if (c.rlAhdM < minRl) minRl = c.rlAhdM;
    if (c.rlAhdM > maxRl) maxRl = c.rlAhdM;
  }
  let maxSlopePct = 0;
  for (let i = 0; i < contours.length; i++) {
    for (let j = i + 1; j < contours.length; j++) {
      const a = contours[i]!;
      const b = contours[j]!;
      const horizM = Math.hypot(b.xMm - a.xMm, b.yMm - a.yMm) / 1000;
      if (horizM < 0.5) continue;
      const slopePct = (Math.abs(b.rlAhdM - a.rlAhdM) / horizM) * 100;
      if (slopePct > maxSlopePct) maxSlopePct = slopePct;
    }
  }
  return {
    count: contours.length,
    minRlM: Math.round(minRl * 100) / 100,
    maxRlM: Math.round(maxRl * 100) / 100,
    fallM: Math.round((maxRl - minRl) * 100) / 100,
    maxSlopePct: Math.round(maxSlopePct * 10) / 10,
  };
}

export function createEmptySiteSurvey(projectId: string): SiteSurvey {
  return {
    schema: SITE_SURVEY_SCHEMA,
    projectId,
    updatedAt: new Date().toISOString(),
    lotPlan: "",
    address: "",
    council: "",
    datum: "GDA2020 MGA / AHD",
    surveyorRef: "",
    surveySigned: false,
    bushfireOverlay: "",
    landslideOverlay: "",
    siteClass: "",
    maxSiteCoverPct: 50,
    eaveIncludedInSiteCover: true,
    maxBuildingHeightM: 9.0,
    frontSetbackMm: 6000,
    rearSetbackMm: 6000,
    sideSetbackMm: 1500,
    entryMode: "bearings",
    originMm: [0, 0],
    bearingLegs: [],
    boundaryVerticesMm: [],
    contours: [],
    tpzZones: [],
    easements: [],
    notes: "",
  };
}

/**
 * Benchmark draft fixture for Chain 1 (Lot 412 RP214890, Currumbin QLD — 812.0 m²).
 * Deliberately marked `surveySigned: false` so Gate H1 remains withheld until a registered
 * surveyor signs off on real field bearings and AHD contours.
 */
export function createLot412BenchmarkDraft(projectId: string): SiteSurvey {
  const origin: Point = [0, 0];
  // 20.30 m frontage × 40.00 m depth = exact 812.00 m² closed parcel (0 mm misclose)
  const legs: SurveyBearingLeg[] = [
    { id: "leg-north", label: "Front boundary (street)", bearingDeg: 90, distanceM: 20.3 },
    { id: "leg-east", label: "East side boundary", bearingDeg: 180, distanceM: 40.0 },
    { id: "leg-south", label: "Rear boundary", bearingDeg: 270, distanceM: 20.3 },
    { id: "leg-west", label: "West side boundary", bearingDeg: 0, distanceM: 40.0 },
  ];
  const solved = polygonFromBearings(origin, legs);
  return {
    schema: SITE_SURVEY_SCHEMA,
    projectId,
    updatedAt: new Date().toISOString(),
    lotPlan: "Lot 412 RP214890",
    address: "Currumbin QLD 4223 (Benchmark draft — awaiting signed survey)",
    council: "City of Gold Coast (City Plan v11)",
    datum: "GDA2020 MGA Zone 56 / AHD",
    surveyorRef: "PENDING REGISTERED SURVEYOR SIGN-OFF",
    surveySigned: false,
    bushfireOverlay: "BAL-29 (AS 3959)",
    landslideOverlay: "Gold Coast City Plan v11 Landslide Hazard Overlay",
    siteClass: "AS 2870 Class P (bored piers + stepped retaining)",
    maxSiteCoverPct: 35,
    eaveIncludedInSiteCover: true,
    maxBuildingHeightM: 9.0,
    frontSetbackMm: 6000,
    rearSetbackMm: 6000,
    sideSetbackMm: 1500,
    entryMode: "bearings",
    originMm: origin,
    bearingLegs: legs,
    boundaryVerticesMm: solved.verticesMm,
    contours: [
      { id: "c-nw", xMm: 0, yMm: 0, rlAhdM: 24.0 },
      { id: "c-ne", xMm: 20300, yMm: 0, rlAhdM: 23.6 },
      { id: "c-mid-w", xMm: 0, yMm: 20000, rlAhdM: 21.0 },
      { id: "c-mid-e", xMm: 20300, yMm: 20000, rlAhdM: 20.6 },
      { id: "c-sw", xMm: 0, yMm: 40000, rlAhdM: 18.0 },
      { id: "c-se", xMm: 20300, yMm: 40000, rlAhdM: 17.6 },
    ],
    tpzZones: [
      {
        id: "tpz-tallowwood",
        label: "Protected Tallowwood TPZ",
        species: "Eucalyptus microcorys (AS 4970 — 6.4 m radius, 128.68 m²)",
        centerMm: [17800, 32500],
        radiusMm: 6400,
        noWorks: true,
      },
    ],
    easements: [
      {
        id: "ease-energex",
        label: "Energex 2.0 m underground easement",
        authority: "Energex",
        polygonMm: [
          [0, 38000],
          [20300, 38000],
          [20300, 40000],
          [0, 40000],
        ],
      },
    ],
    notes:
      "Chain 1 benchmark constraints: 35% max site cover (284.20 m² on 812 m², eaves included); zero excavation/footings/compaction inside 6.4 m Tallowwood TPZ; zero encroachment into 2.0 m Energex easement; AS 2870 Class P RPEQ bored piers + stepped retaining.",
  };
}

export function validateBackedUpSiteSurvey(raw: string | null | undefined, projectId: string): SiteSurvey | null {
  if (raw == null) return null;
  if (raw.length > MAX_SITE_SURVEY_CHARS) {
    throw Error("Backed-up site survey exceeds the supported project-store size.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Error("Backed-up site survey is not valid JSON.");
  }
  const checked = siteSurveySchema.safeParse(parsed);
  if (!checked.success) {
    throw Error("Backed-up site survey is invalid or damaged.");
  }
  if (checked.data.projectId !== projectId) {
    throw Error("Backed-up site survey belongs to a different project.");
  }
  return checked.data;
}

export function storedSiteSurveyForBackup(projectId: string, storage: Pick<Storage, "getItem">): string | null {
  const raw = storage.getItem(siteSurveyStorageKey(projectId));
  validateBackedUpSiteSurvey(raw, projectId);
  return raw;
}

export function loadSiteSurvey(projectId: string, storage: Pick<Storage, "getItem">): SiteSurvey | null {
  const raw = storage.getItem(siteSurveyStorageKey(projectId));
  if (!raw) return null;
  return validateBackedUpSiteSurvey(raw, projectId);
}

export function saveSiteSurvey(projectId: string, survey: SiteSurvey, storage: StorageLike): SiteSurvey {
  const next = siteSurveySchema.parse({
    ...survey,
    schema: SITE_SURVEY_SCHEMA,
    projectId,
    updatedAt: new Date().toISOString(),
  });
  const serialized = JSON.stringify(next);
  if (serialized.length > MAX_SITE_SURVEY_CHARS) {
    throw Error("Site survey exceeds the supported project-store size.");
  }
  storage.setItem(siteSurveyStorageKey(projectId), serialized);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SITE_SURVEY_CHANGED_EVENT, { detail: { projectId } }));
  }
  return next;
}

export function clearSiteSurvey(projectId: string, storage: Pick<Storage, "removeItem">): void {
  storage.removeItem(siteSurveyStorageKey(projectId));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SITE_SURVEY_CHANGED_EVENT, { detail: { projectId } }));
  }
}
