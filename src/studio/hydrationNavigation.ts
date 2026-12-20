import type { Pane } from "./store.ts";

export type PostHydrationPaneInput = {
  paneParam: string | null;
  validPane?: Pane;
  userNavigatedDuringHydrate: boolean;
  currentPane: Pane;
  lastPane: Pane | null;
  engineerDemoMode: boolean;
  rolePresetLandingPane: Pane | null;
};

export type PostHydrationPaneOutcome =
  | { action: "set-pane"; pane: Pane; reason: "url" | "last-pane" | "role-preset" }
  | { action: "launch-demo-model" }
  | { action: "keep-current"; reason: "user-navigated" | "already-on-last" | "default" };

/**
 * Pure post-hydration pane decision rule:
 * 1. Explicit valid `?pane=` URL always wins.
 * 2. If the user already switched panes while `hydratePersistence()` was in flight, keep their choice.
 * 3. Otherwise restore `lastPane`, launch engineer demo mode, or apply role preset.
 */
export function resolvePostHydrationPane(input: PostHydrationPaneInput): PostHydrationPaneOutcome {
  if (input.validPane) {
    return { action: "set-pane", pane: input.validPane, reason: "url" };
  }
  if (input.paneParam) {
    return { action: "keep-current", reason: "default" };
  }
  if (input.userNavigatedDuringHydrate) {
    return { action: "keep-current", reason: "user-navigated" };
  }
  if (input.lastPane) {
    return input.lastPane !== input.currentPane
      ? { action: "set-pane", pane: input.lastPane, reason: "last-pane" }
      : { action: "keep-current", reason: "already-on-last" };
  }
  if (input.engineerDemoMode) {
    return { action: "launch-demo-model" };
  }
  if (input.rolePresetLandingPane) {
    return { action: "set-pane", pane: input.rolePresetLandingPane, reason: "role-preset" };
  }
  return { action: "keep-current", reason: "default" };
}

/**
 * Runs async persistence hydration while observing whether the user explicitly changed panes
 * before hydration settled. Returns a cleanup disposer for React effect teardown.
 */
export function runHydrationWithPaneGuard(opts: {
  getPane: () => Pane;
  subscribePane: (listener: (pane: Pane) => void) => () => void;
  hydrate: () => Promise<void>;
  onHydrated: (userNavigatedDuringHydrate: boolean) => void;
}): () => void {
  const paneBeforeHydrate = opts.getPane();
  let userNavigatedDuringHydrate = false;
  let disposed = false;
  const unsub = opts.subscribePane((nextPane) => {
    if (nextPane !== paneBeforeHydrate) userNavigatedDuringHydrate = true;
  });
  void opts
    .hydrate()
    .then(() => {
      unsub();
      if (disposed) return;
      opts.onHydrated(userNavigatedDuringHydrate);
    })
    .finally(() => {
      unsub();
    });
  return () => {
    disposed = true;
    unsub();
  };
}
