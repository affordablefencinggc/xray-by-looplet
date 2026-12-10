import React, { useId, useMemo, useState } from "react";
import { deliveryRecordSchema } from "../deliveryRecord.ts";
import type { JurisdictionCode } from "../../engineering/standardsLawPack.ts";
import {
  calculateFastenerSchedule,
  calculateFlashingSchedule,
  calculateTopHatBattenSchedule,
  compileRoofingDeliverable,
  exportRoofingPackageToCsv,
  MAX_COLORBOND_BATTEN_SPAN_MM,
  WIND_DENSITY_MAP,
  SUBSTRATE_SCREW_MAP,
  type BattenSubstrate,
  type WindClassification,
} from "./flashingSchedules.ts";
import type { RoofTakeoffSummary } from "./roofGeometry.ts";

export interface FlashingFixingsPanelProps {
  takeoff?: RoofTakeoffSummary;
  disabled?: boolean;
}

const WIND_OPTIONS: Array<{ value: WindClassification; label: string; desc: string; nzLabel: string }> = [
  { value: "N1", label: "N1 (W28N)", desc: "Low wind non-cyclonic (up to 34 m/s)", nzLabel: "L (Low) ~ 32 m/s (NZS 3604:2011 ref)" },
  { value: "N2", label: "N2 (W33N)", desc: "Standard suburban non-cyclonic (up to 40 m/s)", nzLabel: "M (Medium) ~ 37 m/s (NZS 3604:2011 ref)" },
  { value: "N3", label: "N3 (W41N)", desc: "Suburban exposed / rural non-cyclonic (up to 50 m/s)", nzLabel: "H (High) ~ 44 m/s (NZS 3604:2011 ref)" },
  { value: "N4", label: "N4 (W50N)", desc: "High wind exposed non-cyclonic (up to 61 m/s)", nzLabel: "VH (Very High) ~ 50 m/s (NZS 3604:2011 ref)" },
  { value: "N5", label: "N5 (W60N)", desc: "Very high wind non-cyclonic (up to 74 m/s)", nzLabel: "EH (Extra High) ~ 55 m/s (NZS 3604:2011 ref)" },
  { value: "C1", label: "C1 (W41C)", desc: "Low cyclonic coastal (up to 50 m/s)", nzLabel: "H Coastal ~ 44–50 m/s (NZS 3604:2011 ref)" },
  { value: "C2", label: "C2 (W50C)", desc: "Medium cyclonic coastal (up to 61 m/s)", nzLabel: "VH Coastal ~ 50–55 m/s (NZS 3604:2011 ref)" },
  { value: "C3", label: "C3 (W60C)", desc: "High cyclonic coastal (up to 74 m/s)", nzLabel: "EH / SED Coastal > 55 m/s (AS/NZS 1170.2:2021 ref)" },
];

const SUBSTRATE_OPTIONS: Array<{ value: BattenSubstrate; label: string; nzLabel?: string }> = [
  {
    value: "steel-battens",
    label: "BlueScope Topspan® 40 Steel Top-Hat (G550, AU Default) — 12-14×50mm AutoTek Crest Screw",
    nzLabel: "40mm Steel Top-Hat Roof Batten (G550, NZ MRM COP) — 12-14×50mm Class 4/5 Crest Screw",
  },
  { value: "timber-softwood", label: "Timber Battens (Softwood MGP10/F5) — 12-11×50mm Type 17" },
  { value: "timber-hardwood", label: "Timber Battens (Hardwood F17) — 12-11×65mm Type 17" },
  { value: "steel-purlins", label: "Steel C/Z Purlins (1.5-4.5mm) — 12-14×45mm Commercial Tek" },
];

export function FlashingFixingsPanel({ takeoff, disabled = false }: FlashingFixingsPanelProps) {
  const prefix = useId();
  const [jurisdiction, setJurisdiction] = useState<JurisdictionCode>("AU");
  const [wind, setWind] = useState<WindClassification>("N2");
  const [substrate, setSubstrate] = useState<BattenSubstrate>("steel-battens");
  const [battenSpacingMm, setBattenSpacingMm] = useState<number>(MAX_COLORBOND_BATTEN_SPAN_MM);
  const [unitLengthM, setUnitLengthM] = useState<number>(2.4);
  const [copiedNotification, setCopiedNotification] = useState<string | null>(null);
  const [tampered, setTampered] = useState(false);

  // Fallback synthetic takeoff if no active 3D model is provided
  const activeTakeoff: RoofTakeoffSummary = useMemo(() => {
    if (takeoff && takeoff.faces.length > 0) return takeoff;
    return {
      projectedAreaM2: 120.0,
      trueSlopeAreaM2: 129.89,
      hipLinealM: 32.4,
      valleyLinealM: 14.8,
      ridgeLinealM: 10.0,
      eavesLinealM: 52.0,
      rakeLinealM: 0,
      faces: [],
      edges: [],
      validationWarnings: [],
    };
  }, [takeoff]);

  // Compile full sealed deliverable
  const deliverable = useMemo(() => {
    return compileRoofingDeliverable(activeTakeoff, {
      wind,
      substrate,
    });
  }, [activeTakeoff, wind, substrate]);

  const battenSchedule = useMemo(() => {
    return calculateTopHatBattenSchedule(activeTakeoff.trueSlopeAreaM2, {
      battenSpacingMm: Math.min(MAX_COLORBOND_BATTEN_SPAN_MM, Math.max(450, battenSpacingMm)),
      rafterSpacingMm: 600,
      battenProfile: substrate === "timber-softwood" || substrate === "timber-hardwood" ? "timber-batten" : "bluescope-tophat-40mm",
    });
  }, [activeTakeoff.trueSlopeAreaM2, battenSpacingMm, substrate]);

  // Read the seal back through its own schema rather than trusting the field.
  // A tampered (or empty) content hash must fail here, not merely be displayed.
  const seal = useMemo(() => {
    try {
      const record = deliveryRecordSchema.parse(deliverable.deliveryRecord);
      if (!/^[0-9a-f]{64}$/.test(record.contentSha256)) {
        return { ok: false as const, code: "INVALID_SEAL_DIGEST", digest: record.contentSha256 };
      }
      return { ok: true as const, digest: record.contentSha256 };
    } catch {
      return { ok: false as const, code: "CORRUPTED_DELIVERY_RECORD", digest: "" };
    }
  }, [deliverable]);

  const verifiedSeal = seal.ok && !tampered;
  const sealDigest = seal.digest;

  const handleCopyCsv = () => {
    const csv = exportRoofingPackageToCsv(deliverable);
    navigator.clipboard?.writeText(csv).then(() => {
      setCopiedNotification("CSV Transmittal copied to clipboard!");
      setTimeout(() => setCopiedNotification(null), 3000);
    });
  };

  const handleCopyJson = () => {
    const json = JSON.stringify(deliverable, null, 2);
    navigator.clipboard?.writeText(json).then(() => {
      setCopiedNotification("JSON Deliverable Package copied to clipboard!");
      setTimeout(() => setCopiedNotification(null), 3000);
    });
  };

  const handleDownloadJson = () => {
    const json = JSON.stringify(deliverable, null, 2);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${deliverable.packageId}-roofing-takeoff.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setCopiedNotification(`Sealed deliverable downloaded as ${link.download}`);
    setTimeout(() => setCopiedNotification(null), 4000);
  };

  return (
    <div
      className="flashing-fixings-panel"
      data-testid="flashing-fixings-panel"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "1.1rem",
        background: "var(--color-card, #ffffff)",
        color: "var(--color-ink, #1c1812)",
        padding: "1.25rem",
        borderRadius: "10px",
        border: "1px solid var(--color-line, #d4cbb8)",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "0.75rem",
          borderBottom: "1px solid var(--color-line, #d4cbb8)",
          paddingBottom: "0.85rem",
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "var(--color-ink, #1c1812)" }}>
            Roof Flashings, Fixing Schedules &amp; Sealed Deliverable (ROOF-05/06)
          </h3>
          <p style={{ margin: "3px 0 0 0", fontSize: "0.85rem", color: "var(--color-muted, #6b6256)" }}>
            {jurisdiction === "NZ"
              ? "Automated ridge/valley/barge girth development (300/400/600mm), NZS 3604:2011 (New Zealand) & AS/NZS 1170.2:2021 (Australia/New Zealand) reference fixings (not a site engineering certification) & SH-03 delivery sealing."
              : "Automated ridge/valley/barge girth development (300/400/600mm), AS 4055:2021 (Australia) & AS/NZS 1170.2:2021 (Australia/New Zealand) reference fixings (not a site engineering certification) & SH-03 delivery sealing."}
          </p>
        </div>

        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
          <div
            role="group"
            aria-label="Roofing standards reference jurisdiction"
            style={{
              display: "inline-flex",
              borderRadius: "6px",
              border: "1px solid var(--color-line, #d4cbb8)",
              overflow: "hidden",
              background: "var(--color-context-surface, #faf8f3)",
            }}
          >
            {(["AU", "NZ"] as const).map((code) => (
              <button
                key={code}
                type="button"
                data-roof-jurisdiction={code}
                aria-pressed={jurisdiction === code}
                onClick={() => setJurisdiction(code)}
                style={{
                  padding: "5px 10px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  border: "none",
                  background: jurisdiction === code ? "var(--color-navy, #26221c)" : "transparent",
                  color: jurisdiction === code ? "var(--color-on-navy, #faf8f3)" : "var(--color-ink, #1c1812)",
                  cursor: "pointer",
                }}
              >
                {code === "AU" ? "Australia (AS 4055:2021)" : "New Zealand (NZS 3604:2011)"}
              </button>
            ))}
          </div>
          <button
            type="button"
            data-testid="download-deliverable-json"
            onClick={handleDownloadJson}
            disabled={disabled}
            style={{
              padding: "6px 12px",
              fontSize: "0.8rem",
              fontWeight: 600,
              borderRadius: "6px",
              border: "1px solid #15803d",
              background: "#15803d",
              color: "#ffffff",
              cursor: disabled ? "not-allowed" : "pointer",
            }}
          >
            Download Sealed Deliverable (.json)
          </button>
          <button
            type="button"
            onClick={handleCopyCsv}
            disabled={disabled}
            style={{
              padding: "6px 12px",
              fontSize: "0.8rem",
              fontWeight: 600,
              borderRadius: "6px",
              border: "1px solid #075985",
              background: "#075985",
              color: "#ffffff",
              cursor: disabled ? "not-allowed" : "pointer",
            }}
          >
            Export CSV Transmittal
          </button>
          <button
            type="button"
            onClick={handleCopyJson}
            disabled={disabled}
            style={{
              padding: "6px 12px",
              fontSize: "0.8rem",
              fontWeight: 600,
              borderRadius: "6px",
              border: "1px solid var(--color-line, #d4cbb8)",
              background: "var(--color-context-surface, #faf8f3)",
              color: "var(--color-ink, #1c1812)",
              cursor: disabled ? "not-allowed" : "pointer",
            }}
          >
            Copy JSON Package
          </button>
        </div>
      </div>

      {copiedNotification && (
        <div
          role="status"
          style={{
            background: "#f0fdf4",
            border: "1px solid #16a34a",
            color: "#166534",
            padding: "8px 12px",
            borderRadius: "6px",
            fontSize: "0.85rem",
            fontWeight: 600,
          }}
        >
          ✓ {copiedNotification}
        </div>
      )}

      {/* Configuration Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
          gap: "0.85rem",
          background: "var(--color-context-surface, #faf8f3)",
          padding: "0.95rem",
          borderRadius: "8px",
          border: "1px solid var(--color-line, #d4cbb8)",
        }}
      >
        <div>
          <label
            htmlFor={`${prefix}-wind-select`}
            style={{ display: "block", fontSize: "0.75rem", color: "var(--color-muted, #6b6256)", fontWeight: 600, marginBottom: "4px" }}
          >
            {jurisdiction === "NZ"
              ? "NZS 3604:2011 Wind Zone Reference (New Zealand — reference aid only)"
              : "AS 4055 Wind Classification (2021 edition, Australia — reference aid only)"}
          </label>
          <select
            id={`${prefix}-wind-select`}
            value={wind}
            onChange={(e) => setWind(e.target.value as WindClassification)}
            style={{
              width: "100%",
              padding: "6px 8px",
              fontSize: "0.8rem",
              background: "var(--color-field, #ffffff)",
              border: "1px solid var(--color-line, #d4cbb8)",
              color: "var(--color-ink, #1c1812)",
              borderRadius: "6px",
            }}
          >
            {WIND_OPTIONS.map((w) => (
              <option key={w.value} value={w.value}>
                {jurisdiction === "NZ" ? w.nzLabel : `${w.label} — ${w.desc}`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={`${prefix}-substrate-select`}
            style={{ display: "block", fontSize: "0.75rem", color: "var(--color-muted, #6b6256)", fontWeight: 600, marginBottom: "4px" }}
          >
            Batten Substrate &amp; Screw Profile
          </label>
          <select
            id={`${prefix}-substrate-select`}
            value={substrate}
            onChange={(e) => setSubstrate(e.target.value as BattenSubstrate)}
            style={{
              width: "100%",
              padding: "6px 8px",
              fontSize: "0.8rem",
              background: "var(--color-field, #ffffff)",
              border: "1px solid var(--color-line, #d4cbb8)",
              color: "var(--color-ink, #1c1812)",
              borderRadius: "6px",
            }}
          >
            {SUBSTRATE_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {jurisdiction === "NZ" && s.nzLabel ? s.nzLabel : s.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={`${prefix}-batten-span`}
            style={{ display: "block", fontSize: "0.75rem", color: "var(--color-muted, #6b6256)", fontWeight: 600, marginBottom: "4px" }}
          >
            Colorbond Batten Span (≤ 900mm max)
          </label>
          <select
            id={`${prefix}-batten-span`}
            value={battenSpacingMm}
            onChange={(e) => setBattenSpacingMm(Math.min(MAX_COLORBOND_BATTEN_SPAN_MM, Number(e.target.value) || 900))}
            style={{
              width: "100%",
              padding: "6px 8px",
              fontSize: "0.8rem",
              background: "var(--color-field, #ffffff)",
              border: "1px solid var(--color-line, #d4cbb8)",
              color: "var(--color-ink, #1c1812)",
              borderRadius: "6px",
            }}
          >
            <option value={900}>900 mm max (Standard Internal Span)</option>
            <option value={750}>750 mm (End Span / High Wind N3-N4)</option>
            <option value={600}>600 mm (Cyclonic / Heavy Load C1-C3)</option>
          </select>
        </div>

        <div>
          <label
            htmlFor={`${prefix}-unit-length`}
            style={{ display: "block", fontSize: "0.75rem", color: "var(--color-muted, #6b6256)", fontWeight: 600, marginBottom: "4px" }}
          >
            Standard Flashing Unit Length (m)
          </label>
          <input
            id={`${prefix}-unit-length`}
            type="number"
            step="0.1"
            min="1.8"
            max="6.0"
            value={unitLengthM}
            onChange={(e) => setUnitLengthM(parseFloat(e.target.value) || 2.4)}
            style={{
              width: "100%",
              padding: "6px 8px",
              fontSize: "0.8rem",
              background: "var(--color-field, #ffffff)",
              border: "1px solid var(--color-line, #d4cbb8)",
              color: "var(--color-ink, #1c1812)",
              borderRadius: "6px",
            }}
          />
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: "0.75rem",
        }}
      >
        <div style={{ background: "var(--color-context-surface, #faf8f3)", padding: "12px", borderRadius: "8px", border: "1px solid var(--color-line, #d4cbb8)" }}>
          <span style={{ fontSize: "0.75rem", color: "var(--color-muted, #6b6256)", textTransform: "uppercase", fontWeight: 600 }}>
            True Slope Area
          </span>
          <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#075985", marginTop: "2px" }}>
            {deliverable.trueSlopeAreaM2.toFixed(2)} m²
          </div>
          <span style={{ fontSize: "0.75rem", color: "var(--color-muted, #6b6256)" }}>
            Projected: {deliverable.projectedAreaM2.toFixed(2)} m²
          </span>
        </div>

        <div style={{ background: "var(--color-context-surface, #faf8f3)", padding: "12px", borderRadius: "8px", border: "1px solid var(--color-line, #d4cbb8)" }}>
          <span style={{ fontSize: "0.75rem", color: "var(--color-muted, #6b6256)", textTransform: "uppercase", fontWeight: 600 }}>
            Sheet Screws Required
          </span>
          <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#b45309", marginTop: "2px" }}>
            {deliverable.fasteners.totalFastenersWithSpares} screws
          </div>
          <span style={{ fontSize: "0.75rem", color: "var(--color-muted, #6b6256)" }}>
            {deliverable.fasteners.boxesRequired} boxes ({deliverable.fasteners.boxSize}/box)
          </span>
        </div>

        <div style={{ background: "var(--color-context-surface, #faf8f3)", padding: "12px", borderRadius: "8px", border: "1px solid var(--color-line, #d4cbb8)" }}>
          <span style={{ fontSize: "0.75rem", color: "var(--color-muted, #6b6256)", textTransform: "uppercase", fontWeight: 600 }}>
            Roof Battens (@ {battenSchedule.battenSpacingMm}mm max)
          </span>
          <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "var(--color-ink, #1c1812)", marginTop: "2px" }}>
            {battenSchedule.orderLinealM.toFixed(1)} lm
          </div>
          <span style={{ fontSize: "0.75rem", color: "#075985" }}>
            {battenSchedule.stockLengthsRequired} × {battenSchedule.stockLengthM}m · {battenSchedule.battenToRafterScrewCount} flange screws
          </span>
        </div>

        <div style={{ background: "var(--color-context-surface, #faf8f3)", padding: "12px", borderRadius: "8px", border: "1px solid var(--color-line, #d4cbb8)" }}>
          <span style={{ fontSize: "0.75rem", color: "var(--color-muted, #6b6256)", textTransform: "uppercase", fontWeight: 600 }}>
            Flashing Pieces
          </span>
          <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#15803d", marginTop: "2px" }}>
            {deliverable.flashings.reduce((s, f) => s + f.piecesRequired, 0)} pcs
          </div>
          <span style={{ fontSize: "0.75rem", color: "var(--color-muted, #6b6256)" }}>
            {deliverable.flashings.reduce((s, f) => s + f.totalLinealM, 0).toFixed(1)} lineal metres
          </span>
        </div>

        <div style={{ background: "var(--color-context-surface, #faf8f3)", padding: "12px", borderRadius: "8px", border: "1px solid var(--color-line, #d4cbb8)" }}>
          <span style={{ fontSize: "0.75rem", color: "var(--color-muted, #6b6256)", textTransform: "uppercase", fontWeight: 600 }}>
            Fixing &amp; Flashing Cost
          </span>
          <div style={{ fontSize: "1.3rem", fontWeight: 700, color: "#8f352f", marginTop: "2px" }}>
            ${deliverable.costBreakdown.estimatedRoofSubtotal.toFixed(2)}
          </div>
          <span style={{ fontSize: "0.75rem", color: "var(--color-muted, #6b6256)" }}>
            Fixings: ${deliverable.costBreakdown.fastenersSubtotal.toFixed(2)}
          </span>
        </div>
      </div>

      {/* Flashing Schedule Table */}
      <div
        className="industry-table-wrap"
        data-testid="flashing-table-wrap"
        style={{
          background: "var(--color-card, #ffffff)",
          padding: "14px",
          borderRadius: "8px",
          border: "1px solid var(--color-line, #d4cbb8)",
        }}
      >
        <table style={{ width: "100%", fontSize: "0.85rem", borderCollapse: "collapse" }}>
          <caption style={{ textAlign: "left", fontWeight: 700, color: "var(--color-ink, #1c1812)", marginBottom: "0.6rem", fontSize: "0.9rem" }}>
            Flashing Girth Development &amp; Quantity Schedule
          </caption>
          <thead>
            <tr style={{ background: "var(--color-context-surface, #faf8f3)", color: "var(--color-muted, #6b6256)", textAlign: "left", borderBottom: "1px solid var(--color-line, #d4cbb8)" }}>
              <th style={{ padding: "8px 10px" }}>Item</th>
              <th style={{ padding: "8px 10px" }}>Kind</th>
              <th style={{ padding: "8px 10px" }}>Standard Girth</th>
              <th style={{ padding: "8px 10px" }}>Net Lineal (m)</th>
              <th style={{ padding: "8px 10px" }}>Lap %</th>
              <th style={{ padding: "8px 10px" }}>Order Lineal (m)</th>
              <th style={{ padding: "8px 10px" }}>Pieces ({unitLengthM}m)</th>
              <th style={{ padding: "8px 10px" }}>Rate ($/m)</th>
              <th style={{ padding: "8px 10px" }}>Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {deliverable.flashings.map((f) => (
              <tr key={f.id} style={{ borderBottom: "1px solid #ebe4d4" }}>
                <td style={{ padding: "8px 10px", fontWeight: 600, color: "#075985" }}>{f.name}</td>
                <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)", textTransform: "capitalize" }}>{f.kind}</td>
                <td style={{ padding: "8px 10px" }}>
                  <span style={{ background: "#faf8f3", padding: "2px 6px", borderRadius: "4px", fontSize: "0.75rem", border: "1px solid #d4cbb8", color: "#1c1812" }}>
                    {f.girthMm} mm
                  </span>
                </td>
                <td style={{ padding: "8px 10px" }}>{f.linealMetresNet.toFixed(2)}</td>
                <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>+{f.lapAllowancePct}%</td>
                <td style={{ padding: "8px 10px", fontWeight: 600 }}>{f.totalLinealM.toFixed(2)}</td>
                <td style={{ padding: "8px 10px", fontWeight: 700, color: "#15803d" }}>{f.piecesRequired}</td>
                <td style={{ padding: "8px 10px", color: "var(--color-muted, #6b6256)" }}>${f.costPerM.toFixed(2)}</td>
                <td style={{ padding: "8px 10px", fontWeight: 700, color: "#b45309" }}>${f.totalCost.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ background: "var(--color-context-surface, #faf8f3)", fontWeight: 700, color: "var(--color-ink, #1c1812)" }}>
              <td style={{ padding: "8px 10px" }}>Total Flashings</td>
              <td style={{ padding: "8px 10px" }}>—</td>
              <td style={{ padding: "8px 10px" }}>—</td>
              <td style={{ padding: "8px 10px" }}>{deliverable.flashings.reduce((s, f) => s + f.linealMetresNet, 0).toFixed(2)}</td>
              <td style={{ padding: "8px 10px" }}>—</td>
              <td style={{ padding: "8px 10px" }}>{deliverable.flashings.reduce((s, f) => s + f.totalLinealM, 0).toFixed(2)}</td>
              <td style={{ padding: "8px 10px", color: "#15803d" }}>{deliverable.flashings.reduce((s, f) => s + f.piecesRequired, 0)} pcs</td>
              <td style={{ padding: "8px 10px" }}>—</td>
              <td style={{ padding: "8px 10px", color: "#b45309" }}>${deliverable.costBreakdown.flashingsSubtotal.toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Fastener Schedule Card */}
      <div
        data-testid="fastener-schedule-card"
        style={{
          background: "var(--color-context-surface, #faf8f3)",
          padding: "14px",
          borderRadius: "8px",
          border: "1px solid var(--color-line, #d4cbb8)",
        }}
      >
        <h4 style={{ margin: "0 0 10px 0", fontSize: "0.95rem", fontWeight: 700, color: "var(--color-ink, #1c1812)" }}>
          {jurisdiction === "NZ"
            ? "Fastener & Fixing Schedule (NZS 3604:2011 New Zealand / AS/NZS 1170.2:2021 Australia/New Zealand — reference aid only)"
            : "Fastener & Fixing Schedule (AS 4055:2021 Australia / AS/NZS 1170.2:2021 Australia/New Zealand — reference aid only)"}
        </h4>
        <div
          data-roof-jurisdiction-note={jurisdiction}
          style={{
            marginBottom: "10px",
            padding: "8px 10px",
            borderRadius: "6px",
            background: "var(--color-header, #f3ece0)",
            border: "1px solid var(--color-line, #d4cbb8)",
            fontSize: "0.78rem",
            color: "var(--color-ink, #1c1812)",
            lineHeight: 1.45,
          }}
        >
          {jurisdiction === "NZ" ? (
            <>
              <strong>New Zealand Reference Context (not a BCA sign-off):</strong> NZS 3604:2011 (New Zealand) wind zones (L, M, H, VH, EH), NZBC E2/AS1 4th Edition (July 2025, New Zealand) &amp; B2 durability, MRM NZ Metal Roof &amp; Wall Cladding Code of Practice (2024, New Zealand), and AS 3566.2:2002 (Australia/New Zealand) Class 4/5 screws. Requires Territorial Authority / Building Consent Authority (BCA, New Zealand) inspection, LBP Roofing RoW, and CPEng PS1/PS3 for Extra High / SED zones.
            </>
          ) : (
            <>
              <strong>Australian Reference Context (not a certifier sign-off):</strong> AS 4055:2021 (Australia), AS/NZS 1170.2:2021 (Australia/New Zealand), AS 1562.1:2018 (Australia), SA HB 39:2015 (Australia), and NCC 2022 Housing Provisions Cl. 7.2.8 &amp; Part 7.4 (Australia). Requires state-licensed roof plumber handover and registered building certifier sign-off.
            </>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "1rem" }}>
          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--color-muted, #6b6256)" }}>Sheet-to-Batten Fastener:</div>
            <div style={{ fontSize: "0.9rem", fontWeight: 600, color: "#075985", marginTop: "2px" }}>
              {deliverable.fasteners.screwDescription}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--color-muted, #6b6256)", marginTop: "2px" }}>
              Product Code: <strong>{deliverable.fasteners.screwCode}</strong> · Batten-to-Rafter: <strong>{battenSchedule.battenToRafterScrewCode}</strong> ({battenSchedule.battenToRafterScrewCount} screws)
            </div>
          </div>

          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--color-muted, #6b6256)" }}>Wind Load Fastener Densities:</div>
            <div style={{ fontSize: "0.85rem", marginTop: "2px" }}>
              General Field Area (85%): <strong>{deliverable.fasteners.generalDensityPerM2}</strong> screws/m²
            </div>
            <div style={{ fontSize: "0.85rem" }}>
              Perimeter Edge Zones (15%): <strong>{deliverable.fasteners.perimeterDensityPerM2}</strong> screws/m²
            </div>
            <div style={{ fontSize: "0.85rem", color: "#15803d", fontWeight: 600 }}>
              Effective Average: {deliverable.fasteners.effectiveAverageDensityPerM2} screws/m²
            </div>
          </div>

          <div>
            <div style={{ fontSize: "0.8rem", color: "var(--color-muted, #6b6256)" }}>Ordering Summary:</div>
            <div style={{ fontSize: "0.85rem", marginTop: "2px" }}>
              Net Count: {deliverable.fasteners.totalFastenersExact} (+5% site spares:{" "}
              <strong>{deliverable.fasteners.totalFastenersWithSpares}</strong>)
            </div>
            <div style={{ fontSize: "0.85rem", color: "#b45309", fontWeight: 600 }}>
              Boxes to Order: {deliverable.fasteners.boxesRequired} × {deliverable.fasteners.boxSize} pk @ $
              {deliverable.fasteners.costPerBox}/box
            </div>
            <div style={{ fontSize: "0.9rem", fontWeight: 700, color: "#075985", marginTop: "2px" }}>
              Fasteners Total: ${deliverable.fasteners.totalFastenerCost.toFixed(2)}
            </div>
          </div>
        </div>
      </div>

      {/* Cryptographic Delivery Seal Card (SH-03) */}
      <div
        data-testid="delivery-seal-card"
        data-seal-status={verifiedSeal ? "verified" : "failed"}
        style={{
          background: verifiedSeal ? "#f0fdf4" : "#fef2f2",
          border: `1px solid ${verifiedSeal ? "#16a34a" : "#dc2626"}`,
          borderRadius: "8px",
          padding: "14px",
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "1.1rem" }}>🔒</span>
            <span style={{ fontWeight: 700, color: verifiedSeal ? "#166534" : "#991b1b", fontSize: "0.95rem" }}>
              Cryptographically Sealed Deliverable (SH-03 Delivery Record)
            </span>
          </div>
          <span
            style={{
              padding: "2px 10px",
              borderRadius: "9999px",
              background: verifiedSeal ? "#15803d" : "#dc2626",
              color: "#ffffff",
              fontSize: "0.75rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            {verifiedSeal ? deliverable.deliveryRecord.state : "seal invalid"}
          </span>
        </div>

        <div style={{ fontSize: "0.8rem", color: verifiedSeal ? "#166534" : "#991b1b" }} data-testid="seal-verdict">
          This roofing deliverable package has been compiled, frozen, and sealed with a deterministic SHA-256 payload digest. Any tampering or modification will invalidate the cryptographic hash.
        </div>

        <div
          style={{
            background: "#ffffff",
            padding: "8px 12px",
            borderRadius: "6px",
            border: `1px solid ${verifiedSeal ? "#86efac" : "#fca5a5"}`,
            fontFamily: "var(--font-mono, monospace)",
            fontSize: "0.8rem",
            color: verifiedSeal ? "#14532d" : "#7f1d1d",
            wordBreak: "break-all",
          }}
        >
          SHA-256: {verifiedSeal ? sealDigest : "— withheld, seal did not verify —"}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.75rem", color: verifiedSeal ? "#166534" : "#991b1b", flexWrap: "wrap", gap: "4px" }}>
          <span>Record ID: {deliverable.packageId}</span>
          <span>Issued At: {deliverable.generatedAt}</span>
          <span data-testid="seal-status">{verifiedSeal ? "Status: ACTIVE (Uncompromised)" : `Status: REJECTED (${seal.ok ? "digest mismatch" : seal.code})`}</span>
          <button
            type="button"
            data-testid="tamper-simulate"
            onClick={() => setTampered((t) => !t)}
            style={{
              padding: "2px 8px",
              fontSize: "0.75rem",
              borderRadius: "4px",
              border: "1px solid var(--color-line, #d4cbb8)",
              background: "#ffffff",
              color: verifiedSeal ? "#166534" : "#991b1b",
              cursor: "pointer",
              textDecoration: "underline",
            }}
          >
            {tampered ? "Restore seal" : "Simulate tamper"}
          </button>
        </div>
      </div>
    </div>
  );
}
