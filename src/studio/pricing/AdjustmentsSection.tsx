import { useEffect, useMemo, useRef, useState } from "react";
import { adjustWorksheetTotals, setEstimateAdjustments, verifyAdjustedTotal } from "./estimateAdjustments.ts";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";
import { guardNumericInput } from "../numericInputGuard.ts";

const taxText = (basis: string, percent: number | null) => `${basis === "exclusive" ? "tax excluded" : basis === "inclusive" ? "tax included" : "tax basis unspecified"}${percent !== null ? ` (${percent}%)` : ""}`;

/** E-10: discount, contingency and margin in a fixed, shown order. Percentages are only ever typed by the estimator. */
export function AdjustmentsSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const saved = library.adjustments;
  const [discount, setDiscount] = useState(saved?.discountPercent ?? ""), [contingency, setContingency] = useState(saved?.contingencyPercent ?? "");
  const [margin, setMargin] = useState(saved?.marginPercent ?? ""), [note, setNote] = useState(saved?.note ?? ""), [excludeZeroTax, setExcludeZeroTax] = useState(Boolean(saved?.excludeZeroTaxFromAdjustments)), [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ discount?: string; contingency?: string; margin?: string }>({});
  const lastValid = useRef({
    discount: saved?.discountPercent ?? "",
    contingency: saved?.contingencyPercent ?? "",
    margin: saved?.marginPercent ?? "",
  });
  useEffect(() => {
    setDiscount(saved?.discountPercent ?? "");
    setContingency(saved?.contingencyPercent ?? "");
    setMargin(saved?.marginPercent ?? "");
    setNote(saved?.note ?? "");
    setExcludeZeroTax(Boolean(saved?.excludeZeroTaxFromAdjustments));
    setFieldErrors({});
    lastValid.current = {
      discount: saved?.discountPercent ?? "",
      contingency: saved?.contingencyPercent ?? "",
      margin: saved?.marginPercent ?? "",
    };
  }, [saved]);
  const groups = useMemo(() => { try { return adjustWorksheetTotals(library); } catch { return []; } }, [library]);
  if (!library.worksheet.length) return null;
  const dirty = discount !== (saved?.discountPercent ?? "") || contingency !== (saved?.contingencyPercent ?? "") || margin !== (saved?.marginPercent ?? "") || note !== (saved?.note ?? "") || excludeZeroTax !== Boolean(saved?.excludeZeroTaxFromAdjustments);
  const guardBlur = (key: "discount" | "contingency" | "margin", raw: string, max: number, label: string, setter: (v: string) => void) => {
    if (!raw.trim()) {
      lastValid.current[key] = "";
      return;
    }
    const res = guardNumericInput(raw, { mode: "nonnegative", max, label, unit: "%" });
    if (!res.ok) {
      setFieldErrors(prev => ({ ...prev, [key]: res.error }));
      setter(lastValid.current[key]);
      return;
    }
    setFieldErrors(prev => ({ ...prev, [key]: undefined }));
    lastValid.current[key] = raw;
  };
  const save = () => {
    const dCheck = guardNumericInput(discount, { mode: "nonnegative", max: 100, label: "Discount %", unit: "%" });
    const cCheck = guardNumericInput(contingency, { mode: "nonnegative", max: 1000, label: "Contingency %", unit: "%" });
    const mCheck = guardNumericInput(margin, { mode: "nonnegative", max: 1000, label: "Margin %", unit: "%" });
    const firstProblem = (!dCheck.ok ? dCheck.error : null) ?? (!cCheck.ok ? cCheck.error : null) ?? (!mCheck.ok ? mCheck.error : null);
    if (firstProblem) { setError(firstProblem); return; }
    try { void onSave(setEstimateAdjustments(library, { discountPercent: discount.trim(), contingencyPercent: contingency.trim(), marginPercent: margin.trim(), note, ...(excludeZeroTax ? { excludeZeroTaxFromAdjustments: true } : {}) }), "Discount, contingency and margin saved.").then(ok => { if (ok) setError(""); }); }
    catch (e) { setError(priceBookError(e)); }
  };
  return <div className="price-review" aria-label="Discount, contingency and margin">
    <h3>Discount, contingency and margin</h3>
    <p className="price-help">Applied in this order to each currency and tax group: discount on the subtotal, then contingency on the discounted amount, then margin (a markup on cost) on the amount after contingency. You enter every percentage; none is assumed. Amounts err upward: the discount rounds down to the cent, contingency and margin round up. Tax is not recalculated.</p>
    <div className="price-actions">
      <label>Discount %<input aria-label="Discount percent" inputMode="decimal" value={discount} aria-invalid={fieldErrors.discount ? true : undefined} onChange={e => { const v = e.target.value; setFieldErrors(prev => ({ ...prev, discount: undefined })); if (guardNumericInput(v, { mode: "nonnegative", max: 100 }).ok) lastValid.current.discount = v; setDiscount(v); }} onBlur={e => guardBlur("discount", e.currentTarget.value, 100, "Discount %", setDiscount)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} /></label>
      <label>Contingency %<input aria-label="Contingency percent" inputMode="decimal" value={contingency} aria-invalid={fieldErrors.contingency ? true : undefined} onChange={e => { const v = e.target.value; setFieldErrors(prev => ({ ...prev, contingency: undefined })); if (guardNumericInput(v, { mode: "nonnegative", max: 1000 }).ok) lastValid.current.contingency = v; setContingency(v); }} onBlur={e => guardBlur("contingency", e.currentTarget.value, 1000, "Contingency %", setContingency)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} /></label>
      <label>Margin % (on cost after contingency)<input aria-label="Margin percent" inputMode="decimal" value={margin} aria-invalid={fieldErrors.margin ? true : undefined} onChange={e => { const v = e.target.value; setFieldErrors(prev => ({ ...prev, margin: undefined })); if (guardNumericInput(v, { mode: "nonnegative", max: 1000 }).ok) lastValid.current.margin = v; setMargin(v); }} onBlur={e => guardBlur("margin", e.currentTarget.value, 1000, "Margin %", setMargin)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} /></label>
    </div>
    {(fieldErrors.discount || fieldErrors.contingency || fieldErrors.margin) && (
      <p role="alert" className="price-warning">{fieldErrors.discount ?? fieldErrors.contingency ?? fieldErrors.margin}</p>
    )}
    <label>Reason or basis for these percentages<input aria-label="Adjustment basis" value={note} maxLength={500} onChange={e => setNote(e.target.value)} /></label>
    <label style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "6px" }}>
      <input
        type="checkbox"
        aria-label="Exclude 0% GST-free pass-through fees from adjustments"
        data-testid="adjustments-exclude-zero-tax"
        checked={excludeZeroTax}
        disabled={disabled}
        onChange={e => setExcludeZeroTax(e.target.checked)}
      />
      <span>Exclude 0% GST-free pass-through fees (council, QLeave, statutory) from discount, contingency &amp; margin</span>
    </label>
    <div className="price-actions"><button className="pill primary" disabled={disabled || !dirty || discount.trim() === "" || contingency.trim() === "" || margin.trim() === ""} onClick={save}>Save adjustments</button></div>
    {saved && groups.map((g, i) => <p key={i}><strong>{g.currency} {g.total}</strong> | {taxText(g.taxBasis, g.taxPercent)} | {g.count} line{g.count === 1 ? "" : "s"}{verifyAdjustedTotal(g) ? "" : " | DOES NOT RECONCILE"}<br /><span className="price-help">{g.formula}</span></p>)}
    {!saved && <p className="price-help">No adjustments saved. Worksheet subtotals above are unadjusted.</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
