import type { NccMatch } from './assistant/nccReferences';
import { readNccMatches } from './assistant/nccResultReferences.ts';
import { create } from "zustand";
import { browserSingleton } from './browserSingleton.ts';

export type AssistantReviewRequest = {
  id: string;
  /** The project that created this request. A shared source hash is not a project identity. */
  projectId: string;
  documentId: string;
  sha256: string;
  page: number;
  focus: string;
};

/** A review can cross a shared document only when it also belongs to the active project. */
export function reviewMatchesSource(
  request: AssistantReviewRequest,
  binary: { documentId: string; sha256: string } | null,
  pageCount: number,
  projectId: string,
) {
  return !!binary && typeof projectId === "string" && projectId.length > 0 && request.projectId === projectId
    && request.documentId === binary.documentId && request.sha256 === binary.sha256
    && Number.isInteger(request.page) && request.page >= 1 && request.page <= pageCount;
}

/**
 * Session UI is shared by the browser tab, while drafts and selected code excerpts are project
 * data. Read them only through this guard so a project switch cannot show or send another
 * project's unfinished composer state. Older saved UI records have no project id and fail closed.
 */
export type AssistantProjectUi = {
  draft: string;
  nccReferences: NccMatch[];
};

function emptyAssistantProjectUi(): AssistantProjectUi {
  // Keep the result mutable for callers without letting one caller mutate another project's fallback.
  return { draft: "", nccReferences: [] };
}

export function assistantUiForProject(
  state: Pick<LiveAssistantUiState, "draft" | "draftProjectId" | "nccReferences">,
  projectId: string,
): AssistantProjectUi {
  if (typeof projectId !== "string" || projectId.length === 0 || state.draftProjectId !== projectId)
    return emptyAssistantProjectUi();
  return {
    draft: typeof state.draft === "string" ? state.draft : "",
    nccReferences: readNccMatches(state.nccReferences).slice(0, 6),
  };
}

/** A deliberately tiny storage contract keeps project-composer tests browser independent. */
export type AssistantUiStorage = Readonly<{
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}>;

const UI_KEY = 'xray:assistant-tab-ui:v1';
const PROJECT_UI_KEY_PREFIX = 'xray:assistant-project-ui:v1:';

function validProjectId(projectId: unknown): projectId is string {
  return typeof projectId === "string" && projectId.length > 0 && projectId.length <= 200;
}

/** This key is project-owned even when two projects deliberately share a source document/hash. */
export function assistantProjectUiStorageKey(projectId: string): string | null {
  return validProjectId(projectId) ? `${PROJECT_UI_KEY_PREFIX}${encodeURIComponent(projectId)}` : null;
}

function normalizedProjectUi(value: unknown): AssistantProjectUi {
  const record = value && typeof value === "object" ? value as { draft?: unknown; nccReferences?: unknown } : null;
  return {
    draft: typeof record?.draft === "string" && record.draft.length <= 100000 ? record.draft : "",
    nccReferences: readNccMatches(record?.nccReferences).slice(0, 6),
  };
}

function browserSessionStorage(): AssistantUiStorage | null {
  try {
    return typeof window === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** Read only the named project's saved composer state. Missing, malformed and legacy records fail closed. */
export function readAssistantProjectUi(
  projectId: string,
  storage: AssistantUiStorage | null | undefined = browserSessionStorage(),
): AssistantProjectUi {
  const key = assistantProjectUiStorageKey(projectId);
  if (!key || !storage) return emptyAssistantProjectUi();
  try {
    return normalizedProjectUi(JSON.parse(storage.getItem(key) || "null"));
  } catch {
    return emptyAssistantProjectUi();
  }
}

/** Persist a small, validated composer snapshot beneath its project identity. */
export function writeAssistantProjectUi(
  projectId: string,
  ui: AssistantProjectUi,
  storage: AssistantUiStorage | null | undefined = browserSessionStorage(),
): void {
  const key = assistantProjectUiStorageKey(projectId);
  if (!key || !storage) return;
  try {
    storage.setItem(key, JSON.stringify(normalizedProjectUi(ui)));
  } catch {
    // Keeping the live state is still safer than a failed storage write.
  }
}

/**
 * Prefer the currently displayed project's live state. On a project switch read only that
 * project's own persisted composer snapshot, never the tab's prior global draft.
 */
export function assistantUiForStoredProject(
  state: Pick<LiveAssistantUiState, "draft" | "draftProjectId" | "nccReferences">,
  projectId: string,
  storage: AssistantUiStorage | null | undefined = browserSessionStorage(),
): AssistantProjectUi {
  return state.draftProjectId === projectId
    ? assistantUiForProject(state, projectId)
    : readAssistantProjectUi(projectId, storage);
}

/** Capture this before any assistant-owned asynchronous workflow writes to the studio store. */
export type AssistantProjectScopeState = Readonly<{ job: Readonly<{ id: string }> }>;

/** A delayed assistant result can only write while the project that started it is still active. */
export function assistantProjectScopeMatches(
  state: AssistantProjectScopeState,
  projectId: string,
): boolean {
  return validProjectId(projectId) && state.job.id === projectId;
}

/** Return a pending review only for the project that created it. */
export function assistantReviewForProject(
  review: AssistantReviewRequest | null | undefined,
  projectId: string,
): AssistantReviewRequest | null {
  return review && typeof projectId === "string" && projectId.length > 0 && review.projectId === projectId
    ? review
    : null;
}

function restoredUi(): {open:boolean;draft:string;draftProjectId:string|null;nccReferences:NccMatch[]} {
  try {
    const value = typeof window === 'undefined' ? null : JSON.parse(sessionStorage.getItem(UI_KEY) || 'null');
    const draftProjectId = validProjectId(value?.draftProjectId) ? value.draftProjectId : null;
    const ui = normalizedProjectUi(value);
    // Migrate the previous tab-wide snapshot only when it already names its owner. A legacy
    // record without a project id stays unreadable, rather than being guessed into a new project.
    if (draftProjectId) writeAssistantProjectUi(draftProjectId, ui, sessionStorage);
    return { nccReferences: ui.nccReferences, open: value?.open === true, draft: ui.draft, draftProjectId };
  } catch { return {open:false,draft:'',draftProjectId:null,nccReferences:[]}; }
}
export type LiveAssistantUiState = {
  nccReferences: NccMatch[];
  open: boolean;
  draft: string;
  draftProjectId: string|null;
  guide: boolean;
  review: AssistantReviewRequest | null;
};

const runtime = browserSingleton('xray.live-assistant-ui.v1', () => create<LiveAssistantUiState>(() => ({ ...restoredUi(), guide: false, review: null })));
export const useLiveAssistant = runtime.value;
if (runtime.created && typeof window !== 'undefined') useLiveAssistant.subscribe((state,previous) => {
  if (state.open===previous.open && state.draft===previous.draft && state.draftProjectId===previous.draftProjectId && state.nccReferences===previous.nccReferences) return;
  // Keep draft and visibility within this tab; project chat history stays in IndexedDB.
  try { sessionStorage.setItem(UI_KEY,JSON.stringify({open:state.open,draft:state.draft,draftProjectId:state.draftProjectId,nccReferences:state.nccReferences})); } catch { /* Retain the live draft if browser storage is unavailable. */ }
  if (state.draftProjectId) writeAssistantProjectUi(state.draftProjectId, assistantUiForProject(state, state.draftProjectId));
});
