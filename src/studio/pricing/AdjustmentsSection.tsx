import { useEffect, useMemo, useState } from "react";
import { adjustWorksheetTotals, setEstimateAdjustments, verifyAdjustedTotal } from "./estimateAdjustments.ts";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";

const taxText = (basis: string, percent: number | null) => `${basis === "exclusive" ? "tax excluded" : basis === "inclusive" ? "tax included" : "tax basis unspecified"}${percent !== null ? ` (${percent}%)` : ""}`;

/** E-10: discount, contingency and margin in a fixed, shown order. Percentages are only ever typed by the estimator. */
export function AdjustmentsSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const saved = library.adjustments;
  const [discount, setDiscount] = useState(saved?.discountPercent ?? ""), [contingency, setContingency] = useState(saved?.contingencyPercent ?? "");
  const [margin, setMargin] = useState(saved?.marginPercent ?? ""), [note, setNote] = useState(saved?.note ?? ""), [error, setError] = useState("");
  useEffect(() => { setDiscount(saved?.discountPercent ?? ""); setContingency(saved?.contingencyPercent ?? ""); setMargin(saved?.marginPercent ?? ""); setNote(saved?.note ?? ""); }, [saved]);
  const groups = useMemo(() => { try { return adjustWorksheetTotals(library); } catch { return []; } }, [library]);
  if (!library.worksheet.length) return null;
  const dirty = discount !== (saved?.discountPercent ?? "") || contingency !== (saved?.contingencyPercent ?? "") || margin !== (saved?.marginPercent ?? "") || note !== (saved?.note ?? "");
  const save = () => {
    try { void onSave(setEstimateAdjustments(library, { discountPercent: discount.trim(), contingencyPercent: contingency.trim(), marginPercent: margin.trim(), note }), "Discount, contingency and margin saved.").then(ok => { if (ok) setError(""); }); }
    catch (e) { setError(priceBookError(e)); }
  };
  return <div className="price-review" aria-label="Discount, contingency and margin">
    <h3>Discount, contingency and margin</h3>
    <p className="price-help">Applied in this order to each currency and tax group: discount on the subtotal, then contingency on the discounted amount, then margin (a markup on cost) on the amount after contingency. You enter every percentage; none is assumed. Amounts err upward: the discount rounds down to the cent, contingency and margin round up. Tax is not recalculated.</p>
    <div className="price-actions">
      <label>Discount %<input aria-label="Discount percent" inputMode="decimal" value={discount} onChange={e => setDiscount(e.target.value)} /></label>
      <label>Contingency %<input aria-label="Contingency percent" inputMode="decimal" value={contingency} onChange={e => setContingency(e.target.value)} /></label>
      <label>Margin % (on cost after contingency)<input aria-label="Margin percent" inputMode="decimal" value={margin} onChange={e => setMargin(e.target.value)} /></label>
    </div>
    <label>Reason or basis for these percentages<input aria-label="Adjustment basis" value={note} maxLength={500} onChange={e => setNote(e.target.value)} /></label>
    <div className="price-actions"><button className="pill primary" disabled={disabled || !dirty || discount.trim() === "" || contingency.trim() === "" || margin.trim() === ""} onClick={save}>Save adjustments</button></div>
    {saved && groups.map((g, i) => <p key={i}><strong>{g.currency} {g.total}</strong> | {taxText(g.taxBasis, g.taxPercent)} | {g.count} line{g.count === 1 ? "" : "s"}{verifyAdjustedTotal(g) ? "" : " | DOES NOT RECONCILE"}<br /><span className="price-help">{g.formula}</span></p>)}
    {!saved && <p className="price-help">No adjustments saved. Worksheet subtotals above are unadjusted.</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
