/**
 * The Python plan tracer refuses a sheet whose scale it cannot verify (HTTP 422), and the browser logs every refused request as a console
 * error. So the app only asks for a trace once the project has something to verify: a locked scale on some sheet, or a printed scale the
 * app has already detected. Until then it says what to do instead of asking and failing.
 */
export const SCALE_NEEDED_MESSAGE = "Set and verify the scale in Takeoff (Measure, Pick two points, Lock scale) to see the traced building. Nothing is guessed.";

export type ScaleBasis = { locked?: boolean; candidates?: readonly unknown[] };

/** What a locked Takeoff scale needs to be sent to the tracer: the sheet it belongs to and its size in millimetres per PDF point. */
export type LockedScaleCalibration = { sheet: number; locked: boolean; metresPerUnit: number; coordinateSpace?: string };
export type LockedTraceScale = { page: number; mmPerPt: number; value: string };

/**
 * The scales the person locked in Takeoff, as the tracer accepts them. Only a locked scale in source-page coordinates counts: there one unit is
 * one PDF point, so metres per unit times 1000 is millimetres per point. Unlocked, legacy or unusable scales are never sent.
 */
export function lockedTraceScales(calibrations: readonly LockedScaleCalibration[]): LockedTraceScale[] {
  const scales: LockedTraceScale[] = [];
  for (const calibration of calibrations) {
    if (!calibration.locked || calibration.coordinateSpace !== "source-page-v1") continue;
    const mmPerPt = calibration.metresPerUnit * 1000;
    if (!Number.isFinite(mmPerPt) || mmPerPt < 0.01 || mmPerPt > 5000) continue;
    const page = calibration.sheet + 1;
    if (!Number.isInteger(page) || page < 1 || page > 100 || scales.some((scale) => scale.page === page)) continue;
    scales.push({ page, mmPerPt, value: "locked in Takeoff" });
  }
  return scales;
}

export function planTraceScaleBasis(calibrations: readonly ScaleBasis[]): { ready: boolean; message: string | null } {
  const ready = calibrations.some((calibration) => calibration.locked === true || (calibration.candidates?.length ?? 0) > 0);
  return { ready, message: ready ? null : SCALE_NEEDED_MESSAGE };
}
