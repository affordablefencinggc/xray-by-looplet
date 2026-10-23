import { z } from "zod";

export const OFFLINE_PACKAGE_LABEL = "Draft package check — compares supplied lists, does not open or verify files";

const text = z.string().trim().min(1);
const hash = z.string().regex(/^[a-f0-9]{64}$/);

export const offlinePackageInputSchema = z.object({
  // What the field crew must be able to open without connectivity.
  required: z.array(z.object({ itemId: text, kind: z.enum(["drawing", "checklist"]), revision: text }).strict()).min(1),
  // What was actually bundled, with the hash recorded when it was bundled.
  bundled: z.array(z.object({ itemId: text, revision: text, sha256: hash, sizeBytes: z.number().int().nonnegative() }).strict()),
  // The hash each item had when the package was assembled; a bundled copy must still match it.
  expectedHashes: z.array(z.object({ itemId: text, sha256: hash }).strict()),
}).strict();

export type OfflinePackageIssue =
  | { kind: "duplicate-required-item"; itemId: string }
  | { kind: "duplicate-bundled-item"; itemId: string }
  | { kind: "missing-from-package"; itemId: string }
  | { kind: "wrong-revision"; itemId: string; requiredRevision: string; bundledRevision: string }
  | { kind: "hash-mismatch"; itemId: string }
  | { kind: "conflicting-expected-hashes"; itemId: string }
  | { kind: "no-expected-hash"; itemId: string }
  | { kind: "not-required"; itemId: string };

/**
 * Checks that an offline field package holds every required drawing and checklist at the
 * required revision, and that each bundled copy still matches the hash recorded at assembly.
 * Items are matched by exact id. Extra bundled items are reported, not dropped.
 */
export function checkOfflinePackage(input: unknown) {
  const parsed = offlinePackageInputSchema.parse(input);
  const issues: OfflinePackageIssue[] = [];

  const required = new Map<string, { kind: string; revision: string }>();
  for (const item of parsed.required) {
    if (required.has(item.itemId)) issues.push({ kind: "duplicate-required-item", itemId: item.itemId });
    else required.set(item.itemId, item);
  }
  const bundled = new Map<string, (typeof parsed.bundled)[number]>();
  for (const item of parsed.bundled) {
    if (bundled.has(item.itemId)) issues.push({ kind: "duplicate-bundled-item", itemId: item.itemId });
    else bundled.set(item.itemId, item);
  }
  // An item with two different expected hashes cannot be checked against either: it is reported as a conflict, never settled by order.
  const expected = new Map<string, string>();
  const conflicting = new Set<string>();
  for (const entry of parsed.expectedHashes) {
    const existing = expected.get(entry.itemId);
    if (existing !== undefined && existing !== entry.sha256) conflicting.add(entry.itemId);
    else expected.set(entry.itemId, entry.sha256);
  }

  for (const [itemId, need] of required) {
    const have = bundled.get(itemId);
    if (!have) {
      issues.push({ kind: "missing-from-package", itemId });
      continue;
    }
    if (have.revision !== need.revision) {
      issues.push({ kind: "wrong-revision", itemId, requiredRevision: need.revision, bundledRevision: have.revision });
    }
    const hashAtAssembly = expected.get(itemId);
    if (conflicting.has(itemId)) issues.push({ kind: "conflicting-expected-hashes", itemId });
    else if (hashAtAssembly === undefined) issues.push({ kind: "no-expected-hash", itemId });
    else if (hashAtAssembly !== have.sha256) issues.push({ kind: "hash-mismatch", itemId });
  }
  for (const itemId of bundled.keys()) if (!required.has(itemId)) issues.push({ kind: "not-required", itemId });

  return {
    status: "draft-unverified" as const,
    label: OFFLINE_PACKAGE_LABEL,
    ruleset: "construction-offline-package-v1" as const,
    requiredCount: required.size,
    bundledCount: bundled.size,
    totalBytes: [...bundled.values()].reduce((sum, item) => sum + item.sizeBytes, 0),
    complete: issues.length === 0,
    issues,
  };
}
