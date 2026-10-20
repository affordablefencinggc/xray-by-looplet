import type { WorkspaceLockSession } from "./workspaceLock.ts";

/**
 * Keeps the page's exclusive workspace lease bound to the project currently
 * mounted in Studio. The underlying workspace lock is deliberately global:
 * the browser persists one live workspace record, so two tabs must never edit
 * different shelved projects at the same time.
 *
 * Calls are serialized. A project switch therefore releases the outgoing
 * lease, waits for the browser to actually free it, and only then opens the
 * incoming one. Re-acquiring before the release has completed makes Web Locks
 * report the page's own departing lease as a foreign holder, which strands the
 * workspace in read-only mode with no holder to name or take over from. A
 * React effect from an earlier project cannot overwrite the newer session.
 */
export function createWorkspaceSessionManager(
  open: (projectId: string) => Promise<WorkspaceLockSession>,
) {
  let current: Promise<WorkspaceLockSession> | null = null;
  let queue: Promise<void> = Promise.resolve();

  const enqueue = <T>(work: () => Promise<T>): Promise<T> => {
    const next = queue.then(work, work);
    queue = next.then(() => undefined, () => undefined);
    return next;
  };

  return {
    acquire(projectId: string): Promise<WorkspaceLockSession> {
      return enqueue(async () => {
        const previous = current ? await current : null;
        if (previous?.projectId === projectId) return previous;

        current = null;
        if (previous) {
          previous.release();
          await previous.whenReleased();
        }

        const opening = open(projectId).catch((error: unknown) => {
          if (current === opening) current = null;
          throw error;
        });
        current = opening;
        return await opening;
      });
    },

    release(): Promise<void> {
      return enqueue(async () => {
        const previous = current;
        current = null;
        if (previous) {
          const session = await previous;
          session.release();
          await session.whenReleased();
        }
      });
    },
  };
}
