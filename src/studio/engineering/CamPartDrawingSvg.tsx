import type { GcodeSimulationReport, ParametricPlateResult } from "../manufacturingCad";

export interface CamPartDrawingSvgProps {
  lengthMm: number;
  widthMm: number;
  thicknessMm: number;
  holeDiameterMm: number;
  filletRadiusMm: number;
  plate: ParametricPlateResult;
  sim: GcodeSimulationReport;
  stepoverPct?: number;
  jurisdiction?: "AU" | "NZ";
}

/**
 * Third-Angle Orthographic Fabrication Drawing (Top View + Projected Front Section A-A).
 * Displays scaled corner fillets, through-bore hole, dash-dot centerlines, multi-pass CNC G01
 * stepover contour paths, witness dimension lines, hatched steel section, and title/tolerance strip.
 */
export function CamPartDrawingSvg({
  lengthMm,
  widthMm,
  thicknessMm,
  holeDiameterMm,
  filletRadiusMm,
  plate,
  sim,
  stepoverPct = 50,
  jurisdiction = "AU",
}: CamPartDrawingSvgProps) {
  const isNz = jurisdiction === "NZ";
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

  // Multi-pass G01 CNC pocket contour insets based on Ø10 endmill radial stepover
  const toolDiameterMm = 10;
  const clampedPct = Math.max(20, Math.min(85, stepoverPct));
  const stepoverMm = Math.round(((toolDiameterMm * clampedPct) / 100) * 100) / 100;
  const outerInsetMm = 16;
  const maxPocketInsetMm = Math.min(
    Math.min(lengthMm, widthMm) * 0.36,
    widthMm / 2 - Math.max(12, holeDiameterMm / 2) - toolDiameterMm * 0.5
  );
  const passInsetsMm: number[] = [outerInsetMm];
  if (maxPocketInsetMm > outerInsetMm + stepoverMm * 0.5) {
    let nextInset = outerInsetMm + stepoverMm;
    while (nextInset <= maxPocketInsetMm + 1e-6 && passInsetsMm.length < 10) {
      passInsetsMm.push(Math.round(nextInset * 100) / 100);
      nextInset += stepoverMm;
    }
  }
  const cncInset = outerInsetMm * scale;

  return (
    <div
      data-cam-orthographic-drawing="true"
      style={{
        borderRadius: "10px",
        border: "1px solid var(--color-line, #d4cbb8)",
        background: "var(--color-card, #ffffff)",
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
          fontSize: "12px",
          color: "#1c1812",
        }}
      >
        <strong>Orthographic Fabrication Drawing E-E — Top Plan &amp; Projected Section A-A (Third-Angle · mm)</strong>
        <span style={{ fontSize: "12px", color: plate.ok ? "#166534" : "#8f352f", fontWeight: 600 }}>
          {plate.ok
            ? `${lengthMm} × ${widthMm} × ${thicknessMm} mm Mild Steel · Ø${holeDiameterMm} THRU · 4× R${filletRadiusMm}`
            : "Geometry Margin Violation"}
        </span>
      </div>

      <svg
        viewBox="0 0 640 278"
        style={{ width: "100%", maxWidth: "820px", maxHeight: "340px", height: "auto", margin: "0 auto", display: "block" }}
        aria-label="Third-angle orthographic CNC fabrication drawing"
      >
        <defs>
          <pattern id="cam-steel" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#e6dfd1" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#5c5347" strokeWidth="1" />
          </pattern>
          <marker id="cam-arr" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 1 L8 4 L0 7 z" fill="#1c1812" />
          </marker>
        </defs>

        <rect x="8" y="8" width="624" height="238" fill="none" stroke="#d4cbb8" strokeWidth="1" />

        {/* === TOP ORTHOGRAPHIC VIEW === */}
        <text x={cx} y="24" fill="#1c1812" fontSize="10" fontWeight="700" textAnchor="middle">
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
          fill={plate.ok ? "#faf8f3" : "#fef2f2"}
          stroke={plate.ok ? "#1c1812" : "#8f352f"}
          strokeWidth="2"
        />

        {/* Multi-Pass G01 CNC Stepover Toolpath Contour Overlay (dashed amber) */}
        {passInsetsMm.map((insetMm, idx) => {
          const insetPx = insetMm * scale;
          return (
            <rect
              key={idx}
              x={topX + insetPx}
              y={topY + insetPx}
              width={Math.max(2, topW - insetPx * 2)}
              height={Math.max(2, topH - insetPx * 2)}
              fill="none"
              stroke={idx === 0 ? "#d97706" : "#b45309"}
              strokeWidth={idx === 0 ? "1.45" : "1.0"}
              strokeDasharray={idx === 0 ? "6 3" : "4 3"}
              opacity={idx === 0 ? 0.95 : 0.72}
            />
          );
        })}

        {/* Dash-Dot Centerlines */}
        <line x1={topX - 14} y1={cy} x2={topX + topW + 14} y2={cy} stroke="#075985" strokeWidth="0.9" strokeDasharray="10 3 2 3" />
        <line x1={cx} y1={topY - 12} x2={cx} y2={topY + topH + 12} stroke="#075985" strokeWidth="0.9" strokeDasharray="10 3 2 3" />

        {/* Through-Bore Hole */}
        <circle
          cx={cx}
          cy={cy}
          r={holeRPx}
          fill="#ffffff"
          stroke={plate.ok ? "#1c1812" : "#8f352f"}
          strokeWidth="1.8"
        />

        {/* Section Cut Line A-A across plate */}
        <line x1={cx} y1={topY - 16} x2={cx} y2={topY + topH + 16} stroke="#8f352f" strokeWidth="1.2" strokeDasharray="8 4" opacity="0.7" />
        <text x={cx + 5} y={topY - 6} fill="#8f352f" fontSize="9.5" fontWeight="700">A</text>
        <text x={cx + 5} y={topY + topH + 15} fill="#8f352f" fontSize="9.5" fontWeight="700">A</text>

        {/* Horizontal Length Dimension (200.0 mm) */}
        <line x1={topX} y1={topY + topH + 26} x2={topX + topW} y2={topY + topH + 26} stroke="#1c1812" strokeWidth="1.1" markerStart="url(#cam-arr)" markerEnd="url(#cam-arr)" />
        <line x1={topX} y1={topY + topH + 4} x2={topX} y2={topY + topH + 31} stroke="#6b6256" strokeWidth="0.7" />
        <line x1={topX + topW} y1={topY + topH + 4} x2={topX + topW} y2={topY + topH + 31} stroke="#6b6256" strokeWidth="0.7" />
        <text x={cx} y={topY + topH + 23} fill="#1c1812" fontSize="9.5" fontWeight="700" textAnchor="middle" style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}>
          {lengthMm.toFixed(1)} mm
        </text>

        {/* Vertical Width Dimension (100.0 mm) */}
        <line x1={topX - 24} y1={topY} x2={topX - 24} y2={topY + topH} stroke="#1c1812" strokeWidth="1.1" markerStart="url(#cam-arr)" markerEnd="url(#cam-arr)" />
        <line x1={topX - 29} y1={topY} x2={topX - 4} y2={topY} stroke="#6b6256" strokeWidth="0.7" />
        <line x1={topX - 29} y1={topY + topH} x2={topX - 4} y2={topY + topH} stroke="#6b6256" strokeWidth="0.7" />
        <text x={topX - 28} y={cy + 3} fill="#1c1812" fontSize="9.5" fontWeight="700" textAnchor="end">
          {widthMm.toFixed(0)}
        </text>

        {/* Bore & Fillet Leaders */}
        <line x1={cx + holeRPx * 0.72} y1={cy - holeRPx * 0.72} x2={topX + topW - 18} y2={topY + 14} stroke="#1c1812" strokeWidth="0.9" />
        <text x={topX + topW - 14} y={topY + 12} fill="#1c1812" fontSize="9" fontWeight="700" style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}>
          Ø{holeDiameterMm.toFixed(1)} THRU
        </text>
        <text x={topX + 10} y={topY + 14} fill="#075985" fontSize="8.8" fontWeight="700">
          4× R{filletRadiusMm.toFixed(1)}
        </text>
        <text x={topX + cncInset + 6} y={topY + topH - cncInset - 5} fill="#b45309" fontSize="8.2" fontWeight="700" style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "2.5px" }}>
          G01 Contour · {passInsetsMm.length}× Stepover ({clampedPct}% / {stepoverMm.toFixed(1)} mm · Z−4.0)
        </text>

        {/* === PROJECTED SECTION A-A === */}
        <text x={secCx} y="24" fill="#1c1812" fontSize="10" fontWeight="700" textAnchor="middle">
          SECTION A-A
        </text>
        {/* Left & Right Solid Hatched Cross-Section Halves */}
        <rect x={secX} y={secY} width={Math.max(6, secW / 2 - secHoleR)} height={secH} fill="url(#cam-steel)" stroke="#1c1812" strokeWidth="1.8" />
        <rect x={secCx + secHoleR} y={secY} width={Math.max(6, secW / 2 - secHoleR)} height={secH} fill="url(#cam-steel)" stroke="#1c1812" strokeWidth="1.8" />
        {/* Open bore top & bottom edges */}
        <line x1={secCx - secHoleR} y1={secY} x2={secCx + secHoleR} y2={secY} stroke="#aea493" strokeWidth="0.9" strokeDasharray="3 2" />
        <line x1={secCx - secHoleR} y1={secY + secH} x2={secCx + secHoleR} y2={secY + secH} stroke="#aea493" strokeWidth="0.9" strokeDasharray="3 2" />
        <line x1={secCx} y1={secY - 14} x2={secCx} y2={secY + secH + 14} stroke="#075985" strokeWidth="0.9" strokeDasharray="8 3 2 3" />

        {/* Thickness Dimension */}
        <line x1={secX + secW + 16} y1={secY} x2={secX + secW + 16} y2={secY + secH} stroke="#1c1812" strokeWidth="1" markerStart="url(#cam-arr)" markerEnd="url(#cam-arr)" />
        <text x={secX + secW + 22} y={secY + secH / 2 + 3} fill="#1c1812" fontSize="9.2" fontWeight="700">
          T = {thicknessMm}
        </text>

        {/* General Tolerance & Standards Block */}
        <rect x={secX - 18} y="176" width="212" height="60" fill="#faf8f3" stroke="#aea493" strokeWidth="1" />
        <text x={secX - 11} y="191" fill="#1c1812" fontSize="8.0" fontWeight="700">
          MATERIAL: AS/NZS 3678:2016 Gr250 STEEL (Australia/New Zealand)
        </text>
        <text x={secX - 11} y="203" fill="#3b352c" fontSize="7.6" fontWeight="600">
          AS/NZS 3678:2016 (Australia/New Zealand)
        </text>
        <text x={secX - 11} y="216" fill="#3b352c" fontSize="7.7">
          {isNz
            ? "ISO 128-3:2022 · ISO 2768-mK (±0.10 mm)"
            : "AS 1100.101:1992 (Australia) / ISO 128-3:2022"}
        </text>
        <text x={secX - 11} y="229" fill="#5c5347" fontSize="7.6">
          TOL: ISO 2768-1:1989 mK edition · FINISH: Ra 3.2 µm · DEBURR
        </text>

        {/* Bottom CAM Summary Strip */}
        <rect x="0" y="252" width="640" height="26" fill="#f3ece0" />
        <text x="14" y="269" fill="#1c1812" fontSize="9.1" fontWeight="600">
          {plate.ok
            ? `Net Vol: ${plate.volumeMm3.toFixed(0)} mm³ · Mass: ${plate.massKg.toFixed(3)} kg · Cut: ${sim.cutDistanceMm.toFixed(0)} mm (${passInsetsMm.length} passes @ ${clampedPct}%) · Cycle: ${sim.cycleTimeMin.toFixed(2)} min · Audit: ${sim.ok ? "PASS" : "BLOCKED"}`
            : `Regeneration Blocked (${plate.failedFeature}): ${plate.reason}`}
        </text>
      </svg>
    </div>
  );
}
