import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { createHash as hash } from "node:crypto";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "z10-upgrade-rollback.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-z10-upgrade-rollback/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.z10.upgrade-rollback/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/persistence.ts",
  "src/lib/storageErrors.ts",
  "src/studio/persistence/migrationAudit.ts",
  "src/studio/architect/persistence.ts",
  "src/studio/persistence.test.ts"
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

// Z-10 acceptance: "Failed upgrade can recover last confirmed data revision." Two journeys in the running app:
//  A. An older (schema 1) project record is upgraded while browser storage is full: the upgrade fails in words, the original record is byte-for-byte untouched, and once space is
//     free the same save completes the upgrade, records it, and "Reverse latest upgrade" returns to the original record.
//  B. A record from a newer version (schema 99): the app refuses it, keeps the bytes, offers the record for download, and once the stored record is the supported one again, Retry loads it.
const ready = (page) => page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => { if (!/quota|Failed to execute 'setItem'/i.test(e.message)) errors.push(e.message); });
    page.on("console", (m) => { if (m.type() === "error" && !/quota|Failed to execute 'setItem'|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await ready(page);
    await page.waitForTimeout(2500);
    const found = {};
    const storeName = () => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.name);
    const rename = (name) => page.evaluate(async (n) => { (await import("/src/studio/store.ts")).useStudio.getState().updateJobName(n); }, name);
    const slot = (key) => page.evaluate((k) => localStorage.getItem(k), key);

    // A. Failed upgrade with storage full.
    const projectId = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const job = useStudio.getState().job;
      const good = localStorage.getItem("xray:fencing-job:v2");
      localStorage.setItem("xray:z10:good-v2", good);
      localStorage.setItem("xray:fencing-job:v1", JSON.stringify({ ...JSON.parse(good), schemaVersion: 1, name: "Legacy garden wall" }));
      localStorage.removeItem("xray:fencing-job:v2");
      localStorage.removeItem("xray:migration-audit:v1:" + encodeURIComponent(job.id));
      return job.id;
    });
    const legacy = await slot("xray:fencing-job:v1");
    await page.evaluate(() => { let n = 0, step = 1 << 20; while (step >= 1) { try { localStorage.setItem("xray-z10-filler-" + n, "x".repeat(step)); n += 1; } catch { step = step >> 1; } } });
    await page.reload({ waitUntil: "domcontentloaded" });
    await ready(page);
    await page.waitForTimeout(2500);
    assert.equal(await storeName(), "Legacy garden wall", "the older record is read through the migration");
    await rename("Legacy garden wall");
    await page.waitForTimeout(2500);
    const banner = (await page.locator("[role=alert]").allInnerTexts()).join(" | ").replace(/\s+/g, " ");
    assert.match(banner, /This browser's storage is full, so nothing was saved\. Free some space/, "the failure is said in words: " + banner);
    assert.match(banner, /legacy project was not upgraded/, "and it says the upgrade did not happen");
    assert.equal(await slot("xray:fencing-job:v1"), legacy, "the original record is byte-for-byte untouched");
    assert.equal(await slot("xray:fencing-job:v2"), null, "no half-written upgraded record exists");
    assert.equal(await page.locator(".project-identity small").innerText(), "Save needs attention");
    await shot(page, vp.name, "01-upgrade-failed-storage-full.png", "the upgrade fails with storage full: plain message, header says Save needs attention");
    found["failed upgrade"] = "refused in words; original v1 record byte-identical; no v2 record";

    // Free the space; the same save completes the upgrade and records it.
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("xray-z10-filler-")) localStorage.removeItem(k); });
    await rename("Legacy garden wall again");
    await page.waitForFunction((id) => !!localStorage.getItem("xray:fencing-job:v2") && !!localStorage.getItem("xray:migration-audit:v1:" + encodeURIComponent(id)), projectId, { timeout: 30_000 });
    await page.waitForTimeout(800);
    const entries = await page.evaluate((id) => JSON.parse(localStorage.getItem("xray:migration-audit:v1:" + encodeURIComponent(id))).entries, projectId);
    assert.deepEqual(entries.map((e) => e.status), ["applied"]);
    assert.equal(entries[0].originalSha256, sha(legacy), "the audit holds the SHA-256 of the exact original");
    assert.equal(await slot("xray:fencing-job:v1"), legacy, "the original is still untouched");
    found["retry after space freed"] = "upgrade completed and audited (original sha " + entries[0].originalSha256.slice(0, 12) + ")";

    // Reverse: back to the last confirmed record.
    await page.getByRole("button", { name: "Project", exact: true }).click();
    await page.getByRole("button", { name: "Project library", exact: true }).click();
    await page.waitForSelector(".project-library");
    const panel = page.locator('[aria-label="Project record upgrades"]');
    await panel.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "02-upgrade-recorded-reversible.png", "after the retry the upgrade is listed and can be reversed", ".project-library");
    await panel.getByRole("button", { name: "Reverse latest upgrade" }).click();
    await page.waitForLoadState("domcontentloaded");
    await ready(page);
    await page.waitForTimeout(1500);
    assert.equal(await storeName(), "Legacy garden wall", "reversal returns to the last confirmed record, not the later rename");
    assert.equal(await slot("xray:fencing-job:v1"), legacy, "the original bytes are still exactly the same after reversal");
    found["reversal"] = "back to the original record (name 'Legacy garden wall'), bytes identical";

    // B. A record from a newer version.
    const good = await slot("xray:z10:good-v2");
    await page.evaluate(() => { localStorage.removeItem("xray:fencing-job:v1"); });
    const future = JSON.stringify({ ...JSON.parse(good), schemaVersion: 99, name: "From the future", futureField: { a: 1 } });
    await page.evaluate((f) => localStorage.setItem("xray:fencing-job:v2", f), future);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("text=Unsupported project schema version 99", { timeout: 30_000 });
    assert.equal(await slot("xray:fencing-job:v2"), future, "a newer record is kept byte-for-byte");
    const shown = await page.evaluate(() => document.body.innerText);
    assert.match(shown, /Your saved project has been preserved/);
    assert.match(shown, /This project was saved by a newer version of X-Ray./);
    assert.match(shown, /Editing is paused so a blank workspace cannot replace your saved work/);
    await shot(page, vp.name, "03-newer-record-preserved.png", "a record from a newer version is refused, preserved, and recoverable");
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 10_000 }), page.getByRole("button", { name: "Download saved project record" }).click()]);
    const downloaded = readFileSync(await download.path(), "utf8");
    assert.equal(downloaded, future, "the downloaded record is exactly the stored text");
    found["newer record"] = "refused in words, preserved byte-for-byte, downloadable";

    // The supported record is stored again (as it would be after going back to the matching version); Retry loads it.
    await page.evaluate((g) => localStorage.setItem("xray:fencing-job:v2", g), good);
    await page.getByRole("button", { name: "Retry loading saved project" }).click();
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60_000 });
    await page.waitForTimeout(1500);
    assert.notEqual(await storeName(), "From the future", "the supported record loads after Retry");
    found["retry"] = "Retry loads the supported record";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 500));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Z-10 PASS");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
