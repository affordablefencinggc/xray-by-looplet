/**
 * "Show on the plan": a picked object in the automatic plan trace carries the source page and the region of that page (in page points) it was traced from.
 * The region is untrusted until it is checked here: a page number outside the supported range, a region that is not four finite numbers, or one with no
 * area gives nothing, and the person is not offered a highlight that would point at the wrong place.
 */
export type PlanRegion = readonly [number, number, number, number];
export type PlanHighlight = { page: number; region: PlanRegion; label: string };

const MAX_PAGES = 2000;

export function planHighlightFor(attributes: Record<string, unknown> | undefined, label: string): PlanHighlight | null {
  if (!attributes) return null;
  const page = attributes.page, region = attributes.region;
  if (typeof page !== "number" || !Number.isInteger(page) || page < 1 || page > MAX_PAGES) return null;
  if (!Array.isArray(region) || region.length !== 4 || !region.every((value) => typeof value === "number" && Number.isFinite(value))) return null;
  const [x0, y0, x1, y1] = region as number[];
  if (x1 <= x0 || y1 <= y0) return null;
  return { page, region: [x0!, y0!, x1!, y1!], label: label.slice(0, 160) };
}

/** The rectangle to draw on a page of this size: inside the page, and never so small it cannot be seen. */
export function planHighlightRect(region: PlanRegion, pageWidth: number, pageHeight: number, minimum = 8): { x: number; y: number; width: number; height: number } | null {
  if (![pageWidth, pageHeight].every((value) => Number.isFinite(value) && value > 0)) return null;
  const clamp = (value: number, high: number) => Math.min(high, Math.max(0, value));
  let x0 = clamp(region[0], pageWidth), y0 = clamp(region[1], pageHeight), x1 = clamp(region[2], pageWidth), y1 = clamp(region[3], pageHeight);
  if (x1 <= x0 || y1 <= y0) return null;
  if (x1 - x0 < minimum) { const mid = (x0 + x1) / 2; x0 = clamp(mid - minimum / 2, pageWidth); x1 = clamp(mid + minimum / 2, pageWidth); }
  if (y1 - y0 < minimum) { const mid = (y0 + y1) / 2; y0 = clamp(mid - minimum / 2, pageHeight); y1 = clamp(mid + minimum / 2, pageHeight); }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
