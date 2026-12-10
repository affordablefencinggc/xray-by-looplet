import type { z } from "zod";
import { emptyProject, newWall, pointInPolygon, type Point } from "../architect/model.ts";
import { rooms as detectClosedRooms } from "../architect/geometry.ts";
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
  widthMm: number;
  heightMm: number;
  sillMm: number;
  wallRef: string;
  label: string;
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
  /^(?:(?:MASTER|MAIN|GUEST|FRONT|REAR|UPPER|LOWER|OPEN|OUTDOOR)\s+)?(?:BED(?:ROOM)?|LIVING|DINING|KITCHEN|LOUNGE|FAMILY|MEDIA|RUMPUS|THEATRE|THEATER|STUDY|OFFICE|LIBRARY|DEN|SUNROOM|CONSERVATORY|FOYER|ENTRY|ENTRANCE|HALL(?:WAY)?|CORRIDOR|PASSAGE|GALLERY|LANDING|STAIR(?:S|WELL)?|LOBBY|MUDROOM|LAUNDRY|UTILITY|PANTRY|BUTLER'?S\s+PANTRY|SCULLERY|CELLAR|BATH(?:ROOM)?|ENSUITE|EN-SUITE|POWDER|TOILET|SHOWER|SPA|SAUNA|WIR|WALK[- ]?IN\s+(?:ROBE|CLOSET|PANTRY)|DRESSING|CLOSET|STORE|STORAGE|LINEN|GARAGE|CARPORT|WORKSHOP|PLANT|GYM|ALFRESCO|PATIO|VERANDAH|VERANDA|PORCH|BALCONY|TERRACE|DECK|COURTYARD|VOID|ATRIUM|RECEPTION|BOARDROOM|MEETING|CLASSROOM|CLINIC|WAREHOUSE|OPEN\s+PLAN|LIVING\s*[/&]\s*DINING|KITCHEN\s*[/&]\s*DINING|KITCHEN\s*[/&]\s*LIVING)(?:\s+(?:ROOM|AREA|SPACE|NOOK))?(?:\s*0?\d{1,2}[A-Z]?)?$/i;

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

      const gapBridgedByOpening = (a1: number, b0: number): boolean => {
        if (b0 - a1 <= 240) return true;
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
          if (prev && gapBridgedByOpening(prev.t1, seg.t0)) {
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

  // Snap wall endpoints outward to perpendicular walls (within 220 mm) so corners and T-junctions close cleanly.
  const hMerged = mergedSegments.filter(s => s.horizontal);
  const vMerged = mergedSegments.filter(s => !s.horizontal);
  const snapEndpoints = (targets: WallSegmentPlan[], perps: WallSegmentPlan[], axisMax: number) => {
    for (const s of targets) {
      const isPerim = s.coord <= 150 || Math.abs((s.horizontal ? depthMm : widthMm) - s.coord) <= 150;
      const snapTol = isPerim ? 450 : 220;
      let bestStart = s.t0;
      let bestStartGap = Infinity;
      let bestEnd = s.t1;
      let bestEndGap = Infinity;
      for (const p of perps) {
        if (s.coord < p.t0 - 220 || s.coord > p.t1 + 220) continue;
        if (p.coord < s.t0 && s.t0 - p.coord <= snapTol && s.t0 - p.coord < bestStartGap) {
          bestStartGap = s.t0 - p.coord;
          bestStart = p.coord;
        }
        if (p.coord > s.t1 && p.coord - s.t1 <= snapTol && p.coord - s.t1 < bestEndGap) {
          bestEndGap = p.coord - s.t1;
          bestEnd = p.coord;
        }
      }
      s.t0 = Math.max(0, Math.min(axisMax, bestStart));
      s.t1 = Math.max(0, Math.min(axisMax, bestEnd));
    }
  };
  snapEndpoints(hMerged, vMerged, widthMm);
  snapEndpoints(vMerged, hMerged, depthMm);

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
    if (op.kind === "door") {
      doorSeq += 1;
      const sourceTag = op.sourceTag ?? `D${String(doorSeq).padStart(2, "0")}`;
      const tag = uniqueTag(sourceTag, usedTags);
      const heightMm = Math.max(Math.min(1800, maxWallH), Math.min(maxWallH, op.heightMm || 2040));
      operations.push({
        kind: "door",
        wallRef: bestWall.ref,
        offsetMm,
        widthMm: clampedWidth,
        heightMm,
        tag,
        hinge: "left",
        swing: "in",
      });
      doorCount += 1;
      openingSchedule.push({
        tag,
        sourceTag,
        kind: "door",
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
      operations.push({
        kind: "window",
        wallRef: bestWall.ref,
        offsetMm,
        widthMm: clampedWidth,
        heightMm,
        sillMm,
        tag,
        hinge: "left",
        swing: "out",
      });
      windowCount += 1;
      openingSchedule.push({
        tag,
        sourceTag,
        kind: "window",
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
      wall.layers[0]!.thickness = w.thicknessMm;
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
  const roofIncluded = options.includeRoof !== false && widthMm >= 500 && depthMm >= 500;
  const roofPitchDeg = roofIncluded ? detectRoofPitchDeg(scene) : null;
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
