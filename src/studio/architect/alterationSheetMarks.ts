import { rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { arcPath, primitives, ringsPath, type Primitive, type View } from "./drawing.ts";
import type { ArchitectProject, Point } from "./model.ts";
import { applyPlotStyles } from "./plotStyles.ts";
import { drawingBounds } from "./sheets.ts";

/**
 * C-13: what a registered sheet of an alteration issue set draws on its page.
 *
 * The set used to draw only the straight lines of a sheet, at one weight and one grey, upside down, fitted to the page whatever scale the sheet registered, and no text, curve or filled outline at all, so an
 * elevation came out blank. A sheet now draws every mark the drawing makes (the marks the screen draws, through the same plot styles), the right way up, at the scale registered for it, centred in a frame.
 * Where the drawing does not fit the frame at that scale it is drawn at the smallest standard scale that does, and the sheet and the cover register say so.
 */
const MM = 72 / 25.4;

/** The scales a drawing is drawn at (the 100 of 1:100), smallest first. A registered scale the drawing does not fit moves up this list. */
export const STANDARD_SCALES: readonly number[] = [1, 2, 5, 10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 500, 1000, 2000, 5000];

/** "1:100" is 100 (spaces are allowed, and a decimal such as 1:12.5). A scale that is not a ratio of one to a positive number ("NTS", "2:1", "1:0") is null. */
export function registeredDenominator(text: string): number | null {
  const match = /^\s*1\s*:\s*(\d+(?:\.\d+)?)\s*$/.exec(text);
  const denominator = match ? Number(match[1]) : Number.NaN;
  return Number.isFinite(denominator) && denominator > 0 ? denominator : null;
}

export type ScaleFit = { denominator: number; fits: boolean };

/**
 * The scale a drawing is drawn at. `extentMm` is its size in design millimetres and `areaMm` the size of the frame in paper millimetres. A scale the drawing fits at (not over the frame in either direction) is kept, whether or not it is
 * a standard one; otherwise the smallest standard scale above it that fits, and if none does, the largest standard scale, flagged as not fitting. `from` is the registered scale, or null when there is none to read: the largest standard
 * scale that fits.
 */
export function fitSheetScale(extentMm: readonly [number, number], areaMm: readonly [number, number], from: number | null): ScaleFit {
  const fitsAt = (denominator: number) => extentMm[0] / denominator <= areaMm[0] && extentMm[1] / denominator <= areaMm[1];
  const start = from !== null && from > 0 ? from : 0;
  if (start > 0 && fitsAt(start)) return { denominator: start, fits: true };
  const next = STANDARD_SCALES.find((denominator) => denominator > start && fitsAt(denominator));
  if (next !== undefined) return { denominator: next, fits: true };
  return { denominator: Math.max(STANDARD_SCALES[STANDARD_SCALES.length - 1], start), fits: false };
}

/** A rectangle on a page, in points from its bottom left corner. */
export type SheetFrame = { x: number; y: number; width: number; height: number };

/** The inset between the frame and the drawing, in millimetres: text hangs a little outside the point it is centred on. */
const INSET_MM = 5;

/** The part of a landscape page a drawing may use: 15 mm side and top margins, and above the strip along the bottom edge (45 mm) that the title block stands in. */
export function sheetDrawingFrame(pageWidth: number, pageHeight: number): SheetFrame {
  return { x: 15 * MM, y: 45 * MM, width: pageWidth - 30 * MM, height: pageHeight - 60 * MM };
}

export type SheetScale = {
  /** The 100 of the 1:100 the sheet is drawn at. */
  denominator: number;
  /** The denominator the sheet registered, or null when its scale is not a ratio such as 1:100. */
  registered: number | null;
  registeredText: string;
  /** The sheet is not drawn at the scale it registered. */
  changed: boolean;
  /** The drawing fits the frame at `denominator`; false only for a drawing larger than the sheet at the smallest scale there is. */
  fits: boolean;
};
export type SheetPlan = { items: Primitive[]; /** The middle of the drawing's bounds, in design millimetres. */ centre: Point; scale: SheetScale };

/**
 * The marks of one sheet and the scale they are drawn at. A note is sized in design millimetres at the scale it is drawn at, so the marks are made again whenever the scale moves up; each pass moves it up at least one step, so this ends.
 */
export function planSheetMarks(model: ArchitectProject, sheet: { levelId: string; view: string; scale: string }, frame: SheetFrame): SheetPlan {
  const registered = registeredDenominator(sheet.scale);
  const area: [number, number] = [frame.width / MM - 2 * INSET_MM, frame.height / MM - 2 * INSET_MM];
  let denominator = registered ?? STANDARD_SCALES[0];
  for (;;) {
    const items = applyPlotStyles(primitives(model, sheet.levelId, sheet.view as View, denominator), model.plotStyles, denominator);
    const bounds = drawingBounds(items);
    const fit = fitSheetScale([bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1]], area, denominator);
    if (fit.denominator === denominator) {
      return {
        items,
        centre: [(bounds.min[0] + bounds.max[0]) / 2, (bounds.min[1] + bounds.max[1]) / 2],
        scale: { denominator, registered, registeredText: sheet.scale, changed: registered !== denominator, fits: fit.fits },
      };
    }
    denominator = fit.denominator;
  }
}

/** What a sheet says when it is not drawn at the scale registered for it, or when the drawing is larger than the sheet even at the scale it is drawn at; null when it is drawn at its registered scale and fits. */
export function scaleNote(scale: SheetScale): string | null {
  if (!scale.changed && scale.fits) return null;
  const was = !scale.changed ? "" : scale.registered === null ? `Registered scale "${scale.registeredText}" is not a ratio such as 1:100; ` : `Registered 1:${scale.registered} does not fit this sheet; `;
  const drawn = `drawn at 1:${scale.denominator}${scale.fits ? "" : " and still larger than the sheet"}.`;
  return was + (was ? drawn : drawn.charAt(0).toUpperCase() + drawn.slice(1));
}

/** The scale column of the cover register: the registered scale, and the scale drawn when that is another. */
export function scaleCell(scale: SheetScale | undefined, registeredText: string): string {
  return scale?.changed ? `${registeredText} (drawn 1:${scale.denominator})` : registeredText;
}

const colour = (hex = "#333333") => {
  const h = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.slice(1) : "333333";
  return rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
};

/**
 * Draws a sheet's marks on its page: the drawing's middle at the middle of the frame, design y running down the sheet (a mark with a larger y is lower on the page), 1 design millimetre as 1/denominator of a paper millimetre. A weight a plot style declares
 * is drawn exactly, in paper millimetres; any other stroke follows the scale within a legible band. Text is centred on its point and printed through `printable`, which makes any character the font lacks safe to draw.
 */
export function drawSheetMarks(page: PDFPage, plan: SheetPlan, ink: { font: PDFFont; printable: (text: string) => string; frame: SheetFrame }): void {
  const { font, printable, frame } = ink;
  const s = MM / plan.scale.denominator;
  const ox = frame.x + frame.width / 2 - plan.centre[0] * s;
  const oy = frame.y + frame.height / 2 + plan.centre[1] * s;
  const at = (point: Point) => ({ x: ox + point[0] * s, y: oy - point[1] * s });
  for (const item of plan.items) {
    const stroke = colour(item.stroke);
    const thickness = item.weightMm !== undefined ? item.weightMm * MM : Math.max(0.18, Math.min(0.9, (item.width ?? 10) * s));
    if (item.kind === "text") {
      const value = printable(item.text ?? "");
      if (!item.center || !value) continue;
      const size = item.paperMm !== undefined ? item.paperMm * MM : Math.max(5.5, (item.size ?? 150) * s);
      const where = at(item.center);
      page.drawText(value, { x: where.x - font.widthOfTextAtSize(value, size) / 2, y: where.y, size, font, color: colour(item.fill) });
    } else if (item.kind === "line") {
      const points = item.points ?? [];
      for (let i = 0; i + 1 < points.length; i++) page.drawLine({ start: at(points[i]), end: at(points[i + 1]), thickness, color: stroke, dashArray: item.dash ? [3, 2] : undefined });
    } else if (item.kind === "circle") {
      if (!item.center || item.radius === undefined) continue;
      const where = at(item.center);
      page.drawCircle({ x: where.x, y: where.y, size: item.radius * s, borderColor: stroke, borderWidth: thickness, color: item.fill ? colour(item.fill) : undefined });
    } else {
      const path = item.kind === "arc"
        ? (item.center && item.radius !== undefined && item.startAngle !== undefined && item.endAngle !== undefined ? arcPath(item) : "")
        : (item.rings?.length ? ringsPath(item.rings) : "");
      if (path) page.drawSvgPath(path, { x: ox, y: oy, scale: s, borderColor: stroke, borderWidth: thickness / s, color: item.fill ? colour(item.fill) : undefined });
    }
  }
}
