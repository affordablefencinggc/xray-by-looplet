import { z } from "zod";

/**
 * Procurement records kept inside the project price-book library (no new storage key).
 * P-04: a requested item states the grade, size and finish it needs; a supplier product is matched to it only when every
 * stated requirement is met in the supplier's own description of the product. A different value, or a requirement the
 * supplier does not state, is refused: nothing is substituted silently.
 * This file holds the schema and the pure checks only; changes to the library are in procurementActions.ts.
 */
export const PROCUREMENT_ATTRIBUTES = ["grade", "size", "finish"] as const;
export type ProcurementAttribute = (typeof PROCUREMENT_ATTRIBUTES)[number];
export const PROCUREMENT_ATTRIBUTE_LABELS: Record<ProcurementAttribute, string> = { grade: "Grade", size: "Size", finish: "Finish" };
const attributeText = z.string().trim().min(1).max(120);
export const procurementAttributesSchema = z.object({ grade: attributeText.optional(), size: attributeText.optional(), finish: attributeText.optional() }).strict();
export type ProcurementAttributes = z.infer<typeof procurementAttributesSchema>;
const quantity = z.string().regex(/^\d{1,10}(?:\.\d{1,6})?$/, "Enter a quantity with up to 6 decimal places.").refine(v => Number(v) > 0, "Enter a quantity above zero.");
export const requestedItemSchema = z.object({
  id: z.string().uuid(), description: z.string().trim().min(1).max(300), quantity, unit: z.string().trim().min(1).max(40),
  attributes: procurementAttributesSchema, createdAt: z.string().datetime(),
}).strict();
export type RequestedItem = z.infer<typeof requestedItemSchema>;
export const productMatchSchema = z.object({
  id: z.string().uuid(), itemId: z.string().uuid(),
  bookId: z.string().uuid(), bookRevision: z.number().int().positive(), sourceLine: z.number().int().positive(),
  /** What the supplier states about the product, typed from their description or data sheet. */
  offered: procurementAttributesSchema,
  matchedAt: z.string().datetime(), matchedBy: z.string().trim().min(1).max(120),
  /** P-13: the supplier's lead time in their own words. Absent means not stated. */
  leadTime: z.string().trim().min(1).max(200).optional(),
  /** P-13: present only on an approved alternative. It keeps the item's original requirements as they were when the
   * alternative was approved, the reason and who approved it; the item's own requirements are never changed. */
  substitution: z.object({ original: procurementAttributesSchema, reason: z.string().trim().min(1).max(1000),
    approvedBy: z.string().trim().min(1).max(120), approvedAt: z.string().datetime() }).strict().optional(),
}).strict();
export type ProductMatch = z.infer<typeof productMatchSchema>;
/** P-11: a request for quotation. Its lines are a frozen copy of the requested items when it was prepared, so later changes to the
 * items never change what was asked. Offers are entered per line in the RFQ's own unit and currency. */
const rate = z.string().regex(/^\d{1,9}(?:\.\d{1,6})?$/, "Enter a rate with up to 6 decimal places, no currency symbol.");
export const rfqLineSchema = z.object({ itemId: z.string().uuid(), description: z.string().trim().min(1).max(300), quantity, unit: z.string().trim().min(1).max(40), attributes: procurementAttributesSchema }).strict();
export const rfqOfferLineSchema = z.object({ itemId: z.string().uuid(), rate, offered: procurementAttributesSchema, leadTime: z.string().trim().min(1).max(200).optional() }).strict();
export const rfqOfferSchema = z.object({
  id: z.string().uuid(), supplier: z.string().trim().min(1).max(200), supplierReference: z.string().trim().min(1).max(200), receivedAt: z.string().datetime(),
  lines: z.array(rfqOfferLineSchema).max(500), exclusions: z.array(z.string().trim().min(1).max(300)).max(50),
}).strict();
export const rfqSchema = z.object({
  id: z.string().uuid(), reference: z.string().trim().min(1).max(60), currency: z.string().regex(/^[A-Z]{3}$/), taxBasis: z.enum(["exclusive", "inclusive"]),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), suppliers: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
  lines: z.array(rfqLineSchema).min(1).max(500), preparedAt: z.string().datetime(), preparedBy: z.string().trim().min(1).max(120),
  offers: z.array(rfqOfferSchema).max(20),
}).strict();
export type Rfq = z.infer<typeof rfqSchema>;
export type RfqOffer = z.infer<typeof rfqOfferSchema>;
export const procurementSchema = z.object({
  items: z.array(requestedItemSchema).max(500),
  matches: z.array(productMatchSchema).max(2000),
  rfqs: z.array(rfqSchema).max(100).optional(),
}).strict();
export type Procurement = z.infer<typeof procurementSchema>;

export type AttributeCheck = { attribute: ProcurementAttribute; requested: string | null; offered: string | null; status: "match" | "differs" | "not-stated" | "not-requested" };
export type MatchCheck = { attributes: AttributeCheck[]; unit: { requested: string; offered: string; status: "match" | "differs" }; ok: boolean; problems: string[] };

/** Values are compared ignoring case and repeated spaces only. "C450" and "c450" match; "C450" and "C450L0" do not. */
const normal = (value: string) => value.trim().replace(/ +/g, " ").toLowerCase();
const normalUnit = (value: string) => normal(value).replace("m²", "m2").replace("m³", "m3");

export function checkProductMatch(item: Pick<RequestedItem, "attributes" | "unit" | "description">, offered: ProcurementAttributes, rateUnit: string): MatchCheck {
  const attributes = PROCUREMENT_ATTRIBUTES.map((attribute): AttributeCheck => {
    const requested = item.attributes[attribute] ?? null, stated = offered[attribute] ?? null;
    const status = requested === null ? "not-requested" : stated === null ? "not-stated" : normal(requested) === normal(stated) ? "match" : "differs";
    return { attribute, requested, offered: stated, status };
  });
  const unit = { requested: item.unit, offered: rateUnit, status: normalUnit(item.unit) === normalUnit(rateUnit) ? "match" as const : "differs" as const };
  const problems = [
    ...attributes.filter(a => a.status === "differs").map(a => `${PROCUREMENT_ATTRIBUTE_LABELS[a.attribute]} differs: requested ${a.requested}, offered ${a.offered}.`),
    ...attributes.filter(a => a.status === "not-stated").map(a => `${PROCUREMENT_ATTRIBUTE_LABELS[a.attribute]} ${a.requested} is required but the supplier does not state it.`),
    ...(unit.status === "differs" ? [`Unit differs: requested ${unit.requested}, the rate is per ${unit.offered}.`] : []),
  ];
  return { attributes, unit, ok: problems.length === 0, problems };
}

/** P-11: the shape rules of one RFQ and its offers. */
export function rfqIssues(rfq: Rfq): string[] {
  const issues: string[] = [], lineIds = new Set(rfq.lines.map(l => l.itemId));
  if (lineIds.size !== rfq.lines.length) issues.push(`${rfq.reference} lists an item twice.`);
  const suppliers = rfq.suppliers.map(s => s.toLowerCase());
  if (new Set(suppliers).size !== suppliers.length) issues.push(`${rfq.reference} names a supplier twice.`);
  if (new Set(rfq.offers.map(o => o.supplier.toLowerCase())).size !== rfq.offers.length) issues.push(`${rfq.reference} holds two offers from one supplier. Remove the old offer before entering a revised one.`);
  for (const offer of rfq.offers) {
    if (!suppliers.includes(offer.supplier.toLowerCase())) issues.push(`${offer.supplier} was not asked in ${rfq.reference}.`);
    const ids = offer.lines.map(l => l.itemId);
    if (new Set(ids).size !== ids.length) issues.push(`The offer from ${offer.supplier} prices an item twice.`);
    if (ids.some(id => !lineIds.has(id))) issues.push(`The offer from ${offer.supplier} prices an item that ${rfq.reference} did not ask for.`);
  }
  return issues;
}

export type RfqLineResult = { itemId: string; description: string; status: "matched" | "differs" | "not-quoted"; amountMinor: number | null; problems: string[]; leadTime: string | null };
export type RfqOfferResult = { offerId: string; supplier: string; supplierReference: string; lines: RfqLineResult[]; matchedLines: number; fullScope: boolean;
  matchedTotalMinor: number; exclusions: string[] };
export type RfqComparison = { reference: string; currency: string; taxBasis: string; lineCount: number; offers: RfqOfferResult[];
  /** Full-scope offers, all lines matched, with the same exclusions: the only ones compared on price. */
  likeForLike: string[]; lowest: { supplier: string; totalMinor: number } | null; warnings: string[] };

/** Rate times quantity, both exact decimals, rounded half up to cents with integer arithmetic. */
export function lineAmountMinor(rateText: string, quantityText: string): number {
  const scaled = (value: string) => { const [whole, fraction = ""] = value.split("."); return BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, "0")); };
  const product = scaled(rateText) * scaled(quantityText), divisor = 10n ** 10n;
  return Number((product + divisor / 2n) / divisor);
}

/** P-11: offers compared over the RFQ's own lines. A line an offer does not price is a scope gap; a line whose product differs in
 * grade, size or finish is not matched scope. Only full-scope offers with identical exclusions are compared on price. */
export function compareRfqOffers(rfq: Rfq): RfqComparison {
  const exclusionKey = (offer: RfqOffer) => JSON.stringify([...new Set(offer.exclusions.map(normal))].sort());
  const offers = rfq.offers.map((offer): RfqOfferResult => {
    const lines = rfq.lines.map((line): RfqLineResult => {
      const quoted = offer.lines.find(l => l.itemId === line.itemId);
      if (!quoted) return { itemId: line.itemId, description: line.description, status: "not-quoted", amountMinor: null, problems: ["Not priced in this offer."], leadTime: null };
      const check = checkProductMatch(line, quoted.offered, line.unit);
      return { itemId: line.itemId, description: line.description, status: check.ok ? "matched" : "differs", amountMinor: lineAmountMinor(quoted.rate, line.quantity), problems: check.problems, leadTime: quoted.leadTime ?? null };
    });
    const matched = lines.filter(l => l.status === "matched");
    return { offerId: offer.id, supplier: offer.supplier, supplierReference: offer.supplierReference, lines, matchedLines: matched.length, fullScope: matched.length === rfq.lines.length,
      matchedTotalMinor: matched.reduce((sum, l) => sum + (l.amountMinor ?? 0), 0), exclusions: offer.exclusions };
  });
  const full = rfq.offers.filter((_, i) => offers[i].fullScope);
  const groups = new Map<string, string[]>();
  for (const offer of full) groups.set(exclusionKey(offer), [...(groups.get(exclusionKey(offer)) ?? []), offer.supplier]);
  const warnings = [
    ...offers.filter(o => !o.fullScope).map(o => `${o.supplier} covers ${o.matchedLines} of ${rfq.lines.length} lines as asked, so it is not compared on price.`),
    ...(groups.size > 1 ? ["Full-scope offers state different exclusions, so they are not like for like. Price is compared only within one set of exclusions."] : []),
  ];
  const likeForLike = groups.size === 1 ? [...groups.values()][0] : [];
  const candidates = offers.filter(o => likeForLike.includes(o.supplier));
  const lowest = likeForLike.length ? candidates.reduce((a, b) => b.matchedTotalMinor < a.matchedTotalMinor ? b : a) : null;
  return { reference: rfq.reference, currency: rfq.currency, taxBasis: rfq.taxBasis, lineCount: rfq.lines.length, offers, likeForLike,
    lowest: lowest ? { supplier: lowest.supplier, totalMinor: lowest.matchedTotalMinor } : null, warnings };
}

const sortedAttributes =(attributes: ProcurementAttributes) => PROCUREMENT_ATTRIBUTES.map(a => [a, attributes[a] ?? null]);
/** P-13: why a product cannot be recorded as an approved alternative, or null when it can. An alternative is for a product that
 * differs in grade, size or finish (or leaves one unstated); one that already matches needs no approval, and a different unit is
 * a different quantity basis, not an alternative. */
export function alternativeRefusal(check: MatchCheck): string | null {
  if (check.unit.status === "differs") return `Unit differs: requested ${check.unit.requested}, the rate is per ${check.unit.offered}. An alternative must be priced in the same unit.`;
  if (check.ok) return "This product meets every requirement, so it is a match, not an alternative.";
  return null;
}

/** Cross-checks for the library schema: every match names an item and an existing rate, and still satisfies its item. */
export function procurementIssues(procurement: Procurement, findRate: (bookId: string, bookRevision: number, sourceLine: number) => { unit: string } | undefined): string[] {
  const issues: string[] = [];
  if (new Set(procurement.items.map(i => i.id)).size !== procurement.items.length) issues.push("Duplicate requested item identity.");
  if (new Set(procurement.matches.map(m => m.id)).size !== procurement.matches.length) issues.push("Duplicate product match identity.");
  const rfqs = procurement.rfqs ?? [];
  if (new Set(rfqs.map(r => r.id)).size !== rfqs.length || new Set(rfqs.map(r => r.reference.toLowerCase())).size !== rfqs.length) issues.push("Each request for quotation needs its own identity and reference.");
  for (const rfq of rfqs) issues.push(...rfqIssues(rfq));
  for (const match of procurement.matches) {
    const item = procurement.items.find(i => i.id === match.itemId), rate = findRate(match.bookId, match.bookRevision, match.sourceLine);
    if (!item) { issues.push("A product match names a missing requested item."); continue; }
    if (!rate) { issues.push(`The product matched to ${item.description} references a missing source rate.`); continue; }
    const check = checkProductMatch(item, match.offered, rate.unit);
    if (match.substitution) {
      const why = alternativeRefusal(check);
      if (why) issues.push(`The approved alternative for ${item.description} is not valid: ${why}`);
      else if (JSON.stringify(sortedAttributes(match.substitution.original)) !== JSON.stringify(sortedAttributes(item.attributes)))
        issues.push(`The approved alternative for ${item.description} no longer records the item's original requirements.`);
    } else if (!check.ok) issues.push(`The product matched to ${item.description} does not meet it: ${check.problems.join(" ")}`);
  }
  return issues;
}
