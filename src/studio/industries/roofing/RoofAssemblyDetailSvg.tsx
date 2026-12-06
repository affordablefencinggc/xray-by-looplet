import type { TopHatBattenSchedule } from "./flashingSchedules";

export interface RoofAssemblyDetailSvgProps {
  pitchDegrees: number;
  battenSchedule: TopHatBattenSchedule;
  trueSlopeAreaM2: number;
  eavesOverhangMm?: number;
}

/**
 * Australian Standard Roof & Eave Construction Section Detail B-B.
 * Illustrates Colorbond corrugated roof sheeting fixed with 12-14 x 20mm AutoTek
 * Class 4 screws onto BlueScope ZINCALUME 40mm steel top-hat roof battens
 * (<= 900 mm max span) over MGP10 timber rafters/trusses with 450mm+ truss eaves
 * overhang, Anticon foil blanket, double top plate, fascia, quad gutter, and soffit.
 */
export function RoofAssemblyDetailSvg({
  pitchDegrees,
  battenSchedule,
  trueSlopeAreaM2,
  eavesOverhangMm = 450,
}: RoofAssemblyDetailSvgProps) {
  const isTopHat = battenSchedule.battenProfile === "bluescope-tophat-40mm";
  const clampedPitch = Math.max(10, Math.min(35, pitchDegrees));
  const rad = (clampedPitch * Math.PI) / 180;
  const cosP = Math.cos(rad);
  const sinP = Math.sin(rad);

  // Wall & eaves anchor geometry in SVG viewBox 0 0 640 310
  const wallLeftX = 176;
  const wallW = 36;
  const plateTopY = 186;
  const eaveOverhangPx = Math.round(76 + ((Math.max(450, Math.min(900, eavesOverhangMm)) - 450) / 450) * 38);

  // Rafter baseline runs from eave tip (wallLeftX - eaveOverhangPx) upslope to right edge (x = 580)
  const pivotX = wallLeftX + wallW * 0.5;
  const pivotY = plateTopY - 2;
  const runDown = eaveOverhangPx + wallW * 0.5;
  const runUp = 385;

  // Helper: map local sloped coordinates (s along rafter top from eave=0, n perpendicular UP from rafter top)
  const eaveBaseX = pivotX - runDown * cosP;
  const eaveBaseY = pivotY + runDown * sinP;
  const toPt = (s: number, n: number): [number, number] => [
    eaveBaseX + s * cosP - n * sinP,
    eaveBaseY - s * sinP - n * cosP,
  ];

  const rafterLen = runDown + runUp;
  const rafterDepth = 26;
  const battenH = 14; // 40mm steel top-hat visual height

  // Rafter quad corners
  const r0 = toPt(0, 0);
  const r1 = toPt(rafterLen, 0);
  const r2 = toPt(rafterLen, -rafterDepth);
  const r3 = toPt(0, -rafterDepth);

  // Three battens along the slope demonstrating <= 900 mm max Colorbond span
  const battenSpanPx = Math.round((battenSchedule.battenSpacingMm / 900) * 124);
  const battenPositions = [38, 38 + battenSpanPx, 38 + battenSpanPx * 2, 38 + battenSpanPx * 3].filter(
    (s) => s < rafterLen - 28
  );

  // Corrugated Colorbond sheet profile running above batten crest (n = battenH + 4)
  const sheetPath = (() => {
    const pts: string[] = [];
    const steps = 48;
    for (let i = 0; i <= steps; i++) {
      const s = -10 + (i / steps) * (rafterLen + 14);
      const wave = Math.sin(i * 1.6) * 2.2;
      const [x, y] = toPt(s, battenH + 5 + wave);
      pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(" ");
  })();

  // Anticon blanket wavy fill directly below sheeting & draped over rafters
  const anticonPath = (() => {
    const topPts: string[] = [];
    const botPts: string[] = [];
    const steps = 32;
    for (let i = 0; i <= steps; i++) {
      const s = 12 + (i / steps) * (rafterLen - 20);
      const [tx, ty] = toPt(s, battenH + 2.5);
      const [bx, by] = toPt(s, battenH - 3.5);
      topPts.push(`${tx.toFixed(1)},${ty.toFixed(1)}`);
      botPts.unshift(`${bx.toFixed(1)},${by.toFixed(1)}`);
    }
    return `M ${topPts.join(" L ")} L ${botPts.join(" L ")} Z`;
  })();

  // Fascia & Quad Gutter position at eave end
  const [eaveTopX, eaveTopY] = toPt(0, battenH + 4);
  const [eaveBotX, eaveBotY] = toPt(0, -rafterDepth - 4);
  const soffitY = Math.max(plateTopY + 12, eaveBotY);

  // Dimension points between Batten 1 and Batten 2
  const dimS0 = battenPositions[0] ?? 38;
  const dimS1 = battenPositions[1] ?? 162;
  const [d0x, d0y] = toPt(dimS0, battenH + 34);
  const [d1x, d1y] = toPt(dimS1, battenH + 34);
  const [d0BaseX, d0BaseY] = toPt(dimS0, battenH + 6);
  const [d1BaseX, d1BaseY] = toPt(dimS1, battenH + 6);
  const dimMidX = (d0x + d1x) / 2;
  const dimMidY = (d0y + d1y) / 2;

  // Callout target on Batten 2
  const [b2CrestX, b2CrestY] = toPt(dimS1, battenH + 3);
  const [b2FlangeX, b2FlangeY] = toPt(dimS1 + 10, 2);

  return (
    <div
      data-roof-assembly-detail="true"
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
        <strong>
          Australian Roof &amp; Eave Section Detail B-B — {isTopHat ? "BlueScope 40mm Steel Top-Hat Battens" : "Timber Battens"} over MGP10 Timber Framing
        </strong>
        <span style={{ fontSize: "11px", color: "#0369a1", fontWeight: 600 }}>
          Colorbond® Span: {battenSchedule.battenSpacingMm} mm (≤ 900 mm max) · Pitch {pitchDegrees.toFixed(1)}°
        </span>
      </div>

      <svg
        viewBox="0 0 640 310"
        style={{ width: "100%", height: "auto", display: "block" }}
        aria-label="Australian Colorbond roof and BlueScope steel top-hat batten section detail"
      >
        <defs>
          <pattern id="rf-timber" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
            <rect width="12" height="12" fill="#f3dec2" />
            <line x1="0" y1="3" x2="12" y2="3" stroke="#c68b53" strokeWidth="0.9" opacity="0.7" />
            <line x1="0" y1="9" x2="12" y2="9" stroke="#b0753d" strokeWidth="0.7" opacity="0.55" />
          </pattern>
          <pattern id="rf-insul" width="14" height="10" patternUnits="userSpaceOnUse">
            <rect width="14" height="10" fill="#fef3c7" />
            <path d="M0 5 Q3.5 1 7 5 T14 5" fill="none" stroke="#d97706" strokeWidth="1" opacity="0.75" />
          </pattern>
          <marker id="rf-arr" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 1 L8 4 L0 7 z" fill="#0f172a" />
          </marker>
        </defs>

        {/* Subtle CAD drafting border grid ticks */}
        <rect x="8" y="8" width="624" height="270" fill="none" stroke="#e2e8f0" strokeWidth="1" />

        {/* === WALL FRAME, DOUBLE TOP PLATE, CEILING JOIST & R4.0 CEILING INSULATION === */}
        {/* External wall stud frame */}
        <rect x={wallLeftX} y={plateTopY + 18} width={wallW} height="86" fill="url(#rf-timber)" stroke="#7c4a1d" strokeWidth="1.5" />
        {/* Stud cavity insulation */}
        <rect x={wallLeftX + 6} y={plateTopY + 24} width={wallW - 12} height="74" fill="url(#rf-insul)" stroke="#d97706" strokeWidth="0.6" />
        {/* Double 90x45 Top Wall Plates with cross-hatch X */}
        {[0, 9].map((dy) => (
          <g key={dy}>
            <rect x={wallLeftX} y={plateTopY + dy} width={wallW} height="9" fill="#e9c89d" stroke="#5c3614" strokeWidth="1.3" />
            <line x1={wallLeftX} y1={plateTopY + dy} x2={wallLeftX + wallW} y2={plateTopY + dy + 9} stroke="#7c4a1d" strokeWidth="0.8" />
            <line x1={wallLeftX + wallW} y1={plateTopY + dy} x2={wallLeftX} y2={plateTopY + dy + 9} stroke="#7c4a1d" strokeWidth="0.8" />
          </g>
        ))}

        {/* Ceiling Joist running horizontally right from top plate + Plasterboard Ceiling + R4.0 Batts */}
        <rect x={wallLeftX + wallW} y={plateTopY - 4} width="375" height="20" fill="url(#rf-timber)" stroke="#7c4a1d" strokeWidth="1.3" />
        {/* R4.0 Ceiling Batts sitting atop ceiling */}
        <rect x={wallLeftX + wallW + 14} y={plateTopY - 22} width="350" height="18" fill="url(#rf-insul)" stroke="#d97706" strokeWidth="0.9" strokeDasharray="3 2" />
        {/* 10mm Plasterboard Ceiling lining */}
        <rect x={wallLeftX + wallW} y={plateTopY + 16} width="375" height="5" fill="#f1f5f9" stroke="#475569" strokeWidth="1" />

        {/* 450mm Eaves Soffit Lining & Horizontal Eave Framing */}
        <line x1={eaveBotX} y1={soffitY} x2={wallLeftX} y2={soffitY} stroke="#475569" strokeWidth="3.5" />
        <line x1={eaveBotX} y1={soffitY - 6} x2={wallLeftX} y2={soffitY - 6} stroke="#94a3b8" strokeWidth="1" strokeDasharray="3 2" />

        {/* === MGP10 TIMBER ROOF RAFTER / TRUSS TOP CHORD === */}
        <polygon
          points={`${r0[0].toFixed(1)},${r0[1].toFixed(1)} ${r1[0].toFixed(1)},${r1[1].toFixed(1)} ${r2[0].toFixed(1)},${r2[1].toFixed(1)} ${r3[0].toFixed(1)},${r3[1].toFixed(1)}`}
          fill="url(#rf-timber)"
          stroke="#5c3614"
          strokeWidth="1.8"
        />

        {/* === ANTICON REFLECTIVE FOIL INSULATION BLANKET === */}
        <path d={anticonPath} fill="url(#rf-insul)" stroke="#b45309" strokeWidth="0.8" opacity="0.85" />

        {/* === BLUESCOPE 40mm STEEL TOP-HAT BATTENS (Ω-PROFILE) OR TIMBER BATTENS === */}
        {battenPositions.map((sPos, idx) => {
          if (isTopHat) {
            // Exact Ω Top-Hat Steel Profile seated flush on timber rafter
            const pL1 = toPt(sPos - 14, 0);
            const pL2 = toPt(sPos - 8, 0);
            const pTL = toPt(sPos - 5.5, battenH);
            const pTR = toPt(sPos + 5.5, battenH);
            const pR2 = toPt(sPos + 8, 0);
            const pR1 = toPt(sPos + 14, 0);
            const [flangeScrewL1x, flangeScrewL1y] = toPt(sPos - 11, 4);
            const [flangeScrewL2x, flangeScrewL2y] = toPt(sPos - 11, -11);
            const [flangeScrewR1x, flangeScrewR1y] = toPt(sPos + 11, 4);
            const [flangeScrewR2x, flangeScrewR2y] = toPt(sPos + 11, -11);
            const [tek1x, tek1y] = toPt(sPos, battenH + 10);
            const [tek2x, tek2y] = toPt(sPos, battenH - 4);
            return (
              <g key={idx}>
                {/* Steel Ω Top-Hat Profile */}
                <polyline
                  points={[pL1, pL2, pTL, pTR, pR2, pR1].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}
                  fill="rgba(203, 213, 225, 0.55)"
                  stroke="#0f172a"
                  strokeWidth="2.4"
                  strokeLinejoin="miter"
                />
                {/* Metallic highlight along top-hat crest */}
                <line x1={pTL[0]} y1={pTL[1]} x2={pTR[0]} y2={pTR[1]} stroke="#38bdf8" strokeWidth="1.2" />
                {/* 2 × Type 17 Flange Screws fixing Top-Hat into Timber Rafter */}
                <line x1={flangeScrewL1x} y1={flangeScrewL1y} x2={flangeScrewL2x} y2={flangeScrewL2y} stroke="#dc2626" strokeWidth="1.5" />
                <line x1={flangeScrewR1x} y1={flangeScrewR1y} x2={flangeScrewR2x} y2={flangeScrewR2y} stroke="#dc2626" strokeWidth="1.5" />
                {/* 12-14 x 20mm AutoTek Roof Sheet Screw + EPDM Neo Washer on crest */}
                <line x1={tek1x} y1={tek1y} x2={tek2x} y2={tek2y} stroke="#0284c7" strokeWidth="2" />
                <circle cx={tek1x} cy={tek1y} r="2.6" fill="#0284c7" stroke="#ffffff" strokeWidth="0.8" />
              </g>
            );
          }
          // Optional Timber Batten cross-section
          const t0 = toPt(sPos - 9, 0);
          const t1 = toPt(sPos + 9, 0);
          const t2 = toPt(sPos + 9, battenH);
          const t3 = toPt(sPos - 9, battenH);
          const [sc1x, sc1y] = toPt(sPos, battenH + 10);
          const [sc2x, sc2y] = toPt(sPos, -10);
          return (
            <g key={idx}>
              <polygon
                points={[t0, t1, t2, t3].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}
                fill="#e2be8a"
                stroke="#5c3614"
                strokeWidth="1.6"
              />
              <line x1={sc1x} y1={sc1y} x2={sc2x} y2={sc2y} stroke="#0284c7" strokeWidth="1.8" />
            </g>
          );
        })}

        {/* === COLORBOND CORRUGATED STEEL ROOF SHEETING === */}
        <path d={sheetPath} fill="none" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" />
        <path d={sheetPath} fill="none" stroke="#64748b" strokeWidth="1.1" strokeLinecap="round" />

        {/* === COLORBOND FASCIA BOARD & QUAD GUTTER AT EAVE === */}
        <rect x={eaveBotX - 6} y={eaveTopY - 4} width="7" height={Math.max(36, soffitY - eaveTopY + 8)} fill="#334155" stroke="#0f172a" strokeWidth="1.2" />
        <path
          d={`M ${eaveBotX - 6} ${eaveTopY + 4} L ${eaveBotX - 24} ${eaveTopY + 4} Q ${eaveBotX - 24} ${eaveTopY + 24} ${eaveBotX - 14} ${eaveTopY + 24} L ${eaveBotX - 6} ${eaveTopY + 24} Z`}
          fill="#cbd5e1"
          stroke="#1e293b"
          strokeWidth="1.6"
        />

        {/* === WITNESS DIMENSION LINE: <= 900 mm MAX COLORBOND BATTEN SPAN === */}
        <line x1={d0BaseX} y1={d0BaseY} x2={d0x} y2={d0y} stroke="#475569" strokeWidth="0.8" strokeDasharray="2 2" />
        <line x1={d1BaseX} y1={d1BaseY} x2={d1x} y2={d1y} stroke="#475569" strokeWidth="0.8" strokeDasharray="2 2" />
        <line x1={d0x} y1={d0y} x2={d1x} y2={d1y} stroke="#0f172a" strokeWidth="1.3" markerStart="url(#rf-arr)" markerEnd="url(#rf-arr)" />
        <text
          x={dimMidX - 6}
          y={dimMidY - 8}
          fill="#0369a1"
          fontSize="10"
          fontWeight="700"
          textAnchor="middle"
          style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3.5px" }}
        >
          {battenSchedule.battenSpacingMm} mm SPAN (≤ 900 mm MAX COLORBOND)
        </text>

        {/* === LEADER CALLOUTS WITH CRISP WHITE HALOS === */}
        {/* Colorbond sheeting callout */}
        <line x1={toPt(315, battenH + 6)[0]} y1={toPt(315, battenH + 6)[1]} x2="365" y2="28" stroke="#0f172a" strokeWidth="0.9" />
        <text x="370" y="31" fill="#0f172a" fontSize="9.5" fontWeight="700" style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}>
          COLORBOND® Corrugated Sheeting (0.42–0.48 BMT)
        </text>
        <text x="370" y="43" fill="#0369a1" fontSize="8.8" fontWeight="600" style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}>
          {isTopHat ? "12-14 × 20mm AutoTek Hex Screw + EPDM Washer" : "12-11 × 50mm Type 17 Screw + EPDM Washer"}
        </text>

        {/* Top-Hat batten callout */}
        <line x1={b2CrestX} y1={b2CrestY} x2="290" y2="244" stroke="#0f172a" strokeWidth="0.8" strokeDasharray="2 2" />
        <text x="296" y="242" fill="#0f172a" fontSize="9.5" fontWeight="700" style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}>
          {isTopHat ? "BlueScope ZINCALUME® 40mm Steel Top-Hat (G550)" : "70×35 MGP10 Timber Roof Batten"}
        </text>
        <text x="296" y="254" fill="#dc2626" fontSize="8.8" fontWeight="600" style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}>
          {battenSchedule.battenToRafterScrewDesc}
        </text>

        {/* Timber rafter + Anticon callout */}
        <line x1={b2FlangeX} y1={b2FlangeY + 14} x2="290" y2="268" stroke="#7c4a1d" strokeWidth="0.8" />
        <text x="296" y="270" fill="#7c4a1d" fontSize="9" fontWeight="600" style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}>
          MGP10 Timber Rafter / Truss Top Chord (@ {battenSchedule.rafterSpacingMm}mm) + Anticon® Blanket
        </text>

        {/* Left side eave overhang witness dimension + wall labels */}
        <line x1={eaveBotX} y1={soffitY + 14} x2={wallLeftX} y2={soffitY + 14} stroke="#0f172a" strokeWidth="1.1" markerStart="url(#rf-arr)" markerEnd="url(#rf-arr)" />
        <line x1={eaveBotX} y1={soffitY + 2} x2={eaveBotX} y2={soffitY + 18} stroke="#64748b" strokeWidth="0.7" />
        <line x1={wallLeftX} y1={soffitY + 2} x2={wallLeftX} y2={soffitY + 18} stroke="#64748b" strokeWidth="0.7" />
        <text
          x={(eaveBotX + wallLeftX) / 2}
          y={soffitY + 26}
          fill="#0f172a"
          fontSize="8.8"
          fontWeight="700"
          textAnchor="middle"
          style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}
        >
          {eavesOverhangMm}mm Truss Overhang
        </text>
        <text x="16" y={eaveTopY + 14} fill="#0f172a" fontSize="8.8" fontWeight="600">
          Colorbond® Fascia
        </text>
        <text x="16" y={eaveTopY + 25} fill="#475569" fontSize="8.2">
          &amp; Quad Gutter
        </text>
        <text x="16" y={plateTopY + 56} fill="#5c3614" fontSize="8.6" fontWeight="600">
          90×45 Timber Wall
        </text>
        <text x="16" y={plateTopY + 68} fill="#7c4a1d" fontSize="8">
          Double Top Plate
        </text>

        {/* Pitch Triangle Symbol */}
        <g transform="translate(505, 198)">
          <polygon points="0,24 44,24 44,6" fill="none" stroke="#0f172a" strokeWidth="1.2" />
          <text x="22" y="34" fill="#0f172a" fontSize="8.5" fontWeight="700" textAnchor="middle">
            Pitch {pitchDegrees.toFixed(1)}°
          </text>
        </g>

        {/* Bottom Quantity Schedule Strip */}
        <rect x="0" y="284" width="640" height="26" fill="#f1f5f9" />
        <text x="14" y="301" fill="#0f172a" fontSize="9.2" fontWeight="600">
          Slope: {trueSlopeAreaM2.toFixed(2)} m² · {isTopHat ? "Top-Hat Battens" : "Timber Battens"}: {battenSchedule.orderLinealM.toFixed(1)} lm ({battenSchedule.stockLengthsRequired} × {battenSchedule.stockLengthM}m) · Rafter Flange Screws ({battenSchedule.battenToRafterScrewCode}): {battenSchedule.battenToRafterScrewCount}
        </text>
      </svg>
    </div>
  );
}
