// B-12 "Stale writer cannot silently overwrite a newer revision", for the saved records the first four B-12 walks did not reach:
// the BCF issue store, the capabilities checklist, a part's location details, the saved model alignment (federation) and the recorded model view.
// Each of their writers replaced the whole stored record with the copy the open screen held, so a window that opened before another writer
// (an older build with no lease, or a window that lost the lease and kept running) saved wiped that writer's work, with no word.
//   BCF issues and the capabilities checklist are lists: the change (a new topic, a comment, an import, one tick) is applied to the record as it is
//     stored NOW, so nothing of either window is lost; the screen is handed what was stored and says in one sentence that another window's work is in it.
//   Alignment, location details and the recorded view are single records: a write is refused when the stored bytes are not the ones this window last read
//     or wrote (lastSeenStoredBytes.ts); the stored bytes stay as they were, the screen reads the newer record again and says so.
// Nothing here touches the pure record formats; the plain writers stay as they are for the tests and the backup code.
import { addBcfComment, loadBcfIssueStore, mergeBcfIssues, saveBcfIssueStore, type BcfIssue, type BcfIssueStore } from "./architect/bcfExchange.ts";
import { capabilitiesChecklistStorageKey, readCapabilitiesChecklist, type CapabilityChecklistChecks } from "./capabilitiesChecklistStorage.ts";

type Store = Pick<Storage, "getItem" | "setItem">;

export const BCF_KEPT_OTHERS = "Another window saved changes to the BCF topics while this one was open. They were kept and are shown with your change.";
export const BCF_TOPIC_GONE = "That BCF topic is no longer in the project store. Nothing was changed; the topics are shown as they are stored now.";
export const CAPABILITIES_KEPT_OTHERS = "Another window ticked other items while this one was open. Those ticks were kept and are shown with yours.";
export const FEDERATION_NEWER_COPY = "The saved alignment changed in another window, so this alignment was not saved and the newer one was kept. The newer saved alignment is shown now; calculate and save again if yours is still needed.";
export const LOCATION_NEWER_COPY = "This part's location details changed in another window, so yours were not saved and the newer ones were kept. The newer details are shown below. Save again to replace them with what is in the box.";

// ---- the single-record rule: refuse a write over bytes this window did not read (singleRecordGuard.ts) ----------------------------------------------

export { CAMERA_NEWER_COPY, rememberRead, writeUnlessChangedElsewhere, type CheckedWrite } from "./singleRecordGuard.ts";

// ---- BCF issues (merge) -------------------------------------------------------------------------------------------------------------------------

export type BcfChange =
  | { kind: "create"; issue: BcfIssue }
  | { kind: "comment"; guid: string; comment: { author: string; text: string } }
  | { kind: "import"; incoming: BcfIssueStore };
export type BcfSave = { store: BcfIssueStore; issuesBefore: number; keptOthers: boolean };

function mergeRootFiles(current: BcfIssueStore["rootFiles"], incoming: BcfIssueStore["rootFiles"]) {
  const files = new Map(current.map(file => [file.path.toLowerCase(), file]));
  for (const file of incoming) if (!files.has(file.path.toLowerCase())) files.set(file.path.toLowerCase(), file);
  return [...files.values()];
}

/**
 * Apply one change to the BCF store as it is stored now and save it. `shown` is the store this window was showing; `keptOthers` says the stored store was not that, so another
 * window's work is in the result. Throws (with a plain sentence) and leaves the stored bytes as they were when the stored bytes cannot be read, the topic is gone or the save is refused.
 */
export function applyBcfChange(storage: Store, projectId: string, shown: BcfIssueStore, change: BcfChange): BcfSave {
  const stored = loadBcfIssueStore(projectId, storage);
  let next: BcfIssueStore;
  if (change.kind === "create") next = { ...stored, issues: [change.issue, ...stored.issues.filter(issue => issue.guid !== change.issue.guid)] };
  else if (change.kind === "comment") {
    const topic = stored.issues.find(issue => issue.guid === change.guid);
    if (!topic) throw Error(BCF_TOPIC_GONE);
    const updated = addBcfComment(topic, change.comment);
    next = { ...stored, issues: stored.issues.map(issue => issue.guid === change.guid ? updated : issue) };
  } else next = { issues: mergeBcfIssues(stored.issues, change.incoming.issues), rootFiles: mergeRootFiles(stored.rootFiles, change.incoming.rootFiles) };
  saveBcfIssueStore(projectId, next, storage);
  return { store: loadBcfIssueStore(projectId, storage), issuesBefore: stored.issues.length, keptOthers: JSON.stringify(stored) !== JSON.stringify(shown) };
}

// ---- capabilities checklist (merge) -------------------------------------------------------------------------------------------------------------

const sameChecks = (a: CapabilityChecklistChecks, b: CapabilityChecklistChecks) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) if ((a[key] ?? false) !== (b[key] ?? false)) return false;
  return true;
};

/** Set one tick on the checklist as it is stored now and save it; `keptOthers` says the stored ticks were not the ones this window was showing. Throws when the storage refuses the write. */
export function applyCapabilityTick(storage: Store, projectId: string, shown: CapabilityChecklistChecks, id: string, checked: boolean): { checks: CapabilityChecklistChecks; keptOthers: boolean } {
  const stored = readCapabilitiesChecklist(projectId, storage).checks;
  const checks = { ...stored, [id]: checked };
  storage.setItem(capabilitiesChecklistStorageKey(projectId), JSON.stringify(checks));
  return { checks, keptOthers: !sameChecks(stored, shown) };
}
