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
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8129/";
const outputRoot = join(scriptDir, "runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => {
  try {
    return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim();
  } catch {
    return null;
  }
};

const evidence = {
  schema: "xray.wave194.ph-so-live/v1",
  rows: ["PH-02", "PH-03", "SO-02", "SO-03", "SO-04", "SO-05", "Q-08-sanity", "X-05-sanity"],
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
  run.screenshots.push({
    file: `runs/${relPath}`,
    width: spec.width,
    height: spec.height,
    bytes: bytes.length,
    sha256: sha256(bytes),
    caption,
  });
}

async function openAdmin(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const panel = page.locator('[data-admin-verification-panel="true"]');
  await panel.waitFor({ timeout: 15000 });
  return panel;
}

async function runViewport(spec, browser) {
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await browser.newContext({
    viewport: { width: spec.width, height: spec.height },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  page.on("pageerror", (err) => evidence.browserErrors.push(`${spec.name} pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/pricing-research|Failed to load resource/.test(msg.text())) {
      evidence.browserErrors.push(`${spec.name} console: ${msg.text()}`);
    }
  });

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  const adminPanel = await openAdmin(page);

  // PH-02: Demolition & strip-out scheduling
  const phasingPanel = adminPanel.locator('[data-phasing-lifecycle-panel="true"]');
  await phasingPanel.waitFor({ timeout: 10000 });
  const ph02 = phasingPanel.locator('[data-ph02-panel="true"]');
  assert.equal(await ph02.locator("[data-ph02-disposal-total]").getAttribute("data-ph02-disposal-total"), "1320.00");
  assert.equal(await ph02.locator("[data-ph02-salvage-total]").getAttribute("data-ph02-salvage-total"), "600.00");
  assert.equal(await ph02.locator("[data-ph02-hazardous-total]").getAttribute("data-ph02-hazardous-total"), "1650.00");
  assert.equal(await ph02.locator("[data-ph02-demolition-total]").getAttribute("data-ph02-demolition-total"), "3570.00");
  assert.equal(await ph02.locator("[data-ph02-new-work-total]").getAttribute("data-ph02-new-work-total"), "3360.00");

  await ph02.getByLabel("Hazardous allowance quantity (m2)", { exact: true }).fill("20");
  assert.equal(await ph02.locator("[data-ph02-hazardous-total]").getAttribute("data-ph02-hazardous-total"), "3300.00");
  assert.equal(await ph02.locator("[data-ph02-demolition-total]").getAttribute("data-ph02-demolition-total"), "5220.00");
  assert.equal(await ph02.locator("[data-ph02-new-work-total]").getAttribute("data-ph02-new-work-total"), "3360.00");

  const hazCheckbox = ph02.getByLabel("Include hazardous asbestos strip-out", { exact: false });
  await hazCheckbox.uncheck();
  assert.equal(await ph02.locator("[data-ph02-hazardous-total]").getAttribute("data-ph02-hazardous-total"), "0.00");
  assert.equal(await ph02.locator("[data-ph02-demolition-total]").getAttribute("data-ph02-demolition-total"), "1920.00");
  assert.equal(await ph02.locator("[data-ph02-new-work-total]").getAttribute("data-ph02-new-work-total"), "3360.00");
  await hazCheckbox.check();
  assert.equal(await ph02.locator("[data-ph02-hazardous-total]").getAttribute("data-ph02-hazardous-total"), "3300.00");
  run.checks.push({ id: "PH-02-demolition-strip-out-separation", pass: true });

  // PH-03: Existing interface & tie-in matching (discontinued mismatch vs active exact)
  const ph03 = phasingPanel.locator('[data-ph03-panel="true"]');
  assert.equal(
    await ph03.locator("[data-ph03-match-status]").getAttribute("data-ph03-match-status"),
    "substituted-with-disclosure",
  );
  const subDisclosure = await ph03.locator("[data-ph03-disclosure]").innerText();
  assert.match(subDisclosure, /discontinued/i);
  assert.match(subDisclosure, /Trimdek/);
  assert.match(subDisclosure, /Klip-Lok 700/);
  assert.match(subDisclosure, /TRANS-KL700-FLASHING/);

  await ph03.getByLabel("Interface replacement scenario", { exact: true }).selectOption("active-exact");
  assert.equal(await ph03.locator("[data-ph03-match-status]").getAttribute("data-ph03-match-status"), "exact-match");
  assert.match(await ph03.locator("[data-ph03-disclosure]").innerText(), /Exact active profile match/i);

  await ph03.getByLabel("Interface replacement scenario", { exact: true }).selectOption("discontinued-substitute");
  assert.equal(
    await ph03.locator("[data-ph03-match-status]").getAttribute("data-ph03-match-status"),
    "substituted-with-disclosure",
  );
  run.checks.push({ id: "PH-03-interface-tie-in-matching", pass: true });

  await phasingPanel.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "01-phasing-lifecycle.png",
    "PH-02 & PH-03: Demolition/salvage/hazardous separation and discontinued tie-in substitution disclosure",
  );

  // SO-02..SO-05: Set-out & discrete solvers
  const setoutPanel = adminPanel.locator('[data-setout-solvers-panel="true"]');
  await setoutPanel.waitFor({ timeout: 10000 });

  // SO-02: 1D stock nesting
  const so02 = setoutPanel.locator('[data-so02-panel="true"]');
  await so02.getByRole("button", { name: "Run 1D stock nesting", exact: true }).click();
  assert.equal(await so02.locator("[data-so02-runs]").getAttribute("data-so02-runs"), "1");
  const sheets = Number(await so02.locator("[data-so02-sheets]").getAttribute("data-so02-sheets"));
  const reusable = Number(await so02.locator("[data-so02-reusable]").getAttribute("data-so02-reusable"));
  const scrap = Number(await so02.locator("[data-so02-scrap]").getAttribute("data-so02-scrap"));
  assert.ok(sheets >= 2 && Number.isFinite(reusable) && reusable >= 0 && Number.isFinite(scrap) && scrap >= 0);
  run.checks.push({ id: "SO-02-stock-nesting", pass: true, sheets, reusable, scrap });

  // SO-03: 2D sheet, panel & roll layout
  const so03 = setoutPanel.locator('[data-so03-panel="true"]');
  assert.equal(await so03.locator("[data-so03-stagger]").getAttribute("data-so03-stagger"), "true");
  const staggeredSheets = Number(await so03.locator("[data-so03-total-sheets]").getAttribute("data-so03-total-sheets"));
  const staggeredWaste = Number(await so03.locator("[data-so03-waste-pct]").getAttribute("data-so03-waste-pct"));
  assert.ok(staggeredSheets > 0 && Number.isFinite(staggeredWaste) && staggeredWaste >= 0);

  await so03.getByLabel("2D stagger offset (m)", { exact: true }).fill("0");
  assert.equal(await so03.locator("[data-so03-stagger]").getAttribute("data-so03-stagger"), "false");
  await so03.getByLabel("2D stagger offset (m)", { exact: true }).fill("1.2");
  assert.equal(await so03.locator("[data-so03-stagger]").getAttribute("data-so03-stagger"), "true");
  run.checks.push({ id: "SO-03-2d-sheet-layout", pass: true, staggeredSheets, staggeredWaste });

  // SO-04: True surface geometric development (90 deg & oblique 60 deg)
  const so04 = setoutPanel.locator('[data-so04-panel="true"]');
  const trueArea90 = Number(await so04.locator("[data-so04-true-area]").getAttribute("data-so04-true-area"));
  const trueValley90 = Number(await so04.locator("[data-so04-true-valley]").getAttribute("data-so04-true-valley"));
  const expectedTrueArea90 = 120 / Math.cos((22.5 * Math.PI) / 180);
  const expectedTrueValley90 =
    2.5 * Math.hypot(1, 1 / Math.tan((22.5 * Math.PI) / 180), 1 / Math.tan((30 * Math.PI) / 180));
  assert.ok(Math.abs(trueArea90 - expectedTrueArea90) < 0.01, `Unexpected 90deg true area: ${trueArea90}`);
  assert.ok(Math.abs(trueValley90 - expectedTrueValley90) < 0.01, `Unexpected 90deg true valley: ${trueValley90}`);

  await so04.getByLabel("Plan angle (deg)", { exact: true }).fill("60");
  const trueValley60 = Number(await so04.locator("[data-so04-true-valley]").getAttribute("data-so04-true-valley"));
  assert.ok(Number.isFinite(trueValley60) && Math.abs(trueValley60 - trueValley90) > 0.5);
  await so04.getByLabel("Plan angle (deg)", { exact: true }).fill("90");
  run.checks.push({ id: "SO-04-true-surface-development", pass: true, trueArea90, trueValley90, trueValley60 });

  // SO-05: Slope set-out & clearance (stepping vs raking)
  const so05 = setoutPanel.locator('[data-so05-panel="true"]');
  assert.equal(await so05.locator("[data-so05-mode]").getAttribute("data-so05-mode"), "stepping");
  assert.equal(await so05.locator("[data-so05-max-gap]").getAttribute("data-so05-max-gap"), "900.00");

  await so05.getByLabel("Elevation delta (mm)", { exact: true }).fill("400");
  assert.equal(await so05.locator("[data-so05-mode]").getAttribute("data-so05-mode"), "raking");
  assert.equal(await so05.locator("[data-so05-max-gap]").getAttribute("data-so05-max-gap"), "0.00");

  await so05.getByLabel("Elevation delta (mm)", { exact: true }).fill("1800");
  assert.equal(await so05.locator("[data-so05-mode]").getAttribute("data-so05-mode"), "stepping");
  run.checks.push({ id: "SO-05-slope-setout-stepping-raking", pass: true });

  await so05.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "02-setout-solvers.png",
    "SO-02..SO-05: 1D stock nesting, 2D staggered sheet layout, true surface valley & slope stepping/raking set-out",
  );

  // Q-08 & X-05 sanity check in AdminVerificationPanel
  await adminPanel.getByRole("button", { name: "Run engineering benchmarks", exact: true }).click();
  const bmReport = adminPanel.locator('[data-benchmark-report="true"]');
  await bmReport.waitFor({ timeout: 10000 });
  assert.equal(await bmReport.getAttribute("data-benchmark-total"), "5");
  assert.equal(await bmReport.getAttribute("data-benchmark-passed"), "5");
  assert.equal(await bmReport.getAttribute("data-benchmark-failed"), "0");

  await adminPanel.getByRole("button", { name: "Enqueue 3 batch jobs", exact: true }).click();
  await page.waitForTimeout(150);
  await adminPanel.getByRole("button", { name: "Run next job", exact: true }).click();
  await page.waitForTimeout(150);
  const jobStatuses = await adminPanel
    .locator("[data-batch-job]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-batch-status")));
  assert.deepEqual(jobStatuses, ["completed", "queued", "queued"]);
  await bmReport.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "03-admin-q08-x05-sanity.png",
    "Q-08 (5/5 benchmarks) & X-05 (batch queue enqueue + run next job) remain functional in AdminVerificationPanel",
  );
  run.checks.push({ id: "Q-08-and-X-05-admin-sanity", pass: true, jobStatuses });

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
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
  writeFileSync(join(scriptDir, "ph-so-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(
    JSON.stringify(
      {
        result: evidence.result,
        failure: evidence.failure,
        runs: evidence.runs.map((r) => ({
          viewport: r.viewport.name,
          checks: r.checks.length,
          screenshots: r.screenshots.length,
        })),
        browserErrors: evidence.browserErrors.length,
      },
      null,
      2,
    ),
  );
}
