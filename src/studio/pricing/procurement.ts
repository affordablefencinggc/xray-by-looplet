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
export const procurementSchema = z.object({
  items: z.array(requestedItemSchema).max(500),
  matches: z.array(productMatchSchema).max(2000),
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
