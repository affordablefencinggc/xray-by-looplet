/**
 * Takeoff > Measure used to show two cards above the plan while measuring was blocked: "Measurement paused" (the drawing lineage) and "Set
 * the scale to start measuring". They overlap, and together they pushed the plan down the page. This says the same things in one notice.
 */
export const SET_SCALE_STEPS = "In Calibration, enter a known distance, pick its two endpoints on the plan, then lock the scale (or apply the scale printed on the PDF). Run and Area will become available.";

/** K-13: what to do once the scale is locked, said where the measuring happens. */
export const MEASURE_STEPS = "Choose Run (or Area, Gate or Marker), click each point along it on the plan, then press Finish trace or Enter. Name what you are taking off in Takeoff items below.";
export const ASSIGN_STEPS = "In Takeoff items below, add an item for what you are taking off, then choose it in the Item column of each measurement.";
export const PRICE_NEXT = "Price it in Estimate > Costs & pricing: choose the item under Start from the takeoff and type your rate. The draft quote PDF is made there too.";

/** How far measuring has got: measurements on this drawing, and how many of them are assigned to a takeoff item. */
export type MeasureProgress = { measured: number; assigned: number };

export type MeasureNotice = { title: string; body: string; alert: boolean; review: boolean; /** True while the scale is unset: the notice then offers a way to the printed-scale card. */ needsScale: boolean };

/**
 * issue is the drawing-lineage message that pauses measuring, or null/empty when there is none; needsScale is true until the scale is locked.
 * With progress given, a locked sheet says the next stage: measure, then assign to a takeoff item, then price it in Estimate.
 * Returns null when there is nothing to say. A lineage problem is always an alert, and always offers the drawing register.
 */
export function measureNotice(issue: string | null | undefined, needsScale: boolean, progress?: MeasureProgress): MeasureNotice | null {
  const lineage = typeof issue === "string" && issue.trim() ? issue.trim() : null;
  if (lineage && needsScale) return { title: "Set the scale to start measuring", body: `${SET_SCALE_STEPS} Drawing lineage needs attention: ${lineage}`, alert: true, review: true, needsScale: true };
  if (lineage) return { title: "Measurement paused · drawing lineage needs attention", body: lineage, alert: true, review: true, needsScale: false };
  if (needsScale) return { title: "Set the scale to start measuring", body: SET_SCALE_STEPS, alert: false, review: false, needsScale: true };
  if (!progress) return null;
  if (progress.measured === 0) return { title: "Scale locked: measure", body: MEASURE_STEPS, alert: false, review: false, needsScale: false };
  if (progress.assigned < progress.measured) return { title: "Name it and assign it", body: ASSIGN_STEPS, alert: false, review: false, needsScale: false };
  return { title: "Measured. Next: price it", body: PRICE_NEXT, alert: false, review: false, needsScale: false };
}
