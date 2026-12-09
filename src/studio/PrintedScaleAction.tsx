import { safeErrorText } from "../lib/credentialShapes";
import { useEffect, useState } from 'react';
import { saveScaleRecovery } from "./scaleRecovery.ts";
import { plainStorageMessage } from "../lib/storageFailure";
import { useStudio } from './store';
import { activePlanForCurrentProject } from './activePlanScope';
import { reviewedPrintedScale } from './printedScale';
import { printedScaleFoundNote, readSheetScales, type FoundScale } from './printedScaleText';
import { readPrintedScale } from './units';

/**
 * part "ready" is the Scale set card with its Measure a run button, which belongs above the plan; part "apply" is the card that asks for the
 * printed ratio, which Takeoff > Measure keeps in the Calibration column so it does not push the plan down; "all" (the default) is both.
 */
export function PrintedScaleAction({ part = "all" }: { part?: "all" | "apply" | "ready" }) {
  const s = useStudio();
  const [ratio, setRatio] = useState('');
  const [error, setError] = useState('');
  const [found, setFound] = useState<{ key: string; scales: FoundScale[]; failed: boolean } | null>(null);
  const source = activePlanForCurrentProject(s);
  const reviewed = source ? reviewedPrintedScale(source.sha256, s.sheet) : null;
  const lookupKey = source ? `${source.sha256}:${s.sheet}` : '';
  // The sheet's own text is read for a printed scale ("SCALE 1:100 @ A3"); what is found goes into the field and is named, and is applied only when the person clicks.
  useEffect(() => {
    if (!source || source.kind !== 'pdf') return;
    let cancelled = false;
    setRatio(''); setError('');
    readSheetScales(source, s.sheet).then(scales => {
      if (cancelled) return;
      setFound({ key: lookupKey, scales, failed: false });
      if (scales[0]) setRatio(String(scales[0].denominator));
    }).catch(() => { if (!cancelled) setFound({ key: lookupKey, scales: [], failed: true }); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookupKey, source?.kind]);
  const foundNote = found?.key !== lookupKey ? 'Looking for a printed scale on this sheet...'
    : found.failed ? 'The text of this sheet could not be read to look for a printed scale. Type the ratio printed on the drawing.'
      : printedScaleFoundNote(found.scales);
  // U-11 delivery 3: the field takes 100, 1:100 or an imperial scale such as 1/4" = 1'-0" (read as 1:48).
  const typedScale = readPrintedScale(ratio);
  const needsRatio = !reviewed && !typedScale.ok;
  if (!source || source.kind !== 'pdf') return null;
  const sourceIdentity = { documentId: source.documentId, sha256: source.sha256 };
  if (s.currentCalibration.locked && s.currentCalibration.coordinateSpace === 'source-page-v1') {
    const candidate = s.currentCalibration.candidates.find(item => item.id === s.currentCalibration.selectedCandidateId);
    if (candidate?.provenance.method !== 'printed PDF scale' && candidate?.provenance.method !== 'X-Ray engine verified scale') return null;
    if (part === "apply") return null;
    const drawing = s.pane === 'sketch';
    return <section className="integrity-notice printed-scale-ready" role="status">
      <strong>Scale set: 1:{Math.round(s.currentCalibration.metresPerUnit * 72 / 0.0254)} · Sheet {s.sheet + 1}</strong>
      <span>{drawing ? 'Choose Draw on this sheet, click points on the plan, then Commit trace.' : 'Choose Measure a run, click the start and end on the plan, then Finish trace.'}</span>
      <button className="pill" type="button" onClick={() => s.setTool(drawing ? 'sketch' : 'length')}>{drawing ? 'Draw on this sheet' : 'Measure a run'}</button>
    </section>;
  }
  if (part === "ready") return null;
  function apply() {
    try {
      const state = useStudio.getState();
      const current = activePlanForCurrentProject(state);
      if (!current || current.documentId !== sourceIdentity.documentId || current.sha256 !== sourceIdentity.sha256) {
        throw Error('The project or original PDF drawing changed. Its scale was not applied.');
      }
      const key = saveScaleRecovery(localStorage, state.sheet, { projectId: state.job.id, revision: state.job.revision, sha256: sourceIdentity.sha256, calibration: state.currentCalibration });
      const chosen = readPrintedScale(ratio);
      const denominator = reviewed?.denominator ?? (chosen.ok ? chosen.denominator : Number(ratio));
      const printed = chosen.ok && chosen.imperial ? `${chosen.imperial} (1:${denominator})` : `1:${denominator}`;
      state.applyPrintedSheetScale(denominator, reviewed?.evidence ?? `User selected printed PDF scale ${printed} on sheet ${state.sheet + 1}; original PDF page size assumed.`, state.job.revision, key);
      const failure = useStudio.getState().calibrationError;
      setError(failure || '');
    } catch (error) { setError(error instanceof Error ? plainStorageMessage(error.message, 'Could not preserve the previous scale.') : 'Could not preserve the previous scale.'); }
  }
  return <section className="integrity-notice printed-scale-action" aria-label="Use the drawing scale">
    <strong>{reviewed ? `Drawing scale found: 1:${reviewed.denominator}` : 'Use the scale printed on this PDF'}</strong>
    <span>{reviewed ? 'Page 12 survey scale and metres bar checked against this exact source. Apply it here, then click Manual layer or Run to draw.' : 'For an original-size PDF with one scale, enter its printed ratio. For a resized scan or mixed scales, use two points on the scale bar instead.'}</span>
    {!reviewed && <label>Scale 1:<input type="text" inputMode="decimal" value={ratio} onChange={e => setRatio(e.target.value)} aria-label="Printed scale denominator" placeholder={'100, or 1/4" = 1\'-0"'} /></label>}
    {!reviewed && typedScale.ok && typedScale.imperial && <span role="status" data-testid="printed-scale-reads-as">{typedScale.imperial} reads as 1:{typedScale.denominator}.</span>}
    {!reviewed && <span role="status" data-testid="printed-scale-found">{foundNote}</span>}
    <button className="pill" type="button" disabled={needsRatio} title={needsRatio ? 'Enter the printed ratio first.' : undefined} onClick={apply}>{reviewed ? `Use drawing scale 1:${reviewed.denominator}` : 'Apply printed scale'}</button>
    {needsRatio && <span data-testid="printed-scale-needs-ratio">Enter the printed ratio (for example 100 for 1:100, or 1/4" = 1'-0") and the button applies it.</span>}
    {error && <span role="alert">{safeErrorText(error, "")}</span>}
  </section>;
}
