import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "d11-sheet-name-suggestions.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-d11-sheet-name-suggestions/fixtures/";
const fixtures = { pdf: "proof/growth/2026-10-22-d11-sheet-name-suggestions/fixtures/synthetic-titled-3-page.pdf" };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.d11.sheet-name-suggestions/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/sheetSuggestions.ts",
  "src/studio/sheetSuggestionsPdf.ts",
  "src/studio/SheetManager.tsx",
  "src/studio/sheetSuggestions.test.ts"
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

const register = (page) => page.locator('section[aria-label="Manage source sheets"]');
const names = (page) => register(page).locator(".sheet-manager-title strong").allInnerTexts();

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click({ force: true })]);
    await chooser.setFiles(join(repoRoot, fixtures.pdf));
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.activePlanBinary !== null && s.lastSavedJobRevision === s.job.revision; }, null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(900);
    await register(page).waitFor({ timeout: 20_000 });

    // 1. Before anything is asked for: generic names, no suggestion.
    assert.deepEqual(await names(page), ["Sheet 1", "Sheet 2", "Sheet 3"]);
    assert.equal(await register(page).locator("[data-suggestion]").count(), 0, "no suggestion appears on its own");
    await shot(page, vp.name, "01-generic-names-before.png", "imported pages carry the generic names and no suggestion until asked", '[aria-label="Manage source sheets"]');

    // 2. Ask: suggestions appear, labelled, with Accept, Edit first and Ignore; the page without text says so; no confidence is shown; nothing is renamed.
    await register(page).getByRole("button", { name: "Suggest names from page text" }).click();
    await register(page).locator('[data-suggestion="suggested"]').first().waitFor({ timeout: 30_000 });
    const text = (await register(page).innerText()).replace(/\s+/g, " ");
    assert.match(text, /Suggested name from the page text \(not confirmed\): Synthetic ground floor plan/);
    assert.match(text, /Suggested name from the page text \(not confirmed\): Synthetic roof plan/);
    assert.match(text, /No suggested name: OCR found no text it is sure of\./);
    assert.ok(!/confidence|%\s*sure|probab/i.test(text), "no invented confidence");
    assert.match(text, /2 of 3 pages have a suggested name from their printed text\. Nothing was renamed\./);
    assert.deepEqual(await names(page), ["Sheet 1", "Sheet 2", "Sheet 3"], "asking renamed nothing");
    await shot(page, vp.name, "02-suggestions-shown.png", "two pages show a labelled, unconfirmed suggestion with Accept, Edit first and Ignore; the page with no text says so", '[aria-label="Manage source sheets"]');
    found["suggestions"] = "2 suggested (labelled, unconfirmed), 1 'no text found', no confidence, nothing renamed";

    // 3. Accept one, edit one, ignore the other.
    const row = (n) => register(page).locator('li[data-original-page="' + n + '"]');
    await row(1).getByRole("button", { name: "Accept" }).click();
    await page.waitForTimeout(1200);
    assert.deepEqual((await names(page))[0], "Synthetic ground floor plan", "Accept renames the sheet");
    await row(3).getByRole("button", { name: "Edit first" }).click();
    await page.getByLabel("Sheet name").fill("Synthetic roof plan (edited)");
    await page.getByRole("button", { name: /Save/ }).first().click();
    await page.waitForTimeout(1200);
    assert.equal((await names(page))[2], "Synthetic roof plan (edited)", "Edit first lets the person change it before saving");
    assert.equal((await names(page))[1], "Sheet 2", "the page with no suggestion keeps its generic name");
    found["accept and edit"] = "Accept applies the suggestion; Edit first applies the person's own wording";

    // 4. The saved names survive a reload; an ignored suggestion is gone and was never applied.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(1200);
    assert.deepEqual(await names(page), ["Synthetic ground floor plan", "Sheet 2", "Synthetic roof plan (edited)"]);
    assert.equal(await register(page).locator("[data-suggestion]").count(), 0, "suggestions are not kept: they are asked for again");
    await shot(page, vp.name, "03-names-after-reload.png", "accepted and edited names persist; suggestions do not", '[aria-label="Manage source sheets"]');
    found["reload"] = "names persist, suggestions do not";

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
  console.log("D-11 PASS");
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
