import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const packageDir = resolve(scriptDir, "..");
const repoRoot = resolve(packageDir, "../../..");
const fixturePath = join(packageDir, "fixtures", "synthetic-design-backup.json");
const fixtureBytes = readFileSync(fixturePath);
const fixture = JSON.parse(fixtureBytes.toString("utf8"));
const baseUrl = process.argv.find(value => value.startsWith("http")) || "http://127.0.0.1:8136/";
const expectedRed = process.argv.includes("--expect-red");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
  { name: "phone-390x844", width: 390, height: 844 },
];
const packageName = "2026-10-30-exchange-i13-restore-preview";
const evidence = {
  schema: "xray.exchange-i13-restore-preview/v1",
  baseUrl,
  mode: expectedRed ? "expected-red" : "green",
  startedAt: new Date().toISOString(),
  source: {
    commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim(),
    subject: execFileSync("git", ["log", "-1", "--format=%s"], { cwd: repoRoot, encoding: "utf8" }).trim(),
  },
  fixture: {
    path: "proof/growth/" + packageName + "/fixtures/synthetic-design-backup.json",
    sha256: createHash("sha256").update(fixtureBytes).digest("hex"),
    name: fixture.name,
    revision: fixture.revision,
    counts: { levels: fixture.levels.length, walls: fixture.walls.length, openings: fixture.openings.length, slabs: fixture.slabs.length, roofs: fixture.roofs.length },
  },
  inputEvents: { pointerClicks: 0, keyboard: [] },
  checks: [],
  runs: [],
  screenshots: [],
  browserErrors: [],
  result: "RUNNING",
};

function addStep(run, id, details, pass = true) {
  run.steps.push({ id, pass, details });
  assert.ok(pass, run.viewport.name + ": " + id + ": " + details);
}
function safeName(value) { return value.replace(/[^a-z0-9-]/gi, "-").toLowerCase(); }
function screenshotPath(runName, file, red = false) {
  const root = join(packageDir, red ? "runs-red" : "runs");
  const path = join(root, runName, file);
  mkdirSync(dirname(path), { recursive: true });
  return path;
}
async function capture(page, run, file, kind, red = false) {
  const path = screenshotPath(run.viewport.name, file, red);
  const bytes = await page.screenshot({ path, fullPage: false });
  const viewport = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), viewport.width, "capture width must match viewport");
  assert.equal(bytes.readUInt32BE(20), viewport.height, "capture height must match viewport");
  const relative = (red ? "runs-red/" : "runs/") + run.viewport.name + "/" + file;
  evidence.screenshots.push({ kind, file: relative, viewport, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
  run.screenshots.push(relative);
}
async function boot(browser, viewport) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => {
    Element.prototype.requestPointerLock = function () {
      return Promise.reject(new DOMException("Pointer lock is disabled in headless proof", "NotSupportedError"));
    };
  });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  page.setDefaultNavigationTimeout(120000);
  page.on("pageerror", error => evidence.browserErrors.push(viewport.name + " pageerror: " + error.message));
  page.on("console", message => {
    if (message.type() === "error" && !/Failed to load resource|status of 422/.test(message.text()))
      evidence.browserErrors.push(viewport.name + " console: " + message.text());
  });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  return { context, page };
}
async function pointerClick(page, locator) {
  await locator.waitFor({ state: "visible" });
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  assert.ok(box, "pointer target has a visible box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  evidence.inputEvents.pointerClicks++;
}
async function openWorkspace(page) {
  await pointerClick(page, page.getByRole("button", { name: "Design", exact: true }).first());
  await pointerClick(page, page.getByRole("button", { name: "Architectural workspace", exact: true }).first());
  await page.getByRole("button", { name: "Load demonstration", exact: true }).waitFor({ state: "visible" });
  await pointerClick(page, page.getByRole("button", { name: "Load demonstration", exact: true }));
  await page.getByText("Design: Courtyard studio / demonstration", { exact: true }).waitFor({ state: "visible" });
}
async function upload(page, data, name) {
  const choice = page.waitForEvent("filechooser");
  await pointerClick(page, page.getByRole("button", { name: "Restore", exact: true }));
  const chooser = await choice;
  await chooser.setFiles({ name, mimeType: "application/json", buffer: data });
}
async function identityAndRaw(page) {
  return page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { architectKey } = await import("/src/studio/architect/persistence.ts");
    const id = useStudio.getState().job.id;
    const key = architectKey(id);
    return { id, key, raw: localStorage.getItem(key) };
  });
}
async function readRaw(page, key) {
  return page.evaluate(storageKey => localStorage.getItem(storageKey), key);
}
async function recoveryEntries(page, key) {
  return page.evaluate(storageKey => Object.keys(localStorage)
    .filter(item => item.startsWith(storageKey + ":recovery:"))
    .map(item => [item, localStorage.getItem(item)]), key);
}
async function assertNoWrite(page, key, initialRaw, run, id) {
  const after = await readRaw(page, key);
  const recoveries = await recoveryEntries(page, key);
  addStep(run, id, "stored design bytes remain unchanged before confirmation", after === initialRaw);
  addStep(run, id + "-no-recovery-write", "cancellation or validation failure leaves no recovery record", recoveries.length === 0);
}
async function checkPreview(page, run, before) {
  const dialog = page.getByRole("dialog", { name: "Review design change" });
  await dialog.waitFor({ state: "visible" });
  const preview = dialog.locator("[data-design-backup-preview]");
  await preview.waitFor({ state: "visible" });
  const incomingLine = await preview.locator("[data-backup-incoming]").innerText();
  const currentLine = await preview.locator("[data-backup-current]").innerText();
  addStep(run, "backup-name-and-revision", incomingLine.includes(fixture.name) && incomingLine.includes("revision 7"), incomingLine);
  addStep(run, "replacement-name-and-revision", currentLine.includes(before.value.name) && currentLine.includes("revision " + before.value.revision), currentLine);
  const incomingRows = await preview.locator("li[data-holds]").evaluateAll(nodes => Object.fromEntries(nodes.map(node => [node.getAttribute("data-holds"), Number(node.getAttribute("data-count"))])));
  const currentRows = await preview.locator("li[data-current-holds]").evaluateAll(nodes => Object.fromEntries(nodes.map(node => [node.getAttribute("data-current-holds"), Number(node.getAttribute("data-count"))])));
  const expectedIncoming = {
    levels: fixture.levels.length,
    walls: fixture.walls.length,
    openings: fixture.openings.length,
    slabs: fixture.slabs.length,
    roofs: fixture.roofs.length,
    lines: fixture.lines.length,
    circles: fixture.circles.length,
    arcs: fixture.arcs.length,
    "grid lines": fixture.grids.length,
    "room tags": fixture.roomTags.length,
    dimensions: fixture.dimensions.length + (fixture.freeDimensions || []).length,
  };
  for (const [label, count] of Object.entries(expectedIncoming))
    addStep(run, "backup-count-" + safeName(label), "backup " + label + " count " + count, incomingRows[label] === count);
  addStep(run, "current-wall-count", "current walls count matches saved design", currentRows.walls === before.value.walls.length);
  addStep(run, "current-opening-count", "current openings count matches saved design", currentRows.openings === before.value.openings.length);
  const allText = await preview.innerText();
  addStep(run, "recovery-and-scope-copy", "preview describes possible recovery copy and architectural-only scope",
    /recovery copy/i.test(allText) && /architectural design record only/i.test(allText) && /stored source files/i.test(allText));
  return { dialog, preview, incomingRows, currentRows };
}
async function runExpectedRed(browser, viewport) {
  const run = { viewport, steps: [], screenshots: [], expectedFailure: "Restore dialog appears without [data-design-backup-preview] after previewDetails is deliberately disconnected." };
  evidence.runs.push(run);
  const { context, page } = await boot(browser, viewport);
  try {
    await openWorkspace(page);
    await upload(page, fixtureBytes, "Synthetic-Design-Backup.json");
    const dialog = page.getByRole("dialog", { name: "Review design change" });
    await dialog.waitFor({ state: "visible" });
    const previewVisible = await dialog.locator("[data-design-backup-preview]").isVisible().catch(() => false);
    await capture(page, run, "expected-red-preview-missing.png", "expected-red-preview-missing", true);
    run.assertion = { id: "design-backup-preview-visible", pass: previewVisible, expectedFailure: true };
    assert.equal(previewVisible, false, "expected-red: regression is detected because restore confirmation is missing the preview");
    evidence.checks.push({ id: viewport.name + "-preview-regression-detected", pass: true, expectedRed: true, detail: "dialog is present and its preview is absent under the intentional mutation" });
    run.result = "EXPECTED_RED";
  } finally {
    await context.close();
  }
}
async function runGreen(browser, viewport) {
  const run = { viewport, steps: [], screenshots: [] };
  evidence.runs.push(run);
  const { context, page } = await boot(browser, viewport);
  try {
    await openWorkspace(page);
    const before = await identityAndRaw(page);
    assert.ok(before.raw, "the demonstration is saved before import");
    const currentValue = JSON.parse(before.raw);
    run.project = { id: before.id, storageKey: before.key, initialRevision: currentValue.revision, initialName: currentValue.name, initialWalls: currentValue.walls.length, initialOpenings: currentValue.openings.length };

    await upload(page, fixtureBytes, "Synthetic-Design-Backup.json");
    const first = await checkPreview(page, run, { value: currentValue });
    await assertNoWrite(page, before.key, before.raw, run, "preview-no-write");
    await capture(page, run, "01-backup-preview.png", "preview-before-confirmation");

    await page.keyboard.press("Escape");
    evidence.inputEvents.keyboard.push({ viewport: viewport.name, key: "Escape" });
    await first.dialog.waitFor({ state: "hidden" });
    await assertNoWrite(page, before.key, before.raw, run, "escape-cancel-no-write");
    addStep(run, "escape-cancel-closed-dialog", "Escape closes the confirmation without applying the backup", !(await first.dialog.isVisible()));
    await capture(page, run, "02-escape-cancel.png", "escape-cancelled-workspace");

    await upload(page, fixtureBytes, "Synthetic-Design-Backup.json");
    const second = await checkPreview(page, run, { value: currentValue });
    await pointerClick(page, second.dialog.getByRole("button", { name: "Cancel change", exact: true }));
    await second.dialog.waitFor({ state: "hidden" });
    await assertNoWrite(page, before.key, before.raw, run, "button-cancel-no-write");
    addStep(run, "cancel-button-closed-dialog", "Cancel change closes without replacing the design", !(await second.dialog.isVisible()));
    await capture(page, run, "03-button-cancel.png", "button-cancelled-workspace");

    await upload(page, Buffer.from("{\"name\":", "utf8"), "Synthetic-Invalid-Backup.json");
    const alert = page.getByRole("alert");
    await alert.waitFor({ state: "visible" });
    addStep(run, "invalid-backup-rejected", "invalid JSON is reported before replacement", (await alert.innerText()).length > 0);
    await assertNoWrite(page, before.key, before.raw, run, "invalid-backup-no-write");
    addStep(run, "invalid-backup-no-confirmation", "invalid JSON does not open the replace confirmation", await page.getByRole("dialog", { name: "Review design change" }).count() === 0);
    await capture(page, run, "04-invalid-backup.png", "invalid-backup-rejected");

    await upload(page, fixtureBytes, "Synthetic-Design-Backup.json");
    const finalPreview = await checkPreview(page, run, { value: currentValue });
    await assertNoWrite(page, before.key, before.raw, run, "before-confirm-no-write");
    await pointerClick(page, finalPreview.dialog.getByRole("button", { name: "Confirm design change", exact: true }));
    await finalPreview.dialog.waitFor({ state: "hidden" });
    await page.getByText("Design: Synthetic restore backup", { exact: true }).waitFor({ state: "visible" });
    const savedRaw = await readRaw(page, before.key);
    const saved = JSON.parse(savedRaw);
    const recovery = await recoveryEntries(page, before.key);
    addStep(run, "confirmed-design-identity", "restored design retains current project identity", saved.id === before.id);
    addStep(run, "confirmed-design-content", "restored name and architectural entity counts match the synthetic backup",
      saved.name === fixture.name && saved.walls.length === fixture.walls.length && saved.openings.length === fixture.openings.length &&
      saved.slabs.length === fixture.slabs.length && saved.roofs.length === fixture.roofs.length);
    addStep(run, "saved-revision-advances-from-current", "saved revision is current revision plus one", saved.revision === currentValue.revision + 1);
    addStep(run, "recovery-copy-contains-prior-design", "recovery record contains the exact prior saved bytes",
      recovery.length === 1 && recovery[0][1] === before.raw);
    run.saved = { name: saved.name, revision: saved.revision, walls: saved.walls.length, openings: saved.openings.length, recoveryRecords: recovery.length };
    await capture(page, run, "05-confirmed-design.png", "confirmed-design");

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    await pointerClick(page, page.getByRole("button", { name: "Design", exact: true }).first());
    await pointerClick(page, page.getByRole("button", { name: "Architectural workspace", exact: true }).first());
    await page.getByText("Design: Synthetic restore backup", { exact: true }).waitFor({ state: "visible" });
    const reloadedRaw = await readRaw(page, before.key);
    addStep(run, "reload-retains-restored-design", "reloaded workspace displays and stores the restored design", reloadedRaw === savedRaw);
    await capture(page, run, "06-reloaded-design.png", "restored-design-after-reload");

    run.browserErrors = evidence.browserErrors.filter(value => value.startsWith(viewport.name + " "));
    addStep(run, "browser-errors", run.browserErrors.length === 0 ? "no uncaught browser or console errors" : run.browserErrors.join("\n"), run.browserErrors.length === 0);
    run.result = "PASS";
  } finally {
    await context.close();
  }
}
async function runMultiView(browser) {
  const viewport = { name: "multi-view-desktop-1280x800", width: 1280, height: 800 };
  const run = { viewport, steps: [], screenshots: [], readOnly: true };
  evidence.runs.push(run);
  const { context, page } = await boot(browser, viewport);
  try {
    await openWorkspace(page);
    const before = await identityAndRaw(page);
    const mvaSource = readFileSync("C:/Users/danie/.agents/skills/multi-view-audit/inject.js", "utf8");
    const injection = await page.evaluate(source => (0, eval)(source), mvaSource);
    addStep(run, "multi-view-injected", "multi-view-audit frame injected for look-only layout check", String(injection).includes("multi-view audit on"));
    await page.evaluate(() => window.__mva.moveTo(930, 14));
    const frame = page.frameLocator("#__multi_view_audit iframe");
    const lockMessage = frame.getByText("Project is currently open in another window", { exact: false });
    await lockMessage.waitFor({ state: "visible", timeout: 120000 });
    const lockCopy = await frame.locator("body").innerText();
    const readOnlyMode = lockCopy.includes("Read-Only Mode") && lockCopy.includes("Take Over Session");
    addStep(run, "device-frame-lock-state", readOnlyMode ? "the duplicate project is correctly shown in Read-Only Mode; takeover was not used" : lockCopy, readOnlyMode);
    await capture(page, run, "07-multiview-desktop-phone.png", "multi-view-desktop-plus-phone-read-only");
    run.deviceViews = [{ name: "phone-390x844", screen: "project-open-in-another-window read-only mode", checked: true, previewVisible: false, wroteData: false }];
    await page.evaluate(() => window.__mva.tablet());
    await page.waitForTimeout(300);
    await capture(page, run, "08-multiview-desktop-tablet.png", "multi-view-desktop-plus-tablet-read-only");
    run.deviceViews.push({ name: "tablet-820x1180", screen: "project-open-in-another-window read-only mode", checked: true, previewVisible: false, wroteData: false });
    await page.evaluate(() => window.__mva.close());
    const after = await readRaw(page, before.key);
    addStep(run, "mva-read-only-storage", "the multi-view inspection did not change the saved design", after === before.raw);
    run.browserErrors = evidence.browserErrors.filter(value => value.startsWith(viewport.name + " "));
    addStep(run, "read-only-multiview-errors", run.browserErrors.length === 0 ? "no uncaught errors during desktop/device layout audit" : run.browserErrors.join("\n"), run.browserErrors.length === 0);
    run.result = "PASS_WITH_READ_ONLY_DEVICE_STATE";
  } finally {
    await context.close();
  }
}let browser;
try {
  browser = await chromium.launch({ headless: true });
  if (expectedRed) {
    for (const viewport of viewports) await runExpectedRed(browser, viewport);
    assert.equal(evidence.runs.filter(run => run.result === "EXPECTED_RED").length, viewports.length, "expected-red assertion must fail on both viewports");
    evidence.result = "EXPECTED_RED";
  } else {
    for (const viewport of viewports) await runGreen(browser, viewport);
    await runMultiView(browser);
    evidence.result = "PASS";
  }
} catch (error) {
  evidence.failure = error instanceof Error ? error.stack || error.message : String(error);
  evidence.result = expectedRed ? "UNEXPECTED_RED_RESULT" : "FAIL";
} finally {
  if (browser) await browser.close();
  evidence.finishedAt = new Date().toISOString();
  const output = join(packageDir, expectedRed ? "expected-red.json" : "browser-results.json");
  writeFileSync(output, JSON.stringify(evidence, null, 2) + "\n", "utf8");
  console.log(JSON.stringify({ result: evidence.result, output, runs: evidence.runs.map(run => ({ viewport: run.viewport.name, result: run.result, steps: run.steps.filter(step => !step.pass).map(step => step.id) })), screenshots: evidence.screenshots.length, browserErrors: evidence.browserErrors }));
}
if (evidence.result !== (expectedRed ? "EXPECTED_RED" : "PASS")) process.exitCode = 1;