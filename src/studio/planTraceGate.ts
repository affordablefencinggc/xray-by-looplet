/**
 * The Python plan tracer refuses a sheet whose scale it cannot verify (HTTP 422), and the browser logs every refused request as a console
 * error. So the app only asks for a trace once the project has something to verify: a locked scale on some sheet, or a printed scale the
 * app has already detected. Until then it says what to do instead of asking and failing.
 */
export const SCALE_NEEDED_MESSAGE = "Set and verify the scale in Takeoff (Measure, Pick two points, Lock scale) to see the traced building. Nothing is guessed.";

export type ScaleBasis = { locked?: boolean; candidates?: readonly unknown[] };

export function planTraceScaleBasis(calibrations: readonly ScaleBasis[]): { ready: boolean; message: string | null } {
  const ready = calibrations.some((calibration) => calibration.locked === true || (calibration.candidates?.length ?? 0) > 0);
  return { ready, message: ready ? null : SCALE_NEEDED_MESSAGE };
}
