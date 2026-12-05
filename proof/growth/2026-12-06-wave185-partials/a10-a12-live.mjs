import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8127/";
const outputRoot = join(scriptDir, "a10-a12", "runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => {
  try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); }
  catch { return null; }
};

const evidence = {
  schema: "xray.wave185.a10-a12-live/v1",
  rows: ["A-10", "A-12"],
  baseUrl,
  host: hostname(),
  node: process.version,
  startedAt: new Date().toISOString(),
  commit: git(["rev-parse", "HEAD"]),
  branch: git(["branch", "--show-current"]),
  runs: [],
  browserErrors: [],
  result: "RUNNING",
};

async function capture(page, run, spec, file, caption) {
  const relPath = join(spec.name, file).replace(/\\/g, "/");
  const fullPath = join(outputRoot, relPath);
  mkdirSync(dirname(fullPath), { recursive: true });
  await page.waitForTimeout(200);
  const bytes = await page.screenshot({ path: fullPath, fullPage: false });
  assert.equal(bytes.readUInt32BE(16), spec.width);
  assert.equal(bytes.readUInt32BE(20), spec.height);
  run.screenshots.push({ file: `a10-a12/runs/${relPath}`, width: spec.width, height: spec.height, bytes: bytes.length, sha256: sha256(bytes), caption });
}

async function runViewport(spec, browser) {
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("pageerror", (err) => evidence.browserErrors.push(`${spec.name} pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/pricing-research|Failed to load resource/.test(msg.text())) {
      evidence.browserErrors.push(`${spec.name} console: ${msg.text()}`);
    }
  });

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });

  // A-12: Design workspace shows explicit millimetre (mm) units
  await page.getByLabel("Main workflow").getByRole("button", { name: "Design", exact: true }).click();
  await page.waitForTimeout(400);
  const designBody = await page.locator("body").innerText();
  assert.match(designBody, /\bmm\b|millimetre/i, "A-12: Design workspace declares explicit millimetre units");
  await capture(page, run, spec, "01-a12-explicit-mm-units.png", "A-12: Design workspace declares explicit millimetre (mm) units");
  run.checks.push({ id: "A-12-explicit-mm-units", pass: true });

  // A-12: Estimate -> Import price sheet declares explicit ISO-4217 currency, tax basis & effective date
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  const books = page.locator('section[aria-label="Project price books"]');
  await books.waitFor({ timeout: 30000 });
  await books.getByRole("button", { name: "Import price sheet" }).click();
  await page.waitForTimeout(300);
  const csvBuffer = Buffer.from("SKU,Description,Unit,Rate\nPOST-65,Galvanised steel post 65x65,ea,45.00\n", "utf8");
  await books.locator('input[aria-label="Supplier price file"]').setInputFiles({ name: "regional-aud-sheet.csv", mimeType: "text/csv", buffer: csvBuffer });
  await page.waitForTimeout(500);
  await books.getByLabel("Price book name", { exact: true }).fill("AU Regional Sheet");
  await books.getByLabel("Supplier", { exact: true }).fill("Synthetic AU Supplier");
  await books.getByLabel("Currency code", { exact: true }).fill("AUD");
  await books.locator("label:has-text('Tax basis') select").selectOption("exclusive");
  await books.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await books.getByLabel("Effective date", { exact: true }).fill("2026-12-05");
  await books.getByLabel("Source reference", { exact: true }).fill("Synthetic AU regional rate card rev 1");
  await books.getByRole("button", { name: "Review import" }).click();
  await page.waitForTimeout(400);
  await books.getByRole("button", { name: "Save reviewed price book" }).click();
  await page.waitForTimeout(700);
  await books.getByRole("button", { name: /^Library/ }).click();
  await page.waitForTimeout(400);
  const libText = await books.innerText();
  assert.match(libText, /AU Regional Sheet/);
  assert.match(libText, /AUD/);
  assert.match(libText, /2026-12-05/);
  assert.match(libText, /tax excluded|exclusive|ex-tax|10%/i);
  await books.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await capture(page, run, spec, "02-a12-regional-currency-date-tax.png", "A-12: Explicit ISO-4217 AUD currency, 2026-12-05 effective date, and 10% ex-tax basis saved");
  run.checks.push({ id: "A-12-currency-date-tax-persisted", pass: true });

  // A-10: Audit trail — verify revision & UTC timestamp on screen and in saved price book storage
  assert.match(libText, /Saved to this device \| library revision \d+ \| \d{2}:\d{2}:\d{2} UTC/);
  const stored = await page.evaluate(async () => {
    const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
    const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") || "null");
    const lib = readBrowserPriceBooks(job?.id ?? "default").value;
    return { revision: lib.revision, bookCount: lib.books.length, revCount: lib.books[0]?.revisions?.length ?? 0 };
  });
  assert.ok(stored.revision >= 1 && stored.bookCount >= 1 && stored.revCount >= 1, "A-10: saved price book records revision history");
  run.checks.push({ id: "A-10-revision-and-timestamp-recorded", pass: true, stored });

  // Reload persistence check for both A-10 and A-12
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  const booksAfter = page.locator('section[aria-label="Project price books"]');
  await booksAfter.waitFor({ timeout: 30000 });
  await booksAfter.getByRole("button", { name: /^Library/ }).click();
  await page.waitForTimeout(400);
  const afterText = await booksAfter.innerText();
  assert.match(afterText, /AU Regional Sheet/);
  assert.match(afterText, /AUD/);
  assert.match(afterText, /2026-12-05/);
  await capture(page, run, spec, "03-a10-a12-after-reload.png", "A-10 & A-12: Revisioned regional price book and timestamp survive full page reload");
  run.checks.push({ id: "A-10-A-12-reload-persistence", pass: true });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `${spec.name} horizontal overflow: ${overflow}px`);
  run.checks.push({ id: "no-horizontal-overflow", pass: true, overflowPx: overflow });

  await context.close();
}

mkdirSync(outputRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const spec of viewports) await runViewport(spec, browser);
  assert.deepEqual(evidence.browserErrors, [], `Browser errors: ${evidence.browserErrors.join(" | ")}`);
  evidence.result = "PASS";
} catch (err) {
  evidence.result = "FAIL";
  evidence.failure = String(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await browser.close();
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(scriptDir, "a10-a12", "a10-a12-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
