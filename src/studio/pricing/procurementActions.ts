import { priceBookLibrarySchema, type PriceBookLibrary } from "./priceBooks.ts";
import { alternativeRefusal, checkProductMatch, procurementAttributesSchema, requestedItemSchema, type MatchCheck, type Procurement, type ProcurementAttributes, type ProductMatch } from "./procurement.ts";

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
