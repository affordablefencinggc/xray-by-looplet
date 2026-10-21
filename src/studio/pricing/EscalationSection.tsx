import { useMemo, useState } from "react";
import { addReviewedEscalation, escalatedWorksheet, removeReviewedEscalation, verifyEscalatedLine } from "./estimateEscalation.ts";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";

const taxText = (basis: string, percent: number | null) => `${basis === "exclusive" ? "tax excluded" : basis === "inclusive" ? "tax included" : "tax basis unspecified"}${percent !== null ? ` (${percent}%)` : ""}`;

/** E-12: reviewed escalation factors. Each one binds its source, effective date and reviewer to every amount it changes. */
export function EscalationSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const [label, setLabel] = useState(""), [percent, setPercent] = useState(""), [bookId, setBookId] = useState(""), [cutoff, setCutoff] = useState("");
  const [effective, setEffective] = useState(""), [source, setSource] = useState(""), [by, setBy] = useState(""), [error, setError] = useState("");
  const result = useMemo(() => { try { return escalatedWorksheet(library); } catch { return { lines: [], groups: [] }; } }, [library]);
  if (!library.worksheet.length) return null;
  const factors = library.escalations ?? [];
  const run = (next: () => PriceBookLibrary, message: string, reset = false) => {
    try { void onSave(next(), message).then(ok => { if (ok) { setError(""); if (reset) { setLabel(""); setPercent(""); setSource(""); setBy(""); } } }); } catch (e) { setError(priceBookError(e)); }
  };
  return <div className="price-review" aria-label="Escalation">
    <h3>Escalation</h3>
    <p className="price-help">Add a reviewed escalation factor with its source, effective date and reviewer. It raises priced lines from the chosen book whose supplier rate is dated on or before the cut-off. Factors apply in effective-date order and compound; each step rounds up to the cent. A factor never lowers a rate, and priced lines and supplier rates are not rewritten.</p>
    {!!factors.length && result.groups.map((g, i) => <p key={i}><strong>{g.currency} {g.escalated}</strong> | {taxText(g.taxBasis, g.taxPercent)} | {g.count} line{g.count === 1 ? "" : "s"} | before escalation {g.base}</p>)}
    {result.lines.filter(line => line.steps.length || line.skipped.length).map(line => <p key={line.lineId} className="price-help">{line.description}: {(line.baseMinor / 100).toFixed(2)}{line.steps.map(step => ` -> ${(step.afterMinor / 100).toFixed(2)} after ${step.percent}% (${step.label}; ${step.source}; effective ${step.effectiveDate}; reviewed by ${step.reviewedBy})`).join("")}{line.skipped.map(text => ` ${text}`).join("")}{verifyEscalatedLine(line) ? "" : " DOES NOT RECONCILE"}</p>)}
    <h3>Add a reviewed escalation</h3>
    <div className="price-actions">
      <label>Escalation name<input aria-label="Escalation name" value={label} maxLength={120} onChange={e => setLabel(e.target.value)} /></label>
      <label>Escalation %<input aria-label="Escalation percent" inputMode="decimal" value={percent} onChange={e => setPercent(e.target.value)} /></label>
      <label>Applies to<select aria-label="Escalation applies to" value={bookId} onChange={e => setBookId(e.target.value)}><option value="">All price books</option>{library.books.filter(b => !b.archived).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
    </div>
    <div className="price-actions">
      <label>Rates dated on or before<input aria-label="Escalation rates dated on or before" type="date" value={cutoff} onChange={e => setCutoff(e.target.value)} /></label>
      <label>Escalation effective date<input aria-label="Escalation effective date" type="date" value={effective} onChange={e => setEffective(e.target.value)} /></label>
    </div>
    <div className="price-actions">
      <label>Escalation source<input aria-label="Escalation source" value={source} onChange={e => setSource(e.target.value)} /></label>
      <label>Escalation reviewed by<input aria-label="Escalation reviewed by" value={by} onChange={e => setBy(e.target.value)} /></label>
    </div>
    <div className="price-actions"><button className="pill primary" disabled={disabled || !label || !percent || !cutoff || !effective || !source || !by}
      onClick={() => run(() => addReviewedEscalation(library, { label, percent: percent.trim(), bookId: bookId || null, ratesDatedOnOrBefore: cutoff, effectiveDate: effective, source, reviewedBy: by }), "Reviewed escalation saved.", true)}>Save reviewed escalation</button></div>
    {!!factors.length && <>
      <h3>Reviewed escalations ({factors.length})</h3>
      {factors.map(f => <p key={f.id}>{f.label}: +{f.percent}% | {f.bookId ? library.books.find(b => b.id === f.bookId)?.name ?? "one book" : "all books"} | rates dated on or before {f.ratesDatedOnOrBefore} | effective {f.effectiveDate} | {f.source} | reviewed by {f.reviewedBy}{" "}
        <button className="pill" disabled={disabled} onClick={() => run(() => removeReviewedEscalation(library, f.id), `Escalation ${f.label} removed.`)}>Remove {f.label}</button></p>)}
    </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
