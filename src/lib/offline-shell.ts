/**
 * B-05: the app opens again with no connection.
 *
 * `public/xray-sw.js` is a hand-written app-shell service worker (no library). This module decides
 * whether to register it and, once it runs, hands it the list of this site's files the page already
 * loaded before the worker existed, so the very first visit is enough to open the app offline later.
 *
 * It is not registered:
 * - in the desktop app (Tauri serves its own files and needs no copy);
 * - outside a secure context (the browser refuses service workers there anyway);
 * - in an automated browser (navigator.webdriver), unless the run opts in by setting
 *   localStorage["xray.offline-shell.automation"] = "allow". A service worker answers requests
 *   before a test's own request interception can see them, which would silently change what other
 *   browser checks of this app test; a run about offline opening opts in explicitly.
 */

export const OFFLINE_SHELL_WORKER_URL = "/xray-sw.js";
export const OFFLINE_SHELL_AUTOMATION_KEY = "xray.offline-shell.automation";

/**
 * #199: Tie the offline app-shell cache name to the exact built source commit (and diff hash when dirty)
 * so deploying a new build automatically invalidates the prior build's service-worker shell cache.
 */
export function offlineShellWorkerUrl(env?: {
  VITE_XRAY_SOURCE_COMMIT?: unknown;
  VITE_XRAY_SOURCE_CHANGED_FILES?: unknown;
  VITE_XRAY_SOURCE_DIFF_SHA256?: unknown;
}): string {
  const src = env ?? (typeof import.meta !== "undefined" ? (import.meta as { env?: Record<string, unknown> }).env : undefined);
  const commit = typeof src?.VITE_XRAY_SOURCE_COMMIT === "string" ? src.VITE_XRAY_SOURCE_COMMIT : "";
  if (!/^[0-9a-f]{7,40}$/i.test(commit)) return OFFLINE_SHELL_WORKER_URL;
  const changed = typeof src?.VITE_XRAY_SOURCE_CHANGED_FILES === "string" ? Number(src.VITE_XRAY_SOURCE_CHANGED_FILES) : 0;
  const diff = typeof src?.VITE_XRAY_SOURCE_DIFF_SHA256 === "string" ? src.VITE_XRAY_SOURCE_DIFF_SHA256 : "";
  const tag =
    Number.isInteger(changed) && changed > 0 && /^[0-9a-f]{8,64}$/i.test(diff)
      ? `${commit.slice(0, 12)}-${diff.slice(0, 8)}`
      : commit.slice(0, 12);
  return `${OFFLINE_SHELL_WORKER_URL}?v=${encodeURIComponent(tag)}`;
}

/** Clears any cached `xray-shell-*` app-shell copies (used before reloading on a build mismatch). */
export async function clearOfflineShellCaches(win: Pick<Window, "caches"> = window): Promise<void> {
  try {
    if (!("caches" in win) || !win.caches) return;
    const keys = await win.caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("xray-shell-")).map((k) => win.caches.delete(k)));
  } catch {
    /* ignore cache API errors in private/restricted contexts */
  }
}

/**
 * Inline, dependency-free and run before the module graph: a development page loads hundreds of
 * modules and the browser's resource list keeps only 250 entries by default, so without this the
 * worker would be told about only part of the app.
 */
export const OFFLINE_SHELL_PREP_SOURCE = `(function(){try{if(performance&&performance.setResourceTimingBufferSize)performance.setResourceTimingBufferSize(20000);}catch(e){}})();`;

export type OfflineShellEnvironment = {
  protocol: string;
  hostname: string;
  isSecureContext: boolean;
  hasServiceWorker: boolean;
  webdriver: boolean;
  tauri: boolean;
  automationOptIn: boolean;
};

export type OfflineShellDecision = { register: true } | { register: false; reason: string };

export function decideOfflineShell(env: OfflineShellEnvironment): OfflineShellDecision {
  if (env.tauri || env.hostname === "tauri.localhost") return { register: false, reason: "desktop app" };
  if (env.protocol !== "http:" && env.protocol !== "https:") return { register: false, reason: "not a web page" };
  if (!env.isSecureContext) return { register: false, reason: "not a secure context" };
  if (!env.hasServiceWorker) return { register: false, reason: "this browser has no service workers" };
  if (env.webdriver && !env.automationOptIn) return { register: false, reason: "automated browser without opt-in" };
  return { register: true };
}

type ShellWindow = Window & typeof globalThis & { __TAURI__?: unknown; __TAURI_INTERNALS__?: unknown };

export function offlineShellEnvironment(win: ShellWindow): OfflineShellEnvironment {
  let automationOptIn = false;
  try { automationOptIn = win.localStorage.getItem(OFFLINE_SHELL_AUTOMATION_KEY) === "allow"; } catch { /* storage blocked: no opt-in */ }
  return {
    protocol: win.location.protocol,
    hostname: win.location.hostname,
    isSecureContext: win.isSecureContext === true,
    hasServiceWorker: "serviceWorker" in win.navigator,
    webdriver: win.navigator.webdriver === true,
    tauri: win.__TAURI__ !== undefined || win.__TAURI_INTERNALS__ !== undefined,
    automationOptIn,
  };
}

/** This site's files the page has loaded so far (the page itself first). */
export function loadedSiteUrls(win: ShellWindow): string[] {
  const origin = win.location.origin;
  const urls = new Set<string>();
  const page = new URL(win.location.href); page.hash = "";
  urls.add(page.href);
  urls.add(new URL("/", origin).href);
  let entries: PerformanceEntry[] = [];
  try { entries = win.performance.getEntriesByType("resource"); } catch { /* no resource timing: the worker still keeps what it sees from now on */ }
  for (const entry of entries) {
    try { const url = new URL(entry.name); if (url.origin === origin) { url.hash = ""; urls.add(url.href); } } catch { /* not a URL */ }
  }
  return [...urls];
}

export type OfflineShellStatus =
  | { state: "off"; reason: string }
  | { state: "ready"; kept: number; failed: number; skipped: number }
  | { state: "failed"; message: string };

function askWorkerToKeep(worker: ServiceWorker, urls: string[], timeoutMs: number): Promise<{ kept: number; failed: number; skipped: number }> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => reject(new Error("the offline copy did not answer")), timeoutMs);
    channel.port1.onmessage = (event) => { clearTimeout(timer); resolve(event.data); };
    worker.postMessage({ type: "xray-shell-keep", urls }, [channel.port2]);
  });
}

/** Registers the app-shell worker tied to this build commit and hands it what the page already loaded. Never throws. */
export async function registerOfflineShell(win: ShellWindow = window as ShellWindow, timeoutMs = 120000): Promise<OfflineShellStatus> {
  const decision = decideOfflineShell(offlineShellEnvironment(win));
  if (!decision.register) return { state: "off", reason: decision.reason };
  try {
    const workerUrl = offlineShellWorkerUrl();
    const reg = await win.navigator.serviceWorker.register(workerUrl, { scope: "/", updateViaCache: "none" });
    void reg.update().catch(() => {});
    const registration = await win.navigator.serviceWorker.ready;
    const worker = registration.active;
    if (!worker) return { state: "failed", message: "the offline copy did not start" };
    const result = await askWorkerToKeep(worker, loadedSiteUrls(win), timeoutMs);
    return { state: "ready", kept: result.kept, failed: result.failed, skipped: result.skipped };
  } catch (error) {
    return { state: "failed", message: error instanceof Error ? error.message : String(error) };
  }
}
