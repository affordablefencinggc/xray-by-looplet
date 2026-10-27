import { ASSISTANT_PROJECT_TABS_KEY, PROJECT_REGISTRY_KEY } from "./projectRegistry.ts";

/**
 * B-08 / B-03: which stored keys belong to one project.
 *
 * The app writes per-project records under several key shapes. Each shape has exactly one place where the project id sits:
 *   xray:<module>:v<N>:<id>[:...]                the segment right after the version (xray:architect:v1:<id>:recovery:<time>)
 *   xray:<module>:<sub>:v<N>:<id>                 the same rule (xray:architect:history:v1:<id>)
 *   xray:<module>:<id>[:...]                      no version: the third segment (xray:connection-trial:<id>:<sha>,
 *                                                 xray:scale-recovery:<id>:<revision>:<sheet>)
 *   xray.<module>.v<N>:<id>                       dotted prefix: the part after the first colon (xray.industry-drafts.v1:<id>)
 *   ...:["<id>","<document>",...]                 a JSON list in that place: its first item (xray.sheet-lifecycle.v1,
 *                                                 xray.component-location.v2, xray:model-view-record:v2)
 * Only that one place is compared, whole, with the id or its encoded form. A module name, a version or a suffix such as
 * "recovery" is never compared, so a project whose id happens to be "v1" or "recovery" owns no other project's key, and
 * job-1 is never job-10 or job-1-copy.
 */
export type KeyStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "length" | "key">;

/**
 * A project's records that live outside localStorage (IndexedDB databases): counted for the delete review and removed by
 * exact project id on a permanent delete. `remove` returns how many records it removed.
 */
export type ProjectRecordStore = { id: string; label: string; count(projectId: string): Promise<number>; remove(projectId: string): Promise<number> };

const NEVER_A_PROJECT_KEY = new Set<string>([PROJECT_REGISTRY_KEY, ASSISTANT_PROJECT_TABS_KEY]);
const VERSION = /^v\d+$/;

type ProjectPlace = { id: string } | { list: unknown[] } | null;
function placeIn(rest: string): ProjectPlace {
  if (!rest) return null;
  if (rest.startsWith("[")) {
    try { const value: unknown = JSON.parse(rest); return Array.isArray(value) ? { list: value } : null; } catch { return null; }
  }
  return { id: rest.split(":")[0] };
}

/** The part of a key that names its project, or null for a key with no project place (global settings, events, locks). */
export function projectPlaceOf(key: string): ProjectPlace {
  if (NEVER_A_PROJECT_KEY.has(key) || key.startsWith("xray:fencing-job:")) return null;
  if (key.startsWith("xray.")) {
    const at = key.indexOf(":");
    return at < 0 ? null : placeIn(key.slice(at + 1));
  }
  if (!key.startsWith("xray:")) return null;
  const parts = key.split(":");
  let at = 2;
  for (const index of [2, 3]) if (VERSION.test(parts[index] ?? "")) { at = index + 1; break; }
  if (at >= parts.length) return null;
  return placeIn(parts.slice(at).join(":"));
}

export function keyBelongsToProject(key: string, projectId: string): boolean {
  if (!projectId) return false;
  const place = projectPlaceOf(key);
  if (!place) return false;
  if ("list" in place) return place.list[0] === projectId;
  return place.id === projectId || place.id === encodeURIComponent(projectId);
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
