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
  schema: "xray.wave196.module-j-live/v1",
  rows: ["J-01", "J-02", "J-03", "J-04", "J-05", "J-06", "J-07", "J-08", "J-10", "J-11", "J-12", "J-13", "J-14"],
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

async function openModuleJ(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const hub = page.locator('[data-discipline-hub="true"]');
  await hub.waitFor({ timeout: 15000 });
  await hub.locator('[data-discipline-tab="J"]').click();
  const panel = hub.locator('[data-programme-commercial-panel="true"]');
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
  const panel = await openModuleJ(page);

  // J-01: Client, site & contact directory propagation
  const j01 = panel.locator('[data-j01-panel="true"]');
  assert.equal(
    await j01.locator("[data-j01-linked-contact]").getAttribute("data-j01-linked-contact"),
    "CON-01:sarah.mitchell@client.example:0400 111 222",
  );
  await j01.getByLabel("Contact email", { exact: true }).fill("sarah.updated@harbourline.example");
  await j01.getByRole("button", { name: "Save contact", exact: true }).click();
  assert.equal(
    await j01.locator("[data-j01-linked-contact]").getAttribute("data-j01-linked-contact"),
    "CON-01:sarah.updated@harbourline.example:0400 111 222",
  );
  run.checks.push({ id: "J-01-contact-directory-propagation", pass: true });

  // J-02: Brief & requirements traceability
  const j02 = panel.locator('[data-j02-panel="true"]');
  assert.equal(await j02.locator("[data-j02-orphans]").getAttribute("data-j02-orphans"), "1");
  assert.equal(await j02.locator('[data-j02-matrix="true"] tbody tr').count(), 2);
  run.checks.push({ id: "J-02-brief-traceability-matrix", pass: true });

  // J-03: Scope immutability & explicit Rev 2
  const j03 = panel.locator('[data-j03-panel="true"]');
  const rev1Hash = await j03.locator("[data-j03-rev1-hash]").getAttribute("data-j03-rev1-hash");
  assert.ok(rev1Hash && rev1Hash.length >= 16);
  assert.equal(await j03.locator("[data-j03-revision]").getAttribute("data-j03-revision"), "1");
  await j03.getByRole("button", { name: "Attempt direct edit (blocked)", exact: true }).click();
  await j03.locator('[data-j03-error="true"]').waitFor({ timeout: 5000 });
  assert.equal(await j03.locator("[data-j03-revision]").getAttribute("data-j03-revision"), "1");
  await j03.getByRole("button", { name: "Create scope Rev 2", exact: true }).click();
  assert.equal(await j03.locator("[data-j03-revision]").getAttribute("data-j03-revision"), "2");
  assert.equal(await j03.locator("[data-j03-rev1-hash]").getAttribute("data-j03-rev1-hash"), rev1Hash);
  run.checks.push({ id: "J-03-scope-immutability-revisioned", pass: true });

  // J-04: Work breakdown & cost codes rollup (no duplicates)
  const j04 = panel.locator('[data-j04-panel="true"]');
  assert.equal(await j04.locator("[data-j04-total]").getAttribute("data-j04-total"), "1230000");
  assert.equal(await j04.locator("[data-j04-duplicates]").getAttribute("data-j04-duplicates"), "0");
  run.checks.push({ id: "J-04-wbs-cost-code-rollup", pass: true });

  // J-05: Programme CPM duration & conflict detection
  const j05 = panel.locator('[data-j05-panel="true"]');
  assert.equal(await j05.locator("[data-j05-duration]").getAttribute("data-j05-duration"), "16");
  assert.equal(await j05.locator("[data-j05-conflicts]").getAttribute("data-j05-conflicts"), "0");
  await j05.getByLabel("Task A duration (days)", { exact: true }).fill("8");
  assert.equal(await j05.locator("[data-j05-duration]").getAttribute("data-j05-duration"), "19");
  assert.equal(await j05.locator("[data-j05-conflicts]").getAttribute("data-j05-conflicts"), "1");
  run.checks.push({ id: "J-05-programme-cpm-conflicts", pass: true });

  // J-06: Design deliverables & milestones overdue owner audit
  const j06 = panel.locator('[data-j06-panel="true"]');
  assert.equal(await j06.locator("[data-j06-overdue-count]").getAttribute("data-j06-overdue-count"), "1");
  assert.equal(await j06.locator("[data-j06-overdue-owner]").getAttribute("data-j06-overdue-owner"), "lead-eng");
  await j06.getByLabel("Audit current day", { exact: true }).fill("5");
  assert.equal(await j06.locator("[data-j06-overdue-count]").getAttribute("data-j06-overdue-count"), "0");
  await j06.getByLabel("Audit current day", { exact: true }).fill("20");
  assert.equal(await j06.locator("[data-j06-overdue-count]").getAttribute("data-j06-overdue-count"), "1");
  await j06.getByLabel("Audit current day", { exact: true }).fill("15");
  assert.equal(await j06.locator("[data-j06-overdue-count]").getAttribute("data-j06-overdue-count"), "1");
  run.checks.push({ id: "J-06-overdue-deliverables-owner", pass: true });

  // J-07: Resources & capacity overallocation detection
  const j07 = panel.locator('[data-j07-panel="true"]');
  assert.equal(await j07.locator("[data-j07-overallocations]").getAttribute("data-j07-overallocations"), "2");
  run.checks.push({ id: "J-07-resource-overallocation", pass: true });

  await j05.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "01-module-j-01-to-07.png",
    "J-01..J-07: CPM duration & deadline conflict, overdue deliverable owner & resource overallocation",
  );

  // J-08: Contracts & commitments reconciliation
  const j08 = panel.locator('[data-j08-panel="true"]');
  assert.equal(await j08.locator("[data-j08-authorized]").getAttribute("data-j08-authorized"), "1250000");
  assert.equal(await j08.locator("[data-j08-committed]").getAttribute("data-j08-committed"), "680000");
  run.checks.push({ id: "J-08-contract-po-reconciliation", pass: true });

  // J-10: Procurement schedule ROS vs lead-time
  const j10 = panel.locator('[data-j10-panel="true"]');
  assert.equal(await j10.locator("[data-j10-late-count]").getAttribute("data-j10-late-count"), "1");
  run.checks.push({ id: "J-10-procurement-schedule", pass: true });

  // J-11: Meeting decisions & actions linked to doc/rev/owner
  const j11 = panel.locator('[data-j11-panel="true"]');
  assert.equal(await j11.locator("[data-j11-decisions]").getAttribute("data-j11-decisions"), "1");
  await j11.getByLabel("Meeting decision summary", { exact: true }).fill("Confirm acoustic seal at south gate");
  await j11.getByRole("button", { name: "Add linked decision", exact: true }).click();
  assert.equal(await j11.locator("[data-j11-decisions]").getAttribute("data-j11-decisions"), "2");
  assert.match(await j11.locator("[data-j11-decisions]").innerText(), /DWG-A101 Rev C.*elec-lead/);
  run.checks.push({ id: "J-11-meeting-decisions-linked", pass: true });

  // J-12: Progress payment evidence refusal on unverified & over-claimed work
  const j12 = panel.locator('[data-j12-panel="true"]');
  assert.equal(await j12.locator("[data-j12-total]").getAttribute("data-j12-total"), "462500");
  await j12.getByLabel("Claim measurement", { exact: true }).selectOption("MEAS-02");
  await j12.getByRole("button", { name: "Validate claim line", exact: true }).click();
  await j12.locator('[data-j12-refusal="true"]').waitFor({ timeout: 5000 });
  assert.equal(await j12.locator("[data-j12-total]").getAttribute("data-j12-total"), "462500");

  await j12.getByRole("button", { name: "Attempt over-claim", exact: true }).click();
  await j12.locator('[data-j12-refusal="true"]').waitFor({ timeout: 5000 });
  assert.equal(await j12.locator("[data-j12-total]").getAttribute("data-j12-total"), "462500");

  await j12.getByLabel("Claim measurement", { exact: true }).selectOption("MEAS-01");
  await j12.getByLabel("Claimed quantity", { exact: true }).fill("30");
  await j12.getByRole("button", { name: "Validate claim line", exact: true }).click();
  assert.equal(await j12.locator("[data-j12-total]").getAttribute("data-j12-total"), "555000");
  run.checks.push({ id: "J-12-progress-claim-evidence-gate", pass: true });

  // J-13: Portfolio search & permission filtering
  const j13 = panel.locator('[data-j13-panel="true"]');
  assert.equal(await j13.locator("[data-j13-count]").getAttribute("data-j13-count"), "2");
  assert.equal(await j13.locator("[data-j13-aggregate]").getAttribute("data-j13-aggregate"), "2090000");
  await j13.getByLabel("Portfolio active user", { exact: true }).selectOption("bob");
  assert.equal(await j13.locator("[data-j13-count]").getAttribute("data-j13-count"), "2");
  assert.equal(await j13.locator("[data-j13-aggregate]").getAttribute("data-j13-aggregate"), "2940000");
  assert.doesNotMatch(await j13.innerText(), /Coolangatta Coastal Fence/);
  await j13.getByLabel("Portfolio search query", { exact: true }).fill("Byron");
  assert.equal(await j13.locator("[data-j13-count]").getAttribute("data-j13-count"), "1");
  assert.equal(await j13.locator("[data-j13-aggregate]").getAttribute("data-j13-aggregate"), "2100000");
  run.checks.push({ id: "J-13-portfolio-permission-search", pass: true });

  await j11.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "02-module-j-08-to-13.png",
    "J-08, J-10..J-13: Meeting decisions, progress payment gate & permission-filtered portfolio",
  );

  // J-14: Closeout archive -> full page reload -> reopen with intact issue history
  const j14 = panel.locator('[data-j14-panel="true"]');
  assert.equal(await j14.locator("[data-j14-state]").getAttribute("data-j14-state"), "active");
  assert.equal(await j14.locator("[data-j14-issues-count]").getAttribute("data-j14-issues-count"), "2");
  await j14.getByRole("button", { name: "Archive closeout", exact: true }).click();
  assert.equal(await j14.locator("[data-j14-state]").getAttribute("data-j14-state"), "archived");
  assert.equal(await j14.locator("[data-j14-issues-count]").getAttribute("data-j14-issues-count"), "2");

  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  const panelAfter = await openModuleJ(page);
  const j14After = panelAfter.locator('[data-j14-panel="true"]');
  assert.equal(await j14After.locator("[data-j14-state]").getAttribute("data-j14-state"), "archived");
  assert.equal(await j14After.locator("[data-j14-issues-count]").getAttribute("data-j14-issues-count"), "2");

  await j14After.getByRole("button", { name: "Reopen closeout", exact: true }).click();
  assert.equal(await j14After.locator("[data-j14-state]").getAttribute("data-j14-state"), "active");
  assert.equal(await j14After.locator("[data-j14-issues-count]").getAttribute("data-j14-issues-count"), "2");
  await j14After.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "03-module-j-14-closeout-reopen.png",
    "J-14: Closeout archived across full page reload and reopened with intact 2-issue history",
  );
  run.checks.push({ id: "J-14-closeout-archive-reload-reopen", pass: true });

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
  writeFileSync(join(scriptDir, "module-j-live.json"), JSON.stringify(evidence, null, 2) + "\n");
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
