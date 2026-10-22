import { z } from "zod";

export const SYNC_LABEL = "Draft synchronisation check — compares supplied versions, does not merge or choose a winner";

const text = z.string().trim().min(1);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const timestamp = z.string().datetime({ offset: true });

const versionSchema = z.object({
  device: text,
  recordId: text,
  // The version of the shared record this device edited from, and the hash of what it now holds.
  baseVersion: z.number().int().min(0),
  contentSha256: hash,
  editedAt: timestamp,
}).strict();

export const syncInputSchema = z.object({
  // The shared record as the server holds it, one entry per record.
  server: z.array(z.object({ recordId: text, version: z.number().int().min(0), contentSha256: hash }).strict()),
  // What each offline device wants to push back.
  pushes: z.array(versionSchema),
}).strict();

export type SyncOutcome = {
  device: string;
  recordId: string;
  outcome: "fast-forward" | "disagrees-with-another-device" | "conflict" | "stale-nothing-lost" | "rejected-unknown-record" | "rejected-base-ahead-of-server";
};

export type SyncIssue =
  | { kind: "duplicate-server-record"; recordId: string }
  | { kind: "push-for-unknown-record"; device: string; recordId: string }
  | { kind: "device-pushed-record-twice"; device: string; recordId: string }
  | { kind: "base-version-ahead-of-server"; device: string; recordId: string; baseVersion: number; serverVersion: number }
  | { kind: "stale-base-same-content"; device: string; recordId: string }
  | { kind: "conflict-stale-base-different-content"; device: string; recordId: string; baseVersion: number; serverVersion: number }
  | { kind: "devices-disagree"; recordId: string; devices: string[] };

/**
 * Classifies each offline push against the server's current version. A push whose base version equals
 * the server version applies cleanly (fast-forward) unless two devices push the same record from the
 * same base with different content, in which case both are reported as disagreeing and neither is
 * applied. A push from an older base is a conflict when its content differs from the server's, and
 * merely stale (nothing lost) when its content equals the server's. This never picks a winner and
 * never merges: a conflict is a list for a person to resolve with both versions kept.
 */
export function checkSyncConflicts(input: unknown) {
  const parsed = syncInputSchema.parse(input);
  const issues: SyncIssue[] = [];

  const server = new Map<string, { version: number; contentSha256: string }>();
  for (const record of parsed.server) {
    if (server.has(record.recordId)) issues.push({ kind: "duplicate-server-record", recordId: record.recordId });
    else server.set(record.recordId, record);
  }

  const seen = new Set<string>();
  const accepted = new Map<string, Array<(typeof parsed.pushes)[number]>>();
  const outcomes = parsed.pushes.flatMap((push): SyncOutcome[] => {
    const key = `${push.device}\u0000${push.recordId}`;
    if (seen.has(key)) {
      issues.push({ kind: "device-pushed-record-twice", device: push.device, recordId: push.recordId });
      return [];
    }
    seen.add(key);
    const current = server.get(push.recordId);
    if (!current) {
      issues.push({ kind: "push-for-unknown-record", device: push.device, recordId: push.recordId });
      return [{ device: push.device, recordId: push.recordId, outcome: "rejected-unknown-record" as const }];
    }
    if (push.baseVersion > current.version) {
      issues.push({ kind: "base-version-ahead-of-server", device: push.device, recordId: push.recordId, baseVersion: push.baseVersion, serverVersion: current.version });
      return [{ device: push.device, recordId: push.recordId, outcome: "rejected-base-ahead-of-server" as const }];
    }
    if (push.baseVersion < current.version) {
      if (push.contentSha256 === current.contentSha256) {
        issues.push({ kind: "stale-base-same-content", device: push.device, recordId: push.recordId });
        return [{ device: push.device, recordId: push.recordId, outcome: "stale-nothing-lost" as const }];
      }
      issues.push({ kind: "conflict-stale-base-different-content", device: push.device, recordId: push.recordId, baseVersion: push.baseVersion, serverVersion: current.version });
      return [{ device: push.device, recordId: push.recordId, outcome: "conflict" as const }];
    }
    accepted.set(push.recordId, [...(accepted.get(push.recordId) ?? []), push]);
    return [{ device: push.device, recordId: push.recordId, outcome: "fast-forward" as const }];
  });

  // Two devices pushing the same record from the current base with different content disagree: neither applies.
  const disagreeing = new Set<string>();
  for (const [recordId, pushes] of accepted) {
    if (new Set(pushes.map((push) => push.contentSha256)).size > 1) {
      disagreeing.add(recordId);
      issues.push({ kind: "devices-disagree", recordId, devices: pushes.map((push) => push.device) });
    }
  }
  const finalOutcomes = outcomes.map((entry): SyncOutcome =>
    entry.outcome === "fast-forward" && disagreeing.has(entry.recordId) ? { ...entry, outcome: "disagrees-with-another-device" as const } : entry,
  );

  return {
    status: "draft-unverified" as const,
    label: SYNC_LABEL,
    ruleset: "construction-sync-conflicts-v1" as const,
    outcomes: finalOutcomes,
    // A person must resolve these; both versions stay available.
    needsResolution: finalOutcomes.filter((entry) => entry.outcome === "conflict" || entry.outcome === "disagrees-with-another-device").length,
    issues,
  };
}
