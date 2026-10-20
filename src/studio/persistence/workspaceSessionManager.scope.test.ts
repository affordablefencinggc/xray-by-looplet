import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createMemoryLockBackend,
  createMemoryLockBus,
  openWorkspaceLock,
  type LockClock,
  type LockGrant,
  type WebLockBackend,
} from "./workspaceLock.ts";
import { createWorkspaceSessionManager } from "./workspaceSessionManager.ts";

const T0 = "2026-10-20T00:00:00.000Z";

function clockAt(start = T0): LockClock {
  const current = new Date(start);
  return {
    now: () => new Date(current.getTime()),
    every: () => () => {},
    wait: () => Promise.resolve(),
  };
}

/**
 * Mirrors the real Web Locks backend: `release()` only asks the browser to free
 * the lock, and it is not actually free until the grant callback has unwound on
 * a later microtask. The in-memory backend frees synchronously and therefore
 * cannot catch a release-then-open race.
 */
function createDeferredReleaseBackend(): WebLockBackend & { heldCount(): number } {
  let grant: (LockGrant & { settled: boolean }) | null = null;
  return {
    heldCount: () => (grant ? 1 : 0),
    requestExclusive() {
      if (grant) return Promise.resolve(null);
      let settle!: () => void;
      const whenReleased = new Promise<void>((resolve) => { settle = resolve; });
      const current: LockGrant & { settled: boolean } = {
        settled: false,
        release() {
          if (current.settled) return;
          current.settled = true;
          queueMicrotask(() => {
            if (grant === current) grant = null;
            settle();
          });
        },
        whenReleased: () => whenReleased,
      };
      grant = current;
      return Promise.resolve(current);
    },
  };
}

describe("workspace session project scope", () => {
  it("waits for the browser to actually free the Web Lock before opening the next project", async () => {
    const backend = createDeferredReleaseBackend();
    const bus = createMemoryLockBus();
    const clock = clockAt();
    let index = 0;
    const manager = createWorkspaceSessionManager((projectId) => openWorkspaceLock({
      projectId,
      holderId: `tab-${++index}`,
      backend,
      bus,
      clock,
    }));

    const projectA = await manager.acquire("project-a");
    assert.equal(projectA.mode, "exclusive");

    // Regression: opening Project B before the asynchronous Web Locks release
    // completes made the browser report this page's own departing lease as
    // unavailable, so B opened read-only with no foreign holder to name.
    const projectB = await manager.acquire("project-b");
    assert.equal(projectB.projectId, "project-b");
    assert.equal(projectB.mode, "exclusive");
    assert.equal(projectB.foreignHolderId, null);
    assert.equal(backend.heldCount(), 1);

    await manager.release();
    assert.equal(backend.heldCount(), 0);
  });

  it("releases Project A's global workspace lease before Project B opens", async () => {
    const backend = createMemoryLockBackend();
    const bus = createMemoryLockBus();
    const clock = clockAt();
    let index = 0;
    const manager = createWorkspaceSessionManager((projectId) => openWorkspaceLock({
      projectId,
      holderId: `tab-${++index}`,
      backend,
      bus,
      clock,
    }));

    const projectA = await manager.acquire("project-a");
    const projectB = await manager.acquire("project-b");

    assert.equal(projectA.projectId, "project-a");
    assert.equal(projectA.mode, "read-only");
    assert.equal(projectB.projectId, "project-b");
    assert.equal(projectB.mode, "exclusive");
    assert.equal(backend.heldCount(), 1);

    await manager.release();
    assert.equal(backend.heldCount(), 0);
  });

  it("serializes a rapid A-to-B-to-A handoff and leaves only the final project leased", async () => {
    const backend = createMemoryLockBackend();
    const bus = createMemoryLockBus();
    const clock = clockAt();
    let index = 0;
    const manager = createWorkspaceSessionManager((projectId) => openWorkspaceLock({
      projectId,
      holderId: `tab-${++index}`,
      backend,
      bus,
      clock,
    }));

    const [first, second, final] = await Promise.all([
      manager.acquire("project-a"),
      manager.acquire("project-b"),
      manager.acquire("project-a"),
    ]);

    assert.equal(first.projectId, "project-a");
    assert.equal(second.projectId, "project-b");
    assert.equal(final.projectId, "project-a");
    assert.equal(final.mode, "exclusive");
    assert.equal(backend.heldCount(), 1);

    await manager.release();
    assert.equal(backend.heldCount(), 0);
  });

  it("keeps the BroadcastChannel fallback global when another project holds the live workspace", async () => {
    const bus = createMemoryLockBus();
    const clock = clockAt();
    const holder = await openWorkspaceLock({
      projectId: "project-a",
      holderId: "holder-a",
      backend: null,
      bus,
      clock,
    });
    const reader = await openWorkspaceLock({
      projectId: "project-b",
      holderId: "reader-b",
      backend: null,
      bus,
      clock,
      settle: async () => { await holder.pulse(); },
    });

    assert.equal(holder.mode, "exclusive");
    assert.equal(reader.mode, "read-only");
    assert.equal(reader.foreignHolderId, "holder-a");

    holder.release();
    await reader.idle();
    assert.equal(reader.mode, "exclusive");

    reader.release();
  });
});
