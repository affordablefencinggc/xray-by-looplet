import { priceBookLibrarySchema, type PriceBookLibrary } from "./priceBooks.ts";
import { PROCUREMENT_ATTRIBUTES, PROCUREMENT_ATTRIBUTE_LABELS, alternativeRefusal, checkProductMatch, formatMinor, lineAmountMinor, orderLineProblems, orderTotalMinor, procurementAttributesSchema, purchaseOrderSchema, requestedItemSchema, rfqOfferSchema, rfqSchema, sameOrderLines, type MatchCheck, type Procurement, type ProcurementAttributes, type ProductMatch, type PurchaseOrder, type Rfq } from "./procurement.ts";

/** Changes to the procurement records. Each one is a new library revision; the library schema re-checks every match. */
const empty = (): Procurement => ({ items: [], matches: [] });
function withProcurement(library: PriceBookLibrary, change: (current: Procurement) => Procurement): PriceBookLibrary {
  const current = priceBookLibrarySchema.parse(library);
  return priceBookLibrarySchema.parse({ ...current, revision: current.revision + 1, procurement: change(current.procurement ?? empty()) });
}
/** Blank attribute text means "not required" for a requested item and "not stated" for a supplier product. */
export function cleanAttributes(raw: Partial<Record<keyof ProcurementAttributes, string>>): ProcurementAttributes {
  return procurementAttributesSchema.parse(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v?.trim() || undefined]).filter(([, v]) => v !== undefined)));
}

export function addRequestedItem(library: PriceBookLibrary, input: { description: string; quantity: string; unit: string; attributes: ProcurementAttributes }, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const item = requestedItemSchema.parse({ id: makeId(), description: input.description, quantity: input.quantity.trim(), unit: input.unit, attributes: input.attributes, createdAt: now });
  return withProcurement(library, p => {
    if (p.items.some(i => i.description.toLowerCase() === item.description.toLowerCase())) throw Error(`A requested item named ${item.description} already exists.`);
    return { ...p, items: [...p.items, item] };
  });
}

export function removeRequestedItem(library: PriceBookLibrary, itemId: string): PriceBookLibrary {
  return withProcurement(library, p => {
    if (!p.items.some(i => i.id === itemId)) throw Error("That requested item no longer exists.");
    if (p.matches.some(m => m.itemId === itemId)) throw Error("Remove this item's matched products first.");
    return { ...p, items: p.items.filter(i => i.id !== itemId) };
  });
}

export type MatchInput = { itemId: string; bookId: string; bookRevision: number; sourceLine: number; offered: ProcurementAttributes };
/** The check the estimator sees before accepting: per requested attribute, and the unit. */
export function previewProductMatch(library: PriceBookLibrary, input: MatchInput): MatchCheck & { description: string; rateDescription: string } {
  const item = library.procurement?.items.find(i => i.id === input.itemId);
  if (!item) throw Error("Choose a requested item.");
  const row = library.books.find(b => b.id === input.bookId)?.revisions.find(r => r.revision === input.bookRevision)?.rows.find(r => r.sourceLine === input.sourceLine);
  if (!row) throw Error("Choose an existing supplier rate.");
  return { ...checkProductMatch(item, procurementAttributesSchema.parse(input.offered), row.unit), description: item.description, rateDescription: row.description };
}

export function acceptProductMatch(library: PriceBookLibrary, input: MatchInput, matchedBy: string, makeId = () => crypto.randomUUID(), now = new Date().toISOString(), leadTime = ""): PriceBookLibrary {
  const check = previewProductMatch(library, input);
  if (!check.ok) throw Error(`${check.rateDescription} cannot be matched to ${check.description}. ${check.problems.join(" ")}`);
  return addMatch(library, input, matchedBy, makeId, now, leadTime);
}

/** P-13: record a product that does not meet the item as an approved alternative. The reason and the approver are required;
 * the item's requirements are copied into the record as they stand, and the item itself is not changed. */
export function approveAlternative(library: PriceBookLibrary, input: MatchInput, decision: { reason: string; approvedBy: string }, matchedBy: string, makeId = () => crypto.randomUUID(), now = new Date().toISOString(), leadTime = ""): PriceBookLibrary {
  const check = previewProductMatch(library, input);
  const refusal = alternativeRefusal(check);
  if (refusal) throw Error(`${check.rateDescription} cannot be recorded as an alternative for ${check.description}. ${refusal}`);
  if (!decision.reason.trim()) throw Error("Enter why this alternative is acceptable.");
  if (!decision.approvedBy.trim()) throw Error("Enter who approved this alternative.");
  const item = library.procurement!.items.find(i => i.id === input.itemId)!;
  return addMatch(library, input, matchedBy, makeId, now, leadTime, { original: item.attributes, reason: decision.reason.trim(), approvedBy: decision.approvedBy.trim(), approvedAt: now });
}

function addMatch(library: PriceBookLibrary, input: MatchInput, matchedBy: string, makeId: () => string, now: string, leadTime: string, substitution?: ProductMatch["substitution"]): PriceBookLibrary {
  if (!matchedBy.trim()) throw Error("Enter who checked this match.");
  return withProcurement(library, p => {
    if (p.matches.some(m => m.itemId === input.itemId && m.bookId === input.bookId && m.bookRevision === input.bookRevision && m.sourceLine === input.sourceLine))
      throw Error("That supplier rate is already matched to this item.");
    return { ...p, matches: [...p.matches, { id: makeId(), ...input, offered: procurementAttributesSchema.parse(input.offered), matchedAt: now, matchedBy: matchedBy.trim(),
      ...(leadTime.trim() ? { leadTime: leadTime.trim() } : {}), ...(substitution ? { substitution } : {}) }] };
  });
}

/** P-13: record a rejected alternative without matching it to the item, keeping the original requirement and decision. */
export function rejectAlternative(library: PriceBookLibrary, input: MatchInput, decision: { reason: string; decidedBy: string }, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const check = previewProductMatch(library, input);
  const refusal = alternativeRefusal(check);
  if (refusal) throw Error(`${check.rateDescription} cannot be recorded as a rejected alternative for ${check.description}. ${refusal}`);
  if (!decision.reason.trim()) throw Error("Enter why this alternative was rejected.");
  if (!decision.decidedBy.trim()) throw Error("Enter who rejected this alternative.");
  const item = library.procurement!.items.find(i => i.id === input.itemId)!;
  return withProcurement(library, p => ({
    ...p,
    alternativeDecisions: [
      ...(p.alternativeDecisions ?? []),
      {
        id: makeId(), itemId: input.itemId, bookId: input.bookId, bookRevision: input.bookRevision, sourceLine: input.sourceLine,
        outcome: "rejected" as const, original: item.attributes, offered: procurementAttributesSchema.parse(input.offered),
        reason: decision.reason.trim(), decidedBy: decision.decidedBy.trim(), decidedAt: now,
      },
    ],
  }));
}

export function removeProductMatch(library: PriceBookLibrary, matchId: string, removal?: { reason: string; removedBy: string }, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  return withProcurement(library, p => {
    const existing = p.matches.find(m => m.id === matchId);
    if (!existing) throw Error("That product match no longer exists.");
    const usedInOrder = (p.orders ?? []).some(o => o.lines.some(l => l.substitution?.matchId === matchId));
    if (usedInOrder) throw Error("This approved alternative is referenced by a purchase order and cannot be removed.");
    const nextDecisions = existing.substitution && removal
      ? [
          ...(p.alternativeDecisions ?? []),
          {
            id: makeId(), itemId: existing.itemId, bookId: existing.bookId, bookRevision: existing.bookRevision, sourceLine: existing.sourceLine,
            outcome: "removed" as const, original: existing.substitution.original, offered: existing.offered,
            reason: removal.reason.trim(), decidedBy: removal.removedBy.trim(), decidedAt: now, matchId: existing.id,
          },
        ]
      : p.alternativeDecisions;
    return { ...p, matches: p.matches.filter(m => m.id !== matchId), ...(nextDecisions ? { alternativeDecisions: nextDecisions } : {}) };
  });
}

/** P-11: prepare a request for quotation from chosen requested items. The lines are copied from the items as they stand now. */
export function prepareRfq(library: PriceBookLibrary, input: { reference: string; currency: string; taxBasis: "exclusive" | "inclusive"; dueDate: string; suppliers: string[]; itemIds: string[]; preparedBy: string },
  makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const items = library.procurement?.items ?? [];
  if (!input.itemIds.length) throw Error("Choose at least one requested item for this request for quotation.");
  const lines = input.itemIds.map(id => { const item = items.find(i => i.id === id); if (!item) throw Error("A chosen item no longer exists.");
    return { itemId: item.id, description: item.description, quantity: item.quantity, unit: item.unit, attributes: item.attributes }; });
  if (input.dueDate < now.slice(0, 10)) throw Error("The reply date is already past.");
  const rfq = rfqSchema.parse({ id: makeId(), reference: input.reference, currency: input.currency.trim().toUpperCase(), taxBasis: input.taxBasis, dueDate: input.dueDate,
    suppliers: input.suppliers.map(s => s.trim()).filter(Boolean), lines, preparedAt: now, preparedBy: input.preparedBy, offers: [] });
  return withProcurement(library, p => ({ ...p, rfqs: [...(p.rfqs ?? []), rfq] }));
}

export function removeRfq(library: PriceBookLibrary, rfqId: string): PriceBookLibrary {
  return withProcurement(library, p => {
    if (!(p.rfqs ?? []).some(r => r.id === rfqId)) throw Error("That request for quotation no longer exists.");
    return { ...p, rfqs: (p.rfqs ?? []).filter(r => r.id !== rfqId) };
  });
}

export type OfferInput = { supplier: string; supplierReference: string; lines: { itemId: string; rate: string; offered: ProcurementAttributes; leadTime?: string }[]; exclusions: string[] };
/** P-11: enter one supplier's offer against an RFQ. Lines left without a rate are not priced (a scope gap), never zero. */
export function addRfqOffer(library: PriceBookLibrary, rfqId: string, input: OfferInput, makeId = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const offer = rfqOfferSchema.parse({ id: makeId(), supplier: input.supplier, supplierReference: input.supplierReference, receivedAt: now,
    lines: input.lines.filter(l => l.rate.trim()).map(l => ({ itemId: l.itemId, rate: l.rate.trim(), offered: procurementAttributesSchema.parse(l.offered), ...(l.leadTime?.trim() ? { leadTime: l.leadTime.trim() } : {}) })),
    exclusions: input.exclusions.map(e => e.trim()).filter(Boolean) });
  return withProcurement(library, p => {
    const rfq = (p.rfqs ?? []).find(r => r.id === rfqId);
    if (!rfq) throw Error("That request for quotation no longer exists.");
    if (!rfq.suppliers.some(s => s.toLowerCase() === offer.supplier.toLowerCase())) throw Error(`${offer.supplier} was not asked in ${rfq.reference}.`);
    if (rfq.offers.some(o => o.supplier.toLowerCase() === offer.supplier.toLowerCase())) throw Error(`${rfq.reference} already holds an offer from ${offer.supplier}. Remove it before entering a revised one.`);
    return { ...p, rfqs: (p.rfqs ?? []).map(r => r.id === rfqId ? { ...r, offers: [...r.offers, offer] } : r) };
  });
}

export function removeRfqOffer(library: PriceBookLibrary, rfqId: string, offerId: string): PriceBookLibrary {
  return withProcurement(library, p => {
    const rfq = (p.rfqs ?? []).find(r => r.id === rfqId);
    if (!rfq?.offers.some(o => o.id === offerId)) throw Error("That offer no longer exists.");
    return { ...p, rfqs: (p.rfqs ?? []).map(r => r.id === rfqId ? { ...r, offers: r.offers.filter(o => o.id !== offerId) } : r) };
  });
}

/** P-11: the request as plain text, ready to send to each supplier. */
export function rfqText(rfq: Rfq): string {
  const nl = String.fromCharCode(10);
  return [`Request for quotation ${rfq.reference}`, `Prepared by ${rfq.preparedBy} on ${rfq.preparedAt.slice(0, 10)}. Reply by ${rfq.dueDate}.`,
    `Prices in ${rfq.currency}, tax ${rfq.taxBasis === "exclusive" ? "excluded" : "included"}, per the unit shown. Please state the grade, size and finish of each product offered, its lead time, and any exclusions.`, "",
    ...rfq.lines.map((l, i) => `${i + 1}. ${l.description}: ${l.quantity} ${l.unit}. ${PROCUREMENT_ATTRIBUTES.filter(a => l.attributes[a]).map(a => `${PROCUREMENT_ATTRIBUTE_LABELS[a]} ${l.attributes[a]}`).join(", ") || "No grade, size or finish specified"}.`),
  ].join(nl);
}

/** P-12 / P-13: a draft purchase order from one offer. Each line takes the offer's rate and the RFQ's description and unit;
 * an approved alternative can be carried explicitly via substitutionMatchId while preserving the original specification and decision. */
export function createPurchaseOrder(library: PriceBookLibrary, input: { number: string; rfqId: string; offerId: string; lines: { itemId: string; quantity: string; substitutionMatchId?: string }[]; createdBy: string },
  makeId: () => string = () => crypto.randomUUID(), now = new Date().toISOString()): PriceBookLibrary {
  const rfq = library.procurement?.rfqs?.find(r => r.id === input.rfqId), offer = rfq?.offers.find(o => o.id === input.offerId);
  if (!rfq || !offer) throw Error("Choose an offer to order from.");
  const chosen = input.lines.filter(l => l.quantity.trim());
  if (!chosen.length) throw Error("Enter a quantity for at least one line.");
  const matches = library.procurement?.matches ?? [];
  const lines = chosen.map(l => {
    const asked = rfq.lines.find(a => a.itemId === l.itemId), quoted = offer.lines.find(q => q.itemId === l.itemId);
    if (!asked || !quoted) throw Error("That line was not priced in this offer.");
    let substitution: PurchaseOrder["lines"][number]["substitution"];
    if (l.substitutionMatchId) {
      const approved = matches.find(m => m.id === l.substitutionMatchId && m.itemId === asked.itemId && m.substitution);
      if (!approved?.substitution) throw Error("Choose an existing approved alternative for this item.");
      substitution = {
        matchId: approved.id,
        original: approved.substitution.original,
        offered: approved.offered,
        reason: approved.substitution.reason,
        approvedBy: approved.substitution.approvedBy,
        approvedAt: approved.substitution.approvedAt,
      };
    }
    return { itemId: asked.itemId, description: asked.description, quantity: l.quantity.trim(), unit: asked.unit, rate: quoted.rate, ...(substitution ? { substitution } : {}) };
  });
  const order = purchaseOrderSchema.parse({ id: makeId(), number: input.number, rfqId: rfq.id, offerId: offer.id, supplier: offer.supplier, lines, createdAt: now, createdBy: input.createdBy });
  const problems = orderLineProblems(order, library.procurement?.rfqs ?? [], library.procurement?.orders ?? [], true, matches);
  if (problems.length) throw Error(problems.join(" "));
  return withProcurement(library, p => ({ ...p, orders: [...(p.orders ?? []), order] }));
}

const findOrder = (p: Procurement, orderId: string) => { const order = (p.orders ?? []).find(o => o.id === orderId); if (!order) throw Error("That purchase order no longer exists."); return order; };
const replaceOrder = (p: Procurement, order: PurchaseOrder): Procurement => ({ ...p, orders: (p.orders ?? []).map(o => o.id === order.id ? order : o) });

/** P-12: change the quantities of a draft. Any approval is withdrawn, because it no longer covers the lines. */
export function setPurchaseOrderQuantities(library: PriceBookLibrary, orderId: string, quantities: Record<string, string>): PriceBookLibrary {
  return withProcurement(library, p => {
    const order = findOrder(p, orderId);
    if (order.issue) throw Error(`${order.number} is issued and cannot be changed.`);
    const lines = order.lines.map(l => ({ ...l, quantity: (quantities[l.itemId] ?? l.quantity).trim() }));
    const { approval: _approval, ...rest } = order;
    const next = purchaseOrderSchema.parse({ ...rest, lines });
    const problems = orderLineProblems(next, p.rfqs ?? [], p.orders ?? [], true, p.matches);
    if (problems.length) throw Error(problems.join(" "));
    return replaceOrder(p, next);
  });
}

/** P-12: approve the order's current lines, exactly as they stand. */
export function approvePurchaseOrder(library: PriceBookLibrary, orderId: string, approvedBy: string, now = new Date().toISOString()): PriceBookLibrary {
  if (!approvedBy.trim()) throw Error("Enter who approved this order.");
  return withProcurement(library, p => {
    const order = findOrder(p, orderId);
    if (order.issue) throw Error(`${order.number} is already issued.`);
    if (order.approval) throw Error(`${order.number} is already approved.`);
    const problems = orderLineProblems(order, p.rfqs ?? [], p.orders ?? [], true, p.matches);
    if (problems.length) throw Error(problems.join(" "));
    return replaceOrder(p, { ...order, approval: { approvedBy: approvedBy.trim(), approvedAt: now, lines: order.lines } });
  });
}

/** P-12: issue an approved order. After this it never changes. */
export function issuePurchaseOrder(library: PriceBookLibrary, orderId: string, issuedBy: string, now = new Date().toISOString()): PriceBookLibrary {
  if (!issuedBy.trim()) throw Error("Enter who issued this order.");
  return withProcurement(library, p => {
    const order = findOrder(p, orderId);
    if (order.issue) throw Error(`${order.number} is already issued.`);
    if (!order.approval || !sameOrderLines(order.approval.lines, order.lines)) throw Error(`Approve ${order.number} before issuing it. Only approved quantities and rates are issued.`);
    return replaceOrder(p, { ...order, issue: { issuedBy: issuedBy.trim(), issuedAt: now } });
  });
}

export function removePurchaseOrder(library: PriceBookLibrary, orderId: string): PriceBookLibrary {
  return withProcurement(library, p => {
    const order = findOrder(p, orderId);
    if (order.issue) throw Error(`${order.number} is issued and is kept as issued.`);
    return { ...p, orders: (p.orders ?? []).filter(o => o.id !== orderId) };
  });
}

/** P-12: the issued order as plain text. */
export function purchaseOrderText(order: PurchaseOrder, currency: string): string {
  const nl = String.fromCharCode(10), money = (minor: bigint) => formatMinor(minor, false);
  return [`Purchase order ${order.number} to ${order.supplier}`, order.issue ? `Issued by ${order.issue.issuedBy} on ${order.issue.issuedAt.slice(0, 10)}; approved by ${order.approval!.approvedBy}.` : "Draft: not issued.", "",
    ...order.lines.map((l, i) => {
      const base = `${i + 1}. ${l.description}: ${l.quantity} ${l.unit} at ${l.rate} = ${currency} ${money(lineAmountMinor(l.rate, l.quantity))}`;
      if (!l.substitution) return base;
      const attrs = (a: ProcurementAttributes) => PROCUREMENT_ATTRIBUTES.filter(k => a[k]).map(k => `${PROCUREMENT_ATTRIBUTE_LABELS[k]} ${a[k]}`).join(", ") || "none stated";
      return `${base} [Approved alternative by ${l.substitution.approvedBy}: requested ${attrs(l.substitution.original)}; supplied ${attrs(l.substitution.offered)}; reason: ${l.substitution.reason}]`;
    }),
    `Total ${currency} ${money(orderTotalMinor(order))}`].join(nl);
}
