import type { TypedTaxBasis } from "./typedRate.ts";
import type { PriceConditions } from "./priceBooks.ts";
import { draftRateConditions } from "../procurement/typedRateConditions.ts";

/**
 * The half-typed line on the Priced worksheet, kept with the project on this device so a reload or a closed tab does not lose it.
 * It is a draft, not a record of work: losing it costs retyping one line. Hostile or missing bytes give an empty form, never an error,
 * and storage that is missing or full simply means the draft is not kept.
 */
export type TypedRateDraft = { description: string; quantity: string; unit: string; rate: string; taxBasis: TypedTaxBasis; taxPercent: string; conditions?: PriceConditions };
export const emptyTypedRateDraft: TypedRateDraft = { description: "", quantity: "", unit: "", rate: "", taxBasis: "unspecified", taxPercent: "" };
type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export const typedRateDraftKey = (jobId: string) => `xray:typed-rate-draft:v1:${encodeURIComponent(jobId)}`;
const text = (value: unknown) => typeof value === "string" ? value.slice(0, 400) : "";

export function readTypedRateDraft(storage: DraftStorage, jobId: string, initial: Partial<TypedRateDraft> = {}): TypedRateDraft {
  try {
    const raw = storage.getItem(typedRateDraftKey(jobId));
    if (raw && raw.length <= 8000) {
      const saved = JSON.parse(raw) as unknown;
      if (saved && typeof saved === "object" && !Array.isArray(saved)) {
        const record = saved as Record<string, unknown>;
        const taxBasis = record.taxBasis === "exclusive" || record.taxBasis === "inclusive" ? record.taxBasis : "unspecified";
        const conditions = draftRateConditions(record.conditions);
        return { description: text(record.description), quantity: text(record.quantity), unit: text(record.unit), rate: text(record.rate), taxBasis, taxPercent: text(record.taxPercent), ...(conditions ? { conditions } : {}) };
      }
    }
  } catch { /* an unreadable draft is ignored */ }
  return { ...emptyTypedRateDraft, ...initial };
}

export function writeTypedRateDraft(storage: DraftStorage, jobId: string, draft: TypedRateDraft): void {
  try {
    const { conditions: raw, ...line } = draft;
    const conditions = draftRateConditions(raw);
    const empty = !line.description && !line.quantity && !line.rate && !line.unit && line.taxBasis === "unspecified" && !line.taxPercent && !conditions;
    if (empty) storage.removeItem(typedRateDraftKey(jobId)); else storage.setItem(typedRateDraftKey(jobId), JSON.stringify(conditions ? { ...line, conditions } : line));
  } catch { /* storage unavailable or full: the draft is not kept */ }
}
