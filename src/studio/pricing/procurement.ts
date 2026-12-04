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
/** P-13: approved substitution carried from an approved alternative match into a purchase order line. */
export const orderSubstitutionSchema = z.object({
  matchId: z.string().uuid(),
  original: procurementAttributesSchema,
  offered: procurementAttributesSchema,
  reason: z.string().trim().min(1).max(1000),
  approvedBy: z.string().trim().min(1).max(120),
  approvedAt: z.string().datetime(),
}).strict();
/** P-13: append-only log of rejected or removed alternatives so substitution decisions are never lost. */
export const alternativeDecisionSchema = z.object({
  id: z.string().uuid(),
  itemId: z.string().uuid(),
  bookId: z.string().uuid(),
  bookRevision: z.number().int().positive(),
  sourceLine: z.number().int().positive(),
  outcome: z.enum(["rejected", "removed"]),
  original: procurementAttributesSchema,
  offered: procurementAttributesSchema,
  reason: z.string().trim().min(1).max(1000),
  decidedBy: z.string().trim().min(1).max(120),
  decidedAt: z.string().datetime(),
  matchId: z.string().uuid().optional(),
}).strict();
export type AlternativeDecision = z.infer<typeof alternativeDecisionSchema>;
/** P-12: a purchase order made from one supplier's offer to an RFQ. Each line carries the offer's rate and the quantity ordered.
 * An approval keeps the exact lines it approved; an order is issued only while its lines are exactly those approved, and an
 * issued order never changes. */
export const purchaseOrderLineSchema = z.object({
  itemId: z.string().uuid(), description: z.string().trim().min(1).max(300), quantity, unit: z.string().trim().min(1).max(40), rate,
  substitution: orderSubstitutionSchema.optional(),
}).strict();
export const purchaseOrderSchema = z.object({
  id: z.string().uuid(), number: z.string().trim().min(1).max(60), rfqId: z.string().uuid(), offerId: z.string().uuid(), supplier: z.string().trim().min(1).max(200),
  lines: z.array(purchaseOrderLineSchema).min(1).max(500), createdAt: z.string().datetime(), createdBy: z.string().trim().min(1).max(120),
  approval: z.object({ approvedBy: z.string().trim().min(1).max(120), approvedAt: z.string().datetime(), lines: z.array(purchaseOrderLineSchema).min(1).max(500) }).strict().optional(),
  issue: z.object({ issuedBy: z.string().trim().min(1).max(120), issuedAt: z.string().datetime() }).strict().optional(),
}).strict();
export type PurchaseOrder = z.infer<typeof purchaseOrderSchema>;
export const procurementSchema = z.object({
  items: z.array(requestedItemSchema).max(500),
  matches: z.array(productMatchSchema).max(2000),
  rfqs: z.array(rfqSchema).max(100).optional(),
  orders: z.array(purchaseOrderSchema).max(500).optional(),
  alternativeDecisions: z.array(alternativeDecisionSchema).max(2000).optional(),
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

/* Amounts are integer cents as bigint. A rate (up to 9 whole digits) times a quantity (up to 10) reaches 10^21 cents, far past
 * Number.MAX_SAFE_INTEGER (about 9 x 10^15), where a Number cannot hold every cent: it was a cent out on a single valid line and
 * could name the dearer offer lowest (independent review 2026-10-29, finding 1). Nothing here is a Number until it is text. */
export type RfqLineResult = { itemId: string; description: string; status: "matched" | "differs" | "not-quoted"; amountMinor: bigint | null; problems: string[]; leadTime: string | null };
export type RfqOfferResult = { offerId: string; supplier: string; supplierReference: string; lines: RfqLineResult[]; matchedLines: number; fullScope: boolean;
  matchedTotalMinor: bigint; exclusions: string[] };
export type RfqComparison = { reference: string; currency: string; taxBasis: string; lineCount: number; offers: RfqOfferResult[];
  /** Full-scope offers, all lines matched, with the same exclusions: the only ones compared on price. */
  likeForLike: string[]; lowest: { supplier: string; totalMinor: bigint } | null; warnings: string[] };

/** Rate times quantity, both exact decimals, rounded half up to cents with integer arithmetic. */
export function lineAmountMinor(rateText: string, quantityText: string): bigint {
  const scaled = (value: string) => { const [whole, fraction = ""] = value.split("."); return BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, "0")); };
  const product = scaled(rateText) * scaled(quantityText), divisor = 10n ** 10n;
  return (product + divisor / 2n) / divisor;
}

/** Cents as money text, exactly: "1,600.00", or "1600.00" without grouping. */
export function formatMinor(minor: bigint, grouped = true): string {
  const sign = minor < 0n ? "-" : "", value = minor < 0n ? -minor : minor, whole = value / 100n;
  return `${sign}${grouped ? whole.toLocaleString("en-AU") : whole.toString()}.${(value % 100n).toString().padStart(2, "0")}`;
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
      matchedTotalMinor: matched.reduce((sum, l) => sum + (l.amountMinor ?? 0n), 0n), exclusions: offer.exclusions };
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

/** P-12: the quantity of an item already committed by other approved or issued orders against the same RFQ. */
export function committedQuantity(orders: PurchaseOrder[], rfqId: string, itemId: string, exceptOrderId?: string): bigint {
  return orders.filter(o => o.rfqId === rfqId && o.id !== exceptOrderId && (o.approval || o.issue))
    .reduce((sum, o) => sum + o.lines.filter(l => l.itemId === itemId).reduce((s, l) => s + micro(l.quantity), 0n), 0n);
}
export const micro = (value: string) => { const [whole, fraction = ""] = value.split("."); return BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, "0")); };
export const fromMicro = (value: bigint) => { const whole = value / 1000000n, fraction = (value % 1000000n).toString().padStart(6, "0").replace(/0+$/, ""); return fraction ? `${whole}.${fraction}` : `${whole}`; };
export const sameOrderLines = (a: PurchaseOrder["lines"], b: PurchaseOrder["lines"]) => JSON.stringify(a) === JSON.stringify(b);
export const orderTotalMinor = (order: Pick<PurchaseOrder, "lines">): bigint => order.lines.reduce((sum, l) => sum + lineAmountMinor(l.rate, l.quantity), 0n);

const sameAttributes = (a: ProcurementAttributes, b: ProcurementAttributes) =>
  PROCUREMENT_ATTRIBUTES.every(attr => (a[attr] ? normal(a[attr]!) : null) === (b[attr] ? normal(b[attr]!) : null));

/** P-12 / P-13: an order line must be a matched line of its offer (or carry an approved alternative for that exact offer),
 * at the offer's rate, in the RFQ's unit, within the quantity asked less what other approved orders commit. */
export function orderLineProblems(order: Pick<PurchaseOrder, "id" | "rfqId" | "offerId" | "lines">, rfqs: Rfq[], orders: PurchaseOrder[], checkQuantity = true, matches: ProductMatch[] = []): string[] {
  const rfq = rfqs.find(r => r.id === order.rfqId), offer = rfq?.offers.find(o => o.id === order.offerId);
  if (!rfq || !offer) return ["The order's request for quotation or offer no longer exists."];
  const problems: string[] = [], ids = order.lines.map(l => l.itemId);
  if (new Set(ids).size !== ids.length) problems.push("An order lists an item twice.");
  for (const line of order.lines) {
    const asked = rfq.lines.find(l => l.itemId === line.itemId), quoted = offer.lines.find(l => l.itemId === line.itemId);
    if (!asked || !quoted) { problems.push(`${line.description} was not priced in this offer.`); continue; }
    const directMatch = checkProductMatch(asked, quoted.offered, asked.unit).ok;
    if (directMatch) {
      if (line.substitution) problems.push(`${line.description}: the offered product already meets the request and cannot carry a substitution.`);
    } else if (!line.substitution) {
      problems.push(`${line.description}: the offered product does not meet the request, so it cannot be ordered.`);
    } else {
      const sub = line.substitution;
      const approved = matches.find(m => m.id === sub.matchId && m.itemId === line.itemId && m.substitution);
      if (!approved?.substitution) {
        problems.push(`${line.description}: the order references an approved alternative that no longer exists.`);
      } else if (!sameAttributes(approved.offered, quoted.offered) || !sameAttributes(sub.offered, quoted.offered)) {
        problems.push(`${line.description}: the offered product does not match the approved alternative.`);
      } else if (!sameAttributes(approved.substitution.original, asked.attributes) || !sameAttributes(sub.original, asked.attributes)
        || sub.reason !== approved.substitution.reason || sub.approvedBy !== approved.substitution.approvedBy || sub.approvedAt !== approved.substitution.approvedAt) {
        problems.push(`${line.description}: the substitution record on the order does not match the approved alternative.`);
      }
    }
    if (line.rate !== quoted.rate) problems.push(`${line.description}: the order rate ${line.rate} is not the offered rate ${quoted.rate}.`);
    if (line.unit !== asked.unit || line.description !== asked.description) problems.push(`${line.description}: the description or unit differs from the request.`);
    const available = micro(asked.quantity) - committedQuantity(orders, rfq.id, line.itemId, order.id);
    if (checkQuantity && micro(line.quantity) > available) problems.push(`${line.description}: ${line.quantity} ${line.unit} is more than the ${fromMicro(available < 0n ? 0n : available)} ${line.unit} still to order of the ${asked.quantity} asked.`);
  }
  return problems;
}
/** P-12: load checks for every order. An approval must cover exactly the current lines, and an issued order must be approved. */
export function orderIssues(orders: PurchaseOrder[], rfqs: Rfq[], matches: ProductMatch[] = []): string[] {
  const issues: string[] = [];
  if (new Set(orders.map(o => o.id)).size !== orders.length || new Set(orders.map(o => o.number.toLowerCase())).size !== orders.length) issues.push("Each purchase order needs its own identity and number.");
  for (const order of orders) {
    const offer = rfqs.find(r => r.id === order.rfqId)?.offers.find(o => o.id === order.offerId);
    if (offer && offer.supplier !== order.supplier) issues.push(`${order.number} names a supplier other than the offer's.`);
    // A draft may ask for more than is left; it is held to the limit when it is approved, and approved or issued orders always are.
    issues.push(...orderLineProblems(order, rfqs, orders, !!(order.approval || order.issue), matches).map(p => `${order.number}: ${p}`));
    if (order.approval && !sameOrderLines(order.approval.lines, order.lines)) issues.push(`${order.number}: the approval does not cover the order's current lines.`);
    if (order.issue && !order.approval) issues.push(`${order.number} is issued without an approval.`);
  }
  return issues;
}

const sortedAttributes = (attributes: ProcurementAttributes) => PROCUREMENT_ATTRIBUTES.map(a => [a, attributes[a] ?? null]);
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
  issues.push(...orderIssues(procurement.orders ?? [], rfqs, procurement.matches));
  const decisions = procurement.alternativeDecisions ?? [];
  if (new Set(decisions.map(d => d.id)).size !== decisions.length) issues.push("Duplicate alternative decision identity.");
  for (const decision of decisions) {
    if (!procurement.items.some(i => i.id === decision.itemId)) issues.push("An alternative decision names a missing requested item.");
    if (!findRate(decision.bookId, decision.bookRevision, decision.sourceLine)) issues.push("An alternative decision references a missing source rate.");
  }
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
