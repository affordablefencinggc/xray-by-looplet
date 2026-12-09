import type { z } from "zod";
import type { SourceBuilding } from "../sourceBuilding.ts";
import type { architectOperationSchema } from "./architectBridge.ts";

type SourceBuildingObject = SourceBuilding["objects"][number];

export type ArchitectOperation = z.infer<typeof architectOperationSchema>;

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

interface ExtractedWall {
  ref: string;
  name: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  lengthMm: number;
  heightMm: number;
  thicknessMm: number;
  horizontal: boolean;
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

function parseOpeningTag(obj: SourceBuildingObject, fallbackPrefix: "D" | "W", seq: number): string {
  const hay = `${obj.label} ${obj.id} ${obj.sourceRefs.map(r => r.note).join(" ")}`;
  const match = hay.match(/\b([DW]\d{1,3}[A-Z]?)\b/i);
  if (match) return match[1]!.toUpperCase();
  return `${fallbackPrefix}${String(seq).padStart(2, "0")}`;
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

/**
 * Deterministically converts a traced `SourceBuilding` (from Python `/api/plan-trace`)
 * into validated `draw_architect_elements` operations (walls, hosted doors/windows,
 * rooms, perimeter slab, and roof) ready to save into the active Architectural Design.
 */
export function planTraceToArchitectOperations(
  scene: SourceBuilding,
  options: PlanTraceToDesignOptions,
): PlanTraceToDesignResult {
  const wallObjects = scene.objects.filter(o => o.category === "wall");
  const openingObjects = scene.objects.filter(o => o.category === "door" || o.category === "window" || o.category === "opening");
  const roomObjects = scene.objects.filter(o => o.category === "room");

  // Compute plan origin from traced walls (falling back to scene bounds) so footprint sits cleanly at [0, 0]..[W, D].
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  const wallBoxes: Array<{ obj: SourceBuildingObject; box: Box3M }> = [];
  for (const obj of wallObjects) {
    const box = objectBoundsM(obj);
    if (!box) continue;
    wallBoxes.push({ obj, box });
    if (box.x0 < minX) minX = box.x0;
    if (box.z0 < minZ) minZ = box.z0;
    if (box.x1 > maxX) maxX = box.x1;
    if (box.z1 > maxZ) maxZ = box.z1;
  }
  if (!Number.isFinite(minX)) {
    minX = scene.bounds.min[0];
    minZ = scene.bounds.min[2];
    maxX = scene.bounds.max[0];
    maxZ = scene.bounds.max[2];
  }

  const widthMm = Math.max(100, Math.round((maxX - minX) * 1000));
  const depthMm = Math.max(100, Math.round((maxZ - minZ) * 1000));
  const toX = (m: number) => Math.round((m - minX) * 1000);
  const toY = (m: number) => Math.round((m - minZ) * 1000);

  const walls: ExtractedWall[] = [];
  const operations: ArchitectOperation[] = [];
  const defaultWallHeight = options.wallHeightMm ?? 2700;

  let wallSeq = 0;
  for (const { obj, box } of wallBoxes) {
    const dxMm = Math.round((box.x1 - box.x0) * 1000);
    const dzMm = Math.round((box.z1 - box.z0) * 1000);
    const lenMm = Math.max(dxMm, dzMm);
    if (lenMm < 120) continue;

    const horizontal = dxMm >= dzMm;
    const rawThick = Math.min(dxMm, dzMm);
    const thicknessMm = Math.max(
      70,
      Math.min(600, options.wallThicknessMm ?? (rawThick >= 60 && rawThick <= 500 ? rawThick : 90)),
    );
    const dyMm = Math.round((box.y1 - box.y0) * 1000);
    const heightMm = options.wallHeightMm ?? (dyMm >= 1800 && dyMm <= 6000 ? dyMm : defaultWallHeight);

    const ax = horizontal ? toX(box.x0) : toX((box.x0 + box.x1) / 2);
    const ay = horizontal ? toY((box.z0 + box.z1) / 2) : toY(box.z0);
    const bx = horizontal ? toX(box.x1) : toX((box.x0 + box.x1) / 2);
    const by = horizontal ? toY((box.z0 + box.z1) / 2) : toY(box.z1);

    const actualLen = Math.hypot(bx - ax, by - ay);
    if (actualLen < 120) continue;

    wallSeq += 1;
    const ref = `trace-wall-${wallSeq}`;
    const cleanLabel = (obj.label || "").trim();
    const wallName = cleanLabel && cleanLabel.length <= 100 ? `${cleanLabel} (${wallSeq})` : `Wall ${wallSeq}`;

    walls.push({
      ref,
      name: wallName,
      ax,
      ay,
      bx,
      by,
      lengthMm: actualLen,
      heightMm,
      thicknessMm,
      horizontal,
    });
    operations.push({
      kind: "wall",
      ref,
      levelId: options.levelId,
      a: [ax, ay],
      b: [bx, by],
      heightMm,
      thicknessMm,
      name: wallName,
    });
  }

  // Host traced doors and windows onto their closest compatible wall.
  const usedTags = new Set<string>(options.existingTags ?? []);
  const openingSchedule: PlanTraceOpeningScheduleRow[] = [];
  let doorCount = 0;
  let windowCount = 0;
  let skippedOpenings = 0;

  let doorSeq = 0;
  let winSeq = 0;
  for (const obj of openingObjects) {
    const box = objectBoundsM(obj);
    if (!box || walls.length === 0) {
      skippedOpenings += 1;
      continue;
    }
    const cx = toX((box.x0 + box.x1) / 2);
    const cy = toY((box.z0 + box.z1) / 2);
    const spanX = Math.round((box.x1 - box.x0) * 1000);
    const spanZ = Math.round((box.z1 - box.z0) * 1000);
    const rawWidthMm = Math.max(spanX, spanZ);
    const rawHeightMm = Math.round((box.y1 - box.y0) * 1000);
    const rawSillMm = Math.max(0, Math.round(box.y0 * 1000));

    const kind: "door" | "window" =
      obj.category === "door"
        ? "door"
        : obj.category === "window"
          ? "window"
          : /\bD\d+|door\b/i.test(`${obj.label} ${obj.id}`) || rawSillMm < 150
            ? "door"
            : "window";

    const opHorizontal = spanX >= spanZ;

    // Pick the best host wall by perpendicular distance + along-wall projection.
    let bestWall: ExtractedWall | null = null;
    let bestScore = Infinity;
    let bestOffset = 0;

    for (const wall of walls) {
      if (wall.lengthMm < 260) continue;
      const vx = wall.bx - wall.ax;
      const vy = wall.by - wall.ay;
      const lenSq = vx * vx + vy * vy;
      if (lenSq <= 0) continue;
      const tRaw = ((cx - wall.ax) * vx + (cy - wall.ay) * vy) / lenSq;
      const tClamped = Math.max(0, Math.min(1, tRaw));
      const projX = wall.ax + tClamped * vx;
      const projY = wall.ay + tClamped * vy;
      const dist = Math.hypot(cx - projX, cy - projY);
      const orientPenalty = wall.horizontal === opHorizontal ? 0 : 180;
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

    const margin = 40;
    const maxAllowedWidth = Math.max(200, Math.floor(bestWall.lengthMm - margin * 2));
    const clampedWidth = Math.max(200, Math.min(maxAllowedWidth, rawWidthMm || (kind === "door" ? 820 : 1200)));
    const halfW = clampedWidth / 2;
    const offsetMm = Math.round(Math.max(margin + halfW, Math.min(bestWall.lengthMm - margin - halfW, bestOffset)));

    const maxWallH = Math.max(600, bestWall.heightMm - 60);
    if (kind === "door") {
      doorSeq += 1;
      const sourceTag = parseOpeningTag(obj, "D", doorSeq);
      const tag = uniqueTag(sourceTag, usedTags);
      const heightMm = Math.max(1800, Math.min(maxWallH, rawHeightMm || 2040));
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
        label: obj.label,
      });
    } else {
      winSeq += 1;
      const sourceTag = parseOpeningTag(obj, "W", winSeq);
      const tag = uniqueTag(sourceTag, usedTags);
      let sillMm = Math.max(0, Math.min(maxWallH - 400, rawSillMm || 900));
      let heightMm = Math.max(300, Math.min(maxWallH - sillMm, rawHeightMm || 1200));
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
        label: obj.label,
      });
    }
  }

  // Add room tags from traced rooms.
  let roomCount = 0;
  for (const obj of roomObjects) {
    const box = objectBoundsM(obj);
    const label = obj.label.trim();
    if (!box || !label) continue;
    operations.push({
      kind: "room",
      levelId: options.levelId,
      point: [toX((box.x0 + box.x1) / 2), toY((box.z0 + box.z1) / 2)],
      name: label.slice(0, 100),
    });
    roomCount += 1;
  }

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
    slabIncluded,
    roofIncluded,
    roofPitchDeg,
    openingSchedule,
    skippedOpenings,
  };
}
