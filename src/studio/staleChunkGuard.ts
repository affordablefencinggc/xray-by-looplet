/**
 * One-shot recovery when an already-open tab requests a lazy JS/CSS chunk hash
 * from an older build after the server has rebuilt or deployed.
 */
export const STALE_CHUNK_RELOAD_KEY = "xray:stale-chunk-reloaded";
export const STALE_CHUNK_RELOAD_COOLDOWN_MS = 30_000;
export const STALE_CHUNK_MESSAGE =
  "A newer version of X-Ray is running. Reload this tab to open this view.";

const STALE_CHUNK_PATTERNS: readonly RegExp[] = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /\bChunkLoadError\b/i,
  /loading (?:css )?chunk [^\s]+ failed/i,
  /unable to preload css for/i,
];

function extractErrorText(error: unknown): string {
  if (error instanceof Error) return `${error.name} ${error.message}`;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const record = error as { name?: unknown; message?: unknown };
    const name = typeof record.name === "string" ? record.name : "";
    const msg = typeof record.message === "string" ? record.message : "";
    return `${name} ${msg}`.trim();
  }
  return "";
}

/** True when an error comes from a stale dynamic-import chunk or Vite preload mismatch. */
export function isStaleChunkError(error: unknown): boolean {
  const text = extractErrorText(error);
  if (!text) return false;
  return STALE_CHUNK_PATTERNS.some((pattern) => pattern.test(text));
}

export type MinimalSessionStorage = Pick<Storage, "getItem" | "setItem">;

function defaultSessionStorage(): MinimalSessionStorage | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function defaultReload(): void {
  if (typeof window === "undefined") return;
  const doReload = () => window.location.reload();
  try {
    if ("caches" in window && window.caches) {
      void window.caches
        .keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith("xray-shell-")).map((k) => window.caches.delete(k))))
        .catch(() => {})
        .finally(doReload);
      return;
    }
  } catch {
    /* fall through to immediate reload */
  }
  doReload();
}

/**
 * Triggers at most one automatic reload per build mismatch window.
 * Returns true if reload was triggered; returns false (without reloading) when
 * a reload was already attempted within the cooldown window or storage is unavailable.
 */
export function tryStaleChunkReload(
  storage: MinimalSessionStorage | null = defaultSessionStorage(),
  reload: () => void = defaultReload,
  now: number = Date.now(),
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(STALE_CHUNK_RELOAD_KEY);
    if (raw === "1") return false;
    if (raw !== null) {
      const previous = Number(raw);
      if (Number.isFinite(previous) && now - previous >= 0 && now - previous < STALE_CHUNK_RELOAD_COOLDOWN_MS) {
        return false;
      }
    }
    storage.setItem(STALE_CHUNK_RELOAD_KEY, String(now));
  } catch {
    // Fail closed if sessionStorage cannot record the one-shot guard; never loop.
    return false;
  }
  reload();
  return true;
}

/** Explicit user-initiated reload from the stale-chunk fallback screen. */
export function reloadTabAfterStaleChunk(
  storage: MinimalSessionStorage | null = defaultSessionStorage(),
  reload: () => void = defaultReload,
  now: number = Date.now(),
): void {
  try {
    storage?.setItem(STALE_CHUNK_RELOAD_KEY, String(now));
  } catch {
    // Best-effort stamp; manual user click still reloads.
  }
  reload();
}

type EventTargetLike = Pick<Window, "addEventListener" | "removeEventListener">;

/**
 * Subscribes to Vite's `vite:preloadError` event and triggers a one-shot reload.
 * If a reload was already attempted in this window, leaves the event unhandled so
 * the router's AppErrorComponent renders the plain-English Reload button instead of looping.
 */
export function installStaleChunkPreloadGuard(
  target: EventTargetLike | null = typeof window !== "undefined" ? window : null,
  storage: MinimalSessionStorage | null = defaultSessionStorage(),
  reload: () => void = defaultReload,
  nowFn: () => number = () => Date.now(),
): () => void {
  if (!target) return () => {};
  const onPreloadError = (event: Event) => {
    if (tryStaleChunkReload(storage, reload, nowFn())) {
      event.preventDefault();
    }
  };
  target.addEventListener("vite:preloadError", onPreloadError);
  return () => target.removeEventListener("vite:preloadError", onPreloadError);
}
