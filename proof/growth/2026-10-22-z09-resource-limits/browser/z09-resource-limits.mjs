import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "z09-resource-limits.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-z09-resource-limits/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.z09.resource-limits/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/documents.ts",
  "src/studio/architect/ArchitectWorkspace.tsx",
  "src/studio/architect/persistence.ts",
  "src/studio/persistence/adversarialStores.test.ts"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

// Z-09 acceptance: "Oversized files fail safely without freezing or partial writes." Two deliberate resource-exhaustion tests in the running app:
//  1. An oversized drawing (101 MiB against the 100 MB plan limit) and a malformed one are refused, nothing is added to the project, and the page stays responsive.
//  2. Browser storage is filled to its quota; an edit that cannot be stored is refused with a message, the stored design is byte-for-byte unchanged, and the same edit
//     succeeds once space is freed and survives a reload.
// First written by an earlier session (commit c9b74896, never run); reviewed, then fixed here: the 101 MiB file is passed by path, not as a buffer.
const QUOTA_NOISE = /QuotaExceeded|exceeded the quota|Failed to execute 'setItem'|Failed to load resource/i;
const tmp = mkdtempSync(join(tmpdir(), "xray-z09-"));
const bigPath = join(tmp, "Oversized-101MiB.pdf");
{ const big = Buffer.alloc(101 * 1024 * 1024); big.write("%PDF-1.4\n", 0, "ascii"); writeFileSync(bigPath, big); }
const badPath = join(tmp, "garbage.pdf");
writeFileSync(badPath, "this is not a pdf at all, just text");

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    await page.addInitScript(() => { window.__longTasks = []; try { new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__longTasks.push(Math.round(e.duration)); }).observe({ entryTypes: ["longtask"] }); } catch { /* not supported */ } });
    page.on("pageerror", (e) => { if (!QUOTA_NOISE.test(e.message)) errors.push(e.message); });
    page.on("console", (m) => { if (m.type() === "error" && !QUOTA_NOISE.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    const maxLong = () => page.evaluate(() => Math.max(0, ...window.__longTasks));
    const docs = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return { documents: s.job.documents.length, active: s.job.activeDocumentId, revision: s.job.revision }; });

    // 1a. An oversized drawing is refused with a reason; nothing is added; the page stays responsive.
    const before = await docs();
    const started = Date.now();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click({ force: true })]);
    await chooser.setFiles(bigPath);
    const refusal = page.getByText(/larger than the 100 MB plan limit/);
    await refusal.first().waitFor({ timeout: 60_000 });
    const refusedAfterMs = Date.now() - started;
    const refusalText = (await refusal.first().innerText()).replace(/\s+/g, " ");
    assert.deepEqual(await docs(), before, "an oversized file adds nothing to the project");
    const tabStart = Date.now();
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().waitFor();
    const tabMs = Date.now() - tabStart;
    assert.ok(tabMs < 1500, "a tab click right after the refusal responds in " + tabMs + " ms");
    const long1 = await maxLong();
    assert.ok(long1 < 3000, "no main-thread task over 3 s while refusing the file: " + long1 + " ms");
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(500);
    await shot(page, vp.name, "01-oversized-refused.png", "A 101 MiB drawing is refused with the 100 MB reason and the project is unchanged");
    found["oversized file"] = "refused in " + refusedAfterMs + " ms (" + refusalText.slice(0, 120) + "); tab click " + tabMs + " ms; longest task " + long1 + " ms";

    // 1b. A malformed small file adds nothing.
    const [chooser2] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click({ force: true })]);
    await chooser2.setFiles(badPath);
    await page.waitForTimeout(2500);
    const afterBad = await docs();
    assert.equal(afterBad.documents, before.documents, "a malformed file adds nothing");
    found["malformed file"] = "adds nothing (" + afterBad.documents + " documents)";

    // 2. Storage exhaustion: fill localStorage to its quota, then try to store an edit.
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace" }).click();
    await page.locator("svg.architect-plan").waitFor();
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(1200);
    const designKey = await page.evaluate(() => Object.keys(localStorage).find((k) => /^xray:architect:v1:[^:]+$/.test(k)));
    assert.ok(designKey, "the demonstration design is stored");
    const stored = () => page.evaluate((k) => localStorage.getItem(k), designKey);
    const storedBefore = await stored();
    const filled = await page.evaluate(() => {
      let n = 0, step = 1 << 20, bytes = 0;
      while (step >= 1) {
        try { localStorage.setItem("xray-z09-filler-" + n, "x".repeat(step)); n += 1; bytes += step; } catch { step = step >> 1; }
      }
      return { keys: n, bytes };
    });
    assert.ok(filled.bytes > 1_000_000, "the quota was reached after about " + filled.bytes + " bytes of filler");
    // A rename that makes the stored record longer. (A same-length edit, such as a wall height of 2700 to 3300, needs no extra space and would be stored even on a full disk.)
    const NEW_NAME = "Courtyard studio / demonstration / extended name written while browser storage is completely full, long enough to need extra space";
    const editName = async () => {
      const field = page.getByLabel("Design name", { exact: true }).first();
      await field.waitFor(); await field.scrollIntoViewIfNeeded(); await field.click();
      await page.keyboard.press("Control+A"); await page.keyboard.type(NEW_NAME); await page.keyboard.press("Tab");
      await page.waitForTimeout(1200);
    };
    await editName();
    const refusedMessage = (await page.locator(".arch-error[role=alert]").allInnerTexts()).join(" | ").replace(/\s+/g, " ");
    assert.equal(await stored(), storedBefore, "the previously stored design is byte-for-byte unchanged after the failed write");
    assert.ok(refusedMessage.length > 0, "the refusal is shown to the person");
    assert.match(refusedMessage, /Design was not saved: this browser.s storage is full. Your stored design is unchanged./, "the refusal says in plain words that storage is full: " + refusedMessage);
    assert.ok(!/setItem|Failed to execute/.test(refusedMessage), "no raw exception text is shown");
    await page.locator(".arch-error[role=alert]").first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot(page, vp.name, "02-storage-full-edit-refused.png", "Storage is full: the edit is refused with a message and the stored design is unchanged");
    const long2 = await maxLong();
    assert.ok(long2 < 3000, "no main-thread task over 3 s during the failed write: " + long2 + " ms");
    found["storage full"] = "edit refused (" + refusedMessage.slice(0, 140) + "); stored design byte-identical; longest task " + long2 + " ms; " + filled.bytes + " filler bytes";

    // Free the space: the same edit is stored and survives a reload.
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("xray-z09-filler-")) localStorage.removeItem(k); });
    await page.locator(".arch-error[role=alert]").getByRole("button", { name: /Dismiss/ }).click().catch(() => {});
    await editName();
    const storedAfterRetry = await stored();
    assert.notEqual(storedAfterRetry, storedBefore, "with space free the same edit is stored");
    assert.ok(JSON.parse(storedAfterRetry).name === NEW_NAME, "the stored design carries the edit");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace" }).click();
    await page.locator("svg.architect-plan").waitFor();
    assert.ok(JSON.parse(await stored()).name === NEW_NAME, "the edit survives a reload");
    await shot(page, vp.name, "03-after-space-freed-and-reload.png", "With space freed the same edit is stored and survives a reload");
    found["retry after space freed"] = "the same edit is stored and survives a reload";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 400));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Z-09 PASS");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* temp files */ }
}
