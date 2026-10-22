import { useEffect, useSyncExternalStore } from "react";

/**
 * One place that says "the app is working". Anything slow (restoring a project, reading a drawing,
 * running the Python plan trace) reports under its own key, and the header logo spins while any key is
 * set. Keys, not a counter, so a component that unmounts or reports twice can never leave it stuck on.
 */
const active = new Set<string>();
const listeners = new Set<() => void>();

export function setBusy(key: string, on: boolean): void {
  const had = active.has(key);
  if (on === had) return;
  if (on) active.add(key);
  else active.delete(key);
  for (const listener of listeners) listener();
}

export function busyReasons(): readonly string[] {
  return [...active].sort();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function useAnyBusy(): boolean {
  return useSyncExternalStore(subscribe, () => active.size > 0, () => false);
}

/** Report busy while `on` is true; clears itself when the component unmounts. */
export function useReportBusy(key: string, on: boolean): void {
  useEffect(() => {
    setBusy(key, on);
    return () => setBusy(key, false);
  }, [key, on]);
}
