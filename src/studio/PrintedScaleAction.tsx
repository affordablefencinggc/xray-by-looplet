import { safeErrorText } from "../lib/credentialShapes";
import { useEffect, useState } from 'react';
import { saveScaleRecovery } from "./scaleRecovery.ts";
import { plainStorageMessage } from "../lib/storageFailure";
import { useStudio } from './store';
import { activePlanForCurrentProject } from './activePlanScope';
import { printedScaleMetresPerPoint, reviewedPrintedScale } from './printedScale';
import { printedScaleFoundNote, readSheetScales, verifySheetScaleAgainstDimensions, type FoundScale, type PrintedScaleCrossCheck } from './printedScaleText';
import { readPrintedScale } from './units';
import { isRasterConvertedDocument } from './formats/rasterPlanToPdf';
import { scaleZoneBoxSchema } from './scaleZones';
import { combinedPageRotationDegrees, parseSvgViewBox, svgSourceBounds } from './documentViewport';
import { dxfToSvgGeometry } from './DocumentPreview';

/**
 * part "ready" is the Scale set card with its Measure a run button, which belongs above the plan; part "apply" is the card that asks for the
 * printed ratio, which Takeoff > Measure keeps in the Calibration column so it does not push the plan down; "all" (the default) is both.
 */
export function PrintedScaleAction({ part = "all" }: { part?: "all" | "apply" | "ready" }) {
  const s = useStudio();
  const [ratio, setRatio] = useState('');
  const [error, setError] = useState('');
  const [found, setFound] = useState<{ key: string; scales: FoundScale[]; failed: boolean } | null>(null);
  const [scaleCheck, setScaleCheck] = useState<{ key: string; result: PrintedScaleCrossCheck | null } | null>(null);
  const [zoneKind, setZoneKind] = useState<'calibrated' | 'nts'>('calibrated');
  const [zoneLabel, setZoneLabel] = useState('');
  const [zoneScale, setZoneScale] = useState('');
  const [zoneReason, setZoneReason] = useState('Not to scale (NTS)');
  const [zoneBox, setZoneBox] = useState({ x0: '0', y0: '0', x1: '0.5', y1: '1' });
  const [zoneError, setZoneError] = useState('');
  const source = activePlanForCurrentProject(s);
  const activeDoc = s.job.documents.find((d) => d.id === s.job.activeDocumentId) ?? null;
  const rasterConverted = Boolean(source && isRasterConvertedDocument(activeDoc, source));
  const reviewed = source && !rasterConverted ? reviewedPrintedScale(source.sha256, s.sheet) : null;
  const lookupKey = source ? `${source.sha256}:${s.sheet}` : '';
  const boundsKey = source ? `${source.documentId}:${source.sha256}:${s.sheet}:${s.currentCalibration.pageRotationDeg}` : '';
  useEffect(() => {
    if (!source || !boundsKey) return;
    let cancelled = false;
    (async () => {
      if (source.kind === 'dxf') {
        const dxf = dxfToSvgGeometry(source.bytes);
        if (!dxf) return;
        const [x, y, width, height] = dxf.viewBox.split(' ').map(Number);
        if (!cancelled && Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0) {
          s.setSourcePageBounds(s.sheet, { x, y, width, height });
        }
        return;
      }
      if (source.kind === 'svg') {
        const text = new TextDecoder().decode(source.bytes);
        const viewBox = parseSvgViewBox(text);
        if (viewBox && !cancelled) {
          const parsed = new DOMParser().parseFromString(text, 'image/svg+xml');
          const bounds = svgSourceBounds(
            viewBox,
            parsed.documentElement?.getAttribute('width') ?? null,
            parsed.documentElement?.getAttribute('height') ?? null,
          );
          s.setSourcePageBounds(s.sheet, bounds);
        }
        return;
      }
      if (source.kind === 'pdf') {
        const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([
          import('pdfjs-dist/legacy/build/pdf.mjs'),
          import('pdfjs-dist/legacy/build/pdf.worker.mjs?url'),
        ]);
        GlobalWorkerOptions.workerSrc = workerUrl;
        const task = getDocument({
          data: Uint8Array.from(source.bytes),
          wasmUrl: new URL('/pdfjs/wasm/', location.href).href,
          standardFontDataUrl: new URL('/pdfjs/standard_fonts/', location.href).href,
        });
        try {
          const doc = await task.promise;
          if (s.sheet < 0 || s.sheet >= doc.numPages) return;
          const page = await doc.getPage(s.sheet + 1);
          const effectiveRotation = combinedPageRotationDegrees(page.rotate, s.currentCalibration.pageRotationDeg);
          const viewport = page.getViewport({ scale: 1, rotation: effectiveRotation });
          page.cleanup();
          if (!cancelled && viewport.width > 0 && viewport.height > 0) {
            s.setSourcePageBounds(s.sheet, { x: 0, y: 0, width: viewport.width, height: viewport.height });
          }
        } finally {
          await task.destroy();
        }
      }
    })().catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boundsKey, source?.kind]);
  const lockedPrinted = Boolean(
    source &&
    source.kind === 'pdf' &&
    s.currentCalibration.locked &&
    s.currentCalibration.coordinateSpace === 'source-page-v1' &&
    s.currentCalibration.metresPerUnit > 0,
  );
  const checkKey = lockedPrinted ? `${lookupKey}:${s.currentCalibration.metresPerUnit.toFixed(8)}` : '';
  // The sheet's own text is read for a printed scale ("SCALE 1:100 @ A3"); what is found goes into the field and is named, and is applied only when the person clicks.
  useEffect(() => {
    if (!source || source.kind !== 'pdf') return;
    let cancelled = false;
    setRatio(''); setError('');
    readSheetScales(source, s.sheet).then(scales => {
      if (cancelled) return;
      setFound({ key: lookupKey, scales, failed: false });
      // #249: with more than one printed scale the "one printed most" is a guess for the whole sheet, so nothing is pre-filled.
      const distinctFound = new Set(scales.map(sc => sc.denominator));
      if (scales[0] && distinctFound.size <= 1) setRatio(String(scales[0].denominator));
    }).catch(() => { if (!cancelled) setFound({ key: lookupKey, scales: [], failed: true }); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lookupKey, source?.kind]);
  // #208: After applying a printed scale, cross-check it against a printed dimension string on the sheet.
  useEffect(() => {
    if (!lockedPrinted || !source || source.kind !== 'pdf' || !checkKey) return;
    let cancelled = false;
    const knownScales = found?.key === lookupKey ? found.scales : [];
    verifySheetScaleAgainstDimensions(source, s.sheet, s.currentCalibration.metresPerUnit, knownScales)
      .then((result) => {
        if (!cancelled) setScaleCheck({ key: checkKey, result });
      })
      .catch(() => {
        if (!cancelled) setScaleCheck({ key: checkKey, result: null });
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkKey, found?.key]);
  const foundNote = found?.key !== lookupKey ? 'Looking for a printed scale on this sheet...'
    : found.failed ? 'The text of this sheet could not be read to look for a printed scale. Type the ratio printed on the drawing.'
      : printedScaleFoundNote(found.scales, ratio.trim().length > 0);
  // #249: the distinct scales printed on this sheet (1:75, 1:325 ...); more than one means no single sheet-wide scale is right for every view.
  const distinctScales = found?.key === lookupKey ? [...new Set(found.scales.map(sc => sc.denominator))].sort((a, b) => a - b) : [];
  const multiScale = distinctScales.length >= 2;
  const otherScaleNote = (chosen: number) => distinctScales.filter(o => o !== chosen).map(o => {
    const k = o / chosen;
    return `views drawn at 1:${o} will measure ${(k > 1 ? k : 1 / k).toFixed(2)}× too ${k > 1 ? 'short' : 'long'}`;
  }).join('; ');
  // U-11 delivery 3: the field takes 100, 1:100 or an imperial scale such as 1/4" = 1'-0" (read as 1:48).
  const typedScale = readPrintedScale(ratio);
  const needsRatio = !reviewed && !typedScale.ok;
  if (!source || source.kind !== 'pdf') return null;
  const sourceIdentity = { documentId: source.documentId, sha256: source.sha256 };
  const sheetZones = s.currentCalibration.scaleZones ?? [];
  const ntsZones = sheetZones.filter((z) => z.kind === 'nts');
  const calibratedZones = sheetZones.filter((z) => z.kind === 'calibrated');

  function applyZonePreset(preset: 'left' | 'right' | 'top' | 'bottom' | 'inset') {
    if (preset === 'left') setZoneBox({ x0: '0', y0: '0', x1: '0.5', y1: '1' });
    else if (preset === 'right') setZoneBox({ x0: '0.5', y0: '0', x1: '1', y1: '1' });
    else if (preset === 'top') setZoneBox({ x0: '0', y0: '0', x1: '1', y1: '0.5' });
    else if (preset === 'bottom') setZoneBox({ x0: '0', y0: '0.5', x1: '1', y1: '1' });
    else setZoneBox({ x0: '0.6', y0: '0.6', x1: '1', y1: '1' });
    setZoneError('');
  }

  function submitScaleZone() {
    setZoneError('');
    const parsedBox = scaleZoneBoxSchema.safeParse({
      x0: Number(zoneBox.x0),
      y0: Number(zoneBox.y0),
      x1: Number(zoneBox.x1),
      y1: Number(zoneBox.y1),
    });
    if (!parsedBox.success) {
      setZoneError(parsedBox.error.issues[0]?.message ?? 'Zone bounds must be normalized [0..1] with x1 > x0 and y1 > y0.');
      return;
    }
    const label = zoneLabel.trim() || (zoneKind === 'nts' ? `NTS region ${ntsZones.length + 1}` : `View ${calibratedZones.length + 1}`);
    if (zoneKind === 'nts') {
      const created = s.addNtsScaleZone({
        label,
        box: parsedBox.data,
        reason: zoneReason.trim() || 'Not to scale (NTS)',
      });
      if (!created) {
        setZoneError(useStudio.getState().calibrationError ?? 'Could not mark Not to Scale (NTS) zone.');
        return;
      }
      setZoneLabel('');
      return;
    }
    if (rasterConverted) {
      setZoneError('Printed scale ratios are unavailable for converted raster images. Use sheet two-point calibration.');
      return;
    }
    const parsedScale = readPrintedScale(zoneScale);
    if (!parsedScale.ok) {
      setZoneError('Enter a valid printed scale ratio for this zone (for example 50 for 1:50, or 1/4" = 1\'-0").');
      return;
    }
    const printed = parsedScale.imperial ? `${parsedScale.imperial} (1:${parsedScale.denominator})` : `1:${parsedScale.denominator}`;
    const created = s.addScaleZone({
      label,
      box: parsedBox.data,
      metresPerUnit: printedScaleMetresPerPoint(parsedScale.denominator),
      evidenceKind: 'printed-scale',
      printedDenominator: parsedScale.denominator,
      evidence: `Per-view printed scale ${printed} for "${label}" on sheet ${s.sheet + 1}.`,
    });
    if (!created) {
      setZoneError(useStudio.getState().calibrationError ?? 'Could not add calibrated scale zone.');
      return;
    }
    setZoneLabel('');
    setZoneScale('');
  }

  const scaleZonesControls = (
    <details className="calibration-zones-editor" data-testid="scale-zones-section">
      <summary>Per-view scale zones &amp; NTS guard ({sheetZones.length})</summary>
      <div className="calibration-zones-body" style={{ display: 'grid', gap: 6, marginTop: 6 }}>
        <span style={{ fontSize: 12 }}>
          Define distinct scale regions on a multi-scale sheet, or mark a diagram/detail as <strong>NTS (Not to scale)</strong> to block accidental takeoff measurements inside it.
        </span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          <button type="button" className="pill" aria-pressed={zoneKind === 'calibrated'} onClick={() => { setZoneKind('calibrated'); setZoneError(''); }}>Calibrated view</button>
          <button type="button" className="pill" aria-pressed={zoneKind === 'nts'} onClick={() => { setZoneKind('nts'); setZoneError(''); }}>Not to scale (NTS)</button>
        </div>
        <label>
          Zone label
          <input type="text" value={zoneLabel} maxLength={120} placeholder={zoneKind === 'nts' ? 'e.g. Detail C (NTS)' : 'e.g. Plan view 1:50'} onChange={(e) => setZoneLabel(e.target.value)} />
        </label>
        {zoneKind === 'calibrated' ? (
          <label>
            Zone scale 1:
            <input type="text" inputMode="decimal" value={zoneScale} placeholder={'50, or 1/4" = 1\'-0"'} onChange={(e) => setZoneScale(e.target.value)} />
          </label>
        ) : (
          <label>
            NTS reason
            <input type="text" value={zoneReason} maxLength={500} onChange={(e) => setZoneReason(e.target.value)} />
          </label>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          <button type="button" className="pill" onClick={() => applyZonePreset('left')}>Left half</button>
          <button type="button" className="pill" onClick={() => applyZonePreset('right')}>Right half</button>
          <button type="button" className="pill" onClick={() => applyZonePreset('top')}>Top half</button>
          <button type="button" className="pill" onClick={() => applyZonePreset('bottom')}>Bottom half</button>
          <button type="button" className="pill" onClick={() => applyZonePreset('inset')}>Bottom-right inset</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4 }}>
          <label>x0<input type="number" min={0} max={1} step={0.05} value={zoneBox.x0} onChange={(e) => setZoneBox({ ...zoneBox, x0: e.target.value })} /></label>
          <label>y0<input type="number" min={0} max={1} step={0.05} value={zoneBox.y0} onChange={(e) => setZoneBox({ ...zoneBox, y0: e.target.value })} /></label>
          <label>x1<input type="number" min={0} max={1} step={0.05} value={zoneBox.x1} onChange={(e) => setZoneBox({ ...zoneBox, x1: e.target.value })} /></label>
          <label>y1<input type="number" min={0} max={1} step={0.05} value={zoneBox.y1} onChange={(e) => setZoneBox({ ...zoneBox, y1: e.target.value })} /></label>
        </div>
        <button type="button" className="pill" data-testid="add-scale-zone-btn" onClick={submitScaleZone}>
          {zoneKind === 'nts' ? 'Mark NTS zone' : 'Add calibrated zone'}
        </button>
        {zoneError && <span role="alert" data-testid="scale-zone-error" style={{ color: '#8c2b1d', fontWeight: 600 }}>{safeErrorText(zoneError, '')}</span>}
        {sheetZones.length > 0 && (
          <ul style={{ display: 'grid', gap: 4, paddingLeft: 16, margin: 0 }}>
            {sheetZones.map((zone) => (
              <li key={zone.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span>
                  <strong>{zone.label}</strong>{' '}
                  ({zone.kind === 'nts' ? `NTS: ${zone.reason}` : zone.printedDenominator ? `1:${zone.printedDenominator}` : `${zone.metresPerUnit.toPrecision(4)} m/unit`})
                </span>
                <button type="button" className="pill" onClick={() => s.removeScaleZone(zone.id)}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );

  if (s.currentCalibration.locked && s.currentCalibration.coordinateSpace === 'source-page-v1') {
    const candidate = s.currentCalibration.candidates.find(item => item.id === s.currentCalibration.selectedCandidateId);
    if (candidate?.provenance.method !== 'printed PDF scale' && candidate?.provenance.method !== 'X-Ray engine verified scale') {
      return part === "ready" ? null : <section className="integrity-notice printed-scale-action" aria-label="Per-view scale zones">{scaleZonesControls}</section>;
    }
    if (part === "apply") {
      return <section className="integrity-notice printed-scale-action" aria-label="Per-view scale zones">{scaleZonesControls}</section>;
    }
    const drawing = s.pane === 'sketch';
    const activeCheck = scaleCheck?.key === checkKey ? scaleCheck.result : null;
    const appliedDenominator = Math.round(s.currentCalibration.metresPerUnit * 72 / 0.0254);
    return <section className="integrity-notice printed-scale-ready" role="status">
      <strong>Scale set: 1:{appliedDenominator} · Sheet {s.sheet + 1}</strong>
      {sheetZones.length > 0 && (
        <span data-testid="printed-scale-zones-summary">
          Active zones: {calibratedZones.length} calibrated, {ntsZones.length} NTS (measurements inside NTS zones are blocked).
        </span>
      )}
      {multiScale && (
        <span role="alert" data-testid="printed-scale-multi-warning" style={{ fontWeight: 600, color: '#8c2b1d' }}>
          This scale covers the whole sheet, but the sheet prints {distinctScales.map(d => `1:${d}`).join(' and ')}: {otherScaleNote(appliedDenominator)}. Calibrate each other view with two points on a known dimension before measuring it.
        </span>
      )}
      {activeCheck && (
        <span
          role={activeCheck.status === 'warning' ? 'alert' : 'status'}
          data-testid="printed-scale-crosscheck"
          data-scale-check-status={activeCheck.status}
          style={{
            fontWeight: 600,
            color: activeCheck.status === 'warning' ? '#8c2b1d' : '#1b5e36',
          }}
        >
          {activeCheck.message}
        </span>
      )}
      <span>{drawing ? 'Choose Draw on this sheet, click points on the plan, then Commit trace.' : 'Choose Measure a run, click the start and end on the plan, then Finish trace.'}</span>
      <button className="pill" type="button" onClick={() => s.setTool(drawing ? 'sketch' : 'length')}>{drawing ? 'Draw on this sheet' : 'Measure a run'}</button>
    </section>;
  }
  if (part === "ready") return null;
  // #234: Block printed-scale shortcuts on raster-converted images (PNG/JPEG screenshots have no known paper size).
  if (rasterConverted) {
    return (
      <section
        className="integrity-notice printed-scale-action"
        aria-label="Printed scale unavailable for imported image"
        data-testid="raster-printed-scale-blocked"
        role="status"
      >
        <strong>Printed scale is unavailable for an imported image</strong>
        <span>
          This sheet was converted from an image (PNG/JPEG), so its original paper size (such as A3 or A1) is unknown.
          Applying a printed scale like 1:100 would produce wrong measurements. Use two-point calibration against a printed
          dimension or scale bar above instead.
        </span>
        <button
          className="pill"
          type="button"
          disabled
          title="Printed scale cannot be applied to an image-converted sheet. Use two-point calibration instead."
        >
          Apply printed scale
        </button>
      </section>
    );
  }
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
    {!reviewed && multiScale && (
      <span role="alert" data-testid="printed-scale-multiple" style={{ display: 'grid', gap: 6, fontWeight: 600, color: '#8c2b1d' }}>
        <span>This sheet prints more than one scale ({distinctScales.map(d => `1:${d}`).join(', ')}), so no single sheet-wide scale is right for every view. Pick the scale of the view you are about to measure, or calibrate each view with two points on a known dimension.</span>
        <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
          {distinctScales.map(d => (
            <button key={d} className="pill" type="button" aria-pressed={ratio === String(d)} data-printed-scale-choice={d} onClick={() => setRatio(String(d))}>The view I am measuring is 1:{d}</button>
          ))}
        </span>
        {typedScale.ok && <span style={{ fontWeight: 400 }}>If you apply 1:{typedScale.denominator} to the whole sheet, {otherScaleNote(typedScale.denominator)}.</span>}
      </span>
    )}
    <button className="pill" type="button" disabled={needsRatio} title={needsRatio ? 'Enter the printed ratio first.' : undefined} onClick={apply}>{reviewed ? `Use drawing scale 1:${reviewed.denominator}` : 'Apply printed scale'}</button>
    {needsRatio && <span data-testid="printed-scale-needs-ratio">Enter the printed ratio (for example 100 for 1:100, or 1/4" = 1'-0") and the button applies it.</span>}
    {error && <span role="alert">{safeErrorText(error, "")}</span>}
    {scaleZonesControls}
  </section>;
}
