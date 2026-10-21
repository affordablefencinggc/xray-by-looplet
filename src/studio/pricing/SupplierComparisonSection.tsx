import { useMemo, useState } from "react";
import { addComparison, addComparisonQuote, compareSupplierQuotes, removeComparisonQuote, type QuoteInput } from "./supplierComparison.ts";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";

/** "Label = 12.50" per line. A line without an amount is a label only. */
function parseLines(value: string): { text: string; amount: string | null }[] {
  return value.split(String.fromCharCode(10)).map(line => line.trim()).filter(Boolean).map(line => {
    const at = line.lastIndexOf("=");
    return at < 0 ? { text: line, amount: null } : { text: line.slice(0, at).trim(), amount: line.slice(at + 1).trim() || null };
  });
}

/** E-07: supplier quotes for one specification compared on landed cost and stated exclusions. */
export function SupplierComparisonSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const comparisons = library.comparisons ?? [];
  const [name, setName] = useState(""), [description, setDescription] = useState(""), [quantity, setQuantity] = useState(""), [unit, setUnit] = useState("ea");
  const [error, setError] = useState("");
  const run = (next: () => PriceBookLibrary, message: string, after?: () => void) => {
    try { void onSave(next(), message).then(ok => { if (ok) { setError(""); after?.(); } }); } catch (e) { setError(priceBookError(e)); }
  };
  return <div className="price-review" aria-label="Supplier quote comparison">
    <h3>Supplier quote comparison</h3>
    <p className="price-help">Compare supplier quotes for one specification. Each quote must be for the same quantity and unit; a different quantity, unit or an unconverted currency is shown as not comparable and is never scaled or guessed. Landed cost adds every stated charge, with tax once. Exclusions stay visible: add your own allowance for an excluded item to see an adjusted figure, and quotes with different exclusions are not called like for like.</p>
    <div className="price-actions">
      <label>Comparison name<input aria-label="Comparison name" value={name} maxLength={120} onChange={e => setName(e.target.value)} /></label>
      <label>Specification<input aria-label="Specification description" value={description} maxLength={300} onChange={e => setDescription(e.target.value)} /></label>
      <label>Quantity<input aria-label="Specification quantity" inputMode="decimal" value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
      <label>Unit<input aria-label="Specification unit" value={unit} maxLength={40} onChange={e => setUnit(e.target.value)} /></label>
      <button className="pill primary" disabled={disabled || !name || !description || !quantity || !unit}
        onClick={() => run(() => addComparison(library, { name, specification: { description, quantity: quantity.trim(), unit } }), `Comparison ${name} created.`, () => { setName(""); setDescription(""); setQuantity(""); })}>Create comparison</button>
    </div>
    {comparisons.map(c => <ComparisonCard key={c.id} library={library} comparisonId={c.id} disabled={disabled} run={run} />)}
    {error && <p role="alert">{error}</p>}
  </div>;
}

function ComparisonCard({ library, comparisonId, disabled, run }: { library: PriceBookLibrary; comparisonId: string; disabled: boolean; run: (next: () => PriceBookLibrary, message: string, after?: () => void) => void }) {
  const [supplier, setSupplier] = useState(""), [currency, setCurrency] = useState("AUD"), [rate, setRate] = useState(""), [qty, setQty] = useState(""), [unit, setUnit] = useState("");
  const [charges, setCharges] = useState(""), [taxBasis, setTaxBasis] = useState<"exclusive" | "inclusive" | "unspecified">("exclusive"), [taxPercent, setTaxPercent] = useState("10");
  const [exclusions, setExclusions] = useState(""), [validUntil, setValidUntil] = useState(""), [reference, setReference] = useState("");
  const comparison = library.comparisons!.find(c => c.id === comparisonId)!;
  const result = useMemo(() => { try { return compareSupplierQuotes(library, comparisonId); } catch { return null; } }, [library, comparisonId]);
  const spec = comparison.specification;
  const build = (): QuoteInput => ({ supplier, currency: currency.trim().toUpperCase(), rate: rate.trim(), quotedQuantity: (qty || spec.quantity).trim(), quotedUnit: (unit || spec.unit).trim(),
    charges: parseLines(charges).map(l => ({ label: l.text, amount: l.amount ?? "" })), taxBasis, taxPercent: taxBasis === "unspecified" || taxPercent.trim() === "" ? null : Number(taxPercent),
    exclusions: parseLines(exclusions).map(l => ({ text: l.text, allowance: l.amount })), validUntil: validUntil || null, sourceReference: reference });
  return <div className="price-review" aria-label={`Comparison ${comparison.name}`}>
    <h3>{comparison.name}</h3>
    <p>Specification: {spec.description} | {spec.quantity} {spec.unit}</p>
    {result?.rows.map(r => <article key={r.quoteId} className="price-book-card" data-supplier={r.supplier}>
      <h3>{r.supplier}{r.supplier === result.lowestPayable ? " (lowest payable)" : ""}{r.supplier === result.lowestAdjusted ? " (lowest adjusted)" : ""}</h3>
      <p className="price-help">{r.sourceReference}{r.validUntil ? ` | valid until ${r.validUntil}` : ""}</p>
      <dl className="price-facts">
        <div><dt>Lines</dt><dd>{(r.linesMinor / 100).toFixed(2)}</dd></div>
        <div><dt>Charges</dt><dd>{(r.chargesMinor / 100).toFixed(2)}</dd></div>
        <div><dt>Net</dt><dd>{(r.netMinor / 100).toFixed(2)}</dd></div>
        <div><dt>Tax</dt><dd>{(r.taxMinor / 100).toFixed(2)}</dd></div>
        <div><dt>Payable</dt><dd><strong>{r.payable}</strong></dd></div>
        <div><dt>Adjusted payable</dt><dd><strong>{r.adjustedPayable}</strong></dd></div>
      </dl>
      <p>Exclusions: {r.exclusions.length ? r.exclusions.map(e => `${e.text}${e.allowance ? ` (allowance ${e.allowance})` : " (no allowance)"}`).join("; ") : "None stated"}</p>
      {r.notes.map((n, i) => <p key={i} className="price-help">{n}</p>)}
      <button className="pill" disabled={disabled} onClick={() => run(() => removeComparisonQuote(library, comparisonId, r.quoteId), `Quote from ${r.supplier} removed.`)}>Remove {r.supplier}</button>
    </article>)}
    {result && <p role="status">{result.rows.length > 1 ? (result.likeForLike ? "Exclusions match: these quotes are like for like." : "Exclusions differ: these quotes are NOT like for like.") : "Add at least two comparable quotes to compare."}</p>}
    {result?.warnings.map((w, i) => <p key={i} className="price-help">{w}</p>)}
    {result?.notComparable.map((n, i) => <p key={i} role="status" data-not-comparable={n.supplier}><strong>{n.supplier}</strong> is not comparable: {n.reason}</p>)}
    <h3>Add a supplier quote</h3>
    <div className="price-actions">
      <label>Supplier<input aria-label="Quote supplier" value={supplier} maxLength={200} onChange={e => setSupplier(e.target.value)} /></label>
      <label>Currency<input aria-label="Quote currency" value={currency} maxLength={3} onChange={e => setCurrency(e.target.value.toUpperCase())} /></label>
      <label>Rate per {spec.unit}<input aria-label="Quote rate" inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} /></label>
      <label>Quoted quantity (blank = {spec.quantity})<input aria-label="Quoted quantity" inputMode="decimal" value={qty} onChange={e => setQty(e.target.value)} /></label>
      <label>Quoted unit (blank = {spec.unit})<input aria-label="Quoted unit" value={unit} onChange={e => setUnit(e.target.value)} /></label>
    </div>
    <label>Charges, one per line, like Freight = 60.00<textarea aria-label="Quote charges" rows={2} value={charges} onChange={e => setCharges(e.target.value)} /></label>
    <label>Exclusions, one per line; add your allowance like Unloading = 40.00<textarea aria-label="Quote exclusions list" rows={2} value={exclusions} onChange={e => setExclusions(e.target.value)} /></label>
    <div className="price-actions">
      <label>Tax basis<select aria-label="Quote tax basis" value={taxBasis} onChange={e => setTaxBasis(e.target.value as typeof taxBasis)}><option value="exclusive">Tax excluded</option><option value="inclusive">Tax included</option><option value="unspecified">Not stated</option></select></label>
      <label>Tax %<input aria-label="Quote tax percent" inputMode="decimal" value={taxPercent} onChange={e => setTaxPercent(e.target.value)} /></label>
      <label>Valid until<input aria-label="Quote valid until" type="date" value={validUntil} onChange={e => setValidUntil(e.target.value)} /></label>
      <label>Source reference<input aria-label="Quote source reference" value={reference} maxLength={2000} onChange={e => setReference(e.target.value)} /></label>
    </div>
    <div className="price-actions"><button className="pill primary" disabled={disabled || !supplier || !rate || !reference}
      onClick={() => run(() => addComparisonQuote(library, comparisonId, build()), `Quote from ${supplier} added.`, () => { setSupplier(""); setRate(""); setQty(""); setUnit(""); setCharges(""); setExclusions(""); setReference(""); })}>Add supplier quote</button></div>
  </div>;
}
