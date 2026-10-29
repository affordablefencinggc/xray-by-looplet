import { useState } from "react";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";
import { PROCUREMENT_ATTRIBUTES, PROCUREMENT_ATTRIBUTE_LABELS, compareRfqOffers, type ProcurementAttribute, type Rfq } from "./procurement.ts";
import { addRfqOffer, cleanAttributes, prepareRfq, removeRfq, removeRfqOffer, rfqText } from "./procurementActions.ts";

const money = (minor: number) => `${Math.floor(minor / 100).toLocaleString("en-AU")}.${String(minor % 100).padStart(2, "0")}`;
const lines = (text: string) => text.split(String.fromCharCode(10)).map(s => s.trim()).filter(Boolean);
const statusLabel = { matched: "Matched", differs: "Differs from the request", "not-quoted": "Not priced" } as const;
type Save = (next: PriceBookLibrary, message: string) => Promise<boolean>;

/** P-11: requests for quotation prepared from the requested items, with each supplier's offer compared over matched scope and exclusions. */
export function RfqSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: Save }) {
  const items = library.procurement?.items ?? [], rfqs = library.procurement?.rfqs ?? [];
  const [reference, setReference] = useState(""), [currency, setCurrency] = useState("AUD"), [taxBasis, setTaxBasis] = useState<"exclusive" | "inclusive">("exclusive");
  const [dueDate, setDueDate] = useState(""), [suppliers, setSuppliers] = useState(""), [chosen, setChosen] = useState<string[]>([]), [preparedBy, setPreparedBy] = useState(""), [error, setError] = useState("");
  const run = (next: () => PriceBookLibrary, message: string, after?: () => void) => {
    try { void onSave(next(), message).then(ok => { if (ok) { setError(""); after?.(); } }); } catch (e) { setError(priceBookError(e)); }
  };
  if (!items.length) return null;
  return <section aria-label="Requests for quotation" className="price-rfqs">
    <h3>Requests for quotation</h3>
    <p className="price-help">Ask several suppliers for the same items. The request keeps a copy of each item as asked. Offers are compared only over lines they price with the requested grade, size and finish, and only offers that cover every line with the same exclusions are compared on price.</p>
    <div className="price-fields">
      <label>RFQ reference<input aria-label="RFQ reference" value={reference} maxLength={60} onChange={e => setReference(e.target.value)} /></label>
      <label>RFQ currency<input aria-label="RFQ currency" value={currency} maxLength={3} onChange={e => setCurrency(e.target.value)} /></label>
      <label>Prices asked<select aria-label="Prices asked" value={taxBasis} onChange={e => setTaxBasis(e.target.value as "exclusive" | "inclusive")}><option value="exclusive">Tax excluded</option><option value="inclusive">Tax included</option></select></label>
      <label>Reply by<input aria-label="Reply by" type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} /></label>
      <label>Prepared by<input aria-label="RFQ prepared by" value={preparedBy} maxLength={120} onChange={e => setPreparedBy(e.target.value)} /></label>
    </div>
    <label>Suppliers to ask (one per line)<textarea aria-label="Suppliers to ask" value={suppliers} rows={3} onChange={e => setSuppliers(e.target.value)} /></label>
    <fieldset><legend>Items to ask for</legend>{items.map(item => <label key={item.id} className="price-keep"><input type="checkbox" aria-label={`Ask for ${item.description}`} checked={chosen.includes(item.id)}
      onChange={e => setChosen(e.target.checked ? [...chosen, item.id] : chosen.filter(id => id !== item.id))} /> {item.description}: {item.quantity} {item.unit}</label>)}</fieldset>
    <div className="price-actions"><button className="pill" disabled={disabled || !reference.trim() || !dueDate || !chosen.length || !lines(suppliers).length || !preparedBy.trim()}
      onClick={() => run(() => prepareRfq(library, { reference, currency, taxBasis, dueDate, suppliers: lines(suppliers), itemIds: chosen, preparedBy }), `${reference.trim()} prepared.`,
        () => { setReference(""); setChosen([]); setSuppliers(""); })}>Prepare RFQ</button></div>
    {error && <p role="alert">{error}</p>}
    {rfqs.map(rfq => <RfqCard key={rfq.id} library={library} rfq={rfq} disabled={disabled} onSave={onSave} />)}
  </section>;
}

function RfqCard({ library, rfq, disabled, onSave }: { library: PriceBookLibrary; rfq: Rfq; disabled: boolean; onSave: Save }) {
  const [supplier, setSupplier] = useState(""), [supplierReference, setSupplierReference] = useState(""), [exclusions, setExclusions] = useState(""), [error, setError] = useState("");
  const [rates, setRates] = useState<Record<string, string>>({}), [states, setStates] = useState<Record<string, Partial<Record<ProcurementAttribute, string>>>>({}), [leads, setLeads] = useState<Record<string, string>>({});
  const comparison = compareRfqOffers(rfq);
  const run = (next: () => PriceBookLibrary, message: string, after?: () => void) => {
    try { void onSave(next(), message).then(ok => { if (ok) { setError(""); after?.(); } }); } catch (e) { setError(priceBookError(e)); }
  };
  const asked = rfq.suppliers.filter(s => !rfq.offers.some(o => o.supplier.toLowerCase() === s.toLowerCase()));
  return <article className="price-book-card" data-rfq={rfq.reference}>
    <h3>{rfq.reference}: {rfq.lines.length} line{rfq.lines.length === 1 ? "" : "s"} · reply by {rfq.dueDate} · {rfq.currency} {rfq.taxBasis === "exclusive" ? "tax excluded" : "tax included"}</h3>
    <details><summary>Request text to send</summary><pre data-rfq-text>{rfqText(rfq)}</pre></details>
    <p className="price-help">Asked: {rfq.suppliers.join(", ")}. Offers entered: {rfq.offers.length}.</p>
    {!!asked.length && <fieldset aria-label={`Enter an offer for ${rfq.reference}`}><legend>Enter an offer</legend>
      <div className="price-fields">
        <label>Offer from<select aria-label="Offer from" value={supplier} onChange={e => setSupplier(e.target.value)}><option value="">Choose a supplier</option>{asked.map(s => <option key={s} value={s}>{s}</option>)}</select></label>
        <label>Supplier quote reference<input aria-label="Supplier quote reference" value={supplierReference} maxLength={200} onChange={e => setSupplierReference(e.target.value)} /></label>
      </div>
      {rfq.lines.map(line => <div key={line.itemId} className="price-fields" data-offer-line={line.description}>
        <label>{line.description} rate per {line.unit} (blank if not priced)<input aria-label={`${line.description} rate`} value={rates[line.itemId] ?? ""} inputMode="decimal" onChange={e => setRates({ ...rates, [line.itemId]: e.target.value })} /></label>
        {PROCUREMENT_ATTRIBUTES.filter(a => line.attributes[a]).map(a => <label key={a}>{line.description}: supplier states {PROCUREMENT_ATTRIBUTE_LABELS[a].toLowerCase()}<input aria-label={`${line.description} supplier states ${PROCUREMENT_ATTRIBUTE_LABELS[a].toLowerCase()}`}
          value={states[line.itemId]?.[a] ?? ""} maxLength={120} onChange={e => setStates({ ...states, [line.itemId]: { ...states[line.itemId], [a]: e.target.value } })} /></label>)}
        <label>{line.description} lead time<input aria-label={`${line.description} lead time`} value={leads[line.itemId] ?? ""} maxLength={200} onChange={e => setLeads({ ...leads, [line.itemId]: e.target.value })} /></label>
      </div>)}
      <label>Exclusions stated by the supplier (one per line)<textarea aria-label="Offer exclusions" value={exclusions} rows={2} onChange={e => setExclusions(e.target.value)} /></label>
      <div className="price-actions"><button className="pill" disabled={disabled || !supplier || !supplierReference.trim()} onClick={() => run(() => addRfqOffer(library, rfq.id, { supplier, supplierReference, exclusions: lines(exclusions),
        lines: rfq.lines.map(l => ({ itemId: l.itemId, rate: rates[l.itemId] ?? "", offered: cleanAttributes(states[l.itemId] ?? {}), leadTime: leads[l.itemId] ?? "" })) }),
        `Offer from ${supplier} entered against ${rfq.reference}.`, () => { setSupplier(""); setSupplierReference(""); setRates({}); setStates({}); setLeads({}); setExclusions(""); })}>Add offer</button></div>
    </fieldset>}
    {!!rfq.offers.length && <div className="price-table-wrap"><table aria-label={`Offer comparison ${rfq.reference}`}><thead><tr><th>Supplier</th><th>Scope</th>{rfq.lines.map(l => <th key={l.itemId}>{l.description}</th>)}<th>Matched total ({rfq.currency})</th><th>Exclusions</th><th><span className="sr-only">Action</span></th></tr></thead>
      <tbody>{comparison.offers.map(o => <tr key={o.offerId} data-offer={o.supplier} data-full-scope={o.fullScope ? "yes" : "no"}><th scope="row">{o.supplier}<small> {o.supplierReference}</small></th><td>{o.matchedLines} of {comparison.lineCount} lines</td>
        {o.lines.map(l => <td key={l.itemId} data-line-status={l.status}>{statusLabel[l.status]}{l.amountMinor !== null && <> · {money(l.amountMinor)}</>}{l.leadTime && <> · {l.leadTime}</>}{l.status === "differs" && <small> {l.problems.join(" ")}</small>}</td>)}
        <td data-matched-total={o.matchedTotalMinor}>{money(o.matchedTotalMinor)}</td><td>{o.exclusions.length ? o.exclusions.join("; ") : "None stated"}</td>
        <td><button className="pill" disabled={disabled} aria-label={`Remove offer from ${o.supplier}`} onClick={() => run(() => removeRfqOffer(library, rfq.id, o.offerId), `Offer from ${o.supplier} removed.`)}>Remove</button></td></tr>)}</tbody></table></div>}
    {!!rfq.offers.length && <p data-rfq-verdict>{comparison.lowest ? `Lowest like-for-like offer: ${comparison.lowest.supplier}, ${rfq.currency} ${money(comparison.lowest.totalMinor)} (compared: ${comparison.likeForLike.join(", ")}).` : "No offers can be compared on price yet."}</p>}
    {comparison.warnings.map(w => <p key={w} className="price-help" data-rfq-warning>{w}</p>)}
    <div className="price-actions"><button className="pill" disabled={disabled} aria-label={`Remove ${rfq.reference}`} onClick={() => run(() => removeRfq(library, rfq.id), `${rfq.reference} removed.`)}>Remove RFQ</button></div>
    {error && <p role="alert">{error}</p>}
  </article>;
}
