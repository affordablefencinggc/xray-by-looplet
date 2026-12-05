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
  schema: "xray.wave198.module-o-live/v1",
  rows: [
    "O-01",
    "O-02",
    "O-03",
    "O-04",
    "O-05",
    "O-06",
    "O-07",
    "O-08",
    "O-09",
    "O-10",
    "O-11",
    "O-12",
    "O-13",
    "O-14",
  ],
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

async function openModuleO(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const admin = page.locator('[data-admin-verification-panel="true"]');
  await admin.waitFor({ timeout: 15000 });
  const hub = admin.locator('[data-discipline-hub="true"]');
  await hub.waitFor({ timeout: 15000 });
  await hub.locator('[data-discipline-tab="O"]').click();
  const panel = hub.locator('[data-operations-fm-panel="true"]');
  await panel.waitFor({ timeout: 15000 });
  return { admin, hub, panel };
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
  const { admin, panel } = await openModuleO(page);

  // O-01: Asset register & location hierarchy search
  const o01 = panel.locator('[data-o01-panel="true"]');
  assert.equal(await o01.locator("[data-o01-count]").getAttribute("data-o01-count"), "4");
  await o01.getByLabel("Filter space", { exact: true }).selectOption("SP-L1-PLANT");
  assert.equal(await o01.locator("[data-o01-count]").getAttribute("data-o01-count"), "2");
  await o01.getByLabel("Filter system", { exact: true }).selectOption("HVAC");
  assert.equal(await o01.locator("[data-o01-count]").getAttribute("data-o01-count"), "1");
  await o01.getByLabel("Filter asset ID", { exact: true }).fill("AST-HVAC-01");
  assert.equal(await o01.locator("[data-o01-count]").getAttribute("data-o01-count"), "1");
  assert.match(await o01.innerText(), /North Campus \/ Block A \/ L1 \/ Main Plant Room/);
  await o01.getByLabel("Filter asset ID", { exact: true }).fill("");
  await o01.getByLabel("Filter space", { exact: true }).selectOption("");
  await o01.getByLabel("Filter system", { exact: true }).selectOption("");
  assert.equal(await o01.locator("[data-o01-count]").getAttribute("data-o01-count"), "4");
  run.checks.push({ id: "O-01-asset-register-hierarchy-search", pass: true });

  // O-02: O&M manuals and warranty expiry status
  const o02 = panel.locator('[data-o02-panel="true"]');
  assert.equal(await o02.locator("[data-o02-count]").getAttribute("data-o02-count"), "3");
  const initialWarrantyStatuses = await o02
    .locator("[data-o02-status]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-o02-status")));
  assert.deepEqual(initialWarrantyStatuses, ["expiring-soon", "expired", "active"]);
  await o02.getByLabel("Warranty as-of date", { exact: true }).fill("2026-12-25");
  const laterWarrantyStatuses = await o02
    .locator("[data-o02-status]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-o02-status")));
  assert.deepEqual(laterWarrantyStatuses, ["expired", "expired", "active"]);
  run.checks.push({ id: "O-02-manuals-warranty-expiry", pass: true });

  // O-03: Practical completion blocked by open defect -> cleared when verified-closed
  const o03 = panel.locator('[data-o03-panel="true"]');
  assert.equal(await o03.locator("[data-o03-ready]").getAttribute("data-o03-ready"), "false");
  assert.equal(await o03.locator("[data-o03-open-count]").getAttribute("data-o03-open-count"), "2");
  await o03.getByRole("button", { name: /DEF-01.*Toggle closed/ }).click();
  await o03.getByRole("button", { name: /DEF-02.*Toggle closed/ }).click();
  assert.equal(await o03.locator("[data-o03-open-count]").getAttribute("data-o03-open-count"), "0");
  assert.equal(await o03.locator("[data-o03-ready]").getAttribute("data-o03-ready"), "true");
  run.checks.push({ id: "O-03-practical-completion-defects-gate", pass: true });

  // O-04: PM recurrence work-order generator
  const o04 = panel.locator('[data-o04-panel="true"]');
  assert.equal(await o04.locator("[data-o04-count]").getAttribute("data-o04-count"), "4");
  await o04.getByLabel("PM interval days", { exact: true }).fill("45");
  assert.equal(await o04.locator("[data-o04-count]").getAttribute("data-o04-count"), "3");
  assert.match(await o04.innerText(), /pm-PM-AHU-Q-d45 \(day 45\)/);
  run.checks.push({ id: "O-04-pm-recurrence-generator", pass: true });

  // O-05: Reactive WO linear transition & skip refusal
  const o05 = panel.locator('[data-o05-panel="true"]');
  assert.equal(await o05.locator("[data-o05-state]").getAttribute("data-o05-state"), "requested");
  await o05.getByRole("button", { name: "Step: completed", exact: true }).click();
  await o05.locator('[data-o05-error="true"]').waitFor({ timeout: 5000 });
  assert.equal(await o05.locator("[data-o05-state]").getAttribute("data-o05-state"), "requested");
  await o05.getByRole("button", { name: "Step: assigned", exact: true }).click();
  assert.equal(await o05.locator("[data-o05-state]").getAttribute("data-o05-state"), "assigned");
  await o05.getByRole("button", { name: "Step: in-progress", exact: true }).click();
  assert.equal(await o05.locator("[data-o05-state]").getAttribute("data-o05-state"), "in-progress");
  await o05.getByRole("button", { name: "Step: completed", exact: true }).click();
  assert.equal(await o05.locator("[data-o05-state]").getAttribute("data-o05-state"), "completed");
  await o05.getByRole("button", { name: "Step: verified", exact: true }).click();
  assert.equal(await o05.locator("[data-o05-state]").getAttribute("data-o05-state"), "verified");
  run.checks.push({ id: "O-05-reactive-wo-linear-transitions", pass: true });

  // O-06: Append condition assessment retaining evidence & date
  const o06 = panel.locator('[data-o06-panel="true"]');
  assert.equal(await o06.locator("[data-o06-count]").getAttribute("data-o06-count"), "2");
  await o06.getByRole("button", { name: "Append inspection", exact: true }).click();
  assert.equal(await o06.locator("[data-o06-count]").getAttribute("data-o06-count"), "3");
  assert.match(await o06.innerText(), /2026-12-05.*INSP-003.*thermography.*ir:\/\/ahu-01-dec\.png by R\. Singh/);
  run.checks.push({ id: "O-06-condition-assessment-history", pass: true });

  // O-07: Spare parts consumption & atomic over-draw refusal
  const o07 = panel.locator('[data-o07-panel="true"]');
  assert.equal(await o07.locator("[data-o07-refused]").getAttribute("data-o07-refused"), "0");
  await o07.getByRole("button", { name: "Record consumption", exact: true }).click();
  assert.equal(await o07.locator("[data-o07-refused]").getAttribute("data-o07-refused"), "1");
  await o07.locator('[data-o07-refusal-msg="true"]').waitFor({ timeout: 5000 });
  assert.match(await o07.locator("tbody tr").first().innerText(), /PART-FLT-400\s+12\s+4\s+8\s+OK/);
  await o07.getByLabel("Consume spare part qty", { exact: true }).fill("5");
  await o07.getByRole("button", { name: "Record consumption", exact: true }).click();
  assert.match(await o07.locator("tbody tr").first().innerText(), /PART-FLT-400\s+12\s+9\s+3\s+REORDER/);
  run.checks.push({ id: "O-07-spare-parts-atomic-refusal", pass: true });

  await o05.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "01-module-o-01-to-07.png",
    "O-01..O-07: Asset register, warranties, PC defects, PM WOs, reactive WO verified, condition history & atomic spare parts",
  );

  // O-08: QR/barcode lookup & guest cost redaction (including retired asset)
  const o08 = panel.locator('[data-o08-panel="true"]');
  assert.equal(await o08.locator("[data-o08-role]").getAttribute("data-o08-role"), "guest");
  assert.equal(await o08.locator("[data-o08-status]").getAttribute("data-o08-status"), "active");
  assert.match(await o08.innerText(), /manuals: 0 · work orders: 0 · cost restricted: true/);
  await o08.getByLabel("QR viewer role", { exact: true }).selectOption("supervisor");
  assert.equal(await o08.locator("[data-o08-role]").getAttribute("data-o08-role"), "supervisor");
  assert.match(await o08.innerText(), /manuals: 1 · work orders: 1 · cost restricted: false/);
  await o08.getByRole("button", { name: "Scan retired pump (QR-PMP-99)", exact: true }).click();
  assert.equal(await o08.locator("[data-o08-status]").getAttribute("data-o08-status"), "retired");
  await o08.getByLabel("QR viewer role", { exact: true }).selectOption("guest");
  assert.match(await o08.innerText(), /manuals: 0 · work orders: 0 · cost restricted: true/);
  run.checks.push({ id: "O-08-qr-lookup-role-redaction", pass: true });

  // O-09: Space floor area/occupancy update & over-capacity check
  const o09 = panel.locator('[data-o09-panel="true"]');
  assert.equal(await o09.locator("[data-o09-total-area]").getAttribute("data-o09-total-area"), "184");
  assert.equal(await o09.locator("[data-o09-utilization]").getAttribute("data-o09-utilization"), "116.67");
  assert.match(await o09.innerText(), /\[OVER CAPACITY\]/);
  await o09.getByLabel("Admin suite area m2", { exact: true }).fill("160");
  assert.equal(await o09.locator("[data-o09-total-area]").getAttribute("data-o09-total-area"), "224");
  assert.equal(await o09.locator("[data-o09-utilization]").getAttribute("data-o09-utilization"), "87.5");
  assert.doesNotMatch(await o09.innerText(), /\[OVER CAPACITY\]/);
  run.checks.push({ id: "O-09-space-occupancy-reconciliation", pass: true });

  // O-10: Meter series gap & calibration check
  const o10 = panel.locator('[data-o10-panel="true"]');
  assert.equal(await o10.locator("[data-o10-gaps]").getAttribute("data-o10-gaps"), "1");
  assert.equal(await o10.locator("[data-o10-calibration-expired]").getAttribute("data-o10-calibration-expired"), "true");
  await o10.getByLabel("Meter calibration valid days", { exact: true }).fill("365");
  assert.equal(await o10.locator("[data-o10-calibration-expired]").getAttribute("data-o10-calibration-expired"), "false");
  assert.equal(await o10.locator("[data-o10-gaps]").getAttribute("data-o10-gaps"), "1");
  run.checks.push({ id: "O-10-meter-gaps-calibration", pass: true });

  // O-11: Disconnected/stale BMS feed never appearing current
  const o11 = panel.locator('[data-o11-panel="true"]');
  assert.equal(await o11.locator("[data-o11-current-count]").getAttribute("data-o11-current-count"), "1");
  assert.equal(await o11.locator("[data-o11-stale-count]").getAttribute("data-o11-stale-count"), "1");
  assert.equal(await o11.locator("[data-o11-disconnected-count]").getAttribute("data-o11-disconnected-count"), "1");
  await o11.getByRole("button", { name: "Toggle AHU-01 feed connection", exact: true }).click();
  assert.equal(await o11.locator("[data-o11-current-count]").getAttribute("data-o11-current-count"), "0");
  assert.equal(await o11.locator("[data-o11-disconnected-count]").getAttribute("data-o11-disconnected-count"), "2");
  await o11.getByRole("button", { name: "Toggle AHU-01 feed connection", exact: true }).click();
  await o11.getByLabel("BMS clock offset sec", { exact: true }).fill("300");
  assert.equal(await o11.locator("[data-o11-current-count]").getAttribute("data-o11-current-count"), "0");
  assert.equal(await o11.locator("[data-o11-stale-count]").getAttribute("data-o11-stale-count"), "2");
  run.checks.push({ id: "O-11-bms-stale-disconnected-guard", pass: true });

  // O-12: SLA business-hours escalation
  const o12 = panel.locator('[data-o12-panel="true"]');
  assert.equal(await o12.locator("[data-o12-escalated-count]").getAttribute("data-o12-escalated-count"), "1");
  await o12.getByLabel("SLA priority", { exact: true }).selectOption("P2");
  assert.equal(await o12.locator("[data-o12-escalated-count]").getAttribute("data-o12-escalated-count"), "0");
  await o12.getByLabel("SLA priority", { exact: true }).selectOption("P1");
  await o12.getByLabel("SLA evaluated ISO", { exact: true }).fill("2026-12-07T09:00:00Z");
  assert.equal(await o12.locator("[data-o12-escalated-count]").getAttribute("data-o12-escalated-count"), "1");
  assert.match(await o12.innerText(), /elapsed 9 business h \/ target 4 h/);
  run.checks.push({ id: "O-12-sla-business-hours-escalation", pass: true });

  // O-13: Lifecycle renewal escalated AUD forecast
  const o13 = panel.locator('[data-o13-panel="true"]');
  const initialTotalAud = Number(await o13.locator("[data-o13-total-aud]").getAttribute("data-o13-total-aud"));
  assert.ok(initialTotalAud > 80000);
  await o13.getByLabel("Renewal escalation pct", { exact: true }).fill("5");
  const escalatedTotalAud = Number(await o13.locator("[data-o13-total-aud]").getAttribute("data-o13-total-aud"));
  assert.ok(escalatedTotalAud > initialTotalAud);
  run.checks.push({ id: "O-13-lifecycle-renewal-escalation", pass: true, initialTotalAud, escalatedTotalAud });

  // O-14: Decommissioning asset preserving history count & refusing double-retire
  const o14 = panel.locator('[data-o14-panel="true"]');
  await o14.getByRole("button", { name: "Decommission AST-ELEC-02", exact: true }).click();
  assert.equal(await o14.locator("[data-o14-status]").getAttribute("data-o14-status"), "retired");
  assert.equal(await o14.locator("[data-o14-preserved-history]").getAttribute("data-o14-preserved-history"), "5");
  await o14.getByRole("button", { name: "Decommission AST-ELEC-02", exact: true }).click();
  await o14.locator('[data-o14-error="true"]').waitFor({ timeout: 5000 });
  assert.equal(await o14.locator("[data-o14-preserved-history]").getAttribute("data-o14-preserved-history"), "5");
  run.checks.push({ id: "O-14-decommission-preserves-history", pass: true });

  await o10.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "02-module-o-08-to-14.png",
    "O-08..O-14: QR role redaction, space capacity, meter calibration, BMS stale/disconnected, SLA weekend logic, renewal & decommission",
  );

  // Q-08 & X-05 sanity check in AdminVerificationPanel
  await admin.getByRole("button", { name: "Run engineering benchmarks", exact: true }).click();
  const bmReport = admin.locator('[data-benchmark-report="true"]');
  await bmReport.waitFor({ timeout: 10000 });
  assert.equal(await bmReport.getAttribute("data-benchmark-total"), "5");
  assert.equal(await bmReport.getAttribute("data-benchmark-passed"), "5");
  assert.equal(await bmReport.getAttribute("data-benchmark-failed"), "0");

  await admin.getByRole("button", { name: "Enqueue 3 batch jobs", exact: true }).click();
  await page.waitForTimeout(150);
  await admin.getByRole("button", { name: "Run next job", exact: true }).click();
  await page.waitForTimeout(150);
  const jobStatuses = await admin
    .locator("[data-batch-job]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-batch-status")));
  assert.deepEqual(jobStatuses, ["completed", "queued", "queued"]);
  await bmReport.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "03-admin-q08-x05-sanity.png",
    "Q-08 benchmarks (5/5 pass) & X-05 batch queue sanity inside AdminVerificationPanel",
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
  writeFileSync(join(scriptDir, "module-o-live.json"), JSON.stringify(evidence, null, 2) + "\n");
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
