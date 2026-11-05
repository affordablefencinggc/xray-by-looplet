/**
 * R-09 on an authored design: how a measurement is written down. The report shows every length in metres to 0.1 mm (four decimals), the step the
 * design's own vertices are rounded to (designedScene.ts), so the figure on the screen is the figure the viewer holds. The accuracy it states is
 * the bound on the distance (Float32 mesh and 0.1 mm vertex rounding, designMeasurement.ts) plus half that display step, rounded UP, so a person
 * reading "8.7864 m, within 0.23 mm" is never further from the design than the statement says.
 */
export const DISPLAY_STEP_MM = 0.1;

/** A length in metres to 0.1 mm, e.g. "8.7864 m". A value that rounds to zero reads 0.0000, never -0.0000. */
export function formatMetres(value: number): string {
  return `${(Math.round(value * 1e4) / 1e4 + 0).toFixed(4)} m`;
}

/** The accuracy in millimetres the report states for a distance whose bound is `boundMm`: the bound plus half the display step, rounded up to 0.01 mm (0.1 mm from 1 mm up). */
export function statedAccuracyMm(boundMm: number): number {
  const exact = boundMm + DISPLAY_STEP_MM / 2, step = exact < 1 ? 0.01 : 0.1;
  return Math.ceil(exact / step - 1e-9) * step;
}

export function formatAccuracyMm(boundMm: number): string {
  const stated = statedAccuracyMm(boundMm);
  return stated < 1 ? stated.toFixed(2) : stated.toFixed(1);
}
