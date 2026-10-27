import { storageWriteFailure } from "../lib/storageFailure.ts";

/**
 * Project-owned display and measurement choices.
 *
 * These settings change how a drawing is presented or traced, so an unqualified browser-wide
 * preference would let one project's context appear in another project's workspace. Keep the
 * small record separate from the project document itself: it is device-local UI state, while the
 * project record remains an evidence and revision document.
 */
export type ProjectWorkspaceSettings = {
  projectId: string;
  skin: "navy" | "paper";
  snappingEnabled: boolean;
  showSrc: boolean;
  showMan: boolean;
};

export type ProjectWorkspaceSettingsValue = Omit<ProjectWorkspaceSettings, "projectId">;

export const DEFAULT_PROJECT_WORKSPACE_SETTINGS: Readonly<ProjectWorkspaceSettingsValue> = {
  skin: "paper",
  snappingEnabled: true,
  showSrc: true,
  showMan: true,
};

const KEY_PREFIX = "xray:project-workspace-settings:v1:";

type ReadStorage = Pick<Storage, "getItem">;
type WriteStorage = Pick<Storage, "setItem">;

function validProjectId(projectId: string): string {
  const normalized = projectId.trim();
  if (!normalized) throw Error("Choose a project before changing its workspace settings.");
  return normalized;
}

export function projectWorkspaceSettingsKey(projectId: string): string {
  return `${KEY_PREFIX}${encodeURIComponent(validProjectId(projectId))}`;
}

export function projectWorkspaceSettingsDefaults(): ProjectWorkspaceSettingsValue {
  return { ...DEFAULT_PROJECT_WORKSPACE_SETTINGS };
}

/**
 * Return device-local settings only when both the storage key and payload claim the same project.
 * Corrupt, old or forged records fail closed to neutral defaults rather than reusing another
 * project's display state.
 */
export function readProjectWorkspaceSettings(
  projectId: string,
  storage: ReadStorage | null,
): ProjectWorkspaceSettingsValue {
  const normalizedProjectId = validProjectId(projectId);
  if (!storage) return projectWorkspaceSettingsDefaults();
  try {
    const raw = storage.getItem(projectWorkspaceSettingsKey(normalizedProjectId));
    if (!raw) return projectWorkspaceSettingsDefaults();
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return projectWorkspaceSettingsDefaults();
    const record = value as Partial<ProjectWorkspaceSettings>;
    if (
      record.projectId !== normalizedProjectId ||
      (record.skin !== "paper" && record.skin !== "navy") ||
      typeof record.snappingEnabled !== "boolean" ||
      typeof record.showSrc !== "boolean" ||
      typeof record.showMan !== "boolean"
    )
      return projectWorkspaceSettingsDefaults();
    return {
      skin: record.skin,
      snappingEnabled: record.snappingEnabled,
      showSrc: record.showSrc,
      showMan: record.showMan,
    };
  } catch {
    return projectWorkspaceSettingsDefaults();
  }
}

/**
 * Persist only a complete record that declares the same project as its scoped key. Callers pass
 * the active project identity captured synchronously with the UI action.
 */
export function saveProjectWorkspaceSettings(
  projectId: string,
  value: ProjectWorkspaceSettingsValue,
  storage: WriteStorage | null,
): void {
  const normalizedProjectId = validProjectId(projectId);
  if (!storage) throw Error("Workspace settings storage is unavailable.");
  if (
    (value.skin !== "paper" && value.skin !== "navy") ||
    typeof value.snappingEnabled !== "boolean" ||
    typeof value.showSrc !== "boolean" ||
    typeof value.showMan !== "boolean"
  )
    throw Error("Workspace settings are invalid.");
  storage.setItem(
    projectWorkspaceSettingsKey(normalizedProjectId),
    JSON.stringify({ projectId: normalizedProjectId, ...value } satisfies ProjectWorkspaceSettings),
  );
}

export type ProjectWorkspaceSettingsUpdate = {
  /** What to show now: the stored choices with this one change applied. Applies on screen even when it could not be stored. */
  value: ProjectWorkspaceSettingsValue;
  saved: boolean;
  /** In words, when the change was not stored (the browser is full or refuses the write); null when it was. */
  error: string | null;
};

/**
 * Applies ONE change to a project's choices. The stored record is read again immediately before the write and only the changed fields are replaced, so a window
 * that was away (taken over by another window and then taken back) cannot put its older copy of the other fields over what the other window saved (B-12).
 * A failed write is reported in words and leaves the stored bytes as they were (B-13).
 */
export function updateProjectWorkspaceSettings(
  projectId: string,
  patch: Partial<ProjectWorkspaceSettingsValue>,
  storage: (ReadStorage & WriteStorage) | null,
): ProjectWorkspaceSettingsUpdate {
  const normalizedProjectId = validProjectId(projectId);
  const value: ProjectWorkspaceSettingsValue = { ...readProjectWorkspaceSettings(normalizedProjectId, storage), ...patch };
  try {
    saveProjectWorkspaceSettings(normalizedProjectId, value, storage);
    return { value, saved: true, error: null };
  } catch (error) {
    return { value, saved: false, error: storageWriteFailure("This setting", storage ? error : Error("Workspace settings storage is unavailable.")) };
  }
}

/** Browser storage is optional so server rendering and privacy-restricted contexts stay usable. */
export function browserProjectWorkspaceSettingsStorage(): (ReadStorage & WriteStorage) | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
