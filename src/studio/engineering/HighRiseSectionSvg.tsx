import React from "react";
import type { JurisdictionCode } from "./standardsLawPack";

export interface HighRiseSectionSvgProps {
  storeys: number;
  sliceLevel: number;
  floorToFloorM: number;
  effectiveHeightM: number;
  totalHeightM: number;
  spandrelMm: number;
  hasSprinklers: boolean;
  hasDualFireStairs: boolean;
  gfaM2: number;
  concreteVolM3: number;
  driftDenominator: number;
  jurisdiction?: JurisdictionCode;
}

/**
 * Architectural & Structural/Fire High-Rise Section Detail F-F.
 * Renders warm architectural drafting linework showing stacked post-tensioned slabs,
 * reinforced concrete shear core, fire-isolated stairs, sprinkler & HVAC risers,
 * 25.0 m high-rise statutory threshold datum, and AU/NZ jurisdiction annotations.
 */
export function HighRiseSectionSvg({
  storeys,
  sliceLevel,
  floorToFloorM,
  effectiveHeightM,
  totalHeightM,
  spandrelMm,
  hasSprinklers,
  hasDualFireStairs,
  gfaM2,
  concreteVolM3,
  driftDenominator,
  jurisdiction = "AU",
}: HighRiseSectionSvgProps) {
  const isNz = jurisdiction === "NZ";
  const clampedStoreys = Math.max(4, Math.min(24, Math.round(storeys)));
  const clampedSlice = Math.max(1, Math.min(clampedStoreys, Math.round(sliceLevel)));

  // Vertical layout inside viewBox 0 0 640 315
  const groundY = 236;
  const basementBotY = 264;
  const roofMaxTopY = 58;
  const availH = groundY - roofMaxTopY;
  const floorPx = Math.min(24, availH / clampedStoreys);
  const bldgLeftX = 128;
  const bldgRightX = 368;
  const bldgW = bldgRightX - bldgLeftX;
  const coreLeftX = bldgLeftX + bldgW * 0.37;
  const coreW = bldgW * 0.26;
  const topSlabY = groundY - clampedStoreys * floorPx;
  const sliceY = groundY - clampedSlice * floorPx;

  // 25m effective height threshold marker (NCC 2022 Vol 1 E1.5 Australia / NZBC C/AS2 New Zealand high-rise trigger)
  const thresholdStoreyRatio = 25.0 / Math.max(effectiveHeightM + floorToFloorM, 26);
  const thresholdY = groundY - Math.min(availH - 4, thresholdStoreyRatio * (clampedStoreys * floorPx));
  const exceeds25m = effectiveHeightM > 25;

  const levelsToShow = Array.from({ length: clampedStoreys }, (_, idx) => idx + 1);
  const labelStep = clampedStoreys > 14 ? 3 : clampedStoreys > 9 ? 2 : 1;

  return (
    <div
      data-highrise-section-detail="true"
      style={{
        borderRadius: "10px",
        border: "1px solid #d4cbb8",
        background: "#faf8f3",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "6px",
          padding: "8px 12px",
          borderBottom: "1px solid #e2dac9",
          background: "#f3ece0",
          fontSize: "12px",
        }}
      >
        <strong style={{ color: "#1c1812" }}>
          {isNz
            ? "New Zealand Multi-Storey High-Rise Section Detail F-F (NZBC B1 / C/AS2 / NZS 3101.1:2006)"
            : "Australian Multi-Storey High-Rise Section Detail F-F (NCC 2022 Vol 1 Type A / AS 3600:2018)"}
        </strong>
        <span style={{ color: "#1d4ed8", fontWeight: 700, fontSize: "12px" }}>
          {clampedStoreys} Storeys · Eff. Height {effectiveHeightM.toFixed(1)} m · FRL 120/120/120
        </span>
      </div>

      <svg
        viewBox="0 0 640 315"
        style={{ width: "100%", maxWidth: "820px", maxHeight: "340px", height: "auto", margin: "0 auto", display: "block", background: "#faf8f3" }}
        role="img"
        aria-label={
          isNz
            ? `New Zealand ${clampedStoreys}-storey high-rise section showing RC core, stairs, sprinklers, and NZBC effective height`
            : `Australia ${clampedStoreys}-storey high-rise section showing RC core, stairs, sprinklers, and NCC 2022 Vol 1 effective height`
        }
      >
        <defs>
          <pattern id="hr-conc" width="10" height="10" patternUnits="userSpaceOnUse">
            <rect width="10" height="10" fill="#dfd9cd" />
            <path d="M2 2 L4 1 L4 4 Z M7 7 L9 6 L9 9 Z" fill="#a89f8e" opacity="0.7" />
          </pattern>
          <pattern id="hr-soil" width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill="#efe4d4" />
            <line x1="0" y1="7" x2="7" y2="0" stroke="#b08968" strokeWidth="0.8" opacity="0.65" />
            <line x1="7" y1="14" x2="14" y2="7" stroke="#b08968" strokeWidth="0.8" opacity="0.65" />
          </pattern>
          <marker id="hr-arrow" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 1 L8 4 L0 7 z" fill="#1c1812" />
          </marker>
        </defs>

        {/* Ground & Subterranean Basement Soil */}
        <rect x="20" y={groundY} width="600" height={basementBotY - groundY + 12} fill="url(#hr-soil)" opacity="0.7" />
        <line x1="20" y1={groundY} x2="620" y2={groundY} stroke="#15803d" strokeWidth="2.2" />

        {/* Basement B1 Structural Box + Vehicle Entry Ramp */}
        <rect
          x={bldgLeftX - 18}
          y={groundY}
          width={bldgW + 36}
          height={basementBotY - groundY}
          fill="#f7f4ee"
          stroke="#4a4339"
          strokeWidth="2"
        />
        <polygon
          points={`${bldgLeftX - 16},${groundY + 2} ${bldgLeftX + 18},${basementBotY - 2} ${bldgLeftX - 16},${basementBotY - 2}`}
          fill="#cfc7b8"
          stroke="#6b6256"
          strokeWidth="0.8"
        />
        <text
          x={coreLeftX + coreW + 6}
          y={groundY + 17}
          fontSize="7.4"
          fontWeight="700"
          fill="#4a4339"
        >
          B1 Carpark &amp; Raft
        </text>

        {/* Tower Perimeter Envelope (Curtain Wall + Spandrels) */}
        <rect
          x={bldgLeftX}
          y={topSlabY}
          width={bldgW}
          height={groundY - topSlabY}
          fill="#eef4f6"
          stroke="#2f2a24"
          strokeWidth="1.6"
        />

        {/* Central Reinforced Concrete Shear Core (Full Height + Lift Overrun) */}
        <rect
          x={coreLeftX}
          y={topSlabY - 18}
          width={coreW}
          height={basementBotY - (topSlabY - 18)}
          fill="url(#hr-conc)"
          stroke="#4a4339"
          strokeWidth="1.8"
        />

        {/* Rooftop Plant Screen & Lift Overrun */}
        <rect
          x={bldgLeftX + 12}
          y={topSlabY - 14}
          width={bldgW * 0.22}
          height="14"
          fill="#b8afa0"
          stroke="#4a4339"
          strokeWidth="1.1"
        />
        <rect
          x={bldgRightX - bldgW * 0.26}
          y={topSlabY - 12}
          width={bldgW * 0.22}
          height="12"
          fill="#c7bfb1"
          stroke="#4a4339"
          strokeWidth="1.1"
        />
        <text x={coreLeftX + coreW / 2} y={topSlabY - 22} fontSize="7.8" fontWeight="700" fill="#1c1812" textAnchor="middle">
          RC Lift Overrun &amp; Rooftop Plant
        </text>

        {/* Floor Slabs, Interior Rooms, Stairs, Columns & MEP Risers */}
        {levelsToShow.map((lvl) => {
          const yBot = groundY - (lvl - 1) * floorPx;
          const yTop = groundY - lvl * floorPx;
          const aboveSlice = lvl > clampedSlice;
          return (
            <g key={lvl} opacity={aboveSlice ? 0.26 : 1}>
              {/* Interior warm partition tone in cutaway bay */}
              <rect
                x={coreLeftX + coreW + 2}
                y={yTop + 3}
                width={bldgRightX - (coreLeftX + coreW) - 5}
                height={Math.max(2, floorPx - 4)}
                fill={lvl % 2 === 0 ? "#f5e6d8" : "#efe7da"}
              />
              {/* Post-tensioned slab */}
              <rect
                x={bldgLeftX}
                y={yTop}
                width={bldgW}
                height={Math.max(2.6, Math.min(4.2, floorPx * 0.2))}
                fill="#8f8678"
                stroke="#3b352c"
                strokeWidth="0.6"
              />
              {/* Curtain wall spandrel band on exterior left & right */}
              <rect x={bldgLeftX - 1.5} y={yTop - 1} width="4" height={Math.max(3, floorPx * 0.34)} fill="#2f2a24" />
              <rect x={bldgRightX - 2.5} y={yTop - 1} width="4" height={Math.max(3, floorPx * 0.34)} fill="#2f2a24" />
              {/* Fire-isolated dog-leg stair flight inside shear core */}
              <polyline
                points={`${coreLeftX + 6},${yBot - 2} ${coreLeftX + coreW * 0.48},${(yBot + yTop) / 2} ${coreLeftX + 6},${yTop + 3}`}
                fill="none"
                stroke="#7c2d12"
                strokeWidth="1.2"
              />
              {/* Horizontal sprinkler branch main under ceiling */}
              {hasSprinklers && (
                <line
                  x1={coreLeftX + coreW + 4}
                  y1={yTop + Math.max(4, floorPx * 0.28)}
                  x2={bldgRightX - 8}
                  y2={yTop + Math.max(4, floorPx * 0.28)}
                  stroke="#dc2626"
                  strokeWidth="1.1"
                />
              )}
              {/* Level tag on left */}
              {(lvl === 1 || lvl === clampedStoreys || lvl % labelStep === 0) && (
                <text x={bldgLeftX - 8} y={yBot - 2} fontSize="7.4" fontWeight="600" fill="#4a4339" textAnchor="end">
                  {lvl === 1 ? "G" : `L${String(lvl - 1).padStart(2, "0")}`}
                </text>
              )}
            </g>
          );
        })}

        {/* Vertical Fire Sprinkler Wet-Riser & HVAC Supply Shaft */}
        {hasSprinklers && (
          <line
            x1={coreLeftX + coreW + 5}
            y1={topSlabY + 3}
            x2={coreLeftX + coreW + 5}
            y2={basementBotY - 4}
            stroke="#dc2626"
            strokeWidth="2.2"
          />
        )}
        <line
          x1={coreLeftX - 6}
          y1={topSlabY - 8}
          x2={coreLeftX - 6}
          y2={groundY - 4}
          stroke="#0d9488"
          strokeWidth="2.4"
        />

        {/* Active 3D Floor Slice Marker */}
        {clampedSlice < clampedStoreys && (
          <g>
            <line
              x1={bldgLeftX - 24}
              y1={sliceY}
              x2={bldgRightX + 18}
              y2={sliceY}
              stroke="#b45309"
              strokeWidth="1.4"
              strokeDasharray="5 3"
            />
            <text x={bldgRightX + 22} y={sliceY + 3} fontSize="7.8" fontWeight="700" fill="#b45309">
              3D Slice: L{clampedSlice}
            </text>
          </g>
        )}

        {/* 25.0 m High-Rise Statutory Threshold Line */}
        {exceeds25m && (
          <g>
            <line
              x1={bldgLeftX - 28}
              y1={thresholdY}
              x2={bldgRightX + 6}
              y2={thresholdY}
              stroke="#dc2626"
              strokeWidth="1.2"
              strokeDasharray="4 3"
            />
            <text
              x={bldgLeftX + 4}
              y={thresholdY - 3}
              fontSize="7.2"
              fontWeight="700"
              fill="#b91c1c"
              style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}
            >
              25m Trigger ({isNz ? "NZBC C/AS2, New Zealand" : "NCC 2022 E1.5, Australia"})
            </text>
          </g>
        )}

        {/* Left Effective Height Dimension Line */}
        <line
          x1="78"
          y1={topSlabY + floorPx}
          x2="78"
          y2={groundY}
          stroke="#1c1812"
          strokeWidth="1"
          markerStart="url(#hr-arrow)"
          markerEnd="url(#hr-arrow)"
        />
        <line x1="72" y1={topSlabY + floorPx} x2={bldgLeftX - 18} y2={topSlabY + floorPx} stroke="#6b6256" strokeWidth="0.7" strokeDasharray="2 2" />
        <text x="73" y={(topSlabY + floorPx + groundY) / 2} fontSize="8.2" fontWeight="700" fill="#1c1812" textAnchor="end">
          Eff. H
        </text>
        <text x="73" y={(topSlabY + floorPx + groundY) / 2 + 10} fontSize="8.2" fontWeight="700" fill="#1d4ed8" textAnchor="end">
          {effectiveHeightM.toFixed(1)}m
        </text>

        {/* Right Engineering & Regulatory Annotation Block */}
        <g transform="translate(392, 66)">
          <rect x="0" y="0" width="234" height="156" rx="6" fill="#ffffff" stroke="#d4cbb8" strokeWidth="1" />
          <text x="10" y="16" fontSize="8.6" fontWeight="700" fill="#1c1812">
            {isNz ? "New Zealand High-Rise Schedule (NZBC / NZS)" : "Australia High-Rise Schedule (NCC 2022 Vol 1)"}
          </text>
          <line x1="10" y1="22" x2="224" y2="22" stroke="#e5dfd1" strokeWidth="0.9" />
          <text x="10" y="36" fontSize="7.8" fill="#3b352c" fontWeight="600">
            • Core &amp; Slabs: FRL 120/120/120 ({isNz ? "NZS 3101.1:2006" : "AS 3600:2018"})
          </text>
          <text x="10" y="51" fontSize="7.8" fill={hasSprinklers ? "#15803d" : "#b91c1c"} fontWeight="700">
            • Sprinklers: {hasSprinklers ? "ACTIVE" : "OMITTED"} ({isNz ? "NZS 4541:2020" : "AS 2118.1:2017"})
          </text>
          <text x="10" y="66" fontSize="7.8" fill={hasDualFireStairs ? "#15803d" : "#b91c1c"} fontWeight="700">
            • Fire-Isolated Stairs: {hasDualFireStairs ? "2× Core Exits" : "1× Single"} ({isNz ? "NZBC D1/AS1, New Zealand" : "NCC 2022 D2.13, Australia"})
          </text>
          <text x="10" y="81" fontSize="7.8" fill="#3b352c" fontWeight="600">
            • Curtain-Wall Spandrel: {spandrelMm} mm ({isNz ? "NZBC C/AS2, New Zealand" : "NCC 2022 C2.6, Australia"})
          </text>
          <text x="10" y="96" fontSize="7.8" fill="#0d9488" fontWeight="600">
            • Mechanical Riser: Pressurised Core ({isNz ? "NZBC G4, New Zealand" : "AS 1668.1:2015 / AS 1668.2:2024, Australia"})
          </text>
          <text x="10" y="111" fontSize="7.8" fill="#3b352c" fontWeight="600">
            • Lateral Drift Ratio: H/{driftDenominator} ({isNz ? "NZS 1170.5:2004, New Zealand" : "AS 1170.4:2024, Australia"})
          </text>
          <text x="10" y="128" fontSize="7.3" fill="#6b6256">
            Total Height: {totalHeightM.toFixed(1)} m · Floor-to-Floor: {floorToFloorM.toFixed(1)} m
          </text>
          <text x="10" y="143" fontSize="7.2" fill="#6b6256">
            {isNz
              ? "Reference aid (New Zealand) — CPEng PS1/PS2 · FENZ · BCA"
              : "Reference aid (Australia) — RPEQ / Fire Eng · Certifier"}
          </text>
        </g>

        {/* Bottom Quantity Strip */}
        <rect x="0" y="290" width="640" height="25" fill="#f3ece0" />
        <text x="12" y="306" fontSize="8.8" fontWeight="600" fill="#3b352c">
          Gross Floor Area: {gfaM2.toLocaleString()} m² · RC Frame &amp; Core Concrete: {concreteVolM3.toFixed(0)} m³ · Cutaway Slice: L{clampedSlice}/{clampedStoreys} ·{" "}
          {isNz ? "New Zealand (NZBC / NZS)" : "Australia (NCC 2022 Vol 1 / AS)"}
        </text>
      </svg>
    </div>
  );
}
