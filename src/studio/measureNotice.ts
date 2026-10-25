/**
 * Takeoff > Measure used to show two cards above the plan while measuring was blocked: "Measurement paused" (the drawing lineage) and "Set
 * the scale to start measuring". They overlap, and together they pushed the plan down the page. This says the same things in one notice.
 */
export const SET_SCALE_STEPS = "In Calibration, enter a known distance, pick its two endpoints on the plan, then lock the scale (or apply the scale printed on the PDF). Run and Area will become available.";

export type MeasureNotice = { title: string; body: string; alert: boolean; review: boolean; /** True while the scale is unset: the notice then offers a way to the printed-scale card. */ needsScale: boolean };

/**
 * issue is the drawing-lineage message that pauses measuring, or null/empty when there is none; needsScale is true until the scale is locked.
 * Returns null when there is nothing to say. A lineage problem is always an alert, and always offers the drawing register.
 */
export function measureNotice(issue: string | null | undefined, needsScale: boolean): MeasureNotice | null {
  const lineage = typeof issue === "string" && issue.trim() ? issue.trim() : null;
  if (lineage && needsScale) return { title: "Set the scale to start measuring", body: `${SET_SCALE_STEPS} Drawing lineage needs attention: ${lineage}`, alert: true, review: true, needsScale: true };
  if (lineage) return { title: "Measurement paused · drawing lineage needs attention", body: lineage, alert: true, review: true, needsScale: false };
  if (needsScale) return { title: "Set the scale to start measuring", body: SET_SCALE_STEPS, alert: false, review: false, needsScale: true };
  return null;
}
