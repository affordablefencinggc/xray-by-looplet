import { useState } from "react";
import {
  solve2DSheetLayout,
  solveSlopeSetOut,
  solveStockCutNesting,
  solveTrueSurfaceDevelopment,
  type RequiredCut,
  type StockCutNestingResult,
} from "./setOutSolvers";

const DEFAULT_CUTS: RequiredCut[] = [
  { id: "c-1", label: "Panel Bay 1", lengthM: 2.4 },
  { id: "c-2", label: "Panel Bay 2", lengthM: 2.4 },
  { id: "c-3", label: "Panel Bay 3", lengthM: 1.85 },
  { id: "c-4", label: "Panel Bay 4", lengthM: 1.85 },
  { id: "c-5", label: "Panel Bay 5", lengthM: 3.1 },
];

const STOCK_LENGTHS = [3.6, 4.8, 6.0];
const KERF_MM = 5;
const REUSABLE_THRESHOLD_M = 1.2;

export function SetOutSolversPanel() {
  // SO-02 state
  const [nestingResult, setNestingResult] = useState<StockCutNestingResult>(() =>
    solveStockCutNesting(DEFAULT_CUTS, {
      availableStockLengthsM: [...STOCK_LENGTHS],
      kerfMm: KERF_MM,
      reusableOffcutThresholdM: REUSABLE_THRESHOLD_M,
    }),
  );
  const [nestingRuns, setNestingRuns] = useState(0);

  const runNesting = () => {
    const res = solveStockCutNesting(DEFAULT_CUTS, {
      availableStockLengthsM: [...STOCK_LENGTHS],
      kerfMm: KERF_MM,
      reusableOffcutThresholdM: REUSABLE_THRESHOLD_M,
    });
    setNestingResult(res);
    setNestingRuns((n) => n + 1);
  };

  // SO-03 state
  const [surfaceWidthText, setSurfaceWidthText] = useState("3.8");
  const [surfaceLengthText, setSurfaceLengthText] = useState("7.5");
  const [staggerText, setStaggerText] = useState("1.2");

  let sheetError: string | null = null;
  let sheetLayout: ReturnType<typeof solve2DSheetLayout> | null = null;
  try {
    sheetLayout = solve2DSheetLayout({
      surfaceWidthM: Number(surfaceWidthText),
      surfaceLengthM: Number(surfaceLengthText),
      effectiveCoverM: 0.762,
      fullSheetWidthM: 0.82,
      orderLengthM: 3.6,
      endLapM: 0.15,
      staggerOffsetM: Number(staggerText),
    });
  } catch (err) {
    sheetError = err instanceof Error ? err.message : String(err);
  }

  // SO-04 state
  const [planAreaText, setPlanAreaText] = useState("120");
  const [pitch1Text, setPitch1Text] = useState("22.5");
  const [pitch2Text, setPitch2Text] = useState("30");
  const [planAngleText, setPlanAngleText] = useState("90");
  const [riseText, setRiseText] = useState("2.5");

  let surfaceError: string | null = null;
  let surfaceDev: ReturnType<typeof solveTrueSurfaceDevelopment> | null = null;
  try {
    surfaceDev = solveTrueSurfaceDevelopment({
      projectedPlanAreaM2: Number(planAreaText),
      pitch1Deg: Number(pitch1Text),
      pitch2Deg: Number(pitch2Text),
      planAngleDeg: Number(planAngleText),
      elevationRiseM: Number(riseText),
    });
  } catch (err) {
    surfaceError = err instanceof Error ? err.message : String(err);
  }

  // SO-05 state
  const [elevationDeltaText, setElevationDeltaText] = useState("1800");

  let slopeError: string | null = null;
  let slopeSetOut: ReturnType<typeof solveSlopeSetOut> | null = null;
  try {
    slopeSetOut = solveSlopeSetOut({
      totalRunMm: 4800,
      elevationDeltaMm: Number(elevationDeltaText),
      maxBayWidthMm: 2400,
      maxRakingAngleDeg: 10,
      maxStepGapMm: 150,
    });
  } catch (err) {
    slopeError = err instanceof Error ? err.message : String(err);
  }

  return (
    <div className="setout-solvers-panel" data-setout-solvers-panel="true">
      <h3>Set-out &amp; discrete solvers (SO-02..SO-05)</h3>

      <div data-so02-panel="true">
        <h4>SO-02: 1D stock nesting &amp; cut-list packing</h4>
        <p>
          Stock lengths: [3.6, 4.8, 6.0] m · Kerf: {KERF_MM} mm · Reusable threshold:{" "}
          {REUSABLE_THRESHOLD_M.toFixed(1)} m
        </p>
        <div className="settings-actions">
          <button type="button" className="pill" onClick={runNesting}>
            Run 1D stock nesting
          </button>
        </div>
        <p role="status" data-so02-runs={nestingRuns}>
          Sheets:{" "}
          <strong data-so02-sheets={nestingResult.totalStockSheets}>
            {nestingResult.totalStockSheets}
          </strong>{" "}
          · Reusable offcut:{" "}
          <strong data-so02-reusable={nestingResult.totalReusableOffcutM.toFixed(3)}>
            {nestingResult.totalReusableOffcutM.toFixed(3)} m
          </strong>{" "}
          · Scrap:{" "}
          <strong data-so02-scrap={nestingResult.totalScrapM.toFixed(3)}>
            {nestingResult.totalScrapM.toFixed(3)} m
          </strong>
        </p>
      </div>

      <div data-so03-panel="true">
        <h4>SO-03: 2D sheet, panel &amp; roll layout solver</h4>
        <div className="settings-actions">
          <label>
            Surface width (m)
            <input
              type="number"
              step="any"
              aria-label="2D surface width (m)"
              value={surfaceWidthText}
              onChange={(e) => setSurfaceWidthText(e.target.value)}
            />
          </label>
          <label>
            Surface length (m)
            <input
              type="number"
              step="any"
              aria-label="2D surface length (m)"
              value={surfaceLengthText}
              onChange={(e) => setSurfaceLengthText(e.target.value)}
            />
          </label>
          <label>
            Stagger offset (m)
            <input
              type="number"
              step="any"
              aria-label="2D stagger offset (m)"
              value={staggerText}
              onChange={(e) => setStaggerText(e.target.value)}
            />
          </label>
        </div>
        {sheetError && (
          <p role="alert" data-so03-error="true">
            {sheetError}
          </p>
        )}
        {sheetLayout && (
          <p role="status">
            Total sheets:{" "}
            <strong data-so03-total-sheets={sheetLayout.totalOrderedSheets}>
              {sheetLayout.totalOrderedSheets}
            </strong>{" "}
            · Trim waste:{" "}
            <strong data-so03-waste-pct={sheetLayout.cutWastePct.toFixed(2)}>
              {sheetLayout.cutWastePct.toFixed(2)}%
            </strong>{" "}
            · Staggered joints:{" "}
            <strong data-so03-stagger={String(sheetLayout.staggeredJoints)}>
              {sheetLayout.staggeredJoints ? "Yes" : "No"}
            </strong>{" "}
            · Lap overlap: {sheetLayout.lapOverlapAreaM2.toFixed(3)} m2 · Offcut trim:{" "}
            {sheetLayout.offcutTrimWasteAreaM2.toFixed(3)} m2
          </p>
        )}
      </div>

      <div data-so04-panel="true">
        <h4>SO-04: True surface geometric development</h4>
        <div className="settings-actions">
          <label>
            Projected plan area (m2)
            <input
              type="number"
              step="any"
              aria-label="Projected plan area (m2)"
              value={planAreaText}
              onChange={(e) => setPlanAreaText(e.target.value)}
            />
          </label>
          <label>
            Pitch 1 (deg)
            <input
              type="number"
              step="any"
              aria-label="Pitch 1 (deg)"
              value={pitch1Text}
              onChange={(e) => setPitch1Text(e.target.value)}
            />
          </label>
          <label>
            Pitch 2 (deg)
            <input
              type="number"
              step="any"
              aria-label="Pitch 2 (deg)"
              value={pitch2Text}
              onChange={(e) => setPitch2Text(e.target.value)}
            />
          </label>
          <label>
            Plan angle (deg)
            <input
              type="number"
              step="any"
              aria-label="Plan angle (deg)"
              value={planAngleText}
              onChange={(e) => setPlanAngleText(e.target.value)}
            />
          </label>
          <label>
            Elevation rise (m)
            <input
              type="number"
              step="any"
              aria-label="Elevation rise (m)"
              value={riseText}
              onChange={(e) => setRiseText(e.target.value)}
            />
          </label>
        </div>
        {surfaceError && (
          <p role="alert" data-so04-error="true">
            {surfaceError}
          </p>
        )}
        {surfaceDev && (
          <p role="status">
            True slope area:{" "}
            <strong data-so04-true-area={surfaceDev.trueSlopeAreaM2.toFixed(3)}>
              {surfaceDev.trueSlopeAreaM2.toFixed(3)} m2
            </strong>{" "}
            · True valley length:{" "}
            <strong data-so04-true-valley={surfaceDev.trueIntersectionLengthM.toFixed(3)}>
              {surfaceDev.trueIntersectionLengthM.toFixed(3)} m
            </strong>{" "}
            · Valley pitch: {surfaceDev.valleyPitchDeg.toFixed(2)} deg
          </p>
        )}
      </div>

      <div data-so05-panel="true">
        <h4>SO-05: Slope set-out &amp; clearance solver</h4>
        <div className="settings-actions">
          <label>
            Elevation delta over 4800 mm run (mm, 10 deg raking limit)
            <input
              type="number"
              step="any"
              aria-label="Elevation delta (mm)"
              value={elevationDeltaText}
              onChange={(e) => setElevationDeltaText(e.target.value)}
            />
          </label>
        </div>
        {slopeError && (
          <p role="alert" data-so05-error="true">
            {slopeError}
          </p>
        )}
        {slopeSetOut && (
          <p role="status">
            Mode:{" "}
            <strong data-so05-mode={slopeSetOut.mode}>{slopeSetOut.mode}</strong> · Max ground gap:{" "}
            <strong data-so05-max-gap={slopeSetOut.maxGroundGapMm.toFixed(2)}>
              {slopeSetOut.maxGroundGapMm.toFixed(2)} mm
            </strong>{" "}
            · Slope: {slopeSetOut.slopeAngleDeg.toFixed(2)} deg ({slopeSetOut.bayCount} bays)
          </p>
        )}
      </div>
    </div>
  );
}
