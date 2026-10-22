/** True for the error a browser throws when its storage has no room left. */
export function isQuotaError(error: unknown): boolean {
  return error instanceof Error && (error.name === "QuotaExceededError" || /quota/i.test(error.message));
}

/** The plain sentence shown for a quota failure, before any technical detail. */
export const STORAGE_FULL_SENTENCE = "This browser's storage is full, so nothing was saved. Free some space (for example delete old projects or backups) and try again.";
