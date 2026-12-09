export interface RetainingWallDetailSvgProps {
  baseElevationM: number;
  topElevationM: number;
  retainedHeightM: number;
  stemVolumeM3: number;
  footingVolumeM3: number;
  totalConcreteVolumeM3: number;
  stemThicknessM?: number;
  footingWidthM?: number;
  footingDepthM?: number;
  jurisdiction?: "AU" | "NZ";
  onOpen3D?: () => void;
}

/**
 * Engineered Architectural/Structural Cross-Section Detail for L-07 Cantilever Retaining Wall.
 * Draws concrete aggregate hatch, reinforcing steel cage (tension + distribution + shear key),
 * compacted backfill earth hatch, Coulomb failure plane, free-draining crushed aggregate zone,
 * 100mm perforated ag-pipe, weephole, datum RL triangles, and witness dimension lines.
 */
export function RetainingWallDetailSvg({
  baseElevationM,
  topElevationM,
  retainedHeightM,
  stemVolumeM3,
  footingVolumeM3,
  totalConcreteVolumeM3,
  stemThicknessM = 0.25,
  footingWidthM = 1.1,
  footingDepthM = 0.35,
  jurisdiction = "AU",
  onOpen3D,
}: RetainingWallDetailSvgProps) {
  const isNz = jurisdiction === "NZ";
  // Scale geometry proportionally into viewBox 0 0 460 280
  const H = Math.max(0.6, Math.min(4.5, retainedHeightM));
  const pxPerM = Math.min(82, 148 / (H + footingDepthM));

  const footingTopY = 204;
  const footingH = Math.max(22, footingDepthM * pxPerM);
  const footingBotY = footingTopY + footingH;
  const stemH = H * pxPerM;
  const stemTopY = footingTopY - stemH;

  const stemW = Math.max(18, stemThicknessM * pxPerM);
  const totalFootW = Math.max(110, footingWidthM * pxPerM);
  const toeW = totalFootW * 0.28;
  const footLeftX = 112;
  const stemLeftX = footLeftX + toeW;
  const stemRightX = stemLeftX + stemW;
  const footRightX = footLeftX + totalFootW;

  const drainW = Math.max(22, 0.3 * pxPerM);
  const soilRightX = 432;
  const lowGroundX = 28;
  const lowGroundY = footingTopY - 8;

  // Coulomb active wedge line rising at ~58 deg from heel corner
  const wedgeTopX = Math.min(soilRightX - 10, footRightX + stemH * 0.62);

  return (
    <div
      data-retaining-wall-detail="true"
      style={{
        marginTop: "8px",
        borderRadius: "8px",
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
          gap: "6px",
          padding: "6px 10px",
          background: "#faf8f3",
          borderBottom: "1px solid #d4cbb8",
          fontSize: "11px",
          color: "#1c1812",
        }}
      >
        <strong>
          {isNz
            ? "NZBC B1 / NZS 3101.1:2006 (New Zealand) Retaining Wall — Section Detail A-A"
            : "AS 4678:2002 (Australia) Cantilever Retaining Wall — Section Detail A-A"}
        </strong>
        {onOpen3D && (
          <button
            type="button"
            onClick={onOpen3D}
            style={{
              padding: "3px 8px",
              borderRadius: "5px",
              border: "1px solid #075985",
              background: "#075985",
              color: "#faf8f3",
              fontSize: "10.5px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Inspect in 3D Civil Studio
          </button>
        )}
      </div>

      <div style={{ background: "#faf8f3", display: "flex", justifyContent: "center" }}>
      <svg
        viewBox="0 0 460 282"
        style={{ width: "100%", maxWidth: "660px", maxHeight: "340px", height: "auto", display: "block" }}
        aria-label="Retaining wall section"
      >
        <defs>
          {/* Concrete aggregate hatch */}
          <pattern id="rw-concrete" width="12" height="12" patternUnits="userSpaceOnUse">
            <rect width="12" height="12" fill="#e6dfd1" />
            <path d="M2 3 L4 1 L5 4 Z M8 9 L10 7 L11 10 Z" fill="#aea493" opacity="0.65" />
            <circle cx="9" cy="3" r="0.8" fill="#6b6256" />
            <circle cx="3" cy="9" r="0.8" fill="#6b6256" />
          </pattern>
          {/* Compacted earth soil hatch */}
          <pattern id="rw-soil" width="16" height="16" patternUnits="userSpaceOnUse">
            <rect width="16" height="16" fill="#f5ebe0" />
            <line x1="0" y1="6" x2="6" y2="0" stroke="#b08968" strokeWidth="0.9" opacity="0.65" />
            <line x1="6" y1="16" x2="16" y2="6" stroke="#b08968" strokeWidth="0.9" opacity="0.65" />
            <line x1="9" y1="2" x2="14" y2="7" stroke="#9c6644" strokeWidth="0.8" opacity="0.55" />
          </pattern>
          {/* Free-draining 20mm crushed aggregate gravel */}
          <pattern id="rw-gravel" width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill="#dbeafe" />
            <circle cx="3" cy="3" r="1.7" fill="none" stroke="#3b82f6" strokeWidth="0.85" />
            <circle cx="7.5" cy="7" r="1.5" fill="none" stroke="#2563eb" strokeWidth="0.85" />
            <circle cx="8" cy="2.5" r="1" fill="#60a5fa" opacity="0.5" />
          </pattern>
          <marker id="rw-arrow" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 1 L8 4 L0 7 z" fill="#1c1812" />
          </marker>
        </defs>

        {/* Subgrade soil beneath footing */}
        <rect x={lowGroundX} y={footingBotY} width={soilRightX - lowGroundX} height="34" fill="url(#rw-soil)" opacity="0.65" />
        <line x1={lowGroundX} y1={footingBotY} x2={soilRightX} y2={footingBotY} stroke="#9c6644" strokeWidth="0.8" strokeDasharray="3 3" />

        {/* Retained compacted soil mass behind drainage layer */}
        <polygon
          points={`${stemRightX + drainW},${stemTopY + 10} ${soilRightX},${stemTopY + 10} ${soilRightX},${footingTopY} ${stemRightX + drainW},${footingTopY}`}
          fill="url(#rw-soil)"
          stroke="#9c6644"
          strokeWidth="1"
        />
        {/* Turf / top finished grade line */}
        <line x1={stemRightX} y1={stemTopY + 10} x2={soilRightX} y2={stemTopY + 10} stroke="#15803d" strokeWidth="2.4" />

        {/* Free-draining crushed aggregate zone behind wall stem + Geotextile Filter Fabric wrap */}
        <rect
          x={stemRightX}
          y={stemTopY + 14}
          width={drainW}
          height={Math.max(12, footingTopY - (stemTopY + 14))}
          fill="url(#rw-gravel)"
          stroke="#2563eb"
          strokeWidth="0.9"
          strokeDasharray="3 2"
        />
        {/* Geotextile filter membrane separating 20mm aggregate from retained clay/soil */}
        <polyline
          points={`${stemRightX + 1},${stemTopY + 14} ${stemRightX + drainW},${stemTopY + 14} ${stemRightX + drainW},${footingTopY}`}
          fill="none"
          stroke="#7c3aed"
          strokeWidth="2.1"
          strokeDasharray="5 2"
        />

        {/* Lower finished ground in front of toe */}
        <polygon
          points={`${lowGroundX},${lowGroundY} ${stemLeftX},${lowGroundY} ${stemLeftX},${footingTopY} ${footLeftX},${footingTopY} ${footLeftX},${footingBotY} ${lowGroundX},${footingBotY}`}
          fill="url(#rw-soil)"
          opacity="0.78"
        />
        <line x1={lowGroundX} y1={lowGroundY} x2={stemLeftX} y2={lowGroundY} stroke="#15803d" strokeWidth="2.2" />

        {/* Reinforced Concrete Cantilever Wall + Footing + Shear Key */}
        <path
          d={`M ${footLeftX} ${footingTopY}
              L ${stemLeftX} ${footingTopY}
              L ${stemLeftX} ${stemTopY}
              L ${stemRightX} ${stemTopY}
              L ${stemRightX} ${footingTopY}
              L ${footRightX} ${footingTopY}
              L ${footRightX} ${footingBotY}
              L ${stemRightX + 6} ${footingBotY}
              L ${stemRightX + 6} ${footingBotY + 14}
              L ${stemLeftX - 4} ${footingBotY + 14}
              L ${stemLeftX - 4} ${footingBotY}
              L ${footLeftX} ${footingBotY} Z`}
          fill="url(#rw-concrete)"
          stroke="#26221c"
          strokeWidth="2"
          strokeLinejoin="miter"
        />

        {/* Reinforcing Steel Cage (N16 Vertical Tension Bars + Heel Bars + Distribution Dots) */}
        {/* Back face tension steel (main flexural bars) */}
        <path
          d={`M ${stemRightX - 5} ${stemTopY + 6}
              L ${stemRightX - 5} ${footingBotY - 6}
              L ${footRightX - 8} ${footingBotY - 6}`}
          fill="none"
          stroke="#dc2626"
          strokeWidth="1.8"
        />
        {/* Front face nominal bar + toe bar */}
        <path
          d={`M ${stemLeftX + 5} ${stemTopY + 6}
              L ${stemLeftX + 5} ${footingBotY - 6}
              L ${footLeftX + 7} ${footingBotY - 6}`}
          fill="none"
          stroke="#dc2626"
          strokeWidth="1.4"
        />
        {/* Top heel tension steel */}
        <line
          x1={footLeftX + 7}
          y1={footingTopY + 6}
          x2={footRightX - 8}
          y2={footingTopY + 6}
          stroke="#dc2626"
          strokeWidth="1.6"
        />
        {/* Shear key U-bar */}
        <path
          d={`M ${stemLeftX} ${footingBotY - 6} L ${stemLeftX} ${footingBotY + 10} L ${stemRightX + 1} ${footingBotY + 10} L ${stemRightX + 1} ${footingBotY - 6}`}
          fill="none"
          stroke="#dc2626"
          strokeWidth="1.3"
        />
        {/* Horizontal distribution bar dots */}
        {[0.2, 0.45, 0.7, 0.9].map((f, idx) => (
          <circle
            key={idx}
            cx={stemRightX - 8}
            cy={stemTopY + f * stemH}
            r="1.7"
            fill="#991b1b"
          />
        ))}

        {/* 100mm Perforated Agricultural Drain Pipe + Weephole */}
        <circle
          cx={stemRightX + drainW * 0.45}
          cy={footingTopY - 10}
          r="6.5"
          fill="#ffffff"
          stroke="#1d4ed8"
          strokeWidth="1.8"
        />
        <circle cx={stemRightX + drainW * 0.45} cy={footingTopY - 10} r="2.2" fill="#1d4ed8" />
        {/* Weephole sleeve through stem */}
        <line
          x1={stemLeftX}
          y1={lowGroundY - 6}
          x2={stemRightX}
          y2={lowGroundY - 9}
          stroke="#0284c7"
          strokeWidth="2.5"
        />

        {/* Coulomb active earth failure plane */}
        <line
          x1={footRightX}
          y1={footingBotY}
          x2={wedgeTopX}
          y2={stemTopY + 10}
          stroke="#b45309"
          strokeWidth="1.3"
          strokeDasharray="5 4"
        />
        <text
          x={wedgeTopX + 8}
          y={stemTopY + 26}
          fill="#92400e"
          fontSize="8.5"
          fontWeight="700"
          style={{ paintOrder: "stroke", stroke: "#ffffff", strokeWidth: "3.5px" }}
        >
          Active Soil Wedge (φ = 30°)
        </text>

        {/* Datum RL Triangles & Elevation Callouts */}
        {/* Top RL */}
        <polygon points={`${stemRightX + 46},${stemTopY} ${stemRightX + 41},${stemTopY - 8} ${stemRightX + 51},${stemTopY - 8}`} fill="#1c1812" />
        <line x1={stemRightX + 4} y1={stemTopY} x2={stemRightX + 135} y2={stemTopY} stroke="#1c1812" strokeWidth="0.8" />
        <text x={stemRightX + 55} y={stemTopY - 4} fill="#1c1812" fontSize="9.5" fontWeight="700" style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}>
          Top {topElevationM.toFixed(2)} m {isNz ? "NZVD2016" : "AHD"}
        </text>

        {/* Base RL */}
        <polygon points={`${footRightX + 24},${footingTopY} ${footRightX + 19},${footingTopY - 8} ${footRightX + 29},${footingTopY - 8}`} fill="#1c1812" />
        <line x1={footRightX + 4} y1={footingTopY} x2={footRightX + 115} y2={footingTopY} stroke="#1c1812" strokeWidth="0.8" />
        <text x={footRightX + 33} y={footingTopY - 4} fill="#1c1812" fontSize="9.5" fontWeight="700" style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}>
          Base {baseElevationM.toFixed(2)} m {isNz ? "NZVD2016" : "AHD"}
        </text>

        {/* Left Dimension Line: Retained Height H */}
        <line x1="68" y1={stemTopY} x2="68" y2={footingTopY} stroke="#1c1812" strokeWidth="1" markerStart="url(#rw-arrow)" markerEnd="url(#rw-arrow)" />
        <line x1="60" y1={stemTopY} x2={stemLeftX - 4} y2={stemTopY} stroke="#6b6256" strokeWidth="0.7" strokeDasharray="2 2" />
        <line x1="60" y1={footingTopY} x2={footLeftX - 4} y2={footingTopY} stroke="#6b6256" strokeWidth="0.7" strokeDasharray="2 2" />
        <text x="63" y={(stemTopY + footingTopY) / 2 + 3} fill="#1c1812" fontSize="9.5" fontWeight="700" textAnchor="end">
          H = {retainedHeightM.toFixed(2)}m
        </text>

        {/* Callouts with crisp warm ivory halos so labels never clash with hatching */}
        <text
          x={stemRightX + drainW + 8}
          y={footingTopY - 30}
          fill="#1d4ed8"
          fontSize="8.3"
          fontWeight="700"
          style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3.5px" }}
        >
          20mm Gravel + Geotextile Wrap + Ø100 Ag-Pipe
        </text>
        <text
          x={lowGroundX + 4}
          y={lowGroundY - 12}
          fill="#075985"
          fontSize="8.2"
          fontWeight="700"
          style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}
        >
          Ø50 Weephole @ 1200–1500
        </text>
        <text
          x="230"
          y={footingBotY + 26}
          fill="#3b352c"
          fontSize="7.3"
          fontWeight="700"
          textAnchor="middle"
          style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}
        >
          {isNz
            ? `RC Footing (${footingWidthM.toFixed(2)}m × ${footingDepthM.toFixed(2)}m) · 50mm Cover (NZS 3101.1:2006 NZ · CPEng PS1 / BCA)`
            : `RC Footing (${footingWidthM.toFixed(2)}m × ${footingDepthM.toFixed(2)}m) · 50mm Earth / 40mm Exposed Cover (AS 3600:2018 AU)`}
        </text>

        {/* Bottom Quantity Strip */}
        <rect x="0" y="258" width="460" height="24" fill="#f3ece0" />
        <text x="12" y="274" fill="#3b352c" fontSize="9" fontWeight="600">
          Stem: {stemVolumeM3.toFixed(2)} m³ · Footing: {footingVolumeM3.toFixed(2)} m³ · Total Concrete: {totalConcreteVolumeM3.toFixed(2)} m³
        </text>
      </svg>
      </div>
    </div>
  );
}
