import type { ArchitectProject } from "./model.ts";
import type { StorageLike } from "./persistence.ts";

export const ARCHITECT_HISTORY_SCHEMA = "xray.architect.history/v1";
export const MAX_ARCHITECT_HISTORY_STEPS = 60;
export const MAX_ARCHITECT_HISTORY_CHARS = 1_000_000;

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
