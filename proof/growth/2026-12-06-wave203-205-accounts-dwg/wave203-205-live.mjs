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
  schema: "xray.wave203-205.accounts-dwg-live/v1",
  rows: [
    "A-01", "A-02", "A-03", "A-04", "A-05", "A-06", "A-07", "A-08", "A-09", "A-11",
    "B-06", "I-02", "I-11", "V-05", "V-06", "V-07", "V-14", "Z-06",
  ],
  baseUrl,
  host: hostname(),
  node: process.version,
  startedAt: new Date().toISOString(),
  commit: git(["rev-parse", "HEAD"]),
  branch: git(["branch", "--show-current"]),
  runs: [],
  expectedSecurityRefusals: [],
  browserErrors: [],
  result: "RUNNING",
};

async function capture(page, run, spec, file, caption) {
  const relPath = join(spec.name, file).replace(/\\/g, "/");
  const fullPath = join(outputRoot, relPath);
  mkdirSync(dirname(fullPath), { recursive: true });
  await page.waitForTimeout(250);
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

async function openAdminPanels(page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Administration", exact: true }).click();
  const admin = page.locator('[data-admin-verification-panel="true"]');
  await admin.waitFor({ timeout: 15000 });
  return admin;
}

const browser = await chromium.launch({ headless: true });
try {
  for (let idx = 0; idx < viewports.length; idx += 1) {
    const spec = viewports[idx];
    const run = { viewport: spec.name, width: spec.width, height: spec.height, checks: [], screenshots: [] };
    evidence.runs.push(run);

    const ctxA = await browser.newContext({ viewport: { width: spec.width, height: spec.height } });
    const pageA = await ctxA.newPage();
    pageA.on("pageerror", (err) => evidence.browserErrors.push({ viewport: spec.name, kind: "pageerror", message: String(err) }));
    pageA.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (/^Failed to load resource: the server responded with a status of (400|401|403)\b/.test(text)) {
          evidence.expectedSecurityRefusals.push({ viewport: spec.name, message: text });
        } else {
          evidence.browserErrors.push({ viewport: spec.name, kind: "console.error", message: text });
        }
      }
    });

    await pageA.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await pageA.locator('[data-hydration-status="ready"]').waitFor({ timeout: 25000 });

    const admin = await openAdminPanels(pageA);
    const ws = admin.locator('[data-workspace-accounts-panel="true"]');
    const dwg = admin.locator('[data-native-dwg-panel="true"]');
    await ws.waitFor({ timeout: 10000 });
    await dwg.waitFor({ timeout: 10000 });

    // Q-08 & X-05 sanity check
    await admin.getByRole("button", { name: "Run engineering benchmarks" }).click();
    await admin.locator('[data-benchmark-report="true"]').waitFor({ timeout: 10000 });
    const passed = await admin.locator('[data-benchmark-report="true"]').getAttribute("data-benchmark-passed");
    assert.equal(passed, "5");
    run.checks.push({ id: "Q-08-sanity", pass: true, passed });

    // A-01 / A-02: Create Org A workspace with unique email per viewport run
    const suffix = `${idx}-${Date.now().toString(36)}`;
    const ownerEmail = `owner-${suffix}@alpha.example`;
    const viewerEmail = `viewer-${suffix}@alpha.example`;
    await ws.getByLabel("Organization name").fill(`Alpha Build ${suffix}`);
    await ws.getByLabel("Account email").fill(ownerEmail);
    await ws.getByLabel("Display name").fill("Alice Owner");
    await ws.getByLabel("Account password").fill("AlphaPass!2026");
    await ws.locator('[data-ws-action="create-org"]').click();
    await ws.locator('[data-ws-session-card="true"]').waitFor({ timeout: 10000 });
    assert.equal(await ws.locator('[data-ws-session-card="true"]').getAttribute("data-ws-role"), "owner");
    run.checks.push({ id: "A-01-A-02-create-org-session", pass: true });

    // B-06 / A-04 / A-05: Create synced project (rev 1) and save confirmed rev 2
    await ws.locator('[data-ws-action="create-project"]').click();
    await ws.locator('[data-ws-project-card="true"]').waitFor({ timeout: 10000 });
    const projectId = await ws.locator('[data-ws-project-card="true"]').getAttribute("data-ws-project-id");
    assert.ok(projectId && projectId.startsWith("prj_"));
    await ws.getByLabel("Revision note").fill("Confirmed Rev 2 takeoff");
    await ws.locator('[data-ws-action="save-revision"]').click();
    await pageA.waitForFunction(
      () => document.querySelector('[data-ws-project-card="true"]')?.getAttribute("data-ws-project-rev") === "2",
      { timeout: 10000 },
    );
    await ws.locator('[data-ws-action="approve-engineering"]').click();
    await pageA.waitForFunction(
      () => document.querySelector('[data-ws-project-card="true"]')?.textContent?.includes("Alice Owner"),
      { timeout: 10000 },
    );
    run.checks.push({ id: "B-06-device-a-rev2-confirmed", pass: true, projectId });

    // I-11: Connector grant, allowed scope, denied scope, revoke
    await ws.locator('[data-ws-action="grant-connector"]').click();
    await pageA.waitForFunction(
      () => document.querySelector('[data-ws-connector-status="true"]')?.textContent?.includes("Granted autodesk-acc"),
      { timeout: 10000 },
    );
    await ws.locator('[data-ws-action="test-connector-allow"]').click();
    await pageA.waitForFunction(
      () => document.querySelector('[data-ws-connector-status="true"]')?.textContent?.includes("Allowed read:drawings"),
      { timeout: 10000 },
    );
    await ws.locator('[data-ws-action="test-connector-deny"]').click();
    await pageA.waitForFunction(
      () => document.querySelector('[data-ws-connector-status="true"]')?.textContent?.includes("insufficient_scope"),
      { timeout: 10000 },
    );
    await ws.locator('[data-ws-action="revoke-connector"]').click();
    await pageA.waitForFunction(
      () => document.querySelector('[data-ws-connector-status="true"]')?.textContent?.includes("Revoked connector"),
      { timeout: 10000 },
    );
    await ws.locator('[data-ws-action="test-connector-allow"]').click();
    await pageA.waitForFunction(
      () => document.querySelector('[data-ws-connector-status="true"]')?.textContent?.includes("token_revoked"),
      { timeout: 10000 },
    );
    run.checks.push({ id: "I-11-connector-scopes-and-revocation", pass: true });

    // V-05 / V-06 / V-07 / V-14: Transmittal + durable receipt + download + revoke -> 403 + activity log
    await ws.locator('[data-ws-action="send-transmittal"]').click();
    await pageA.waitForFunction(
      () => document.querySelector('[data-ws-download-status="true"]')?.textContent?.includes("Issued durable receipt rcpt_"),
      { timeout: 10000 },
    );
    await ws.locator('[data-ws-action="test-download"]').click();
    await pageA.waitForFunction(
      () => document.querySelector('[data-ws-download-status="true"]')?.textContent?.includes("Downloaded (200)"),
      { timeout: 10000 },
    );
    await ws.locator('[data-ws-action="revoke-download"]').click();
    await pageA.waitForFunction(
      () => document.querySelector('[data-ws-download-status="true"]')?.textContent?.includes("Download link revoked"),
      { timeout: 10000 },
    );
    await ws.locator('[data-ws-action="test-download"]').click();
    await pageA.waitForFunction(
      () => document.querySelector('[data-ws-download-status="true"]')?.textContent?.includes("link_revoked"),
      { timeout: 10000 },
    );
    await ws.locator('[data-ws-action="load-activity"]').click();
    await pageA.waitForFunction(
      () => Number(document.querySelector('[data-ws-activity-count]')?.getAttribute("data-ws-activity-count") ?? "0") >= 3,
      { timeout: 10000 },
    );
    run.checks.push({ id: "V-05-06-07-14-transmittal-receipt-link-activity", pass: true });

    await ws.scrollIntoViewIfNeeded();
    await capture(pageA, run, spec, "01-workspace-accounts-rbac-transmittals.png", "Org workspace, confirmed rev 2, connector revocation, transmittal receipt & activity log");

    // A-03 / A-05 / B-06: Issue viewer invite, then open a COMPLETELY ISOLATED Device B browser context
    await ws.getByLabel("Invite email").fill(viewerEmail);
    await ws.getByLabel("Invite role").selectOption("viewer");
    await ws.locator('[data-ws-action="create-invite"]').click();
    await pageA.waitForFunction(
      () => (document.querySelector('input[aria-label="Invite token"]')?.value ?? "").startsWith("inv_"),
      { timeout: 10000 },
    );
    const inviteToken = await ws.getByLabel("Invite token").inputValue();

    // Isolated Device B context (empty localStorage, empty cookies) accepts invite and opens Device A's confirmed rev 2 with redacted rates
    const ctxB = await browser.newContext({ viewport: { width: spec.width, height: spec.height } });
    const pageB = await ctxB.newPage();
    pageB.on("pageerror", (err) => evidence.browserErrors.push({ viewport: `${spec.name}-deviceB`, kind: "pageerror", message: String(err) }));
    await pageB.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await pageB.locator('[data-hydration-status="ready"]').waitFor({ timeout: 25000 });
    const adminB = await openAdminPanels(pageB);
    const wsB = adminB.locator('[data-workspace-accounts-panel="true"]');
    await wsB.getByLabel("Invite token").fill(inviteToken);
    await wsB.getByLabel("Invitee name").fill("Vera Viewer");
    await wsB.locator('[data-ws-action="accept-invite"]').click();
    await wsB.locator('[data-ws-session-card="true"]').waitFor({ timeout: 10000 });
    assert.equal(await wsB.locator('[data-ws-session-card="true"]').getAttribute("data-ws-role"), "viewer");

    await wsB.getByLabel("Workspace project ID").fill(projectId);
    await wsB.locator('[data-ws-action="load-project"]').click();
    await wsB.locator('[data-ws-project-card="true"]').waitFor({ timeout: 10000 });
    assert.equal(await wsB.locator('[data-ws-project-card="true"]').getAttribute("data-ws-project-rev"), "2");
    assert.equal(await wsB.locator('[data-ws-project-card="true"]').getAttribute("data-ws-rates-visible"), "false");

    // Viewer CSV export must NOT contain restricted unit rate 14500
    await wsB.locator('[data-ws-action="export-csv"]').click();
    await wsB.locator('[data-ws-csv-preview="true"]').waitFor({ timeout: 10000 });
    const viewerCsvText = await wsB.locator('[data-ws-csv-preview="true"]').innerText();
    assert.doesNotMatch(viewerCsvText, /14500|9100|unit_rate_cents/);

    // Viewer attempting to save a revision is refused 403
    await wsB.locator('[data-ws-action="save-revision"]').click();
    await pageB.waitForFunction(
      () => document.querySelector('[data-ws-status="true"]')?.textContent?.includes("refused (403)"),
      { timeout: 10000 },
    );
    await wsB.scrollIntoViewIfNeeded();
    await capture(pageB, run, spec, "02-device-b-cross-device-viewer-redacted.png", "Device B opens confirmed rev 2 with restricted rates hidden in screen & CSV export and viewer edit refused (403)");
    run.checks.push({ id: "B-06-A-03-A-04-A-05-device-b-verified", pass: true });

    // Sign-out on Device B removes private view and revokes access
    await wsB.locator('[data-ws-action="sign-out"]').click();
    await pageB.waitForFunction(() => !document.querySelector('[data-ws-project-card="true"]'), { timeout: 10000 });
    run.checks.push({ id: "A-02-sign-out-clears-private-view", pass: true });
    await ctxB.close();

    // I-02: Native Windows DWG binary export -> independent ACadSharp readback -> unsupported RAY disclosure + invalid magic refusal
    await dwg.scrollIntoViewIfNeeded();
    await dwg.locator('[data-dwg-action="round-trip"]').click();
    await dwg.locator('[data-dwg-summary="true"]').waitFor({ timeout: 20000 });
    const sig = await dwg.locator('[data-dwg-summary="true"]').getAttribute("data-dwg-signature");
    const ent = await dwg.locator('[data-dwg-summary="true"]').getAttribute("data-dwg-entities");
    assert.match(sig ?? "", /^AC10(14|15|18|21|24|27|32)$/);
    assert.equal(ent, "3");
    const unsupportedText = await dwg.locator('[data-dwg-unsupported="true"]').innerText();
    assert.match(unsupportedText, /unsupported RAY/i);

    await dwg.locator('[data-dwg-action="test-bad-magic"]').click();
    await dwg.locator('[data-dwg-refusal="true"]').waitFor({ timeout: 10000 });
    const refusalText = await dwg.locator('[data-dwg-refusal="true"]').innerText();
    assert.match(refusalText, /400 \(unsupported_signature\)/);
    await capture(pageA, run, spec, "03-native-windows-dwg-acadsharp.png", "Native Windows ACadSharp binary DWG round-trip, unsupported RAY disclosure & invalid signature refusal");
    run.checks.push({ id: "I-02-native-windows-dwg-live", pass: true, signature: sig, entities: Number(ent) });

    // Verify 0px horizontal overflow
    const overflowPx = await pageA.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
    assert.equal(overflowPx, 0, `Horizontal overflow detected on ${spec.name}: ${overflowPx}px`);
    run.checks.push({ id: "overflow-zero", pass: true, overflowPx });

    await ctxA.close();
  }

  assert.equal(evidence.browserErrors.length, 0, `Browser errors: ${JSON.stringify(evidence.browserErrors)}`);
  assert.equal(evidence.expectedSecurityRefusals.length, 8, `Expected exactly 8 intentional 400/401/403 security probe refusals (4 desktop + 4 tablet)`);
  evidence.result = "PASS";
} catch (err) {
  evidence.result = "FAIL";
  evidence.error = String(err);
  throw err;
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(scriptDir, "wave203-205-live.json"), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}

console.log(JSON.stringify({
  result: evidence.result,
  runs: evidence.runs.map((r) => ({ viewport: r.viewport, checks: r.checks.length, screenshots: r.screenshots.length })),
  browserErrors: evidence.browserErrors.length,
}, null, 2));
