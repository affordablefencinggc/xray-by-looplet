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
const resultPath = join(browserDir, "b13-storage-failure-recovery.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-b13-storage-failure-recovery/fixtures/";
const fixtures = { aud: "proof/growth/2026-10-22-e14-cost-control/fixtures/e14-aud.csv" };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.b13.storage-failure-recovery/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/priceBookSaveState.ts",
  "src/studio/persistence.ts",
  "src/lib/storageErrors.ts",
  "src/studio/pricing/priceBooks.ts"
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

// B-13 acceptance: "Full disk/quota error preserves previous data and supports retry." Two edits made while the browser's storage is completely full:
//  A. saving a reviewed price book (the per-module price book record), B. adding a takeoff item (the main project record). Each is refused in words, the stored bytes are
//  unchanged, nothing is half-written, the edit is kept on screen, and once space is free an explicit Retry stores it.
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic storage source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const PLAIN = /This browser's storage is full, so nothing was saved\. Free some space/;
const fill = (page) => page.evaluate(() => { let n = 0, step = 1 << 20; while (step >= 1) { try { localStorage.setItem("xray-b13-filler-" + n, "x".repeat(step)); n += 1; } catch { step = step >> 1; } } });
const free = (page) => page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("xray-b13-filler-")) localStorage.removeItem(k); });

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => { if (!/quota|Failed to execute 'setItem'/i.test(e.message)) errors.push(e.message); });
    page.on("console", (m) => { if (m.type() === "error" && !/quota|Failed to execute 'setItem'|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    const slot = (key) => page.evaluate((k) => localStorage.getItem(k), key);

    // A. A price book save with storage full.
    await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
    await page.waitForTimeout(800);
    const section = page.locator('section[aria-label="Project price books"]');
    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, fixtures.aud));
    await page.waitForTimeout(700);
    await section.getByLabel("Price book name", { exact: true }).fill("Full storage book");
    await section.getByLabel("Supplier", { exact: true }).fill("Synthetic supplier");
    await section.getByLabel("Currency code", { exact: true }).fill("AUD");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic full-storage walk");
    await section.getByRole("button", { name: "Review import" }).click();
    await page.waitForTimeout(500);
    const priceBookKeys = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:price-books:v1:")).map((k) => [k, localStorage.getItem(k)]));
    const booksBefore = JSON.stringify(await priceBookKeys());
    await fill(page);
    await section.getByRole("button", { name: "Save reviewed price book" }).click();
    await page.waitForTimeout(1200);
    const text = (await section.innerText()).replace(/\s+/g, " ");
    assert.match(text, /Not confirmed saved\./, "the save says it is not confirmed");
    assert.match(text, PLAIN, "and says in words that storage is full: " + text.slice(0, 300));
    assert.ok(!/Failed to execute|setItem/.test(text), "no raw exception text");
    assert.match(text, /Your previous saved copy is unchanged/);
    assert.equal(JSON.stringify(await priceBookKeys()), booksBefore, "no price book record was written or changed");
    await section.getByRole("button", { name: "Retry save" }).waitFor();
    await shot(page, vp.name, "01-price-book-save-refused.png", "storage full: the price book save is refused in words, nothing is stored, Retry save is offered", '[aria-label="Project price books"]');
    found["price book save"] = "refused in words; no record written; Retry save offered";
    await free(page);
    await section.getByRole("button", { name: "Retry save" }).click();
    await section.getByRole("button", { name: /^Library \(1\)/ }).waitFor({ timeout: 15_000 });
    assert.ok((await priceBookKeys()).length === 1, "after space is freed Retry stores the price book");
    found["price book retry"] = "Retry stored the book; Library (1)";

    // B. A takeoff item (the main project record) with storage full.
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(800);
    await openSyntheticDrawing(page, "b13-storage.svg", SVG);
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForTimeout(1500);
    const jobBefore = await slot("xray:fencing-job:v2");
    await fill(page);
    await page.getByPlaceholder("e.g. Boundary fence").fill("Item typed while storage is full");
    await page.getByRole("button", { name: "Add item" }).click();
    await page.getByText("Project changes are not confirmed saved").first().waitFor({ timeout: 15_000 });
    const banner = (await page.locator("[role=alert], [role=status]").allInnerTexts()).join(" | ").replace(/\s+/g, " ");
    assert.match(banner, PLAIN, "the project save failure says storage is full in words: " + banner.slice(0, 300));
    assert.equal(await slot("xray:fencing-job:v2"), jobBefore, "the stored project record is byte-for-byte unchanged");
    // The header says "Not saved: needs attention" since the project header was reworked (owner journey 3); the meaning is the same.
    assert.equal(await page.locator(".project-identity small").innerText(), "Not saved: needs attention");
    const onScreen = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.takeoffItems?.some((i) => i.name === "Item typed while storage is full"));
    assert.equal(onScreen, true, "the edit is kept in the open project so it is not lost");
    await page.getByText("Project changes are not confirmed saved").first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot(page, vp.name, "02-project-save-refused.png", "storage full: the project save is refused in words, the item stays in the open project, Retry saving project is offered");
    found["project record save"] = "refused in words; stored record byte-identical; the item is kept in the open project";
    await free(page);
    await page.getByRole("button", { name: "Retry saving project" }).click();
    await page.waitForFunction(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.persistenceError === null && s.lastSavedJobRevision === s.job.revision; }, null, { timeout: 15_000 });
    assert.ok((await slot("xray:fencing-job:v2")).includes("Item typed while storage is full"), "Retry stored the item");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const afterReload = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.takeoffItems?.some((i) => i.name === "Item typed while storage is full"));
    assert.equal(afterReload, true, "the item survives a reload");
    found["project record retry"] = "Retry stored the item and it survives a reload";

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
  console.log("B-13 PASS");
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
