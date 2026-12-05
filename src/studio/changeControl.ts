export const CHANGE_CONTROL_STORAGE_KEY = "xray.change-control.v1";

// --- V-02: Change comparisons across objects, quantities, documents and rates ---
export interface RevisionSnapshot {
  readonly revision: number;
  readonly objects: Readonly<Record<string, string>>;
  readonly quantities: Readonly<Record<string, number>>;
  readonly documents: readonly string[];
  readonly rates: Readonly<Record<string, number>>;
}

export interface ChangeEntry {
  readonly domain: "object" | "quantity" | "document" | "rate";
  readonly id: string;
  readonly kind: "added" | "removed" | "modified";
  readonly before: string | number | null;
  readonly after: string | number | null;
}

export function compareRevisions(baseline: RevisionSnapshot, current: RevisionSnapshot): readonly ChangeEntry[] {
  const changes: ChangeEntry[] = [];
  const diffRecord = <T extends string | number>(
    domain: "object" | "quantity" | "rate",
    a: Readonly<Record<string, T>>,
    b: Readonly<Record<string, T>>,
  ) => {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    for (const id of keys) {
      const hasA = Object.prototype.hasOwnProperty.call(a, id);
      const hasB = Object.prototype.hasOwnProperty.call(b, id);
      if (!hasA && hasB) changes.push({ domain, id, kind: "added", before: null, after: b[id] });
      else if (hasA && !hasB) changes.push({ domain, id, kind: "removed", before: a[id], after: null });
      else if (a[id] !== b[id]) changes.push({ domain, id, kind: "modified", before: a[id], after: b[id] });
    }
  };
  diffRecord("object", baseline.objects, current.objects);
  diffRecord("quantity", baseline.quantities, current.quantities);
  diffRecord("rate", baseline.rates, current.rates);

  const aDocs = new Set(baseline.documents);
  const bDocs = new Set(current.documents);
  for (const d of [...new Set([...baseline.documents, ...current.documents])].sort()) {
    if (!aDocs.has(d) && bDocs.has(d)) changes.push({ domain: "document", id: d, kind: "added", before: null, after: d });
    else if (aDocs.has(d) && !bDocs.has(d)) changes.push({ domain: "document", id: d, kind: "removed", before: d, after: null });
  }
  return changes;
}

// --- V-04: Selective package content (exclude private rates & unrelated documents) ---
export interface PackageCandidate {
  readonly id: string;
  readonly label: string;
  readonly kind: "document" | "private-rate" | "public-schedule";
}

export interface SelectivePackageResult {
  readonly included: readonly PackageCandidate[];
  readonly excluded: readonly (PackageCandidate & { readonly reason: string })[];
}

export function buildSelectivePackage(
  candidates: readonly PackageCandidate[],
  selection: { readonly includePrivateRates: boolean; readonly selectedIds: readonly string[] },
): SelectivePackageResult {
  const chosen = new Set(selection.selectedIds);
  const included: PackageCandidate[] = [];
  const excluded: (PackageCandidate & { readonly reason: string })[] = [];
  for (const item of candidates) {
    if (item.kind === "private-rate" && !selection.includePrivateRates) {
      excluded.push({ ...item, reason: "Private rate excluded by review policy." });
    } else if (!chosen.has(item.id)) {
      excluded.push({ ...item, reason: "Unselected document excluded from package." });
    } else {
      included.push(item);
    }
  }
  return { included, excluded };
}

// --- V-09: Comments & review decisions bound to author and referenced revision ---
export interface ReviewComment {
  readonly id: string;
  readonly author: string;
  readonly revision: number;
  readonly decision: "comment" | "approved" | "changes-requested";
  readonly body: string;
  readonly createdAt: string;
}

export function addReviewComment(
  existing: readonly ReviewComment[],
  input: { author: string; revision: number; decision: ReviewComment["decision"]; body: string },
  nowIso = new Date().toISOString(),
): readonly ReviewComment[] {
  const author = input.author.trim();
  const body = input.body.trim();
  if (!author) throw new Error("Reviewer author name is required.");
  if (!body) throw new Error("Review comment text is required.");
  if (!Number.isInteger(input.revision) || input.revision < 1) throw new Error("Referenced revision must be >= 1.");
  return [
    ...existing,
    {
      id: `rev-c-${existing.length + 1}`,
      author,
      revision: input.revision,
      decision: input.decision,
      body,
      createdAt: nowIso,
    },
  ];
}

// --- V-11: Merge & conflict review (both versions recoverable until explicit resolution) ---
export interface ConflictEnvelope<T = Record<string, unknown>> {
  readonly id: string;
  readonly baseRevision: number;
  readonly stored: { readonly revision: number; readonly author: string; readonly payload: T };
  readonly incoming: { readonly revision: number; readonly author: string; readonly payload: T };
  readonly resolution: null | { readonly choice: "keep-stored" | "accept-incoming"; readonly resolvedBy: string; readonly resolvedAt: string };
}

export function createConflictEnvelope<T>(
  id: string,
  baseRevision: number,
  stored: ConflictEnvelope<T>["stored"],
  incoming: ConflictEnvelope<T>["incoming"],
): ConflictEnvelope<T> {
  return {
    id,
    baseRevision,
    stored: structuredClone(stored),
    incoming: structuredClone(incoming),
    resolution: null,
  };
}

export function resolveConflict<T>(
  conflict: ConflictEnvelope<T>,
  choice: "keep-stored" | "accept-incoming",
  resolvedBy: string,
  nowIso = new Date().toISOString(),
): { readonly envelope: ConflictEnvelope<T>; readonly winningPayload: T } {
  const actor = resolvedBy.trim();
  if (!actor) throw new Error("Resolver name is required.");
  const envelope: ConflictEnvelope<T> = {
    ...conflict,
    resolution: { choice, resolvedBy: actor, resolvedAt: nowIso },
  };
  const winningPayload = structuredClone(choice === "keep-stored" ? conflict.stored.payload : conflict.incoming.payload);
  return { envelope, winningPayload };
}

// --- V-12: Approval stages and issued status (WIP cannot appear as approved construction issue) ---
export type ApprovalStage = "wip" | "review" | "approved-for-construction";

export interface StageRecord {
  readonly documentId: string;
  readonly stage: ApprovalStage;
  readonly updatedBy: string;
  readonly updatedAt: string;
}

export function transitionApprovalStage(
  record: StageRecord,
  nextStage: ApprovalStage,
  actor: string,
  nowIso = new Date().toISOString(),
): { readonly ok: true; readonly record: StageRecord } | { readonly ok: false; readonly error: string } {
  const name = actor.trim();
  if (!name) return { ok: false, error: "Actor name is required for stage transition." };
  if (record.stage === "wip" && nextStage === "approved-for-construction") {
    return {
      ok: false,
      error: "Work-in-progress (WIP) cannot be issued directly as Approved for Construction; complete Review first.",
    };
  }
  return {
    ok: true,
    record: { ...record, stage: nextStage, updatedBy: name, updatedAt: nowIso },
  };
}

export function isConstructionIssue(record: StageRecord): boolean {
  return record.stage === "approved-for-construction";
}
