import { ASSISTANT_PROJECT_TABS_KEY, PROJECT_REGISTRY_KEY } from "./projectRegistry.ts";

/**
 * B-08 / B-03: which stored keys belong to one project.
 *
 * The app writes per-project records under several key shapes, not one:
 *   xray:<module>:v<N>:<id>[:...]            most modules (the id is the fourth segment)
 *   xray:connection-trial:<id>:<sha>          the id is the third segment
 *   xray.industry-drafts.v1:<id>              the id is the second segment, under a dotted prefix
 *   xray.sheet-lifecycle.v1:["<id>","<doc>",...]   the id is the first item of a JSON list inside the key
 * A key belongs to a project only when the project id is a whole colon-separated segment (never a prefix, so job-1 is not
 * job-10 or job-1-copy), or the first item of the sheet list. Nothing else is ever claimed.
 */
export type KeyStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "length" | "key">;

/**
 * A project's records that live outside localStorage (IndexedDB databases): counted for the delete review and removed by
 * exact project id on a permanent delete. `remove` returns how many records it removed.
 */
export type ProjectRecordStore = { id: string; label: string; count(projectId: string): Promise<number>; remove(projectId: string): Promise<number> };

const SHEET_PREFIX = "xray.sheet-lifecycle.v1:";
const NEVER_A_PROJECT_KEY = new Set<string>([PROJECT_REGISTRY_KEY, ASSISTANT_PROJECT_TABS_KEY]);

export function keyBelongsToProject(key: string, projectId: string): boolean {
  if (!projectId || !key.startsWith("xray") || NEVER_A_PROJECT_KEY.has(key) || key.startsWith("xray:fencing-job:")) return false;
  if (key.startsWith(SHEET_PREFIX)) {
    try {
      const identity: unknown = JSON.parse(key.slice(SHEET_PREFIX.length));
      return Array.isArray(identity) && identity[0] === projectId;
    } catch { return false; }
  }
  const encoded = encodeURIComponent(projectId);
  return key.split(":").slice(1).some(segment => segment === projectId || segment === encoded);
}

/** Every localStorage key the project owns, sorted. A snapshot, so the caller can remove while iterating the result. */
export function projectLocalKeys(storage: KeyStorage, projectId: string): string[] {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key !== null && keyBelongsToProject(key, projectId)) keys.push(key);
  }
  return keys.sort();
}
