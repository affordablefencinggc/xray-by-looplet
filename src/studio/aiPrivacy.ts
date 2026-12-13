/**
 * Per-project "AI off" switch and plain-English Data-Flow Statement.
 *
 * When enabled for a project (`xray:ai-off:<projectId>`), every outbound AI call
 * (Live Assistant chat turns & status probes, AI Material Review, AI Layout Proposals,
 * AI Render Visualisations, and Voice) is stopped locally before any network request
 * is dispatched, so zero drawing or project bytes leave this machine for AI services.
 */

export const AI_OFF_KEY_PREFIX = "xray:ai-off:";

export const AI_OFF_MESSAGE =
  "AI is turned off for this project (Settings → Administration). Zero drawing or project bytes were sent. Turn AI back on in Settings to use AI features.";

export const AI_DATA_FLOW_STATEMENT = {
  title: "AI privacy & data flow",
  summary:
    "When AI is turned off for this project, zero drawing files, project records, images, or prompts leave this machine for any AI service. All local tools — Drawings, Takeoff, Design, 3D viewer, Estimate, Checks, local 3D tracing, and file exports — continue to work locally.",
  whenAiOn:
    "When AI is on and you actively trigger an AI feature, X-Ray sends only the data required for that request to the selected external AI provider:",
  providers: [
    {
      name: "Google Gemini",
      uses: "Live Assistant (when Gemini is selected), AI Drawing / Material Review (selected sheet renders), AI Layout Proposals (text brief and envelope dimensions), and AI Render Visualisations (captured 3D viewport image and appearance notes).",
    },
    {
      name: "MiniMax",
      uses: "Live Assistant (when MiniMax is selected) — conversation messages, tool receipts, and any sheet or viewport images attached to your prompt.",
    },
    {
      name: "ChatGPT",
      uses: "Live Assistant when selected. X-Ray passes the conversation, project context, requested tool results, attached images, and explicit web search queries to OpenAI through the local Codex CLI. Browser sign-in is separate from project files.",
    },
  ],
  localOnlyNote:
    "API keys are never stored inside project files or exported backups. Switching AI off applies immediately to this project in this browser.",
} as const;

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const ACTIVE_JOB_STORAGE_KEY = "xray:fencing-job:v2";
let activePrivacyProjectId: string | null = null;
const listeners = new Set<() => void>();
let storageListenerBound = false;

function defaultStorage(): WritableStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function emitAiPrivacyChanged(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      /* isolate listener failures */
    }
  }
}

export function aiOffStorageKey(projectId: string): string {
  return `${AI_OFF_KEY_PREFIX}${encodeURIComponent(projectId)}`;
}

export function setActivePrivacyProjectId(projectId: string | null): void {
  const next = typeof projectId === "string" && projectId.trim() ? projectId.trim() : null;
  if (activePrivacyProjectId === next) return;
  activePrivacyProjectId = next;
  emitAiPrivacyChanged();
}

export function getActivePrivacyProjectId(): string | null {
  return activePrivacyProjectId;
}

function readStoredActiveProjectId(storage: ReadableStorage): string | null {
  try {
    const raw = storage.getItem(ACTIVE_JOB_STORAGE_KEY);
    if (!raw || raw.length > 8 * 1024 * 1024) return null;
    const parsed = JSON.parse(raw) as { id?: unknown };
    return typeof parsed?.id === "string" && parsed.id.trim() ? parsed.id.trim() : null;
  } catch {
    return null;
  }
}

function resolveProjectId(
  projectId: string | null | undefined,
  storage: ReadableStorage,
): string | null {
  if (typeof projectId === "string" && projectId.trim()) return projectId.trim();
  if (activePrivacyProjectId) return activePrivacyProjectId;
  return readStoredActiveProjectId(storage);
}

/**
 * Returns true when AI is turned off for the given project (or the active project when omitted).
 * Fails open to `false` (AI on) only when no project flag is stored or storage is unavailable.
 */
export function isProjectAiOff(
  projectId?: string | null,
  storage: ReadableStorage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  const id = resolveProjectId(projectId, storage);
  if (!id) return false;
  try {
    const encoded = storage.getItem(aiOffStorageKey(id));
    if (encoded === "1" || encoded === "true") return true;
    const rawKey = `${AI_OFF_KEY_PREFIX}${id}`;
    if (rawKey !== aiOffStorageKey(id)) {
      const direct = storage.getItem(rawKey);
      if (direct === "1" || direct === "true") return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Persists the per-project AI-off switch under `xray:ai-off:<projectId>`.
 * Returns true when storage accepted the write (or removal).
 */
export function setProjectAiOff(
  projectId: string,
  off: boolean,
  storage: WritableStorage | null = defaultStorage(),
): boolean {
  const id = typeof projectId === "string" ? projectId.trim() : "";
  if (!id || !storage) return false;
  const key = aiOffStorageKey(id);
  const rawKey = `${AI_OFF_KEY_PREFIX}${id}`;
  try {
    if (off) {
      storage.setItem(key, "1");
    } else {
      storage.removeItem(key);
      if (rawKey !== key) storage.removeItem(rawKey);
    }
    emitAiPrivacyChanged();
    return true;
  } catch {
    return false;
  }
}

export function subscribeAiPrivacy(listener: () => void): () => void {
  listeners.add(listener);
  if (
    !storageListenerBound &&
    typeof window !== "undefined" &&
    typeof window.addEventListener === "function"
  ) {
    storageListenerBound = true;
    window.addEventListener("storage", (event) => {
      if (!event.key || event.key.startsWith(AI_OFF_KEY_PREFIX)) {
        emitAiPrivacyChanged();
      }
    });
  }
  return () => {
    listeners.delete(listener);
  };
}
