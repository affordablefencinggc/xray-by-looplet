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
const resultPath = join(browserDir, "e06-apply-price-book.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-e06-apply-price-book/fixtures/";
const fixtures = { one: rel + "e06-r1.csv", two: rel + "e06-r2.csv" };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.e06.apply-price-book/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/priceBookApply.ts",
  "src/studio/pricing/priceBookApply.test.ts",
  "src/studio/pricing/ApplyRevisionSection.tsx",
  "src/studio/pricing/priceBooks.ts",
  "src/studio/pricing/PriceBookPanel.tsx",
  "src/studio/pricing/priceBooks.css"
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

async function importRevision(page, section, file, { target, name, reference, date }) {
  await section.getByRole("button", { name: "Import price sheet" }).click();
  await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, file));
  await page.waitForTimeout(600);
  if (target) await section.locator("label:has-text('Save as') select").selectOption({ label: target });
  if (name) await section.getByLabel("Price book name", { exact: true }).fill(name);
  await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
  await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
  await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await section.getByLabel("Effective date", { exact: true }).fill(date);
  await section.getByLabel("Source reference", { exact: true }).fill(reference);
  await section.getByRole("button", { name: "Review import" }).click();
  await page.waitForTimeout(500);
  await section.getByRole("button", { name: "Save reviewed price book" }).click();
  await page.waitForTimeout(900);
}

async function stored(page, jobId) {
  return page.evaluate(async (id) => {
    const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
    const s = readBrowserPriceBooks(id), l = s.value;
    return {
      blocked: s.blocked, error: s.error, revision: l.revision,
      lastApply: l.lastApply ? { revision: l.lastApply.appliedRevision, lines: l.lastApply.lines.length } : null,
      worksheet: l.worksheet.map((w) => ({ bookRevision: w.bookRevision, sourceLine: w.sourceLine, quantity: w.quantity })),
    };
  }, jobId);
}

async function openEstimate(page) {
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60_000 });
  return page.locator('section[aria-label="Project price books"]');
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
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    let section = await openEstimate(page);

    await importRevision(page, section, fixtures.one, { name: "QA supplier rates", reference: "Synthetic E-06 revision 1", date: "2026-10-22" });
    for (let i = 0; i < 3; i++) {
      await section.getByText("Browse 3 rates and source details").click();
      await page.waitForTimeout(250);
      await section.getByRole("button", { name: "Use rate" }).nth(i).click();
      await page.waitForTimeout(400);
      await section.getByLabel("Quantity (ea)", { exact: true }).fill(String(i + 2));
      await page.waitForTimeout(300);
      await section.getByRole("button", { name: "Add reviewed priced line" }).click();
      await page.waitForTimeout(800);
      await section.getByRole("button", { name: /^Library/ }).click();
      await page.waitForTimeout(300);
    }
    await importRevision(page, section, fixtures.two, { target: "New revision of QA supplier rates", reference: "Synthetic E-06 revision 2", date: "2026-11-01" });
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(500);
    const before = await stored(page, jobId);
    assert.equal(before.worksheet.length, 3);
    assert.ok(before.worksheet.every((w) => w.bookRevision === 1));

    const apply = section.locator('[aria-label="Apply a price book revision"]');
    await apply.scrollIntoViewIfNeeded();
    await apply.locator("label:has-text('Price book') select").selectOption({ label: "QA supplier rates" });
    await apply.locator("label:has-text('Apply revision') select").selectOption("2");
    await apply.getByRole("button", { name: "Preview changes" }).click();
    await page.waitForTimeout(400);
    let text = clean(await apply.innerText());
    assert.match(text, /2 will change/);
    assert.match(text, /1 cannot be applied/);
    assert.match(text, /Unit differs \(ea to m\)/);
    assert.match(text, /Rate 18\.50 -> 24\.00 \(\+5\.5\)/);
    await apply.locator("article", { hasText: "QA-RAIL" }).getByLabel("Keep this line at its current rate").check();
    await page.waitForTimeout(300);
    text = clean(await apply.innerText());
    assert.match(text, /1 will change/);
    assert.match(text, /1 manual/);
    assert.equal((await stored(page, jobId)).revision, before.revision, "preview must not change saved data");
    await apply.getByRole("heading", { name: "Apply a price book revision" }).scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('[aria-label="Apply a price book revision"]')?.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(250);
    await shot(page, vp.name, "01-preview.png", "preview: one change, one unit mismatch kept, one manual rate kept");

    await apply.getByRole("button", { name: /^Apply to 1 line/ }).click();
    await page.waitForTimeout(1000);
    const applied = await stored(page, jobId);
    assert.deepEqual(applied.worksheet.map((w) => w.bookRevision), [2, 1, 1]);
    assert.deepEqual(applied.lastApply, { revision: 2, lines: 1 });
    assert.equal(applied.error, null);

    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(600);
    const afterReload = await stored(page, jobId);
    assert.deepEqual(afterReload.worksheet, applied.worksheet);
    assert.deepEqual(afterReload.lastApply, applied.lastApply);
    const apply2 = section.locator('[aria-label="Apply a price book revision"]');
    assert.match(clean(await apply2.innerText()), /Last apply: QA supplier rates revision 2, 1 line/);
    await apply2.getByRole("button", { name: "Undo last apply" }).scrollIntoViewIfNeeded();
    await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent === "Undo last apply"); b?.scrollIntoView({ block: "center" }); });
    await page.waitForTimeout(250);
    await shot(page, vp.name, "02-applied-undo-available.png", "after apply and reload: one line on revision 2, undo available");

    await apply2.getByRole("button", { name: "Undo last apply" }).click();
    await page.waitForTimeout(1000);
    const undone = await stored(page, jobId);
    assert.deepEqual(undone.worksheet, before.worksheet, "undo must restore the previous pins exactly");
    assert.equal(undone.lastApply, null);
    assert.equal(undone.error, null);
    await page.evaluate(() => document.querySelector('[aria-label="Apply a price book revision"]')?.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(250);
    await shot(page, vp.name, "03-after-undo.png", "after undo: all lines back on revision 1, no undo record");

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, before, applied, afterReload, undone, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] before=" + JSON.stringify(before.worksheet.map((w) => w.bookRevision)) +
      " applied=" + JSON.stringify(applied.worksheet.map((w) => w.bookRevision)) +
      " undone=" + JSON.stringify(undone.worksheet.map((w) => w.bookRevision)) + " errors=" + errors.length);
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log("E-06 PASS: preview, apply, reload persistence and exact undo at both viewports; 6 captures written for inspection");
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
