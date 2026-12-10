/**
 * The app asks the Python plan tracer once for every PDF, because the engine can verify a printed scale that the app has not detected
 * itself. When no page has a scale (none verified by the engine, none locked in Takeoff) the tracer's refusal comes back as an ordinary
 * "needs a scale" answer, not an HTTP error, so nothing is logged as a console error. The app then says what to do instead.
 */
export const SCALE_NEEDED_MESSAGE = "Set and verify the scale in Takeoff (Measure, Pick two points, Lock scale) to see the traced building. Nothing is guessed.";

/** What a locked Takeoff scale needs to be sent to the tracer: the sheet it belongs to and its size in millimetres per PDF point. */
export type LockedScaleCalibration = { sheet: number; locked: boolean; metresPerUnit: number; coordinateSpace?: string; axisScales?: { x: number; y: number } };
export type LockedTraceScale = { page: number; mmPerPt: number; value: string };

/** T-02: why a sheet locked with separate scales across and down is not given to the automatic plan trace. */
export const STRETCHED_SHEET_TRACE_NOTE = "This sheet has separate scales across and down (a stretched scan). The automatic plan trace takes one scale, so it is not given this sheet's scale; measure it in Takeoff, where both scales are used.";

/**
 * The scales the person locked in Takeoff, as the tracer accepts them. Only a locked scale in source-page coordinates counts: there one unit is
 * one PDF point, so metres per unit times 1000 is millimetres per point. Unlocked, legacy or unusable scales are never sent.
 */
export function lockedTraceScales(calibrations: readonly LockedScaleCalibration[]): LockedTraceScale[] {
  const scales: LockedTraceScale[] = [];
  for (const calibration of calibrations) {
    if (!calibration.locked || calibration.coordinateSpace !== "source-page-v1") continue;
    // A stretched sheet has no one scale to send; the calibration panel says so (STRETCHED_SHEET_TRACE_NOTE).
    if (calibration.axisScales) continue;
    const mmPerPt = calibration.metresPerUnit * 1000;
    if (!Number.isFinite(mmPerPt) || mmPerPt < 0.01 || mmPerPt > 5000) continue;
    const page = calibration.sheet + 1;
    if (!Number.isInteger(page) || page < 1 || page > 2000 || scales.some((scale) => scale.page === page)) continue;
    scales.push({ page, mmPerPt, value: "locked in Takeoff" });
  }
  return scales;
}

/**
 * The status line under the model controls when there is no model. Locking the scale is only advice when the tracer said it needs one,
 * and the 2D source lines are only promised when the sheet really has some.
 */
export function noModelStatusLine(traceError: string | null, outlineHasPaths = true): string {
  if (traceError === SCALE_NEEDED_MESSAGE) return "No automatic 3D plan model is available yet.";
  return outlineHasPaths
    ? "No automatic 3D plan model is available yet. The reason is shown below; the 2D source lines remain available."
    : "No automatic 3D plan model is available yet. The reason is shown below.";
}
