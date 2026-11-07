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
const resultPath = join(browserDir, "b03-duplicate-price-books.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const fixturePath = "proof/growth/2026-10-22-b03-duplicate-price-books/fixtures/b03-rates.csv";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.b03.duplicate-price-books/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: fixturePath, sha256: sha(readFileSync(join(repoRoot, fixturePath))) },
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/projectDuplicatePriceBooks.ts",
  "src/studio/pricing/projectDuplicatePriceBooks.test.ts",
  "src/studio/ProjectLibrary.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind) {
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

const readLibrary = (page, id) => page.evaluate(async (jobId) => {
  const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
  const s = readBrowserPriceBooks(jobId), l = s.value;
  return { blocked: s.blocked, error: s.error, jobId: l.jobId, books: l.books.map((b) => ({ id: b.id, name: b.name, revisions: b.revisions.length })),
    lines: l.worksheet.map((w) => ({ id: w.id, sourceLine: w.sourceLine, quantity: w.quantity })), issuedQuotes: (l.issuedQuotes ?? []).length };
}, id);
const rawLibrary = (page, id) => page.evaluate(async (jobId) => {
  const { priceBookKey } = await import("/src/studio/pricing/priceBooks.ts");
  return localStorage.getItem(priceBookKey(jobId));
}, id);
const currentJob = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return { id: j.id, name: j.name }; });

async function openEstimate(page) {
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60_000 });
  return page.locator('section[aria-label="Project price books"]');
}
async function openLibrary(page) {
  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  await page.waitForSelector(".project-library");
}
async function closeDialog(page) {
  if (await page.locator("dialog[open]").count()) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); }
  assert.equal(await page.locator("dialog[open]").count(), 0, "the project dialog must be closed");
}
async function addLine(page, section, rateIndex, quantity) {
  await section.getByRole("button", { name: /^Library/ }).click();
  await page.waitForTimeout(300);
  const card = section.locator("article", { hasText: "QA supplier rates" });
  await card.getByText(/^Browse \d+ rates/).click();
  await page.waitForTimeout(250);
  await card.getByRole("button", { name: "Use rate" }).nth(rateIndex).click();
  await page.waitForTimeout(400);
  await section.getByLabel("Quantity (ea)", { exact: true }).fill(quantity);
  await page.waitForTimeout(300);
  await section.getByRole("button", { name: "Add reviewed priced line" }).click();
  await page.waitForTimeout(900);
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
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    const original = await currentJob(page);
    let section = await openEstimate(page);

    await section.getByRole("button", { name: "Import price sheet" }).click();
    await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, fixturePath));
    await page.waitForTimeout(600);
    await section.getByLabel("Price book name", { exact: true }).fill("QA supplier rates");
    await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
    await section.getByLabel("Source reference", { exact: true }).fill("Synthetic B-03 fixture");
    await section.getByRole("button", { name: "Review import" }).click();
    await page.waitForTimeout(500);
    await section.getByRole("button", { name: "Save reviewed price book" }).click();
    await page.waitForTimeout(900);
    await addLine(page, section, 0, "2");
    const sourceBefore = await readLibrary(page, original.id);
    assert.equal(sourceBefore.books.length, 1);
    assert.equal(sourceBefore.lines.length, 1);
    assert.equal(sourceBefore.lines[0].sourceLine, 2, "the source line must price QA-POST (source line 2)");
    assert.equal(sourceBefore.lines[0].quantity, "2");
    const sourceRawBefore = await rawLibrary(page, original.id);

    // Duplicate the open project from the project library.
    await openLibrary(page);
    await page.locator(".project-library li", { hasText: original.id }).getByRole("button", { name: "Duplicate", exact: true }).click();
    // DERIVED 2026-11-07 (chief): since 883352f59 (2026-10-27) Duplicate opens a "Save a copy" review whose name is prefilled "<name> copy"; this one added click confirms it. Nothing else in this file changed (see browser/DERIVED-2026-11-07.md).
    await page.locator('section[aria-label="Save a copy"]').getByRole("button", { name: "Create copy", exact: true }).click();
    await page.waitForFunction(async (id) => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.id !== id; }, original.id, { timeout: 60_000 });
    await page.waitForTimeout(1200);
    const copy = await currentJob(page);
    assert.notEqual(copy.id, original.id);
    assert.match(copy.name, / copy$/);
    if (!(await page.locator(".project-library").count())) await openLibrary(page);
    await page.waitForTimeout(500);
    const listed = clean(await page.locator(".project-library").innerText());
    assert.ok(listed.includes(original.id) && listed.includes(copy.id), "both projects must be listed in the library");
    assert.match(listed, /supplier price books/);
    await page.evaluate(() => document.querySelector(".project-library-list")?.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(250);
    await shot(page, vp.name, "01-duplicate-created.png", "project library listing the source and its duplicate under separate identities");

    // The copy carries the books and the priced line under its own identity; the source is untouched.
    const copyLibrary = await readLibrary(page, copy.id);
    assert.equal(copyLibrary.jobId, copy.id);
    assert.deepEqual(copyLibrary.books, sourceBefore.books);
    assert.deepEqual(copyLibrary.lines, sourceBefore.lines);
    assert.equal(await rawLibrary(page, original.id), sourceRawBefore, "the source library must be byte-identical after duplicating");

    // Editing the copy does not touch the source.
    await closeDialog(page);
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(500);
    assert.match(clean(await section.innerText()), /Priced worksheet \(1\)/);
    await addLine(page, section, 1, "5");
    const copyAfterEdit = await readLibrary(page, copy.id);
    assert.equal(copyAfterEdit.lines.length, 2);
    assert.deepEqual(copyAfterEdit.lines.map((l) => l.sourceLine).sort(), [2, 3], "the copy adds QA-PALING (source line 3) beside the copied QA-POST line");
    assert.equal((await readLibrary(page, original.id)).lines.length, 1);
    assert.equal(await rawLibrary(page, original.id), sourceRawBefore);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(500);
    await section.getByRole("button", { name: /Priced worksheet/ }).scrollIntoViewIfNeeded();
    await shot(page, vp.name, "02-copy-edited-independently.png", "the copy now has two priced lines while the source keeps one");

    // Reload, switch back to the source and confirm both survive.
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    assert.equal((await currentJob(page)).id, copy.id);
    await openLibrary(page);
    await page.locator(".project-library li", { hasText: original.id }).getByRole("button", { name: "Open", exact: true }).click();
    await page.waitForFunction(async (id) => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.id === id; }, original.id, { timeout: 60_000 });
    await page.waitForTimeout(1200);
    await closeDialog(page);
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(600);
    const sourceText = clean(await section.innerText());
    assert.match(sourceText, /Priced worksheet \(1\)/);
    assert.match(sourceText, /2 ea x 18\.50 = AUD 37\.00/);
    // The rate list of the scenarios section names every rate in the book (including the paling), so the check is on the priced line the copy added, not on the rate name.
    assert.doesNotMatch(sourceText, /5 ea x 3\.00 = AUD 15\.00/, "the source must not show the priced line added in the copy");
    assert.equal((await readLibrary(page, copy.id)).lines.length, 2);
    await section.getByRole("button", { name: /Priced worksheet/ }).scrollIntoViewIfNeeded();
    await shot(page, vp.name, "03-source-still-one-line.png", "the source project, reopened after reload, still has its single priced line");

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, original, copy, sourceBefore, copyLibrary, copyAfterEdit, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] source " + original.id + " (1 line) | copy " + copy.id + " (2 lines) | errors=" + errors.length);
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log("B-03 PASS: duplicate carries price books under a new identity and stays independent; 6 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : String(error));
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
