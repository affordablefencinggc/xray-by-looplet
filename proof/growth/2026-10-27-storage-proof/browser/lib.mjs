// Shared harness for the storage proof (B-12 two windows, B-13 full storage, Q-12 hostile bytes). Headless Chromium only, a fresh profile per case and viewport,
// real pointer and keyboard events for every edit. page.evaluate is used to READ state and to set up the failure or the other writer, never to perform the edit.
//
// A "case" is one module (a store) driven end to end. A case never throws out of the run: every check is recorded as a step with its text, so a red run
// (--expect-fail=a,b) can say exactly which cases the broken build fails and that the others still pass.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

export { viewports, repoRootOf, sha, assert };
export const clean = (t) => String(t ?? "").replace(/[\u2013\u2014]/g, "-").replace(/\u00b7/g, "|").replace(/\u00d7/g, "x").replace(/\u2192/g, "->").replace(/\u2026/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
export const squash = (t) => clean(t).replace(/\s+/g, " ").trim();

export const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic storage source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
/** The words the person must read when the browser is full (src/lib/storageErrors.ts STORAGE_FULL_SENTENCE). */
export const FULL_WORDS = "This browser's storage is full";
/** What a person must never be shown: the browser's own exception text, an empty reason, a bare colon. */
export const RAW = /QuotaExceeded|setItem|Failed to execute|exceeded the quota|DOMException|transaction was aborted|\bundefined\b|\[object /i;
export const bareColon = (t) => /:\s*$/.test(t.trim());

export function parseArgs(argv) {
  const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8122/";
  const red = argv.includes("--expect-red") || argv.some((a) => a.startsWith("--expect-fail="));
  const expectFail = (argv.find((a) => a.startsWith("--expect-fail=")) ?? "").slice(14).split(",").filter(Boolean);
  const tag = (argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
  const only = (argv.find((a) => a.startsWith("--only=")) ?? "").slice(7).split(",").filter(Boolean);
  const vpOnly = (argv.find((a) => a.startsWith("--viewport=")) ?? "").slice(11);
  const patchBackups = argv.includes("--serve-backups-patch");
  // --smoke: a short re-run on a merged tip; it writes its own result file and capture folder and never replaces the full evidence.
  const smoke = argv.includes("--smoke");
  return { baseUrl, red, expectFail, tag, only, vpOnly, patchBackups, smoke };
}

export function start({ meta, schema, name, sourcePaths, fixtures = {} }) {
  const args = parseArgs(process.argv.slice(2));
  const packageDir = join(dirname(new URL(meta).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
  const repoRoot = repoRootOf(meta);
  const resultPath = join(packageDir, "browser", args.red ? `${name}-red${args.tag ? "-" + args.tag : ""}.json` : args.patchBackups ? `${name}-backups-patched.json` : args.smoke ? `${name}-smoke.json` : `${name}.json`);
  const evidence = makeEvidence({ schema, baseUrl: args.baseUrl, mode: args.red ? "red" : "green", repoRoot, sourcePaths, fixtures });
  evidence.cases = [];
  const shotDir = args.red ? (args.tag ? `runs-red-${args.tag}` : "runs-red") : args.patchBackups ? "runs-backups-patched" : args.smoke ? "runs-smoke" : "runs";
  return { ...args, packageDir, repoRoot, resultPath, evidence, shotDir };
}

/** Screenshot of the page (or one element) saved under the package and recorded in the evidence. */
export function shooter(run) {
  return async function shot(page, caseRun, file, caption, locator) {
    await page.waitForTimeout(250);
    const relative = `${run.shotDir}/${caseRun.viewport.name}/${file}`, path = join(run.packageDir, relative);
    mkdirSync(dirname(path), { recursive: true });
    const bytes = locator ? await locator.screenshot({ path }) : await page.screenshot({ path, fullPage: false });
    run.evidence.screenshots.push({ kind: caption, file: relative, case: caseRun.id, viewport: caseRun.viewport, bytes: bytes.length, sha256: sha(bytes) });
    caseRun.shots.push(relative);
    return relative;
  };
}

/** One browser context with the pointer-lock guard. `idbQuota` installs a real, browser-enforced IndexedDB limit BEFORE the app opens its first database (see goFullIdb). */
export async function newContext(browser, vp, { idb = false, noLocks = false } = {}) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  // A browser without Web Locks: the app arbitrates the editing session over a BroadcastChannel instead (the fallback path of the workspace lease).
  if (noLocks) await context.addInitScript(() => { Object.defineProperty(Navigator.prototype, "locks", { configurable: true, get() { return undefined; } }); });
  const ctx = { context, browser, errors: [], idb: null };
  if (idb) {
    const controller = await context.newPage();
    ctx.idb = { cdp: await context.newCDPSession(controller), controller, origin: null, high: 500 * 1024 * 1024 };
  }
  return ctx;
}
export async function openPage(ctx, baseUrl, { name = "page" } = {}) {
  const page = await ctx.context.newPage(); page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => ctx.errors.push(`${name} pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422|quota|QuotaExceeded|Failed to execute 'setItem'/i.test(m.text())) ctx.errors.push(`${name} console: ${m.text()}`); });
  if (ctx.idb && !ctx.idb.origin) { ctx.idb.origin = new URL(baseUrl).origin; await ctx.idb.cdp.send("Storage.overrideQuotaForOrigin", { origin: ctx.idb.origin, quotaSize: ctx.idb.high }); }
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await page.waitForTimeout(2500);
  return page;
}

// ---- localStorage: fill it to its real 5 MB quota. The last characters are taken with one-letter keys so that no write that grows a record can fit. ----
export const fillLocal = (page) => page.evaluate(() => {
  let n = 0, step = 1 << 20;
  while (step >= 1) { try { localStorage.setItem("xray-proof-filler-" + n, "x".repeat(step)); n += 1; } catch { step = step >> 1; } }
  let taken = 0;
  for (const k of "abcdefghijklmnop") {
    let lo = 0, hi = 4096, best = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; try { localStorage.setItem(k, "z".repeat(mid)); best = mid; lo = mid + 1; } catch { hi = mid - 1; } }
    if (best >= 0) taken += best + 1;
  }
  let slack = true; try { localStorage.setItem("zz", ""); localStorage.removeItem("zz"); } catch { slack = false; }
  return { chunks: n, taken, anySlackLeft: slack };
});
export const freeLocal = (page) => page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("xray-proof-filler-") || /^[a-p]$/.test(k)) localStorage.removeItem(k); });

// ---- IndexedDB: a REAL "full" state. Chromium's quota manager is given a per-origin limit through the DevTools protocol; IndexedDB then aborts writes that do not fit
//      with a genuine QuotaExceededError (an EMPTY message). A later change takes effect once the browser refreshes its cached remaining space (0 to 60 s), so these poll. ----
const idbProbe = (page) => page.evaluate(() => new Promise((resolve) => {
  const r = indexedDB.open("xray-proof-probe", 1); r.onupgradeneeded = () => r.result.createObjectStore("s");
  r.onsuccess = () => { const db = r.result; const tx = db.transaction("s", "readwrite"); const b = new Uint8Array(20000); crypto.getRandomValues(b); tx.objectStore("s").put(b, "k" + Math.random());
    tx.oncomplete = () => { db.close(); resolve("complete"); }; tx.onabort = () => { db.close(); resolve(tx.error ? tx.error.name : "abort"); }; };
  r.onerror = () => resolve("open-error");
}));
async function setIdbLimit(ctx, page, bytes, want) {
  const t0 = Date.now();
  await ctx.idb.cdp.send("Storage.overrideQuotaForOrigin", { origin: ctx.idb.origin, quotaSize: bytes });
  for (let i = 0; i < 40; i++) { if ((await idbProbe(page)) === want) return Math.round((Date.now() - t0) / 1000); await new Promise((r) => setTimeout(r, 3000)); }
  throw new Error(`IndexedDB never reached the state ${want}`);
}
export const goFullIdb = (ctx, page) => setIdbLimit(ctx, page, 1, "QuotaExceededError");
export const goFreeIdb = (ctx, page) => setIdbLimit(ctx, page, ctx.idb.high, "complete");

/** Read every record of one IndexedDB object store (never creates a database by reading it). */
export const readIdb = (page, dbName, storeName) => page.evaluate(async ([d, st]) => {
  if (!(await indexedDB.databases()).some((x) => x.name === d)) return {};
  return new Promise((resolve) => {
    const r = indexedDB.open(d); r.onerror = () => resolve({ error: String(r.error && r.error.name) });
    r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains(st)) { db.close(); resolve({}); return; }
      const tx = db.transaction(st, "readonly"); const os = tx.objectStore(st); const all = os.getAll(), keys = os.getAllKeys();
      tx.oncomplete = () => { const out = {}; keys.result.forEach((k, i) => { const v = all.result[i]; out[JSON.stringify(k)] = typeof v === "string" ? v : JSON.stringify(v, (kk, x) => (x instanceof ArrayBuffer ? "ArrayBuffer(" + x.byteLength + ")" : x)); }); db.close(); resolve(out); }; };
  });
}, [dbName, storeName]);
export const readLocal = (page, prefix) => page.evaluate((p) => { const out = {}; for (const k of Object.keys(localStorage)) if (k === p || k.startsWith(p)) out[k] = localStorage.getItem(k); return out; }, prefix);
export const storeState = (page, fn) => page.evaluate(async (src) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return new Function("s", "return (" + src + ")(s)")(s); }, fn.toString());
export const jobId = (page) => storeState(page, (s) => s.job.id);

/** Opens a drawing through the real Open drawing file chooser. */
export async function openDrawing(page, name = "storage-proof.svg", svg = SVG) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click()]);
  await chooser.setFiles({ name, mimeType: "image/svg+xml", buffer: Buffer.from(svg) });
  await page.waitForFunction(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.job.documents.length > 0 && s.activePlanBinary !== null; }, null, { timeout: 60000 });
  await page.waitForTimeout(1200);
}

/**
 * Runs every case at every viewport. A case gets { page, ctx, note, shot, vp, run } and records its checks with note(id, text, pass); a throw inside a case is recorded as a
 * failing step "case-error" instead of stopping the run. Green: every case must pass. Red (--expect-fail=a,b): exactly those cases must fail.
 */
export async function runCases(run, cases, { idbCases = new Set(), noLockCases = new Set() } = {}) {
  const browser = await chromium.launch({ headless: true });
  const summary = [];
  try {
    for (const vp of viewports) {
      if (run.vpOnly && !vp.name.startsWith(run.vpOnly)) continue;
      for (const c of cases) {
        if (run.only.length && !run.only.includes(c.id)) continue;
        const caseRun = { id: c.id, label: c.label, name: vp.name, viewport: vp, steps: [], shots: [], browserErrors: [] };
        run.evidence.runs.push(caseRun);
        const note = (id, text, pass = true) => { caseRun.steps.push({ id, pass, text: squash(text).slice(0, 700) }); return pass; };
        const check = (id, text, ok) => note(id, text, !!ok);
        const ctx = await newContext(browser, vp, { idb: idbCases.has(c.id), noLocks: noLockCases.has(c.id) });
        const t0 = Date.now();
        try { await c.fn({ ctx, vp, run, note, check, shot: shooter(run), caseRun, baseUrl: run.baseUrl }); }
        catch (error) { note("case-error", `${error instanceof Error ? error.message : error}`, false); }
        caseRun.browserErrors = ctx.errors.slice(0, 5).map(squash);
        if (ctx.errors.length) note("no-browser-errors", ctx.errors.slice(0, 3).join(" | "), false);
        await ctx.context.close().catch(() => {});
        caseRun.seconds = Math.round((Date.now() - t0) / 1000);
        const failed = caseRun.steps.filter((s) => !s.pass);
        caseRun.result = failed.length ? "FAIL" : "PASS";
        summary.push({ viewport: vp.name, id: c.id, result: caseRun.result, steps: caseRun.steps.length, failed: failed.map((s) => s.id) });
        console.log(`[${vp.name}] ${c.id}: ${caseRun.result} (${caseRun.steps.length} checks, ${caseRun.seconds}s)${failed.length ? " FAILED: " + failed.map((s) => s.id).join(", ") : ""}`);
      }
    }
  } finally { await browser.close(); }
  return summary;
}

export function finishRun(run, summary) {
  const { evidence, red, expectFail } = run;
  const failedIds = [...new Set(summary.filter((s) => s.result === "FAIL").map((s) => s.id))];
  const passedIds = [...new Set(summary.filter((s) => s.result === "PASS").map((s) => s.id))].filter((id) => !failedIds.includes(id));
  evidence.summary = summary;
  evidence.finishedAt = new Date().toISOString();
  let ok;
  if (!red) { ok = failedIds.length === 0; evidence.result = ok ? "PASS" : "FAIL"; if (!ok) evidence.failure = clean(`cases failed: ${failedIds.join(", ")}`); }
  else {
    const missed = expectFail.filter((id) => !failedIds.includes(id)), surprise = failedIds.filter((id) => expectFail.length && !expectFail.includes(id));
    ok = expectFail.length ? missed.length === 0 && surprise.length === 0 : failedIds.length > 0;
    evidence.result = ok ? "RED-AS-EXPECTED" : "RED-UNEXPECTED";
    evidence.expectedToFail = expectFail; evidence.failedCases = failedIds; evidence.passedCases = passedIds;
    if (!ok) evidence.failure = clean(`expected to fail: ${expectFail.join(", ") || "any"}; failed: ${failedIds.join(", ") || "none"}; missed: ${missed.join(", ")}; unexpected: ${surprise.join(", ")}`);
  }
  mkdirSync(dirname(run.resultPath), { recursive: true });
  writeFileSync(run.resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  const checks = summary.reduce((a, s) => a + s.steps, 0);
  console.log(`${evidence.schema} ${evidence.result}: ${summary.length} case runs, ${checks} checks, ${evidence.screenshots.length} captures${evidence.failure ? " | " + evidence.failure : ""}`);
  process.exitCode = ok ? 0 : 1;
}
export { readFileSync };

/**
 * ProjectBackups.tsx belongs to another chat's work (recorded views in backups), so the proposed change to its failure wording (patches/project-backups-full-store.patch) is tried
 * WITHOUT editing the file: the dev server's module is served with the same two lines changed. Used only with --serve-backups-patch, and recorded as a separate run.
 */
export async function serveBackupsPatch(context) {
  await context.route((url) => /\/src\/studio\/ProjectBackups\.tsx$/.test(url.pathname), async (route) => {
    const response = await route.fetch(); let body = await response.text();
    const old = 'return error instanceof Error ? error.message : "The backup operation failed. Previous backups are preserved.";';
    if (!body.includes(old)) throw new Error("the served ProjectBackups module changed: re-derive the patch");
    body = body.replace(old, 'if (isStorageFullFailure(error)) return storageWriteFailure("The backup", error); if (error instanceof SyntaxError) return "This file is not a project backup: it could not be read as one. Choose a backup file saved from X-Ray."; const text = error instanceof Error ? error.message.trim() : ""; return text || "The backup operation failed. Previous backups are preserved.";');
    body = 'import { isStorageFullFailure, storageWriteFailure } from "/src/lib/storageFailure.ts";' + String.fromCharCode(10) + body;
    await route.fulfill({ response, body });
  });
}
