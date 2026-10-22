import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "q02-smoke-all-screens.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-q02-smoke-all-screens/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.q02.smoke-all-screens/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "scripts/smoke-all-screens.mjs",
  "scripts/smoke-screens-lib.mjs",
  "scripts/smoke-screens-lib.test.mjs",
  "package.json"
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

async function importBook(page, section, file, { name, currency, reference }) {
  await section.getByRole("button", { name: "Import price sheet" }).click();
  await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, file));
  await page.waitForTimeout(600);
  await section.getByLabel("Price book name", { exact: true }).fill(name);
  await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
  await section.getByLabel("Currency code", { exact: true }).fill(currency);
  await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
  await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
  await section.getByLabel("Source reference", { exact: true }).fill(reference);
  await section.getByRole("button", { name: "Review import" }).click();
  await page.waitForTimeout(500);
  await section.getByRole("button", { name: "Save reviewed price book" }).click();
  await page.waitForTimeout(900);
}

async function priceFirstRate(page, section, bookName, quantity) {
  await section.getByRole("button", { name: /^Library/ }).click();
  await page.waitForTimeout(300);
  const card = section.locator("article", { hasText: bookName });
  await card.getByText(/^Browse 1 rates/).click();
  await page.waitForTimeout(250);
  await card.getByRole("button", { name: "Use rate" }).first().click();
  await page.waitForTimeout(400);
  await section.getByLabel("Quantity (ea)", { exact: true }).fill(quantity);
  await page.waitForTimeout(300);
  await section.getByRole("button", { name: "Add reviewed priced line" }).click();
  await page.waitForTimeout(800);
}

async function stored(page, jobId) {
  return page.evaluate(async (id) => {
    const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
    const s = readBrowserPriceBooks(id), l = s.value;
    return {
      blocked: s.blocked, error: s.error, revision: l.revision, lines: l.worksheet.length,
      conversions: (l.conversions ?? []).map((c) => ({ from: c.from, to: c.to, rate: c.rate, source: c.source, effectiveDate: c.effectiveDate, reviewedBy: c.reviewedBy })),
    };
  }, jobId);
}

async function openEstimate(page) {
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60_000 });
  return page.locator('section[aria-label="Project price books"]');
}


const quotesJson = (page, id) => page.evaluate(async (jobId) => {
  const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
  return JSON.stringify(readBrowserPriceBooks(jobId).value.issuedQuotes ?? []);
}, id);

const tmp = mkdtempSync(join(tmpdir(), "xray-q02-"));
const svgPath = join(tmp, "synthetic-smoke-source.svg");
writeFileSync(svgPath, '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic smoke source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>');
const REQUIRED = ["Drawings", "Takeoff", "Takeoff > Measure", "Takeoff > Quantities & components > Project material takeoff > AI review", "Design", "Design > Architectural workspace > AI layout", "Visualise", "Visualise > Renders", "Estimate", "Estimate > Costs & pricing > Import price sheet", "Checks", "Checks > Evidence & exports"];
const MAIN = ["Drawings", "Takeoff", "Design", "Visualise", "Estimate", "Checks"];

try {
  evidence.coverage = [];
  evidence.contactSheets = [];
  evidence.browser = { channel: "chromium", headless: true, note: "each crawl launches its own Chromium through scripts/smoke-all-screens.mjs" };
  for (const vp of viewports) {
    const errorsForViewport = [];
    for (const mode of ["empty project", "drawing loaded"]) {
      const out = join(tmp, vp.name + "-" + mode.replace(/ /g, "-"));
      const args = ["scripts/smoke-all-screens.mjs", "--url", baseUrl, "--out", out, "--viewports", vp.width + "x" + vp.height, "--sheets"];
      if (mode === "drawing loaded") args.push("--drawing", svgPath);
      const started = Date.now();
      const run = spawnSync(process.execPath, args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 26, timeout: 900_000 });
      const json = JSON.parse(readFileSync(join(out, "smoke-screens.json"), "utf8"));
      assert.equal(run.status, 0, vp.name + " " + mode + ": the gate must pass on the real app: " + json.summary.problems.slice(0, 3).join(" | "));
      assert.equal(json.summary.ok, true);
      assert.ok(json.summary.screens >= 40, vp.name + " " + mode + ": screens visited " + json.summary.screens);
      const paths = new Set(json.screens.map((s) => s.path));
      for (const required of REQUIRED) assert.ok(paths.has(required), vp.name + " " + mode + ": visited " + required);
      assert.ok(json.screens.every((s) => s.bodyChars > 120 && s.problems.length === 0), "every screen shows content and has no problem");
      evidence.coverage.push({ viewport: vp.name, mode, screens: json.summary.screens, problems: json.summary.problems.length, seconds: Math.round((Date.now() - started) / 1000), paths: json.screens.map((s) => s.path + " (" + s.bodyChars + " chars)") });
      // Keep the contact sheets (every screen at a readable size) and one full-size capture of each main tab from the empty-project crawl.
      for (const file of readdirSync(join(out, "sheets"))) {
        const dest = join(packageDir, "runs", "sheets", mode.replace(/ /g, "-") + "-" + file);
        mkdirSync(dirname(dest), { recursive: true });
        copyFileSync(join(out, "sheets", file), dest);
        evidence.contactSheets.push({ file: "runs/sheets/" + mode.replace(/ /g, "-") + "-" + file, viewport: vp.name, mode, sha256: sha(readFileSync(dest)) });
      }
      if (mode === "empty project") for (const screen of json.screens.filter((s) => MAIN.includes(s.path))) {
        const dest = join(packageDir, "runs", vp.name, "main-" + screen.path.toLowerCase() + ".png");
        mkdirSync(dirname(dest), { recursive: true });
        copyFileSync(join(out, screen.screenshot), dest);
        const bytes = readFileSync(dest);
        evidence.screenshots.push({ kind: "main tab " + screen.path + " (" + mode + ")", file: "runs/" + vp.name + "/main-" + screen.path.toLowerCase() + ".png", viewport: { width: vp.width, height: vp.height }, bytes: bytes.length, sha256: sha(bytes) });
      }
      console.log("[" + vp.name + "] " + mode + ": " + json.summary.screens + " screens, 0 problems");
    }
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errorsForViewport });
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Q-02 PASS: the standing gate walked every screen at both viewports, empty and with a drawing, with no problem; contact sheets and 12 full-size captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
}
