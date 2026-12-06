import { useState } from "react";
import { solveCantileverFrameAnalysis, type FrameAnalysisError, type FrameAnalysisResult } from "./frameAnalysis";
import { FrameDiagrams } from "./FrameDiagrams";

export function FrameAnalysisPanel({ disabled }: { disabled?: boolean }) {
  const [memberId, setMemberId] = useState("COL-1");
  const [lateralLoadKn, setLateralLoadKn] = useState("10");
  const [axialLoadKn, setAxialLoadKn] = useState("100");
  const [heightM, setHeightM] = useState("3");
  const [eiKnM2, setEiKnM2] = useState("10000");
  const [sourceReference, setSourceReference] = useState("Reference frame calculation sheet rev A");
  const [result, setResult] = useState<FrameAnalysisResult | FrameAnalysisError | null>(null);

  const run = () => {
    setResult(
      solveCantileverFrameAnalysis({
        memberId,
        lateralLoadKn: Number(lateralLoadKn),
        axialLoadKn: Number(axialLoadKn),
        heightM: Number(heightM),
        flexuralRigidityKnM2: Number(eiKnM2),
        sourceReference,
      }),
    );
  };

  return (
    <section className="industry-form" aria-label="Linear and second-order frame analysis" data-frame-analysis-panel="true">
      <fieldset disabled={disabled}>
        <legend>Linear &amp; second-order (P-Delta) frame analysis</legend>
        <p className="industry-note">
          Exact closed-form Euler-Bernoulli cantilever column forces and displacements. Refuses axial loads at or above Euler buckling load P_cr.
        </p>
        <label>
          Member ID
          <input aria-label="Frame member ID" value={memberId} onChange={(e) => setMemberId(e.target.value)} />
        </label>
        <label>
          Lateral load H (kN)
          <input aria-label="Lateral load H (kN)" value={lateralLoadKn} onChange={(e) => setLateralLoadKn(e.target.value)} />
        </label>
        <label>
          Axial load P (kN)
          <input aria-label="Axial load P (kN)" value={axialLoadKn} onChange={(e) => setAxialLoadKn(e.target.value)} />
        </label>
        <label>
          Height L (m)
          <input aria-label="Height L (m)" value={heightM} onChange={(e) => setHeightM(e.target.value)} />
        </label>
        <label>
          Flexural rigidity EI (kN·m²)
          <input aria-label="Flexural rigidity EI" value={eiKnM2} onChange={(e) => setEiKnM2(e.target.value)} />
        </label>
        <label>
          Source reference
          <input aria-label="Frame source reference" value={sourceReference} onChange={(e) => setSourceReference(e.target.value)} />
        </label>
        <div className="industry-actions">
          <button type="button" onClick={run}>Run frame analysis</button>
          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent("xray:open-engineering-3d", { detail: { discipline: "structural" } })
              )
            }
          >
            Open 3D Structural Studio
          </button>
        </div>
      </fieldset>

      {result && !result.ok && (
        <p className="industry-error" role="alert" data-frame-analysis-error="true">{result.error}</p>
      )}
      {result?.ok && (
        <section className="industry-result" aria-label="Frame analysis result" data-frame-analysis-result="true">
          <h4>{result.memberId} — 1st-Order &amp; 2nd-Order (P-Delta) Results</h4>
          <p className="industry-note">Source: {result.sourceReference}. Status: draft, unverified.</p>
          <FrameDiagrams
            result={result}
            heightM={Number(heightM) || 3}
            axialLoadKn={Number(axialLoadKn) || 100}
          />
          <table>
            <tbody>
              <tr><th>Base shear V</th><td>{result.baseShearKn} kN</td></tr>
              <tr><th>1st-order base moment M1</th><td>{result.firstOrderMomentKnM} kN·m</td></tr>
              <tr><th>1st-order displacement δ1</th><td>{result.firstOrderDisplacementMm} mm</td></tr>
              <tr><th>Euler buckling load P_cr</th><td>{result.eulerCriticalLoadKn} kN</td></tr>
              <tr><th>P-Delta amplification B2</th><td>{result.amplificationFactor}</td></tr>
              <tr><th>2nd-order displacement δ2</th><td>{result.secondOrderDisplacementMm} mm</td></tr>
              <tr><th>2nd-order base moment M2</th><td>{result.secondOrderMomentKnM} kN·m</td></tr>
            </tbody>
          </table>
        </section>
      )}
    </section>
  );
}
