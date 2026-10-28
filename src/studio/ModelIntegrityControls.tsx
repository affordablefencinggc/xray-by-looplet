import { useState } from "react";
import { analyzeModelIntegrity, type ModelIntegrityFinding, type ModelIntegrityMesh, type ModelIntegrityReport } from "./modelIntegrity.ts";

export function ModelIntegrityControls(props: {
  meshes: readonly ModelIntegrityMesh[];
  units?: string;
  tolerance?: number;
  isolated?: boolean;
  onIsolate?: (finding: ModelIntegrityFinding) => void;
  onClearIsolation?: () => void;
}) {
  const { meshes, units = "model units", tolerance = 0.001, isolated = false, onIsolate, onClearIsolation } = props;
  const [report, setReport] = useState<ModelIntegrityReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = () => {
    setError(null);
    try { setReport(analyzeModelIntegrity(meshes, { tolerance })); }
    catch (failure) { setReport(null); setError(failure instanceof Error ? failure.message : String(failure)); }
  };

  return <section className="building-part-evidence mt-3" aria-label="3D model integrity" data-testid="model-integrity-controls">
    <header className="flex items-center justify-between gap-2">
      <b>Geometry integrity check</b>
      <button type="button" className="pill" disabled={!meshes.length} onClick={run}>Check mesh</button>
    </header>
    <p>This review checks for small detached face groups and same-facing duplicate triangle faces whose corners match within {tolerance} {units}. Findings need a person to inspect them; this is not a structural or code-compliance check.</p>
    {!meshes.length && <p role="status">No triangle mesh is available for this model.</p>}
    {error && <p role="alert">{error}</p>}
    {isolated && onClearIsolation && <button type="button" className="pill" onClick={onClearIsolation}>Show full model</button>}
    {report && <div data-testid="model-integrity-results" aria-live="polite">
      <p role="status">Checked {report.scannedFaces.toLocaleString()} faces; skipped {report.skippedFaces.toLocaleString()} degenerate or invalid faces. Tolerance: {report.tolerance} {units}.</p>
      {report.warnings.map((warning, index) => <p role="status" key={`${index}:${warning}`}>{warning}</p>)}
      {!report.findings.length && <p role="status">No possible floating faces or duplicate surfaces were found in the checked faces.</p>}
      {report.findings.length > 0 && <ul className="space-y-2" aria-label="Geometry findings">
        {report.findings.map(finding => <li key={finding.id} className="rounded border border-line p-2" data-testid="model-integrity-finding" data-finding-kind={finding.kind}>
          <p>{finding.message}</p>
          {onIsolate && <button type="button" className="pill" onClick={() => onIsolate(finding)}>Isolate and highlight</button>}
        </li>)}
      </ul>}
    </div>}
  </section>;
}
