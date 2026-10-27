import { storageWriteFailure } from "../../lib/storageFailure.ts";
import { z } from "zod";

/**
 * The pre-project key is deliberately retained only as an inert legacy record.
 * It is never read or written by the live application, so a project opened
 * after this migration cannot inherit another project's old reference rates.
 */
export const LEGACY_REFERENCE_PRICE_SHEET_KEY = "xray.price-sheet.v1";

// Keep the backup-compatible field limits. The form uses narrower edit hints,
// but an existing verified backup must still be readable without data loss.
const text = z.string().trim().min(1).max(300);
const rate = z.string().trim().min(1).max(100)
  .refine(value => Number.isFinite(Number(value)) && Number(value) >= 0, "Rate must be a non-negative number.");
export const referencePriceSheetSchema = z.object({
  currency: z.enum(["AUD", "NZD", "USD", "GBP", "EUR"]),
  rows: z.array(z.object({
    id: text,
    description: text,
    unit: text,
    rate,
  }).strict()).max(1000),
}).strict();
export type ReferencePriceSheet = z.infer<typeof referencePriceSheetSchema>;
export type ReferencePriceSheetSession = {
  projectId: string;
  value: ReferencePriceSheet;
  raw: string | null;
  blocked: boolean;
  error: string | null;
};
type StoragePort = Pick<Storage, "getItem" | "setItem">;

export function referencePriceSheetKey(projectId: string) {
  if (!projectId.trim()) throw Error("A project identity is required for reference rates.");
  return `xray:reference-price-sheet:v2:${encodeURIComponent(projectId)}`;
}

export function emptyReferencePriceSheet(): ReferencePriceSheet {
  return { currency: "AUD", rows: [] };
}

export function parseReferencePriceSheet(raw: string): ReferencePriceSheet {
  if (new Blob([raw]).size > 1024 * 1024) throw Error("Reference price sheet exceeds 1 MB.");
  return referencePriceSheetSchema.parse(JSON.parse(raw));
}

/**
 * Reads exactly one project-owned address. Legacy global data is intentionally
 * not considered a fallback: importing it must be a future, explicit action.
 */
export function readReferencePriceSheet(storage: Pick<Storage, "getItem">, projectId: string): ReferencePriceSheetSession {
  let raw: string | null = null;
  try {
    raw = storage.getItem(referencePriceSheetKey(projectId));
    return {
      projectId,
      value: raw === null ? emptyReferencePriceSheet() : parseReferencePriceSheet(raw),
      raw,
      blocked: false,
      error: null,
    };
  } catch {
    return {
      projectId,
      value: emptyReferencePriceSheet(),
      raw,
      blocked: true,
      error: "Saved project reference rates could not be read. They are preserved; saving is blocked.",
    };
  }
}

/** A save that was refused for a reason the person can act on; its message is already in words and is the one to show. */
export class ReferenceRatesNotSavedError extends Error {
  constructor(message: string) { super(message); this.name = "ReferenceRatesNotSavedError"; }
}

/** Performs a compare-and-write at this project address only. */
export function persistReferencePriceSheet(
  storage: StoragePort,
  session: ReferencePriceSheetSession,
  value: ReferencePriceSheet,
): ReferencePriceSheetSession {
  if (session.blocked) throw Error(session.error ?? "Reference rate saving is blocked.");
  const next = referencePriceSheetSchema.parse(value);
  const key = referencePriceSheetKey(session.projectId);
  if (storage.getItem(key) !== session.raw)
    throw new ReferenceRatesNotSavedError("Project reference rates changed in another window. Reload before saving; your previous saved rates are unchanged.");
  const raw = JSON.stringify(next);
  try { storage.setItem(key, raw); }
  catch (error) { throw new ReferenceRatesNotSavedError(storageWriteFailure("Project reference rates", error, { plural: true })); }
  return { projectId: session.projectId, value: next, raw, blocked: false, error: null };
}
