import type { z } from "zod";
import { emptyProject, newWall, pointInPolygon, type ArchitectProject, type Point } from "../architect/model.ts";
import {
  polygonArea,
  roofElevationAt,
  rooms as detectClosedRooms,
  union as unionPolygons,
  wallOutline,
  wallTopAt,
} from "../architect/geometry.ts";
import type { DoorOpeningType, WindowOpeningType } from "../architect/openingLibrary.ts";
import { hasDesignSourceOverrideTag, parseIfcSourceModelTag } from "../formats/ifcMaterialBridge.ts";
import type { SourceBuilding } from "../sourceBuilding.ts";
import type { architectOperationSchema } from "./architectBridge.ts";

type SourceBuildingObject = SourceBuilding["objects"][number];

export type ArchitectOperation = z.infer<typeof architectOperationSchema>;

export interface PlanTraceRoomLabel {
  name: string;
  /** Plan-space X coordinate in source-scene metres (PDF pt × mmPerPt / 1000). */
  xM: number;
  /** Plan-space Z coordinate in source-scene metres ((pageHeightPt - pdfY) × mmPerPt / 1000). */
  zM: number;
}

export interface PdfPositionedText {
  str: string;
  xM: number;
  zM: number;
  widthM?: number;
  fontHeightPt?: number;
}

export interface PlanTraceToDesignOptions {
  levelId: string;
  /** Optional wall thickness override in mm (e.g. 90 for 90 mm timber stud). */
  wallThicknessMm?: number;
  /** Optional default wall height in mm (defaults to traced wall height or 2700 mm). */
  wallHeightMm?: number;
  /** Include a perimeter ground slab matching the traced building footprint (default true). */
  includeSlab?: boolean;
  /** Include a roof matching the traced pitch/form (default true). */
  includeRoof?: boolean;
  /** Existing opening tags already in the design so new tags never collide. */
  existingTags?: ReadonlySet<string>;
  /** Optional positioned room labels read from the traced PDF sheet text layer. */
  pdfRoomLabels?: readonly PlanTraceRoomLabel[];
}

export interface PlanTraceOpeningScheduleRow {
  tag: string;
  sourceTag: string;
  kind: "door" | "window";
  openingType: DoorOpeningType | WindowOpeningType;
  widthMm: number;
  heightMm: number;
  sillMm: number;
  wallRef: string;
  label: string;
}

export interface PlanTraceQualityCheck {
  id:
    | "roof_wall_closure"
    | "ceiling_and_levels"
    | "room_enclosure"
    | "opening_schedule_types"
    | "opening_wall_fit"
    | "ifc_coverage_reset";
  passed: boolean;
  label: string;
  detail: string;
}

export interface PlanTraceQualityReport {
  passed: boolean;
  passedCount: number;
  totalCount: number;
  checks: PlanTraceQualityCheck[];
  metrics: {
    levelCount: number;
    ceilingHeightMm: number;
    roomCount: number;
    netRoomsM2: number;
    wallFootprintM2: number;
    grossFloorM2: number;
    maxRoofGapMm: number;
    groupedScheduleMarks: string[];
  };
}

export interface PlanTraceToDesignResult {
  operations: ArchitectOperation[];
  footprintMm: { widthMm: number; depthMm: number };
  wallCount: number;
  doorCount: number;
  windowCount: number;
  roomCount: number;
  roomNames: string[];
  slabIncluded: boolean;
  roofIncluded: boolean;
  roofPitchDeg: number | null;
  openingSchedule: PlanTraceOpeningScheduleRow[];
  skippedOpenings: number;
}

interface Box3M {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
}

interface ParsedOpening {
  obj: SourceBuildingObject;
  box: Box3M;
  cxM: number;
  czM: number;
  horizontal: boolean;
  kind: "door" | "window";
  widthMm: number;
  heightMm: number;
  sillMm: number;
  sourceTag: string | null;
  label: string;
}

interface WallSegmentPlan {
  horizontal: boolean;
  coord: number;
  t0: number;
  t1: number;
  thicknessMm: number;
  heightMm: number;
  label: string;
  synthesized?: boolean;
}

interface ExtractedWall {
  ref: string;
  name: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  coord: number;
  t0: number;
  t1: number;
  lengthMm: number;
  heightMm: number;
  thicknessMm: number;
  horizontal: boolean;
}

const SINGLE_ROOM_LABEL_RE =
  /^(?:(?:MASTER|MAIN|GUEST|FRONT|REAR|UPPER|LOWER|OPEN|OUTDOOR)\s+)?(?:BED(?:ROOM)?|LIVING|DINING|KITCHEN|LOUNGE|FAMILY|MEDIA|RUMPUS|THEATRE|THEATER|STUDY|OFFICE|LIBRARY|DEN|SUNROOM|CONSERVATORY|FOYER|ENTRY|ENTRANCE|HALL(?:WAY)?|CORRIDOR|PASSAGE|GALLERY|LANDING|STAIR(?:S|WELL)?|LOBBY|MUDROOM|LAUNDRY|L'?DRY|UTILITY|PANTRY|BUTLER'?S\s+PANTRY|SCULLERY|CELLAR|BATH(?:ROOM)?|ENSUITE|EN-SUITE|ENS|POWDER|TOILET|SHOWER|SPA|SAUNA|WIR|WALK[- ]?IN\s+(?:ROBE|CLOSET|PANTRY)|ROBE|DRESSING|CLOSET|STORE|STORAGE|LINEN|GARAGE|CARPORT|WORKSHOP|PLANT|GYM|ALFRESCO|PATIO|VERANDAH|VERANDA|PORCH|BALCONY|TERRACE|DECK|COURTYARD|VOID|ATRIUM|RECEPTION|BOARDROOM|MEETING|CLASSROOM|CLINIC|WAREHOUSE|OPEN\s+PLAN|LIVING\s*[/&]\s*DINING|FAMILY\s*[/&]\s*DINING|KITCHEN\s*[/&]\s*DINING|KITCHEN\s*[/&]\s*LIVING|KITCHEN\s*[/&]\s*FAMILY)(?:\s+(?:ROOM|AREA|SPACE|NOOK))?(?:\s*0?\d{1,2}[A-Z]?)?$/i;

const MULTILINE_ROOM_PAIRS: ReadonlyArray<[RegExp, RegExp]> = [
  [/^WALK[- ]?IN$/i, /^(?:ROBE|CLOSET|PANTRY)$/i],
  [/^(?:MASTER|MAIN|GUEST)$/i, /^(?:BED(?:ROOM)?|BATH(?:ROOM)?|SUITE)(?:\s*0?\d{1,2}[A-Z]?)?$/i],
  [/^(?:LIVING|DINING|FAMILY|MEDIA|POWDER|DRESSING|MEETING|PLANT|LAUNDRY|GAMES|RUMPUS|GUEST)$/i, /^(?:ROOM|AREA)$/i],
  [/^BUTLER'?S$/i, /^PANTRY$/i],
  [/^STUDY$/i, /^NOOK$/i],
  [/^(?:DOUBLE|SINGLE)$/i, /^(?:GARAGE|CARPORT)$/i],
  [/^BED(?:ROOM)?$/i, /^0?\d{1,2}[A-Z]?$/i],
];

const KEEP_UPPER_TOKENS = new Set(["WIR", "WC", "ENS"]);

function formatRoomName(raw: string): string {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  // Preserve mixed-case names as authored; title-case ALL CAPS architectural labels for readability.
  if (cleaned !== cleaned.toUpperCase()) return cleaned.slice(0, 100);
  return cleaned
    .split(" ")
    .map((word) => {
      if (KEEP_UPPER_TOKENS.has(word) || /^\d+[A-Z]?$/.test(word)) return word;
      return word
        .split("-")
        .map((part) => (part.length > 0 ? part[0]!.toUpperCase() + part.slice(1).toLowerCase() : part))
        .join("-");
    })
    .join(" ")
    .slice(0, 100);
}

/**
 * Classifies and merges positioned PDF text items (in scene metres) into architectural room labels.
 * Excludes dimensions, opening marks (D01/W01), floor finish notes (FFL, LMF, CA, CFT), and fixture codes.
 */
export function extractRoomLabelsFromPdfItems(items: readonly PdfPositionedText[]): PlanTraceRoomLabel[] {
  const cleaned = items
    .map((it) => ({
      str: it.str.replace(/\s+/g, " ").trim(),
      xM: it.xM,
      zM: it.zM,
      widthM: it.widthM ?? 0,
      fontHeightPt: it.fontHeightPt ?? 6,
    }))
    .filter((it) => it.str.length >= 2 && /[A-Z]/i.test(it.str));

  const consumed = new Set<number>();
  const labels: PlanTraceRoomLabel[] = [];

  for (let i = 0; i < cleaned.length; i++) {
    if (consumed.has(i)) continue;
    const cur = cleaned[i]!;

    // Attempt 2-line architectural label merge (e.g. "WALK-IN" above "ROBE").
    let mergedText = cur.str;
    let centerX = cur.xM + cur.widthM / 2;
    let centerZ = cur.zM;
    for (const [topRe, botRe] of MULTILINE_ROOM_PAIRS) {
      if (!topRe.test(cur.str)) continue;
      let bestIdx = -1;
      let bestDist = Infinity;
      for (let j = 0; j < cleaned.length; j++) {
        if (j === i || consumed.has(j)) continue;
        const cand = cleaned[j]!;
        if (!botRe.test(cand.str)) continue;
        const dx = Math.abs(cand.xM - cur.xM);
        const dz = cand.zM - cur.zM;
        if (dx <= 0.45 && dz > 0.03 && dz <= 0.48) {
          const d = dx + dz;
          if (d < bestDist) {
            bestDist = d;
            bestIdx = j;
          }
        }
      }
      if (bestIdx >= 0) {
        const bot = cleaned[bestIdx]!;
        consumed.add(bestIdx);
        mergedText = `${cur.str} ${bot.str}`;
        centerX = (cur.xM + cur.widthM / 2 + bot.xM + bot.widthM / 2) / 2;
        centerZ = (cur.zM + bot.zM) / 2;
        break;
      }
    }

    if (!SINGLE_ROOM_LABEL_RE.test(mergedText)) continue;
    consumed.add(i);
    labels.push({
      name: formatRoomName(mergedText),
      xM: centerX,
      zM: centerZ,
    });
  }

  return labels;
}

/**
 * Extracts positioned room labels from one sheet of a PDF drawing using `pdfjs-dist`,
 * mapped directly into source-scene metres using `mmPerPt`. Works in both browser and Node.
 */
export async function extractPdfSheetRoomLabels(
  bytes: Uint8Array,
  pageNumber: number,
  mmPerPt: number,
): Promise<PlanTraceRoomLabel[]> {
  if (!bytes.byteLength || !(mmPerPt > 0)) return [];
  const [{ getDocument, GlobalWorkerOptions }, workerMod] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    typeof window !== "undefined"
      ? import("pdfjs-dist/legacy/build/pdf.worker.mjs?url").catch(() => null)
      : Promise.resolve(null),
  ]);
  if (workerMod && "default" in workerMod && typeof workerMod.default === "string") {
    GlobalWorkerOptions.workerSrc = workerMod.default;
  }
  const task = getDocument({
    data: Uint8Array.from(bytes),
    verbosity: 0,
    ...(typeof location !== "undefined"
      ? {
          wasmUrl: new URL("/pdfjs/wasm/", location.href).href,
          standardFontDataUrl: new URL("/pdfjs/standard_fonts/", location.href).href,
        }
      : {}),
  });
  try {
    const doc = await task.promise;
    if (pageNumber < 1 || pageNumber > doc.numPages) return [];
    const page = await doc.getPage(pageNumber);
    try {
      const vp = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const mPerPt = mmPerPt / 1000;
      const items: PdfPositionedText[] = [];
      for (const raw of content.items) {
        if (!("str" in raw)) continue;
        const str = raw.str;
        if (!str.trim()) continue;
        const tr = "transform" in raw && Array.isArray(raw.transform) ? raw.transform : [1, 0, 0, 1, 0, 0];
        const tx = Number(tr[4] ?? 0);
        const ty = Number(tr[5] ?? 0);
        const fontHeightPt = Math.hypot(Number(tr[2] ?? 0), Number(tr[3] ?? 0));
        const widthPt = "width" in raw && typeof raw.width === "number" ? raw.width : 0;
        items.push({
          str,
          xM: tx * mPerPt,
          zM: (vp.height - ty) * mPerPt,
          widthM: widthPt * mPerPt,
          fontHeightPt,
        });
      }
      return extractRoomLabelsFromPdfItems(items);
    } finally {
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
}

function inferDoorOpeningType(text: string, widthMm: number): DoorOpeningType {
  const hay = text.toLowerCase();
  if (/cav?b?ity|pocket/i.test(hay)) return "cavity-slider";
  if (/bi[- ]?fold/i.test(hay)) return "bifold";
  if (/garage|sectional|roller/i.test(hay)) return "garage-sectional";
  if (/stacker/i.test(hay)) return "stacker";
  if (/slid(?:ing|er)|\basd\b/i.test(hay)) return "sliding";
  if (/cased|archway|opening\s+only/i.test(hay)) return "cased-opening";
  if (/double|french/i.test(hay)) return "double";
  if (/hinged|redicote|solid\s+core|pivot|entry/i.test(hay)) return "hinged";
  if (widthMm >= 2400) return "sliding";
  return "hinged";
}

function inferWindowOpeningType(text: string): WindowOpeningType {
  const hay = text.toLowerCase();
  if (/awning|\baw\b/i.test(hay)) return "awning";
  if (/casement/i.test(hay)) return "casement";
  if (/fixed|picture|highlight/i.test(hay)) return "fixed";
  if (/louv(?:re|er)/i.test(hay)) return "louvre";
  if (/bi[- ]?fold|servery/i.test(hay)) return "bifold-window";
  if (/slid(?:ing|er)/i.test(hay)) return "sliding-window";
  return "sliding-window";
}

/**
 * #213: Reads the stated ceiling height (in mm) from a PDF drawing set's elevation/section sheets
 * (e.g. Ebden Sheets 10-11: "FFL 90.5 / CFL 93.0 / 2400", Wardoo St Sheets 7-9: "CEILING LEVEL 2740").
 */
export async function extractPdfCeilingHeightMm(
  bytes: Uint8Array,
): Promise<{ heightMm: number; source: string } | null> {
  if (!bytes.byteLength) return null;
  const [{ getDocument, GlobalWorkerOptions }, workerMod] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    typeof window !== "undefined"
      ? import("pdfjs-dist/legacy/build/pdf.worker.mjs?url").catch(() => null)
      : Promise.resolve(null),
  ]);
  if (workerMod && "default" in workerMod && typeof workerMod.default === "string") {
    GlobalWorkerOptions.workerSrc = workerMod.default;
  }
  const task = getDocument({
    data: Uint8Array.from(bytes),
    verbosity: 0,
    ...(typeof location !== "undefined"
      ? {
          wasmUrl: new URL("/pdfjs/wasm/", location.href).href,
          standardFontDataUrl: new URL("/pdfjs/standard_fonts/", location.href).href,
        }
      : {}),
  });
  try {
    const doc = await task.promise;
    const maxPages = Math.min(doc.numPages, 40);
    const votes = new Map<number, { count: number; pages: Set<number> }>();
    const datumFallback = new Map<number, { count: number; pages: Set<number> }>();

    const recordVote = (
      map: Map<number, { count: number; pages: Set<number> }>,
      mm: number,
      pageNo: number,
      weight = 1,
    ) => {
      if (mm < 2100 || mm > 4500) return;
      const rounded = Math.round(mm / 5) * 5;
      const cur = map.get(rounded) ?? { count: 0, pages: new Set<number>() };
      cur.count += weight;
      cur.pages.add(pageNo);
      map.set(rounded, cur);
    };

    for (let pno = 1; pno <= maxPages; pno++) {
      const page = await doc.getPage(pno);
      try {
        const content = await page.getTextContent();
        const tokens = content.items
          .map((raw) => ("str" in raw ? raw.str.replace(/\s+/g, " ").trim() : ""))
          .filter((s) => s.length > 0);
        const joined = tokens.join(" ");
        const isElevationOrSection =
          /\b(?:ELEVATION|SECTION|CEILING\s+LEVEL|CFL)\b/i.test(joined);

        // Pattern 1: Explicit "CEILING HEIGHT 2400", "CL 2740", "CL 2.400 m"
        for (const m of joined.matchAll(
          /\b(?:CEILING\s+HEIGHT|CEILING\s+LEVEL|CL|C\.?H\.?)\s*[:=]?\s*(?:(\d{4})\s*(?:mm)?|([2-4]\.\d{1,3})\s*m)\b/gi,
        )) {
          const valMm = m[1] ? Number(m[1]) : m[2] ? Math.round(Number(m[2]) * 1000) : 0;
          recordVote(votes, valMm, pno, 3);
        }

        // Pattern 2: Numeric ceiling dimension token (2200..4200) within 8 tokens of CEILING LEVEL / CFL / FFL on elevation sheets
        if (isElevationOrSection) {
          for (let i = 0; i < tokens.length; i++) {
            const tok = tokens[i]!;
            if (!/^(?:2[2-9]\d{2}|3\d{3}|4[0-2]\d{2})$/.test(tok)) continue;
            const mm = Number(tok);
            const windowStart = Math.max(0, i - 8);
            const windowEnd = Math.min(tokens.length - 1, i + 8);
            const nearDatum = tokens
              .slice(windowStart, windowEnd + 1)
              .some((t) => /\b(?:CEILING\s+LEVEL|CFL|FFL|FLOOR\s+LEVEL)\b/i.test(t));
            if (nearDatum) {
              recordVote(votes, mm, pno, 2);
            }
          }

          // Pattern 3: Fallback CFL - FFL datum difference if no explicit ceiling dimension is printed
          const fflMatch = joined.match(/\bFFL\s*[:=]?\s*(-?\d+(?:\.\d+)?)\b/i);
          const cflMatch = joined.match(/\bCFL\s*[:=]?\s*(-?\d+(?:\.\d+)?)\b/i);
          if (fflMatch && cflMatch) {
            const ffl = Number(fflMatch[1]);
            const cfl = Number(cflMatch[1]);
            const diffM = cfl - ffl;
            if (diffM >= 2.1 && diffM <= 4.5) {
              recordVote(datumFallback, Math.round(diffM * 1000), pno, 1);
            }
          }
        }
      } finally {
        page.cleanup();
      }
    }

    const pickWinner = (map: Map<number, { count: number; pages: Set<number> }>) => {
      let bestMm: number | null = null;
      let bestScore = -1;
      let bestPages: number[] = [];
      for (const [mm, info] of map.entries()) {
        if (info.count > bestScore) {
          bestScore = info.count;
          bestMm = mm;
          bestPages = [...info.pages].sort((a, b) => a - b);
        }
      }
      return bestMm !== null ? { heightMm: bestMm, pages: bestPages } : null;
    };

    const direct = pickWinner(votes);
    if (direct) {
      return {
        heightMm: direct.heightMm,
        source: `PDF elevations (page${direct.pages.length > 1 ? "s" : ""} ${direct.pages.join(", ")})`,
      };
    }
    const fallback = pickWinner(datumFallback);
    if (fallback) {
      return {
        heightMm: fallback.heightMm,
        source: `PDF CFL−FFL datum (page${fallback.pages.length > 1 ? "s" : ""} ${fallback.pages.join(", ")})`,
      };
    }
    return null;
  } finally {
    await task.destroy();
  }
}

/**
 * Built-in deterministic quality verification gate run on every plan-trace rebuild before returning.
 * Catches floating roofs, wrong ceiling height, merged rooms, wrong door/window types, and stale IFC badges.
 */
export function verifyPlanTraceDesignQuality(
  project: ArchitectProject,
  meta: {
    levelId: string;
    expectedCeilingMm?: number | null;
    expectedRoomCount?: number;
    expectedRoofPitchDeg?: number | null;
    replacedExisting?: boolean;
  },
): PlanTraceQualityReport {
  const checks: PlanTraceQualityCheck[] = [];
  const level = project.levels.find((l) => l.id === meta.levelId) ?? project.levels[0];
  const levelId = level?.id ?? meta.levelId;
  const levelWalls = project.walls.filter((w) => w.levelId === levelId);
  const levelRoofs = project.roofs.filter((r) => r.levelId === levelId);

  // 1. Roof-to-wall closure (zero floating sky gap under sloped/skillion roofs)
  let maxRoofGapMm = 0;
  const slopedRoofs = levelRoofs.filter((r) => r.edges.some((e) => !e.gable && e.pitch > 0));
  if (slopedRoofs.length > 0 && levelWalls.length > 0) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const w of levelWalls) {
      minX = Math.min(minX, w.a[0], w.b[0]);
      maxX = Math.max(maxX, w.a[0], w.b[0]);
      minY = Math.min(minY, w.a[1], w.b[1]);
      maxY = Math.max(maxY, w.a[1], w.b[1]);
    }
    const perimWalls = levelWalls.filter(
      (w) =>
        (Math.abs(w.a[1] - w.b[1]) < 20 && (Math.abs(w.a[1] - minY) <= 150 || Math.abs(w.a[1] - maxY) <= 150)) ||
        (Math.abs(w.a[0] - w.b[0]) < 20 && (Math.abs(w.a[0] - minX) <= 150 || Math.abs(w.a[0] - maxX) <= 150)),
    );
    for (const w of perimWalls) {
      const samples: Point[] = [w.a, [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2], w.b];
      for (const pt of samples) {
        const roofH = roofElevationAt(project, levelId, pt, 200);
        if (roofH === null) continue;
        const wTop = wallTopAt(w, project, pt);
        const gap = Math.abs(roofH - wTop);
        if (gap > maxRoofGapMm) maxRoofGapMm = gap;
      }
    }
    const unattached = perimWalls.filter((w) => !w.attachTopToRoof).length;
    const passed = unattached === 0 && maxRoofGapMm <= 5;
    checks.push({
      id: "roof_wall_closure",
      passed,
      label: "Roof-to-wall closure",
      detail: passed
        ? `All ${perimWalls.length} perimeter walls rake cleanly to the sloped roof (max gap ${maxRoofGapMm.toFixed(1)} mm).`
        : `${unattached} perimeter wall(s) not attached to roof; max air gap ${Math.round(maxRoofGapMm)} mm.`,
    });
  } else {
    checks.push({
      id: "roof_wall_closure",
      passed: true,
      label: "Roof-to-wall closure",
      detail: "No sloped roof gap detected.",
    });
  }

  // 2. Ceiling height & single-level sanity (#213)
  const ceilingHeightMm = level?.height ?? 0;
  const levelCountOk = meta.replacedExisting ? project.levels.length === 1 : project.levels.length >= 1;
  const ceilingRangeOk = ceilingHeightMm >= 2100 && ceilingHeightMm <= 4500;
  const ceilingMatchesExpected =
    !meta.expectedCeilingMm || Math.abs(ceilingHeightMm - meta.expectedCeilingMm) <= 50;
  const ceilingPassed = levelCountOk && ceilingRangeOk && ceilingMatchesExpected;
  checks.push({
    id: "ceiling_and_levels",
    passed: ceilingPassed,
    label: "Ceiling height & levels",
    detail: ceilingPassed
      ? `${project.levels.length} level (${level?.name ?? "Ground"}), ceiling ${ceilingHeightMm} mm (CL ${(ceilingHeightMm / 1000).toFixed(3)} m).`
      : `Unexpected level/ceiling state: ${project.levels.length} level(s), ceiling ${ceilingHeightMm} mm (expected ${meta.expectedCeilingMm ?? "2100–4500"} mm).`,
  });

  // 3. Room enclosure & area conservation (#211 / #214)
  const detectedRooms = detectClosedRooms(project, levelId);
  const netRoomsM2 = detectedRooms.reduce((s, r) => s + r.areaM2, 0);
  const wallUnion = unionPolygons(...levelWalls.map((w) => wallOutline(w, project)));
  const wallFootprintM2 = polygonArea(wallUnion) / 1e6;
  const grossFloorM2 = wallUnion.length
    ? Math.max(...wallUnion.map((poly) => polygonArea([[poly[0]!]]) / 1e6))
    : 0;
  const largestRoomShare =
    netRoomsM2 > 0 && detectedRooms.length >= 4
      ? Math.max(...detectedRooms.map((r) => r.areaM2)) / netRoomsM2
      : 0;
  const conservationDiff = Math.abs(netRoomsM2 + wallFootprintM2 - grossFloorM2);
  const roomCountOk =
    meta.expectedRoomCount && meta.expectedRoomCount > 0
      ? detectedRooms.length >= meta.expectedRoomCount
      : detectedRooms.length > 0;
  const roomPassed =
    roomCountOk &&
    (detectedRooms.length < 4 || largestRoomShare <= 0.65) &&
    conservationDiff <= 0.25;
  checks.push({
    id: "room_enclosure",
    passed: roomPassed,
    label: "Room enclosure & area check",
    detail: `${detectedRooms.length} room(s) enclosed: ${netRoomsM2.toFixed(2)} m² net + ${wallFootprintM2.toFixed(2)} m² walls = ${(netRoomsM2 + wallFootprintM2).toFixed(2)} m² gross (largest room ${(largestRoomShare * 100).toFixed(1)}%).`,
  });

  // 4. Door & window schedule types & Type Marks (#212)
  const levelWallIds = new Set(levelWalls.map((w) => w.id));
  const levelOpenings = project.openings.filter((o) => levelWallIds.has(o.wallId));
  const misTypedWideDoors = levelOpenings.filter(
    (o) => o.kind === "door" && o.width >= 2400 && (!o.openingType || o.openingType === "hinged"),
  );
  const missingTypeMarks = levelOpenings.filter((o) => !o.typeMark?.trim());
  const markCounts = new Map<string, number>();
  for (const o of levelOpenings) {
    const mk = (o.typeMark?.trim() || o.tag.trim()).toUpperCase();
    markCounts.set(mk, (markCounts.get(mk) ?? 0) + 1);
  }
  const groupedScheduleMarks = [...markCounts.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
    .map(([mk, cnt]) => (cnt > 1 ? `${mk} × ${cnt}` : mk));
  const schedulePassed = misTypedWideDoors.length === 0 && missingTypeMarks.length === 0;
  checks.push({
    id: "opening_schedule_types",
    passed: schedulePassed,
    label: "Door & window schedule types",
    detail: schedulePassed
      ? `${levelOpenings.length} opening(s) typed & grouped (${groupedScheduleMarks.join(", ") || "none"}).`
      : `${misTypedWideDoors.length} wide door(s) left as hinged; ${missingTypeMarks.length} opening(s) missing typeMark.`,
  });

  // 5. Opening-to-wall fit
  const wallById = new Map(levelWalls.map((w) => [w.id, w]));
  let badFit = 0;
  for (const o of levelOpenings) {
    const w = wallById.get(o.wallId);
    if (!w) {
      badFit += 1;
      continue;
    }
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (o.offset - o.width / 2 < -5 || o.offset + o.width / 2 > len + 5 || o.sill + o.height > w.height + 5) {
      badFit += 1;
    }
  }
  checks.push({
    id: "opening_wall_fit",
    passed: badFit === 0,
    label: "Opening fit inside host walls",
    detail:
      badFit === 0
        ? `All ${levelOpenings.length} opening(s) fit cleanly within their host wall spans and height.`
        : `${badFit} opening(s) extend outside their host wall bounds.`,
  });

  // 6. Stale IFC Viewer coverage reset (#210)
  const hasStaleIfcTag = Boolean(parseIfcSourceModelTag(project.notes));
  const hasOverrideTag = hasDesignSourceOverrideTag(project.notes);
  const ifcResetOk = !meta.replacedExisting || (!hasStaleIfcTag && hasOverrideTag);
  checks.push({
    id: "ifc_coverage_reset",
    passed: ifcResetOk,
    label: "Source provenance reset",
    detail: ifcResetOk
      ? "Design provenance cleanly reflects the rebuilt plan (no stale IFC Viewer coverage badge)."
      : "Stale IFC source provenance tag remained on the replaced design.",
  });

  const passedCount = checks.filter((c) => c.passed).length;
  return {
    passed: passedCount === checks.length,
    passedCount,
    totalCount: checks.length,
    checks,
    metrics: {
      levelCount: project.levels.length,
      ceilingHeightMm,
      roomCount: detectedRooms.length,
      netRoomsM2: Math.round(netRoomsM2 * 100) / 100,
      wallFootprintM2: Math.round(wallFootprintM2 * 100) / 100,
      grossFloorM2: Math.round(grossFloorM2 * 100) / 100,
      maxRoofGapMm: Math.round(maxRoofGapMm * 10) / 10,
      groupedScheduleMarks,
    },
  };
}

function objectBoundsM(obj: SourceBuildingObject): Box3M | null {
  if (!obj.positions || obj.positions.length < 3) return null;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity;
  let x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i + 2 < obj.positions.length; i += 3) {
    const x = obj.positions[i]!;
    const y = obj.positions[i + 1]!;
    const z = obj.positions[i + 2]!;
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (z < z0) z0 = z;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
    if (z > z1) z1 = z;
  }
  if (!Number.isFinite(x0) || !Number.isFinite(x1)) return null;
  return { x0, y0, z0, x1, y1, z1 };
}

function parseOpeningTagFromObj(obj: SourceBuildingObject): string | null {
  const meta = obj.opening;
  if (meta?.tagCode && /^[DW]\d{1,3}[A-Z]?$/i.test(meta.tagCode.trim())) {
    return meta.tagCode.trim().toUpperCase();
  }
  const hay = `${meta?.tag ?? ""} ${obj.label} ${obj.id} ${obj.sourceRefs.map(r => r.note).join(" ")}`;
  const match = hay.match(/\b([DW]\d{1,3}[A-Z]?)\b/i);
  if (match) return match[1]!.toUpperCase();
  return null;
}

function uniqueTag(base: string, used: Set<string>): string {
  const clean = base.trim().slice(0, 24) || "OP";
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  for (let n = 2; n < 500; n++) {
    const candidate = `${clean}-${n}`.slice(0, 30);
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  const fallback = `${clean}-${used.size + 1}`.slice(0, 30);
  used.add(fallback);
  return fallback;
}

function detectRoofPitchDeg(scene: SourceBuilding): number {
  if (typeof scene.summary.roofPitchDeg === "number" && Number.isFinite(scene.summary.roofPitchDeg)) {
    return scene.summary.roofPitchDeg;
  }
  if (scene.summary.roofForm === "skillion") return 5;
  const roofText = [
    ...scene.objects.filter(o => o.category === "roof").map(o => `${o.label} ${o.sourceRefs.map(r => r.note).join(" ")}`),
    ...scene.assumptions,
  ].join(" ");
  const pitchMatch = roofText.match(/(\d+(?:\.\d+)?)\s*(?:°|deg|o\s*pitch)/i);
  if (pitchMatch) {
    const val = Number(pitchMatch[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 60) return val;
  }
  if (/skillion|monopitch|mono-pitch|single[- ]slope/i.test(roofText)) return 5;
  return 22.5;
}

function extractDeduplicatedOpenings(scene: SourceBuilding): ParsedOpening[] {
  const primary = scene.objects.filter(o => o.category === "opening");
  const secondary = scene.objects.filter(o => o.category === "door" || o.category === "window");
  const parsed: ParsedOpening[] = [];

  const toParsed = (obj: SourceBuildingObject): ParsedOpening | null => {
    const box = objectBoundsM(obj);
    if (!box) return null;
    const cxM = (box.x0 + box.x1) / 2;
    const czM = (box.z0 + box.z1) / 2;
    const spanX = Math.round((box.x1 - box.x0) * 1000);
    const spanZ = Math.round((box.z1 - box.z0) * 1000);
    const horizontal = spanX >= spanZ;
    const rawWidthMm = Math.max(spanX, spanZ);
    const rawHeightMm = Math.round((box.y1 - box.y0) * 1000);
    const rawSillMm = Math.max(0, Math.round(box.y0 * 1000));
    const meta = obj.opening;
    const sourceTag = parseOpeningTagFromObj(obj);
    const hay = `${meta?.tag ?? ""} ${meta?.tagType ?? ""} ${obj.label} ${obj.id}`;

    let kind: "door" | "window";
    if (meta?.kind === "door") kind = "door";
    else if (meta?.kind === "window") kind = "window";
    else if (obj.category === "door") kind = "door";
    else if (obj.category === "window") kind = "window";
    else if (
      (sourceTag && sourceTag.startsWith("D")) ||
      /\bD\d+|door\b/i.test(hay) ||
      (meta ? meta.sillMm : rawSillMm) < 150
    ) {
      kind = "door";
    } else {
      kind = "window";
    }

    const widthMm = meta
      ? Math.round(meta.statedWidthMm ?? meta.widthMm)
      : rawWidthMm || (kind === "door" ? 820 : 1200);

    let sillMm: number;
    let heightMm: number;
    if (kind === "door") {
      sillMm = 0;
      heightMm = meta
        ? Math.round(meta.statedHeightMm ?? meta.headMm)
        : rawHeightMm || 2040;
    } else if (meta) {
      sillMm = Math.max(0, Math.round(meta.sillMm));
      heightMm = Math.round(meta.statedHeightMm ?? Math.max(300, meta.headMm - meta.sillMm));
    } else {
      sillMm = rawSillMm || 900;
      heightMm = rawHeightMm || 1200;
    }

    return {
      obj,
      box,
      cxM,
      czM,
      horizontal,
      kind,
      widthMm,
      heightMm,
      sillMm,
      sourceTag,
      label: (meta?.tag?.trim() || obj.label).slice(0, 160),
    };
  };

  for (const obj of primary) {
    const item = toParsed(obj);
    if (item) parsed.push(item);
  }

  for (const obj of secondary) {
    const item = toParsed(obj);
    if (!item) continue;
    // Python's plan tracer emits companion glass panes (`window-N`) at the exact same coordinates
    // as `opening-N`. Skip duplicates that overlap an already-captured `category: "opening"` object.
    const duplicatesPrimary = parsed.some((p) => {
      if (p.obj.category !== "opening") return false;
      const dist = Math.hypot(p.cxM - item.cxM, p.czM - item.czM);
      if (dist <= 0.2) return true;
      const overlapX = Math.min(p.box.x1, item.box.x1) - Math.max(p.box.x0, item.box.x0);
      const overlapZ = Math.min(p.box.z1, item.box.z1) - Math.max(p.box.z0, item.box.z0);
      return overlapX > 0.05 && overlapZ > 0.05;
    });
    if (!duplicatesPrimary) parsed.push(item);
  }

  return parsed;
}

function interiorPointOfPolygon(ring: Point[]): Point {
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const centroid: Point = [Math.round(cx), Math.round(cy)];
  if (pointInPolygon(centroid, ring)) return centroid;
  // Fallback for concave rooms: sample horizontal scanline through bbox midpoint.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  for (const frac of [0.5, 0.33, 0.67, 0.25, 0.75]) {
    const sy = minY + (maxY - minY) * frac;
    for (const fx of [0.5, 0.33, 0.67, 0.2, 0.8]) {
      const candidate: Point = [Math.round(minX + (maxX - minX) * fx), Math.round(sy)];
      if (pointInPolygon(candidate, ring)) return candidate;
    }
  }
  return centroid;
}

/**
 * Deterministically converts a traced `SourceBuilding` (from Python `/api/plan-trace`)
 * into validated `draw_architect_elements` operations (merged continuous walls, hosted doors and
 * windows with schedule tags and sill heights, room tags, perimeter slab, and roof) ready to save
 * into the active Architectural Design.
 */
export function planTraceToArchitectOperations(
  scene: SourceBuilding,
  options: PlanTraceToDesignOptions,
): PlanTraceToDesignResult {
  const wallObjects = scene.objects.filter(o => o.category === "wall");
  const roomObjects = scene.objects.filter(o => o.category === "room");
  const parsedOpenings = extractDeduplicatedOpenings(scene);

  const rawWallBoxes: Array<{ obj: SourceBuildingObject; box: Box3M; horizontal: boolean }> = [];
  let rawMinX = Infinity, rawMinZ = Infinity, rawMaxX = -Infinity, rawMaxZ = -Infinity;
  for (const obj of wallObjects) {
    const box = objectBoundsM(obj);
    if (!box) continue;
    const horizontal = box.x1 - box.x0 >= box.z1 - box.z0;
    rawWallBoxes.push({ obj, box, horizontal });
    if (box.x0 < rawMinX) rawMinX = box.x0;
    if (box.z0 < rawMinZ) rawMinZ = box.z0;
    if (box.x1 > rawMaxX) rawMaxX = box.x1;
    if (box.z1 > rawMaxZ) rawMaxZ = box.z1;
  }

  let minX = rawMinX, minZ = rawMinZ, maxX = rawMaxX, maxZ = rawMaxZ;
  if (!Number.isFinite(minX)) {
    minX = scene.bounds.min[0];
    minZ = scene.bounds.min[2];
    maxX = scene.bounds.max[0];
    maxZ = scene.bounds.max[2];
  } else {
    // Exclude unenclosed exterior deck / blade wing projection stubs that stick past the
    // enclosed perpendicular facade walls (confirming against sheet dimensionCheck when present).
    const hWalls = rawWallBoxes.filter(w => w.horizontal);
    const vWalls = rawWallBoxes.filter(w => !w.horizontal);
    if (hWalls.length >= 2 && vWalls.length >= 2) {
      const hMinZ = Math.min(...hWalls.map(w => w.box.z0));
      const hMaxZ = Math.max(...hWalls.map(w => w.box.z1));
      const vMinX = Math.min(...vWalls.map(w => w.box.x0));
      const vMaxX = Math.max(...vWalls.map(w => w.box.x1));

      if (hMaxZ - hMinZ >= 1.5 && (hMinZ - rawMinZ > 0.15 || rawMaxZ - hMaxZ > 0.15)) {
        const openingsInsideZ = parsedOpenings.every(
          op => op.czM >= hMinZ - 0.15 && op.czM <= hMaxZ + 0.15,
        );
        const agreeDepth = scene.summary.dimensionCheck?.agree.find(a => a.axis === "depth");
        const confirmsTrimZ = agreeDepth
          ? Math.abs((hMaxZ - hMinZ) * 1000 - agreeDepth.sheetMm) <=
            Math.abs((rawMaxZ - rawMinZ) * 1000 - agreeDepth.sheetMm)
          : true;
        if (openingsInsideZ && confirmsTrimZ) {
          minZ = hMinZ;
          maxZ = hMaxZ;
        }
      }

      if (vMaxX - vMinX >= 1.5 && (vMinX - rawMinX > 0.15 || rawMaxX - vMaxX > 0.15)) {
        const openingsInsideX = parsedOpenings.every(
          op => op.cxM >= vMinX - 0.15 && op.cxM <= vMaxX + 0.15,
        );
        const agreeWidth = scene.summary.dimensionCheck?.agree.find(a => a.axis === "width");
        const confirmsTrimX = agreeWidth
          ? Math.abs((vMaxX - vMinX) * 1000 - agreeWidth.sheetMm) <=
            Math.abs((rawMaxX - rawMinX) * 1000 - agreeWidth.sheetMm)
          : true;
        if (openingsInsideX && confirmsTrimX) {
          minX = vMinX;
          maxX = vMaxX;
        }
      }
    }
  }

  const widthMm = Math.max(100, Math.round((maxX - minX) * 1000));
  const depthMm = Math.max(100, Math.round((maxZ - minZ) * 1000));
  const toX = (m: number) => Math.round((m - minX) * 1000);
  const toY = (m: number) => Math.round((m - minZ) * 1000);

  const defaultWallHeight =
    options.wallHeightMm ??
    (typeof scene.summary.wallHeightM === "number" && scene.summary.wallHeightM >= 1.8 && scene.summary.wallHeightM <= 6
      ? Math.round(scene.summary.wallHeightM * 1000)
      : 2700);
  const scheduleThickness = scene.summary.wallSchedule?.thicknessMm;
  const defaultThicknessMm = Math.max(
    70,
    Math.min(600, options.wallThicknessMm ?? scheduleThickness ?? 90),
  );

  // Convert traced openings into plan-mm coordinates so collinear wall merging can bridge opening gaps.
  const planOpenings = parsedOpenings.map((op) => {
    const cx = toX(op.cxM);
    const cy = toY(op.czM);
    const coord = op.horizontal ? cy : cx;
    const t0 = op.horizontal ? toX(op.box.x0) : toY(op.box.z0);
    const t1 = op.horizontal ? toX(op.box.x1) : toY(op.box.z1);
    return {
      ...op,
      cx,
      cy,
      coord,
      t0: Math.min(t0, t1),
      t1: Math.max(t0, t1),
      centerT: (t0 + t1) / 2,
    };
  });

  // Clip wall bands to the main building envelope and extract raw plan-mm segments.
  const rawSegments: WallSegmentPlan[] = [];
  for (const { obj, box, horizontal } of rawWallBoxes) {
    let x0 = box.x0, x1 = box.x1, z0 = box.z0, z1 = box.z1;
    if (horizontal) {
      const cz = (z0 + z1) / 2;
      if (cz < minZ - 0.06 || cz > maxZ + 0.06) continue;
      x0 = Math.max(minX, x0);
      x1 = Math.min(maxX, x1);
    } else {
      const cx = (x0 + x1) / 2;
      if (cx < minX - 0.06 || cx > maxX + 0.06) continue;
      z0 = Math.max(minZ, z0);
      z1 = Math.min(maxZ, z1);
    }
    const dxMm = Math.round((x1 - x0) * 1000);
    const dzMm = Math.round((z1 - z0) * 1000);
    const lenMm = horizontal ? dxMm : dzMm;
    if (lenMm < 120) continue;

    const rawThick = horizontal ? dzMm : dxMm;
    const thicknessMm = Math.max(
      70,
      Math.min(
        600,
        options.wallThicknessMm ?? scheduleThickness ?? (rawThick >= 60 && rawThick <= 500 ? rawThick : 90),
      ),
    );
    const dyMm = Math.round((box.y1 - box.y0) * 1000);
    const heightMm = options.wallHeightMm ?? (dyMm >= 1800 && dyMm <= 6000 ? dyMm : defaultWallHeight);
    const coord = horizontal ? toY((z0 + z1) / 2) : toX((x0 + x1) / 2);
    const t0 = horizontal ? toX(x0) : toY(z0);
    const t1 = horizontal ? toX(x1) : toY(z1);
    rawSegments.push({
      horizontal,
      coord,
      t0: Math.min(t0, t1),
      t1: Math.max(t0, t1),
      thicknessMm,
      heightMm,
      label: (obj.label || "").trim(),
    });
  }

  // Merge collinear wall segments across T-junction gaps (<= 240 mm) and traced openings.
  const mergedSegments: WallSegmentPlan[] = [];
  for (const horizontal of [true, false]) {
    const axisMax = horizontal ? widthMm : depthMm;
    const perpMax = horizontal ? depthMm : widthMm;
    const groupPool = rawSegments
      .filter(s => s.horizontal === horizontal)
      .sort((a, b) => a.coord - b.coord);

    const clusters: Array<{ coord: number; weight: number; segs: WallSegmentPlan[] }> = [];
    for (const seg of groupPool) {
      const len = Math.max(1, seg.t1 - seg.t0);
      let match: (typeof clusters)[number] | null = null;
      let bestDiff = Infinity;
      for (const c of clusters) {
        const diff = Math.abs(c.coord - seg.coord);
        if (diff <= 120 && diff < bestDiff) {
          bestDiff = diff;
          match = c;
        }
      }
      if (match) {
        const nextW = match.weight + len;
        match.coord = Math.round((match.coord * match.weight + seg.coord * len) / nextW);
        match.weight = nextW;
        match.segs.push(seg);
      } else {
        clusters.push({ coord: seg.coord, weight: len, segs: [seg] });
      }
    }

    for (const cluster of clusters) {
      const lineOps = planOpenings
        .filter(op => op.horizontal === horizontal && Math.abs(op.coord - cluster.coord) <= 150)
        .sort((a, b) => a.t0 - b.t0);
      const isPerimeter = cluster.coord <= 150 || Math.abs(perpMax - cluster.coord) <= 150;

      const sorted = cluster.segs
        .map(s => ({ ...s, coord: cluster.coord }))
        .sort((a, b) => a.t0 - b.t0);

      const gapBridgedByOpening = (a1: number, b0: number, prevLen: number, nextLen: number): boolean => {
        const gap = b0 - a1;
        if (gap <= 240) return true;
        // #214: Close collinear doorway breaks along the same wall line (standard single/cavity doorways <= 1350 mm)
        // when both flanking wall runs are substantial (>= 300 mm) or on the building perimeter.
        if (gap <= 1350 && (isPerimeter || (prevLen >= 300 && nextLen >= 300))) return true;
        let cur = a1;
        for (const op of lineOps) {
          if (op.t1 < cur - 150) continue;
          if (op.t0 > cur + 260) break;
          cur = Math.max(cur, op.t1);
          if (cur + 260 >= b0) return true;
        }
        return false;
      };

      const coalesce = (list: WallSegmentPlan[]): WallSegmentPlan[] => {
        const out: WallSegmentPlan[] = [];
        for (const seg of list) {
          const prev = out[out.length - 1];
          if (prev && gapBridgedByOpening(prev.t1, seg.t0, prev.t1 - prev.t0, seg.t1 - seg.t0)) {
            prev.t1 = Math.max(prev.t1, seg.t1);
            prev.thicknessMm = Math.max(prev.thicknessMm, seg.thicknessMm);
            prev.heightMm = Math.max(prev.heightMm, seg.heightMm);
          } else {
            out.push({ ...seg });
          }
        }
        return out;
      };

      let runs = coalesce(sorted);

      // Extend run endpoints to cover collinear openings sitting directly at an end (e.g. D03, D05, W04).
      for (const op of lineOps) {
        const halfSpan = Math.max(op.widthMm, op.t1 - op.t0) / 2;
        const need0 = Math.max(0, Math.round(Math.min(op.t0, op.centerT - halfSpan) - 60));
        const need1 = Math.min(axisMax, Math.round(Math.max(op.t1, op.centerT + halfSpan) + 60));
        let host: WallSegmentPlan | null = null;
        let bestDist = Infinity;
        for (const r of runs) {
          const d = op.t1 < r.t0 ? r.t0 - op.t1 : op.t0 > r.t1 ? op.t0 - r.t1 : 0;
          if (d <= 260 && d < bestDist) {
            bestDist = d;
            host = r;
          }
        }
        if (host) {
          host.t0 = Math.min(host.t0, need0);
          host.t1 = Math.max(host.t1, need1);
        }
      }

      runs = coalesce(runs.sort((a, b) => a.t0 - b.t0));

      // Extend outer perimeter runs to outer corners when within a corner jamb (< 450 mm).
      if (isPerimeter && runs.length > 0) {
        if (runs[0]!.t0 > 0 && runs[0]!.t0 <= 450) {
          runs[0]!.t0 = Math.min(runs[0]!.t0, Math.round(defaultThicknessMm / 2));
        }
        const last = runs[runs.length - 1]!;
        if (axisMax - last.t1 > 0 && axisMax - last.t1 <= 450) {
          last.t1 = Math.max(last.t1, axisMax - Math.round(defaultThicknessMm / 2));
        }
      }

      mergedSegments.push(...runs);
    }
  }

  // Synthesize missing host wall segments for recovered `atWall` openings that have no collinear wall segment.
  for (const op of planOpenings) {
    const covered = mergedSegments.some(
      s =>
        s.horizontal === op.horizontal &&
        Math.abs(s.coord - op.coord) <= 160 &&
        s.t0 <= op.centerT + 200 &&
        s.t1 >= op.centerT - 200,
    );
    if (covered) continue;
    const axisMax = op.horizontal ? widthMm : depthMm;
    const span = Math.max(op.widthMm, op.t1 - op.t0);
    const t0 = Math.max(0, Math.round(op.centerT - span / 2 - 120));
    const t1 = Math.min(axisMax, Math.round(op.centerT + span / 2 + 120));
    if (t1 - t0 >= 240) {
      mergedSegments.push({
        horizontal: op.horizontal,
        coord: op.coord,
        t0,
        t1,
        thicknessMm: defaultThicknessMm,
        heightMm: defaultWallHeight,
        label: "Partition wall",
        synthesized: true,
      });
    }
  }

  // Snap wall endpoints outward to perpendicular walls so corners, T-junctions, and interior doorways close cleanly (#214).
  const isPerimeterSeg = (seg: WallSegmentPlan) =>
    seg.coord <= 150 || Math.abs((seg.horizontal ? depthMm : widthMm) - seg.coord) <= 150;
  const hMerged = mergedSegments.filter(s => s.horizontal);
  const vMerged = mergedSegments.filter(s => !s.horizontal);
  const snapEndpoints = (
    targets: WallSegmentPlan[],
    perps: WallSegmentPlan[],
    axisMax: number,
    doorwayPass: boolean,
  ) => {
    for (const s of targets) {
      const isPerim = isPerimeterSeg(s);
      const baseSnapTol = isPerim ? 450 : 220;
      const startMetByRoomWall =
        doorwayPass &&
        perps.some(
          p =>
            p.t1 - p.t0 >= 1200 &&
            s.coord >= p.t0 - 150 &&
            s.coord <= p.t1 + 150 &&
            Math.abs(p.coord - s.t0) <= 30,
        );
      const endMetByRoomWall =
        doorwayPass &&
        perps.some(
          p =>
            p.t1 - p.t0 >= 1200 &&
            s.coord >= p.t0 - 150 &&
            s.coord <= p.t1 + 150 &&
            Math.abs(p.coord - s.t1) <= 30,
        );
      let bestStart = s.t0;
      let bestStartGap = Infinity;
      let bestEnd = s.t1;
      let bestEndGap = Infinity;
      for (const p of perps) {
        if (s.coord < p.t0 - 220 || s.coord > p.t1 + 220) continue;
        if (!doorwayPass) {
          if (p.coord < s.t0 && s.t0 - p.coord <= baseSnapTol && s.t0 - p.coord < bestStartGap) {
            bestStartGap = s.t0 - p.coord;
            bestStart = p.coord;
          }
          if (p.coord > s.t1 && p.coord - s.t1 <= baseSnapTol && p.coord - s.t1 < bestEndGap) {
            bestEndGap = p.coord - s.t1;
            bestEnd = p.coord;
          }
        } else {
          // Pass 2 (#214): Close single-doorway interior gaps (<= 1200 mm) between an open wall jamb
          // and a facing full interior room wall (>= 1200 mm), without punching through an existing room-wall T-junction
          // or bridging an open corridor to a perimeter wall.
          if (isPerim || isPerimeterSeg(p) || s.t1 - s.t0 < 600 || p.t1 - p.t0 < 1200) continue;
          if (!startMetByRoomWall && p.coord < s.t0 && s.t0 - p.coord <= 1200 && s.t0 - p.coord < bestStartGap) {
            bestStartGap = s.t0 - p.coord;
            bestStart = p.coord;
          }
          if (!endMetByRoomWall && p.coord > s.t1 && p.coord - s.t1 <= 1200 && p.coord - s.t1 < bestEndGap) {
            bestEndGap = p.coord - s.t1;
            bestEnd = p.coord;
          }
        }
      }
      s.t0 = Math.max(0, Math.min(axisMax, bestStart));
      s.t1 = Math.max(0, Math.min(axisMax, bestEnd));
    }
  };
  // Pass 1: Close normal wall corners and T-junctions (<= 220 mm, or <= 450 mm on perimeter).
  snapEndpoints(hMerged, vMerged, widthMm, false);
  snapEndpoints(vMerged, hMerged, depthMm, false);
  // Pass 2: Close single-doorway gaps (<= 1200 mm) to facing full interior walls.
  snapEndpoints(hMerged, vMerged, widthMm, true);
  snapEndpoints(vMerged, hMerged, depthMm, true);

  const roofIncluded = options.includeRoof !== false && widthMm >= 500 && depthMm >= 500;
  const roofPitchDeg = roofIncluded ? detectRoofPitchDeg(scene) : null;
  const rakePerimeterToRoof = Boolean(roofIncluded && roofPitchDeg !== null && roofPitchDeg > 0);

  const walls: ExtractedWall[] = [];
  const operations: ArchitectOperation[] = [];
  let wallSeq = 0;

  for (const seg of mergedSegments) {
    const ax = seg.horizontal ? seg.t0 : seg.coord;
    const ay = seg.horizontal ? seg.coord : seg.t0;
    const bx = seg.horizontal ? seg.t1 : seg.coord;
    const by = seg.horizontal ? seg.coord : seg.t1;
    const actualLen = Math.hypot(bx - ax, by - ay);
    if (actualLen < 120) continue;

    wallSeq += 1;
    const ref = `trace-wall-${wallSeq}`;
    const wallName =
      seg.label && seg.label.length <= 100 && !/^\d+\s*mm\s+wall$/i.test(seg.label)
        ? `${seg.label} (${wallSeq})`
        : `${seg.horizontal ? "Horizontal" : "Vertical"} wall ${wallSeq} (${Math.round(actualLen)} mm)`;
    const attachTopToRoof = rakePerimeterToRoof && isPerimeterSeg(seg);

    walls.push({
      ref,
      name: wallName,
      ax,
      ay,
      bx,
      by,
      coord: seg.coord,
      t0: seg.t0,
      t1: seg.t1,
      lengthMm: actualLen,
      heightMm: seg.heightMm,
      thicknessMm: seg.thicknessMm,
      horizontal: seg.horizontal,
    });
    operations.push({
      kind: "wall",
      ref,
      levelId: options.levelId,
      a: [ax, ay],
      b: [bx, by],
      heightMm: seg.heightMm,
      thicknessMm: seg.thicknessMm,
      name: wallName,
      ...(attachTopToRoof ? { attachTopToRoof: true } : {}),
    });
  }

  // Host traced doors and windows onto their closest compatible merged wall with non-overlap checking.
  const usedTags = new Set<string>(options.existingTags ?? []);
  const placedByWall = new Map<string, Array<{ lo: number; hi: number }>>();
  const openingSchedule: PlanTraceOpeningScheduleRow[] = [];
  let doorCount = 0;
  let windowCount = 0;
  let skippedOpenings = 0;
  let doorSeq = 0;
  let winSeq = 0;

  for (const op of planOpenings) {
    if (walls.length === 0) {
      skippedOpenings += 1;
      continue;
    }

    let bestWall: ExtractedWall | null = null;
    let bestScore = Infinity;
    let bestOffset = 0;

    for (const wall of walls) {
      if (wall.lengthMm < 240) continue;
      const vx = wall.bx - wall.ax;
      const vy = wall.by - wall.ay;
      const lenSq = vx * vx + vy * vy;
      if (lenSq <= 0) continue;
      const tRaw = ((op.cx - wall.ax) * vx + (op.cy - wall.ay) * vy) / lenSq;
      const tClamped = Math.max(0, Math.min(1, tRaw));
      const projX = wall.ax + tClamped * vx;
      const projY = wall.ay + tClamped * vy;
      const dist = Math.hypot(op.cx - projX, op.cy - projY);
      const orientPenalty = wall.horizontal === op.horizontal ? 0 : 400;
      const outsidePenalty = tRaw < -0.05 || tRaw > 1.05 ? 450 : 0;
      const score = dist + orientPenalty + outsidePenalty;
      if (score < bestScore) {
        bestScore = score;
        bestWall = wall;
        bestOffset = tClamped * wall.lengthMm;
      }
    }

    if (!bestWall || bestScore > 1200) {
      skippedOpenings += 1;
      continue;
    }

    const desiredWidth = Math.max(200, op.widthMm || (op.kind === "door" ? 820 : 1200));
    const maxWallWidth = Math.max(200, Math.floor(bestWall.lengthMm - 10));
    let clampedWidth = Math.min(maxWallWidth, desiredWidth);
    const margin = Math.min(40, Math.max(5, Math.floor((bestWall.lengthMm - clampedWidth) / 2)));
    let offsetMm = Math.round(
      Math.max(margin + clampedWidth / 2, Math.min(bestWall.lengthMm - margin - clampedWidth / 2, bestOffset)),
    );

    // Ensure non-overlap against any openings already placed on the same wall.
    const existing = (placedByWall.get(bestWall.ref) ?? []).slice().sort((a, b) => a.lo - b.lo);
    const clearance = 10;
    const overlapsExisting = (off: number, w: number) =>
      existing.some(e => off - w / 2 < e.hi + clearance && off + w / 2 > e.lo - clearance);

    if (overlapsExisting(offsetMm, clampedWidth)) {
      const gaps: Array<{ lo: number; hi: number }> = [];
      let cursor = margin;
      for (const e of existing) {
        const hi = e.lo - clearance;
        if (hi - cursor >= 200) gaps.push({ lo: cursor, hi });
        cursor = Math.max(cursor, e.hi + clearance);
      }
      if (bestWall.lengthMm - margin - cursor >= 200) {
        gaps.push({ lo: cursor, hi: bestWall.lengthMm - margin });
      }
      let bestGap: { lo: number; hi: number; off: number; w: number; dist: number } | null = null;
      for (const g of gaps) {
        const w = Math.min(clampedWidth, Math.floor(g.hi - g.lo));
        if (w < 200) continue;
        const off = Math.round(Math.max(g.lo + w / 2, Math.min(g.hi - w / 2, bestOffset)));
        const dist = Math.abs(off - bestOffset) + (clampedWidth - w) * 2;
        if (!bestGap || dist < bestGap.dist) {
          bestGap = { lo: g.lo, hi: g.hi, off, w, dist };
        }
      }
      if (!bestGap) {
        skippedOpenings += 1;
        continue;
      }
      offsetMm = bestGap.off;
      clampedWidth = bestGap.w;
    }

    const bucket = placedByWall.get(bestWall.ref) ?? [];
    bucket.push({ lo: offsetMm - clampedWidth / 2, hi: offsetMm + clampedWidth / 2 });
    placedByWall.set(bestWall.ref, bucket);

    const maxWallH = Math.max(600, bestWall.heightMm - 10);
    const typeText = `${op.label} ${op.obj.opening?.tag ?? ""} ${op.obj.opening?.tagType ?? ""} ${op.obj.sourceRefs.map((r) => r.note).join(" ")}`;
    if (op.kind === "door") {
      doorSeq += 1;
      const sourceTag = op.sourceTag ?? `D${String(doorSeq).padStart(2, "0")}`;
      const tag = uniqueTag(sourceTag, usedTags);
      const heightMm = Math.max(Math.min(1800, maxWallH), Math.min(maxWallH, op.heightMm || 2040));
      const openingType = inferDoorOpeningType(typeText, clampedWidth);
      operations.push({
        kind: "door",
        wallRef: bestWall.ref,
        offsetMm,
        widthMm: clampedWidth,
        heightMm,
        tag,
        typeMark: sourceTag,
        openingType,
        hinge: "left",
        swing: "in",
      });
      doorCount += 1;
      openingSchedule.push({
        tag,
        sourceTag,
        kind: "door",
        openingType,
        widthMm: clampedWidth,
        heightMm,
        sillMm: 0,
        wallRef: bestWall.ref,
        label: op.label,
      });
    } else {
      winSeq += 1;
      const sourceTag = op.sourceTag ?? `W${String(winSeq).padStart(2, "0")}`;
      const tag = uniqueTag(sourceTag, usedTags);
      let sillMm = Math.max(0, Math.min(maxWallH - 300, op.sillMm));
      let heightMm = Math.max(300, Math.min(maxWallH - sillMm, op.heightMm || 1200));
      if (sillMm + heightMm > maxWallH) {
        sillMm = Math.max(0, maxWallH - heightMm);
      }
      const openingType = inferWindowOpeningType(typeText);
      operations.push({
        kind: "window",
        wallRef: bestWall.ref,
        offsetMm,
        widthMm: clampedWidth,
        heightMm,
        sillMm,
        tag,
        typeMark: sourceTag,
        openingType,
        hinge: "left",
        swing: "out",
      });
      windowCount += 1;
      openingSchedule.push({
        tag,
        sourceTag,
        kind: "window",
        openingType,
        widthMm: clampedWidth,
        heightMm,
        sillMm,
        wallRef: bestWall.ref,
        label: op.label,
      });
    }
  }

  // Populate room tags from traced room objects, positioned PDF room labels, or detected closed wall rooms.
  const placedRooms: Array<{ name: string; x: number; y: number }> = [];
  const addRoomTag = (name: string, x: number, y: number) => {
    const clean = name.trim().slice(0, 100);
    if (!clean) return;
    if (x < 0 || x > widthMm || y < 0 || y > depthMm) return;
    const dup = placedRooms.some(
      r => r.name.toLowerCase() === clean.toLowerCase() && Math.hypot(r.x - x, r.y - y) < 1000,
    );
    if (dup) return;
    placedRooms.push({ name: clean, x, y });
    operations.push({
      kind: "room",
      levelId: options.levelId,
      point: [x, y],
      name: clean,
    });
  };

  for (const obj of roomObjects) {
    const box = objectBoundsM(obj);
    const label = obj.label.trim();
    if (!box || !label) continue;
    addRoomTag(label, toX((box.x0 + box.x1) / 2), toY((box.z0 + box.z1) / 2));
  }

  if (options.pdfRoomLabels?.length) {
    for (const label of options.pdfRoomLabels) {
      if (
        label.xM < minX + 0.05 ||
        label.xM > maxX - 0.05 ||
        label.zM < minZ + 0.05 ||
        label.zM > maxZ - 0.05
      ) {
        continue;
      }
      addRoomTag(label.name, toX(label.xM), toY(label.zM));
    }
  }

  if (placedRooms.length === 0 && walls.length >= 4) {
    const preview = emptyProject("trace-room-preview");
    preview.levels[0]!.id = options.levelId;
    for (const w of walls) {
      const wall = newWall(preview, options.levelId, [w.ax, w.ay], [w.bx, w.by]);
      wall.layers = [{ ...wall.layers[0]!, thickness: w.thicknessMm }];
      wall.height = w.heightMm;
      preview.walls.push(wall);
    }
    const closed = detectClosedRooms(preview, options.levelId).filter(r => r.areaM2 >= 1.0);
    closed.forEach((room, idx) => {
      const pt = interiorPointOfPolygon(room.ring);
      addRoomTag(`Room ${idx + 1}`, pt[0], pt[1]);
    });
  }

  const roomCount = placedRooms.length;
  const roomNames = placedRooms.map(r => r.name);

  // Add perimeter slab matching traced building footprint.
  const footprint: Array<[number, number]> = [
    [0, 0],
    [widthMm, 0],
    [widthMm, depthMm],
    [0, depthMm],
  ];
  const slabIncluded = options.includeSlab !== false && widthMm >= 500 && depthMm >= 500;
  if (slabIncluded) {
    operations.push({
      kind: "slab",
      levelId: options.levelId,
      points: footprint,
      thicknessMm: 100,
      offsetMm: 0,
      name: "Ground floor slab (traced)",
      material: "Concrete 100 mm",
    });
  }

  // Add perimeter roof matching traced roof pitch.
  if (roofIncluded && roofPitchDeg !== null) {
    operations.push({
      kind: "roof",
      levelId: options.levelId,
      points: footprint,
      offsetMm: defaultWallHeight,
      eavesMm: 450,
      pitchDeg: roofPitchDeg,
      gableEdges: roofPitchDeg <= 10 ? [1, 2, 3] : [],
      name: roofPitchDeg <= 10 ? `Skillion roof (${roofPitchDeg}° traced)` : `Roof (${roofPitchDeg}° traced)`,
    });
  }

  return {
    operations,
    footprintMm: { widthMm, depthMm },
    wallCount: walls.length,
    doorCount,
    windowCount,
    roomCount,
    roomNames,
    slabIncluded,
    roofIncluded,
    roofPitchDeg,
    openingSchedule,
    skippedOpenings,
  };
}
