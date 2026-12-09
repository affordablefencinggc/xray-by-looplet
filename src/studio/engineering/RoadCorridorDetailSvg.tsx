import type { RoadCorridorReport, SweptPathReport } from "../specialistAssets";

export interface RoadCorridorDetailSvgProps {
  roadWidthM: number;
  cutFillDepthM: number;
  batterSlopeHPerV: number;
  report: RoadCorridorReport;
  swept: SweptPathReport;
  jurisdiction?: "AU" | "NZ";
}

/**
 * Engineered Civil Road Typical Cross-Section Detail C-C.
 * Displays 2%–3% crowned AC14 asphalt wearing course, DGB20 basecourse, DGS40 sub-base,
 * concrete kerb & channel, subsoil edge drains, live Cut Batter or Fill Embankment
 * at the active H:1V slope, natural surface level (NSL), and earthworks quantities.
 */
export function RoadCorridorDetailSvg({
  roadWidthM,
  cutFillDepthM,
  batterSlopeHPerV,
  report,
  swept,
  jurisdiction = "AU",
}: RoadCorridorDetailSvgProps) {
  const isNz = jurisdiction === "NZ";
  const isCut = cutFillDepthM >= 0;
  const depthAbs = Math.max(0.4, Math.min(3.0, Math.abs(cutFillDepthM)));
  const cx = 320;
  const roadTopY = isCut ? 176 : 122;
  const pxPerM = 20;
  const halfRoadPx = Math.min(115, (roadWidthM / 2) * pxPerM);
  const crownPx = 5;
  const depthPx = depthAbs * 30;
  const batterPx = Math.min(125, depthPx * Math.max(0.5, batterSlopeHPerV));
  const groundY = isCut ? roadTopY - depthPx : roadTopY + depthPx;

  const leftEdgeX = cx - halfRoadPx;
  const rightEdgeX = cx + halfRoadPx;
  const leftHingeX = leftEdgeX - 16;
  const rightHingeX = rightEdgeX + 16;
  const leftDaylightX = Math.max(24, leftHingeX - batterPx);
  const rightDaylightX = Math.min(616, rightHingeX + batterPx);

  return (
    <div
      data-road-corridor-detail="true"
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
          fontSize: "11.5px",
          color: "#1c1812",
        }}
      >
        <strong>
          Civil Road Typical Cross-Section Detail C-C — CH 130 ({isCut ? "Cut Batter Section" : "Fill Embankment Section"})
        </strong>
        <span style={{ fontSize: "11px", color: isCut ? "#b45309" : "#047857", fontWeight: 600 }}>
          Carriageway {roadWidthM.toFixed(1)} m · Batter {batterSlopeHPerV.toFixed(1)}H:1V · Depth {cutFillDepthM.toFixed(1)} m
        </span>
      </div>

      <svg
        viewBox="0 0 640 278"
        style={{ width: "100%", maxWidth: "820px", maxHeight: "340px", height: "auto", margin: "0 auto", display: "block" }}
        aria-label="Civil road corridor cross section detail"
      >
        <defs>
          <pattern id="rd-earth" width="16" height="16" patternUnits="userSpaceOnUse">
            <rect width="16" height="16" fill="#f5ebe0" />
            <line x1="0" y1="6" x2="6" y2="0" stroke="#b08968" strokeWidth="0.9" opacity="0.65" />
            <line x1="6" y1="16" x2="16" y2="6" stroke="#b08968" strokeWidth="0.9" opacity="0.65" />
          </pattern>
          <pattern id="rd-fill" width="12" height="12" patternUnits="userSpaceOnUse">
            <rect width="12" height="12" fill="#dcfce7" />
            <line x1="0" y1="4" x2="12" y2="4" stroke="#16a34a" strokeWidth="0.8" opacity="0.55" />
            <line x1="0" y1="10" x2="12" y2="10" stroke="#15803d" strokeWidth="0.8" opacity="0.45" />
          </pattern>
          <pattern id="rd-dgb" width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill="#d8d0c0" />
            <path d="M2 7 L5 2 L8 7 Z" fill="#6b6256" opacity="0.5" />
          </pattern>
          <marker id="rd-arr" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 1 L8 4 L0 7 z" fill="#1c1812" />
          </marker>
        </defs>

        <rect x="8" y="8" width="624" height="238" fill="none" stroke="#d4cbb8" strokeWidth="1" />

        {/* Subgrade & Natural Ground Strata */}
        {isCut ? (
          <>
            {/* Excavated cut banks rising left and right */}
            <polygon
              points={`18,${groundY} ${leftDaylightX},${groundY} ${leftHingeX},${roadTopY + 14} ${rightHingeX},${roadTopY + 14} ${rightDaylightX},${groundY} 622,${groundY} 622,240 18,240`}
              fill="url(#rd-earth)"
              stroke="#9c6644"
              strokeWidth="1.2"
            />
            {/* Original Natural Surface Level (NSL) dashed across cut opening */}
            <line x1={leftDaylightX} y1={groundY} x2={rightDaylightX} y2={groundY} stroke="#b45309" strokeWidth="1.5" strokeDasharray="6 4" />
            <text x={cx} y={groundY - 6} fill="#b45309" fontSize="9.2" fontWeight="700" textAnchor="middle" style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}>
              Original Natural Surface Level (NSL) — Cut Depth {depthAbs.toFixed(2)} m
            </text>
          </>
        ) : (
          <>
            {/* Natural ground below fill embankment */}
            <rect x="18" y={groundY} width="604" height={Math.max(20, 240 - groundY)} fill="url(#rd-earth)" stroke="#9c6644" strokeWidth="1.1" />
            {/* Compacted Engineered Fill Embankment Trapezoid */}
            <polygon
              points={`${leftDaylightX},${groundY} ${leftHingeX},${roadTopY + 8} ${rightHingeX},${roadTopY + 8} ${rightDaylightX},${groundY}`}
              fill="url(#rd-fill)"
              stroke="#15803d"
              strokeWidth="1.6"
            />
            <line x1="18" y1={groundY} x2="622" y2={groundY} stroke="#9c6644" strokeWidth="1.3" strokeDasharray="6 4" />
            <text x={cx} y={groundY + 14} fill="#92400e" fontSize="9" fontWeight="700" textAnchor="middle" style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3px" }}>
              Natural Subgrade Level (NSL) — Compacted Fill Embankment {depthAbs.toFixed(2)} m
            </text>
          </>
        )}

        {/* Pavement Structural Layers: Sub-base (200mm DGS40) + Basecourse (150mm DGB20) + Asphalt (40mm AC14) */}
        <polygon
          points={`${leftEdgeX - 8},${roadTopY + 24} ${rightEdgeX + 8},${roadTopY + 24} ${rightEdgeX + 4},${roadTopY + 13} ${leftEdgeX - 4},${roadTopY + 13}`}
          fill="#e6dfd1"
          stroke="#5c5347"
          strokeWidth="1"
        />
        <polygon
          points={`${leftEdgeX - 4},${roadTopY + 13} ${rightEdgeX + 4},${roadTopY + 13} ${rightEdgeX},${roadTopY + 5} ${cx},${roadTopY + 5 - crownPx} ${leftEdgeX},${roadTopY + 5}`}
          fill="url(#rd-dgb)"
          stroke="#3b352c"
          strokeWidth="1"
        />
        {/* 40mm AC14 Crowned Asphalt Wearing Course */}
        <polygon
          points={`${leftEdgeX},${roadTopY + 5} ${cx},${roadTopY + 5 - crownPx} ${rightEdgeX},${roadTopY + 5} ${rightEdgeX},${roadTopY} ${cx},${roadTopY - crownPx} ${leftEdgeX},${roadTopY}`}
          fill="#36322d"
          stroke="#1c1812"
          strokeWidth="1.2"
        />

        {/* Concrete Kerb & Channel + Subsoil Edge Drains (both sides) */}
        <polygon points={`${leftEdgeX},${roadTopY + 5} ${leftEdgeX - 10},${roadTopY + 5} ${leftEdgeX - 10},${roadTopY - 4} ${leftEdgeX - 4},${roadTopY - 4} ${leftEdgeX},${roadTopY + 1}`} fill="#d4cbb8" stroke="#3b352c" strokeWidth="1.1" />
        <polygon points={`${rightEdgeX},${roadTopY + 5} ${rightEdgeX + 10},${roadTopY + 5} ${rightEdgeX + 10},${roadTopY - 4} ${rightEdgeX + 4},${roadTopY - 4} ${rightEdgeX},${roadTopY + 1}`} fill="#d4cbb8" stroke="#3b352c" strokeWidth="1.1" />
        <circle cx={leftEdgeX - 11} cy={roadTopY + 20} r="4.2" fill="#faf8f3" stroke="#1d4ed8" strokeWidth="1.5" />
        <circle cx={rightEdgeX + 11} cy={roadTopY + 20} r="4.2" fill="#faf8f3" stroke="#1d4ed8" strokeWidth="1.5" />

        {/* Centerline & Crown Crossfall Callouts */}
        <line x1={cx} y1={roadTopY - 42} x2={cx} y2={roadTopY + 32} stroke="#075985" strokeWidth="1" strokeDasharray="6 3 2 3" />
        <polygon points={`${cx},${roadTopY - crownPx - 2} ${cx - 5},${roadTopY - crownPx - 10} ${cx + 5},${roadTopY - crownPx - 10}`} fill="#1c1812" />
        <text x={cx + 8} y={roadTopY - crownPx - 4} fill="#1c1812" fontSize="8.6" fontWeight="700" style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}>
          {isNz
            ? "CL Design Grade (3.0% Crossfall · Austroads Part 3:2021 + Waka Kotahi NZTA / NZS 4404:2010 New Zealand · RCA)"
            : "CL Design Grade (3.0% Crossfall · Austroads AGRD Part 3:2021 Australia)"}
        </text>

        {/* Carriageway Width Witness Dimension */}
        <line x1={leftEdgeX} y1={roadTopY - 26} x2={rightEdgeX} y2={roadTopY - 26} stroke="#1c1812" strokeWidth="1.1" markerStart="url(#rd-arr)" markerEnd="url(#rd-arr)" />
        <line x1={leftEdgeX} y1={roadTopY - 30} x2={leftEdgeX} y2={roadTopY - 6} stroke="#6b6256" strokeWidth="0.7" strokeDasharray="2 2" />
        <line x1={rightEdgeX} y1={roadTopY - 30} x2={rightEdgeX} y2={roadTopY - 6} stroke="#6b6256" strokeWidth="0.7" strokeDasharray="2 2" />
        <text x={cx} y={roadTopY - 30} fill="#1c1812" fontSize="9.5" fontWeight="700" textAnchor="middle" style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}>
          Carriageway W = {roadWidthM.toFixed(1)} m
        </text>

        {/* Batter Slope & Pavement Layer Callouts */}
        <text x={Math.max(106, leftDaylightX + 2)} y={(groundY + roadTopY) / 2 - 4} fill={isCut ? "#9a3412" : "#166534"} fontSize="9" fontWeight="700" textAnchor="end" style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}>
          {batterSlopeHPerV.toFixed(1)}H : 1V {isCut ? "Cut Batter" : "Fill Batter"}
        </text>
        <text x={rightEdgeX + 18} y={roadTopY + 5} fill="#1c1812" fontSize="8.5" fontWeight="600" style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}>
          40mm AC14 Asphalt · 150mm DGB20
        </text>
        <text x={rightEdgeX + 18} y={roadTopY + 17} fill="#5c5347" fontSize="8.3" fontWeight="600" style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}>
          200mm DGS40 Compacted Sub-base
        </text>
        <text x={rightEdgeX + 18} y={roadTopY + 29} fill="#075985" fontSize="8.4" fontWeight="600" style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}>
          {isNz ? "NZS 4404:2010 Kerb + Geotextile Ø100 Subsoil Drain" : "SM2 Kerb + Geotextile Ø100 Subsoil Drain"}
        </text>

        {/* Bottom Earthworks Quantity Strip */}
        <rect x="0" y="252" width="640" height="26" fill="#f3ece0" />
        <text x="14" y="269" fill="#1c1812" fontSize="9.2" fontWeight="600">
          Alignment: {report.totalLengthM.toFixed(0)} m · Cut: {report.cutVolumeM3.toFixed(1)} m³ · Fill: {report.fillVolumeM3.toFixed(1)} m³ · Net: {report.netEarthworkM3.toFixed(1)} m³ · 19m Semi Swept Width: {swept.sweptWidthM.toFixed(2)} m
        </text>
      </svg>
    </div>
  );
}
