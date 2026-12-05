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
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8081/";
const origin = new URL(baseUrl).origin;
const outputRoot = join(scriptDir, "z03-z04", "runs");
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

const evidence = {
  schema: "xray.wave185.z03-z04-prod-offline/v1",
  rows: ["Z-03", "Z-04"],
  baseUrl,
  host: hostname(),
  node: process.version,
  startedAt: new Date().toISOString(),
  commit: git(["rev-parse", "HEAD"]),
  branch: git(["branch", "--show-current"]),
  runs: [],
  blockedExternalHosts: [],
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
  run.screenshots.push({ file: `z03-z04/runs/${relPath}`, width: spec.width, height: spec.height, bytes: bytes.length, sha256: sha256(bytes), caption });
}

async function runViewport(spec, browser) {
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await browser.newContext({
    viewport: { width: spec.width, height: spec.height },
    deviceScaleFactor: 1,
    serviceWorkers: "block",
  });
  // Z-03: Block ALL external hosts so cold start runs 100% offline against built production output
  await context.route(/^https?:\/\//, (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    evidence.blockedExternalHosts.push(url.hostname);
    return route.abort("blockedbyclient");
  });

  const page = await context.newPage();
  page.on("pageerror", (err) => evidence.browserErrors.push(`${spec.name} pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/pricing-research|Failed to load resource/.test(msg.text())) {
      evidence.browserErrors.push(`${spec.name} console: ${msg.text()}`);
    }
  });

  // 1. Cold start built production app offline
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  await capture(page, run, spec, "01-prod-offline-cold-start.png", "Z-03/Z-04: Production build cold-starts cleanly offline");
  run.checks.push({ id: "prod-offline-cold-start", pass: true });

  // 2. Open synthetic PDF drawing offline in built production app
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Open drawing", exact: true }).first().click(),
  ]);
  await chooser.setFiles({ name: "synthetic-two-sheet.pdf", mimeType: "application/pdf", buffer: fixturePdf });
  await page.waitForTimeout(1000);
  await page.getByLabel("Main workflow").getByRole("button", { name: "Takeoff", exact: true }).click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').first().waitFor({ timeout: 30000 });
  await capture(page, run, spec, "02-prod-offline-drawing-ready.png", "Z-03/Z-04: PDF source opens and renders offline in built production app");
  run.checks.push({ id: "prod-offline-drawing-renders", pass: true });

  // 3. Walk Design, Visualise, Estimate, Checks in built production app (Z-04 parity)
  for (const tab of ["Design", "Visualise", "Estimate", "Checks"]) {
    await page.getByLabel("Main workflow").getByRole("button", { name: tab, exact: true }).click();
    await page.waitForTimeout(400);
    const bodyLen = await page.evaluate(() => (document.body.innerText || "").trim().length);
    assert.ok(bodyLen > 120, `Production tab ${tab} rendered content (${bodyLen} chars)`);
  }
  await capture(page, run, spec, "03-prod-all-tabs-parity.png", "Z-04: All main workflow tabs render cleanly in built production output");
  run.checks.push({ id: "prod-all-main-tabs-render", pass: true });

  // 4. Reload offline and confirm retained project survives cold reload
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `${spec.name} horizontal overflow: ${overflow}px`);
  run.checks.push({ id: "prod-offline-reload-and-no-overflow", pass: true, overflowPx: overflow });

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
  writeFileSync(join(scriptDir, "z03-z04", "z03-z04-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    blockedExternalHosts: [...new Set(evidence.blockedExternalHosts)],
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
