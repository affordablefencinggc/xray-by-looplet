import { useMemo, useState } from "react";
import { classificationPath, filterQuantityReport, quantityReportCsv, type QuantityReport, type ReportFilter } from "./report.ts";
import {
  formatHierarchicalQuantityCsv,
  verifyQuantityTreeIntegrity,
  OVERLAP_WARNING_HEADER,
  MIN_TOUCH_TARGET_PX,
  buildHierarchicalQuantityRows,
  type HierarchicalExportRow,
} from "./qsReportFormatter.ts";

interface QSReportPanelProps {
  report: QuantityReport;
  disabled?: boolean;
}

export function QSReportPanel({ report, disabled = false }: QSReportPanelProps) {
  const [filter, setFilter] = useState<ReportFilter>({ assignment: "all", nodeId: "" });
  const [downloadMessage, setDownloadMessage] = useState("");
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(() => new Set(report.nodes.map(n => n.id)));

  const shown = useMemo(() => filterQuantityReport(report, filter), [report, filter]);
  const integrity = useMemo(() => verifyQuantityTreeIntegrity(report), [report]);
  const hierarchicalRows = useMemo(() => buildHierarchicalQuantityRows(shown), [shown]);

  const toggleNode = (nodeId: string) => {
    setExpandedNodes(prev => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const expandAll = () => setExpandedNodes(new Set(report.nodes.map(n => n.id)));
  const collapseAll = () => setExpandedNodes(new Set());

  const downloadHierarchicalCsv = () => {
    try {
      const csv = formatHierarchicalQuantityCsv(shown, { includeDisclaimer: true });
      const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `qs-hierarchical-report-${report.hierarchyId || "export"}.csv`;
      document.body.append(anchor);
      try {
        anchor.click();
      } finally {
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setDownloadMessage(`Hierarchical CSV exported with SUMMARY_NODE/LEAF_ITEM disclosure for ${shown.rows.length} items.`);
    } catch {
      setDownloadMessage("Failed to prepare hierarchical CSV. Check draft inputs.");
    }
  };

  const downloadFlatCsv = () => {
    try {
      const csv = quantityReportCsv(shown);
      const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "quantity-draft-items.csv";
      document.body.append(anchor);
      try {
        anchor.click();
      } finally {
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      setDownloadMessage(`Flat item CSV exported (${shown.rows.length} item rows; no hierarchy totals).`);
    } catch {
      setDownloadMessage("CSV could not be prepared. Recalculate the draft and try again.");
    }
  };

  const touchButtonStyle: React.CSSProperties = {
    minHeight: `${MIN_TOUCH_TARGET_PX}px`,
    minWidth: `${MIN_TOUCH_TARGET_PX}px`,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "0.5rem 1rem",
    fontWeight: 600,
    fontSize: "0.875rem",
    borderRadius: "6px",
    cursor: disabled ? "not-allowed" : "pointer",
  };

  return (
    <section className="qs-report-panel" aria-label="Quantity classification report">
      {/* Header and status */}
      <div style={{ marginBottom: "1rem" }}>
        <p style={{ margin: 0, fontWeight: 700, fontSize: "1rem" }}>
          <strong>Draft classification · Not for verified quotes</strong>
        </p>
        <p style={{ margin: "0.25rem 0", color: "var(--color-muted, #6b6256)", fontSize: "0.875rem" }}>
          Hierarchy: <strong>{report.hierarchyId}</strong> (Rev: {report.hierarchyRevision}) · {report.rows.length} items (
          {report.rows.length - report.unclassifiedItemIds.length} classified, {report.unclassifiedItemIds.length} unassigned)
        </p>
        <p
          className="industry-note"
          data-qs-jurisdiction-note="true"
          style={{ margin: "0.35rem 0 0", color: "var(--color-muted, #6b6256)", fontSize: "0.8125rem" }}
        >
          Cost-plan basis reference aid (not an issued quote or tax advice): Australia uses AIQS ACMM (2022, Australia), ANZSMM:2022 (Australia/New Zealand), 10% GST (A New Tax System (Goods and Services Tax) Act 1999, Australia), AS 4000:1997 (Australia), and State Security of Payment / Council developer contributions; New Zealand uses NZIQS Elementary/Elemental Cost Planning, ANZSMM:2022 (Australia/New Zealand), 15% GST (Goods and Services Tax Act 1985, New Zealand), NZS 3910:2023 (New Zealand), and the Construction Contracts Act 2002 (New Zealand). Independent review by an AIQS CQS (Australia) or NZIQS RegQS (New Zealand) is required before issue.
        </p>
      </div>

      {/* Prominent Overlap Disclosure Warning Banner */}
      <div
        className="qs-overlap-warning-banner"
        role="alert"
        style={{
          background: "var(--color-header, #f3ece0)",
          border: "1px solid var(--color-warn, #8a641f)",
          borderLeft: "6px solid var(--color-warn, #8a641f)",
          padding: "1rem 1.25rem",
          borderRadius: "8px",
          marginBottom: "1.25rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem" }}>
          <span style={{ fontSize: "1.5rem", lineHeight: 1 }} aria-hidden="true">
            ⚠️
          </span>
          <div style={{ flex: 1 }}>
            <strong style={{ color: "var(--color-ink, #1c1812)", display: "block", fontSize: "0.9375rem", marginBottom: "0.25rem" }}>
              {OVERLAP_WARNING_HEADER}
            </strong>
            <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--color-ink, #1c1812)", lineHeight: 1.45 }}>
              Grand total represents the sum of <strong><code>LEAF_ITEM</code></strong> records only. Category parent nodes (<strong><code>SUMMARY_NODE</code></strong>)
              represent aggregate sub-totals of their children. <strong>Summing summary rows together with leaf rows causes catastrophic double-counting.</strong>
            </p>
            {integrity.discrepancyDetected && (
              <div style={{ marginTop: "0.5rem", padding: "0.375rem 0.5rem", background: "rgba(143, 53, 47, 0.1)", borderLeft: "3px solid var(--color-danger, #8f352f)", borderRadius: "4px", fontSize: "0.8125rem", color: "var(--color-danger, #8f352f)" }}>
                <strong>Mathematical Proof:</strong> Blindly summing all categories inflates total by{" "}
                <strong>{Object.entries(integrity.doubleCountingErrorByUnit).map(([unit, err]) => `+${err} ${unit}`).join(", ")}</strong>.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Whole Draft Totals (Canonical Item-Once Sums) */}
      <div className="industry-table-wrap" style={{ marginBottom: "1.25rem" }}>
        <table>
          <caption>Whole draft totals — each item counted once</caption>
          <thead>
            <tr>
              <th>Unit</th>
              <th>Evidence</th>
              <th>Total</th>
              <th>Classified</th>
              <th>Unassigned</th>
              <th>Items</th>
            </tr>
          </thead>
          <tbody>
            {report.totals.map(total => (
              <tr key={JSON.stringify([total.unit, total.evidence])}>
                <th scope="row">{total.unit}</th>
                <td>{total.evidence}</td>
                <td>{total.quantity}</td>
                <td>
                  {report.classifiedTotals.find(row => row.unit === total.unit && row.evidence === total.evidence)?.quantity ?? "0"}
                </td>
                <td>
                  {report.unclassifiedTotals.find(row => row.unit === total.unit && row.evidence === total.evidence)?.quantity ?? "0"}
                </td>
                <td>{total.itemCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!report.rows.length && <p>No items match this filter.</p>}
      </div>

      {/* Tablet-Friendly Filter Controls */}
      <div className="industry-fields" style={{ display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "center", marginBottom: "1.25rem" }}>
        <label style={{ minHeight: `${MIN_TOUCH_TARGET_PX}px`, display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
          Show quantities
          <select
            value={filter.assignment}
            style={{ minHeight: `${MIN_TOUCH_TARGET_PX}px`, padding: "0.5rem", borderRadius: "6px" }}
            onChange={e => {
              setDownloadMessage("");
              setFilter({ assignment: e.target.value as ReportFilter["assignment"], nodeId: "" });
            }}
          >
            <option value="all">All items</option>
            <option value="classified">Classified items</option>
            <option value="unassigned">Unassigned items</option>
          </select>
        </label>

        <label style={{ minHeight: `${MIN_TOUCH_TARGET_PX}px`, display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
          Classification branch
          <select
            value={filter.nodeId}
            disabled={filter.assignment === "unassigned"}
            style={{ minHeight: `${MIN_TOUCH_TARGET_PX}px`, padding: "0.5rem", borderRadius: "6px" }}
            onChange={e => {
              setDownloadMessage("");
              setFilter({ ...filter, nodeId: e.target.value });
            }}
          >
            <option value="">All classifications</option>
            {report.nodes.map(node => (
              <option key={node.id} value={node.id}>
                {classificationPath(report, node.id).join(" / ")} · {node.label}
              </option>
            ))}
          </select>
        </label>

        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginLeft: "auto" }}>
          <button
            type="button"
            style={{
              ...touchButtonStyle,
              background: "var(--color-paper, #f2ede3)",
              color: "var(--color-ink, #1c1812)",
              border: "1px solid var(--color-line, #d4cbb8)",
            }}
            onClick={expandAll}
            title="Expand all tree nodes"
          >
            Expand All
          </button>
          <button
            type="button"
            style={{
              ...touchButtonStyle,
              background: "var(--color-paper, #f2ede3)",
              color: "var(--color-ink, #1c1812)",
              border: "1px solid var(--color-line, #d4cbb8)",
            }}
            onClick={collapseAll}
            title="Collapse all tree nodes"
          >
            Collapse All
          </button>
        </div>
      </div>

      {/* Shown Items Subtotal */}
      <div className="industry-table-wrap" style={{ marginBottom: "1.25rem" }}>
        <table>
          <caption>Shown item totals — {shown.rows.length} of {report.rows.length} items</caption>
          <thead>
            <tr>
              <th>Unit</th>
              <th>Evidence</th>
              <th>Total</th>
              <th>Classified</th>
              <th>Unassigned</th>
              <th>Items</th>
            </tr>
          </thead>
          <tbody>
            {shown.totals.map(total => (
              <tr key={JSON.stringify([total.unit, total.evidence])}>
                <th scope="row">{total.unit}</th>
                <td>{total.evidence}</td>
                <td>{total.quantity}</td>
                <td>
                  {shown.classifiedTotals.find(row => row.unit === total.unit && row.evidence === total.evidence)?.quantity ?? "0"}
                </td>
                <td>
                  {shown.unclassifiedTotals.find(row => row.unit === total.unit && row.evidence === total.evidence)?.quantity ?? "0"}
                </td>
                <td>{total.itemCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Dual CSV Export Action Bar */}
      <div className="industry-actions" style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
        <button type="button" disabled={disabled || !shown.rows.length} onClick={downloadFlatCsv}>
          Download shown item rows (CSV)
        </button>
        <button
          type="button"
          disabled={disabled || !shown.rows.length}
          style={{
            ...touchButtonStyle,
            background: "var(--color-action, #075985)",
            color: "var(--color-on-action, #ffffff)",
            border: "none",
          }}
          onClick={downloadHierarchicalCsv}
          data-testid="export-hierarchical-csv-btn"
        >
          📄 Download Hierarchical CSV (Disclosed)
        </button>
      </div>

      {downloadMessage && (
        <p role="status" style={{ color: "var(--color-action, #075985)", fontWeight: 600, fontSize: "0.875rem", marginBottom: "1rem" }}>
          {downloadMessage}
        </p>
      )}

      <p className="industry-note" style={{ fontSize: "0.8125rem", color: "var(--color-muted, #6b6256)", marginBottom: "1.25rem" }}>
        Hierarchical export explicitly labels <code>SUMMARY_NODE</code> vs <code>LEAF_ITEM</code> and includes double-counting
        warning headers. Flat CSV contains item rows only. Spreadsheet formula prefixes are neutralised with apostrophes.
      </p>

      {/* Hierarchical Tree Schedule with Touch-Friendly Handles */}
      <div
        className="qs-hierarchy-section"
        style={{
          background: "var(--color-context-surface, #faf8f3)",
          border: "1px solid var(--color-line, #d4cbb8)",
          color: "var(--color-ink, #1c1812)",
          borderRadius: "8px",
          overflow: "hidden",
          marginBottom: "1.5rem",
        }}
      >
        <div
          style={{
            padding: "0.75rem 1rem",
            background: "var(--color-header, #f3ece0)",
            borderBottom: "1px solid var(--color-line, #d4cbb8)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span style={{ fontWeight: 700, color: "var(--color-ink, #1c1812)", fontSize: "0.9375rem" }}>
            Classification Tree & Takeoff Breakdown (Touch-Optimized)
          </span>
          <span style={{ fontSize: "0.75rem", color: "var(--color-muted, #6b6256)" }}>
            Touch target: ≥44px handles
          </span>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.875rem" }}>
            <thead>
              <tr style={{ background: "var(--color-paper, #f2ede3)", borderBottom: "1px solid var(--color-line, #d4cbb8)" }}>
                <th style={{ padding: "0.75rem 1rem", minWidth: "120px", color: "var(--color-ink, #1c1812)" }}>Record Type</th>
                <th style={{ padding: "0.75rem 1rem", minWidth: "260px", color: "var(--color-ink, #1c1812)" }}>Classification / Item</th>
                <th style={{ padding: "0.75rem 1rem", textAlign: "right", minWidth: "110px", color: "var(--color-ink, #1c1812)" }}>Quantity</th>
                <th style={{ padding: "0.75rem 1rem", minWidth: "70px", color: "var(--color-ink, #1c1812)" }}>Unit</th>
                <th style={{ padding: "0.75rem 1rem", minWidth: "100px", color: "var(--color-ink, #1c1812)" }}>Evidence</th>
                <th style={{ padding: "0.75rem 1rem", minWidth: "180px", color: "var(--color-ink, #1c1812)" }}>Source Reference</th>
                <th style={{ padding: "0.75rem 1rem", minWidth: "200px", color: "var(--color-ink, #1c1812)" }}>Double-Counting Rule</th>
              </tr>
            </thead>
            <tbody>
              {hierarchicalRows.map((row, idx) => {
                const isSummary = row.recordType === "SUMMARY_NODE";
                return (
                  <tr
                    key={`${row.recordType}-${row.id}-${idx}`}
                    style={{
                      background: isSummary ? "var(--color-header, #f3ece0)" : "var(--color-context-surface, #faf8f3)",
                      borderBottom: "1px solid var(--color-line, #d4cbb8)",
                      fontWeight: isSummary ? 600 : 400,
                    }}
                  >
                    <td style={{ padding: "0.75rem 1rem" }}>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "0.25rem 0.5rem",
                          borderRadius: "4px",
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          background: isSummary ? "var(--color-paper, #f2ede3)" : "var(--color-context-surface, #faf8f3)",
                          color: isSummary ? "var(--color-action, #075985)" : "var(--color-ink, #1c1812)",
                          border: isSummary ? "1px solid var(--color-action, #075985)" : "1px solid var(--color-line, #d4cbb8)",
                        }}
                      >
                        {row.recordType}
                      </span>
                    </td>
                    <td style={{ padding: "0.75rem 1rem", paddingLeft: `${1 + row.depth * 1.5}rem` }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        {isSummary && (
                          <button
                            type="button"
                            aria-label={`Toggle ${row.id}`}
                            onClick={() => toggleNode(row.id)}
                            style={{
                              minWidth: `${MIN_TOUCH_TARGET_PX}px`,
                              minHeight: `${MIN_TOUCH_TARGET_PX}px`,
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              background: "var(--color-paper, #f2ede3)",
                              border: "1px solid var(--color-line, #d4cbb8)",
                              borderRadius: "4px",
                              color: "var(--color-ink, #1c1812)",
                              cursor: "pointer",
                              fontSize: "0.875rem",
                              padding: 0,
                              marginRight: "0.25rem",
                            }}
                          >
                            {expandedNodes.has(row.id) ? "▼" : "▶"}
                          </button>
                        )}
                        <span style={{ color: "var(--color-ink, #1c1812)", fontWeight: isSummary ? 700 : 500 }}>
                          {row.indentedLabel.trim()}
                        </span>
                      </div>
                    </td>
                    <td style={{ padding: "0.75rem 1rem", textAlign: "right", fontFamily: "monospace", fontSize: "0.9375rem", color: isSummary ? "var(--color-action, #075985)" : "var(--color-ink, #1c1812)", fontWeight: 700 }}>
                      {row.quantity}
                    </td>
                    <td style={{ padding: "0.75rem 1rem", color: "var(--color-ink, #1c1812)" }}>{row.unit}</td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      <span style={{ fontSize: "0.8125rem", color: "var(--color-muted, #6b6256)" }}>{row.evidence}</span>
                    </td>
                    <td style={{ padding: "0.75rem 1rem", fontSize: "0.8125rem", color: "var(--color-muted, #6b6256)" }}>
                      {row.sourceReference}
                    </td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      {isSummary ? (
                        <span style={{ fontSize: "0.75rem", color: "var(--color-warn, #8a641f)", fontWeight: 700 }}>
                          ⛔ AGGREGATE — DO NOT SUM
                        </span>
                      ) : (
                        <span style={{ fontSize: "0.75rem", color: "var(--color-action, #075985)", fontWeight: 600 }}>
                          ✓ MEASURED LEAF ITEM
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Legacy Fallback Table & Native Details for Browser Interop */}
      <div className="industry-table-wrap" style={{ marginBottom: "1.5rem" }}>
        <table>
          <caption>Shown quantity items</caption>
          <thead>
            <tr>
              <th>Item</th>
              <th>Quantity</th>
              <th>Unit</th>
              <th>Evidence</th>
              <th>Classification</th>
              <th>Source reference</th>
            </tr>
          </thead>
          <tbody>
            {shown.rows.map(row => (
              <tr key={row.id}>
                <th scope="row">{row.id}</th>
                <td>{row.quantity}</td>
                <td>{row.unit}</td>
                <td>{row.evidence}</td>
                <td>
                  {row.nodeId === null
                    ? "Unassigned — choose an assignment above"
                    : classificationPath(shown, row.nodeId).join(" / ")}
                </td>
                <td>
                  {row.source
                    ? `${row.source.documentId} · sheet ${row.source.sheet} · revision ${row.source.revision} (supplied, not verified)`
                    : "Unavailable — manual entry"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Native Details Hierarchy with touch-friendly styles */}
      <details>
        <summary>Explore classification hierarchy</summary>
        <p className="industry-note">
          Whole-draft hierarchy. “Including children” overlaps child totals; use the whole-draft totals above for the
          total, never add parent and child rows together.
        </p>
        {report.nodes
          .filter(node => node.parentId === null)
          .map(node => (
            <HierarchyNode key={node.id} report={report} id={node.id} />
          ))}
      </details>
    </section>
  );
}

function HierarchyNode({ report, id }: { report: QuantityReport; id: string }) {
  const node = report.nodes.find(row => row.id === id)!;
  const children = report.nodes.filter(row => row.parentId === id);
  return (
    <details>
      <summary>
        {node.id} · {node.label}
      </summary>
      <div className="industry-table-wrap">
        <table>
          <caption>{node.id}: direct and inclusive quantities</caption>
          <thead>
            <tr>
              <th>Unit</th>
              <th>Evidence</th>
              <th>Direct items</th>
              <th>Including children</th>
            </tr>
          </thead>
          <tbody>
            {node.rollup.map(total => (
              <tr key={JSON.stringify([total.unit, total.evidence])}>
                <th scope="row">{total.unit}</th>
                <td>{total.evidence}</td>
                <td>
                  {node.direct.find(row => row.unit === total.unit && row.evidence === total.evidence)?.quantity ?? "0"}
                </td>
                <td>{total.quantity}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!node.rollup.length && <p>No assigned quantities in this branch.</p>}
      </div>
      {children.map(child => (
        <HierarchyNode key={child.id} report={report} id={child.id} />
      ))}
    </details>
  );
}

