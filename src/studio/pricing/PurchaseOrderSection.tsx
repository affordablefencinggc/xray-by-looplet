import { useState } from "react";
import { AcceptedMatchPriceSection } from "../procurement/AcceptedMatchPriceSection.tsx";
import { priceBookError, type PriceBookLibrary } from "./priceBooks.ts";
import { checkProductMatch, committedQuantity, formatMinor, fromMicro, lineAmountMinor, micro, orderTotalMinor, type PurchaseOrder } from "./procurement.ts";
import { approvePurchaseOrder, createPurchaseOrder, issuePurchaseOrder, purchaseOrderText, removePurchaseOrder, setPurchaseOrderQuantities } from "./procurementActions.ts";

const money = (minor: bigint) => formatMinor(minor);
type Save = (next: PriceBookLibrary, message: string) => Promise<boolean>;

/** P-12: purchase orders from a supplier's offer. Only lines that match the request can be ordered, at the offered rate, within what is
 * still to order; an order is issued only after its exact lines are approved, and an issued order is kept as issued. */
export function PurchaseOrderSection({ library, disabled, onSave }: { library: PriceBookLibrary; disabled: boolean; onSave: Save }) {
  const rfqs = library.procurement?.rfqs ?? [], orders = library.procurement?.orders ?? [];
  const [number, setNumber] = useState(""), [source, setSource] = useState(""), [quantities, setQuantities] = useState<Record<string, string>>({}), [createdBy, setCreatedBy] = useState(""), [error, setError] = useState("");
  const run = (next: () => PriceBookLibrary, message: string, after?: () => void) => {
    try { void onSave(next(), message).then(ok => { if (ok) { setError(""); after?.(); } }); } catch (e) { setError(priceBookError(e)); }
  };
  const sources = rfqs.flatMap(rfq => rfq.offers.map(offer => ({ value: `${rfq.id}|${offer.id}`, label: `${rfq.reference} · ${offer.supplier} (${offer.supplierReference})`, rfq, offer })));
  const matchPricing = <AcceptedMatchPriceSection key={library.jobId} library={library} disabled={disabled} onSave={onSave} />;
  if (!sources.length) return matchPricing;
  const chosen = sources.find(s => s.value === source);
  const orderable = chosen ? chosen.rfq.lines.flatMap(line => { const quoted = chosen.offer.lines.find(l => l.itemId === line.itemId);
    return quoted && checkProductMatch(line, quoted.offered, line.unit).ok ? [{ line, quoted, left: micro(line.quantity) - committedQuantity(orders, chosen.rfq.id, line.itemId) }] : []; }) : [];
  return <>{matchPricing}<section aria-label="Purchase orders" className="price-rfqs">
    <h3>Purchase orders</h3>
    <p className="price-help">Order from a supplier's offer. Each line takes the offered rate; only lines whose product meets the request can be ordered, and never more than is still to order. An order is issued only after its exact quantities and rates are approved. Changing a quantity withdraws the approval. An issued order is kept as issued.</p>
    <div className="price-fields">
      <label>Order number<input aria-label="Order number" value={number} maxLength={60} onChange={e => setNumber(e.target.value)} /></label>
      <label>Order from offer<select aria-label="Order from offer" value={source} onChange={e => { setSource(e.target.value); setQuantities({}); }}><option value="">Choose an offer</option>{sources.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}</select></label>
      <label>Order created by<input aria-label="Order created by" value={createdBy} maxLength={120} onChange={e => setCreatedBy(e.target.value)} /></label>
    </div>
    {chosen && (orderable.length ? orderable.map(({ line, quoted, left }) => <label key={line.itemId}>Quantity of {line.description} to order ({line.unit}, at {quoted.rate}; {fromMicro(left < 0n ? 0n : left)} of {line.quantity} still to order)
      <input aria-label={`Order quantity for ${line.description}`} value={quantities[line.itemId] ?? ""} inputMode="decimal" onChange={e => setQuantities({ ...quantities, [line.itemId]: e.target.value })} /></label>)
      : <p className="price-help">This offer has no line that meets the request, so nothing can be ordered from it.</p>)}
    <div className="price-actions"><button className="pill" disabled={disabled || !chosen || !number.trim() || !createdBy.trim() || !Object.values(quantities).some(q => q.trim())}
      onClick={() => run(() => createPurchaseOrder(library, { number, rfqId: chosen!.rfq.id, offerId: chosen!.offer.id, createdBy, lines: orderable.map(o => ({ itemId: o.line.itemId, quantity: quantities[o.line.itemId] ?? "" })) }),
        `Draft order ${number.trim()} created.`, () => { setNumber(""); setQuantities({}); })}>Create draft order</button></div>
    {error && <p role="alert">{error}</p>}
    {orders.map(order => <OrderCard key={order.id} library={library} order={order} currency={rfqs.find(r => r.id === order.rfqId)?.currency ?? ""} disabled={disabled} onSave={onSave} />)}
  </section></>;
}

function OrderCard({ library, order, currency, disabled, onSave }: { library: PriceBookLibrary; order: PurchaseOrder; currency: string; disabled: boolean; onSave: Save }) {
  const [quantities, setQuantities] = useState<Record<string, string>>({}), [approvedBy, setApprovedBy] = useState(""), [issuedBy, setIssuedBy] = useState(""), [error, setError] = useState("");
  const run = (next: () => PriceBookLibrary, message: string, after?: () => void) => {
    try { void onSave(next(), message).then(ok => { if (ok) { setError(""); after?.(); } }); } catch (e) { setError(priceBookError(e)); }
  };
  const status = order.issue ? "issued" : order.approval ? "approved" : "draft";
  return <article className="price-book-card" data-order={order.number} data-order-status={status}>
    <h3>{order.number} to {order.supplier} · {status === "issued" ? "Issued" : status === "approved" ? "Approved, not issued" : "Draft"}</h3>
    <div className="price-table-wrap"><table aria-label={`Lines of ${order.number}`}><thead><tr><th>Item</th><th>Quantity</th><th>Rate</th><th>Amount ({currency})</th></tr></thead>
      <tbody>{order.lines.map(l => <tr key={l.itemId} data-order-line={l.description}><td>{l.description}</td><td>{l.quantity} {l.unit}</td><td>{l.rate}</td><td>{money(lineAmountMinor(l.rate, l.quantity))}</td></tr>)}</tbody>
      <tfoot><tr><th scope="row" colSpan={3}>Total</th><td data-order-total={String(orderTotalMinor(order))}>{money(orderTotalMinor(order))}</td></tr></tfoot></table></div>
    {order.approval && <p className="price-help" data-order-approval>Approved by {order.approval.approvedBy} on {order.approval.approvedAt.slice(0, 10)} for exactly these quantities and rates.</p>}
    {order.issue ? <><p data-order-issued>Issued by {order.issue.issuedBy} on {order.issue.issuedAt.slice(0, 10)}. This order is kept as issued.</p>
      <details><summary>Order text</summary><pre>{purchaseOrderText(order, currency)}</pre></details></> : <>
      <fieldset aria-label={`Change quantities of ${order.number}`}><legend>Change quantities</legend>
        {order.lines.map(l => <label key={l.itemId}>New quantity of {l.description} ({l.unit})<input aria-label={`New quantity for ${l.description}`} value={quantities[l.itemId] ?? ""} inputMode="decimal" placeholder={l.quantity} onChange={e => setQuantities({ ...quantities, [l.itemId]: e.target.value })} /></label>)}
        <div className="price-actions"><button className="pill" disabled={disabled || !Object.values(quantities).some(q => q.trim())} onClick={() => run(() => setPurchaseOrderQuantities(library, order.id, Object.fromEntries(Object.entries(quantities).filter(([, q]) => q.trim()))),
          order.approval ? `${order.number} changed. Its approval is withdrawn; approve it again before issuing.` : `${order.number} changed.`, () => setQuantities({}))}>Save quantities</button></div>
      </fieldset>
      {!order.approval && <div className="price-fields"><label>Approved by<input aria-label={`${order.number} approved by`} value={approvedBy} maxLength={120} onChange={e => setApprovedBy(e.target.value)} /></label>
        <div className="price-actions"><button className="pill" disabled={disabled || !approvedBy.trim()} onClick={() => run(() => approvePurchaseOrder(library, order.id, approvedBy), `${order.number} approved.`, () => setApprovedBy(""))}>Approve order</button></div></div>}
      <div className="price-fields"><label>Issued by<input aria-label={`${order.number} issued by`} value={issuedBy} maxLength={120} onChange={e => setIssuedBy(e.target.value)} /></label>
        <div className="price-actions"><button className="pill primary" disabled={disabled || !order.approval || !issuedBy.trim()} onClick={() => run(() => issuePurchaseOrder(library, order.id, issuedBy), `${order.number} issued.`, () => setIssuedBy(""))}>Issue order</button></div></div>
      {!order.approval && <p className="price-help" data-order-needs-approval>Approve this order before issuing it. Only approved quantities and rates are issued.</p>}
      <div className="price-actions"><button className="pill" disabled={disabled} aria-label={`Remove ${order.number}`} onClick={() => run(() => removePurchaseOrder(library, order.id), `${order.number} removed.`)}>Remove order</button></div>
    </>}
    {error && <p role="alert">{error}</p>}
  </article>;
}
