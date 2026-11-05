// B-12 "Stale writer cannot silently overwrite a newer revision", for the 3D review records saved by ModelReviewControls.
// The plain writers in modelIssues.ts, modelComparison.ts and modelPresentation.ts check only that the stored bytes parse and then replace
// the record with the list or value this window holds. A window that opened before another writer saved therefore wiped that writer's work.
//   issues and revision history: the change is applied to the record as it is stored NOW (read again at write time), so nothing another
//     window saved is lost and nothing this window did is lost; the screen is handed what was stored.
//   presentation record: the write is refused when the stored record is not the one this window built its change on (typed review
//     decisions must be made on the newest record); the stored bytes stay as they were and the window is handed the newer record.
// The viewer appearance has the same guard inside saveAppearance (buildingAppearance.ts, through lastSeenStoredBytes.ts).
import {
  addModelIssueComment, modelIssueArchive, modelIssueStorageKey, parseModelIssueArchive, updateModelIssue,
  type ModelIssue, type ModelIssueStatus,
} from "./modelIssues.ts";
import { modelRevisionArchive, modelRevisionStorageKey, parseModelRevisionArchive, type ModelRevision } from "./modelComparison.ts";
import { modelPresentationArchive, modelPresentationStorageKey, parseModelPresentation, type ModelPresentation } from "./modelPresentation.ts";

type Store = Pick<Storage, "getItem" | "setItem">;
const KEEP_REVISIONS = 20; // the history cap the screen has always used

export const ISSUES_NOT_SAVED = "This browser could not save the issue. Existing issue data is unchanged.";
export const REVISION_NOT_SAVED = "This browser could not save the model revision.";
export const ISSUES_KEPT_OTHERS = "Another window saved changes to the issues while this one was open. They were kept and are shown with your change.";
export const REVISIONS_KEPT_OTHERS = "Another window saved revisions while this one was open. They were kept and are listed with yours.";
export const PRESENTATION_NEWER_COPY = "The presentation changed in another window, so this change was not saved and the newer copy was kept. The newer copy is shown now; add your comment or decision again if it is still needed.";

export type ModelIssueChange =
  | { kind: "create"; issue: ModelIssue }
  | { kind: "comment"; issueId: string; comment: { author: string; text: string }; id: string; now: string }
  | { kind: "update"; issueId: string; change: { title?: string; status?: ModelIssueStatus; dueDate?: string | null }; now: string };
export type ModelIssueSave = { saved: true; issues: ModelIssue[]; keptOthers: boolean } | { saved: false; message: string };
export type ModelRevisionSave = { saved: true; revisions: ModelRevision[]; keptOthers: boolean } | { saved: false; message: string };
export type ModelPresentationSave = { saved: true } | { saved: false; current: ModelPresentation | null };

function nextIssues(stored: ModelIssue[], change: ModelIssueChange): ModelIssue[] {
  if (change.kind === "create") return [change.issue, ...stored.filter(issue => issue.id !== change.issue.id)];
  if (change.kind === "comment") return addModelIssueComment(stored, change.issueId, change.comment, { id: change.id, now: change.now });
  return updateModelIssue(stored, change.issueId, change.change, change.now);
}

/**
 * Apply one change (a new issue, a comment, a status or due date) to the issue list as it is stored now, and save it.
 * `shown` is the list this window was showing; `keptOthers` says the stored list was not that, so another writer's work is in the result.
 * Unreadable stored bytes, or a storage that refuses the write, leave the stored bytes as they were.
 */
export function applyModelIssueChange(storage: Store | null, projectId: string, shown: readonly ModelIssue[], change: ModelIssueChange): ModelIssueSave {
  if (!storage) return { saved: false, message: ISSUES_NOT_SAVED };
  let key: string, stored: ModelIssue[];
  try {
    key = modelIssueStorageKey(projectId);
    const raw = storage.getItem(key);
    stored = raw === null ? [] : parseModelIssueArchive(raw, projectId);
  } catch { return { saved: false, message: ISSUES_NOT_SAVED }; }
  let next: ModelIssue[];
  try { next = nextIssues(stored, change); }
  catch (error) { return { saved: false, message: error instanceof Error ? error.message : "The issue could not be saved." }; }
  try { storage.setItem(key, modelIssueArchive(projectId, next)); }
  catch { return { saved: false, message: ISSUES_NOT_SAVED }; }
  return { saved: true, issues: next, keptOthers: JSON.stringify(stored) !== JSON.stringify(shown) };
}

/** Add one revision to the history as it is stored now (newest first, capped at 20) and save it; `keptOthers` as for the issues. */
export function addModelRevision(storage: Store | null, projectId: string, sceneId: string, shown: readonly ModelRevision[], revision: ModelRevision): ModelRevisionSave {
  if (!storage) return { saved: false, message: REVISION_NOT_SAVED };
  let key: string, stored: ModelRevision[];
  try {
    key = modelRevisionStorageKey(projectId, sceneId);
    const raw = storage.getItem(key);
    stored = raw === null ? [] : parseModelRevisionArchive(raw, projectId, sceneId);
  } catch { return { saved: false, message: REVISION_NOT_SAVED }; }
  const next = [revision, ...stored.filter(item => item.id !== revision.id)].slice(0, KEEP_REVISIONS);
  try { storage.setItem(key, modelRevisionArchive(projectId, sceneId, next)); }
  catch { return { saved: false, message: REVISION_NOT_SAVED }; }
  return { saved: true, revisions: next, keptOthers: JSON.stringify(stored) !== JSON.stringify(shown) };
}

/**
 * Save a presentation record only when what is stored is the record `basedOn` (null: this window saw none). Otherwise the stored bytes are
 * left alone and `current` is the newer record, for the window to show. `current` is null when the failure is not a newer copy (unreadable
 * bytes, a record for another revision, a storage that refuses the write).
 */
export function saveModelPresentationChecked(storage: Store | null, record: ModelPresentation, basedOn: ModelPresentation | null): ModelPresentationSave {
  try {
    if (!storage) return { saved: false, current: null };
    const archive = modelPresentationArchive(record);
    const key = modelPresentationStorageKey({ projectId: record.projectId, documentId: record.documentId, sourceSha256: record.sourceSha256, sceneId: record.sceneId, sceneSha256: record.sceneSha256 });
    const existing = storage.getItem(key);
    if (existing !== null) {
      const current = parseModelPresentation(existing);
      if (current.projectId !== record.projectId || current.documentId !== record.documentId || current.sourceSha256 !== record.sourceSha256 ||
          current.sceneId !== record.sceneId || current.sceneSha256 !== record.sceneSha256) return { saved: false, current: null };
      if (basedOn === null || modelPresentationArchive(current) !== modelPresentationArchive(basedOn)) return { saved: false, current };
    }
    storage.setItem(key, archive);
    return { saved: true };
  } catch { return { saved: false, current: null }; }
}
