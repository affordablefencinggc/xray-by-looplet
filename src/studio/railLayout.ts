export const RAIL_WIDTHS_CHANGED_EVENT = "xray:rail-widths-changed";
export const CLOSE_SETTINGS_EVENT = "xray:close-settings";
export const RAIL_LAYOUT_KEY = "xray.rail-layout.v1";
export const DEFAULT_RAILS = { left: 260, right: 400 };
export type RailWidths = typeof DEFAULT_RAILS;
export function railWidth(
  side: keyof RailWidths,
  value: number,
  viewport: number,
  other: number,
): number {
  const min = side === "left" ? 200 : 320,
    max = side === "left" ? 440 : 1000;
  return Math.round(
    Math.max(
      min,
      Math.min(
        max,
        Number.isFinite(value) ? value : DEFAULT_RAILS[side],
        Math.max(min, viewport - other - 420),
      ),
    ),
  );
}
export function readRailWidths(raw: string | null): RailWidths {
  try {
    const v = JSON.parse(raw ?? "null");
    if (!v || !Number.isFinite(v.left) || !Number.isFinite(v.right)) return { ...DEFAULT_RAILS };
    return {
      left: railWidth("left", v.left, 2000, 0),
      right: railWidth("right", v.right, 2000, 0),
    };
  } catch {
    return { ...DEFAULT_RAILS };
  }
}
/**
 * The widths to draw at this viewport. Saved widths come from whatever monitor they were set on: a layout saved at 1920 px (left 440,
 * right 600) would leave a 240 px centre at 1280 px, too narrow to draw or read in. The saved values are kept as they are; this only
 * narrows what is drawn so the centre keeps its 560 px (the width the plan toolbar needs), the right rail giving way first and then the left, never below their minimums.
 */
export const MIN_CENTRE = 560;
export function fitRails(widths: RailWidths, viewport: number): RailWidths {
  const available = viewport - MIN_CENTRE;
  if (!Number.isFinite(available) || widths.left + widths.right <= available) return widths;
  const right = Math.max(320, Math.min(widths.right, available - widths.left));
  const left = Math.max(200, Math.min(widths.left, available - right));
  return { left: Math.round(left), right: Math.round(right) };
}
