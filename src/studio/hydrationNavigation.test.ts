import test from "node:test";
import assert from "node:assert/strict";
import { resolvePostHydrationPane, runHydrationWithPaneGuard } from "./hydrationNavigation.ts";
import type { Pane } from "./store.ts";

test("runHydrationWithPaneGuard preserves an explicit user pane switch made while hydratePersistence is still in flight", async () => {
  let pane: Pane = "sheets";
  const listeners = new Set<(p: Pane) => void>();
  const setPane = (next: Pane) => {
    pane = next;
    for (const fn of listeners) fn(next);
  };

  let finishHydrate!: () => void;
  const hydratePromise = new Promise<void>((resolve) => {
    finishHydrate = resolve;
  });

  let observedUserNavigated: boolean | null = null;
  const cleanup = runHydrationWithPaneGuard({
    getPane: () => pane,
    subscribePane: (fn) => {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    hydrate: () => hydratePromise,
    onHydrated: (userNavigatedDuringHydrate) => {
      observedUserNavigated = userNavigatedDuringHydrate;
      const outcome = resolvePostHydrationPane({
        paneParam: null,
        validPane: undefined,
        userNavigatedDuringHydrate,
        currentPane: pane,
        lastPane: "sketch",
        engineerDemoMode: false,
        rolePresetLandingPane: null,
      });
      if (outcome.action === "set-pane") setPane(outcome.pane);
    },
  });

  // User clicks Checks ("review") BEFORE hydratePersistence() resolves
  setPane("review");
  finishHydrate();
  await hydratePromise;
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(observedUserNavigated, true);
  assert.equal(pane, "review", "Hydration completion must NOT snap pane back to lastPane ('sketch')");
  assert.equal(listeners.size, 0, "Subscription must be cleaned up after hydration");
  cleanup();
});

test("runHydrationWithPaneGuard restores lastPane when user did not switch panes during hydration", async () => {
  let pane: Pane = "sheets";
  const listeners = new Set<(p: Pane) => void>();
  const setPane = (next: Pane) => {
    pane = next;
    for (const fn of listeners) fn(next);
  };

  let finishHydrate!: () => void;
  const hydratePromise = new Promise<void>((resolve) => {
    finishHydrate = resolve;
  });

  runHydrationWithPaneGuard({
    getPane: () => pane,
    subscribePane: (fn) => {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    hydrate: () => hydratePromise,
    onHydrated: (userNavigatedDuringHydrate) => {
      const outcome = resolvePostHydrationPane({
        paneParam: null,
        validPane: undefined,
        userNavigatedDuringHydrate,
        currentPane: pane,
        lastPane: "sketch",
        engineerDemoMode: false,
        rolePresetLandingPane: null,
      });
      if (outcome.action === "set-pane") setPane(outcome.pane);
    },
  });

  finishHydrate();
  await hydratePromise;
  await new Promise((r) => setTimeout(r, 0));

  assert.equal(pane, "sketch");
  assert.equal(listeners.size, 0);
});

test("resolvePostHydrationPane honors explicit valid ?pane= URL even if user navigated and respects cleanup cancellation", async () => {
  const urlOutcome = resolvePostHydrationPane({
    paneParam: "cost",
    validPane: "cost",
    userNavigatedDuringHydrate: true,
    currentPane: "review",
    lastPane: "sketch",
    engineerDemoMode: false,
    rolePresetLandingPane: null,
  });
  assert.deepEqual(urlOutcome, { action: "set-pane", pane: "cost", reason: "url" });

  // Disposed before hydrate resolves -> onHydrated must not run
  let finishHydrate!: () => void;
  const hydratePromise = new Promise<void>((resolve) => { finishHydrate = resolve; });
  let called = false;
  const cleanup = runHydrationWithPaneGuard({
    getPane: () => "sheets",
    subscribePane: () => () => {},
    hydrate: () => hydratePromise,
    onHydrated: () => { called = true; },
  });
  cleanup();
  finishHydrate();
  await hydratePromise;
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(called, false);
});
