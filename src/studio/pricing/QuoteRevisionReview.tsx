import { useMemo, useState } from "react";
import type { PriceBookLibrary } from "./priceBooks.ts";
import type { QuoteRegister } from "./quotePdf.ts";
import type { DrawingEvidence, IssuedQuote } from "./quoteRecord.ts";
import type { TakeoffQuantityOffer } from "./takeoffQuantities.ts";
import { compareQuoteRevision, type RevisionLine, type LineChange } from "./quoteRevision.ts";
import { buildReconciledRevisionDiff, formatClientVariationSummary } from "./revisionQuoteDiff.ts";
import { isTypedRateSupplier } from "./typedRate.ts";
import "./quoteRevision.css";

type ReviewProps = {
  issued: IssuedQuote;
  library: PriceBookLibrary;
  register: QuoteRegister | null;
  offers: readonly TakeoffQuantityOffer[] | null;
};

function DrawingSource({ drawing }: { drawing: DrawingEvidence }) {
  const unit = drawing.unit === "m2" ? "m²" : drawing.unit;
  return <div className="qr-drawing">
    <strong>{drawing.drawingNumber || "Drawing"} · {drawing.registered
      ? (drawing.revisionLabel ? "Rev " + drawing.revisionLabel : "Revision unlabelled") : "Unregistered source"}</strong>
    {drawing.sheets.map(sheet => <p key={sheet.page}>Sheet {sheet.page} · {sheet.measured} {unit} measured · {sheet.count} {sheet.count === 1 ? "measurement" : "measurements"}</p>)}
    {drawing.sheetCount > drawing.sheets.length && <p>Showing {drawing.sheets.length} of {drawing.sheetCount} contributing sheets.</p>}
    <details>
      <summary>Drawing and measurement IDs</summary>
      <p className="qr-hash">Drawing SHA-256 {drawing.sourceSha256}</p>
      <p className="qr-hash">Measurement SHA-256 {drawing.measurementSha256}</p>
    </details>
  </div>;
}

function LineEvidence({ side, entry }: { side: string; entry?: RevisionLine }) {
  if (!entry) return <div><strong>{side}</strong><p>No line</p></div>;
  const { line, book, source } = entry;
  const typed = isTypedRateSupplier(book.supplier);
  return <div>
    <strong>{side}</strong>
    <p>{line.description} {line.stockCode && " · " + line.stockCode}</p>
    <p>{line.quantity} {line.unit} × {line.rate} = {line.currency} {line.amount}</p>
    <p>{line.taxLabel} · {line.source === "entered" ? "Quantity entered manually" : line.source}</p>
    {source.drawing ? <DrawingSource drawing={source.drawing} /> :
      source.takeoffItemId && !source.takeoffItemId.startsWith("model:") && <p>Drawing evidence not recorded.</p>}
    {source.materialBasis && <p>{source.materialBasis}</p>}
    {source.takeoffItemId && <p>Takeoff ID {source.takeoffItemId}
      {source.measuredQuantity !== undefined && " · measured " + source.measuredQuantity + " " + line.unit}
      {source.wastePercent !== undefined && " · allowance " + source.wastePercent + "%"}</p>}
    <p>{typed ? "Rate entered by the estimator" : book.supplier + " · " + book.name} · revision {source.bookRevision}{source.worksheet && " · " + source.worksheet} · row {source.sourceLine} · {book.effectiveDate}</p>
    {!typed && <p>{book.sourceReference} · {book.fileName}</p>}
    <p className="qr-hash">SHA-256 {book.sha256}</p>
  </div>;
}

function Change({ change }: { change: LineChange }) {
  const { before, after, difference, reasons } = change;
  const { line } = (after ?? before)!;
  const oldDrawing = before?.source.drawing, nextDrawing = after?.source.drawing;
  return <details className="qr-line">
    <summary><span>{line.description}{line.stockCode && " · " + line.stockCode}</span>
      <b>{difference === null ? "Review units or terms" : line.currency + " " + difference}</b>
      <small>{reasons.join(" · ")}</small>
      {oldDrawing && nextDrawing && <span className="qr-path">
        {oldDrawing.drawingNumber && oldDrawing.drawingNumber === nextDrawing.drawingNumber &&
          <strong>{oldDrawing.drawingNumber} · </strong>}
        {reasons.includes("Drawing revision") && oldDrawing.revisionLabel && nextDrawing.revisionLabel && oldDrawing.revisionLabel !== nextDrawing.revisionLabel &&
          <>Rev {oldDrawing.revisionLabel} → Rev {nextDrawing.revisionLabel} · </>}
        Priced quantity {oldDrawing.quantity} {oldDrawing.unit} → {nextDrawing.quantity} {nextDrawing.unit}
      </span>}
    </summary>
    {reasons.includes("Drawing source") && <p className="price-help">The drawing source changed. A direct revision link could not be confirmed.</p>}
    <div className="qr-evidence">
      <LineEvidence side="Issued" entry={before} />
      <LineEvidence side="Worksheet" entry={after} />
    </div>
  </details>;
}

function Comparison({ library, issued, register, offers }: ReviewProps) {
  const result = useMemo(() => compareQuoteRevision(library, issued, register, offers), [library, issued, register, offers]);
  const reconciled = useMemo(() => buildReconciledRevisionDiff(library, issued, register, offers), [library, issued, register, offers]);
  const [limit, setLimit] = useState(20);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);
  if ("blocked" in result) return <p className="price-warning" role="status">{result.blocked}</p>;
  const { groups, changes, unchanged, warnings } = result;
  return <>
    {!reconciled.blocked && (
      <section className="qr-group" data-testid="reconciled-revision-diff-card" aria-label="Reconciled revision diff summary">
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <h3 style={{ margin: 0 }}>{reconciled.revALabel} → Current Worksheet · Reconciled Variation Diff</h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <span className="qt-badge is-derived">{reconciled.sealedIntegrityOk ? `Sealed ${reconciled.revALabel} intact` : "Check seal"}</span>
            <span className="qt-badge is-derived">{reconciled.reconciledExact ? "Reconciled to the cent" : "Review reconciliation"}</span>
            <button
              type="button"
              className="pill"
              data-testid="copy-variation-summary-btn"
              onClick={() => {
                const txt = formatClientVariationSummary(reconciled);
                void navigator.clipboard?.writeText(txt).then(
                  () => setCopiedNotice("Copied client variation summary."),
                  () => setCopiedNotice("Variation summary prepared."),
                );
              }}
            >
              Copy variation summary
            </button>
          </div>
        </div>
        {copiedNotice && <p className="price-notice" role="status">{copiedNotice}</p>}
        <dl className="qr-numbers">
          <div><dt>Sealed {reconciled.revALabel}</dt><dd>{reconciled.currency} {reconciled.revASubtotal.toFixed(2)}</dd></div>
          <div><dt>Additions ({reconciled.additions.count})</dt><dd>+{reconciled.currency} {reconciled.additions.total.toFixed(2)}</dd></div>
          <div><dt>Credits ({reconciled.credits.count})</dt><dd>-{reconciled.currency} {reconciled.credits.total.toFixed(2)}</dd></div>
          <div><dt>Qty / Rate Δ ({reconciled.adjustments.count})</dt><dd>{reconciled.adjustments.netTotal >= 0 ? "+" : "-"}{reconciled.currency} {Math.abs(reconciled.adjustments.netTotal).toFixed(2)}</dd></div>
          <div><dt>Current Subtotal</dt><dd>{reconciled.currency} {reconciled.revBSubtotal.toFixed(2)}</dd></div>
          <div><dt>Net Delta</dt><dd><strong>{reconciled.netDelta >= 0 ? "+" : "-"}{reconciled.currency} {Math.abs(reconciled.netDelta).toFixed(2)}</strong></dd></div>
        </dl>
      </section>
    )}
    <p className="price-help">{issued.reference} · {issued.seal?.revisionLabel} · Approved by {issued.seal?.approval.approvedBy}. Read-only comparison with the current priced worksheet. No variation is posted.</p>
    {warnings.map(message => <p key={message} className="price-warning">{message}</p>)}
    {groups.map(group => <section key={group.key} className="qr-group" aria-label={group.currency + " quote change"}>
      <h3>{group.currency} · {group.taxBasis === "inclusive" ? "Tax included" : group.taxPercent === null ? "No tax added" : "Tax added"}{group.taxPercent !== null && " " + group.taxPercent + "%"}</h3>
      <dl className="qr-numbers">
        <div><dt>Issued</dt><dd>{group.before}</dd></div>
        <div><dt>Worksheet</dt><dd>{group.after}</dd></div>
        <div><dt>Change</dt><dd>{group.difference}</dd></div>
      </dl>
      {group.components.map(component => <div key={component.name} className="qr-step">
        <span>{component.name}</span><strong>{component.difference}</strong>
      </div>)}
    </section>)}
    {changes && <>
      <h3>{changes.length} {changes.length === 1 ? "line" : "lines"} affected · {unchanged} unchanged</h3>
      {changes.length > 0 && <p className="price-help">Open a line for both sources. Changes below use saved line amounts before adjustments and added tax. Removed lines are shown as credits.</p>}
      {changes.slice(0, limit).map(change => <Change key={change.key} change={change} />)}
      {changes.length > limit && <button type="button" className="pill" onClick={() => setLimit(limit + 20)}>Show more changes ({changes.length - limit} left)</button>}
    </>}
  </>;
}

export function QuoteRevisionReview(props: ReviewProps) {
  const [open, setOpen] = useState(false);
  return <details className="qr-review" aria-label="Quote revision comparison" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Compare with current worksheet</summary>
    {open && <Comparison key={props.issued.issue.id} {...props} />}
  </details>;
}
