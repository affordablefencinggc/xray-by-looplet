import { priceBookLibrarySchema, type PriceBookLibrary } from "./priceBooks.ts";
import { PROCUREMENT_ATTRIBUTES, PROCUREMENT_ATTRIBUTE_LABELS, alternativeRefusal, checkProductMatch, procurementAttributesSchema, requestedItemSchema, rfqOfferSchema, rfqSchema, type MatchCheck, type Procurement, type ProcurementAttributes, type ProductMatch, type Rfq } from "./procurement.ts";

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

export function removeProductMatch(library: PriceBookLibrary, matchId: string): PriceBookLibrary {
  return withProcurement(library, p => {
    if (!p.matches.some(m => m.id === matchId)) throw Error("That product match no longer exists.");
    return { ...p, matches: p.matches.filter(m => m.id !== matchId) };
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
