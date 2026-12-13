import { Box, ExternalLink, FileSpreadsheet, Layers, ShieldCheck, X } from "lucide-react";
import { isRateStale, rateAgeDays, resolvePricedLine, STALE_RATE_DAYS, type PriceBookLibrary } from "./priceBooks.ts";
import { emitQuoteTraceTo3d } from "./revisionQuoteDiff.ts";
import { isTypedRateSupplier } from "./typedRate.ts";

const taxLabel = (basis: string) =>
  basis === "inclusive" ? "tax included" : basis === "exclusive" ? "tax excluded" : "tax not stated";

type Props = {
  projectId: string;
  library: PriceBookLibrary;
  lineId: string;
  onShowIn3d: () => void;
  onShowInTakeoff: () => void;
  onClose: () => void;
};

export function SourceEvidenceDrawer({
  projectId,
  library,
  lineId,
  onShowIn3d,
  onShowInTakeoff,
  onClose,
}: Props) {
  const line = library.worksheet.find((l) => l.id === lineId);
  if (!line) return null;
  let resolved: ReturnType<typeof resolvePricedLine>;
  try {
    resolved = resolvePricedLine(library, line);
  } catch {
    return null;
  }
  const ageDays = rateAgeDays(resolved.revision.metadata.effectiveDate);
  const stale = isRateStale(resolved.revision.metadata.effectiveDate);
  const typed = isTypedRateSupplier(resolved.revision.metadata.supplier);

  return (
    <aside
      className="collab-pins-drawer"
      data-testid="source-evidence-drawer"
      aria-label="Quoted line source evidence"
    >
      <header className="collab-pins-header">
        <div>
          <h3><ShieldCheck size={15} /> Source Evidence</h3>
          <p className="collab-pins-sub">Traceable commercial &amp; geometric origin</p>
        </div>
        <button type="button" className="collab-close-btn" aria-label="Close source evidence" onClick={onClose}>
          <X size={16} />
        </button>
      </header>

      <div className="collab-pins-list">
        <section className="collab-pin-card" style={{ padding: 12 }}>
          <strong style={{ fontSize: 14 }}>{resolved.row.description}</strong>
          <p style={{ margin: "6px 0 0", fontSize: 13 }}>
            {line.quantity} {resolved.row.unit} × {resolved.row.rate} ={" "}
            <strong>{resolved.revision.metadata.currency} {resolved.amount}</strong> · {taxLabel(resolved.revision.metadata.taxBasis)}
          </p>
        </section>

        <section className="collab-pin-card" style={{ padding: 12 }}>
          <h4 style={{ margin: "0 0 6px", fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
            <Layers size={14} /> Quantity Origin
          </h4>
          {line.assembly ? (
            <>
              <p style={{ margin: 0, fontSize: 12 }}>
                <strong>Assembly:</strong> {line.assembly.assemblyName} ({line.assembly.basis === "override" ? "Estimator override" : "Formula-derived"})
              </p>
              <p style={{ margin: "4px 0 0", fontSize: 12 }}>
                <strong>Formula:</strong> <code>{line.assembly.formula}</code>
              </p>
              <p style={{ margin: "4px 0 0", fontSize: 12 }}>
                <strong>Inputs:</strong> {line.assembly.inputSummary}
              </p>
              {line.assembly.basis === "override" && (
                <p style={{ margin: "4px 0 0", fontSize: 12, color: "#92400e" }}>
                  Computed {line.assembly.computedQuantity} → overridden to {line.quantity} ({line.assembly.overrideReason || "No reason entered"}).
                </p>
              )}
            </>
          ) : line.bom ? (
            <>
              <p style={{ margin: 0, fontSize: 12 }}>
                <strong>3D Material Register:</strong> {line.bom.key} (commit rev {line.bom.commitRevision})
              </p>
              <p style={{ margin: "4px 0 0", fontSize: 12 }}>
                Model quantity: {line.bom.bomQuantity} {line.bom.unit}
              </p>
            </>
          ) : line.takeoff ? (
            <>
              <p style={{ margin: 0, fontSize: 12 }}>
                <strong>Drawing Takeoff:</strong> {line.takeoff.label} (ID: {line.takeoff.itemId})
              </p>
              {line.takeoff.measuredQuantity && (
                <p style={{ margin: "4px 0 0", fontSize: 12 }}>
                  Measured {line.takeoff.measuredQuantity} {line.takeoff.unit}
                  {line.takeoff.wastePercent ? ` + ${line.takeoff.wastePercent}% allowance` : ""}
                </p>
              )}
            </>
          ) : (
            <p style={{ margin: 0, fontSize: 12 }}>Manually entered quantity on priced worksheet (revision {library.revision}).</p>
          )}
        </section>

        <section className="collab-pin-card" style={{ padding: 12 }}>
          <h4 style={{ margin: "0 0 6px", fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
            <FileSpreadsheet size={14} /> Rate &amp; Supplier Basis
          </h4>
          <p style={{ margin: 0, fontSize: 12 }}>
            <strong>Book:</strong> {resolved.book.name} · revision {line.bookRevision}
          </p>
          <p style={{ margin: "4px 0 0", fontSize: 12 }}>
            <strong>Supplier:</strong> {typed ? "Entered by estimator" : resolved.revision.metadata.supplier}
          </p>
          <p style={{ margin: "4px 0 0", fontSize: 12 }}>
            <strong>Effective date:</strong> {resolved.revision.metadata.effectiveDate}
            {stale ? ` — Stale (${ageDays} days > ${STALE_RATE_DAYS}d)` : " — Current"}
          </p>
          <p style={{ margin: "4px 0 0", fontSize: 11, color: "#5b5449", wordBreak: "break-all" }}>
            Source ref: {resolved.revision.metadata.sourceReference} · SHA {resolved.revision.source.sha256.slice(0, 16)}…
          </p>
        </section>

        <div className="collab-decision-buttons">
          <button
            type="button"
            className="collab-approve-btn"
            data-testid="evidence-show-in-3d-btn"
            onClick={() => {
              emitQuoteTraceTo3d({
                projectId,
                lineId: line.id,
                description: resolved.row.description,
                ...(line.bom?.key ? { materialKey: line.bom.key } : {}),
              });
              onShowIn3d();
              onClose();
            }}
          >
            <Box size={14} /> Show in 3D model
          </button>
          {line.takeoff && (
            <button type="button" data-testid="evidence-show-in-takeoff-btn" onClick={onShowInTakeoff}>
              <ExternalLink size={14} /> Open in Takeoff
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
