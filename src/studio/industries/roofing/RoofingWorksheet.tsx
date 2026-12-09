import { useId, useMemo, useState } from "react";
import {
  calculateRoofTakeoff,
  calculateUnequalPitchValleyIntersection,
  generatePyramidHipRoof,
  generateStandardHipRoof,
  generateLShapedHipValleyRoof,
  type Point3D,
  type RoofTakeoffSummary,
} from "./roofGeometry.ts";
import { CuttingListPanel } from "./CuttingListPanel.tsx";
import { FlashingFixingsPanel } from "./FlashingFixingsPanel.tsx";
import { Roof3DViewport, type RoofBattenType } from "./Roof3DViewport.tsx";
import { RoofAssemblyDetailSvg } from "./RoofAssemblyDetailSvg.tsx";
import { calculateTopHatBattenSchedule } from "./flashingSchedules.ts";

export interface RoofingWorksheetProps {
  draftPlanes?: Array<{
    id: string;
    grossPlanAreaM2: number;
    pitchDegrees: number;
  }>;
  onApplyTakeoff?: (summary: RoofTakeoffSummary) => void;
  disabled?: boolean;
}

type PresetType = "standard-hip" | "pyramid-hip" | "unequal-valley" | "gable-rake";

const EDGE_COLORS: Record<string, { stroke: string; label: string; bg: string }> = {
  hip: { stroke: "#f59e0b", label: "Hip (Ext. Angle)", bg: "rgba(245, 158, 11, 0.15)" },
  valley: { stroke: "#06b6d4", label: "Valley (Trough)", bg: "rgba(6, 182, 212, 0.15)" },
  ridge: { stroke: "#a855f7", label: "Ridge (Apex)", bg: "rgba(168, 85, 247, 0.15)" },
  eave: { stroke: "#10b981", label: "Eaves (Gutter)", bg: "rgba(16, 185, 129, 0.15)" },
  rake: { stroke: "#f43f5e", label: "Rake / Verge", bg: "rgba(244, 63, 94, 0.15)" },
  boundary: { stroke: "#aea493", label: "Boundary", bg: "rgba(174, 164, 147, 0.15)" },
  abutment: { stroke: "#3b82f6", label: "Abutment Wall", bg: "rgba(59, 130, 246, 0.15)" },
};

export function RoofingWorksheet({ draftPlanes: _draftPlanes, disabled = false }: RoofingWorksheetProps) {
  const prefix = useId();
  const [activePreset, setActivePreset] = useState<PresetType>("standard-hip");
  const [viewMode, setViewMode] = useState<"3d-iso" | "2d-unfolded" | "stock-nesting" | "flashings-schedules">("3d-iso");
  const [selectedFaceId, setSelectedFaceId] = useState<string | null>(null);

  // Custom preset parameters
  const [hipLength, setHipLength] = useState(14);
  const [hipSpan, setHipSpan] = useState(8);
  const [hipPitch, setHipPitch] = useState(22.5);

  const [valleyPitch1, setValleyPitch1] = useState(22.5);
  const [valleyPitch2, setValleyPitch2] = useState(30.0);
  const [battenType, setBattenType] = useState<RoofBattenType>("bluescope-tophat-40mm");
  const [battenSpacingMm, setBattenSpacingMm] = useState<number>(900);
  const [eavesOverhangMm, setEavesOverhangMm] = useState<number>(450);

  // Generate 3D faces based on active preset
  const inputFaces = useMemo(() => {
    switch (activePreset) {
      case "standard-hip":
        return generateStandardHipRoof(hipLength, hipSpan, hipPitch, 0.45);
      case "pyramid-hip":
        return generatePyramidHipRoof(10, 25, 0.45);
      case "unequal-valley":
        return generateLShapedHipValleyRoof(14, 8, 7, 5, valleyPitch1, valleyPitch2);
      case "gable-rake": {
        // Deterministic gable roof with inclined rakes
        const halfSpan = 3.0;
        const rad = (35 * Math.PI) / 180;
        const apexH = halfSpan * Math.tan(rad);
        return [
          {
            id: "gable-north",
            name: "Gable North Slope (35°)",
            vertices3D: [
              [-6, 0, 0],
              [6, 0, 0],
              [6, 3, apexH],
              [-6, 3, apexH],
            ] as Point3D[],
          },
          {
            id: "gable-south",
            name: "Gable South Slope (35°)",
            vertices3D: [
              [6, 0, 0],
              [-6, 0, 0],
              [-6, -3, apexH],
              [6, -3, apexH],
            ] as Point3D[],
          },
        ];
      }
      default:
        return generateStandardHipRoof(14, 8, 22.5, 0.45);
    }
  }, [activePreset, hipLength, hipSpan, hipPitch, valleyPitch1, valleyPitch2]);

  // Compute full 3D geometric takeoff
  const takeoff = useMemo(() => calculateRoofTakeoff(inputFaces), [inputFaces]);

  // Compute analytical unequal pitch valley intersection details
  const unequalValleyDetails = useMemo(() => {
    return calculateUnequalPitchValleyIntersection(valleyPitch1, valleyPitch2, 90, 2.5);
  }, [valleyPitch1, valleyPitch2]);

  const battenSchedule = useMemo(
    () =>
      calculateTopHatBattenSchedule(takeoff.trueSlopeAreaM2, {
        battenSpacingMm: Math.min(900, Math.max(450, battenSpacingMm)),
        rafterSpacingMm: 600,
        battenProfile: battenType,
      }),
    [takeoff.trueSlopeAreaM2, battenSpacingMm, battenType]
  );
  const activePitch = activePreset === "unequal-valley" ? valleyPitch1 : activePreset === "pyramid-hip" ? 25 : activePreset === "gable-rake" ? 35 : hipPitch;

  const unfoldedRows = Math.max(1, Math.ceil(takeoff.faces.length / 2));
  const svgWidth = 680;
  const svgHeight = unfoldedRows * 195 + 30;

  return (
    <div className="roofing-worksheet" style={{ marginTop: "1.5rem", borderTop: "2px solid var(--color-line, #d4cbb8)", paddingTop: "1.25rem", color: "var(--color-ink, #1c1812)" }}>
      <header style={{ marginBottom: "1rem" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "1.15rem", color: "var(--color-ink, #1c1812)", display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
              <span style={{ color: "var(--color-action, #075985)" }}>❖</span>
              3D Roof Inspector &amp; True Surface Development
              <span style={{ fontSize: "0.72rem", background: "var(--color-action, #075985)", color: "var(--color-context-surface, #faf8f3)", padding: "2px 8px", borderRadius: "9999px", fontWeight: 600 }}>
                ROOF-02 / ROOF-03
              </span>
            </h3>
            <p style={{ margin: "0.25rem 0 0", fontSize: "0.85rem", color: "var(--color-muted, #6b6256)" }}>
              Interactive Three.js 3D timber framing, watertight asymmetrical valley intersections, and true-area 2D surface unfolding.
            </p>
          </div>

          {/* View Mode Controls */}
          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setViewMode("3d-iso")}
              style={{
                padding: "5px 12px",
                fontSize: "0.8rem",
                borderRadius: "6px",
                border: "1px solid " + (viewMode === "3d-iso" ? "var(--color-ink, #1c1812)" : "var(--color-line, #d4cbb8)"),
                background: viewMode === "3d-iso" ? "var(--color-ink, #1c1812)" : "var(--color-card, #ffffff)",
                color: viewMode === "3d-iso" ? "var(--color-context-surface, #faf8f3)" : "var(--color-ink, #1c1812)",
                cursor: "pointer",
                fontWeight: viewMode === "3d-iso" ? 600 : 500,
              }}
            >
              3D Framing &amp; Cladding
            </button>
            <button
              type="button"
              onClick={() => setViewMode("2d-unfolded")}
              style={{
                padding: "5px 12px",
                fontSize: "0.8rem",
                borderRadius: "6px",
                border: "1px solid " + (viewMode === "2d-unfolded" ? "var(--color-ink, #1c1812)" : "var(--color-line, #d4cbb8)"),
                background: viewMode === "2d-unfolded" ? "var(--color-ink, #1c1812)" : "var(--color-card, #ffffff)",
                color: viewMode === "2d-unfolded" ? "var(--color-context-surface, #faf8f3)" : "var(--color-ink, #1c1812)",
                cursor: "pointer",
                fontWeight: viewMode === "2d-unfolded" ? 600 : 500,
              }}
            >
              2D Unfolded Flat Patterns
            </button>
            <button
              type="button"
              id={`${prefix}-tab-stock-nesting`}
              onClick={() => setViewMode("stock-nesting")}
              style={{
                padding: "5px 12px",
                fontSize: "0.8rem",
                borderRadius: "6px",
                border: "1px solid " + (viewMode === "stock-nesting" ? "var(--color-ink, #1c1812)" : "var(--color-line, #d4cbb8)"),
                background: viewMode === "stock-nesting" ? "var(--color-ink, #1c1812)" : "var(--color-card, #ffffff)",
                color: viewMode === "stock-nesting" ? "var(--color-context-surface, #faf8f3)" : "var(--color-ink, #1c1812)",
                cursor: "pointer",
                fontWeight: viewMode === "stock-nesting" ? 600 : 500,
              }}
            >
              Stock Nesting &amp; Cut List (ROOF-04)
            </button>
            <button
              type="button"
              id={`${prefix}-tab-flashings-schedules`}
              onClick={() => setViewMode("flashings-schedules")}
              style={{
                padding: "5px 12px",
                fontSize: "0.8rem",
                borderRadius: "6px",
                border: "1px solid " + (viewMode === "flashings-schedules" ? "var(--color-ink, #1c1812)" : "var(--color-line, #d4cbb8)"),
                background: viewMode === "flashings-schedules" ? "var(--color-ink, #1c1812)" : "var(--color-card, #ffffff)",
                color: viewMode === "flashings-schedules" ? "var(--color-context-surface, #faf8f3)" : "var(--color-ink, #1c1812)",
                cursor: "pointer",
                fontWeight: viewMode === "flashings-schedules" ? 600 : 500,
              }}
            >
              Flashings &amp; Fixings (ROOF-05/06)
            </button>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent("xray:open-engineering-3d", { detail: { discipline: "roofs" } })
                )
              }
              style={{
                padding: "5px 12px",
                fontSize: "0.8rem",
                borderRadius: "6px",
                border: "1px solid #075985",
                background: "#075985",
                color: "#ffffff",
                cursor: "pointer",
                fontWeight: 600,
              }}
            >
              Open full-screen 3D Studio
            </button>
          </div>
        </div>

        {/* Preset Selector */}
        <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
          <label htmlFor={`${prefix}-preset`} style={{ fontSize: "0.85rem", color: "var(--color-ink, #1c1812)", fontWeight: 600 }}>
            Roof Model Preset:
          </label>
          <select
            id={`${prefix}-preset`}
            value={activePreset}
            onChange={(e) => setActivePreset(e.target.value as PresetType)}
            disabled={disabled}
            style={{
              padding: "5px 10px",
              background: "var(--color-field, #ffffff)",
              color: "var(--color-ink, #1c1812)",
              border: "1px solid var(--color-line, #d4cbb8)",
              borderRadius: "6px",
              fontSize: "0.85rem",
              fontWeight: 500,
            }}
          >
            <option value="standard-hip">Standard Elongated Hip (14m × 8m, 22.5°)</option>
            <option value="pyramid-hip">Pyramid Hip Roof (10m × 10m, 25.0°)</option>
            <option value="unequal-valley">Intersecting Hip &amp; Asymmetrical Valley (22.5° &amp; 30.0°)</option>
            <option value="gable-rake">Gable Roof with Rakes (12m × 6m, 35.0°)</option>
          </select>

          {activePreset === "standard-hip" && (
            <div style={{ display: "flex", gap: "0.65rem", alignItems: "center", flexWrap: "wrap" }}>
              <label style={{ fontSize: "0.8rem", color: "var(--color-ink, #1c1812)", fontWeight: 500 }}>
                Length (m):
                <input
                  type="number"
                  value={hipLength}
                  onChange={(e) => setHipLength(Math.max(hipSpan, Number(e.target.value) || hipSpan))}
                  style={{ width: "60px", marginLeft: "4px", background: "var(--color-field, #ffffff)", color: "var(--color-ink, #1c1812)", border: "1px solid var(--color-line, #d4cbb8)", borderRadius: "4px", padding: "3px 6px" }}
                  step="0.5"
                  min={hipSpan}
                  max="40"
                />
              </label>
              <label style={{ fontSize: "0.8rem", color: "var(--color-ink, #1c1812)", fontWeight: 500 }}>
                Span (m):
                <input
                  type="number"
                  value={hipSpan}
                  onChange={(e) => {
                    const nextSpan = Math.max(4, Math.min(20, Number(e.target.value) || 8));
                    setHipSpan(nextSpan);
                    if (hipLength < nextSpan) setHipLength(nextSpan);
                  }}
                  style={{ width: "60px", marginLeft: "4px", background: "var(--color-field, #ffffff)", color: "var(--color-ink, #1c1812)", border: "1px solid var(--color-line, #d4cbb8)", borderRadius: "4px", padding: "3px 6px" }}
                  step="0.5"
                  min="4"
                  max="20"
                />
              </label>
              <label style={{ fontSize: "0.8rem", color: "var(--color-ink, #1c1812)", fontWeight: 500 }}>
                Pitch:
                <input
                  type="number"
                  value={hipPitch}
                  onChange={(e) => setHipPitch(Math.max(5, Math.min(70, Number(e.target.value) || 22.5)))}
                  style={{ width: "60px", marginLeft: "4px", background: "var(--color-field, #ffffff)", color: "var(--color-ink, #1c1812)", border: "1px solid var(--color-line, #d4cbb8)", borderRadius: "4px", padding: "3px 6px" }}
                  step="0.5"
                  min="5"
                  max="70"
                />
                °
              </label>
            </div>
          )}

          {activePreset === "unequal-valley" && (
            <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
              <label style={{ fontSize: "0.8rem", color: "var(--color-ink, #1c1812)", fontWeight: 500 }}>
                Main Pitch:
                <input
                  type="number"
                  value={valleyPitch1}
                  onChange={(e) => setValleyPitch1(Math.max(5, Math.min(60, Number(e.target.value) || 22.5)))}
                  style={{ width: "60px", marginLeft: "4px", background: "var(--color-field, #ffffff)", color: "var(--color-ink, #1c1812)", border: "1px solid var(--color-line, #d4cbb8)", borderRadius: "4px", padding: "3px 6px" }}
                  step="0.5"
                  min="5"
                  max="60"
                />
                °
              </label>
              <label style={{ fontSize: "0.8rem", color: "var(--color-ink, #1c1812)", fontWeight: 500 }}>
                Wing Pitch:
                <input
                  type="number"
                  value={valleyPitch2}
                  onChange={(e) => setValleyPitch2(Math.max(5, Math.min(60, Number(e.target.value) || 30)))}
                  style={{ width: "60px", marginLeft: "4px", background: "var(--color-field, #ffffff)", color: "var(--color-ink, #1c1812)", border: "1px solid var(--color-line, #d4cbb8)", borderRadius: "4px", padding: "3px 6px" }}
                  step="0.5"
                  min="5"
                  max="60"
                />
                °
              </label>
            </div>
          )}
        </div>
      </header>

      {/* KPI Cards Strip — Warm Architectural Studio Cards (Zero Dark-Navy) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: "0.75rem",
          marginBottom: "1rem",
        }}
      >
        <div style={{ background: "var(--color-card, #ffffff)", padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--color-line, #d4cbb8)" }}>
          <div style={{ fontSize: "0.72rem", color: "var(--color-muted, #6b6256)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>True Slope Area</div>
          <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#075985" }}>{takeoff.trueSlopeAreaM2.toFixed(2)} m²</div>
          <div style={{ fontSize: "0.72rem", color: "var(--color-muted, #6b6256)" }}>Projected: {takeoff.projectedAreaM2.toFixed(2)} m²</div>
        </div>

        <div style={{ background: "var(--color-card, #ffffff)", padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--color-line, #d4cbb8)" }}>
          <div style={{ fontSize: "0.72rem", color: "var(--color-muted, #6b6256)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Hip Lineal</div>
          <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#b45309" }}>{takeoff.hipLinealM.toFixed(2)} m</div>
          <div style={{ fontSize: "0.72rem", color: "var(--color-muted, #6b6256)" }}>{takeoff.edges.filter((e) => e.kind === "hip").length} hip runs</div>
        </div>

        <div style={{ background: "var(--color-card, #ffffff)", padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--color-line, #d4cbb8)" }}>
          <div style={{ fontSize: "0.72rem", color: "var(--color-muted, #6b6256)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Valley Lineal</div>
          <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#0e7490" }}>{takeoff.valleyLinealM.toFixed(2)} m</div>
          <div style={{ fontSize: "0.72rem", color: "var(--color-muted, #6b6256)" }}>{takeoff.edges.filter((e) => e.kind === "valley").length} valley troughs</div>
        </div>

        <div style={{ background: "var(--color-card, #ffffff)", padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--color-line, #d4cbb8)" }}>
          <div style={{ fontSize: "0.72rem", color: "var(--color-muted, #6b6256)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Ridge Lineal</div>
          <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#6d28d9" }}>{takeoff.ridgeLinealM.toFixed(2)} m</div>
          <div style={{ fontSize: "0.72rem", color: "var(--color-muted, #6b6256)" }}>{takeoff.edges.filter((e) => e.kind === "ridge").length} ridges</div>
        </div>

        <div style={{ background: "var(--color-card, #ffffff)", padding: "10px 12px", borderRadius: "8px", border: "1px solid var(--color-line, #d4cbb8)" }}>
          <div style={{ fontSize: "0.72rem", color: "var(--color-muted, #6b6256)", textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 600 }}>Eaves Perimeter</div>
          <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#15803d" }}>{takeoff.eavesLinealM.toFixed(2)} m</div>
          <div style={{ fontSize: "0.72rem", color: "var(--color-muted, #6b6256)" }}>Gutter run</div>
        </div>
      </div>

      {/* Asymmetrical Valley Special Inspection Notice — Warm Architectural Callout */}
      {activePreset === "unequal-valley" && (
        <div
          style={{
            background: "var(--color-context-surface, #faf8f3)",
            border: "1px solid var(--color-line, #d4cbb8)",
            borderLeft: "4px solid #075985",
            borderRadius: "8px",
            padding: "10px 14px",
            marginBottom: "1rem",
            fontSize: "0.85rem",
            color: "var(--color-ink, #1c1812)",
            lineHeight: 1.45,
          }}
        >
          <strong style={{ color: "#075985" }}>Analytic Asymmetrical Valley Intersection: </strong>
          Plane 1 ({valleyPitch1}°) meets Plane 2 ({valleyPitch2}°) at 90° return.
          Plan trajectory swings to <span style={{ fontWeight: 700, color: "#92400e" }}>{unequalValleyDetails.planIntersectionAngle1Deg.toFixed(2)}°</span> from Main Eave normal.
          Valley slope from horizontal is <span style={{ fontWeight: 700, color: "#92400e" }}>{unequalValleyDetails.valleyPitchDeg.toFixed(2)}°</span> (flatter than both pitches).
          True 3D valley length for 2.5m rise = <span style={{ fontWeight: 700, color: "#075985" }}>{unequalValleyDetails.trueValleyLengthM.toFixed(2)} m</span>.
        </div>
      )}

      {viewMode === "flashings-schedules" ? (
        <FlashingFixingsPanel takeoff={takeoff} disabled={disabled} />
      ) : viewMode === "stock-nesting" ? (
        <CuttingListPanel takeoff={takeoff} takeoffLabel="Roof preset" disabled={disabled} />
      ) : (
        <>
          {/* Real Three.js 3D Framing & Cladding Viewport OR Auto-Scaled 2D Unfolded Flat Patterns */}
          {viewMode === "3d-iso" ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem", marginBottom: "1rem" }}>
              <Roof3DViewport
                takeoff={takeoff}
                selectedFaceId={selectedFaceId}
                onSelectFace={setSelectedFaceId}
                height={430}
                initialMode="framing"
                battenType={battenType}
                battenSpacingMm={battenSpacingMm}
                eavesOverhangMm={eavesOverhangMm}
                onBattenTypeChange={setBattenType}
                onBattenSpacingChange={setBattenSpacingMm}
                onEavesOverhangChange={setEavesOverhangMm}
                title="3D Roof Structural Framing & BlueScope Steel Top-Hat Battens"
              />
              <RoofAssemblyDetailSvg
                pitchDegrees={activePitch}
                battenSchedule={battenSchedule}
                trueSlopeAreaM2={takeoff.trueSlopeAreaM2}
                eavesOverhangMm={eavesOverhangMm}
              />
            </div>
          ) : (
            <div
              style={{
                background: "#ffffff",
                border: "1px solid var(--color-line, #d4cbb8)",
                borderRadius: "10px",
                padding: "0.75rem",
                marginBottom: "1rem",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: "8px",
                  marginBottom: "10px",
                }}
              >
                <div
                  style={{
                    fontSize: "0.78rem",
                    color: "#1c1812",
                    background: "#faf8f3",
                    padding: "4px 10px",
                    borderRadius: "6px",
                    border: "1px solid #d4cbb8",
                    fontWeight: 600,
                  }}
                >
                  2D Unfolded True-Area Surface Developments (Isometric Fabrication Patterns)
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: "8px",
                    fontSize: "0.72rem",
                    background: "#faf8f3",
                    padding: "4px 8px",
                    borderRadius: "6px",
                    border: "1px solid #d4cbb8",
                    flexWrap: "wrap",
                  }}
                >
                  {Object.entries(EDGE_COLORS).slice(0, 5).map(([kind, info]) => (
                    <span key={kind} style={{ display: "flex", alignItems: "center", gap: "4px", color: "#1c1812" }}>
                      <span style={{ width: "10px", height: "3px", backgroundColor: info.stroke, display: "inline-block", borderRadius: "1px" }} />
                      {info.label}
                    </span>
                  ))}
                </div>
              </div>

              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                style={{ width: "100%", height: "auto", maxHeight: "520px", display: "block" }}
                aria-label="2D unfolded roof flat patterns"
              >
                {takeoff.faces.map((face, index) => {
                  const col = index % 2;
                  const row = Math.floor(index / 2);
                  const cellW = 320;
                  const cellH = 185;
                  const cellX = col * (cellW + 16) + 12;
                  const cellY = row * (cellH + 10) + 12;
                  const isSelected = selectedFaceId === face.id;

                  const verts = face.unfolded2D.vertices2D;
                  const us = verts.map(([u]) => u);
                  const vs = verts.map(([, v]) => v);
                  const minU = Math.min(...us);
                  const maxU = Math.max(...us);
                  const minV = Math.min(...vs);
                  const maxV = Math.max(...vs);
                  const spanU = Math.max(0.5, maxU - minU);
                  const spanV = Math.max(0.5, maxV - minV);
                  const scale = Math.min((cellW - 44) / spanU, (cellH - 58) / spanV);
                  const padX = cellX + (cellW - spanU * scale) / 2;
                  const padY = cellY + 38 + (cellH - 52 - spanV * scale) / 2;

                  const mapped = verts.map(([u, v]) => [
                    padX + (u - minU) * scale,
                    padY + (maxV - v) * scale,
                  ] as const);
                  const pointsSvg = mapped.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

                  return (
                    <g
                      key={face.id}
                      onClick={() => setSelectedFaceId(isSelected ? null : face.id)}
                      style={{ cursor: "pointer" }}
                    >
                      <rect
                        x={cellX}
                        y={cellY}
                        width={cellW}
                        height={cellH}
                        rx={8}
                        fill={isSelected ? "#f3ece0" : "#faf8f3"}
                        stroke={isSelected ? "#075985" : "#d4cbb8"}
                        strokeWidth={isSelected ? 1.8 : 1}
                      />
                      <text x={cellX + 12} y={cellY + 18} fill="#1c1812" fontSize="11" fontWeight="700">
                        {face.name}
                      </text>
                      <text x={cellX + cellW - 12} y={cellY + 18} fill="#075985" fontSize="10" fontWeight="700" textAnchor="end">
                        {face.areaTrueM2.toFixed(2)} m² · {face.pitchDegrees.toFixed(1)}°
                      </text>
                      <polygon
                        points={pointsSvg}
                        fill={isSelected ? "rgba(7, 89, 133, 0.2)" : "rgba(7, 89, 133, 0.08)"}
                        stroke={isSelected ? "#075985" : "#5c5347"}
                        strokeWidth="1.6"
                      />
                      {mapped.map(([x1, y1], ei) => {
                        const [x2, y2] = mapped[(ei + 1) % mapped.length];
                        const lenM = Math.hypot(
                          verts[(ei + 1) % verts.length][0] - verts[ei][0],
                          verts[(ei + 1) % verts.length][1] - verts[ei][1]
                        );
                        if (lenM < 0.8) return null;
                        return (
                          <text
                            key={ei}
                            x={(x1 + x2) / 2}
                            y={(y1 + y2) / 2 - 3}
                            fill="#1c1812"
                            fontSize="8.8"
                            fontWeight="600"
                            textAnchor="middle"
                            style={{ paintOrder: "stroke", stroke: "#faf8f3", strokeWidth: "3px" }}
                          >
                            {lenM.toFixed(2)}m
                          </text>
                        );
                      })}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

      {/* Comprehensive Takeoff Data Tables — Warm Architectural Studio Surfaces */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: "1rem" }}>
        {/* Table 1: Roof Plane Takeoff */}
        <div
          className="industry-table-wrap"
          style={{
            background: "var(--color-card, #ffffff)",
            padding: "14px",
            borderRadius: "8px",
            border: "1px solid var(--color-line, #d4cbb8)",
          }}
        >
          <table style={{ width: "100%", fontSize: "0.85rem", borderCollapse: "collapse" }}>
            <caption style={{ textAlign: "left", fontWeight: 700, color: "var(--color-ink, #1c1812)", marginBottom: "0.6rem", fontSize: "0.9rem" }}>
              Plane Surface Development (A_true = A_proj / cos θ)
            </caption>
            <thead>
              <tr style={{ background: "var(--color-context-surface, #faf8f3)", color: "var(--color-muted, #6b6256)", textAlign: "left", borderBottom: "1px solid var(--color-line, #d4cbb8)" }}>
                <th style={{ padding: "8px 10px" }}>Plane</th>
                <th style={{ padding: "8px 10px" }}>Pitch</th>
                <th style={{ padding: "8px 10px" }}>Factor</th>
                <th style={{ padding: "8px 10px" }}>Proj m²</th>
                <th style={{ padding: "8px 10px" }}>True m²</th>
              </tr>
            </thead>
            <tbody>
              {takeoff.faces.map((face) => (
                <tr
                  key={face.id}
                  onClick={() => setSelectedFaceId(face.id === selectedFaceId ? null : face.id)}
                  style={{
                    borderBottom: "1px solid #ebe4d4",
                    background: face.id === selectedFaceId ? "#f3ece0" : "transparent",
                    cursor: "pointer",
                  }}
                >
                  <td style={{ padding: "8px 10px", fontWeight: 600, color: "var(--color-ink, #1c1812)" }}>{face.name}</td>
                  <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>{face.pitchDegrees.toFixed(1)}°</td>
                  <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>{face.slopeFactor.toFixed(4)}</td>
                  <td style={{ padding: "8px 10px", color: "var(--color-ink, #1c1812)" }}>{face.areaProjectedM2.toFixed(2)}</td>
                  <td style={{ padding: "8px 10px", fontWeight: 700, color: "#075985" }}>{face.areaTrueM2.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ background: "var(--color-context-surface, #faf8f3)", fontWeight: 700, color: "var(--color-ink, #1c1812)" }}>
                <td style={{ padding: "8px 10px" }}>Total</td>
                <td style={{ padding: "8px 10px" }}>—</td>
                <td style={{ padding: "8px 10px" }}>—</td>
                <td style={{ padding: "8px 10px" }}>{takeoff.projectedAreaM2.toFixed(2)}</td>
                <td style={{ padding: "8px 10px", color: "#075985" }}>{takeoff.trueSlopeAreaM2.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Table 2: 3D Edge Lineal Breakdown */}
        <div
          className="industry-table-wrap"
          style={{
            background: "var(--color-card, #ffffff)",
            padding: "14px",
            borderRadius: "8px",
            border: "1px solid var(--color-line, #d4cbb8)",
          }}
        >
          <table style={{ width: "100%", fontSize: "0.85rem", borderCollapse: "collapse" }}>
            <caption style={{ textAlign: "left", fontWeight: 700, color: "var(--color-ink, #1c1812)", marginBottom: "0.6rem", fontSize: "0.9rem" }}>
              3D Edge Lineal Metres by Classification
            </caption>
            <thead>
              <tr style={{ background: "var(--color-context-surface, #faf8f3)", color: "var(--color-muted, #6b6256)", textAlign: "left", borderBottom: "1px solid var(--color-line, #d4cbb8)" }}>
                <th style={{ padding: "8px 10px" }}>Classification</th>
                <th style={{ padding: "8px 10px" }}>Runs</th>
                <th style={{ padding: "8px 10px" }}>Projected (m)</th>
                <th style={{ padding: "8px 10px" }}>True 3D (m)</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: "1px solid #ebe4d4" }}>
                <td style={{ padding: "8px 10px", color: "#b45309", fontWeight: 600 }}>Hip Rafters</td>
                <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>{takeoff.edges.filter((e) => e.kind === "hip").length}</td>
                <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>
                  {takeoff.edges.filter((e) => e.kind === "hip").reduce((s, e) => s + e.lengthProjected, 0).toFixed(2)}
                </td>
                <td style={{ padding: "8px 10px", fontWeight: 700, color: "#b45309" }}>{takeoff.hipLinealM.toFixed(2)}</td>
              </tr>

              <tr style={{ borderBottom: "1px solid #ebe4d4" }}>
                <td style={{ padding: "8px 10px", color: "#0e7490", fontWeight: 600 }}>Valley Gutters</td>
                <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>{takeoff.edges.filter((e) => e.kind === "valley").length}</td>
                <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>
                  {takeoff.edges.filter((e) => e.kind === "valley").reduce((s, e) => s + e.lengthProjected, 0).toFixed(2)}
                </td>
                <td style={{ padding: "8px 10px", fontWeight: 700, color: "#0e7490" }}>{takeoff.valleyLinealM.toFixed(2)}</td>
              </tr>

              <tr style={{ borderBottom: "1px solid #ebe4d4" }}>
                <td style={{ padding: "8px 10px", color: "#6d28d9", fontWeight: 600 }}>Ridge Capping</td>
                <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>{takeoff.edges.filter((e) => e.kind === "ridge").length}</td>
                <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>
                  {takeoff.edges.filter((e) => e.kind === "ridge").reduce((s, e) => s + e.lengthProjected, 0).toFixed(2)}
                </td>
                <td style={{ padding: "8px 10px", fontWeight: 700, color: "#6d28d9" }}>{takeoff.ridgeLinealM.toFixed(2)}</td>
              </tr>

              <tr style={{ borderBottom: "1px solid #ebe4d4" }}>
                <td style={{ padding: "8px 10px", color: "#15803d", fontWeight: 600 }}>Eaves / Fascia</td>
                <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>{takeoff.edges.filter((e) => e.kind === "eave").length}</td>
                <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>
                  {takeoff.edges.filter((e) => e.kind === "eave").reduce((s, e) => s + e.lengthProjected, 0).toFixed(2)}
                </td>
                <td style={{ padding: "8px 10px", fontWeight: 700, color: "#15803d" }}>{takeoff.eavesLinealM.toFixed(2)}</td>
              </tr>

              {takeoff.rakeLinealM > 0 && (
                <tr style={{ borderBottom: "1px solid #ebe4d4" }}>
                  <td style={{ padding: "8px 10px", color: "#b91c1c", fontWeight: 600 }}>Gable Rakes / Verges</td>
                  <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>{takeoff.edges.filter((e) => e.kind === "rake").length}</td>
                  <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>
                    {takeoff.edges.filter((e) => e.kind === "rake").reduce((s, e) => s + e.lengthProjected, 0).toFixed(2)}
                  </td>
                  <td style={{ padding: "8px 10px", fontWeight: 700, color: "#b91c1c" }}>{takeoff.rakeLinealM.toFixed(2)}</td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr style={{ background: "var(--color-context-surface, #faf8f3)", fontWeight: 700, color: "var(--color-ink, #1c1812)" }}>
                <td style={{ padding: "8px 10px" }}>Total Lineal</td>
                <td style={{ padding: "8px 10px" }}>{takeoff.edges.length}</td>
                <td style={{ padding: "8px 10px" }}>
                  {takeoff.edges.reduce((s, e) => s + e.lengthProjected, 0).toFixed(2)}
                </td>
                <td style={{ padding: "8px 10px", color: "#075985" }}>
                  {takeoff.edges.reduce((s, e) => s + e.length3D, 0).toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Integrated Stock Sheet Cutting Diagram & Nesting */}
      <div style={{ marginTop: "1.5rem" }}>
        <CuttingListPanel takeoff={takeoff} takeoffLabel="Roof preset" disabled={disabled} />
      </div>

      {/* Integrated Flashing & Fixings Schedule Deliverable */}
      <div style={{ marginTop: "1.5rem" }}>
        <FlashingFixingsPanel takeoff={takeoff} disabled={disabled} />
      </div>
    </>
  )}
</div>
  );
}
