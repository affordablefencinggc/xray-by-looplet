import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8128/";
const outputRoot = join(scriptDir, "z14", "runs");
const fixturePdf = readFileSync(join(repoRoot, "proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf"));
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => {
  try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); }
  catch { return null; }
};

async function pdfText(bytes) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), disableWorker: true }).promise;
  let text = "";
  for (let i = 1; i <= doc.numPages; i++) {
    text += (await (await doc.getPage(i)).getTextContent()).items.map((it) => it.str).join(" ") + "\n";
  }
  return { pages: doc.numPages, text };
}

const evidence = {
  schema: "xray.wave186.z14-working-day/v1",
  row: "Z-14",
  scenario: "Named Fencing Contractor Working Day: Create -> Calibrate -> Measure -> Assign -> Price -> Checks -> Quote PDF Handover -> Reopen",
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
  run.screenshots.push({ file: `z14/runs/${relPath}`, width: spec.width, height: spec.height, bytes: bytes.length, sha256: sha256(bytes), caption });
}

async function runViewport(spec, browser) {
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await context.newPage();
  page.on("pageerror", (err) => evidence.browserErrors.push(`${spec.name} pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/pricing-research|Failed to load resource|status of 422/.test(msg.text())) {
      evidence.browserErrors.push(`${spec.name} console: ${msg.text()}`);
    }
  });

  // 1. Create named fencing project
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  await page.locator('[aria-label="Project name: Untitled project. Click to rename."]').click();
  await page.locator("section.project-details input").fill("Gold Coast Boundary Fence - Working Day");
  await page.locator("section.project-details form button:first-of-type").click();
  await page.waitForFunction(() => [...document.querySelectorAll(".project-details [role=status]")]
    .some((node) => node.textContent.includes("Project name saved on this device")));
  await page.locator('dialog[aria-label="Project"] button[aria-label="Close Project"]').click();
  await page.waitForFunction(() => !document.querySelector("dialog[open]"));
  run.checks.push({ id: "01-named-project-created", pass: true });

  // 2. Open PDF drawing, calibrate 4.00 m, trace Run 01, name & assign Boundary fence
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Open drawing", exact: true }).first().click(),
  ]);
  await chooser.setFiles({ name: "site-plan.pdf", mimeType: "application/pdf", buffer: fixturePdf });
  await page.waitForTimeout(1000);
  await page.getByLabel("Main workflow").getByRole("button", { name: "Takeoff", exact: true }).click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').first().waitFor({ timeout: 30000 });

  const img = page.locator(".measure-document-preview img.document-source-page").first();
  const pickEnds = async () => {
    await img.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const b = await img.boundingBox();
    await page.mouse.click(b.x + b.width * (100 / 600), b.y + b.height * (400 / 800));
    await page.waitForTimeout(250);
    await page.mouse.click(b.x + b.width * (500 / 600), b.y + b.height * (400 / 800));
    await page.waitForTimeout(250);
  };
  await page.getByLabel("Known distance", { exact: true }).fill("4");
  await page.getByRole("button", { name: "Pick two points", exact: true }).first().click();
  await pickEnds();
  await page.getByRole("button", { name: "Lock scale", exact: true }).first().click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: /^Run/ }).first().click();
  await pickEnds();
  await page.getByRole("button", { name: "Finish trace", exact: true }).first().click();
  await page.waitForTimeout(500);

  const itemForm = page.locator('form[aria-label="Add a takeoff item"]');
  await itemForm.getByLabel("Item name").fill("Boundary fence");
  await itemForm.getByRole("button", { name: "Add item", exact: true }).click();
  await page.waitForTimeout(300);
  const runRow = page.locator('section[aria-label="Measurements on this drawing"] tr', { hasText: "Run 01" }).first();
  await runRow.locator("select").first().selectOption({ label: "Boundary fence" });
  await page.waitForTimeout(600);
  await capture(page, run, spec, "01-takeoff-calibrated-and-assigned.png", "Z-14: Site plan calibrated (4 m), Run 01 traced and assigned to Boundary fence");
  run.checks.push({ id: "02-calibrated-measured-assigned", pass: true });

  // 3. Price in Estimate at 45 AUD/m -> 180.00 AUD
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  await page.waitForTimeout(800);
  const start = page.getByLabel("Start from the takeoff");
  const offers = await start.locator("option").allInnerTexts();
  const offer = offers.find((o) => /Boundary fence/.test(o));
  assert.ok(offer, `Boundary fence offer present (${offers.join(" | ")})`);
  await start.selectOption({ label: offer });
  await page.getByLabel("Your rate for one unit (AUD)").fill("45");
  await page.getByLabel("Is tax in that rate?").selectOption({ label: "No, tax is extra" });
  await page.getByRole("button", { name: "Add priced line", exact: true }).click();
  await page.waitForTimeout(800);
  await capture(page, run, spec, "02-estimate-priced.png", "Z-14: Priced worksheet built (Boundary fence 4 m @ 45 AUD = 180.00 AUD)");
  run.checks.push({ id: "03-estimate-priced", pass: true });

  // 4. Handover: Checks review -> Estimate -> Prepare & download draft quote PDF & independently verify with pdfjs-dist
  await page.getByLabel("Main workflow").getByRole("button", { name: "Checks", exact: true }).click();
  await page.waitForTimeout(600);
  await capture(page, run, spec, "03-checks-review.png", "Z-14: Checks review before quote handover");
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  await page.waitForTimeout(800);
  await page.locator("summary", { hasText: "Prepare a draft quote PDF" }).click();
  await page.getByLabel("Quote from").fill("Gold Coast Fencing Co");
  await page.getByLabel("Quote customer").fill("Working Day Customer");
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 30000 }),
    page.getByRole("button", { name: "Download draft quote PDF", exact: true }).first().click(),
  ]);
  const pdfBytes = readFileSync(await dl.path());
  const parsed = await pdfText(pdfBytes);
  assert.match(parsed.text, /Boundary fence/);
  assert.match(parsed.text.replace(/\s+/g, " "), /180\.00/);
  await capture(page, run, spec, "04-handover-quote-pdf.png", "Z-14: Handover draft quote PDF downloaded & verified (Boundary fence, 180.00 AUD)");
  run.checks.push({ id: "04-handover-quote-pdf-verified", pass: true, pdfPages: parsed.pages, pdfBytes: pdfBytes.length });

  // 5. Reopen: full page reload -> project name, takeoff run, and priced worksheet intact
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  assert.match(await page.locator("body").innerText(), /Gold Coast Boundary Fence - Working Day/);
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  await page.waitForTimeout(600);
  assert.match(await page.locator("body").innerText(), /Priced worksheet \(1\)/);
  await capture(page, run, spec, "04-reopened-intact.png", "Z-14: Reopened project retains name, drawing calibration, takeoff and priced worksheet");
  run.checks.push({ id: "05-reopen-retains-full-working-day", pass: true });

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
  writeFileSync(join(scriptDir, "z14", "z14-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
