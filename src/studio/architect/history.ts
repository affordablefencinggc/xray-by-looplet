import type { ArchitectProject } from "./model.ts";
import type { StorageLike } from "./persistence.ts";

export const ARCHITECT_HISTORY_SCHEMA = "xray.architect.history/v1";
export const ARCHITECT_HISTORY_DIFF_SCHEMA = "xray.architect.history-diff/v2";
export const MAX_ARCHITECT_HISTORY_STEPS = 60;
export const MAX_ARCHITECT_HISTORY_CHARS = 1_000_000;
export const MAX_IDB_HISTORY_STEPS = 60;
export const MAX_IDB_HISTORY_CHARS = 20_000_000;

export type ArchitectHistory = {
  undo: ArchitectProject[];
  redo: ArchitectProject[];
};

export type ArchitectHistoryLimits = {
  maxSteps?: number;
  maxChars?: number;
};

type StoredHistory = {
  schema: typeof ARCHITECT_HISTORY_SCHEMA;
  projectId: string;
  baseRevision: number;
  undo: ArchitectProject[];
  redo: ArchitectProject[];
};

type ArrayDelta = {
  upserted: Record<string, unknown>[];
  removedIds: string[];
  order: string[];
};

export type ArchitectProjectDiff = {
  /** Top-level scalar/object keys that changed (undefined values recorded in removedFields). */
  fields: Record<string, unknown>;
  removedFields: string[];
  /** Entity-array deltas keyed by array property name (only modified/added items stored). */
  arrays: Record<string, ArrayDelta>;
  /** Exact top-level property order of `to` when adding/reordering keys changes insertion order. */
  keyOrder?: string[];
};

type StoredDiffHistory = {
  schema: typeof ARCHITECT_HISTORY_DIFF_SCHEMA;
  projectId: string;
  baseRevision: number;
  /** Undo diffs walk backwards from current -> undo[n-1] -> ... -> undo[0]. */
  undoDiffs: ArchitectProjectDiff[];
  /** Redo diffs walk forwards from current -> redo[n-1] -> ... -> redo[0]. */
  redoDiffs: ArchitectProjectDiff[];
};

export const architectHistoryKey = (projectId: string) =>
  "xray:architect:history:v1:" + encodeURIComponent(projectId);

const empty = (): ArchitectHistory => ({ undo: [], redo: [] });
const limitsOf = (limits: ArchitectHistoryLimits) => ({
  maxSteps: Math.max(1, Math.floor(limits.maxSteps ?? MAX_ARCHITECT_HISTORY_STEPS)),
  maxChars: Math.max(1, Math.floor(limits.maxChars ?? MAX_ARCHITECT_HISTORY_CHARS)),
});
const entityArrays = [
  "levels",
  "walls",
  "openings",
  "slabs",
  "roofs",
  "lines",
  "circles",
  "arcs",
  "grids",
  "roomTags",
  "dimensions",
] as const;

const ID_KEYED_ARRAY_FIELDS = new Set<string>([
  "levels",
  "walls",
  "openings",
  "slabs",
  "roofs",
  "skylights",
  "stairs",
  "elevators",
  "columns",
  "beams",
  "balustrades",
  "servicePoints",
  "footings",
  "trusses",
  "underlays",
  "lines",
  "circles",
  "arcs",
  "polylines",
  "splines",
  "grids",
  "roomTags",
  "dimensions",
  "freeDimensions",
  "placedNotes",
  "blockDefinitions",
  "blockInstances",
  "parameters",
  "constraints",
  "authoredSheets",
  "externalReferences",
  "drawingLayers",
  "coordinateSystems",
]);

function sameJsonValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

function isIdKeyedArray(value: unknown): value is Record<string, unknown>[] {
  return (
    Array.isArray(value) &&
    value.every((item) => !!item && typeof item === "object" && !Array.isArray(item) && typeof (item as { id?: unknown }).id === "string")
  );
}

/** #226: Compute a compact reversible entity-level diff transforming `from` into `to`. */
export function diffArchitectProjects(from: ArchitectProject, to: ArchitectProject): ArchitectProjectDiff {
  const fromRec = from as unknown as Record<string, unknown>;
  const toRec = to as unknown as Record<string, unknown>;
  const keys = new Set([...Object.keys(fromRec), ...Object.keys(toRec)]);
  const fields: Record<string, unknown> = {};
  const removedFields: string[] = [];
  const arrays: Record<string, ArrayDelta> = {};

  for (const key of keys) {
    const a = fromRec[key];
    const b = toRec[key];
    if (a === b) continue;
    if (b === undefined) {
      removedFields.push(key);
      continue;
    }
    if (ID_KEYED_ARRAY_FIELDS.has(key) && (a === undefined || isIdKeyedArray(a)) && isIdKeyedArray(b)) {
      const prevArr = a ?? [];
      const prevById = new Map<string, string>();
      for (const item of prevArr) prevById.set(item.id as string, JSON.stringify(item));
      const nextIds = new Set<string>();
      const upserted: Record<string, unknown>[] = [];
      const order: string[] = [];
      let orderChanged = prevArr.length !== b.length;
      for (let i = 0; i < b.length; i++) {
        const item = b[i]!;
        const id = item.id as string;
        nextIds.add(id);
        order.push(id);
        if (!orderChanged && (prevArr[i]?.id as string | undefined) !== id) orderChanged = true;
        const nextJson = JSON.stringify(item);
        if (prevById.get(id) !== nextJson) upserted.push(item);
      }
      const removedIds: string[] = [];
      for (const item of prevArr) {
        const id = item.id as string;
        if (!nextIds.has(id)) removedIds.push(id);
      }
      if (upserted.length > 0 || removedIds.length > 0 || orderChanged || a === undefined) {
        arrays[key] = { upserted, removedIds, order };
      }
      continue;
    }
    if (!sameJsonValue(a, b)) {
      fields[key] = b;
    }
  }
  const toOrder = Object.keys(toRec);
  const simulatedOrder = Object.keys(fromRec).filter((k) => toRec[k] !== undefined);
  for (const k of toOrder) {
    if (!simulatedOrder.includes(k)) simulatedOrder.push(k);
  }
  const orderMatches =
    toOrder.length === simulatedOrder.length &&
    toOrder.every((k, index) => simulatedOrder[index] === k);
  return orderMatches
    ? { fields, removedFields, arrays }
    : { fields, removedFields, arrays, keyOrder: toOrder };
}

/** #226: Reconstruct the target project snapshot by applying `diff` on top of `base`. */
export function applyArchitectProjectDiff(base: ArchitectProject, diff: ArchitectProjectDiff): ArchitectProject {
  const next: Record<string, unknown> = structuredClone(base) as unknown as Record<string, unknown>;
  for (const removed of diff.removedFields) {
    delete next[removed];
  }
  for (const [key, val] of Object.entries(diff.fields)) {
    next[key] = structuredClone(val);
  }
  for (const [key, delta] of Object.entries(diff.arrays)) {
    const existing = Array.isArray(next[key]) ? (next[key] as Record<string, unknown>[]) : [];
    const byId = new Map<string, Record<string, unknown>>();
    for (const item of existing) {
      if (typeof item.id === "string") byId.set(item.id, item);
    }
    for (const rid of delta.removedIds) byId.delete(rid);
    for (const item of delta.upserted) {
      if (typeof item.id === "string") byId.set(item.id, structuredClone(item));
    }
    const rebuilt: Record<string, unknown>[] = [];
    for (const id of delta.order) {
      const found = byId.get(id);
      if (found) rebuilt.push(found);
    }
    next[key] = rebuilt;
  }
  if (diff.keyOrder && diff.keyOrder.length > 0) {
    const ordered: Record<string, unknown> = {};
    for (const key of diff.keyOrder) {
      if (key in next) ordered[key] = next[key];
    }
    for (const key of Object.keys(next)) {
      if (!(key in ordered)) ordered[key] = next[key];
    }
    return ordered as unknown as ArchitectProject;
  }
  return next as unknown as ArchitectProject;
}

/** #226: Serialize undo/redo stacks as compact chained diffs bounded by `maxSteps` and `maxChars`. */
export function encodeArchitectHistoryDiff(
  project: ArchitectProject,
  undo: ArchitectProject[],
  redo: ArchitectProject[],
  limits: ArchitectHistoryLimits = {},
): string | null {
  const maxSteps = Math.max(1, Math.floor(limits.maxSteps ?? MAX_IDB_HISTORY_STEPS));
  const maxChars = Math.max(1, Math.floor(limits.maxChars ?? MAX_IDB_HISTORY_CHARS));
  const left = undo.filter((s) => isSnapshot(s, project.id)).slice(-maxSteps);
  const right = redo.filter((s) => isSnapshot(s, project.id)).slice(-maxSteps);

  // Build undo diffs walking backwards from `project` -> left[n-1] -> left[n-2] -> ...
  const undoDiffs: ArchitectProjectDiff[] = [];
  let cursor = project;
  for (let i = left.length - 1; i >= 0; i--) {
    const target = left[i]!;
    undoDiffs.push(diffArchitectProjects(cursor, target));
    cursor = target;
  }
  // Build redo diffs walking from `project` -> right[n-1] -> right[n-2] -> ...
  const redoDiffs: ArchitectProjectDiff[] = [];
  cursor = project;
  for (let i = right.length - 1; i >= 0; i--) {
    const target = right[i]!;
    redoDiffs.push(diffArchitectProjects(cursor, target));
    cursor = target;
  }

  // Drop oldest redo first, then oldest undo until within maxChars.
  const keptUndo = [...undoDiffs];
  const keptRedo = [...redoDiffs];
  while (true) {
    const payload = JSON.stringify({
      schema: ARCHITECT_HISTORY_DIFF_SCHEMA,
      projectId: project.id,
      baseRevision: project.revision,
      undoDiffs: keptUndo,
      redoDiffs: keptRedo,
    } satisfies StoredDiffHistory);
    if (payload.length <= maxChars) return payload;
    if (keptRedo.length > 0) keptRedo.pop();
    else if (keptUndo.length > 0) keptUndo.pop();
    else return null;
  }
}

/** #226: Decode either v2 diff history or legacy v1 snapshot history against `project`. */
export function decodeArchitectHistory(
  raw: string | null,
  project: ArchitectProject,
  limits: ArchitectHistoryLimits = {},
): ArchitectHistory {
  if (!raw) return empty();
  const maxSteps = Math.max(1, Math.floor(limits.maxSteps ?? MAX_IDB_HISTORY_STEPS));
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (data.projectId !== project.id || data.baseRevision !== project.revision) return empty();
    if (data.schema === ARCHITECT_HISTORY_DIFF_SCHEMA && Array.isArray(data.undoDiffs) && Array.isArray(data.redoDiffs)) {
      const undo: ArchitectProject[] = [];
      let cursor = project;
      for (const diff of (data.undoDiffs as ArchitectProjectDiff[]).slice(0, maxSteps)) {
        const prev = applyArchitectProjectDiff(cursor, diff);
        if (!isSnapshot(prev, project.id)) return empty();
        undo.push(prev);
        cursor = prev;
      }
      undo.reverse();
      const redo: ArchitectProject[] = [];
      cursor = project;
      for (const diff of (data.redoDiffs as ArchitectProjectDiff[]).slice(0, maxSteps)) {
        const next = applyArchitectProjectDiff(cursor, diff);
        if (!isSnapshot(next, project.id)) return empty();
        redo.push(next);
        cursor = next;
      }
      redo.reverse();
      return { undo, redo };
    }
    if (data.schema === ARCHITECT_HISTORY_SCHEMA && Array.isArray(data.undo) && Array.isArray(data.redo)) {
      const undoArr = data.undo as unknown[];
      const redoArr = data.redo as unknown[];
      if (
        !undoArr.every((snapshot) => isSnapshot(snapshot, project.id)) ||
        !redoArr.every((snapshot) => isSnapshot(snapshot, project.id))
      ) {
        return empty();
      }
      return {
        undo: (undoArr as ArchitectProject[]).slice(-maxSteps),
        redo: (redoArr as ArchitectProject[]).slice(-maxSteps),
      };
    }
    return empty();
  } catch {
    return empty();
  }
}

function isSnapshot(value: unknown, projectId: string): value is ArchitectProject {
  if (!value || typeof value !== "object") return false;
  const project = value as Partial<ArchitectProject>;
  return (
    project.schema === "xray.architect/v1" &&
    project.id === projectId &&
    typeof project.revision === "number" &&
    Number.isInteger(project.revision) &&
    project.revision > 0 &&
    entityArrays.every((key) => Array.isArray((project as Record<string, unknown>)[key])) &&
    !!project.section &&
    typeof project.section === "object" &&
    !!project.sheet &&
    typeof project.sheet === "object"
  );
}

/**
 * The stacks are snapshots of saved revisions; the base revision is the
 * project revision those stacks were captured against. A project whose saved
 * revision moved on (another tab, an import, a failed save) must not inherit a
 * stale undo stack.
 */
export function loadArchitectHistory(
  project: ArchitectProject,
  storage: StorageLike,
  limits: ArchitectHistoryLimits = {},
): ArchitectHistory {
  try {
    const raw = storage.getItem(architectHistoryKey(project.id));
    if (raw === null) return empty();
    const data = JSON.parse(raw) as Partial<StoredHistory>;
    if (
      data.schema !== ARCHITECT_HISTORY_SCHEMA ||
      data.projectId !== project.id ||
      data.baseRevision !== project.revision ||
      !Array.isArray(data.undo) ||
      !Array.isArray(data.redo)
    )
      return empty();
    if (
      !data.undo.every((snapshot) => isSnapshot(snapshot, project.id)) ||
      !data.redo.every((snapshot) => isSnapshot(snapshot, project.id))
    )
      return empty();
    const { maxSteps } = limitsOf(limits);
    return { undo: data.undo.slice(-maxSteps), redo: data.redo.slice(-maxSteps) };
  } catch {
    return empty();
  }
}

/**
 * Persists the two stacks with a deterministic size boundary. Undo is the
 * acceptance-critical stack, so the oldest redo entries are dropped first;
 * then the oldest undo entries. The current saved project is never stored in
 * the stacks; its revision is the base revision.
 */
export function saveArchitectHistory(
  project: ArchitectProject,
  undo: ArchitectProject[],
  redo: ArchitectProject[],
  storage: StorageLike,
  limits: ArchitectHistoryLimits = {},
): boolean {
  const { maxSteps, maxChars } = limitsOf(limits);
  const left = undo.filter((snapshot) => isSnapshot(snapshot, project.id)).slice(-maxSteps);
  const right = redo.filter((snapshot) => isSnapshot(snapshot, project.id)).slice(-maxSteps);
  // #159: Serialize each snapshot once and trim in O(K) instead of re-stringifying the entire stack on every trim step.
  const envelopePrefix = `{"schema":${JSON.stringify(ARCHITECT_HISTORY_SCHEMA)},"projectId":${JSON.stringify(project.id)},"baseRevision":${project.revision},"undo":[`;
  const envelopeMid = `],"redo":[`;
  const envelopeSuffix = `]}`;
  const baseOverhead = envelopePrefix.length + envelopeMid.length + envelopeSuffix.length;
  if (baseOverhead > maxChars) return false;

  // Keep newest undo entries first, then newest redo entries if budget remains (drop oldest redo first, then oldest undo).
  const leftRaw: string[] = [];
  let usedChars = baseOverhead;
  for (let i = left.length - 1; i >= 0; i--) {
    const raw = JSON.stringify(left[i]);
    const extra = raw.length + (leftRaw.length > 0 ? 1 : 0);
    if (usedChars + extra > maxChars) break;
    leftRaw.push(raw);
    usedChars += extra;
  }
  leftRaw.reverse();

  const rightRaw: string[] = [];
  // Only include redo entries if every undo entry fit (preserving exact priority: drop oldest redo before dropping any undo).
  if (leftRaw.length === left.length) {
    for (let i = right.length - 1; i >= 0; i--) {
      const raw = JSON.stringify(right[i]);
      const extra = raw.length + (rightRaw.length > 0 ? 1 : 0);
      if (usedChars + extra > maxChars) break;
      rightRaw.push(raw);
      usedChars += extra;
    }
    rightRaw.reverse();
  }

  const payload = `${envelopePrefix}${leftRaw.join(",")}${envelopeMid}${rightRaw.join(",")}${envelopeSuffix}`;
  if (payload.length > maxChars) return false;
  try {
    storage.setItem(architectHistoryKey(project.id), payload);
    return true;
  } catch {
    return false;
  }
}
