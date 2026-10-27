import { z } from "zod";
import type { Primitive } from "./drawing.ts";

/**
 * C-13: plot styles.
 *
 * A role names what a mark IS on the sheet (a cut wall, a hatch, a dimension), not what colour it happens to be, so a person's style
 * keeps working if the default palette ever changes. A style sets a pen colour and, for strokes, a line weight in millimetres ON PAPER:
 * the same 0.5 mm line prints 0.5 mm at 1:20 and at 1:100. A role with no style keeps the app's own colour and scale-derived weight.
 */
export const PLOT_ROLES = ["wall", "hatch", "opening", "swing", "dimension", "drawn", "grid", "section", "level", "text"] as const;
export type PlotRole = (typeof PLOT_ROLES)[number];

export const PLOT_ROLE_LABELS: Record<PlotRole, { name: string; covers: string }> = {
  wall: { name: "Cut outlines", covers: "walls, slabs and roofs in plan, section and elevation" },
  hatch: { name: "Hatching", covers: "material hatch lines inside cut walls" },
  opening: { name: "Doors and windows", covers: "jambs, door leaves, window panes" },
  swing: { name: "Door swings", covers: "the arc a door leaf sweeps" },
  dimension: { name: "Dimensions", covers: "dimension lines, extension lines and ticks" },
  drawn: { name: "Drawn lines, circles and arcs", covers: "lines, circles, arcs and table rules you drew" },
  grid: { name: "Grid", covers: "grid lines and their bubbles" },
  section: { name: "Section line", covers: "the section cut line" },
  level: { name: "Level lines", covers: "level and datum lines in sections and elevations" },
  text: { name: "Text", covers: "every label, tag and note (colour only; size follows the sheet scale)" },
};

export const MIN_PLOT_WEIGHT_MM = 0.05;
export const MAX_PLOT_WEIGHT_MM = 2;

const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "A plot colour is six hex digits such as #112233.");
const weightMm = z.number().finite().min(MIN_PLOT_WEIGHT_MM).max(MAX_PLOT_WEIGHT_MM);
const strokeStyle = z
  .object({ colour: colour.optional(), weightMm: weightMm.optional() })
  .strict()
  .refine((s) => s.colour !== undefined || s.weightMm !== undefined, "A plot style sets a colour, a line weight, or both.");
const textStyle = z.object({ colour }).strict();

export const plotStylesSchema = z
  .object({
    wall: strokeStyle.optional(),
    hatch: strokeStyle.optional(),
    opening: strokeStyle.optional(),
    swing: strokeStyle.optional(),
    dimension: strokeStyle.optional(),
    drawn: strokeStyle.optional(),
    grid: strokeStyle.optional(),
    section: strokeStyle.optional(),
    level: strokeStyle.optional(),
    text: textStyle.optional(),
  })
  .strict();
export type PlotStyles = z.infer<typeof plotStylesSchema>;

type Entry = { colour?: string; weightMm?: number };

/**
 * The single place a declared style reaches the marks. The sheet preview and the PDF both take their marks from here (through
 * `viewportBox`), so what a person sees on the paper preview is what the PDF is drawn from. `scale` is the viewport's drawing scale (the 50
 * of 1:50): a weight in paper millimetres becomes `weightMm x scale` drawing units, which is what the preview strokes with.
 *
 * Fills are material colours, not pen colours, so a style never changes them. Text takes the colour only: its size follows the sheet scale.
 */
export function applyPlotStyles(items: Primitive[], styles: PlotStyles | undefined, scale: number): Primitive[] {
  if (!styles) return items;
  return items.map((item) => {
    const style: Entry | undefined = item.role ? styles[item.role] : undefined;
    if (!style) return item;
    if (item.kind === "text") return style.colour ? { ...item, fill: style.colour } : item;
    const next: Primitive = { ...item };
    if (style.colour) next.stroke = style.colour;
    if (style.weightMm !== undefined) {
      next.weightMm = style.weightMm;
      next.width = style.weightMm * scale;
    }
    return next;
  });
}

/** One token per declared role, written into the PDF's keywords so a printed sheet can be checked against what was declared. */
export function describePlotStyles(styles: PlotStyles | undefined): string[] {
  if (!styles) return [];
  const out: string[] = [];
  for (const role of PLOT_ROLES) {
    const style: Entry | undefined = styles[role];
    if (!style) continue;
    out.push(`plotstyle:${role}:${style.colour ?? "default-colour"}${style.weightMm !== undefined ? `:${style.weightMm}mm` : ""}`);
  }
  return out;
}
