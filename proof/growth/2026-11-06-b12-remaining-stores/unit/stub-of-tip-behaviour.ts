// The tip's behaviour behind the new function names (test-first evidence): every writer replaces the stored record with the copy the open screen holds.
// This file was copied over src/studio/staleRecordGuards.ts for the red run, then the real module was put back.
import { addBcfComment, mergeBcfIssues, saveBcfIssueStore, loadBcfIssueStore, type BcfIssue, type BcfIssueStore } from "./architect/bcfExchange.ts";
import { capabilitiesChecklistStorageKey, type CapabilityChecklistChecks } from "./capabilitiesChecklistStorage.ts";

type Store = Pick<Storage, "getItem" | "setItem">;
export const BCF_KEPT_OTHERS = "x", BCF_TOPIC_GONE = "That BCF topic is no longer in the project store. Nothing was changed; the topics are shown as they are stored now.", CAPABILITIES_KEPT_OTHERS = "x", FEDERATION_NEWER_COPY = "x", LOCATION_NEWER_COPY = "x", CAMERA_NEWER_COPY = "x";
export function rememberRead(storage: Pick<Storage, "getItem"> | null, key: string): string | null { return storage ? storage.getItem(key) : null; }
export type CheckedWrite = { saved: true } | { saved: false; newer: boolean };
export function writeUnlessChangedElsewhere(storage: Store | null, _key: string, write: () => boolean): CheckedWrite { if (!storage) return { saved: false, newer: false }; try { return write() ? { saved: true } : { saved: false, newer: false }; } catch { return { saved: false, newer: false }; } }
export type BcfChange = { kind: "create"; issue: BcfIssue } | { kind: "comment"; guid: string; comment: { author: string; text: string } } | { kind: "import"; incoming: BcfIssueStore };
export type BcfSave = { store: BcfIssueStore; issuesBefore: number; keptOthers: boolean };
export function applyBcfChange(storage: Store, projectId: string, shown: BcfIssueStore, change: BcfChange): BcfSave {
  loadBcfIssueStore(projectId, storage);   // the tip only checks that the stored bytes parse
  let next: BcfIssueStore;
  if (change.kind === "create") next = { ...shown, issues: [change.issue, ...shown.issues] };
  else if (change.kind === "comment") { const t = shown.issues.find(i => i.guid === change.guid); if (!t) throw Error(BCF_TOPIC_GONE); const u = addBcfComment(t, change.comment); next = { ...shown, issues: shown.issues.map(i => i.guid === change.guid ? u : i) }; }
  else next = { issues: mergeBcfIssues(shown.issues, change.incoming.issues), rootFiles: [...shown.rootFiles, ...change.incoming.rootFiles] };
  saveBcfIssueStore(projectId, next, storage);
  return { store: next, issuesBefore: shown.issues.length, keptOthers: false };
}
export function applyCapabilityTick(storage: Store, projectId: string, shown: CapabilityChecklistChecks, id: string, checked: boolean): { checks: CapabilityChecklistChecks; keptOthers: boolean } {
  const checks = { ...shown, [id]: checked }; storage.setItem(capabilitiesChecklistStorageKey(projectId), JSON.stringify(checks)); return { checks, keptOthers: false };
}
