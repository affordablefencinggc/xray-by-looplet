import { useMemo, useState } from "react";
import {
  DEFAULT_ENGINEERING_OVERLAY_OPTIONS,
  formatAudCompact,
  type EngineeringMemberRow,
  type EngineeringOverlayData,
  type EngineeringOverlayOptions,
} from "./engineeringOverlay";
import { PIER_COLUMN_REACH_MM, type SoilProfile, type TerrainCategory, type WindRegion } from "./structuralSolver";

export interface AutoSizeReceiptBanner {
  changedCount: number;
  beforeMaxColDcr: number;
  afterMaxColDcr: number;
  beforeMaxPierDcr: number;
  afterMaxPierDcr: number;
  deltaIncGstAud: number;
  summary: string;
}

export function EngineeringAnalysisPanel({
  data,
  options,
  onChangeOptions,
  showDcrHeatmap,
  onToggleDcrHeatmap,
  showEgressOverlay,
  onToggleEgressOverlay,
  onAutoSize,
  autoSizeBanner,
  onSelectMember,
  onExportWorkbook,
  onViewInStudio,
}: {
  data: EngineeringOverlayData;
  options: EngineeringOverlayOptions;
  onChangeOptions: (next: EngineeringOverlayOptions) => void;
  showDcrHeatmap: boolean;
  onToggleDcrHeatmap: () => void;
  showEgressOverlay: boolean;
  onToggleEgressOverlay: () => void;
  onAutoSize: () => void;
  autoSizeBanner: AutoSizeReceiptBanner | null;
  onSelectMember: (member: EngineeringMemberRow) => void;
  onExportWorkbook: () => void;
  onViewInStudio: () => void;
}) {
  const [filter, setFilter] = useState<"all" | "fail" | "Column" | "Beam" | "Bored Pier">("all");

  const filteredMembers = useMemo(() => {
    return data.membersSorted
      .filter((m) => {
        if (filter === "all") return true;
        if (filter === "fail") return m.status === "FAIL" || m.dcr > 0.95;
        if (filter === "Beam") return m.kind === "Beam" || m.kind === "Transfer Beam";
        return m.kind === filter;
      })
      .slice(0, 80);
  }, [data.membersSorted, filter]);

  const { structural, egress, mep, qs, counts } = data;
  const failCount = structural.failingMembers.length;
  const { overallStatus, columnsChecked, punchingChecked, beamsChecked, piersChecked, piersNotAssessed } = structural.summary;
  const nothingChecked = columnsChecked + punchingChecked + beamsChecked + piersChecked === 0;
  const statusColours = overallStatus === "PASS" ? ["#dcfce7", "#166534"] : overallStatus === "FAIL" ? ["#fee2e2", "#991b1b"] : ["#fef3c7", "#92400e"];
  const unassessedNames = structural.piersNotAssessed.slice(0, 8).map((p) => `${p.tag} ${p.name}`).join(", ");
  const floorsWithoutExit = egress.floors.filter((f) => !Number.isFinite(f.maxTravelDistanceM)).length;

  return (
    <section
      className="arch-engineering-panel"
      data-testid="engineering-qs-panel"
      aria-label="Engineering and AIQS Cost Analysis"
      style={{
        display: "grid",
        // Without this the column grows to the member table's width and the cards and selects run off a phone screen.
        gridTemplateColumns: "minmax(0, 1fr)",
        gap: "14px",
        padding: "16px",
        background: "var(--color-paper, #faf8f3)",
        borderRadius: "10px",
        border: "1px solid var(--color-line, #d8d5cc)",
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "16px", color: "var(--eng-ink, #12261e)" }}>
            Live Engineering Physics &amp; AIQS Elemental Cost Plan
          </h3>
          <p style={{ margin: "2px 0 0", fontSize: "12px", opacity: 0.78 }}>
            AS/NZS 1170 / 3600 / 4100 / 2159 · NCC D1.4/D1.6 2D Dijkstra Egress · AS 1668/3500/2118/3000 MEP · AIQS Shell &amp; Core
          </p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" }}>
          <button
            type="button"
            className="pill"
            aria-pressed={showDcrHeatmap}
            data-testid="eng-panel-dcr-toggle"
            onClick={() => {
              onToggleDcrHeatmap();
              onViewInStudio();
            }}
            style={showDcrHeatmap ? { background: "#14532d", color: "#fff", borderColor: "#14532d" } : undefined}
          >
            {showDcrHeatmap ? "✓ 3D/2D DCR Heat-Map ON" : "View 3D/2D DCR Heat-Map"}
          </button>
          <button
            type="button"
            className="pill"
            aria-pressed={showEgressOverlay}
            data-testid="eng-panel-egress-toggle"
            onClick={() => {
              onToggleEgressOverlay();
              onViewInStudio();
            }}
            style={showEgressOverlay ? { background: "#0369a1", color: "#fff", borderColor: "#0369a1" } : undefined}
          >
            {showEgressOverlay ? "✓ 2D Egress Path ON" : "View 2D Egress Path"}
          </button>
          <button
            type="button"
            className="pill"
            data-testid="eng-panel-autosize"
            disabled={failCount === 0}
            onClick={onAutoSize}
            style={
              failCount > 0
                ? { background: "#b91c1c", color: "#fff", borderColor: "#b91c1c", fontWeight: 600 }
                : { opacity: 0.6 }
            }
          >
            {failCount > 0 ? `Auto-Size ${failCount} Failing Member${failCount === 1 ? "" : "s"}` : overallStatus === "PASS" ? "All Structural Members Pass" : "Nothing to Auto-Size"}
          </button>
          <button
            type="button"
            className="pill"
            data-testid="eng-panel-export-xlsx"
            onClick={onExportWorkbook}
          >
            Export 5-Sheet Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Design basis selectors */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "12px",
          padding: "10px 12px",
          background: "var(--eng-card, #fff)",
          borderRadius: "8px",
          border: "1px solid var(--color-line, #d8d5cc)",
          fontSize: "12px",
        }}
      >
        <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <span>Occupancy</span>
          <select
            aria-label="Engineering occupancy"
            value={options.occupancy}
            onChange={(e) => onChangeOptions({ ...options, occupancy: e.target.value as EngineeringOverlayOptions["occupancy"] })}
          >
            <option value="office">Office (Class 5)</option>
            <option value="mixed-use">Mixed-Use</option>
            <option value="residential">Residential (Class 2)</option>
            <option value="hotel">Hotel (Class 3)</option>
          </select>
        </label>
        <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <span>Wind Region</span>
          <select
            aria-label="AS/NZS 1170.2 wind region"
            value={options.windRegion}
            onChange={(e) => onChangeOptions({ ...options, windRegion: e.target.value as WindRegion })}
          >
            <option value="A">Region A (45 m/s)</option>
            <option value="B">Region B — Gold Coast / SE QLD (57 m/s)</option>
            <option value="C">Region C — Cyclonic (69 m/s)</option>
            <option value="D">Region D — Severe Cyclonic (88 m/s)</option>
          </select>
        </label>
        <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <span>Terrain</span>
          <select
            aria-label="Terrain category"
            value={options.terrainCategory}
            onChange={(e) => onChangeOptions({ ...options, terrainCategory: e.target.value as TerrainCategory })}
          >
            <option value="TC2">TC2 (Open)</option>
            <option value="TC3">TC3 (Suburban)</option>
            <option value="TC4">TC4 (CBD High-Rise)</option>
          </select>
        </label>
        <label style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <span>Geotechnical Soil</span>
          <select
            aria-label="Geotechnical soil profile"
            value={options.soilProfile}
            onChange={(e) => onChangeOptions({ ...options, soilProfile: e.target.value as SoilProfile })}
          >
            <option value="greywacke-rock">Greywacke Rock (4.5 MPa)</option>
            <option value="basalt-rock">Basalt Bedrock (7.5 MPa)</option>
            <option value="dense-sand">Dense Coastal Sand (1.8 MPa)</option>
            <option value="stiff-clay-class-p">Stiff Clay / Class P (0.95 MPa)</option>
          </select>
        </label>
        <button
          type="button"
          className="pill"
          onClick={() => onChangeOptions(DEFAULT_ENGINEERING_OVERLAY_OPTIONS)}
          style={{ marginLeft: "auto", fontSize: "11px" }}
        >
          Reset defaults
        </button>
      </div>

      {autoSizeBanner && (
        <div
          role="status"
          data-testid="eng-autosize-receipt"
          style={{
            padding: "10px 14px",
            borderRadius: "8px",
            background: "#f0fdf4",
            border: "1px solid #86efac",
            color: "#14532d",
            fontSize: "13px",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: "8px",
          }}
        >
          <span>
            <strong>Auto-Size Applied ({autoSizeBanner.changedCount} members):</strong> {autoSizeBanner.summary} ·
            Max Col DCR {autoSizeBanner.beforeMaxColDcr.toFixed(2)} → <b>{autoSizeBanner.afterMaxColDcr.toFixed(2)}</b> ·
            Max Pier DCR {piersChecked ? <>{autoSizeBanner.beforeMaxPierDcr.toFixed(2)} → <b>{autoSizeBanner.afterMaxPierDcr.toFixed(2)}</b></> : "not assessed"}
          </span>
          <strong>
            Cost delta: {autoSizeBanner.deltaIncGstAud >= 0 ? "+" : "-"}
            {formatAudCompact(Math.abs(autoSizeBanner.deltaIncGstAud))} inc GST
          </strong>
        </div>
      )}

      {/* 4 Live KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px" }}>
        <article style={{ background: "var(--eng-card, #fff)", padding: "12px", borderRadius: "8px", border: "1px solid var(--color-line, #d8d5cc)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
            <strong style={{ fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.04em", opacity: 0.72 }}>Structural (AS/NZS)</strong>
            <span
              data-testid="eng-structural-status"
              style={{
                fontSize: "11px",
                fontWeight: 700,
                padding: "2px 7px",
                borderRadius: "999px",
                background: statusColours[0],
                color: statusColours[1],
              }}
            >
              {overallStatus}
            </span>
          </div>
          <div style={{ fontSize: "18px", fontWeight: 700, color: "var(--eng-ink, #12261e)" }}>
            {nothingChecked ? "No members checked" : `Max DCR ${Math.max(structural.summary.maxColumnDcr, structural.summary.maxPierDcr, structural.summary.maxBeamDcr).toFixed(2)}`}
          </div>
          <div style={{ fontSize: "12px", opacity: 0.8, marginTop: "4px", display: "grid", gap: "2px" }}>
            <span>Columns: {structural.summary.columnsChecked} ({structural.summary.columnsFailed} fail) · Piers: {structural.summary.piersChecked} ({structural.summary.piersFailed} fail){piersNotAssessed ? ` · ${piersNotAssessed} not assessed` : ""}</span>
            <span>Wind Drift: {structural.wind.estimatedDriftRatio === null ? "not assessed (no lift, fire stair or 4 lowest-level columns)" : structural.wind.estimatedDriftRatio >= 9999 ? `Stiff (< H/5000, limit H/${structural.wind.driftLimitRatio})` : `H/${structural.wind.estimatedDriftRatio} (limit H/${structural.wind.driftLimitRatio})`} · V={Math.round(Math.max(structural.wind.baseShearXKn, structural.wind.baseShearYKn)).toLocaleString()} kN</span>
          </div>
        </article>

        <article style={{ background: "var(--eng-card, #fff)", padding: "12px", borderRadius: "8px", border: "1px solid var(--color-line, #d8d5cc)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
            <strong style={{ fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.04em", opacity: 0.72 }}>NCC Egress (2D Dijkstra)</strong>
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                padding: "2px 7px",
                borderRadius: "999px",
                background: egress.summary.overallStatus === "PASS" ? "#dcfce7" : "#fee2e2",
                color: egress.summary.overallStatus === "PASS" ? "#166534" : "#991b1b",
              }}
            >
              {egress.summary.overallStatus}
            </span>
          </div>
          <div style={{ fontSize: "18px", fontWeight: 700, color: "var(--eng-ink, #12261e)" }}>
            {Number.isFinite(egress.summary.worstTravelDistanceM)
              ? `${egress.summary.worstTravelDistanceM.toFixed(2)} m worst path`
              : `No exit on ${floorsWithoutExit} floor${floorsWithoutExit === 1 ? "" : "s"}`}
          </div>
          <div style={{ fontSize: "12px", opacity: 0.8, marginTop: "4px", display: "grid", gap: "2px" }}>
            <span>Floors checked: {egress.summary.floorsChecked} ({egress.summary.floorsFailed} failed)</span>
            <span>AS 1428.1 / D2.13 issues: {egress.summary.accessibilityIssues + egress.summary.stairErgonomicIssues} · Level: {egress.summary.worstTravelLevel ?? "—"}</span>
          </div>
        </article>

        <article style={{ background: "var(--eng-card, #fff)", padding: "12px", borderRadius: "8px", border: "1px solid var(--color-line, #d8d5cc)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
            <strong style={{ fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.04em", opacity: 0.72 }}>MEP Physics &amp; Risers</strong>
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                padding: "2px 7px",
                borderRadius: "999px",
                background: mep.summary.overallStatus === "PASS" ? "#dcfce7" : "#fef3c7",
                color: mep.summary.overallStatus === "PASS" ? "#166534" : "#92400e",
              }}
            >
              {mep.summary.overallStatus}
            </span>
          </div>
          <div style={{ fontSize: "18px", fontWeight: 700, color: "var(--eng-ink, #12261e)" }}>
            {Math.round(mep.summary.chillerPlantKwWithN1).toLocaleString()} kW · {Math.round(mep.summary.electricalMaxDemandKva).toLocaleString()} kVA
          </div>
          <div style={{ fontSize: "12px", opacity: 0.8, marginTop: "4px", display: "grid", gap: "2px" }}>
            <span>
              MSB {mep.summary.mainSwitchboardAmps} A · Fire tank {mep.summary.fireTankVolumeKl} kL{" "}
              {mep.summary.fireTankVolumeKl === 0
                ? `(not required under 4 storeys · ${mep.summary.totalSprinklerHeads} heads)`
                : `(${mep.summary.totalSprinklerHeads} heads)`}
            </span>
            <span>
              3D vertical risers: {mep.risers.length} · Stormwater: {mep.summary.stormwaterStatus}
              {mep.summary.stormwaterStatus === "FAIL"
                ? ` (${mep.summary.installedDownpipes}/${mep.summary.requiredDownpipesDn150} DN150 downpipes for ${mep.summary.roofCatchmentRunoffLs} L/s)`
                : ""}
            </span>
          </div>
        </article>

        <article style={{ background: "var(--eng-card, #fff)", padding: "12px", borderRadius: "8px", border: "1px solid var(--color-line, #d8d5cc)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
            <strong style={{ fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.04em", opacity: 0.72 }}>AIQS Shell &amp; Core</strong>
            <span style={{ fontSize: "11px", fontWeight: 600, color: "var(--eng-safe, #14532d)" }}>
              NLA {qs.metrics.netToGrossPercent.toFixed(1)}%
            </span>
          </div>
          <div style={{ fontSize: "18px", fontWeight: 700, color: "var(--eng-ink, #12261e)" }}>
            {formatAudCompact(qs.totals.totalIncGstAud)} inc GST
          </div>
          <div style={{ fontSize: "12px", opacity: 0.8, marginTop: "4px", display: "grid", gap: "2px" }}>
            <span>GFA {Math.round(qs.metrics.gfaM2).toLocaleString()} m² · NLA {Math.round(qs.metrics.nlaM2).toLocaleString()} m²</span>
            <span>AUD ${qs.metrics.costPerM2GfaExGst.toLocaleString()}/m² GFA ex GST · Concrete {Math.round(qs.metrics.totalConcreteM3).toLocaleString()} m³</span>
          </div>
        </article>
      </div>

      {/* Member Utilisation Table */}
      <div style={{ background: "var(--eng-card, #fff)", borderRadius: "8px", border: "1px solid var(--color-line, #d8d5cc)", padding: "12px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "10px" }}>
          <strong style={{ fontSize: "13px" }}>
            Structural Member Utilisation ({counts.total} checked ·{" "}
            <span style={{ color: "var(--eng-safe, #15803d)" }}>{counts.safe} safe</span> ·{" "}
            <span style={{ color: "var(--eng-warn, #d97706)" }}>{counts.warn} high</span> ·{" "}
            <span style={{ color: "var(--eng-fail, #dc2626)" }}>{counts.fail} critical/fail</span>)
          </strong>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
            {(["all", "fail", "Column", "Beam", "Bored Pier"] as const).map((k) => (
              <button
                key={k}
                type="button"
                className="pill"
                aria-pressed={filter === k}
                onClick={() => setFilter(k)}
                style={{ fontSize: "11px", padding: "3px 8px" }}
              >
                {k === "all" ? "All" : k === "fail" ? `Fail/Crit (${counts.fail})` : `${k}s`}
              </button>
            ))}
          </div>
        </div>

        {piersNotAssessed > 0 && (
          <p data-testid="eng-piers-not-assessed" style={{ margin: "0 0 10px", fontSize: "12px", lineHeight: 1.45, color: "var(--eng-warn, #92400e)" }}>
            <strong>{piersNotAssessed} {piersNotAssessed === 1 ? "pier" : "piers"} not assessed:</strong> {unassessedNames}{piersNotAssessed > 8 ? ` and ${piersNotAssessed - 8} more` : ""}. No column within {PIER_COLUMN_REACH_MM / 1000} m above, so there is no load to check against. Wall and slab loads are not carried to piers by this check.
          </p>
        )}

        {filteredMembers.length === 0 ? (
          <p style={{ margin: "8px 0", fontSize: "12px", opacity: 0.72 }}>
            No structural members match this filter.
          </p>
        ) : (
          <div style={{ overflowX: "auto", maxHeight: "300px", overflowY: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead>
                <tr style={{ textAlign: "left", borderBottom: "1px solid var(--color-line, #d8d5cc)", background: "var(--eng-head, #f7f5ef)" }}>
                  <th style={{ padding: "6px 8px" }}>Member</th>
                  <th style={{ padding: "6px 8px" }}>Level</th>
                  <th style={{ padding: "6px 8px" }}>Section</th>
                  <th style={{ padding: "6px 8px" }}>Demand / Capacity</th>
                  <th style={{ padding: "6px 8px" }}>DCR</th>
                  <th style={{ padding: "6px 8px" }}>Recommendation</th>
                </tr>
              </thead>
              <tbody>
                {filteredMembers.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => onSelectMember(m)}
                    style={{ borderBottom: "1px solid #eeece4", cursor: "pointer" }}
                    title="Click to locate member on 2D plan and 3D model"
                  >
                    <td style={{ padding: "6px 8px", fontWeight: 600 }}>
                      <span style={{ display: "inline-block", width: "8px", height: "8px", borderRadius: "999px", background: m.color, marginRight: "6px" }} />
                      {m.name}
                    </td>
                    <td style={{ padding: "6px 8px" }}>{m.levelName}</td>
                    <td style={{ padding: "6px 8px" }}>{m.section}</td>
                    <td style={{ padding: "6px 8px", whiteSpace: "nowrap" }}>{m.demandText} / {m.capacityText}</td>
                    <td style={{ padding: "6px 8px", fontWeight: 700, color: m.color }}>
                      {m.dcr.toFixed(2)} {m.status === "FAIL" ? "FAIL" : ""}
                    </td>
                    <td style={{ padding: "6px 8px", opacity: 0.85 }}>{m.recommendation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p style={{ margin: 0, fontSize: "11px", opacity: 0.72, lineHeight: 1.45 }}>
        <strong>Engineering &amp; QS Notice:</strong> Preliminary concept-stage calculations only; this workspace does not certify structural sizing, wind dynamics, fire safety engineering, access, or commercial tenders — independent RPEQ / CPEng / Fire Safety Engineer / Accredited Access Consultant / Chartered AIQS sign-off is required before statutory submission or construction.
      </p>
    </section>
  );
}
