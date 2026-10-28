/**
 * B-08 / B-14: retention periods for the two things the app keeps on purpose after you remove or upgrade something: a project
 * in the recycle bin, and the original record kept beside an upgraded one. A period only says when an item becomes eligible
 * for permanent removal. It never deletes anything by itself: removal is always a step the person takes, with a review.
 */
export const BIN_RETENTION_DAYS = 30;
export const ORIGINAL_RETENTION_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

export type Retention = {
  /** False when the start time could not be read; an unreadable date never makes anything eligible. */
  known: boolean;
  /** ISO time the period ends, or null when the start is unknown. */
  expiresAt: string | null;
  expired: boolean;
  /** Whole days left, rounded up so the last partial day still counts; 0 once expired or when unknown. */
  daysLeft: number;
};

function parseIso(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

export function retentionOf(startedAt: unknown, days: number, now: Date): Retention {
  const start = parseIso(startedAt);
  if (start === null) return { known: false, expiresAt: null, expired: false, daysLeft: 0 };
  const end = start + days * DAY_MS, time = now.getTime();
  if (time >= end) return { known: true, expiresAt: new Date(end).toISOString(), expired: true, daysLeft: 0 };
  // A start in the future (the clock went back) keeps the full period rather than a longer one.
  const remaining = Math.min(end - time, days * DAY_MS);
  return { known: true, expiresAt: new Date(end).toISOString(), expired: false, daysLeft: Math.ceil(remaining / DAY_MS) };
}

/** One sentence for the screen. */
export function describeRetention(retention: Retention): string {
  if (!retention.known || !retention.expiresAt) return "The date this was put away could not be read, so no retention period is shown.";
  const day = new Date(retention.expiresAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  if (retention.expired) return `Its retention period has passed (it ended ${day}). Nothing is deleted until you choose to delete it.`;
  return `Kept until ${day}: ${retention.daysLeft} ${retention.daysLeft === 1 ? "day" : "days"} left.`;
}
