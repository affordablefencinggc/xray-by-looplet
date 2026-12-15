import { useEffect, useRef, useState } from "react";
import type { Calibration, CalibrationCandidate, CalibrationInputUnit } from "./calibration";
import type { ScaleZone } from "./scaleZones";
import type { CalibrationLineage } from "./calibrationRevision.ts";
import { parseFeetAndInches, useUnitSystem } from "./units";
import { axisLockOffer } from "./calibrationAxes";

export type CalibrationPanelProps = {
  /** Human-facing sheet number (normally one-based). */
  sheetNumber: number;
  calibration: Calibration | null;
  captureActive: boolean;
  capturedPoints: number;
  distanceValue: string;
  unit: CalibrationInputUnit;
  onDistanceValueChange: (value: string) => void;
  onUnitChange: (unit: CalibrationInputUnit) => void;
  /** With { secondReference: true } the capture is a second reference, kept beside the first (T-02). */
  onStartCapture: (options?: { secondReference: true }) => void;
  onCancelCapture: () => void;
  onSelectCandidate: (candidateId: string) => void;
  onLock: () => void;
  onUnlock: () => void;
  /** #235: One-click recovery when existing sheet measurements block unlocking a wrong scale. */
  onUnlockAndClearSheet?: () => void;
  /** T-02: lock separate scales across and down from the two references that conflict. Without it, nothing of this is offered. */
  onLockAxes?: (candidateIds: [string, string]) => void;
  /** #249: optional handler to remove a per-view scale or NTS zone from this sheet. */
  onRemoveScaleZone?: (zoneId: string) => void;
  disabled?: boolean;
  compatibilityBlocked?: boolean;
  error?: string | null;
  lineage?: CalibrationLineage | null;
};

export type CalibrationPanelState = "uncalibrated" | "needs-resolution" | "ready" | "locked";

const UNITS: readonly CalibrationInputUnit[] = ["m", "cm", "mm", "ft", "in"];
/** U-11: with imperial chosen, feet and inches come first. */
const IMPERIAL_FIRST: readonly CalibrationInputUnit[] = ["ft", "in", "m", "cm", "mm"];

/** The largest known distance, in the chosen unit: the same limit the assistant's own calibration tool applies. */
export const MAX_KNOWN_DISTANCE = 1_000_000;

export type KnownDistanceCheck = { ok: true; value: number } | { ok: false; message: string | null };

const shown = (text: string) => `"${text.length > 24 ? text.slice(0, 24) + "..." : text}"`;

/**
 * Reads the Known distance box. A value that cannot be used comes back with a sentence that names what was typed and says what to type
 * instead; an empty box (or a lone point, on the way to .5) comes back with no sentence because the guide above already says what to do.
 * Only plain digits with at most one point are accepted, so exponent, hexadecimal and infinite spellings that Number() lets through are refused.
 */
export function checkKnownDistance(text: string, unit: CalibrationInputUnit): KnownDistanceCheck {
  const typed = text.trim();
  if (typed === "" || typed === ".") return { ok: false, message: null };
  // U-11 delivery 3: in a ft or in Unit box, feet and inches can be typed as written on the drawing (13' 1 1/2"), read exactly.
  const marked = (unit === "ft" || unit === "in") && !/^(\d+\.?\d*|\.\d+)$/.test(typed) ? parseFeetAndInches(typed) : null;
  if (marked && (marked.ok || /['"]/.test(typed))) {
    const read = marked;
    if (!read.ok) return { ok: false, message: `${shown(typed)} is not a length in feet and inches. Type it like 13' 6" or 13' 1 1/2", or as a number such as 13.5.` };
    const value = unit === "ft" ? read.inches / 12 : read.inches;
    if (value > MAX_KNOWN_DISTANCE) return { ok: false, message: `${shown(typed)} is more than the ${MAX_KNOWN_DISTANCE.toLocaleString("en-US")} ${unit} limit. Check the number and the unit.` };
    return { ok: true, value };
  }
  if (!/^(\d+\.?\d*|\.\d+)$/.test(typed)) {
    if (/^-\.?\d/.test(typed) && Number.isFinite(Number(typed)) && Number(typed) < 0)
      return { ok: false, message: `${shown(typed)} is below zero. Type the length as a positive number, for example 5.4.` };
    if (/,/.test(typed) && /^[\d,.\s]+$/.test(typed))
      return { ok: false, message: `${shown(typed)} has a comma. Use a point for decimals, for example 5.4, and no commas for thousands.` };
    if (/^\d*\.?\d+\s*[a-zA-Z'"]+$/.test(typed))
      return { ok: false, message: `${shown(typed)} includes a unit. Type only the number and choose the unit in the Unit box.` };
    if (/['"]/.test(typed) && parseFeetAndInches(typed).ok)
      return { ok: false, message: `${shown(typed)} is in feet and inches. To type it that way, choose ft in the Unit box.` };
    return { ok: false, message: `${shown(typed)} is not a number. Type the length as digits, for example 5.4.` };
  }
  const value = Number(typed);
  if (value === 0) return { ok: false, message: `${shown(typed)} is not a distance. Type a length greater than zero, for example 5.4.` };
  if (value > MAX_KNOWN_DISTANCE) return { ok: false, message: `${typed.length > 24 ? typed.slice(0, 24) + "..." : typed} ${unit} is more than the ${MAX_KNOWN_DISTANCE.toLocaleString("en-US")} ${unit} limit. Check the number and the unit.` };
  return { ok: true, value };
}

export function deriveCalibrationPanelState(calibration: Calibration | null): CalibrationPanelState {
  if (calibration?.locked) return "locked";
  if (calibration?.conflict && !calibration.selectedCandidateId) return "needs-resolution";
  if (calibration?.candidates.length && calibration.selectedCandidateId) return "ready";
  return "uncalibrated";
}

export function CalibrationPanel({
  sheetNumber,
  calibration,
  captureActive,
  capturedPoints,
  distanceValue,
  unit,
  onDistanceValueChange,
  onUnitChange,
  onStartCapture,
  onCancelCapture,
  onSelectCandidate,
  onLock,
  onUnlock,
  onUnlockAndClearSheet,
  onLockAxes,
  onRemoveScaleZone,
  disabled = false,
  compatibilityBlocked = false,
  error = null,
  lineage = null,
}: CalibrationPanelProps) {
  const panelState = compatibilityBlocked ? "uncalibrated" : deriveCalibrationPanelState(calibration);
  const selectedCandidateId = calibration?.selectedCandidateId ?? null;
  const candidates = calibration?.candidates ?? [];
  const distanceCheck = checkKnownDistance(distanceValue, unit);
  const units = useUnitSystem();
  const validDistance = distanceCheck.ok;
  const lastValidDistance = useRef(validDistance ? distanceValue : "");
  const distanceInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  if (validDistance || distanceValue.trim() === "") {
    lastValidDistance.current = distanceValue;
  }
  const [blurProblem, setBlurProblem] = useState<string | null>(null);
  const distanceProblem = distanceCheck.ok ? blurProblem : distanceCheck.message;
  const canLock = !disabled && !lineage?.issue && lineage?.state !== "conflict" && !captureActive && Boolean(selectedCandidateId) && !calibration?.locked;
  const captured = Math.min(2, Math.max(0, Math.floor(capturedPoints)));
  // T-02: separate scales are only ever offered while two references measured between two points conflict.
  const axisOffer = onLockAxes ? axisLockOffer(calibration) : null;
  const canLockAxes = !disabled && !lineage?.issue && !captureActive && !calibration?.locked;
  const hasTwoPointReference = candidates.some((candidate) => candidate.points !== null);
  const axes = calibration?.locked ? calibration.axisScales : undefined;

  // #37: Escape cancels active two-point calibration capture cleanly and restores focus.
  useEffect(() => {
    if (!captureActive) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("dialog[open], [role='dialog'][aria-modal='true']")) return;
      event.preventDefault();
      onCancelCapture();
      queueMicrotask(() => distanceInputRef.current?.focus({ preventScroll: true }));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [captureActive, onCancelCapture]);

  const pickDisabledReason = disabled
    ? (compatibilityBlocked ? "Legacy sheet coordinates are read-only; export the manifest in Proof first." : "Open a verified drawing on this sheet before calibrating.")
    : !validDistance
      ? (distanceProblem ?? "Enter a positive known distance above before picking two points.")
      : null;

  const lockDisabledReason = calibration?.locked
    ? null
    : disabled
      ? (compatibilityBlocked ? "Legacy sheet coordinates are read-only; export in Proof first." : "Open a verified drawing on this sheet before locking scale.")
      : (lineage?.issue || lineage?.state === "conflict")
        ? (lineage.measurementIssue || "Resolve the drawing lineage conflict in the Project menu before locking scale.")
        : captureActive
          ? "Finish picking two points on the plan or cancel capture first."
          : !candidates.length
            ? "Enter a known distance and mark two points on the plan before locking scale."
            : !selectedCandidateId
              ? "Choose one scale evidence source above before locking."
              : null;

  const focusDistanceInput = () => {
    distanceInputRef.current?.scrollIntoView({ block: "nearest" });
    distanceInputRef.current?.focus({ preventScroll: true });
  };

  return (
    <section ref={panelRef} className={`calibration-panel is-${panelState}`} aria-labelledby="calibration-heading" aria-busy={disabled || undefined}>
      <header className="calibration-heading-row">
        <div>
          <span className="eyebrow">Scale · Sheet {sheetNumber}</span>
          <h2 id="calibration-heading">Calibration</h2>
        </div>
        <CalibrationStatus state={panelState} />
      </header>

      <p className="calibration-trust-copy">
        {compatibilityBlocked ? "Legacy coordinates are preserved, but their source alignment is unverified. Export the current manifest in Proof before a reviewed retrace." : panelState === "locked"
          ? "Scale is locked for measurements on this sheet."
          : "Measurements remain untrusted until you choose evidence and lock the scale."}
      </p>

      {lineage ? <section className="calibration-lineage" aria-label="Drawing revision and calibration source">
        <span className="eyebrow" title="Drawing lineage is which drawing, revision and sheet a scale or measurement came from.">Drawing lineage · {lineageStatusLabel(lineage.status)}</span>
        <strong>{lineage.drawingTitle ?? lineage.sourceName ?? "No active drawing"}</strong>
        <span>
          {lineage.drawingNumber ? `Drawing ${lineage.drawingNumber}` : "Drawing number not registered"}
          {lineage.revisionLabel ? ` · Revision ${lineage.revisionLabel}` : " · Revision not registered"}
        </span>
        {lineage.sourceSha256 ? <code>SHA-256 · {lineage.sourceSha256.slice(0, 12)}…</code> : null}
        {lineage.candidateMethod ? <span>
          Calibration · {lineage.calibrationSource ?? "source unknown"} · {lineage.candidateMethod}
          {lineage.candidateMatchesActiveSource === true ? " · matches active drawing" : " · does not match active drawing"}
        </span> : <span>No calibration candidate selected for this sheet.</span>}
        {lineage.measurementIssue && (lineage.issue || lineage.state === "conflict" || lineage.state === "locked") ? <div className="calibration-conflict" role="alert">
          <strong>Measurement paused</strong><span>{lineage.measurementIssue}</span>
        </div> : null}
      </section> : null}

      {error ? (
        <div className="calibration-conflict" role="alert" data-testid="calibration-panel-error">
          <strong>Calibration needs attention</strong>
          <span>{error}</span>
          {calibration?.locked && onUnlockAndClearSheet && /remove measurements/i.test(error) ? (
            <button
              type="button"
              className="button button-secondary calibration-action"
              data-testid="unlock-clear-sheet-btn"
              disabled={disabled}
              onClick={onUnlockAndClearSheet}
            >
              Clear sheet measurements &amp; unlock
            </button>
          ) : null}
        </div>
      ) : null}

      {!calibration?.locked ? (
        <div className="calibration-capture" aria-label="Manual two-point calibration">
          <ol className="calibration-guide">
            <li>Find a labelled dimension on this sheet and enter its real distance and unit below.</li>
            <li>Choose Pick two points, then click the two ends of that same dimension on the plan.</li>
            <li>Check the scale evidence below, then Lock scale before measuring. Repeat for each sheet.</li>
          </ol>
          <div className="calibration-distance-row">
            <label className="field calibration-distance-field">
              Known distance
              <input
                ref={distanceInputRef}
                type="text"
                inputMode="decimal"
                value={distanceValue}
                onChange={(event) => {
                  setBlurProblem(null);
                  onDistanceValueChange(event.currentTarget.value);
                }}
                onBlur={() => {
                  if (distanceValue.trim() !== "" && !distanceCheck.ok) {
                    setBlurProblem(distanceCheck.message ?? "Type a positive distance.");
                    onDistanceValueChange(lastValidDistance.current);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    event.currentTarget.blur();
                  }
                }}
                aria-invalid={distanceProblem !== null}
                aria-describedby={distanceProblem ? "calibration-distance-problem" : undefined}
                placeholder={unit === "ft" || unit === "in" ? "e.g. 13' 6\" or 13.5" : "e.g. 5.4"}
                disabled={disabled || captureActive}
              />
            </label>
            <label className="field calibration-unit-field">
              Unit
              <select value={unit} onChange={(event) => onUnitChange(event.currentTarget.value as CalibrationInputUnit)} disabled={disabled || captureActive}>
                {(units === "imperial" ? IMPERIAL_FIRST : UNITS).map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
          </div>
          {distanceProblem ? <p id="calibration-distance-problem" className="calibration-field-error" role="alert">{distanceProblem}</p> : null}
          {captureActive ? (
            <div className="calibration-capture-active" role="status" aria-live="polite">
              <div>
                <strong>Select two points on the plan</strong>
                <span>{captured} of 2 points captured</span>
              </div>
              <div className="calibration-point-progress" aria-hidden="true">
                {[0, 1].map((point) => <span key={point} className={captured > point ? "complete" : ""} />)}
              </div>
              <button type="button" className="button button-secondary calibration-action" onClick={onCancelCapture} disabled={disabled}>Cancel</button>
            </div>
          ) : (
            <>
              <button
                type="button"
                className="button button-secondary calibration-action"
                onClick={() => onStartCapture()}
                disabled={disabled || !validDistance}
                title={pickDisabledReason ?? undefined}
                aria-describedby={pickDisabledReason ? "calibration-pick-reason" : undefined}
              >
                Pick two points
              </button>
              {pickDisabledReason && !distanceProblem ? (
                <p id="calibration-pick-reason" className="calibration-lock-hint" data-testid="calibration-pick-reason">
                  <span>{pickDisabledReason}</span>{" "}
                  {!disabled && (
                    <button type="button" className="pill" data-testid="calibration-fix-distance-btn" onClick={focusDistanceInput}>
                      Fix: Enter known distance
                    </button>
                  )}
                </p>
              ) : null}
            </>
          )}
          {!captureActive && hasTwoPointReference ? <div className="calibration-second">
            <p className="calibration-second-hint">For a scanned sheet that may be stretched: type a second known distance running the other way (across or down), then pick it as a second reference. It is kept beside the first.</p>
            <button type="button" className="button button-secondary calibration-action calibration-second-reference" onClick={() => onStartCapture({ secondReference: true })} disabled={disabled || !validDistance}>Pick a second reference</button>
          </div> : null}
        </div>
      ) : null}

      {calibration?.conflict ? (
        <div className="calibration-conflict" role="alert">
          <strong>{selectedCandidateId ? "Conflict resolution selected" : "Scale evidence conflicts"}</strong>
          <span>
            {selectedCandidateId
              ? `Candidate scales differ by up to ${formatPercent(calibration.conflict.maxRelativeDifference)}. Locking will explicitly resolve the conflict with your selected evidence.`
              : `Candidate scales differ by up to ${formatPercent(calibration.conflict.maxRelativeDifference)}. Select the evidence you trust before locking.`}
          </span>
          {axisOffer && "x" in axisOffer ? <>
            <span className="calibration-axes-offer">{`If this is a scanned sheet stretched across or down, the two references give separate scales: across 1 unit = ${formatScale(axisOffer.x)} m, down 1 unit = ${formatScale(axisOffer.y)} m (${Math.round(axisOffer.stretch * 1000) / 10}% apart).`}</span>
            <button type="button" className="button button-secondary calibration-action calibration-lock-axes" onClick={() => onLockAxes!(axisOffer.candidateIds)} disabled={!canLockAxes}>Lock with separate scales across and down</button>
          </> : axisOffer ? <span className="calibration-axes-offer">{`Separate scales across and down cannot be used: ${axisOffer.reason}`}</span> : null}
        </div>
      ) : null}

      {candidates.length ? (
        <fieldset className="calibration-candidates" disabled={disabled}>
          <legend>Scale evidence</legend>
          <div className="calibration-candidate-list">
            {candidates.map((candidate) => (
              <CandidateOption
                key={candidate.id}
                candidate={candidate}
                selected={selectedCandidateId === candidate.id}
                disabled={Boolean(calibration?.locked)}
                onSelect={onSelectCandidate}
              />
            ))}
          </div>
        </fieldset>
      ) : (
        <div className="calibration-empty">
          <strong>No scale evidence yet</strong>
          <span>Enter a known distance, then mark its two endpoints on the plan.</span>
        </div>
      )}

      {axes ? <p className="calibration-stretched-note" data-stretched-sheet-note="true">Takeoff lengths, areas and perimeters on this sheet use both scales. The automatic plan trace and the fencing bill of materials take one scale, so they are not given this sheet. A circle or arc drawn here has no single diameter or radius.</p> : null}

      {(calibration?.scaleZones?.length ?? 0) > 0 ? (
        <section className="calibration-zones" aria-label="Per-view scale zones" data-testid="calibration-scale-zones">
          <strong>Per-view scale zones ({calibration!.scaleZones!.length})</strong>
          <ul>
            {calibration!.scaleZones!.map((zone: ScaleZone) => (
              <li key={zone.id} data-scale-zone-kind={zone.kind}>
                <span>
                  <strong>{zone.label}</strong>{" "}
                  <span>
                    {zone.kind === "nts"
                      ? `Not to scale (NTS) · ${zone.reason}`
                      : `Calibrated · 1 unit = ${formatScale(zone.metresPerUnit)} m`}
                  </span>{" "}
                  <small>
                    Box ({zone.box.x0.toFixed(2)}, {zone.box.y0.toFixed(2)})–({zone.box.x1.toFixed(2)}, {zone.box.y1.toFixed(2)}) · rev {zone.calibrationRevision}
                  </small>
                </span>
                {onRemoveScaleZone ? (
                  <button
                    type="button"
                    className="pill"
                    disabled={disabled}
                    onClick={() => onRemoveScaleZone(zone.id)}
                  >
                    Remove
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <footer className="calibration-footer">
        {calibration?.locked ? (
          <>
            {axes ? <div className="calibration-locked-scale">
              <span>Locked scales</span>
              <strong>{`across 1 unit = ${formatScale(axes.x)} m, down 1 unit = ${formatScale(axes.y)} m`}</strong>
            </div> : <div className="calibration-locked-scale">
              <span>Locked scale</span>
              <strong>1 unit = {formatScale(calibration.metresPerUnit)} m</strong>
            </div>}
            <button type="button" className="button button-secondary calibration-action" onClick={onUnlock} disabled={disabled}>Unlock to change</button>
          </>
        ) : (
          <>
            <span id="calibration-lock-reason" className="calibration-lock-hint" data-testid="calibration-lock-reason">
              {lockDisabledReason ?? (selectedCandidateId ? "Selection made. Lock it to trust measurements." : "Choose one evidence source to continue.")}
              {lockDisabledReason && !disabled && (
                <>
                  {" "}
                  {(lineage?.issue || lineage?.state === "conflict") ? (
                    <button type="button" className="pill" data-testid="calibration-fix-lineage-btn" onClick={() => window.dispatchEvent(new CustomEvent("xray:open-project-menu"))}>
                      Fix: Review drawing register
                    </button>
                  ) : !candidates.length && !captureActive ? (
                    <button type="button" className="pill" data-testid="calibration-fix-calibrate-btn" onClick={focusDistanceInput}>
                      Fix: Enter known distance
                    </button>
                  ) : !selectedCandidateId && candidates.length > 0 ? (
                    <button
                      type="button"
                      className="pill"
                      data-testid="calibration-fix-evidence-btn"
                      onClick={() => {
                        const firstRadio = panelRef.current?.querySelector<HTMLInputElement>('fieldset.calibration-candidates input[type="radio"]');
                        firstRadio?.scrollIntoView({ block: "nearest" });
                        firstRadio?.focus({ preventScroll: true });
                      }}
                    >
                      Fix: Choose evidence
                    </button>
                  ) : null}
                </>
              )}
            </span>
            <button
              type="button"
              className="button button-primary calibration-action"
              onClick={onLock}
              disabled={!canLock}
              title={lockDisabledReason ?? undefined}
              aria-describedby={lockDisabledReason ? "calibration-lock-reason" : undefined}
            >
              Lock scale
            </button>
          </>
        )}
      </footer>
    </section>
  );
}

function lineageStatusLabel(status: CalibrationLineage["status"]): string {
  const labels: Record<CalibrationLineage["status"], string> = {
    "missing-source": "no source",
    sample: "sample",
    unverified: "source identity unverified",
    unregistered: "unregistered source",
    current: "current",
    "not-current": "not current",
    unconfirmed: "revision unconfirmed",
    "hash-mismatch": "source mismatch",
    ambiguous: "ambiguous registration",
  };
  return labels[status];
}

function CalibrationStatus({ state }: { state: CalibrationPanelState }) {
  const label = state === "needs-resolution" ? "Needs resolution" : state === "ready" ? "Ready to lock" : state === "locked" ? "Locked" : "Uncalibrated";
  return <span className={`calibration-status ${state}`}><span aria-hidden="true" />{label}</span>;
}

function CandidateOption({ candidate, selected, disabled, onSelect }: { candidate: CalibrationCandidate; selected: boolean; disabled: boolean; onSelect: (candidateId: string) => void }) {
  return (
    <label className={`calibration-candidate${selected ? " selected" : ""}`}>
      <input
        type="radio"
        name="calibration-candidate"
        value={candidate.id}
        checked={selected}
        disabled={disabled}
        onChange={() => onSelect(candidate.id)}
      />
      <span className="calibration-candidate-copy">
        <span className="calibration-candidate-title">
          <strong>{candidate.provenance.method}</strong>
          <span className={`calibration-source ${candidate.source}`}>{candidate.source}</span>
        </span>
        <span className="calibration-scale">1 unit = {formatScale(candidate.metresPerUnit)} m</span>
        <span className="calibration-evidence">{candidate.provenance.evidence}</span>
        <span className="calibration-confidence">Confidence {formatPercent(candidate.confidence)}</span>
      </span>
    </label>
  );
}

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function formatScale(value: number) {
  return value.toLocaleString(undefined, { maximumSignificantDigits: 5 });
}
