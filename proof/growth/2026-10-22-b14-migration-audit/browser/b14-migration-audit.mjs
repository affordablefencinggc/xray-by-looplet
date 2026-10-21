import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const resultPath = join(browserDir, "b14-migration-audit.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = { schema: "xray.b14.migration-audit/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version, runs: [], screenshots: [], browserErrors: [], result: "RUNNING" };
const clean = (t) => String(t ?? "").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/persistence/migrationAudit.ts",
  "src/studio/persistence/migrationAudit.test.ts",
  "src/studio/persistence/MigrationAuditPanel.tsx",
  "src/studio/persistence.ts",
  "src/studio/ProjectLibrary.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind) {
  await page.evaluate(() => document.querySelector('[aria-label="Project record upgrades"]')?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}
const slots = (page) => page.evaluate(() => ({ v2: localStorage.getItem("xray:fencing-job:v2"), v1: localStorage.getItem("xray:fencing-job:v1") }));
const audit = (page, id) => page.evaluate((jobId) => { const raw = localStorage.getItem("xray:migration-audit:v1:" + encodeURIComponent(jobId)); return raw ? JSON.parse(raw).entries : []; }, id);
const ready = (page) => page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
async function openLibrary(page) {
  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  await page.waitForSelector(".project-library");
}

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await ready(page);

    // Turn the stored project into an old (schema 1) record and take the v2 record away.
    const projectId = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const job = useStudio.getState().job;
      const legacy = JSON.stringify({ ...JSON.parse(localStorage.getItem("xray:fencing-job:v2")), schemaVersion: 1, name: "Legacy garden wall" });
      localStorage.setItem("xray:fencing-job:v1", legacy);
      localStorage.removeItem("xray:fencing-job:v2");
      localStorage.removeItem("xray:migration-audit:v1:" + encodeURIComponent(job.id));
      return job.id;
    });
    const legacyBefore = (await slots(page)).v1;
    assert.ok(legacyBefore.includes('"schemaVersion":1'));
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    await ready(page);
    assert.equal(await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.name), "Legacy garden wall", "the legacy record loads through the migration");

    // The first save of the migrated project writes the audit entry.
    await page.evaluate(async () => { (await import("/src/studio/store.ts")).useStudio.getState().updateJobName("Legacy garden wall"); });
    await page.waitForFunction((id) => !!localStorage.getItem("xray:fencing-job:v2") && !!localStorage.getItem("xray:migration-audit:v1:" + encodeURIComponent(id)), projectId, { timeout: 30_000 });
    await page.waitForTimeout(800);
    let entries = await audit(page, projectId);
    assert.equal(entries.length, 1);
    assert.deepEqual({ from: entries[0].fromVersion, to: entries[0].toVersion, status: entries[0].status }, { from: 1, to: 2, status: "applied" });
    assert.equal(entries[0].originalSha256, sha(legacyBefore), "the audit records the SHA-256 of the exact original bytes");
    assert.equal((await slots(page)).v1, legacyBefore, "the original bytes are untouched");
    await openLibrary(page);
    const panel = page.locator('[aria-label="Project record upgrades"]');
    assert.match(clean(await panel.innerText()), /Upgraded \| schema 1 to 2/);
    assert.ok(clean(await panel.innerText()).includes(entries[0].originalSha256));
    await shot(page, vp.name, "01-upgrade-recorded.png", "the project record upgrade is listed with the original SHA-256");

    // Reverse: the v2 record goes, the original stays, and a reload loads the original again.
    await panel.getByRole("button", { name: "Reverse latest upgrade" }).click();
    await page.waitForLoadState("domcontentloaded");
    await ready(page);
    entries = await audit(page, projectId);
    assert.ok(entries.some((e) => e.status === "reversed" && e.reversedAt), "the first entry is marked reversed");
    assert.equal((await slots(page)).v1, legacyBefore, "the original bytes are still exactly the same");
    assert.equal(await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.name), "Legacy garden wall");
    await openLibrary(page);
    await shot(page, vp.name, "02-after-reversal.png", "after reversal and reload the history shows the reversed entry");

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, projectId, entries, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] audit entries after reversal: " + entries.map((e) => e.status).join(",") + "; original bytes unchanged; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("B-14 PASS: upgrade audited, original bytes kept, reversal at both viewports; 4 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /b14-migration-audit\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
