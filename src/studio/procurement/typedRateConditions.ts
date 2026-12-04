import { z } from "zod";
import { PRICE_CONDITION_FIELDS, priceRowSchema, type PriceConditions } from "../pricing/priceBooks.ts";

export const TYPED_CONDITION_LIMIT = 200;
export const typedConditionLabels = { pack: "Pack size", stock: "Stock or lead time", delivery: "Delivery terms" } as const;

/** An empty form has no conditions. Supplied text uses the imported price-row contract. */
export const typedRateConditionsSchema = z.preprocess(raw => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const entries = Object.entries(raw).filter(([, value]) => value !== undefined && !(typeof value === "string" && !value.trim()));
  return entries.length ? Object.fromEntries(entries) : undefined;
}, priceRowSchema.shape.conditions);

/** Keep unfinished text in the local draft, including the space after a word being typed. */
export function draftRateConditions(raw: unknown): PriceConditions | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const record = raw as Record<string, unknown>;
  const entries = PRICE_CONDITION_FIELDS.flatMap(field => {
    const value = record[field];
    return typeof value === "string" && value.trim() ? [[field, value.slice(0, TYPED_CONDITION_LIMIT)]] : [];
  });
  return entries.length ? Object.fromEntries(entries) : undefined;
}
