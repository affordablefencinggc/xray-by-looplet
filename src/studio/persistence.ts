import { STORAGE_FULL_SENTENCE, isQuotaError } from "../lib/storageErrors.ts";
import {
  JOB_SCHEMA_VERSION,
  LEGACY_JOB_SCHEMA_VERSION,
  fencingJobSchema,
  parseFencingJob,
  type FencingJob,
} from "./domain.ts";
import { commitStagedWrite, stageJournalledWrite } from "./persistence/recoveryJournal.ts";
import { beginMigrationAudit, markMigrationApplied } from "./persistence/migrationAudit.ts";
import { readRegistryStrict, shelfKey } from "./projectRegistry.ts";

export const FENCING_JOB_STORAGE_KEY = "xray:fencing-job:v2";
export const LEGACY_FENCING_JOB_STORAGE_KEY = "xray:fencing-job:v1";

export type JobLoadResult = {
  job: FencingJob | null;
  error: string | null;
  /** The exact stored text this result was parsed from; null when nothing was stored. */
  raw: string | null;
};

export type JobPersistenceResult = {
  ok: boolean;
  error: string | null;
  /** True when the write was refused because storage no longer holds the bytes the writer expected. */
  stale?: boolean;
  /** The serialized bytes written on success, so the caller can track the stored revision. */
  raw?: string | null;
};

export type JobSaveOptions = {
  /**
   * Compare-and-swap guard: the exact bytes the caller last loaded or wrote (null for an empty slot).
   * When provided and storage now holds different bytes, the write is refused so a stale
   * window cannot silently overwrite a newer revision. Omit to skip the guard.
   */
  expectedRaw?: string | null;
  /**
   * Runs after the new bytes and the in-flight recovery journal are stored, before the journal
   * is committed. A throw leaves the save uncommitted so startup playback can roll it back.
   */
  beforeCommit?: () => void;
};

export const STALE_PROJECT_WRITE_MESSAGE =
  "A newer revision of this project was saved by another window. This window's change was not written so the newer revision is preserved. Reload the latest revision to continue, or download this window's unsaved revision first.";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The stored project text a load would parse: the v2 record, else the legacy record. */
function readStoredJobText(storage: StorageLike): string | null {
  return storage.getItem(FENCING_JOB_STORAGE_KEY) ?? storage.getItem(LEGACY_FENCING_JOB_STORAGE_KEY);
}

export function loadFencingJob(storage: StorageLike | null = browserStorage()): JobLoadResult {
  if (!storage) return { job: null, error: null, raw: null };

  let raw: string | null;
  try {
    raw = readStoredJobText(storage);
  } catch (error) {
    return { job: null, error: `Could not read the saved project: ${messageOf(error)}`, raw: null };
  }
  if (raw === null) return { job: null, error: null, raw: null };

  let candidate: unknown;
  try {
    candidate = JSON.parse(raw);
  } catch {
    return { job: null, error: "The saved project is not valid JSON.", raw };
  }

  if (typeof candidate !== "object" || candidate === null) {
    return { job: null, error: "The saved project is not an object.", raw };
  }

  const version = (candidate as { schemaVersion?: unknown }).schemaVersion;
  if (version !== JOB_SCHEMA_VERSION && version !== LEGACY_JOB_SCHEMA_VERSION) {
    return {
      job: null,
      error: `${typeof version === "number" && version > JOB_SCHEMA_VERSION ? "This project was saved by a newer version of X-Ray." : "This project was saved in a format this version of X-Ray does not read."} Unsupported project schema version ${String(version)}; expected ${JOB_SCHEMA_VERSION}.`,
      raw,
    };
  }

  try {
    return { job: parseFencingJob(candidate), error: null, raw };
  } catch {
    return { job: null, error: "The saved project failed validation and was not loaded.", raw };
  }
}

export function saveFencingJob(
  job: FencingJob,
  storage: StorageLike | null = browserStorage(),
  options: JobSaveOptions = {},
): JobPersistenceResult {
  if (!storage) return { ok: false, error: "Browser storage is unavailable." };

  // Persist the backward-compatible project default even when a caller passes a
  // legacy-shaped in-memory job that has not yet been loaded through parseFencingJob.
  const parsed = fencingJobSchema.safeParse({ ...job, disciplineId: job.disciplineId ?? "auto" });
  if (!parsed.success) {
    return { ok: false, error: "The project failed validation and was not saved." };
  }

  if (options.expectedRaw !== undefined) {
    // Compare-and-swap immediately before the write: never replace bytes this writer has not seen.
    let current: string | null;
    try {
      current = readStoredJobText(storage);
    } catch (error) {
      return { ok: false, error: `Could not read the saved project before saving: ${messageOf(error)}` };
    }
    if (current !== options.expectedRaw) return { ok: false, stale: true, error: STALE_PROJECT_WRITE_MESSAGE };
  }

  try {
    const serialized = JSON.stringify(parsed.data);
    // B-14: the first v2 write of a project that was loaded from the legacy record is audited before anything changes.
    let migrationAuditId: string | null = null;
    try {
      const legacyRaw = storage.getItem(LEGACY_FENCING_JOB_STORAGE_KEY);
      if (storage.getItem(FENCING_JOB_STORAGE_KEY) === null && legacyRaw !== null) {
        const legacy = JSON.parse(legacyRaw) as { id?: unknown; schemaVersion?: unknown };
        if (legacy.schemaVersion === LEGACY_JOB_SCHEMA_VERSION && legacy.id === parsed.data.id)
          migrationAuditId = beginMigrationAudit(storage, { projectId: parsed.data.id, legacyKey: LEGACY_FENCING_JOB_STORAGE_KEY, legacyRaw,
            fromVersion: LEGACY_JOB_SCHEMA_VERSION, toVersion: JOB_SCHEMA_VERSION, serialized, resultRevision: parsed.data.revision, now: new Date().toISOString() });
      }
    } catch (error) {
      return { ok: false, error: `The migration audit could not be recorded, so the legacy project was not upgraded. ${messageOf(error)}` };
    }
    const staged = stageJournalledWrite({
      storage,
      projectId: parsed.data.id,
      operation: "save-project",
      targetKey: FENCING_JOB_STORAGE_KEY,
      next: serialized,
      now: new Date(),
    });
    if (staged.status !== "staged") return { ok: false, error: staged.reason };
    if (storage.getItem(FENCING_JOB_STORAGE_KEY) !== serialized)
      return { ok: false, error: "The project save could not be verified. Keep this window open and retry saving; the open work has been retained." };
    try {
      options.beforeCommit?.();
    } catch (error) {
      return { ok: false, error: `Project save was interrupted before its recovery journal committed. ${messageOf(error)}` };
    }
    commitStagedWrite(storage, new Date());
    if (migrationAuditId) { try { markMigrationApplied(storage, parsed.data.id, migrationAuditId); } catch { /* the pending entry already names the original and result hashes */ } }
    return { ok: true, error: null, raw: serialized };
  } catch (error) {
    return { ok: false, error: `Could not save the project: ${messageOf(error)}` };
  }
}

/** Establish a durable identity before any project-scoped library can be written. */
export function loadOrCreateProject(fallback: FencingJob, storage: StorageLike | null = browserStorage()): JobLoadResult {
  const loaded = loadFencingJob(storage);
  if (loaded.job || loaded.error) return loaded;
  if (!storage) return { job: null, error: "Browser storage is unavailable.", raw: null };

  // Only an absent main AND legacy record permits shelf recovery. Never replace a valid
  // current project (even an empty one), or reinterpret unreadable active bytes as absence.
  let candidate = fallback;
  try {
    const entries = readRegistryStrict(storage).entries.filter(entry => !entry.archived && !entry.deletedAt);
    const jobs = entries.map(entry => {
      const raw = storage.getItem(shelfKey(entry.id));
      if (raw === null) throw Error(`The saved record for “${entry.name}” (${entry.id}) is missing.`);
      let job: FencingJob;
      try { job = parseFencingJob(raw); }
      catch { throw Error(`The saved record for “${entry.name}” (${entry.id}) is unreadable or invalid.`); }
      if (job.id !== entry.id || job.revision !== entry.revision)
        throw Error(`The saved record for “${entry.name}” (${entry.id}) does not match its library identity and revision.`);
      return job;
    });
    if (jobs.length > 1)
      throw Error(`The active project record is missing and ${jobs.length} saved projects are available. X-Ray cannot safely choose which project to resume.`);
    candidate = jobs[0] ?? fallback;
  } catch (error) {
    return {
      job: null,
      error: `${messageOf(error)} Saved projects have been preserved. Recover the intended active project record, then retry loading saved project.`,
      raw: null,
    };
  }
  // The slot must still be empty at write time; a window that initialised first keeps its record.
  // The normal writer verifies its readback. Retain any shelf as a recovery copy.
  const saved = saveFencingJob(candidate, storage, { expectedRaw: null });
  if (!saved.ok && !saved.stale) return { job: null, error: saved.error, raw: null };
  return loadFencingJob(storage);
}

export async function loadOrCreateBrowserProject(fallback: FencingJob): Promise<JobLoadResult> {
  // Serialize first-open windows, then re-read inside the lock. Normal editing
  // remains governed by the existing persistence path, not this initialization lock.
  if (typeof navigator !== "undefined" && navigator.locks)
    return navigator.locks.request("xray:project-initialization", () => loadOrCreateProject(fallback));
  return loadOrCreateProject(fallback);
}

export function clearFencingJob(
  storage: StorageLike | null = browserStorage(),
): JobPersistenceResult {
  if (!storage) return { ok: false, error: "Browser storage is unavailable." };
  try {
    storage.removeItem(FENCING_JOB_STORAGE_KEY);
    storage.removeItem(LEGACY_FENCING_JOB_STORAGE_KEY);
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error: `Could not clear the project: ${messageOf(error)}` };
  }
}

function messageOf(error: unknown): string {
  const detail = error instanceof Error ? error.message : String(error);
  // A full browser is said in words first; the technical detail follows so a support person can still see it.
  return isQuotaError(error) ? `${STORAGE_FULL_SENTENCE} (${detail})` : detail;
}
