import type { SourceBuilding } from "./sourceBuilding.ts";
import { planHighlightFor, type PlanHighlight, type PlanRegion } from "./planTraceHighlight.ts";

/**
 * Each opening a tag on the sheet sized, as the automatic 3D view lists it and marks it on the plan: the tag as the sheet prints it, what it states and how its code was
 * read, what the trace measured and how the opening is drawn. Ruffles page 20 tags its window "12-30asw" and its two roller doors "30-30roller door"; the trace read them
 * (the openings note counted them) but the view never showed which tag sat at which opening, nor the tag itself.
 */
export type OpeningTagRow = {
  /** The opening's object id in the scene. */
  id: string;
  kind: "door" | "window";
  /** The tag as the sheet prints it (shorthand read from turned text comes back without its spaces: "30-30rollerdoor"). */
  tag: string;
  /** What the tag states, and how its code was read. */
  stated: string;
  /** What the trace measured and how the opening is drawn. */
  drawn: string;
  page: number;
  /** The opening on its sheet, and the printed tag's own box, in page points from the top-left corner (the 2D outline's own frame). */
  opening: PlanRegion;
  printedAt: PlanRegion | null;
};

const mm = (value: number) => `${Math.round(value)} mm`;

function statedText(info: NonNullable<SourceBuilding["objects"][number]["opening"]>, kind: "door" | "window"): string {
  const what = kind === "door" ? "a door" : "a window";
  const heighted = info.statedHeightMm !== undefined;
  const size = heighted
    ? `${mm(info.statedWidthMm ?? 0)} wide and ${mm(info.statedHeightMm!)} high`
    : `${mm(info.statedWidthMm ?? 0)} wide`;
  if (info.tagForm === "schedule")
    return `${what}: the sheet's opening schedule lists this mark as ${size}${heighted ? "" : ", with no height"}.`;
  const stated = `${what}, ${size} as stated${heighted ? "" : ", no height stated"}`;
  if (info.tagForm === "shorthand")
    return `${stated} (the sheet's shorthand: ${heighted ? "height and width in decimetres" : "a width in millimetres"}, then a code)` +
      (info.tagCode && info.tagType ? `; its code ${info.tagCode} usually means a ${info.tagType}, and the sheet prints no legend.` : ".");
  return `${stated}${info.tagCode ? ` (code ${info.tagCode})` : ""}.`;
}

function drawnText(info: NonNullable<SourceBuilding["objects"][number]["opening"]>, kind: "door" | "window", wallHeightM: number | undefined): string {
  const measured = `The opening measures ${mm(info.widthMm)}.`;
  if (kind === "window")
    return info.sillMm > 0
      ? `${measured} Drawn with its head at ${mm(info.headMm)} and its sill at ${mm(info.sillMm)}.`
      : `${measured} Drawn from the floor to its head at ${mm(info.headMm)}.`;
  // A garage or shed door can be taller than the walls the model assumes; the model then draws it under their top, and says so.
  if (info.statedHeightMm !== undefined && info.statedHeightMm - info.headMm > 0.5)
    return `${measured} Drawn ${mm(info.headMm)} high: the stated ${mm(info.statedHeightMm)} is taller than the walls, which are drawn ${wallHeightM !== undefined ? mm(wallHeightM * 1000) : "lower"} high (an assumption, not read from the sheet).`;
  return `${measured} Drawn ${mm(info.headMm)} high${info.statedHeightMm === undefined ? "; the tag states no height" : ""}.`;
}

/** The rows for a traced scene, in the scene's opening order. An opening no tag sized, or one a tag left unclassified, is not listed. */
export function openingTagRows(scene: SourceBuilding): OpeningTagRow[] {
  const wallHeightM = scene.summary.wallHeightM;
  return scene.objects.flatMap((object) => {
    const info = object.opening;
    if (object.category !== "opening" || !info || info.source !== "tag" || !info.tag || info.kind === "unclassified") return [];
    const kind = info.kind;
    const reference = object.sourceRefs[0]!;
    const printed = object.sourceRefs.slice(1).find((ref) => ref.dimension && ref.page === reference.page) ?? null;
    return [{
      id: object.id, kind, tag: info.tag, stated: statedText(info, kind), drawn: drawnText(info, kind, wallHeightM),
      page: reference.page, opening: reference.region, printedAt: printed ? printed.region : null,
    }];
  });
}

/** The highlight "Show on plan" draws for a row, checked like any other (planTraceHighlight.ts). */
export function openingTagHighlight(row: OpeningTagRow): PlanHighlight | null {
  return planHighlightFor({ page: row.page, region: [...row.opening] }, `the opening tagged "${row.tag}"`);
}

/**
 * Where the 2D outline writes a row's tag and the line it draws to its opening, in page points from the top-left corner. The tag goes on the side of the opening where the
 * sheet prints it (above it when the sheet's own box is unknown), clear of the opening, so the opening and its highlight never cover it: above or below a gap in a horizontal
 * wall, left or right of a gap in a vertical one (`anchor` "end" when it ends at the opening). The line runs from the tag's baseline to the opening's centre. `size` is the
 * text size in page points, large enough to read when the outline is zoomed in.
 */
export function openingTagLabel(row: OpeningTagRow, pageWidthPt: number): { x: number; y: number; size: number; anchor: "start" | "end"; line: [number, number, number, number] } {
  const size = Math.max(7, Math.min(16, pageWidthPt / 80)), gap = size * 0.3;
  const [ox0, oy0, ox1, oy1] = row.opening;
  const centre: [number, number] = [(ox0 + ox1) / 2, (oy0 + oy1) / 2];
  const box = row.printedAt ?? [ox0, oy0 - size, ox1, oy0];
  const boxCentre = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  if (ox1 - ox0 >= oy1 - oy0) {
    // A gap in a horizontal wall: the tag above it or below it, starting where the sheet prints it; the line leaves the tag's edge nearest the opening.
    const above = boxCentre[1]! <= centre[1], x = box[0], width = row.tag.length * size * 0.6;
    const y = above ? Math.min(box[1], oy0) - gap : Math.max(box[3], oy1) + gap + size;
    return { x, y, size, anchor: "start", line: [Math.min(Math.max(centre[0], x), x + width), above ? y + gap * 0.5 : y - size, centre[0], centre[1]] };
  }
  // A gap in a vertical wall: the tag to its right or to its left, level with where the sheet prints it.
  const right = boxCentre[0]! >= centre[0];
  const x = right ? Math.max(box[0], ox1) + gap : Math.min(box[2], ox0) - gap, y = boxCentre[1]! + size * 0.35;
  return { x, y, size, anchor: right ? "start" : "end", line: [x, y - size * 0.35, centre[0], centre[1]] };
}
