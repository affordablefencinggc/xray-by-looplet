import { safeErrorText } from "../lib/credentialShapes";
import { useState } from 'react';
import { saveScaleRecovery } from "./scaleRecovery.ts";
import { plainStorageMessage } from "../lib/storageFailure";
import { useStudio } from './store';
import { activePlanForCurrentProject } from './activePlanScope';

/**
 * Offers the exact scale of a CAD sheet the engine drew at import. The scale is
 * as exact as the drawing's unit, and the notice says how that unit was
 * established, so a header-only unit is never presented as confirmed.
 */
export function CadViewScaleAction() {
  const s = useStudio();
  const [error, setError] = useState('');
  const source = activePlanForCurrentProject(s);
  const document = s.job.documents.find(item => item.id === s.job.activeDocumentId);
  const view = document?.cadView;
  if (!source || source.kind !== 'dxf' || !view) return null;
  const sourceIdentity = { documentId: source.documentId, sha256: source.sha256 };

  if (s.currentCalibration.locked && s.currentCalibration.coordinateSpace === 'source-page-v1') {
    const candidate = s.currentCalibration.candidates.find(item => item.id === s.currentCalibration.selectedCandidateId);
    if (candidate?.provenance.method !== 'CAD sheet units') return null;
    const drawing = s.pane === 'sketch';
    return <section className="integrity-notice printed-scale-ready" role="status">
      <strong>Scale set: {view.ratio ?? 'from drawing units'} · Sheet 1</strong>
      <span>{drawing ? 'Choose Draw on this sheet, click points on the plan, then Commit trace.' : 'Choose Measure a run, click the start and end on the plan, then Finish trace.'}</span>
      <button className="pill" type="button" onClick={() => s.setTool(drawing ? 'sketch' : 'length')}>{drawing ? 'Draw on this sheet' : 'Measure a run'}</button>
    </section>;
  }

  if (view.mmPerPt === null) {
    return <section className="integrity-notice" aria-label="Use the drawing scale" role="status">
      <strong>No scale is available for this CAD drawing</strong>
      <span>The drawing does not state its units, so none is assumed. Pick two points on a known dimension to calibrate.</span>
    </section>;
  }

  function apply() {
    try {
      const state = useStudio.getState();
      const current = activePlanForCurrentProject(state);
      if (!current || current.documentId !== sourceIdentity.documentId || current.sha256 !== sourceIdentity.sha256) {
        throw Error('The project or original CAD drawing changed. Its scale was not applied.');
      }
      const key = saveScaleRecovery(localStorage, state.sheet, { projectId: state.job.id, revision: state.job.revision, sha256: sourceIdentity.sha256, calibration: state.currentCalibration });
      state.applyCadViewScale(state.job.revision, key);
      setError(useStudio.getState().calibrationError || '');
    } catch (reason) { setError(reason instanceof Error ? plainStorageMessage(reason.message, 'Could not preserve the previous scale.') : 'Could not preserve the previous scale.'); }
  }

  const label = view.ratio ?? 'from drawing units';
  return <section className="integrity-notice printed-scale-action" aria-label="Use the drawing scale">
    <strong>Drawing scale found: {label}</strong>
    <span>
      {view.unitVerified
        ? `Units (${view.unit}) are confirmed by ${view.unitBasis}.`
        : `Units (${view.unit}) come from the file header and are not confirmed by the drawing. Check one known dimension after applying.`}
    </span>
    <button className="pill" type="button" onClick={apply}>Use drawing scale {label}</button>
    {error && <span role="alert">{safeErrorText(error, "")}</span>}
  </section>;
}
