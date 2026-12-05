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
  schema: "xray.wave195.avi-live/v1",
  rows: ["A-13", "A-14", "V-08", "V-13", "I-06", "I-12", "Q-08-sanity", "X-05-sanity"],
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

  // --- OrgGovernancePanel (A-13, A-14, V-08) ---
  const orgPanel = adminPanel.locator('[data-org-governance-panel="true"]');
  await orgPanel.waitFor({ timeout: 10000 });

  // A-13: Custom fields & classifications
  const a13 = orgPanel.locator('[data-a13-panel="true"]');
  await a13.getByLabel("Fire rating", { exact: true }).selectOption("");
  await a13.getByRole("button", { name: "Validate & export JSON bundle", exact: true }).click();
  assert.equal(await a13.locator("[data-a13-status]").getAttribute("data-a13-valid"), "false");
  assert.match(await a13.locator("[data-a13-status]").innerText(), /Fire rating.*required/i);

  await a13.getByLabel("Fire rating", { exact: true }).selectOption("FRL 60/60/60");
  await a13.getByRole("button", { name: "Validate & export JSON bundle", exact: true }).click();
  assert.equal(await a13.locator("[data-a13-status]").getAttribute("data-a13-valid"), "true");
  assert.match(await a13.locator("[data-a13-bundle]").innerText(), /xray\.custom-fields-bundle\/v1/);

  await a13.getByRole("button", { name: "Test missing-required import", exact: true }).click();
  assert.equal(await a13.locator("[data-a13-import-status]").getAttribute("data-a13-import-ok"), "false");
  assert.match(await a13.locator("[data-a13-import-status]").innerText(), /rec-missing/i);

  await a13.getByRole("button", { name: "Import exported bundle", exact: true }).click();
  assert.equal(await a13.locator("[data-a13-import-status]").getAttribute("data-a13-import-ok"), "true");
  assert.match(await a13.locator("[data-a13-import-status]").innerText(), /Imported 1 validated record/);
  run.checks.push({ id: "A-13-custom-fields-roundtrip-and-validation", pass: true });

  // A-14: Organization templates with immutable revisions
  const a14 = orgPanel.locator('[data-a14-panel="true"]');
  const a14Status = a14.locator("[data-a14-latest-rev]");
  assert.equal(await a14Status.getAttribute("data-a14-latest-rev"), "1");
  assert.equal(await a14Status.getAttribute("data-a14-pinned-rev"), "1");
  assert.equal(await a14Status.getAttribute("data-a14-pinned-height"), "1800");

  await a14.getByRole("button", { name: "Publish template Rev 2", exact: true }).click();
  assert.equal(await a14Status.getAttribute("data-a14-latest-rev"), "2");
  assert.equal(await a14Status.getAttribute("data-a14-pinned-rev"), "1");
  assert.equal(await a14Status.getAttribute("data-a14-pinned-height"), "1800");

  await a14.getByRole("button", { name: "Preview upgrade", exact: true }).click();
  assert.equal(await a14.locator("[data-a14-preview]").getAttribute("data-a14-diffs"), "1");
  assert.match(await a14.locator("[data-a14-preview]").innerText(), /wallHeightMm 1800 -> 2100/);
  assert.equal(await a14Status.getAttribute("data-a14-pinned-rev"), "1");

  await a14.getByRole("button", { name: "Apply upgrade to Rev 2", exact: true }).click();
  assert.equal(await a14Status.getAttribute("data-a14-pinned-rev"), "2");
  assert.equal(await a14Status.getAttribute("data-a14-pinned-height"), "2100");
  assert.equal(await a14.locator("[data-a14-preview]").getAttribute("data-a14-diffs"), "0");
  run.checks.push({ id: "A-14-immutable-template-revisions", pass: true });

  // V-08: Role/ownership-scoped notifications
  const v08 = orgPanel.locator('[data-v08-panel="true"]');
  const v08Result = v08.locator("[data-v08-result]");
  assert.equal(await v08Result.getAttribute("data-v08-authorized"), "true");
  assert.equal(await v08Result.getAttribute("data-v08-redacted"), "internalMarginAud,executiveAuditNote");
  const ownerText = await v08Result.innerText();
  assert.match(ownerText, /TASK-42/);
  assert.doesNotMatch(ownerText, /4250|rebate/);

  await v08.getByLabel("Notification viewer ID", { exact: true }).fill("installer-99");
  await v08.getByRole("button", { name: "Build scoped notification", exact: true }).click();
  assert.equal(await v08Result.getAttribute("data-v08-authorized"), "false");

  await v08.getByLabel("Notification viewer role", { exact: true }).selectOption("unauthorized-guest");
  await v08.getByRole("button", { name: "Build scoped notification", exact: true }).click();
  assert.equal(await v08Result.getAttribute("data-v08-authorized"), "false");

  await v08.getByLabel("Notification viewer role", { exact: true }).selectOption("estimator");
  await v08.getByLabel("Notification viewer ID", { exact: true }).fill("est-01");
  await v08.getByRole("button", { name: "Build scoped notification", exact: true }).click();
  assert.equal(await v08Result.getAttribute("data-v08-authorized"), "true");
  assert.equal(await v08Result.getAttribute("data-v08-redacted"), "executiveAuditNote");
  const estText = await v08Result.innerText();
  assert.match(estText, /4250/);
  assert.doesNotMatch(estText, /rebate/);

  await v08.getByLabel("Notification viewer role", { exact: true }).selectOption("task-owner-installer");
  await v08.getByLabel("Notification viewer ID", { exact: true }).fill("installer-07");
  await v08.getByRole("button", { name: "Build scoped notification", exact: true }).click();
  assert.equal(await v08Result.getAttribute("data-v08-authorized"), "true");
  run.checks.push({ id: "V-08-role-scoped-notifications", pass: true });

  await a14.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "01-org-governance.png",
    "A-13, A-14, V-08: Validated custom field bundle, template revision upgrade, and role-scoped notification",
  );

  // --- ExchangeInterchangePanel (V-13, I-06, I-12) ---
  const exPanel = adminPanel.locator('[data-exchange-interchange-panel="true"]');
  await exPanel.waitFor({ timeout: 10000 });

  // V-13: External consultant exchange reconciliation
  const v13 = exPanel.locator('[data-v13-panel="true"]');
  await v13.getByRole("button", { name: "Reconcile invalid package return", exact: true }).click();
  const v13Status = v13.locator("[data-v13-status]");
  assert.equal(await v13Status.getAttribute("data-v13-ok"), "false");
  assert.match(await v13Status.innerText(), /Package identity mismatch/i);

  await v13.getByRole("button", { name: "Reconcile stale-base return", exact: true }).click();
  assert.equal(await v13Status.getAttribute("data-v13-ok"), "true");
  assert.equal(await v13Status.getAttribute("data-v13-stale"), "true");
  assert.equal(await v13Status.getAttribute("data-v13-removed"), "1");
  assert.match(await v13Status.innerText(), /STALE BASE CONFLICT/);

  await v13.getByRole("button", { name: "Reconcile current-base return", exact: true }).click();
  assert.equal(await v13Status.getAttribute("data-v13-ok"), "true");
  assert.equal(await v13Status.getAttribute("data-v13-stale"), "false");
  assert.equal(await v13Status.getAttribute("data-v13-added"), "1");
  assert.equal(await v13Status.getAttribute("data-v13-modified"), "1");
  run.checks.push({ id: "V-13-consultant-exchange-reconciliation", pass: true });

  // I-06: STEP AP214 solid export & independent parser verification
  const i06 = exPanel.locator('[data-i06-panel="true"]');
  await i06.getByRole("button", { name: "Verify corrupted STEP sample", exact: true }).click();
  const i06Status = i06.locator("[data-i06-status]");
  assert.equal(await i06Status.getAttribute("data-i06-ok"), "false");
  assert.match(await i06Status.innerText(), /SI_UNIT\(\.MILLI\.,\.METRE\.\)/);

  await i06.getByRole("button", { name: "Export & verify STEP AP214 solid", exact: true }).click();
  assert.equal(await i06Status.getAttribute("data-i06-ok"), "true");
  assert.equal(await i06Status.getAttribute("data-i06-faces"), "6");
  assert.equal(await i06Status.getAttribute("data-i06-vertices"), "8");
  assert.equal(await i06Status.getAttribute("data-i06-dims"), "2400x65x1800");
  assert.match(await i06Status.innerText(), /ISO 10303-21:2016/);
  assert.match(await i06Status.innerText(), /not externally certified/);
  run.checks.push({ id: "I-06-step-ap214-brep-roundtrip", pass: true });

  // I-12: Versioned API & durable webhook ack deduplication across reload
  const i12 = exPanel.locator('[data-i12-panel="true"]');
  const i12Status = i12.locator("[data-i12-status]");
  assert.equal(await i12Status.getAttribute("data-i12-api-version"), "2026-12-01");
  assert.equal(await i12Status.getAttribute("data-i12-ack-count"), "0");
  assert.equal(await i12Status.getAttribute("data-i12-delivery-count"), "0");

  await i12.getByRole("button", { name: "Dispatch transient 503", exact: true }).click();
  assert.equal(await i12Status.getAttribute("data-i12-last-status"), "retry-scheduled");
  assert.equal(await i12Status.getAttribute("data-i12-last-backoff"), "500");

  await i12.getByRole("button", { name: "Dispatch transient 503", exact: true }).click();
  assert.equal(await i12Status.getAttribute("data-i12-last-status"), "retry-scheduled");
  assert.equal(await i12Status.getAttribute("data-i12-last-backoff"), "1000");

  await i12.getByRole("button", { name: "Dispatch 200 OK", exact: true }).click();
  assert.equal(await i12Status.getAttribute("data-i12-last-status"), "acknowledged");
  assert.equal(await i12Status.getAttribute("data-i12-ack-count"), "1");
  assert.equal(await i12Status.getAttribute("data-i12-delivery-count"), "3");

  await i06.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "02-exchange-interchange.png",
    "V-13, I-06, I-12: Consultant package reconciliation, STEP AP214 6-face/8-vertex verification & webhook retry/ack",
  );

  // Reload to verify I-12 durable ack deduplication
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  const adminAfter = await openAdmin(page);
  const i12After = adminAfter.locator('[data-i12-panel="true"]');
  const i12StatusAfter = i12After.locator("[data-i12-status]");
  assert.equal(await i12StatusAfter.getAttribute("data-i12-ack-count"), "1");
  assert.equal(await i12StatusAfter.getAttribute("data-i12-delivery-count"), "3");

  await i12After.getByRole("button", { name: "Dispatch 200 OK", exact: true }).click();
  assert.equal(await i12StatusAfter.getAttribute("data-i12-last-status"), "deduplicated");
  assert.equal(await i12StatusAfter.getAttribute("data-i12-ack-count"), "1");
  assert.equal(await i12StatusAfter.getAttribute("data-i12-delivery-count"), "4");
  assert.equal(await i12StatusAfter.getAttribute("data-i12-last-backoff"), "0");
  await i12After.scrollIntoViewIfNeeded();
  await capture(
    page,
    run,
    spec,
    "03-i12-reload-dedup.png",
    "I-12: Durable ack persists across reload and deduplicates duplicate dispatch",
  );
  run.checks.push({ id: "I-12-versioned-webhook-reload-dedup", pass: true });

  // Q-08 & X-05 sanity check in AdminVerificationPanel
  await adminAfter.getByRole("button", { name: "Run engineering benchmarks", exact: true }).click();
  const bmReport = adminAfter.locator('[data-benchmark-report="true"]');
  await bmReport.waitFor({ timeout: 10000 });
  assert.equal(await bmReport.getAttribute("data-benchmark-total"), "5");
  assert.equal(await bmReport.getAttribute("data-benchmark-passed"), "5");
  assert.equal(await bmReport.getAttribute("data-benchmark-failed"), "0");

  await adminAfter.getByRole("button", { name: "Enqueue 3 batch jobs", exact: true }).click();
  await page.waitForTimeout(150);
  await adminAfter.getByRole("button", { name: "Run next job", exact: true }).click();
  await page.waitForTimeout(150);
  const jobStatuses = await adminAfter
    .locator("[data-batch-job]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-batch-status")));
  assert.deepEqual(jobStatuses, ["completed", "queued", "queued"]);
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
  writeFileSync(join(scriptDir, "avi-live.json"), JSON.stringify(evidence, null, 2) + "\n");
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
