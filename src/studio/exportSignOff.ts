import type { ExportBasis } from "./exportLog.ts";

/**
 * Q-10: who checked what this project hands out, and what that check does not cover. The name is typed by the person; there are no accounts, so it
 * is a declaration and not an authenticated identity, and every place it is shown says so. It is set once per project and frozen into each export
 * entry when the export is made (a later change never rewrites earlier entries), with the revisions it was typed against, so an export made from a
 * source that moved on afterwards can say the sign-off may not cover it. The rules match the drawing-issue sign-off (architect/issueSet.ts): both a
 * name and limitations, or neither. This file holds the shape and the rules; the sign-off is stored in the project's export log record
 * (exportLog.ts), not under a key of its own.
 */
export type ExportSignOff = { checker: string; limitations: string; signedAt: string; revisions: Partial<Record<ExportBasis, number>> };
export const SIGN_OFF_NAME_MAX = 120;
export const SIGN_OFF_LIMITS_MAX = 500;

const BASES = ["project", "design", "price-books", "electrical-drafts"] as const;
export function validSignOff(value: unknown): value is ExportSignOff {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  if (typeof v.checker !== "string" || !v.checker.trim() || v.checker.length > SIGN_OFF_NAME_MAX) return false;
  if (typeof v.limitations !== "string" || !v.limitations.trim() || v.limitations.length > SIGN_OFF_LIMITS_MAX) return false;
  if (typeof v.signedAt !== "string" || Number.isNaN(Date.parse(v.signedAt))) return false;
  if (!v.revisions || typeof v.revisions !== "object" || Array.isArray(v.revisions)) return false;
  return Object.entries(v.revisions as Record<string, unknown>).every(([basis, revision]) => (BASES as readonly string[]).includes(basis) && Number.isInteger(revision) && (revision as number) >= 0);
}

/** Both blank means no sign-off. One without the other is refused: a name without limits, or limits without a name, would mislead. */
export function normaliseExportSignOff(checker: string, limitations: string): { checker: string; limitations: string } | null {
  const c = checker.trim().replace(/\s+/g, " "), l = limitations.trim().replace(/\s+/g, " ");
  if (!c && !l) return null;
  if (!c) throw Error("Name who checked, or clear the declared limitations.");
  if (!l) throw Error("State what this check does not cover, or clear the checker name.");
  if (c.length > SIGN_OFF_NAME_MAX) throw Error(`Keep the checker name within ${SIGN_OFF_NAME_MAX} characters.`);
  if (l.length > SIGN_OFF_LIMITS_MAX) throw Error(`Keep the declared limitations within ${SIGN_OFF_LIMITS_MAX} characters.`);
  return { checker: c, limitations: l };
}

/** The sign-off as it is stored: the tidy text, when it was typed, and the revisions (whole numbers only) it was typed against. */
export function buildSignOff(tidy: { checker: string; limitations: string }, revisions: Partial<Record<ExportBasis, number | null>>, now: Date): ExportSignOff {
  const known = Object.fromEntries(Object.entries(revisions).filter(([, revision]) => Number.isInteger(revision) && (revision as number) >= 0)) as Partial<Record<ExportBasis, number>>;
  return { ...tidy, signedAt: now.toISOString(), revisions: known };
}
