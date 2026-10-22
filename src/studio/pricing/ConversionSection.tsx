import { useMemo, useState } from "react";
import { addReviewedConversion, convertedWorksheetTotals, removeReviewedConversion } from "./currencyConversion.ts";
import { priceBookError, pricedWorksheetTotals, type PriceBookLibrary } from "./priceBooks.ts";

const taxText = (basis: string, percent: number | null) => `${basis === "exclusive" ? "tax excluded" : basis === "inclusive" ? "tax included" : "tax basis unspecified"}${percent !== null ? ` (${percent}%)` : ""}`;

/** E-04: reviewed currency conversions and the worksheet totals they allow. Without one, currencies stay separate. */
export function ConversionSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const currencies = useMemo(() => [...new Set(library.worksheet.length ? pricedWorksheetTotals(library).map(t => t.currency) : [])], [library]);
  const [target, setTarget] = useState(""), [from, setFrom] = useState(""), [rate, setRate] = useState(""), [decimals, setDecimals] = useState("2");
  const [source, setSource] = useState(""), [date, setDate] = useState(""), [by, setBy] = useState(""), [error, setError] = useState("");
  if (currencies.length < 2 && !library.conversions?.length) return <p className="price-help" data-conditional-hint="conversion">Currency conversion appears when your price books use two currencies.</p>;
  const to = target || currencies[0] || "";
  const totals = to ? convertedWorksheetTotals(library, to) : null;
  const run = (next: () => PriceBookLibrary, message: string, reset = false) => {
    try { void onSave(next(), message).then(ok => { if (ok) { setError(""); if (reset) { setRate(""); setSource(""); setBy(""); } } }); } catch (e) { setError(priceBookError(e)); }
  };
  return <div className="price-review" aria-label="Currency conversion">
    <h3>Currency conversion</h3>
    <p className="price-help">Different currencies stay separate until you add a reviewed rate with its source and date. A conversion applies to totals only; priced lines and issued quotes keep their original currency and amounts.</p>
    <div className="price-actions">
      <label>Show totals in<select value={to} onChange={e => setTarget(e.target.value)}>{currencies.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
    </div>
    {totals?.converted.map((t, i) => <p key={i}><strong>{t.currency} {t.amount}</strong> | {taxText(t.taxBasis, t.taxPercent)} | {t.count} line{t.count === 1 ? "" : "s"}<br /><span className="price-help">{t.basis}</span></p>)}
    {totals?.unconverted.map((t, i) => <p key={i} role="status"><strong>{t.currency} {t.amount}</strong> | {taxText(t.taxBasis, t.taxPercent)} | {t.count} line{t.count === 1 ? "" : "s"}<br /><span className="price-help">{t.reason}</span></p>)}
    <h3>Add a reviewed conversion</h3>
    <div className="price-actions">
      <label>From currency<select value={from} onChange={e => setFrom(e.target.value)}><option value="">Choose</option>{currencies.filter(c => c !== to).map(c => <option key={c} value={c}>{c}</option>)}</select></label>
      <label>Rate (1 {from || "from"} = ? {to})<input inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} /></label>
      <label>Decimals in {to}<select value={decimals} onChange={e => setDecimals(e.target.value)}>{[0, 1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
    </div>
    <div className="price-actions">
      <label>Rate source<input value={source} onChange={e => setSource(e.target.value)} /></label>
      <label>Rate effective date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      <label>Reviewed by<input value={by} onChange={e => setBy(e.target.value)} /></label>
    </div>
    <div className="price-actions"><button className="pill primary" disabled={disabled || !from || !rate || !source || !date || !by}
      onClick={() => run(() => addReviewedConversion(library, { from, to, rate: rate.trim(), toDecimals: Number(decimals), source, effectiveDate: date, reviewedBy: by }), `Reviewed conversion ${from} to ${to} saved.`, true)}>Save reviewed conversion</button></div>
    {!!library.conversions?.length && <>
      <h3>Reviewed conversions ({library.conversions.length})</h3>
      {library.conversions.map(c => <p key={c.id}>1 {c.from} = {c.rate} {c.to} | {c.source} | effective {c.effectiveDate} | reviewed by {c.reviewedBy}{" "}
        <button className="pill" disabled={disabled} onClick={() => run(() => removeReviewedConversion(library, c.id), `Conversion ${c.from} to ${c.to} removed.`)}>Remove {c.from} to {c.to}</button></p>)}
    </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
