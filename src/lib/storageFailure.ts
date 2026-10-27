import { STORAGE_FULL_SENTENCE, isQuotaError } from "./storageErrors.ts";

/**
 * Words for a failed browser-storage write (B-13, Q-12).
 *
 * Every store that keeps a person's work in the browser can fail the same way: the browser has no room left, a newer copy is there,
 * or the write is refused for a reason the browser does not explain (an IndexedDB quota error carries an EMPTY message in Chromium).
 * The person must read the same plain sentence wherever it happens, never the raw exception (it names the API and the storage key),
 * and never a sentence that ends in a bare colon.
 */

/** A browser can throw the quota failure as an error object or a store can already have wrapped its text; both are recognised. */
const QUOTA_TEXT = /exceeded the quota|quota has been exceeded|QuotaExceeded|quota limitations|storage is full/i;

export function isStorageFullFailure(error: unknown): boolean {
  if (isQuotaError(error)) return true;
  if (typeof error === "string") return QUOTA_TEXT.test(error);
  return error instanceof Error && QUOTA_TEXT.test(error.message);
}

/** What the browser said, trimmed, or an empty string when it said nothing useful. */
function detailOf(error: unknown): string {
  const text = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return text.replace(/\s+/g, " ").trim().replace(/[:\s]+$/, "");
}

/** The sentence after the "was not saved" lead: a full browser first, then the browser's own words, then an honest "no reason given". */
export function storageFailureReason(error: unknown): string {
  if (isStorageFullFailure(error)) return STORAGE_FULL_SENTENCE;
  const detail = detailOf(error);
  return detail === "" ? "The browser refused the write and did not say why." : /[.!?]$/.test(detail) ? detail : `${detail}.`;
}

/**
 * "<what> was not saved. <reason> Your previous saved copy is unchanged." for a failed write that left the stored bytes as they were.
 * Pass the thing that was being saved in the person's words ("Price books", "The material register").
 */
export function storageWriteFailure(what: string, error: unknown): string {
  return `${what} was not saved. ${storageFailureReason(error)} Your previous saved copy is unchanged.`;
}

/**
 * Display-layer guard for a message some other module already built from a raw exception: when it still carries a quota exception the
 * person reads the plain sentence instead; anything else passes through unchanged (a blank message becomes an honest fallback).
 */
export function plainStorageMessage(message: string | null | undefined, fallback = "The change was not saved."): string {
  const text = (message ?? "").replace(/\s+/g, " ").trim();
  if (text === "") return fallback;
  if (QUOTA_TEXT.test(text) && /Failed to execute|setItem|QuotaExceeded|exceeded the quota|transaction/i.test(text)) return `${STORAGE_FULL_SENTENCE} Your previous saved copy is unchanged.`;
  return text.replace(/:\s*$/, ".");
}
