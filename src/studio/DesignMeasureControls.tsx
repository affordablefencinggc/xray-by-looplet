import type { DesignMeasureState } from "./designMeasureLayer.ts";

const metres = (value: number) => `${(value + 0).toFixed(3)} m`;
const fixedAccuracy = (mm: number) => (mm < 1 ? mm.toFixed(2) : mm.toFixed(1));

/**
 * R-09 on an authored design: the measure button, its status line and the result. The result names both points (a corner or a surface point),
 * their X, Y and Z in the design's metres (Y is vertical), the signed components, the distance, and the accuracy basis.
 */
export function DesignMeasureControls({ state, onStart, onCancel, onClear }: { state: DesignMeasureState; onStart: () => void; onCancel: () => void; onClear: () => void }) {
  const picking = state.phase === "first" || state.phase === "second";
  const result = state.result;
  return <div className="rounded-panel border border-line bg-card/50 p-2 text-sm" data-testid="design-measure" data-phase={state.phase}>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="pill" data-testid="design-measure-start" aria-pressed={picking} onClick={onStart}>
        {picking ? "Picking measurement points..." : "Measure distance"}
      </button>
      {picking && <button type="button" className="pill" data-testid="design-measure-cancel" onClick={onCancel}>Cancel</button>}
      {result && <button type="button" className="pill" data-testid="design-measure-clear" onClick={onClear}>Clear</button>}
      {state.status && <p role="status" data-testid="design-measure-status" className="min-w-0 flex-1 text-xs">{state.status}</p>}
    </div>
    {result && <div className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2" data-testid="design-measure-result" aria-label="Measured distance result">
      {state.points.map((pick, index) => <p key={index}><strong>Point {index ? "B" : "A"}</strong> ({pick.corner ? "corner" : "surface"}) · X {metres(pick.point[0])} · Y {metres(pick.point[1])} · Z {metres(pick.point[2])}</p>)}
      <p><strong>Components</strong> · dX {metres(result.components[0])} · dY {metres(result.components[1])} (vertical) · dZ {metres(result.components[2])}</p>
      <p><strong>Distance</strong> · <span data-testid="design-measure-distance">{metres(result.distance)}</span></p>
      <p className="sm:col-span-2" data-testid="design-measure-accuracy"><strong>Accuracy basis</strong> · within {fixedAccuracy(result.accuracyMm)} mm: Float32 drawing and 0.1 mm vertex rounding. {result.scaleAccuracyEvidence}</p>
    </div>}
  </div>;
}
