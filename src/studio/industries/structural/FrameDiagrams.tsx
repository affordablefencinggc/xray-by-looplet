import type { FrameAnalysisResult } from "./frameAnalysis";

export interface FrameDiagramsProps {
  result: FrameAnalysisResult;
  heightM: number;
  axialLoadKn: number;
}

/**
 * Precision Structural Engineering Calculation Diagrams (S-04) on crisp architectural sheet:
 * - Panel 1: Cantilever Deflected Shape (1st-Order Euler-Bernoulli cubic vs 2nd-Order P-Delta amplified)
 * - Panel 2: Shear Force Diagram V(x)
 * - Panel 3: Bending Moment Diagram M1(x) vs M2(x) P-Delta envelope
 */
export function FrameDiagrams({ result, heightM, axialLoadKn }: FrameDiagramsProps) {
  const L = Math.max(0.5, heightM);
  const H = result.baseShearKn;
  const M1 = result.firstOrderMomentKnM;
  const M2 = result.secondOrderMomentKnM;
  const d1 = result.firstOrderDisplacementMm;
  const d2 = result.secondOrderDisplacementMm;
  const ratioPct = Math.min(100, Math.max(0, result.stabilityRatio * 100));

  // Shared vertical column axis geometry in SVG space
  const topY = 54;
  const botY = 236;
  const spanY = botY - topY;
  const samples = 24;

  // Normalized deflection curves: y(xi) = 0.5 * xi^2 * (3 - xi) where xi = z / L in [0, 1]
  const maxDisp = Math.max(Math.abs(d2), Math.abs(d1), 0.001);
  const dispScaleX = 64 / maxDisp;
  const colX = 110;

  const curvePoints = (tipDispMm: number) => {
    const pts: string[] = [];
    for (let i = 0; i <= samples; i++) {
      const xi = i / samples;
      const shape = 0.5 * xi * xi * (3 - xi);
      const x = colX + tipDispMm * shape * dispScaleX;
      const y = botY - xi * spanY;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(" ");
  };

  // Bending moment curves
  const bmdBaseX = 478;
  const maxMom = Math.max(Math.abs(M2), Math.abs(M1), 0.001);
  const momScaleX = 110 / maxMom;

  const bmd1Poly = (() => {
    const pts: string[] = [`${bmdBaseX},${topY}`];
    for (let i = samples; i >= 0; i--) {
      const xi = i / samples;
      const m = M1 * (1 - xi);
      pts.push(`${(bmdBaseX + m * momScaleX).toFixed(1)},${(botY - xi * spanY).toFixed(1)}`);
    }
    pts.push(`${bmdBaseX},${botY}`);
    return pts.join(" ");
  })();

  const bmd2Poly = (() => {
    const pts: string[] = [`${bmdBaseX},${topY}`];
    for (let i = samples; i >= 0; i--) {
      const xi = i / samples;
      const shape = 0.5 * xi * xi * (3 - xi);
      const deltaAtXiM = (d2 / 1000) * shape;
      const deltaTipM = d2 / 1000;
      const m2 = M1 * (1 - xi) + axialLoadKn * (deltaTipM - deltaAtXiM);
      pts.push(`${(bmdBaseX + m2 * momScaleX).toFixed(1)},${(botY - xi * spanY).toFixed(1)}`);
    }
    pts.push(`${bmdBaseX},${botY}`);
    return pts.join(" ");
  })();

  // Shear force rectangle V(x) = H
  const sfdBaseX = 296;
  const sfdWidth = Math.sign(H || 1) * 74;

  return (
    <div
      data-frame-diagrams="true"
      style={{
        marginTop: "12px",
        marginBottom: "12px",
        borderRadius: "10px",
        border: "1px solid var(--color-line, #d4cbb8)",
        background: "#ffffff",
        color: "#1c1812",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
          padding: "7px 12px",
          background: "#faf8f3",
          borderBottom: "1px solid #d4cbb8",
          fontSize: "11.5px",
        }}
      >
        <strong style={{ color: "#1c1812" }}>
          {result.memberId} — Structural Engineering Diagrams (Deflected Shape, SFD &amp; BMD)
        </strong>
        <span style={{ fontSize: "11px", color: "#6b6256" }}>
          Stability P / P_cr: <b style={{ color: ratioPct > 50 ? "#b45309" : "#0f766e" }}>{ratioPct.toFixed(2)}%</b> · B₂ ={" "}
          <b style={{ color: "#075985" }}>{result.amplificationFactor.toFixed(4)}</b>
        </span>
      </div>

      <svg
        viewBox="0 0 660 304"
        style={{ width: "100%", height: "auto", display: "block" }}
        aria-label="Structural deflected shape, shear force diagram, and bending moment diagram"
      >
        <defs>
          <pattern id="fixed-base-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#e7e1d4" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#6b6256" strokeWidth="1.2" />
          </pattern>
          <pattern id="sfd-hatch" width="7" height="7" patternUnits="userSpaceOnUse">
            <rect width="7" height="7" fill="#f0fdfa" />
            <line x1="0" y1="3.5" x2="7" y2="3.5" stroke="#0f766e" strokeOpacity="0.32" strokeWidth="1" />
          </pattern>
          <pattern id="bmd-hatch" width="7" height="7" patternUnits="userSpaceOnUse">
            <rect width="7" height="7" fill="#fef3c7" />
            <line x1="0" y1="3.5" x2="7" y2="3.5" stroke="#b45309" strokeOpacity="0.32" strokeWidth="1" />
          </pattern>
          <marker id="arrow-steel" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#075985" />
          </marker>
          <marker id="arrow-crimson" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#b91c1c" />
          </marker>
        </defs>

        <rect x="6" y="6" width="648" height="270" fill="none" stroke="#e7e1d4" strokeWidth="1" />

        {/* Subtle warm drafting elevation grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
          const y = botY - frac * spanY;
          return (
            <g key={idx}>
              <line x1="42" y1={y} x2="640" y2={y} stroke="#ebe4d4" strokeWidth="1" />
              <text x="36" y={y + 3} fill="#6b6256" fontSize="9.5" textAnchor="end">
                {(frac * L).toFixed(1)}m
              </text>
            </g>
          );
        })}

        {/* === PANEL 1: DEFLECTED SHAPE (1ST VS 2ND ORDER P-DELTA) === */}
        <text x="132" y="22" fill="#1c1812" fontSize="11" fontWeight="700" textAnchor="middle">
          1. Deflected Shape (P-Δ)
        </text>
        {/* Fixed support concrete block */}
        <rect x={colX - 30} y={botY} width="60" height="14" fill="url(#fixed-base-hatch)" stroke="#5c5347" strokeWidth="1.2" />
        <line x1={colX - 34} y1={botY} x2={colX + 34} y2={botY} stroke="#1c1812" strokeWidth="2" />

        {/* Undeformed column centerline */}
        <line x1={colX} y1={topY} x2={colX} y2={botY} stroke="#aea493" strokeWidth="1.4" strokeDasharray="4 4" />

        {/* 1st-order deflected curve */}
        <polyline
          points={curvePoints(d1)}
          fill="none"
          stroke="#075985"
          strokeWidth="2"
          strokeDasharray="5 3"
        />
        {/* 2nd-order P-Delta deflected curve */}
        <polyline
          points={curvePoints(d2)}
          fill="none"
          stroke="#b45309"
          strokeWidth="3"
        />

        {/* Applied lateral load H arrow */}
        <line
          x1={colX - 42}
          y1={topY}
          x2={colX - 6}
          y2={topY}
          stroke="#075985"
          strokeWidth="2.2"
          markerEnd="url(#arrow-steel)"
        />
        <text x={colX - 44} y={topY - 6} fill="#075985" fontSize="9.5" fontWeight="700">
          H = {H} kN
        </text>

        {/* Applied axial load P arrow */}
        <line
          x1={colX + d2 * dispScaleX}
          y1={topY - 28}
          x2={colX + d2 * dispScaleX}
          y2={topY - 4}
          stroke="#b91c1c"
          strokeWidth="2.2"
          markerEnd="url(#arrow-crimson)"
        />
        <text x={colX + d2 * dispScaleX + 6} y={topY - 18} fill="#b91c1c" fontSize="9.5" fontWeight="700">
          P = {axialLoadKn} kN
        </text>

        {/* Tip node dots & displacement callouts */}
        <circle cx={colX + d1 * dispScaleX} cy={topY} r="3.2" fill="#075985" />
        <circle cx={colX + d2 * dispScaleX} cy={topY} r="4" fill="#b45309" stroke="#ffffff" strokeWidth="1.2" />
        <text x={colX + d2 * dispScaleX + 8} y={topY + 14} fill="#92400e" fontSize="9.5" fontWeight="700">
          δ₂ = {d2.toFixed(2)} mm
        </text>
        <text x={colX + d2 * dispScaleX + 8} y={topY + 27} fill="#075985" fontSize="9" fontWeight="600">
          δ₁ = {d1.toFixed(2)} mm
        </text>

        {/* === PANEL 2: SHEAR FORCE DIAGRAM V(x) === */}
        <text x={sfdBaseX + 34} y="22" fill="#1c1812" fontSize="11" fontWeight="700" textAnchor="middle">
          2. Shear Force V(x)
        </text>
        <rect
          x={sfdWidth >= 0 ? sfdBaseX : sfdBaseX + sfdWidth}
          y={topY}
          width={Math.abs(sfdWidth)}
          height={spanY}
          fill="url(#sfd-hatch)"
          stroke="#0f766e"
          strokeWidth="2"
        />
        <line x1={sfdBaseX} y1={topY - 8} x2={sfdBaseX} y2={botY + 10} stroke="#1c1812" strokeWidth="1.6" />
        <text
          x={sfdBaseX + sfdWidth / 2}
          y={(topY + botY) / 2}
          fill="#0f766e"
          fontSize="11"
          fontWeight="700"
          textAnchor="middle"
          style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}
        >
          +{H.toFixed(1)} kN
        </text>
        <text x={sfdBaseX + sfdWidth + 6} y={botY - 4} fill="#5c5347" fontSize="9" fontWeight="600">
          V_base = {H.toFixed(1)} kN
        </text>

        {/* === PANEL 3: BENDING MOMENT DIAGRAM M1(x) vs M2(x) === */}
        <text x={bmdBaseX + 56} y="22" fill="#1c1812" fontSize="11" fontWeight="700" textAnchor="middle">
          3. Bending Moment M(x)
        </text>
        <polygon points={bmd2Poly} fill="url(#bmd-hatch)" stroke="#b45309" strokeWidth="2.2" />
        <polygon points={bmd1Poly} fill="rgba(7, 89, 133, 0.1)" stroke="#075985" strokeWidth="1.6" strokeDasharray="4 3" />
        <line x1={bmdBaseX} y1={topY - 8} x2={bmdBaseX} y2={botY + 10} stroke="#1c1812" strokeWidth="1.6" />

        <text
          x={bmdBaseX + 10}
          y={topY + 4}
          fill="#6b6256"
          fontSize="9"
          fontWeight="600"
          style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}
        >
          0 kN·m
        </text>
        <text x={bmdBaseX + M2 * momScaleX} y={botY + 15} fill="#92400e" fontSize="10" fontWeight="700" textAnchor="end">
          M₂ = {M2.toFixed(2)} kN·m
        </text>
        <text x={bmdBaseX + M1 * momScaleX} y={botY + 27} fill="#075985" fontSize="9" fontWeight="600" textAnchor="end">
          M₁ = {M1.toFixed(2)} kN·m
        </text>

        {/* Footer Legend Strip */}
        <rect x="0" y="278" width="660" height="26" fill="#f2ede3" />
        <g transform="translate(24, 294)">
          <line x1="0" y1="-3" x2="18" y2="-3" stroke="#075985" strokeWidth="2" strokeDasharray="4 2" />
          <text x="24" y="0" fill="#1c1812" fontSize="9.5" fontWeight="600">1st-Order Linear (δ₁, M₁)</text>
          <line x1="175" y1="-3" x2="193" y2="-3" stroke="#b45309" strokeWidth="2.5" />
          <text x="199" y="0" fill="#1c1812" fontSize="9.5" fontWeight="600">2nd-Order P-Delta (δ₂, M₂)</text>
          <rect x="360" y="-8" width="12" height="10" fill="url(#sfd-hatch)" stroke="#0f766e" />
          <text x="378" y="0" fill="#1c1812" fontSize="9.5" fontWeight="600">Shear V(x)</text>
          <text x="458" y="0" fill="#6b6256" fontSize="9.5" fontWeight="600">P_cr = {result.eulerCriticalLoadKn.toFixed(1)} kN</text>
        </g>
      </svg>
    </div>
  );
}
