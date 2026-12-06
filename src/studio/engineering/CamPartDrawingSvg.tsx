import type { GcodeSimulationReport, ParametricPlateResult } from "../manufacturingCad";

export interface CamPartDrawingSvgProps {
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  holeDiameterMm: number;
  filletRadiusMm: number;
  plate: ParametricPlateResult;
  sim: GcodeSimulationReport;
}

/**
 * Third-Angle Orthographic Fabrication Drawing (Top View + Projected Front Section A-A).
 * Displays scaled corner fillets, through-bore hole, dash-dot centerlines, CNC G01 contour
 * path, witness dimension lines, hatched steel section, and title/tolerance strip.
 */
export function CamPartDrawingSvg({
  lengthMm,
  widthMm,
  thicknessMm,
  holeDiameterMm,
  filletRadiusMm,
  plate,
  sim,
}: CamPartDrawingSvgProps) {
  const scale = 1.55; // 200mm -> 310px, 100mm -> 155px
  const topX = 66;
  const topY = 48;
  const topW = lengthMm * scale;
  const topH = widthMm * scale;
  const rPx = Math.min(filletRadiusMm * scale, Math.min(topW, topH) * 0.45);
  const holeRPx = Math.min((holeDiameterMm / 2) * scale, Math.min(topW, topH) * 0.44);
  const cx = topX + topW / 2;
  const cy = topY + topH / 2;

  // Projected Section A-A directly on right side
  const secX = 434;
  const secW = widthMm * 1.45;
  const secH = Math.max(14, thicknessMm * 2.4);
  const secY = cy - secH / 2;
  const secHoleR = Math.min((holeDiameterMm / 2) * 1.45, secW * 0.44);
  const secCx = secX + secW / 2;

  // G01 CNC pocket contour rectangle inset 16mm from edges
  const cncInset = 16 * scale;

  return (
    <div
      data-cam-orthographic-drawing="true"
      style={{
        borderRadius: "10px",
        border: "1px solid var(--color-line, #cbd5e1)",
        background: "#ffffff",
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
          background: "#f8fafc",
          borderBottom: "1px solid #e2e8f0",
          fontSize: "11.5px",
          color: "#0f172a",
        }}
      >
        <strong>Orthographic Fabrication Drawing E-E — Top Plan &amp; Projected Section A-A (Third-Angle · mm)</strong>
        <span style={{ fontSize: "11px", color: plate.ok ? "#047857" : "#b91c1c", fontWeight: 600 }}>
          {plate.ok ? `200 × 100 × ${thicknessMm} mm Mild Steel · Ø${holeDiameterMm} THRU · 4× R${filletRadiusMm}` : "Geometry Margin Violation"}
        </span>
      </div>

      <svg
        viewBox="0 0 640 278"
        style={{ width: "100%", height: "auto", display: "block" }}
        aria-label="Third-angle orthographic CNC fabrication drawing"
      >
        <defs>
          <pattern id="cam-steel" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#e2e8f0" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#475569" strokeWidth="1" />
          </pattern>
          <marker id="cam-arr" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 1 L8 4 L0 7 z" fill="#0f172a" />
          </marker>
        </defs>

        <rect x="8" y="8" width="624" height="238" fill="none" stroke="#cbd5e1" strokeWidth="1" />

        {/* === TOP ORTHOGRAPHIC VIEW === */}
        <text x={cx} y="24" fill="#0f172a" fontSize="10" fontWeight="700" textAnchor="middle">
          TOP VIEW (SCALE 1:2)
        </text>

        {/* Rounded-fillet machined plate outline */}
        <rect
          x={topX}
          y={topY}
          width={topW}
          height={topH}
          rx={rPx}
          ry={rPx}
          fill={plate.ok ? "#f8fafc" : "#fef2f2"}
          stroke={plate.ok ? "#0f172a" : "#dc2626"}
          strokeWidth="2"
        />

        {/* G01 CNC Toolpath Contour Overlay (dashed amber) */}
        <rect
          x={topX + cncInset}
          y={topY + cncInset}
          width={topW - cncInset * 2}
          height={topH - cncInset * 2}
          fill="none"
          stroke="#d97706"
          strokeWidth="1.4"
          strokeDasharray="6 3"
        />

        {/* Dash-Dot Centerlines */}
        <line x1={topX - 14} y1={cy} x2={topX + topW + 14} y2={cy} stroke="#0284c7" strokeWidth="0.9" strokeDasharray="10 3 2 3" />
        <line x1={cx} y1={topY - 12} x2={cx} y2={topY + topH + 12} stroke="#0284c7" strokeWidth="0.9" strokeDasharray="10 3 2 3" />

        {/* Through-Bore Hole */}
        <circle
          cx={cx}
          cy={cy}
          r={holeRPx}
          fill="#ffffff"
          stroke={plate.ok ? "#0f172a" : "#dc2626"}
          strokeWidth="1.8"
        />

        {/* Section Cut Line A-A across plate */}
        <line x1={cx} y1={topY - 16} x2={cx} y2={topY + topH + 16} stroke="#dc2626" strokeWidth="1.2" strokeDasharray="8 4" opacity="0.65" />
        <text x={cx + 5} y={topY - 6} fill="#dc2626" fontSize="9.5" fontWeight="700">A</text>
        <text x={cx + 5} y={topY + topH + 15} fill="#dc2626" fontSize="9.5" fontWeight="700">A</text>

        {/* Horizontal Length Dimension (200.0 mm) */}
        <line x1={topX} y1={topY + topH + 26} x2={topX + topW} y2={topY + topH + 26} stroke="#0f172a" strokeWidth="1.1" markerStart="url(#cam-arr)" markerEnd="url(#cam-arr)" />
        <line x1={topX} y1={topY + topH + 4} x2={topX} y2={topY + topH + 31} stroke="#64748b" strokeWidth="0.7" />
        <line x1={topX + topW} y1={topY + topH + 4} x2={topX + topW} y2={topY + topH + 31} stroke="#64748b" strokeWidth="0.7" />
        <text x={cx} y={topY + topH + 23} fill="#0f172a" fontSize="9.5" fontWeight="700" textAnchor="middle" style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}>
          {lengthMm.toFixed(1)} mm
        </text>

        {/* Vertical Width Dimension (100.0 mm) */}
        <line x1={topX - 24} y1={topY} x2={topX - 24} y2={topY + topH} stroke="#0f172a" strokeWidth="1.1" markerStart="url(#cam-arr)" markerEnd="url(#cam-arr)" />
        <line x1={topX - 29} y1={topY} x2={topX - 4} y2={topY} stroke="#64748b" strokeWidth="0.7" />
        <line x1={topX - 29} y1={topY + topH} x2={topX - 4} y2={topY + topH} stroke="#64748b" strokeWidth="0.7" />
        <text x={topX - 28} y={cy + 3} fill="#0f172a" fontSize="9.5" fontWeight="700" textAnchor="end">
          {widthMm.toFixed(0)}
        </text>

        {/* Bore & Fillet Leaders */}
        <line x1={cx + holeRPx * 0.72} y1={cy - holeRPx * 0.72} x2={topX + topW - 18} y2={topY + 14} stroke="#0f172a" strokeWidth="0.9" />
        <text x={topX + topW - 14} y={topY + 12} fill="#0f172a" fontSize="9" fontWeight="700" style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}>
          Ø{holeDiameterMm.toFixed(1)} THRU
        </text>
        <text x={topX + 10} y={topY + 14} fill="#0369a1" fontSize="8.8" fontWeight="700">
          4× R{filletRadiusMm.toFixed(1)}
        </text>
        <text x={topX + cncInset + 6} y={topY + topH - cncInset - 5} fill="#b45309" fontSize="8.3" fontWeight="600">
          G01 Contour Pass (Z−4.0)
        </text>

        {/* === PROJECTED SECTION A-A === */}
        <text x={secCx} y="24" fill="#0f172a" fontSize="10" fontWeight="700" textAnchor="middle">
          SECTION A-A
        </text>
        {/* Left & Right Solid Hatched Cross-Section Halves */}
        <rect x={secX} y={secY} width={Math.max(6, secW / 2 - secHoleR)} height={secH} fill="url(#cam-steel)" stroke="#0f172a" strokeWidth="1.8" />
        <rect x={secCx + secHoleR} y={secY} width={Math.max(6, secW / 2 - secHoleR)} height={secH} fill="url(#cam-steel)" stroke="#0f172a" strokeWidth="1.8" />
        {/* Open bore top & bottom edges */}
        <line x1={secCx - secHoleR} y1={secY} x2={secCx + secHoleR} y2={secY} stroke="#94a3b8" strokeWidth="0.9" strokeDasharray="3 2" />
        <line x1={secCx - secHoleR} y1={secY + secH} x2={secCx + secHoleR} y2={secY + secH} stroke="#94a3b8" strokeWidth="0.9" strokeDasharray="3 2" />
        <line x1={secCx} y1={secY - 14} x2={secCx} y2={secY + secH + 14} stroke="#0284c7" strokeWidth="0.9" strokeDasharray="8 3 2 3" />

        {/* Thickness Dimension */}
        <line x1={secX + secW + 16} y1={secY} x2={secX + secW + 16} y2={secY + secH} stroke="#0f172a" strokeWidth="1" markerStart="url(#cam-arr)" markerEnd="url(#cam-arr)" />
        <text x={secX + secW + 22} y={secY + secH / 2 + 3} fill="#0f172a" fontSize="9.2" fontWeight="700">
          T = {thicknessMm}
        </text>

        {/* General Tolerance Block */}
        <rect x={secX} y="182" width="184" height="52" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1" />
        <text x={secX + 8} y="196" fill="#0f172a" fontSize="8.5" fontWeight="700">MATERIAL: AS/NZS 3678 Gr250 STEEL</text>
        <text x={secX + 8} y="209" fill="#334155" fontSize="8.3">GENERAL TOLERANCE: ±0.10 mm</text>
        <text x={secX + 8} y="222" fill="#334155" fontSize="8.3">FINISH: Ra 3.2 µm · DEBURR ALL EDGES</text>

        {/* Bottom CAM Summary Strip */}
        <rect x="0" y="252" width="640" height="26" fill="#f1f5f9" />
        <text x="14" y="269" fill="#0f172a" fontSize="9.2" fontWeight="600">
          {plate.ok
            ? `Net Volume: ${plate.volumeMm3.toFixed(0)} mm³ · Steel Mass: ${plate.massKg.toFixed(3)} kg · Cut Path: ${sim.cutDistanceMm.toFixed(0)} mm · Cycle: ${sim.cycleTimeMin.toFixed(2)} min · G-Code Audit: ${sim.ok ? "PASS (0 collisions)" : "BLOCKED"}`
            : `Regeneration Blocked (${plate.failedFeature}): ${plate.reason}`}
        </text>
      </svg>
    </div>
  );
}
