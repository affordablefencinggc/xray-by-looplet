import { appendJobRevision } from "../evidenceCommands.ts";
import type { FencingJob } from "../domain.ts";
import type { ArchitectProject } from "./model.ts";
import { changeServiceBook, routeLength, type ServiceBook, type ServiceChange } from "./serviceBook.ts";
import { saveFencingJob } from "../persistence.ts";

import { isReadOnlyWindow } from "../persistence/readOnlyWindow.ts";

export class ServiceWriteConflict extends Error {}

/** Validate, compare stored bytes, then publish to the store only on success.
 * No optimistic edit, rollback write or independent side database. */
export function persistRouteChange(
  state: { job: FencingJob; lastSavedJobRaw: string | null; persistenceHydrated: boolean; persistenceRecoveryBlocked: boolean; hydrationStatus: string },
  project: ArchitectProject, expected: ServiceBook | undefined, change: ServiceChange,
  storage?: Parameters<typeof saveFencingJob>[1],
) {
  if (isReadOnlyWindow()) throw Error("This window is read-only. Change routes in the editing window.");
  if (!state.persistenceHydrated || state.persistenceRecoveryBlocked || state.hydrationStatus !== "ready")
    throw Error("Wait for the project to finish restoring before changing routes.");
  if (state.job.id !== project.id || JSON.stringify(state.job.serviceBook) !== JSON.stringify(expected))
    throw Error("The project or saved routes changed. Reopen Coordinate services.");
  const serviceBook = changeServiceBook(state.job.serviceBook, change, project);
  const summary = {accept: "Saved", remove: "Removed", undo: "Undid changes to", redo: "Redid changes to"}[change.kind];
  const job = appendJobRevision({ ...state.job, serviceBook }, {
    entityType: "job", entityId: state.job.id, action: "update",
    summary: `${summary} service routes. Active set has ${serviceBook.current?.routes.length ?? 0} routes and ${routeLength(serviceBook.current)} mm of draft centreline.`,
  });
  const result = saveFencingJob(job, storage, { expectedRaw: state.lastSavedJobRaw });
  if (!result.ok && result.stale) throw new ServiceWriteConflict(result.error ?? "A newer revision is stored. Reload before editing.");
  if (!result.ok || !result.raw) throw Error(result.error ?? "Could not confirm saved service routes.");
  return { job, lastSavedJobRaw: result.raw, lastSavedJobRevision: job.revision, persistenceError: null };
}
