import { extractContoursAndSpotElevation, type Point3D as SurveyPoint3D } from "../geospatialSurvey";

export interface GeospatialProfileSvgProps {
  vertices: readonly SurveyPoint3D[];
  triangles: readonly (readonly [number, number, number])[];
  datumZ: number;
  surfaceArea2D: number;
  jurisdiction?: "AU" | "NZ";
}

/**
 * Survey Longitudinal Terrain & Cut/Fill Section Profile Detail D-D.
 * Samples exact elevation points across Y = 18.0 m on the live constrained TIN surface
 * and plots Natural Surface Level (NSL) against the Design Finished Grade Datum with
 * shaded Cut & Fill pockets and AHD / NZVD2016 elevation grid.
 */
export function GeospatialProfileSvg({
  vertices,
  triangles,
  datumZ,
  surfaceArea2D,
  jurisdiction = "AU",
}: GeospatialProfileSvgProps) {
  const sampleCount = 25;
  const maxChainage = 36;
  const samples: Array<{ xM: number; zM: number }> = [];

  for (let i = 0; i < sampleCount; i++) {
    const xM = (i / (sampleCount - 1)) * maxChainage;
    const clampedX = Math.max(0.05, Math.min(maxChainage - 0.05, xM));
    const q = extractContoursAndSpotElevation(vertices, triangles, 1.0, { x: clampedX, y: 18.0 });
    samples.push({ xM, zM: q.spotElevation.spotElevationM ?? datumZ });
  }

  const zs = samples.map((s) => s.zM);
  const minZ = Math.floor(Math.min(...zs, datumZ) - 0.6);
  const maxZ = Math.ceil(Math.max(...zs, datumZ) + 0.6);
  const zSpan = Math.max(1.5, maxZ - minZ);

  const left = 54;
  const right = 612;
  const top = 28;
  const bot = 202;
  const plotW = right - left;
  const plotH = bot - top;

  const toX = (xM: number) => left + (xM / maxChainage) * plotW;
  const toY = (zM: number) => bot - ((zM - minZ) / zSpan) * plotH;

  const datumY = toY(datumZ);

  // Natural ground polyline & filled strata polygon
  const nslPts = samples.map((s) => `${toX(s.xM).toFixed(1)},${toY(s.zM).toFixed(1)}`).join(" ");
  const groundFillPoly = `${toX(0).toFixed(1)},${bot} ${nslPts} ${toX(maxChainage).toFixed(1)},${bot}`;

  // Separate Cut (NSL > datumZ) and Fill (NSL < datumZ) polygons cleanly using clip paths
  let maxCutM = 0;
  let maxFillM = 0;
  for (const s of samples) {
    if (s.zM > datumZ) maxCutM = Math.max(maxCutM, s.zM - datumZ);
    if (s.zM < datumZ) maxFillM = Math.max(maxFillM, datumZ - s.zM);
  }

  const elevTicks: number[] = [];
  for (let z = minZ; z <= maxZ; z += Math.max(1, Math.round(zSpan / 5))) {
    elevTicks.push(z);
  }

  const isNz = jurisdiction === "NZ";

  return (
    <div
      data-geospatial-profile-detail="true"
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
          {isNz
            ? "Geospatial Longitudinal Survey Profile D-D (Section Y = 18.0 m · NZGD2000 / NZTM2000 → NZVD2016)"
            : "Geospatial Longitudinal Survey Profile D-D (Section Y = 18.0 m · GDA2020 / MGA56 → AHD)"}
        </strong>
        <span style={{ fontSize: "11px", color: "#075985", fontWeight: 600 }}>
          Design Datum RL {datumZ.toFixed(2)} m · Max Cut +{maxCutM.toFixed(2)} m · Max Fill −{maxFillM.toFixed(2)} m
        </span>
      </div>

      <svg
        viewBox="0 0 640 256"
        style={{ width: "100%", maxWidth: "820px", maxHeight: "330px", height: "auto", margin: "0 auto", display: "block" }}
        aria-label="Geospatial survey longitudinal profile and cut fill section"
      >
        <defs>
          <pattern id="geo-soil" width="14" height="14" patternUnits="userSpaceOnUse">
            <rect width="14" height="14" fill="#f5ebe0" />
            <line x1="0" y1="6" x2="6" y2="0" stroke="#b08968" strokeWidth="0.85" opacity="0.55" />
            <line x1="6" y1="14" x2="14" y2="6" stroke="#b08968" strokeWidth="0.85" opacity="0.55" />
          </pattern>
          <pattern id="geo-cut" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="rgba(245, 158, 11, 0.25)" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#d97706" strokeWidth="1.2" />
          </pattern>
          <pattern id="geo-fill" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
            <rect width="8" height="8" fill="rgba(14, 165, 233, 0.22)" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#0284c7" strokeWidth="1.2" />
          </pattern>
          <clipPath id="clip-above-datum">
            <rect x={left} y={top} width={plotW} height={Math.max(0, datumY - top)} />
          </clipPath>
          <clipPath id="clip-below-datum">
            <rect x={left} y={datumY} width={plotW} height={Math.max(0, bot - datumY)} />
          </clipPath>
        </defs>

        {/* Elevation horizontal gridlines */}
        {elevTicks.map((z) => {
          const y = toY(z);
          return (
            <g key={z}>
              <line x1={left} y1={y} x2={right} y2={y} stroke="#d4cbb8" strokeWidth="1" />
              <text x={left - 6} y={y + 3} fill="#5c5347" fontSize="9" textAnchor="end">
                {z.toFixed(1)}m
              </text>
            </g>
          );
        })}

        {/* Chainage vertical gridlines */}
        {[0, 6, 12, 18, 24, 30, 36].map((ch) => {
          const x = toX(ch);
          return (
            <g key={ch}>
              <line x1={x} y1={top} x2={x} y2={bot} stroke="#f3ece0" strokeWidth="1" />
              <text x={x} y={bot + 14} fill="#5c5347" fontSize="9" textAnchor="middle">
                CH {ch}m
              </text>
            </g>
          );
        })}

        {/* Natural ground soil fill */}
        <polygon points={groundFillPoly} fill="url(#geo-soil)" />

        {/* Amber Cut Zone (portion of NSL rising ABOVE datum plane) */}
        <polygon points={groundFillPoly} fill="url(#geo-cut)" clipPath="url(#clip-above-datum)" />

        {/* Cyan Fill Zone (portion between datum plane and NSL dipping BELOW datum) */}
        <polygon
          points={`${toX(0).toFixed(1)},${datumY.toFixed(1)} ${nslPts} ${toX(maxChainage).toFixed(1)},${datumY.toFixed(1)}`}
          fill="url(#geo-fill)"
          clipPath="url(#clip-below-datum)"
        />

        {/* Natural Surface Level (NSL) Curve */}
        <polyline points={nslPts} fill="none" stroke="#15803d" strokeWidth="2.4" />

        {/* Design Finished Grade Datum Line */}
        <line x1={left} y1={datumY} x2={right} y2={datumY} stroke="#0284c7" strokeWidth="2" strokeDasharray="7 4" />
        <polygon points={`${right - 22},${datumY} ${right - 27},${datumY - 8} ${right - 17},${datumY - 8}`} fill="#0284c7" />
        <text
          x={right - 30}
          y={datumY - 6}
          fill="#075985"
          fontSize="9.5"
          fontWeight="700"
          textAnchor="end"
          style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3.5px" }}
        >
          {isNz
            ? `Design Finished Grade RL ${datumZ.toFixed(2)} m NZVD2016`
            : `Design Finished Grade RL ${datumZ.toFixed(2)} m AHD`}
        </text>

        {/* Legend badges */}
        <g transform="translate(66, 38)">
          <rect x="0" y="-8" width="12" height="9" fill="url(#geo-cut)" stroke="#d97706" />
          <text x="16" y="0" fill="#92400e" fontSize="9" fontWeight="700">Cut Zone</text>
          <rect x="78" y="-8" width="12" height="9" fill="url(#geo-fill)" stroke="#0284c7" />
          <text x="94" y="0" fill="#075985" fontSize="9" fontWeight="700">Fill Zone</text>
          <line x1="158" y1="-3" x2="174" y2="-3" stroke="#15803d" strokeWidth="2.4" />
          <text x="179" y="0" fill="#166534" fontSize="9" fontWeight="700">Natural Surface (NSL)</text>
        </g>

        {/* Axes border */}
        <rect x={left} y={top} width={plotW} height={plotH} fill="none" stroke="#aea493" strokeWidth="1.2" />

        {/* Bottom Survey Control Strip */}
        <rect x="0" y="230" width="640" height="26" fill="#f3ece0" />
        <text x="14" y="247" fill="#1c1812" fontSize="9.0" fontWeight="600">
          {isNz
            ? `TIN Surface Area: ${surfaceArea2D.toFixed(0)} m² (${triangles.length} tris) · LINZ Rules 2021 (New Zealand) · BCA · Datum: NZGD2000 / NZVD2016`
            : `TIN Surface Area: ${surfaceArea2D.toFixed(0)} m² (${triangles.length} triangles) · Geoid N = 41.250 m · ICSM SP1 v2.2:2020 (Australia) · Datum: GDA2020 / AHD`}
        </text>
      </svg>
    </div>
  );
}
