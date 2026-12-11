import { useEffect, useMemo, useState } from "react";
import type { SourceBuilding } from "../sourceBuilding";
import type { JurisdictionCode } from "../engineering/standardsLawPack";
import { computeSourceBuildingTakeoff } from "./modelTakeoffCalculator";
import { dispatchOpenTakeoffPack } from "./engineerDemoMode";
import { loadArchitectSyncPreferred, subscribeCachedArchitect } from "../architect/architectIdb";
import { designTakeoffRows } from "../architect/designTakeoff";
import type { ArchitectProject } from "../architect/model";

export interface ModelMeshTakeoffCardProps {
  model: SourceBuilding;
  jurisdiction: JurisdictionCode;
  /** #236: when the model on the canvas is an authored design, the quantities come from that design, not from the mesh. */
  designed?: boolean;
  projectId?: string;
}

function useAuthoredDesign(projectId: string | undefined, enabled: boolean): ArchitectProject | null {
  const [design, setDesign] = useState<ArchitectProject | null>(null);
  useEffect(() => {
    if (!enabled || !projectId) {
      setDesign(null);
      return;
    }
    const read = () => {
      try {
        const session = loadArchitectSyncPreferred(projectId);
        setDesign(!session.blocked && session.raw !== null ? session.value : null);
      } catch {
        setDesign(null);
      }
    };
    read();
    return subscribeCachedArchitect((changedId) => {
      if (changedId === projectId) read();
    });
  }, [projectId, enabled]);
  return design;
}

export function ModelMeshTakeoffCard({ model, jurisdiction, designed = false, projectId }: ModelMeshTakeoffCardProps) {
  const [showMeshCategories, setShowMeshCategories] = useState(false);
  const summary = useMemo(
    () => computeSourceBuildingTakeoff(model, jurisdiction),
    [model, jurisdiction],
  );
  const design = useAuthoredDesign(projectId, designed);
  const designRows = useMemo(() => (design ? designTakeoffRows(design) : null), [design]);
  const fromDesign = designed && designRows !== null;

  return (
    <section
      data-model-mesh-takeoff="true"
      data-takeoff-source={fromDesign ? "design" : designed ? "waiting-for-design" : "mesh-estimate"}
      aria-label={fromDesign ? "Quantities from your design" : "Estimated 3D model quantity takeoff"}
      style={{
        marginTop: "12px",
        border: "1px solid var(--color-line, #d4cbb8)",
        borderRadius: "10px",
        background: "var(--color-card, #ffffff)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: "9px 11px",
          background: "var(--color-context-surface, #faf8f3)",
          borderBottom: "1px solid var(--color-line, #d4cbb8)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
          flexWrap: "wrap",
        }}
      >
        <div>
          <div style={{ fontSize: "12px", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-muted, #6b6256)", fontWeight: 700 }}>
            {fromDesign ? "Quantities from your design" : "3D mesh quantity estimate (demonstration model)"}
          </div>
          <strong style={{ fontSize: "12.5px", color: "var(--color-ink, #1c1812)" }}>
            {summary.totalMeshes.toLocaleString()} Meshes · {summary.storeyCount} {summary.storeyCount === 1 ? "Level" : "Storeys"}
          </strong>
        </div>
        {!designed && (
          <button
            type="button"
            className="pill"
            style={{ fontSize: "12px", padding: "3px 9px" }}
            onClick={() => dispatchOpenTakeoffPack(jurisdiction)}
          >
            All Takeoffs ↗
          </button>
        )}
      </div>

      <div style={{ padding: "10px 11px", display: "grid", gap: "8px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "6px" }}>
          <div style={{ padding: "6px 8px", borderRadius: "7px", background: "var(--color-context-surface, #faf8f3)", border: "1px solid var(--color-line, #d4cbb8)" }}>
            <div style={{ fontSize: "12px", textTransform: "uppercase", color: "var(--color-muted, #6b6256)", fontWeight: 600 }}>Envelope (W × D × H)</div>
            <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--color-ink, #1c1812)" }}>
              {summary.boundsWidthM} × {summary.boundsDepthM} × {summary.boundsHeightM} m
            </div>
          </div>
          {!designed && (
            <div style={{ padding: "6px 8px", borderRadius: "7px", background: "var(--color-context-surface, #faf8f3)", border: "1px solid var(--color-line, #d4cbb8)" }}>
              <div style={{ fontSize: "12px", textTransform: "uppercase", color: "var(--color-muted, #6b6256)", fontWeight: 600 }}>Total Closed Mesh Vol.</div>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--color-ink, #1c1812)" }}>
                {summary.totalClosedVolumeM3.toLocaleString()} m³
              </div>
            </div>
          )}
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--color-line, #d4cbb8)", textAlign: "left", color: "var(--color-muted, #6b6256)" }}>
                <th style={{ padding: "4px 4px 5px 0" }}>Element / Takeoff</th>
                <th style={{ padding: "4px 4px 5px", textAlign: "right" }}>Qty</th>
                <th style={{ padding: "4px 0 5px 4px" }}>Unit</th>
              </tr>
            </thead>
            <tbody>
              {fromDesign
                ? designRows!.map((row) => (
                    <tr key={row.key} data-design-takeoff-row={row.key} style={{ borderBottom: "1px solid rgba(212,203,184,0.45)" }}>
                      <td style={{ padding: "5px 4px 5px 0", color: "var(--color-ink, #1c1812)" }}>
                        <div style={{ fontWeight: 600 }}>{row.item}</div>
                        <div style={{ fontSize: "12px", color: "var(--color-muted, #6b6256)" }}>{row.basis}</div>
                      </td>
                      <td style={{ padding: "5px 4px", textAlign: "right", fontWeight: 700, fontFamily: "var(--font-mono, monospace)", whiteSpace: "nowrap" }}>
                        {row.quantity.toLocaleString()}
                      </td>
                      <td style={{ padding: "5px 0 5px 4px", color: "var(--color-muted, #6b6256)", whiteSpace: "nowrap" }}>{row.unit}</td>
                    </tr>
                  ))
                : designed
                  ? (
                    <tr>
                      <td colSpan={3} style={{ padding: "6px 0", color: "var(--color-muted, #6b6256)" }}>
                        Reading the quantities from your design…
                      </td>
                    </tr>
                  )
                  : summary.derivedItems.map((row) => (
                      <tr key={row.code} style={{ borderBottom: "1px solid rgba(212,203,184,0.45)" }}>
                        <td style={{ padding: "5px 4px 5px 0", color: "var(--color-ink, #1c1812)" }}>
                          <div style={{ fontWeight: 600 }}>{row.item}</div>
                          <div style={{ fontSize: "12px", color: "var(--color-muted, #6b6256)" }}>{row.formulaBasis}</div>
                        </td>
                        <td style={{ padding: "5px 4px", textAlign: "right", fontWeight: 700, fontFamily: "var(--font-mono, monospace)", whiteSpace: "nowrap" }}>
                          {row.quantity.toLocaleString()}
                        </td>
                        <td style={{ padding: "5px 0 5px 4px", color: "var(--color-muted, #6b6256)", whiteSpace: "nowrap" }}>
                          {row.unit}
                        </td>
                      </tr>
                    ))}
            </tbody>
          </table>
        </div>

        <button
          type="button"
          onClick={() => setShowMeshCategories((v) => !v)}
          style={{
            background: "transparent",
            border: "1px dashed var(--color-line, #d4cbb8)",
            borderRadius: "6px",
            padding: "5px 8px",
            fontSize: "12px",
            color: "var(--color-ink, #1c1812)",
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          {showMeshCategories ? "▾ Hide raw display mesh" : `▸ Show raw display mesh (${summary.categories.length} categories · not quantities)`}
        </button>

        {showMeshCategories && (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--color-line, #d4cbb8)", color: "var(--color-muted, #6b6256)", textAlign: "left" }}>
                  <th style={{ padding: "3px 4px 4px 0" }}>Display category</th>
                  <th style={{ padding: "3px 4px", textAlign: "right" }}>Meshes</th>
                  <th style={{ padding: "3px 4px", textAlign: "right" }}>Surface m²</th>
                  <th style={{ padding: "3px 0 4px 4px", textAlign: "right" }}>Vol m³</th>
                </tr>
              </thead>
              <tbody>
                {summary.categories.map((cat) => (
                  <tr key={cat.category} style={{ borderBottom: "1px solid rgba(212,203,184,0.35)" }}>
                    <td style={{ padding: "3px 4px 3px 0" }}>{cat.label}</td>
                    <td style={{ padding: "3px 4px", textAlign: "right", fontFamily: "var(--font-mono, monospace)" }}>{cat.meshCount}</td>
                    <td style={{ padding: "3px 4px", textAlign: "right", fontFamily: "var(--font-mono, monospace)" }}>{cat.surfaceAreaM2.toLocaleString()}</td>
                    <td style={{ padding: "3px 0 3px 4px", textAlign: "right", fontFamily: "var(--font-mono, monospace)" }}>{cat.volumeM3.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p style={{ margin: 0, fontSize: "12px", lineHeight: 1.4, color: "var(--color-muted, #6b6256)" }}>
          {fromDesign
            ? "Each element is counted once from your authored design, the same sources as Design → Materials & cost. Open that page for the full register, waste and pricing."
            : designed
              ? "Waiting for the saved design."
              : "Estimated from the display mesh of a demonstration model, so treat every figure as indicative only. It is not a measured takeoff."}
        </p>
      </div>
    </section>
  );
}
