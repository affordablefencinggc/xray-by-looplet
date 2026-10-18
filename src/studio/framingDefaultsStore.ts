// The framing defaults as live state shared by Settings and the wall framing list, kept on this device (see framingDefaults.ts for what they are).
import { useSyncExternalStore } from "react";
import {
  FRAMING_DEFAULTS_STORAGE_KEY, LEGACY_FRAMING_DEFAULTS_STORAGE_KEY, fieldAccepts, loadFramingDefaults, researchedFramingDefaults, saveFramingDefaults,
  type FramingDefaults,
} from "./framingDefaults.ts";

const RESEARCHED = researchedFramingDefaults();
let current: FramingDefaults | null = null;
const listeners = new Set<() => void>();

function read(): FramingDefaults {
  if (current === null) current = loadFramingDefaults().values;
  return current;
}
function publish(next: FramingDefaults) {
  current = next;
  saveFramingDefaults(next);
  for (const listener of listeners) listener();
}

export function getFramingDefaults(): FramingDefaults {
  return read();
}

/** Change one default. Returns false (and changes nothing) when the value is outside what the field allows. */
export function setFramingDefault<K extends keyof FramingDefaults>(key: K, value: FramingDefaults[K]): boolean {
  if (!fieldAccepts(key, value)) return false;
  publish({ ...read(), [key]: value });
  return true;
}

export function resetFramingDefault(key: keyof FramingDefaults): void {
  publish({ ...read(), [key]: RESEARCHED[key] });
}

export function resetAllFramingDefaults(): void {
  publish(researchedFramingDefaults());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== FRAMING_DEFAULTS_STORAGE_KEY && event.key !== LEGACY_FRAMING_DEFAULTS_STORAGE_KEY && event.key !== null) return;
    current = loadFramingDefaults().values;                                  // another tab changed them
    listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

/** The current defaults. On the server and for the first paint they are the researched ones, so the page hydrates the same everywhere. */
export function useFramingDefaults(): FramingDefaults {
  return useSyncExternalStore(subscribe, read, () => RESEARCHED);
}
