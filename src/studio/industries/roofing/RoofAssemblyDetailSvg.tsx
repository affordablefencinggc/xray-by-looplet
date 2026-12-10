import type { TopHatBattenSchedule } from "./flashingSchedules";
import type { JurisdictionCode } from "../../engineering/standardsLawPack";

export interface RoofAssemblyDetailSvgProps {
  pitchDegrees: number;
  battenSchedule: TopHatBattenSchedule;
  trueSlopeAreaM2: number;
  eavesOverhangMm?: number;
  jurisdiction?: JurisdictionCode;
}

/**
 * Standard Roof, Birdsmouth & Ridge Construction Section Detail B-B.
 * Illustrates corrugated metal roof sheeting fixed with 12-14 x 50mm Class 4/5
 * screws onto 40mm steel top-hat roof battens (<= 900 mm max span, pinned at both
 * eave and top ridge/apex) over birdsmouthed timber rafters (<= 1/3 depth seat cut
 * + continuous tie-down strap) with 450mm+ overhang, insulation blanket, ridge beam
 * & roll-top ridge capping (AU: AS 1684.2:2021 / AS 4440:2004 / AS 1562.1:2018 / NCC 2022;
 * NZ: NZS 3604:2011 / MRM COP 2024 / NZBC E2/AS1 4th Ed 2025).
 */
export function RoofAssemblyDetailSvg({
  pitchDegrees,
  battenSchedule,
  trueSlopeAreaM2,
  eavesOverhangMm = 450,
  jurisdiction = "AU",
}: RoofAssemblyDetailSvgProps) {
  const isNz = jurisdiction === "NZ";
  const isTopHat = battenSchedule.battenProfile === "bluescope-tophat-40mm";
  const clampedPitch = Math.max(12, Math.min(32, pitchDegrees));
  const rad = (clampedPitch * Math.PI) / 180;
  const cosP = Math.cos(rad);
  const sinP = Math.sin(rad);
  const tanP = Math.tan(rad);

  // Wall & double top plate anchor geometry in SVG viewBox 0 0 640 336
  const wallLeftX = 168;
  const wallW = 36;
  const wallRightX = wallLeftX + wallW; // 204
  const plateTopY = 210;
  const eaveOverhangPx = Math.round(74 + ((Math.max(450, Math.min(900, eavesOverhangMm)) - 450) / 450) * 34);

  // Rafter depth (perpendicular) & exact AS 1684.2:2021 (Australia) birdsmouth notch (<= 1/3 depth)
  const rafterDepth = 28;
  const rafterVertDepth = rafterDepth / cosP;
  const maxBirdsmouthPlumb = rafterVertDepth * 0.31; // strictly <= 1/3 rafter depth
  const seatWidth = Math.min(wallW, maxBirdsmouthPlumb / tanP);
  const seatEndX = wallLeftX + seatWidth;
  const plumbCutDepth = seatWidth * tanP;

  // Horizontal span from eave fascia plumb cut to timber ridge beam face
  const eaveX = wallLeftX - eaveOverhangPx;
  const ridgeFaceX = 556;
  const ridgeBeamW = 16;

  // Exact rafter underside and top edge as functions of horizontal X
  const yBotAt = (x: number) => plateTopY + (seatEndX - x) * tanP;
  const yTopAt = (x: number) => yBotAt(x) - rafterVertDepth;

  // Map local sloped coordinates along top of rafter (s = 0 at eaveX top, n = perpendicular UP)
  const eaveTopX = eaveX;
  const eaveTopY = yTopAt(eaveX);
  const totalSlopeLen = (ridgeFaceX - eaveX) / cosP;
  const toPt = (s: number, n: number): [number, number] => [
    eaveTopX + s * cosP - n * sinP,
    eaveTopY - s * sinP - n * cosP,
  ];

  const battenH = 14; // 40mm steel top-hat visual height

  // Exact 7-vertex birdsmouthed rafter polygon with vertical plumb cuts at fascia & ridge
  const rafterPolyPoints = [
    [eaveX, yTopAt(eaveX)],
    [ridgeFaceX, yTopAt(ridgeFaceX)],
    [ridgeFaceX, yBotAt(ridgeFaceX)],
    [seatEndX, plateTopY],
    [wallLeftX, plateTopY],
    [wallLeftX, yBotAt(wallLeftX)],
    [eaveX, yBotAt(eaveX)],
  ]
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");

  // Battens: ALWAYS pin bottom eave batten (s = 28) AND top ridge/apex batten (s = totalSlopeLen - 22)
  // and evenly divide intermediate bays so every bay satisfies <= 900 mm max!
  const startBattenS = 28;
  const topBattenS = totalSlopeLen - 22;
  const battenSpanTotal = Math.max(60, topBattenS - startBattenS);
  const maxBayPx = Math.max(72, (battenSchedule.battenSpacingMm / 900) * 130);
  const numBays = Math.max(2, Math.ceil(battenSpanTotal / maxBayPx));
  const bayStepS = battenSpanTotal / numBays;
  const battenPositions = Array.from({ length: numBays + 1 }, (_, i) =>
    i === numBays ? topBattenS : startBattenS + i * bayStepS
  );

  // Corrugated Colorbond sheet profile running from gutter overhang (-8) right up to top ridge batten
  const sheetPath = (() => {
    const pts: string[] = [];
    const steps = 54;
    for (let i = 0; i <= steps; i++) {
      const s = -8 + (i / steps) * (totalSlopeLen + 2);
      const wave = Math.sin(i * 1.6) * 2.1;
      const [x, y] = toPt(s, battenH + 5 + wave);
      pts.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    return pts.join(" ");
  })();

  // Anticon blanket draped cleanly over rafters beneath top-hats & sheeting
  const anticonPath = (() => {
    const topPts: string[] = [];
    const botPts: string[] = [];
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const s = 10 + (i / steps) * (totalSlopeLen - 18);
      const [tx, ty] = toPt(s, battenH + 2.2);
      const [bx, by] = toPt(s, battenH - 3.2);
      topPts.push(`${tx.toFixed(1)},${ty.toFixed(1)}`);
      botPts.unshift(`${bx.toFixed(1)},${by.toFixed(1)}`);
    }
    return `M ${topPts.join(" L ")} L ${botPts.join(" L ")} Z`;
  })();

  // Eave fascia, gutter & soffit geometry
  const eaveBotY = yBotAt(eaveX);
  const soffitY = Math.max(plateTopY + 14, eaveBotY);
  const fasciaTopY = eaveTopY - battenH - 2;

  // Ceiling joist sits cleanly ON TOP of double top plate starting past birdsmouth seat
  // and R4.0 ceiling batts start strictly inside where rafter clearance >= 22px
  const joistH = 16;
  const joistTopY = plateTopY - joistH;
  const joistStartX = Math.max(seatEndX + 2, wallLeftX + 18);
  const battTopY = joistTopY - 16;
  const battStartX = Math.max(
    wallRightX + 12,
    Math.ceil(seatEndX + (plateTopY - battTopY + 6) / tanP)
  );

  // Ridge beam & Colorbond Roll-Top Ridge Capping geometry at apex
  const ridgeBeamTopY = yTopAt(ridgeFaceX) - 6;
  const ridgeBeamBotY = yBotAt(ridgeFaceX) + 12;
  const apexCenterX = ridgeFaceX + ridgeBeamW / 2;
  const [topSheetEndX, topSheetEndY] = toPt(totalSlopeLen - 2, battenH + 9);
  const [ridgeApronX, ridgeApronY] = toPt(topBattenS - 10, battenH + 9);
  const apexCapY = topSheetEndY - 9;

  // Witness dimension between Batten 1 (Eave) and Batten 2
  const dimS0 = battenPositions[0];
  const dimS1 = battenPositions[1];
  const [d0x, d0y] = toPt(dimS0, battenH + 34);
  const [d1x, d1y] = toPt(dimS1, battenH + 34);
  const [d0BaseX, d0BaseY] = toPt(dimS0, battenH + 6);
  const [d1BaseX, d1BaseY] = toPt(dimS1, battenH + 6);
  const dimMidX = (d0x + d1x) / 2;
  const dimMidY = (d0y + d1y) / 2;

  // Callout anchors (cleanly routed with zero label collisions or crossed text)
  const midBattenS = battenPositions[Math.min(2, battenPositions.length - 2)];
  const [bMidCrestX, bMidCrestY] = toPt(midBattenS, battenH + 2);
  const [sheetCallX, sheetCallY] = toPt(totalSlopeLen * 0.44, battenH + 7);
  const [topBatX, topBatY] = toPt(topBattenS, battenH + 4);

  return (
    <div
      data-roof-assembly-detail="true"
      data-roof-detail-jurisdiction={jurisdiction}
      style={{
        borderRadius: "10px",
        border: "1px solid var(--color-line, #d4cbb8)",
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
          background: "#faf8f3",
          borderBottom: "1px solid #d4cbb8",
          fontSize: "12px",
          color: "#1c1812",
        }}
      >
        <strong>
          {isNz
            ? `New Zealand Roof, Birdsmouth & Ridge Detail B-B — ${isTopHat ? "40mm Steel Top-Hat Battens" : "Timber Purlins/Battens"} over SG8 Framing`
            : `Australian Roof, Birdsmouth & Ridge Detail B-B — ${isTopHat ? "BlueScope 40mm Steel Top-Hat Battens" : "Timber Battens"} over MGP10 Framing`}
        </strong>
        <span style={{ fontSize: "12px", color: "#075985", fontWeight: 600 }}>
          {isNz
            ? `MRM COP / NZS 3604:2011 (New Zealand) Span: ${battenSchedule.battenSpacingMm} mm (≤ 900 mm max) · Eave + Top Ridge Battens · Pitch ${pitchDegrees.toFixed(1)}°`
            : `Colorbond® Span: ${battenSchedule.battenSpacingMm} mm (≤ 900 mm max) · Eave + Top Ridge Battens · Pitch ${pitchDegrees.toFixed(1)}°`}
        </span>
      </div>

      <svg
        viewBox="0 0 640 336"
        style={{ width: "100%", maxWidth: "820px", maxHeight: "360px", height: "auto", margin: "0 auto", display: "block" }}
        aria-label={
          isNz
            ? "New Zealand profiled metal roof section detail with NZS 3604:2011 birdsmouth cut, steel top-hat battens, top ridge batten, and roll-top ridge capping"
            : "Australian Colorbond roof section detail with AS 1684.2:2021 birdsmouth cut, BlueScope steel top-hat battens, top ridge batten, and roll-top ridge capping"
        }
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
            <path d="M0 1 L8 4 L0 7 z" fill="#1c1812" />
          </marker>
        </defs>

        <rect x="8" y="8" width="624" height="296" fill="none" stroke="#e7e1d4" strokeWidth="1" />

        {/* === WALL STUD FRAME & DOUBLE 90x45 TOP WALL PLATES (UNDER BIRDSMOUTH) === */}
        <rect x={wallLeftX} y={plateTopY + 18} width={wallW} height="74" fill="url(#rf-timber)" stroke="#7c4a1d" strokeWidth="1.5" />
        <rect x={wallLeftX + 6} y={plateTopY + 23} width={wallW - 12} height="64" fill="url(#rf-insul)" stroke="#d97706" strokeWidth="0.6" />
        {[0, 9].map((dy) => (
          <g key={dy}>
            <rect x={wallLeftX} y={plateTopY + dy} width={wallW} height="9" fill="#e9c89d" stroke="#5c3614" strokeWidth="1.3" />
            <line x1={wallLeftX} y1={plateTopY + dy} x2={wallRightX} y2={plateTopY + dy + 9} stroke="#7c4a1d" strokeWidth="0.8" />
            <line x1={wallRightX} y1={plateTopY + dy} x2={wallLeftX} y2={plateTopY + dy + 9} stroke="#7c4a1d" strokeWidth="0.8" />
          </g>
        ))}

        {/* === CEILING JOIST / TRUSS BOTTOM CHORD + PLASTERBOARD + CLIPPED R4.0 BATTS === */}
        <rect
          x={joistStartX}
          y={joistTopY}
          width={Math.max(40, ridgeFaceX + ridgeBeamW - joistStartX)}
          height={joistH}
          fill="url(#rf-timber)"
          stroke="#7c4a1d"
          strokeWidth="1.3"
        />
        {battStartX < ridgeFaceX - 18 && (
          <rect
            x={battStartX}
            y={battTopY}
            width={ridgeFaceX - battStartX - 6}
            height="16"
            fill="url(#rf-insul)"
            stroke="#d97706"
            strokeWidth="0.9"
            strokeDasharray="3 2"
          />
        )}
        <rect
          x={wallRightX}
          y={plateTopY}
          width={ridgeFaceX + ridgeBeamW - wallRightX}
          height="5"
          fill="#faf8f3"
          stroke="#5c5347"
          strokeWidth="1"
        />

        {/* === EAVES SOFFIT LINING & EAVE FRAMING === */}
        <line x1={eaveX} y1={soffitY} x2={wallLeftX} y2={soffitY} stroke="#5c5347" strokeWidth="3.2" />
        <line x1={eaveX} y1={soffitY - 5} x2={wallLeftX} y2={soffitY - 5} stroke="#aea493" strokeWidth="1" strokeDasharray="3 2" />

        {/* === TIMBER RIDGE BEAM AT APEX === */}
        <rect
          x={ridgeFaceX}
          y={ridgeBeamTopY}
          width={ridgeBeamW}
          height={ridgeBeamBotY - ridgeBeamTopY}
          fill="#e9c89d"
          stroke="#5c3614"
          strokeWidth="1.6"
        />
        <line x1={ridgeFaceX} y1={ridgeBeamTopY} x2={ridgeFaceX + ridgeBeamW} y2={ridgeBeamBotY} stroke="#7c4a1d" strokeWidth="0.7" opacity="0.6" />
        <line x1={ridgeFaceX + ridgeBeamW} y1={ridgeBeamTopY} x2={ridgeFaceX} y2={ridgeBeamBotY} stroke="#7c4a1d" strokeWidth="0.7" opacity="0.6" />
        <line x1={apexCenterX} y1={Math.max(12, apexCapY - 10)} x2={apexCenterX} y2={ridgeBeamBotY + 12} stroke="#6b6256" strokeWidth="0.9" strokeDasharray="6 3 2 3" />

        {/* === BIRDSMOUTHED MGP10 TIMBER ROOF RAFTER (AS 1684.2:2021 AUSTRALIA SEAT & PLUMB CUT) === */}
        <polygon
          points={rafterPolyPoints}
          fill="url(#rf-timber)"
          stroke="#5c3614"
          strokeWidth="1.9"
          strokeLinejoin="miter"
        />
        <polyline
          points={`${wallLeftX},${yBotAt(wallLeftX).toFixed(1)} ${wallLeftX},${plateTopY} ${seatEndX.toFixed(1)},${plateTopY}`}
          fill="none"
          stroke="#b45309"
          strokeWidth="2.4"
        />
        {/* === AS 4440:2004 (AU) 30x0.8mm TOP-CHORD DIAGONAL SPEEDBRACE (UNDER TOP-HAT BATTENS) === */}
        <line
          x1={wallLeftX + 10}
          y1={yTopAt(wallLeftX + 10) - 2}
          x2={ridgeFaceX - 4}
          y2={yTopAt(ridgeFaceX - 4) - 2}
          stroke="#b91c1c"
          strokeWidth="2.4"
          strokeDasharray="8 3"
        />

        {/* === AS 1684.2:2021 / AS 1684.3:2021 (AU) 30x0.8mm CYCLONE TIE-DOWN STRAP ===
            Wraps tightly OVER top of rafter, runs down BOTH faces of double top plate,
            wraps UNDER/AROUND bottom of double top plate, and RETURNS down onto wall stud
            (min 4 x 35x3.15mm hand-driven galvanised connector nails per leg). */}
        <g data-cyclone-strap-detail="true">
          {/* Outer strap wrap over rafter top -> down outer face of double top plate -> under plate -> down stud */}
          <path
            d={`M ${(wallLeftX + 5).toFixed(1)} ${(yTopAt(wallLeftX + 5) - 2).toFixed(1)}
                L ${(wallLeftX + 19).toFixed(1)} ${(yTopAt(wallLeftX + 19) - 2).toFixed(1)}
                L ${(wallLeftX + 19).toFixed(1)} ${(plateTopY + 18).toFixed(1)}
                L ${(wallLeftX + 2).toFixed(1)} ${(plateTopY + 18).toFixed(1)}
                L ${(wallLeftX + 2).toFixed(1)} ${(plateTopY + 62).toFixed(1)}`}
            fill="none"
            stroke="#0f766e"
            strokeWidth="3.6"
            strokeLinejoin="miter"
          />
          {/* Inner return leg wrapping over rafter -> down inner side of double top plate -> down wall stud */}
          <path
            d={`M ${(wallLeftX + 12).toFixed(1)} ${(yTopAt(wallLeftX + 12) - 2).toFixed(1)}
                L ${(wallLeftX + 12).toFixed(1)} ${(plateTopY + 62).toFixed(1)}`}
            fill="none"
            stroke="#14b8a6"
            strokeWidth="2.2"
            strokeDasharray="4 2"
          />
          {/* Steel strap band face across rafter, double top plates & stud */}
          <rect
            x={wallLeftX + 3}
            y={plateTopY + 20}
            width="9"
            height="42"
            rx="1"
            fill="rgba(15, 118, 110, 0.22)"
            stroke="#0f766e"
            strokeWidth="1"
          />
          {/* 4+ x 35x3.15mm connector nails in rafter leg, double top plate & wall stud return */}
          {[
            [wallLeftX + 10, yTopAt(wallLeftX + 10) + 6],
            [wallLeftX + 15, yTopAt(wallLeftX + 15) + 12],
            [wallLeftX + 10, yTopAt(wallLeftX + 10) + 18],
            [wallLeftX + 15, plateTopY - 3],
            [wallLeftX + 17, plateTopY + 5],
            [wallLeftX + 17, plateTopY + 14],
            [wallLeftX + 6, plateTopY + 26],
            [wallLeftX + 10, plateTopY + 34],
            [wallLeftX + 6, plateTopY + 44],
            [wallLeftX + 10, plateTopY + 54],
          ].map(([nx, ny], i) => (
            <circle key={i} cx={nx} cy={ny} r="1.4" fill="#1c1812" stroke="#ffffff" strokeWidth="0.4" />
          ))}
        </g>

        {/* === ANTICON REFLECTIVE FOIL INSULATION BLANKET === */}
        <path d={anticonPath} fill="url(#rf-insul)" stroke="#b45309" strokeWidth="0.8" opacity="0.85" />

        {/* === BLUESCOPE 40mm STEEL TOP-HAT BATTENS (PINNED AT EAVE & TOP RIDGE/APEX) === */}
        {battenPositions.map((sPos, idx) => {
          if (isTopHat) {
            const pL1 = toPt(sPos - 13, 0);
            const pL2 = toPt(sPos - 7.5, 0);
            const pTL = toPt(sPos - 5, battenH);
            const pTR = toPt(sPos + 5, battenH);
            const pR2 = toPt(sPos + 7.5, 0);
            const pR1 = toPt(sPos + 13, 0);
            const [flangeScrewL1x, flangeScrewL1y] = toPt(sPos - 10.5, 4);
            const [flangeScrewL2x, flangeScrewL2y] = toPt(sPos - 10.5, -10);
            const [flangeScrewR1x, flangeScrewR1y] = toPt(sPos + 10.5, 4);
            const [flangeScrewR2x, flangeScrewR2y] = toPt(sPos + 10.5, -10);
            const [tek1x, tek1y] = toPt(sPos, battenH + 10);
            const [tek2x, tek2y] = toPt(sPos, battenH - 4);
            return (
              <g key={idx}>
                <polyline
                  points={[pL1, pL2, pTL, pTR, pR2, pR1].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}
                  fill="rgba(212, 203, 184, 0.65)"
                  stroke="#1c1812"
                  strokeWidth="2.2"
                  strokeLinejoin="miter"
                />
                <line x1={pTL[0]} y1={pTL[1]} x2={pTR[0]} y2={pTR[1]} stroke="#075985" strokeWidth="1.3" />
                <line x1={flangeScrewL1x} y1={flangeScrewL1y} x2={flangeScrewL2x} y2={flangeScrewL2y} stroke="#dc2626" strokeWidth="1.4" />
                <line x1={flangeScrewR1x} y1={flangeScrewR1y} x2={flangeScrewR2x} y2={flangeScrewR2y} stroke="#dc2626" strokeWidth="1.4" />
                <line x1={tek1x} y1={tek1y} x2={tek2x} y2={tek2y} stroke="#075985" strokeWidth="1.9" />
                <circle cx={tek1x} cy={tek1y} r="2.5" fill="#075985" stroke="#ffffff" strokeWidth="0.8" />
              </g>
            );
          }
          const t0 = toPt(sPos - 8, 0);
          const t1 = toPt(sPos + 8, 0);
          const t2 = toPt(sPos + 8, battenH);
          const t3 = toPt(sPos - 8, battenH);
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

        {/* === PROFILED METAL ROOF SHEETING === */}
        <path d={sheetPath} fill="none" stroke="#1c1812" strokeWidth="3.1" strokeLinecap="round" />
        <path d={sheetPath} fill="none" stroke="#6b6256" strokeWidth="1.1" strokeLinecap="round" />

        {/* === 300mm ROLL-TOP RIDGE CAPPING FIXED INTO TOP RIDGE BATTEN === */}
        <path
          d={`M ${ridgeApronX.toFixed(1)} ${(ridgeApronY - 2).toFixed(1)} L ${(apexCenterX - 9).toFixed(1)} ${(apexCapY + 5).toFixed(1)} Q ${apexCenterX.toFixed(1)} ${(apexCapY - 6).toFixed(1)} ${(apexCenterX + 9).toFixed(1)} ${(apexCapY + 5).toFixed(1)} L ${(apexCenterX + 26).toFixed(1)} ${(apexCapY + 12).toFixed(1)}`}
          fill="none"
          stroke="#075985"
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* === FASCIA BOARD & QUAD GUTTER / SPOUTING AT EAVE === */}
        <rect x={eaveX - 6} y={fasciaTopY} width="7" height={Math.max(36, soffitY - fasciaTopY + 5)} fill="#3b352c" stroke="#1c1812" strokeWidth="1.2" />
        <path
          d={`M ${eaveX - 6} ${fasciaTopY + 7} L ${eaveX - 24} ${fasciaTopY + 7} Q ${eaveX - 24} ${fasciaTopY + 26} ${eaveX - 14} ${fasciaTopY + 26} L ${eaveX - 6} ${fasciaTopY + 26} Z`}
          fill="#d4cbb8"
          stroke="#1c1812"
          strokeWidth="1.5"
        />

        {/* === WITNESS DIMENSION LINE: <= 900 mm MAX BATTEN SPAN === */}
        <line x1={d0BaseX} y1={d0BaseY} x2={d0x} y2={d0y} stroke="#5c5347" strokeWidth="0.8" strokeDasharray="2 2" />
        <line x1={d1BaseX} y1={d1BaseY} x2={d1x} y2={d1y} stroke="#5c5347" strokeWidth="0.8" strokeDasharray="2 2" />
        <line x1={d0x} y1={d0y} x2={d1x} y2={d1y} stroke="#1c1812" strokeWidth="1.3" markerStart="url(#rf-arr)" markerEnd="url(#rf-arr)" />
        <text
          x={dimMidX - 6}
          y={dimMidY - 8}
          fill="#075985"
          fontSize="9.6"
          fontWeight="700"
          textAnchor="middle"
          style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3.5px" }}
        >
          {battenSchedule.battenSpacingMm} mm MAX SPAN (≤ 900 mm)
        </text>

        {/* === NON-OVERLAPPING ARCHITECTURAL CALLOUTS === */}
        {/* Upper-left sky: Roof sheeting */}
        <line x1={sheetCallX} y1={sheetCallY} x2="270" y2="27" stroke="#1c1812" strokeWidth="0.9" />
        <text x="18" y="26" fill="#1c1812" fontSize="8.8" fontWeight="700">
          {isNz
            ? "Corrugate Metal Cladding (0.40–0.55 BMT, MRM COP 2024)"
            : "COLORBOND® Custom Orb® (0.42–0.48 BMT, AS 1562.1:2018 Australia)"}
        </text>
        <text x="18" y="38" fill="#075985" fontSize="8.0" fontWeight="600">
          {isNz
            ? isTopHat
              ? "12-14×50mm Class 4/5 Screw + EPDM (AS 3566.2:2002 AU/NZ)"
              : "12-11×65mm Class 4/5 Timber Screw + EPDM (AS 3566.2:2002)"
            : isTopHat
              ? "12-14 × 50mm AutoTek Crest Screw + EPDM (over Anticon®; 35mm w/o)"
              : "12-11 × 65mm Type 17 Crest Screw + EPDM (over Anticon®)"}
        </text>

        {/* Upper-left sky row 2: Steel Top-Hat + Diagonal Bracing */}
        <line x1={bMidCrestX} y1={bMidCrestY} x2="296" y2="62" stroke="#1c1812" strokeWidth="0.85" strokeDasharray="2 2" />
        <text x="18" y="59" fill="#1c1812" fontSize="8.8" fontWeight="700">
          {isNz
            ? isTopHat
              ? "40mm Steel Top-Hat Batten (G550, MRM COP 2024 NZ)"
              : "90×45 SG8 Timber Purlin (NZS 3604:2011 NZ)"
            : isTopHat
              ? "BlueScope Topspan® 40 Steel Top-Hat (TS40048/55 G550)"
              : "70×35 MGP10 Timber Roof Batten"}
        </text>
        <text x="18" y="71" fill="#dc2626" fontSize="8.0" fontWeight="600">
          {battenSchedule.battenToRafterScrewDesc}
        </text>
        <text x="18" y="83" fill="#991b1b" fontSize="8.0" fontWeight="700">
          {isNz
            ? "NZS 3604:2011 (New Zealand) 30×0.8mm Bracing Strap (30°–45°)"
            : "AS 4440:2004 (Australia) 30×0.8mm Diagonal Speedbrace (30°–45°)"}
        </text>

        {/* Upper-right: Top Ridge Batten + Roll-Top Ridge Cap */}
        <line x1={topBatX} y1={topBatY - 4} x2="554" y2="41" stroke="#075985" strokeWidth="0.9" />
        <text x="622" y="25" fill="#075985" fontSize="8.5" fontWeight="700" textAnchor="end" style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}>
          Top Ridge Batten (110mm from Apex)
        </text>
        <text x="622" y="37" fill="#075985" fontSize="8.1" fontWeight="600" textAnchor="end" style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}>
          + 300mm Roll-Top Ridge Capping
        </text>

        {/* Ridge Beam label tucked neatly below the timber ridge beam */}
        <text x={ridgeFaceX + ridgeBeamW + 8} y={ridgeBeamBotY - 12} fill="#5c3614" fontSize="8.4" fontWeight="700">
          Ridge
        </text>
        <text x={ridgeFaceX + ridgeBeamW + 8} y={ridgeBeamBotY - 1} fill="#5c3614" fontSize="8.4" fontWeight="700">
          Beam
        </text>

        {/* Lower zone (below ceiling): Birdsmouth + Strap Wrap & Stud Return + Timber Rafter */}
        <line x1={wallLeftX + 14} y1={plateTopY + 18} x2="226" y2="242" stroke="#0f766e" strokeWidth="1" />
        <text x="230" y="241" fill="#0f766e" fontSize="7.8" fontWeight="700">
          {isNz
            ? "30×0.8mm Uplift Strap: OVER rafter, AROUND plate & RETURN to stud (NZS 3604:2011)"
            : "30×0.8mm Cyclone Strap: OVER rafter, AROUND plate & RETURN to stud (AS 1684.2:2021)"}
        </text>
        <text x="230" y="255" fill="#92400e" fontSize="7.9" fontWeight="700">
          Birdsmouth Seat Cut ({Math.round((plumbCutDepth / rafterVertDepth) * 100)}% ≤ ⅓ D, full bearing) · 4+ × 35×3.15mm nails/leg
        </text>
        <text x="230" y="270" fill="#7c4a1d" fontSize="7.8" fontWeight="600">
          {isNz
            ? `SG8 Rafter (@ ${battenSchedule.rafterSpacingMm}mm) + Underlay · ≥50mm Spouting Drop (NZBC E2/AS1 4th Ed 2025)`
            : `MGP10 Rafter (@ ${battenSchedule.rafterSpacingMm}mm) + Anticon® · ≥50mm Gutter Drop (NCC 2022 Australia Cl. 7.2.8)`}
        </text>
        <text x="230" y="284" fill="#5c5347" fontSize="7.8" fontWeight="600">
          {isNz
            ? "Ceiling Batts + Plasterboard · Reference detail (New Zealand, BCA/LBP) — eng. sign-off"
            : "R4.0 Ceiling Batts + 10mm Plasterboard · Reference detail (Australia) — eng. sign-off"}
        </text>

        {/* Left side eave overhang witness dimension + wall labels */}
        <line x1={eaveX} y1={soffitY + 14} x2={wallLeftX} y2={soffitY + 14} stroke="#1c1812" strokeWidth="1.1" markerStart="url(#rf-arr)" markerEnd="url(#rf-arr)" />
        <line x1={eaveX} y1={soffitY + 2} x2={eaveX} y2={soffitY + 18} stroke="#6b6256" strokeWidth="0.7" />
        <line x1={wallLeftX} y1={soffitY + 2} x2={wallLeftX} y2={soffitY + 18} stroke="#6b6256" strokeWidth="0.7" />
        <text
          x={(eaveX + wallLeftX) / 2}
          y={soffitY + 26}
          fill="#1c1812"
          fontSize="8.7"
          fontWeight="700"
          textAnchor="middle"
          style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}
        >
          {eavesOverhangMm}mm Overhang
        </text>
        <text x="16" y={fasciaTopY + 16} fill="#1c1812" fontSize="8.6" fontWeight="600">
          {isNz ? "Metal Fascia" : "Colorbond® Fascia"}
        </text>
        <text x="16" y={fasciaTopY + 27} fill="#5c5347" fontSize="8">
          {isNz ? "& Spouting" : "& Quad Gutter"}
        </text>
        <text x="16" y={plateTopY + 58} fill="#5c3614" fontSize="8.5" fontWeight="600">
          90×45 Timber Wall
        </text>
        <text x="16" y={plateTopY + 70} fill="#7c4a1d" fontSize="8">
          Double Top Plate
        </text>

        {/* Pitch Triangle Symbol — tucked cleanly in empty space below Ridge Beam */}
        <g transform="translate(556, 134)">
          <polygon points="0,24 44,24 44,6" fill="none" stroke="#1c1812" strokeWidth="1.2" />
          <text x="22" y="34" fill="#1c1812" fontSize="8.4" fontWeight="700" textAnchor="middle">
            Pitch {pitchDegrees.toFixed(1)}°
          </text>
        </g>

        {/* Bottom Quantity Schedule Strip */}
        <rect x="0" y="310" width="640" height="26" fill="#f2ede3" />
        <text x="14" y="327" fill="#1c1812" fontSize="9.1" fontWeight="600">
          Slope: {trueSlopeAreaM2.toFixed(2)} m² · {isTopHat ? "Top-Hat Battens" : "Timber Battens"}: {battenSchedule.orderLinealM.toFixed(1)} lm ({battenSchedule.stockLengthsRequired} × {battenSchedule.stockLengthM}m) · Rafter Flange Screws ({battenSchedule.battenToRafterScrewCode}): {battenSchedule.battenToRafterScrewCount}
        </text>
      </svg>
    </div>
  );
}
