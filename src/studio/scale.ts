/**
 * Measurement-scale rules for markups.
 *
 * A markup stores its points in drawing units and a derived `value`. The value
 * is only ever as good as the scale it was computed with, so it is always
 * re-derived from the points when a sheet's scale changes — never left stale.
 */
import type { ViewMap } from "./viewMap.ts";
import type { Markup } from "./store";

type Point = { x: number; y: number };

export const MIN_SCALE_M = 0.001;

function segmentLength(a: Point, b: Point) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function polylineLength(points: Point[]) {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += segmentLength(points[i - 1], points[i]);
  return total;
}

function polygonArea(points: Point[]) {
  let twice = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    twice += points[i].x * points[j].y - points[j].x * points[i].y;
  }
  return Math.abs(twice) / 2;
}

/** Real-world value of a markup's geometry at `scaleM` metres per drawing unit. */
export function markupValue(kind: Markup["kind"], points: Point[], scaleM: number): number {
  switch (kind) {
    case "count":
      return 1;
    case "area":
      return polygonArea(points) * scaleM * scaleM;
    case "length":
    case "sketch":
      return polylineLength(points) * scaleM;
  }
}

/** Re-derive every measured markup on `sheet` from its points at `scaleM`. */
export function rescaleSheetMarkups(markups: Markup[], sheet: number, scaleM: number): Markup[] {
  return markups.map((m) =>
    m.sheet === sheet && m.kind !== "count"
      ? { ...m, value: markupValue(m.kind, m.points, scaleM) }
      : m,
  );
}

/** Scale in force for a sheet, or null when the user has not set one. */
export function sheetScale(scaleBySheet: Record<number, number>, sheet: number): number | null {
  const value = scaleBySheet[sheet];
  return Number.isFinite(value) && value >= MIN_SCALE_M ? value : null;
}

/** Zero-based sheets that hold measured (non-count) markups but have no scale set. */
export function sheetsMissingScale(markups: Markup[], scaleBySheet: Record<number, number>): number[] {
  const missing = new Set<number>();
  for (const m of markups) {
    if (m.kind !== "count" && sheetScale(scaleBySheet, m.sheet) === null) missing.add(m.sheet);
  }
  return [...missing].sort((a, b) => a - b);
}

export type EngineScale = {
  /** Metres per PDF point (the unit the source viewer measures in). */
  scaleM: number;
  /** Ratio text the engine found, e.g. "1:100". */
  label: string;
  methods: string[];
  /** Plain-language basis, shown to the user when it is weaker than a verified vote. */
  note?: string;
};

/**
 * The engine's verified scale vote for a page. Returns null when the engine
 * found nothing, or rests only on the weak paper-size prior — that is a guess,
 * not evidence, so it is never offered as a scale.
 */
export function engineScaleForSheet(
  takeoff: unknown,
  sheet: number,
  viewMap: ViewMap | null = null,
): EngineScale | null {
  // A CAD sheet was drawn by the converter at a known ratio from the file's own
  // unit, so its scale is exact — as exact as that unit.
  const viewPage = viewMap?.pages.find((p) => p.n === sheet + 1);
  if (viewPage && viewPage.mmPerPt !== null) {
    const scaleM = viewPage.mmPerPt / 1000;
    if (scaleM >= MIN_SCALE_M) {
      return {
        scaleM,
        label: viewPage.ratio ?? "",
        methods: ["cad-units"],
        note: viewPage.unitVerified
          ? `Drawn from the file's units (${viewPage.unit}), confirmed by ${viewPage.unitBasis}.`
          : `Drawn from the file's declared units (${viewPage.unit}) — ${viewPage.unitBasis || "header only"}, not corroborated by the geometry. Check one known dimension.`,
      };
    }
  }
  const pages = (takeoff as { document?: { pages?: unknown } } | null)?.document?.pages;
  if (!Array.isArray(pages)) return null;
  const page = pages.find((p) => (p as { n?: number })?.n === sheet + 1) as
    | { scale?: { value?: unknown; mmPerPt?: unknown; methods?: unknown; verified?: unknown } }
    | undefined;
  const scale = page?.scale;
  if (!scale || scale.verified !== true) return null;
  const mmPerPt = Number(scale.mmPerPt);
  if (!Number.isFinite(mmPerPt) || mmPerPt <= 0) return null;
  const scaleM = mmPerPt / 1000;
  // Below the supported range setScale would clamp it, silently changing the number.
  if (scaleM < MIN_SCALE_M) return null;
  return {
    scaleM,
    label: typeof scale.value === "string" ? scale.value : "",
    methods: Array.isArray(scale.methods) ? scale.methods.map(String) : [],
  };
}
