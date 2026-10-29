import { useMemo, useState } from "react";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";
import { RfqSection } from "./RfqSection.tsx";
import { PurchaseOrderSection } from "./PurchaseOrderSection.tsx";
import "./procurement.css";
import { PROCUREMENT_ATTRIBUTES, PROCUREMENT_ATTRIBUTE_LABELS, alternativeRefusal, type ProcurementAttribute, type ProcurementAttributes } from "./procurement.ts";
import { acceptProductMatch, addRequestedItem, approveAlternative, cleanAttributes, previewProductMatch, removeProductMatch, removeRequestedItem } from "./procurementActions.ts";

type AttributeDraft = Record<ProcurementAttribute, string>;
const emptyDraft = (): AttributeDraft => ({ grade: "", size: "", finish: "" });
const statusLabel = { match: "Matches", differs: "Differs", "not-stated": "Not stated by the supplier", "not-requested": "Not required" } as const;
const describe = (attributes: ProcurementAttributes) => PROCUREMENT_ATTRIBUTES.map(a => `${PROCUREMENT_ATTRIBUTE_LABELS[a]}: ${attributes[a] ?? "not specified"}`).join(" · ");

/** Procurement in the price books: requested items with their grade, size and finish (P-04), and the supplier products matched to them. */
export function ProcurementSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: (next: PriceBookLibrary, message: string) => Promise<boolean> }) {
  const items = library.procurement?.items ?? [], matches = library.procurement?.matches ?? [];
  const [description, setDescription] = useState(""), [quantity, setQuantity] = useState(""), [unit, setUnit] = useState("ea"), [required, setRequired] = useState<AttributeDraft>(emptyDraft);
  const [itemId, setItemId] = useState(""), [rate, setRate] = useState(""), [offered, setOffered] = useState<AttributeDraft>(emptyDraft), [checkedBy, setCheckedBy] = useState("");
  const [checked, setChecked] = useState(false), [error, setError] = useState("");
  const [leadTime, setLeadTime] = useState(""), [reason, setReason] = useState(""), [approvedBy, setApprovedBy] = useState("");
  const resetMatch = () => { setChecked(false); setRate(""); setOffered(emptyDraft()); setLeadTime(""); setReason(""); setApprovedBy(""); };
  const rates = library.books.filter(b => !b.archived).flatMap(book => { const revision = book.revisions.at(-1)!;
    return revision.rows.map(row => ({ value: `${book.id}|${revision.revision}|${row.sourceLine}`, label: `${row.stockCode ? `${row.stockCode} · ` : ""}${row.description} · ${row.unit} (${book.name})` })); });
  const input = useMemo(() => { const [bookId, bookRevision, sourceLine] = rate.split("|");
    return { itemId, bookId, bookRevision: Number(bookRevision), sourceLine: Number(sourceLine), offered: cleanAttributes(offered) }; }, [itemId, rate, offered]);
  const preview = useMemo(() => { if (!checked || !itemId || !rate) return null; try { return { result: previewProductMatch(library, input), error: "" }; } catch (e) { return { result: null, error: priceBookError(e) }; } }, [checked, library, input, itemId, rate]);
  const run = (next: () => PriceBookLibrary, message: string, after?: () => void) => {
    try { void onSave(next(), message).then(ok => { if (ok) { setError(""); after?.(); } }); } catch (e) { setError(priceBookError(e)); }
  };
  const attributeInputs = (prefix: string, value: AttributeDraft, set: (next: AttributeDraft) => void) => <div className="price-fields">{PROCUREMENT_ATTRIBUTES.map(a =>
    <label key={a}>{prefix} {PROCUREMENT_ATTRIBUTE_LABELS[a].toLowerCase()}<input aria-label={`${prefix} ${PROCUREMENT_ATTRIBUTE_LABELS[a].toLowerCase()}`} value={value[a]} maxLength={120} onChange={e => { set({ ...value, [a]: e.target.value }); setChecked(false); }} /></label>)}</div>;
  return <div className="price-review" aria-label="Requested items and product matching">
    <h3>Requested items and product matching</h3>
    <p className="price-help">State the grade, size and finish each item needs. A supplier product is matched only when the supplier states the same values; a different grade, size or finish, or one the supplier does not state, is refused, so nothing is substituted silently. Leave a requirement blank when any value will do.</p>
    <div className="price-fields">
      <label>Requested item<input aria-label="Requested item" value={description} maxLength={300} onChange={e => setDescription(e.target.value)} /></label>
      <label>Quantity<input aria-label="Requested quantity" value={quantity} inputMode="decimal" onChange={e => setQuantity(e.target.value)} /></label>
      <label>Unit<input aria-label="Requested unit" value={unit} maxLength={40} onChange={e => setUnit(e.target.value)} /></label>
    </div>
    {attributeInputs("Required", required, setRequired)}
    <div className="price-actions"><button className="pill" disabled={disabled || !description.trim() || !quantity.trim()} onClick={() => run(() => addRequestedItem(library, { description, quantity, unit, attributes: cleanAttributes(required) }),
      `Requested item ${description.trim()} added.`, () => { setDescription(""); setQuantity(""); setRequired(emptyDraft()); })}>Add requested item</button></div>
    {items.map(item => <article key={item.id} className="price-book-card" data-requested-item={item.description}>
      <h3>{item.description}: {item.quantity} {item.unit}</h3>
      <p className="price-help" data-required={describe(item.attributes)}>Required: {describe(item.attributes)}</p>
      {matches.filter(m => m.itemId === item.id).map(m => { const row = library.books.find(b => b.id === m.bookId)?.revisions.find(r => r.revision === m.bookRevision)?.rows.find(r => r.sourceLine === m.sourceLine);
        return <p key={m.id} data-matched-product={row?.description} data-alternative={m.substitution ? "approved" : undefined}>{m.substitution ? "Approved alternative" : "Matched"}: {row?.description ?? "missing rate"} · checked by {m.matchedBy} · {m.substitution ? <>supplied {describe(m.offered)} · original requirement {describe(m.substitution.original)} · approved by {m.substitution.approvedBy} on {m.substitution.approvedAt.slice(0, 10)} · reason: {m.substitution.reason}</> : describe(m.offered)} · lead time: {m.leadTime ?? "not stated"}
          <button className="pill" disabled={disabled} aria-label={`Remove match ${row?.description ?? m.id}`} onClick={() => run(() => removeProductMatch(library, m.id), "Product match removed.")}>Remove match</button></p>; })}
      <div className="price-actions"><button className="pill" disabled={disabled} aria-label={`Remove requested item ${item.description}`} onClick={() => run(() => removeRequestedItem(library, item.id), `Requested item ${item.description} removed.`)}>Remove item</button></div>
    </article>)}
    {!!items.length && <fieldset><legend>Match a supplier product</legend>
      <div className="price-fields">
        <label>Item to match<select aria-label="Item to match" value={itemId} onChange={e => { setItemId(e.target.value); setChecked(false); }}><option value="">Choose an item</option>{items.map(i => <option key={i.id} value={i.id}>{i.description}</option>)}</select></label>
        <label>Supplier rate<select aria-label="Supplier rate" value={rate} onChange={e => { setRate(e.target.value); setChecked(false); }}><option value="">Choose a rate</option>{rates.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
      </div>
      <p className="price-help">Type what the supplier states about this product, from its description or data sheet. Leave a value blank when the supplier does not state it.</p>
      {attributeInputs("Supplier states", offered, setOffered)}
      <label>Supplier lead time (optional)<input aria-label="Supplier lead time" value={leadTime} maxLength={200} onChange={e => setLeadTime(e.target.value)} /></label>
      <label>Checked by<input aria-label="Checked by" value={checkedBy} maxLength={120} onChange={e => setCheckedBy(e.target.value)} /></label>
      <div className="price-actions"><button className="pill" disabled={!itemId || !rate} onClick={() => setChecked(true)}>Check match</button></div>
      {preview?.error && <p role="alert">{preview.error}</p>}
      {preview?.result && <div data-match-ok={preview.result.ok ? "yes" : "no"}>
        <table className="price-match-table" aria-label="Match check"><thead><tr><th>Requirement</th><th>Required</th><th>Supplier states</th><th>Result</th></tr></thead><tbody>
          {preview.result.attributes.map(a => <tr key={a.attribute} data-attribute={a.attribute} data-status={a.status}><th scope="row">{PROCUREMENT_ATTRIBUTE_LABELS[a.attribute]}</th><td>{a.requested ?? "-"}</td><td>{a.offered ?? "-"}</td><td>{statusLabel[a.status]}</td></tr>)}
          <tr data-attribute="unit" data-status={preview.result.unit.status}><th scope="row">Unit</th><td>{preview.result.unit.requested}</td><td>{preview.result.unit.offered}</td><td>{preview.result.unit.status === "match" ? "Matches" : "Differs"}</td></tr>
        </tbody></table>
        {!preview.result.ok && <p role="alert" data-match-problems>Not a match. {preview.result.problems.join(" ")} Choose a product that meets every requirement{alternativeRefusal(preview.result) ? "." : ", or record a named approval below."}</p>}
        <div className="price-actions"><button className="pill primary" disabled={disabled || !preview.result.ok || !checkedBy.trim()} onClick={() => run(() => acceptProductMatch(library, input, checkedBy, undefined, undefined, leadTime),
          `${preview.result!.rateDescription} matched to ${preview.result!.description}.`, resetMatch)}>Accept match</button></div>
        {!alternativeRefusal(preview.result) && <fieldset aria-label="Approve an alternative"><legend>Approve as an alternative</legend>
          <p className="price-help">Use this product in place of the requirement only with a named approval. The item keeps its original requirement, and this record keeps the requirement, what is supplied, the reason and who approved it.</p>
          <label>Why this alternative is acceptable<textarea aria-label="Alternative reason" value={reason} maxLength={1000} rows={2} onChange={e => setReason(e.target.value)} /></label>
          <label>Approved by<input aria-label="Alternative approved by" value={approvedBy} maxLength={120} onChange={e => setApprovedBy(e.target.value)} /></label>
          <div className="price-actions"><button className="pill" disabled={disabled || !reason.trim() || !approvedBy.trim() || !checkedBy.trim()} onClick={() => run(() => approveAlternative(library, input, { reason, approvedBy }, checkedBy, undefined, undefined, leadTime),
            `${preview.result!.rateDescription} approved as an alternative for ${preview.result!.description}.`, resetMatch)}>Approve alternative</button></div>
        </fieldset>}
      </div>}
    </fieldset>}
    {error && <p role="alert">{error}</p>}
    <RfqSection library={library} disabled={disabled} onSave={onSave} />
    <PurchaseOrderSection library={library} disabled={disabled} onSave={onSave} />
  </div>;
}
