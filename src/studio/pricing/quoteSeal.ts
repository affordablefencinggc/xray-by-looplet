import { advanceDelivery, assertDeliveryContentIntact, deliveryRecordSchema, DELIVERY_RECORD_SCHEMA } from "../industries/deliveryRecord.ts";
import { sha256Hex } from "../architect/designedScene.ts";
import { composeEstimate, verifyComposedGroup, COMPOSITION_ORDER } from "./estimateComposition.ts";
import type { PriceBookLibrary } from "./priceBooks.ts";
import { quoteSealSchema, type IssuedQuote, type QuoteDraft } from "./quoteRecord.ts";

/**
 * E-13: seals an issued quote. Approval, explicit exclusions and a revision label are required. The seal records the ONE
 * composed total (escalation, conversion, discount, contingency, margin, then tax once) and the exact adjustment,
 * escalation and conversion sets it used. Everything except the delivery record is hashed; the record walks the shared
 * delivery states (saved draft, reviewed estimate, issued deliverable) and carries that hash, so one changed byte is detected.
 */
export type SealInput = { approvedBy: string; basis: string; exclusions: string[]; revisionLabel: string; targetCurrency: string | null };

/** Key-sorted JSON, so the hash does not depend on property order. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

/** The exact content the hash covers: the whole quote with only the delivery record removed. */
export function sealContentJson(quote: IssuedQuote): string {
  const { seal, ...rest } = quote;
  if (!seal) throw Error("This quote has no seal.");
  const { delivery: _delivery, ...sealRest } = seal;
  return canonicalJson({ ...rest, seal: sealRest });
}

export function sealIssuedQuote(library: PriceBookLibrary, quote: QuoteDraft & { issue: NonNullable<QuoteDraft["issue"]> }, input: SealInput): IssuedQuote {
  const approvedBy = input.approvedBy.trim(), revisionLabel = input.revisionLabel.trim(), exclusions = input.exclusions.map(line => line.trim()).filter(Boolean);
  if (!approvedBy) throw Error("Enter the name of the person approving this quote.");
  if (!revisionLabel) throw Error("Enter a revision label, for example Rev A.");
  if (!exclusions.length) throw Error("List at least one exclusion, or write None if the quote has no exclusions.");
  const composed = composeEstimate(library, input.targetCurrency);
  const base = { revisionLabel, exclusions, approval: { approvedBy, approvedAt: quote.issue.issuedAt, basis: input.basis.trim() },
    composed: { targetCurrency: composed.targetCurrency, order: [...COMPOSITION_ORDER], groups: composed.groups, unconverted: composed.unconverted },
    frozenSets: { adjustments: library.adjustments ?? null, escalations: structuredClone(library.escalations ?? []), conversions: structuredClone(library.conversions ?? []) } };
  const contentSha256 = sha256Hex(canonicalJson({ ...quote, seal: base }));
  let delivery = deliveryRecordSchema.parse({ format: DELIVERY_RECORD_SCHEMA, id: quote.issue.id, kind: "quote", projectId: library.jobId, state: "saved-draft",
    revision: (library.issuedQuotes?.length ?? 0) + 1, createdAt: quote.preparedAt, sourceBinding: null, contentSha256, status: "active" });
  delivery = advanceDelivery(delivery, "reviewed-estimate", { reviewedAt: quote.issue.issuedAt });
  delivery = advanceDelivery(delivery, "issued-deliverable", { issuedAt: quote.issue.issuedAt });
  return { ...quote, seal: quoteSealSchema.parse({ ...base, delivery }) } as IssuedQuote;
}

/** Recomputes the hash and re-derives the composed total. Never trusts a stored flag. */
export function verifyIssuedQuote(quote: IssuedQuote): { ok: boolean; problems: string[] } {
  if (!quote.seal) return { ok: false, problems: ["This quote was issued without approval and a content seal."] };
  const problems: string[] = [];
  try { assertDeliveryContentIntact(quote.seal.delivery, sealContentJson(quote), sha256Hex); } catch { problems.push("The sealed content no longer matches its hash."); }
  if (quote.seal.delivery.state !== "issued-deliverable" || quote.seal.delivery.status !== "active") problems.push("The delivery record is not an active issued deliverable.");
  if (quote.seal.delivery.id !== quote.issue.id) problems.push("The delivery record belongs to a different issue.");
  if (quote.seal.approval.approvedAt > quote.issue.issuedAt) problems.push("The approval postdates the issue.");
  if (!quote.seal.composed.groups.every(verifyComposedGroup)) problems.push("The composed total does not reconcile with its recorded steps.");
  return { ok: problems.length === 0, problems };
}
