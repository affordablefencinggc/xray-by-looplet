// Shared helpers for the 2026-10-27 lifecycle browser journeys (B-03, B-08, B-14, Z-10).
// Headless Chromium only. A "killable" browser is a headless Chromium this script spawns itself (own throwaway profile folder,
// own debugging port picked by the browser), so a forced termination can be a real process kill of a process we started.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

export const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
/** --viewport=desktop or --viewport=tablet limits a run to one viewport (red runs are done once per viewport, so each records its own failure). */
export const viewportFilter = () => (process.argv.find((a) => a.startsWith("--viewport=")) ?? "").slice(11);
export const selectedViewports = () => { const only = viewportFilter(); return only ? viewports.filter((v) => v.name.startsWith(only)) : viewports; };
export const sha = (b) => createHash("sha256").update(b).digest("hex");
// Typographic characters are replaced by their plain forms, then anything else outside printable ASCII becomes "?". Written with
// character codes so this file stays ASCII.
const chars = (...codes) => new RegExp("[" + codes.map((code) => String.fromCharCode(code)).join("") + "]", "g");
export const clean = (t) => String(t ?? "").replace(chars(0x2013, 0x2014), "-").replace(chars(0xb7), "|").replace(chars(0xd7), "x").replace(chars(0x2192), "->").replace(chars(0x2026), "...")
  .replace(chars(0x2018, 0x2019), "'").replace(chars(0x201c, 0x201d), '"').replace(/[^\t\n\r -~]/g, "?");
export const repoRootOf = (importMetaUrl) => resolve(dirname(fileURLToPath(importMetaUrl)), "..", "..", "..");

export function makeEvidence({ schema, baseUrl, mode, repoRoot, sourcePaths, fixtures = {} }) {
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); } catch { return null; } };
  return { schema, baseUrl, mode, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
    fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
    source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...sourcePaths]) ?? "" },
    runs: [], screenshots: [], browserErrors: [], checks: [], result: "RUNNING" };
}

/** Writes a viewport-sized capture, asserts its pixel size, and records its hash. */
export function shotWriter({ packageDir, evidence, red }) {
  return async function shot(page, run, file, kind, selector) {
    if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
    await page.waitForTimeout(300);
    const relative = (red ? "runs-red/" : "runs/") + run + "/" + file, path = join(packageDir, relative);
    mkdirSync(dirname(path), { recursive: true });
    const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
    assert.equal(bytes.readUInt32BE(16), vp.width, "capture width");
    assert.equal(bytes.readUInt32BE(20), vp.height, "capture height");
    evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
  };
}

export function finish(evidence, resultPath, error) {
  evidence.result = error ? "FAIL" : "PASS";
  if (error) evidence.failure = clean(error instanceof Error ? error.message + " @ " + (error.stack || "").split("\n").filter((l) => /\.mjs:\d+/.test(l)).slice(0, 2).map((l) => l.trim().replace(/^.*[\\/]/, "")).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
}

export function watchErrors(page, errors, ignore = /Failed to load resource/) {
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !ignore.test(m.text())) errors.push("console: " + m.text()); });
}

export async function bootPage(browser, vp, baseUrl, errors) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage(); page.setDefaultTimeout(60000);
  watchErrors(page, errors);
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await page.waitForTimeout(2200);
  return { context, page };
}

// ---------------------------------------------------------------- a browser we can really kill

/** Spawn headless Chromium on a fresh (or given) profile folder and connect over its debugging port. */
export async function launchKillable({ userDataDir, viewport }) {
  const exe = chromium.executablePath();
  const portFile = join(userDataDir, "DevToolsActivePort");
  rmSync(portFile, { force: true });
  // A profile that was killed would reopen the app tab it had open (session restore), and that second tab would hold the editing lock.
  // The relaunch is the person opening the app again, so the old session is dropped; the stored data is untouched.
  for (const name of ["Sessions", "Session Storage"]) rmSync(join(userDataDir, "Default", name), { recursive: true, force: true });
  const child = spawn(exe, ["--headless", "--remote-debugging-port=0", `--user-data-dir=${userDataDir}`, "--no-first-run", "--no-default-browser-check", "--force-device-scale-factor=1",
    `--window-size=${viewport.width},${viewport.height}`, "--disable-features=Translate", "about:blank"], { stdio: "ignore", windowsHide: true });
  const exited = new Promise((r) => child.once("exit", r));
  let port = null;
  for (let i = 0; i < 200 && !port; i++) {
    if (existsSync(portFile)) { const first = readFileSync(portFile, "utf8").split(/\r?\n/)[0].trim(); if (/^\d+$/.test(first)) port = Number(first); }
    if (!port) await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(port, "the headless browser reported its debugging port");
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const context = browser.contexts()[0];
  const page = context.pages()[0] ?? await context.newPage();
  for (const other of context.pages()) if (other !== page) await other.close().catch(() => {});
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  page.setDefaultTimeout(60000);
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  return { child, browser, context, page, pid: child.pid, exited,
    /** Forced termination of the whole browser process tree, with no chance to flush or run any page code. */
    async kill() {
      if (process.platform === "win32") { try { execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" }); } catch { /* already gone */ } }
      else child.kill("SIGKILL");
      await Promise.race([exited, new Promise((r) => setTimeout(r, 15000))]);
    },
    async close() { try { await browser.close(); } catch { /* the process may already be gone */ } if (child.exitCode === null) await this.kill(); } };
}

/**
 * True once the profile's Local Storage files on disk contain the marker text (the data has left the browser's memory).
 * Chromium 151 keeps localStorage in a SQLite database (Default/LocalStorage plus its write-ahead log); older builds used LevelDB.
 */
export function diskHasMarker(userDataDir, marker) {
  const files = [join(userDataDir, "Default", "LocalStorage"), join(userDataDir, "Default", "LocalStorage-wal")];
  const legacy = join(userDataDir, "Default", "Local Storage", "leveldb");
  if (existsSync(legacy)) for (const name of readdirSync(legacy)) if (/\.(log|ldb)$/.test(name)) files.push(join(legacy, name));
  const needles = [Buffer.from(marker, "latin1"), Buffer.from(marker, "utf16le")];
  for (const file of files) {
    if (!existsSync(file)) continue;
    try { const bytes = readFileSync(file); if (needles.some((needle) => bytes.includes(needle))) return true; } catch { /* a file being rotated */ }
  }
  return false;
}
export async function waitForDiskMarker(userDataDir, marker, timeoutMs = 45000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) { if (diskHasMarker(userDataDir, marker)) return true; await new Promise((r) => setTimeout(r, 250)); }
  return false;
}
export const freshProfile = (label) => mkdtempSync(join(tmpdir(), `xray-lifecycle-${label}-`));
export const removeProfile = (dir) => { try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* best effort cleanup of a throwaway profile */ } };
