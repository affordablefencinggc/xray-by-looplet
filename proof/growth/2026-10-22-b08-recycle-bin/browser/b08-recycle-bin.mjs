import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "b08-recycle-bin.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const fixturePath = "proof/growth/2026-10-22-b08-recycle-bin/fixtures/b08-rates.csv";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.b08.recycle-bin/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: fixturePath, sha256: sha(readFileSync(join(repoRoot, fixturePath))) },
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/projectRecycleBin.ts",
  "src/studio/projectRecycleBin.test.ts",
  "src/studio/projectRegistry.ts",
  "src/studio/assistant/projectSwitch.ts",
  "src/studio/ProjectLibrary.tsx"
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

const currentJob = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return { id: j.id, name: j.name }; });
const keysFor = (page, id) => page.evaluate((jobId) => {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("xray:") && k.split(":").slice(3).includes(jobId)) out.push(k); }
  return out.sort();
}, id);
const registryRaw = (page) => page.evaluate(() => localStorage.getItem("xray:projects:v1"));
const registryIds = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("xray:projects:v1") || "{\"entries\":[]}").entries.map((e) => e.id));

async function openEstimate(page) {
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60_000 });
  return page.locator('section[aria-label="Project price books"]');
}
async function openLibrary(page) {
  if (await page.locator(".project-library").count()) return;
  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  await page.waitForSelector(".project-library");
}
async function closeDialog(page) {
  if (await page.locator("dialog[open]").count()) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
  assert.equal(await page.locator("dialog[open]").count(), 0, "the project dialog must be closed");
}
const row = (page, id) => page.locator(".project-library li", { has: page.locator("code", { hasText: id }) });
const tab = (page, name) => page.locator('.project-library [aria-label="Project list"]').getByRole("button", { name, exact: true });

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    const doomed = await currentJob(page);

    // The doomed project gets real work: a price book and one priced line.
    let section = await openEstimate(page);
    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, fixturePath));
    await page.waitForTimeout(600);
    await section.getByLabel("Price book name", { exact: true }).fill("QA supplier rates");
    await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic B-08 fixture");
    await section.getByRole("button", { name: "Review import" }).click();
    await page.waitForTimeout(500);
    await section.getByRole("button", { name: "Save reviewed price book" }).click();
    await page.waitForTimeout(900);
    await section.getByRole("button", { name: /^Library/ }).click();
    const card = section.locator("article", { hasText: "QA supplier rates" });
    await card.getByText(/^Browse \d+ rates/).click();
    await page.waitForTimeout(250);
    await card.getByRole("button", { name: "Use rate" }).first().click();
    await page.waitForTimeout(400);
    await section.getByLabel("Quantity (ea)", { exact: true }).fill("2");
    await page.waitForTimeout(300);
    await section.getByRole("button", { name: "Add reviewed priced line" }).click();
    await page.waitForTimeout(900);

    // A second project becomes the open one, so the first can be removed.
    await openLibrary(page);
    await page.getByLabel("New project name").fill("B08 Open");
    await page.getByRole("button", { name: "Create project", exact: true }).click();
    await page.waitForFunction(async (id) => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.id !== id; }, doomed.id, { timeout: 60_000 });
    await page.waitForTimeout(1200);
    const opened = await currentJob(page);
    await openLibrary(page);
    const doomedKeys = await keysFor(page, doomed.id);
    assert.ok(doomedKeys.some((k) => k.startsWith("xray:price-books:v1:")), "the project's price books are stored");
    assert.ok(doomedKeys.some((k) => k.startsWith("xray:project-shelf:v1:")), "the project is shelved");
    const registryBefore = await registryRaw(page);

    // 1. Move to the bin: hidden from Active, listed in the bin, nothing removed.
    await row(page, doomed.id).getByRole("button", { name: "Move to bin", exact: true }).click();
    await page.waitForTimeout(800);
    assert.equal(await row(page, doomed.id).count(), 0, "gone from Active");
    await tab(page, "Recycle bin").click();
    await page.waitForTimeout(300);
    assert.equal(await row(page, doomed.id).count(), 1, "listed in the bin");
    assert.match(clean(await row(page, doomed.id).innerText()), /In bin since/);
    assert.deepEqual(await keysFor(page, doomed.id), doomedKeys, "binning removes no stored record");
    const pressed = await page.locator('.project-library [aria-label="Project list"] button').evaluateAll((els) => Object.fromEntries(els.map((e) => [e.textContent.trim(), e.getAttribute("aria-pressed")])));
    assert.deepEqual(pressed, { Active: "false", Archived: "false", "Recycle bin": "true" }, "exactly one list view is pressed");
    await page.evaluate(() => document.querySelector(".project-library-list")?.scrollIntoView({ block: "start" }));
    await shot(page, vp.name, "01-in-recycle-bin.png", "project in the recycle bin with all its records still stored");

    // 2. Restore: the registry returns to exactly what it was and the work is intact.
    await row(page, doomed.id).getByRole("button", { name: "Restore", exact: true }).click();
    await page.waitForTimeout(800);
    assert.equal(await registryRaw(page), registryBefore, "restore returns the registry to its exact previous bytes");
    await tab(page, "Active").click();
    await page.waitForTimeout(300);
    assert.equal(await row(page, doomed.id).count(), 1, "back in Active");
    await row(page, doomed.id).getByRole("button", { name: "Open", exact: true }).click();
    await page.waitForFunction(async (id) => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.id === id; }, doomed.id, { timeout: 60_000 });
    await page.waitForTimeout(1200);
    await closeDialog(page);
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(500);
    const worksheetText = clean(await section.innerText());
    assert.match(worksheetText, /Priced worksheet \(1\)/);
    assert.match(worksheetText, /2 ea . 18\.50 = AUD 37\.00/);
    await section.getByRole("button", { name: /Priced worksheet/ }).scrollIntoViewIfNeeded();
    await shot(page, vp.name, "02-restored-work-intact.png", "after bin and restore the priced worksheet line is intact");

    // 3. Permanent delete: only from the bin, only with the exact name typed.
    await openLibrary(page);
    await row(page, opened.id).getByRole("button", { name: "Open", exact: true }).click();
    await page.waitForFunction(async (id) => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.id === id; }, opened.id, { timeout: 60_000 });
    await page.waitForTimeout(1200);
    await openLibrary(page);
    await row(page, doomed.id).getByRole("button", { name: "Move to bin", exact: true }).click();
    await page.waitForTimeout(800);
    await tab(page, "Recycle bin").click();
    await row(page, doomed.id).getByRole("button", { name: "Delete permanently", exact: true }).click();
    const review = page.locator('section[aria-label="Delete project permanently"]');
    await review.waitFor();
    const confirmButton = review.getByRole("button", { name: "Delete permanently", exact: true });
    assert.equal(await confirmButton.isDisabled(), true, "disabled until the name is typed");
    await review.getByLabel("Type the project name to confirm").fill("new project");
    assert.equal(await confirmButton.isDisabled(), true, "a wrong-case name does not unlock it");
    await shot(page, vp.name, "03-delete-needs-typed-name.png", "permanent delete review with the confirm button disabled", 'section[aria-label="Delete project permanently"]');
    await review.getByLabel("Type the project name to confirm").fill(doomed.name);
    assert.equal(await confirmButton.isDisabled(), false);
    await confirmButton.click();
    await page.waitForTimeout(1200);
    assert.equal(await row(page, doomed.id).count(), 0, "gone from the bin");
    assert.deepEqual(await keysFor(page, doomed.id), [], "every stored record of the deleted project is gone");
    assert.equal((await registryIds(page)).includes(doomed.id), false);
    assert.equal((await currentJob(page)).id, opened.id, "the open project is untouched");
    assert.match(clean(await page.locator(".project-library").innerText()), /deleted permanently/);
    await page.evaluate(() => document.querySelector(".project-library")?.scrollIntoView({ block: "start" }));
    await shot(page, vp.name, "04-deleted-permanently.png", "after permanent delete: the bin is empty and the other project is unaffected");

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, doomed, opened, doomedKeysBefore: doomedKeys, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] bin -> restore (registry byte-identical) -> bin -> typed-name delete; " + doomedKeys.length + " stored records removed; errors=" + errors.length);
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log("B-08 PASS: recycle bin, exact restore and typed-name permanent delete at both viewports; 8 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /b08-recycle-bin\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
