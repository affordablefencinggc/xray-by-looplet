import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const packageDir = join(root, "proof/growth/2026-10-28-chrome-audit-R-07-R-08-current-integration");
const runRoot = join(packageDir, "runs");
const exportRoot = join(packageDir, "exports");
const sourcePath = join(root, "public/models/ruffles/source.pdf");
const sourceBytes = readFileSync(sourcePath);
const sourceSha256 = createHash("sha256").update(sourceBytes).digest("hex");
const sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const baseUrl = process.argv[2] || "http://127.0.0.1:8135/";
const note = "Chrome audit: Ruffles north corner";
const backupName = "Chrome audit Ruffles recorded view";
const selector = ".building-canvas canvas";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const evidence = {
  schema: "xray.chrome.r07-r08-current-integration/v1",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  sourceCommit,
  baseUrl,
  fixture: { path: "public/models/ruffles/source.pdf", sha256: sourceSha256, bytes: sourceBytes.length },
  browser: { requestedChannel: "chrome", headless: true, viewports },
  method: "Fresh headless profile per viewport and per backup restore. Start on the app first screen, open the public Ruffles PDF through the visible file chooser, select the prepared public reconstruction through Visualise, use visible controls and real pointer/keyboard input to record, export and back up a view, then import and restore the backup through the visible backup UI.",
  limits: ["The PDF preview is independently recorded as BLOCKED-ENV because the shared node_modules junction breaks the pdf.worker.mjs url import.", "The prepared Ruffles reconstruction is public sample geometry bound to the same public PDF hash; this walk does not claim the PDF was parsed or previewed."],
  runs: [],
  browserErrors: [],
  failedRequests: [],
  exports: [],
};
mkdirSync(runRoot, { recursive: true });
mkdirSync(exportRoot, { recursive: true });

function record(run, id, pass, observed, category = "assertion") {
  run.checks.push({ id, pass: !!pass, category, observed: String(observed ?? "").slice(0, 1400) });
}

async function capture(page, runDir, file) {
  const path = join(runDir, file);
  await page.screenshot({ path, fullPage: false, animations: "disabled" });
  return path;
}

async function freshContext(viewport, label, errors, profiles) {
  const profile = mkdtempSync(join(tmpdir(), "xray-chrome-audit-r078-"));
  profiles.push(profile);
  let context, channel = "chrome";
  try {
    context = await chromium.launchPersistentContext(profile, {
      channel: "chrome", headless: true, viewport, acceptDownloads: true,
      args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
    });
  } catch (error) {
    if (!/executable|channel|chrome/i.test(String(error?.message || error))) throw error;
    channel = "playwright-chromium";
    context = await chromium.launchPersistentContext(profile, {
      headless: true, viewport, acceptDownloads: true,
      args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
    });
  }
  await context.addInitScript(() => {
    Element.prototype.requestPointerLock = function () {
      return Promise.reject(new DOMException("Pointer lock is disabled in automated runs", "NotSupportedError"));
    };
  });
  const page = context.pages()[0] || await context.newPage();
  page.setDefaultTimeout(30000);
  page.on("console", message => {
    if (message.type() === "error" && !message.text().includes("ERR_BLOCKED_BY_CLIENT.Inspector")) {
      errors.push(label + ": " + message.text());
    }
  });
  page.on("pageerror", error => errors.push(label + ": pageerror " + error.message));
  page.on("requestfailed", request => errors.push(label + ": requestfailed " + request.url() + " " + (request.failure()?.errorText || "")));
  page.on("response", response => {
    if (response.status() >= 400 && !response.url().includes("/api/auth/get-session")) {
      evidence.failedRequests.push({ run: label, status: response.status(), url: response.url() });
    }
  });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.locator('[data-hydration-status="ready"]').waitFor({ timeout: 90000 });
  return { context, page, channel, profile };
}

async function openRufflesFromFirstScreen(page, run, runDir) {
  await capture(page, runDir, "00-first-screen.png");
  const open = page.getByRole("button", { name: "Open drawing", exact: true }).first();
  const chooserPromise = page.waitForEvent("filechooser");
  await open.click();
  const chooser = await chooserPromise;
  await chooser.setFiles(sourcePath);
  await page.waitForFunction(() => document.body.innerText.includes("source.pdf"), null, { timeout: 30000 });
  const body = await page.locator("body").innerText();
  const previewBlocked = /Invalid workerSrc type|Plan source needs attention/i.test(body);
  if (previewBlocked) {
    record(run, "public-ruffles-source-preview", false, "BLOCKED-ENVIRONMENT: " + (body.match(/Invalid workerSrc type[^\n]*/)?.[0] || "preview unavailable"), "blocked-env");
  } else {
    record(run, "public-ruffles-source-attached", true, body.includes("source.pdf") ? "source.pdf appears in the drawing workspace" : body.slice(0, 400));
  }
  await capture(page, runDir, "01-public-ruffles-source.png");

  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.getByRole("tab", { name: "Existing building visualisation" }).click();
  await page.getByRole("button", { name: /Prepared reconstruction/ }).click();
  await page.locator(selector).first().waitFor({ timeout: 90000 });
  await page.waitForFunction(sel => {
    const canvas = document.querySelector(sel);
    return canvas && canvas.width > 0 && canvas.height > 0;
  }, selector, { timeout: 90000 });
  await page.locator(selector).first().evaluate(canvas => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await capture(page, runDir, "02-prepared-ruffles-3d.png");
  const bodyText = await page.locator("body").innerText();
  const canvasText = await page.locator(selector).evaluate(canvas => ({
    width: canvas.width,
    height: canvas.height,
    cameraPosition: canvas.dataset.cameraPosition || "",
    cameraTarget: canvas.dataset.cameraTarget || "",
    zoom: canvas.dataset.cameraZoom || "",
    selectedPart: canvas.dataset.selectedPart || "",
    displayMode: canvas.dataset.displayMode || "",
    roof: canvas.dataset.roof || "",
    scene: canvas.dataset.sceneId || "",
    sceneSha256: canvas.dataset.sceneSha256 || "",
    sourceSha256: canvas.dataset.sourceSha256 || "",
  }));
  record(run, "prepared-public-ruffles-reconstruction-opens", canvasText.width > 0 && canvasText.height > 0 && /Prepared reconstruction/.test(bodyText), JSON.stringify(canvasText));
  return canvasText;
}

async function changeModelView(page, run, runDir) {
  const canvas = page.locator(selector).first();
  await canvas.scrollIntoViewIfNeeded();
  const bounds = await canvas.boundingBox();
  assert.ok(bounds, "Ruffles model canvas has a visible bounding box.");
  let selected = "";
  for (const fy of [0.5, 0.6, 0.4, 0.7, 0.3]) {
    for (const fx of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
      await page.mouse.click(bounds.x + bounds.width * fx, bounds.y + bounds.height * fy);
      await page.waitForFunction(sel => {
        const element = document.querySelector(sel);
        return !!element && !!element.dataset.selectedPart;
      }, selector, { timeout: 1200 }).catch(() => {});
      selected = await canvas.evaluate(element => element.dataset.selectedPart || "");
      if (selected) break;
    }
    if (selected) break;
  }
  record(run, "real-canvas-click-selects-a-part", !!selected, selected || "No selected part was reported after real pointer clicks across the visible model canvas.");

  const before = await canvas.evaluate(element => ({
    position: (element.dataset.cameraPosition || "").split(",").map(Number),
    target: (element.dataset.cameraTarget || "").split(",").map(Number),
    mode: element.dataset.displayMode || "",
    roof: element.dataset.roof || "",
    selected: element.dataset.selectedPart || "",
  }));
  const cx = bounds.x + bounds.width / 2, cy = bounds.y + bounds.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down({ button: "left" });
  await page.mouse.move(cx + 88, cy - 34, { steps: 12 });
  await page.mouse.up({ button: "left" });
  await page.mouse.wheel(0, -220);
  await page.getByRole("button", { name: "Wireframe", exact: true }).click();
  await page.getByRole("button", { name: /^Roof/ }).first().click();
  await page.getByRole("button", { name: "Visual settings", exact: true }).click();
  const nextPreset = page.getByRole("button", { name: /Next preset/ }).first();
  await nextPreset.click();
  await page.getByRole("button", { name: "Close visual settings", exact: true }).click();
  const after = await canvas.evaluate(element => ({
    position: (element.dataset.cameraPosition || "").split(",").map(Number),
    target: (element.dataset.cameraTarget || "").split(",").map(Number),
    mode: element.dataset.displayMode || "",
    roof: element.dataset.roof || "",
    selected: element.dataset.selectedPart || "",
  }));
  const cameraMoved = before.position.length === after.position.length && before.position.some((value, index) => Math.abs(value - after.position[index]) > 0.001);
  record(run, "pointer-changed-the-camera", cameraMoved, JSON.stringify({ before, after }));
  record(run, "wireframe-roof-and-appearance-controls-changed", after.mode === "wireframe" && after.roof === "false", JSON.stringify({ before, after }));
  await capture(page, runDir, "03-model-view-changed-before-record.png");
  return { before, after, selected };
}

async function readRecord(page) {
  return page.evaluate(prefix => {
    const pairs = Object.entries(localStorage).filter(([key]) => key.startsWith(prefix));
    return pairs.map(([key, raw]) => ({ key, raw, value: JSON.parse(raw) }));
  }, "xray:model-view-record:v2:");
}

async function recordAndExport(page, run, runDir, exportPath) {
  await page.getByRole("button", { name: "Renders", exact: true }).click();
  const input = page.getByLabel("Snapshot note");
  await input.click();
  await page.keyboard.type(note);
  await page.getByRole("button", { name: "Record camera", exact: true }).click();
  const card = page.locator("section", { hasText: "Model camera snapshot" }).first();
  await card.getByText(note, { exact: false }).waitFor({ timeout: 30000 });
  const cardText = (await card.innerText()).replace(/\s+/g, " ");
  record(run, "recorded-view-card-keeps-note-and-source", cardText.includes(note) && /saved with this project on this device/.test(cardText), cardText);
  await capture(page, runDir, "04-recorded-view-card.png");
  const records = await readRecord(page);
  const unique = records.length === 1 && records[0].value.annotation === note && records[0].value.sourceSha256 === sourceSha256;
  record(run, "one-source-bound-record-is-stored", unique, JSON.stringify(records.map(item => ({ key: item.key, annotation: item.value.annotation, projectId: item.value.projectId, documentId: item.value.documentId, sourceSha256: item.value.sourceSha256, selection: item.value.selection })));
  assert.ok(unique, "A single Ruffles-source-bound view with the typed note is stored.");
  await page.getByRole("button", { name: "Restore camera in Model", exact: true }).click();
  await page.locator(selector).first().waitFor({ timeout: 90000 });
  await page.locator(selector).first().evaluate(canvas => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await capture(page, runDir, "05-restored-camera-in-model.png");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "PNG", exact: true }).click(),
  ]);
  await download.saveAs(exportPath);
  const bytes = readFileSync(exportPath);
  const isPng = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
  const dimensions = isPng ? { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) } : null;
  const canvasSize = await page.locator(selector).evaluate(canvas => ({ width: canvas.width, height: canvas.height }));
  record(run, "recorded-view-export-is-png-with-note-footer-height", isPng && dimensions.width === canvasSize.width && dimensions.height > canvasSize.height, JSON.stringify({ file: download.suggestedFilename(), dimensions, canvasSize, bytes: bytes.length }));
  evidence.exports.push({ run: run.name, type: "recorded-view-png", path: exportPath.slice(root.length + 1), sha256: createHash("sha256").update(bytes).digest("hex"), dimensions, canvasSize });
  await capture(page, runDir, "06-model-after-png-export.png");
  return records[0];
}

async function saveBackup(page, run, runDir, backupPath, runName) {
  await page.getByRole("button", { name: "Project", exact: true }).click();
  await page.getByRole("button", { name: "Backups", exact: true }).click();
  await page.getByRole("heading", { name: /Project backups/ }).waitFor();
  const nameField = page.getByLabel("Backup name");
  await nameField.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type(backupName);
  await page.getByRole("button", { name: "Save project backup", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "saved and verified on this device" }).waitFor({ timeout: 60000 });
  const item = page.locator(".backup-item").filter({ hasText: backupName });
  await item.waitFor({ timeout: 30000 });
  await capture(page, runDir, "07-backup-saved-in-library.png");
  const [download] = await Promise.all([page.waitForEvent("download"), item.getByRole("button", { name: "Download", exact: true }).click()]);
  await download.saveAs(backupPath);
  const backupBytes = readFileSync(backupPath);
  const backup = JSON.parse(backupBytes.toString("utf8"));
  const views = JSON.parse(backup.records.modelViews || "null");
  const viewRaw = views?.[0] || "";
  const recordValid = backup.format === "xray.workspace-backup/v3" && Array.isArray(views) && views.length === 1 && JSON.parse(viewRaw).annotation === note;
  record(run, "downloaded-v3-backup-contains-recorded-view", recordValid, JSON.stringify({ format: backup.format, modelViewCount: views?.length, note: JSON.parse(viewRaw || "{}").annotation, project: backup.job?.name }));
  evidence.exports.push({ run: runName, type: "workspace-backup-v3", path: backupPath.slice(root.length + 1), sha256: createHash("sha256").update(backupBytes).digest("hex"), modelViewCount: views?.length || 0 });
  return { backup, viewRaw };
}

async function importAndRestore(viewport, backupPath, expectedRaw, run, runDir, profiles) {
  const errors = [];
  const { context, page, channel } = await freshContext(viewport, run.name + "-restore", errors, profiles);
  run.restoreBrowserChannel = channel;
  try {
    await capture(page, runDir, "08-clean-profile-first-screen.png");
    await page.getByRole("button", { name: "Project", exact: true }).click();
    await page.getByRole("button", { name: "Backups", exact: true }).click();
    await page.getByRole("heading", { name: /Project backups/ }).waitFor();
    const chooserPromise = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Import backup", exact: true }).click();
    const chooser = await chooserPromise;
    await chooser.setFiles(backupPath);
    const review = page.getByRole("region", { name: "Backup contents review" });
    await review.waitFor({ timeout: 60000 });
    const reviewText = (await review.innerText()).replace(/\s+/g, " ");
    record(run, "imported-backup-is-presented-for-review", /Review imported backup/.test(reviewText) && /hashes verified/.test(reviewText), reviewText);
    await capture(page, runDir, "09-imported-backup-review.png");
    await review.getByRole("button", { name: "Add to backup library", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Verified package added to the library" }).waitFor({ timeout: 30000 });
    const item = page.locator(".backup-item").filter({ hasText: backupName });
    await item.waitFor({ timeout: 30000 });
    await item.getByRole("button", { name: "Inspect", exact: true }).click();
    await page.getByRole("button", { name: "Review restore impact", exact: true }).click();
    const impact = page.locator(".restore-impact-list article").filter({ hasText: "Recorded model view" }).first();
    await impact.waitFor({ timeout: 30000 });
    const impactText = (await impact.innerText()).replace(/\s+/g, " ");
    record(run, "restore-impact-identifies-recorded-view-add", /add/i.test(impactText), impactText);
    await capture(page, runDir, "10-restore-impact-adds-recorded-view.png");
    await page.getByRole("button", { name: "Restore this snapshot and reload", exact: true }).click();
    const openWorkspace = page.getByRole("button", { name: "Open workspace", exact: true });
    await openWorkspace.waitFor({ timeout: 60000 });
    await capture(page, runDir, "11-restore-verified-open-workspace.png");
    await openWorkspace.click();
    await page.locator('[data-hydration-status="ready"]').waitFor({ timeout: 120000 });
    const restored = await readRecord(page);
    const exact = restored.length === 1 && restored[0].raw === expectedRaw;
    record(run, "restore-writes-the-exact-source-bound-view-record", exact, JSON.stringify(restored.map(item => ({ key: item.key, annotation: item.value.annotation, sourceSha256: item.value.sourceSha256, selection: item.value.selection })));
    await capture(page, runDir, "12-workspace-restored.png");
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
    await page.getByRole("tab", { name: "Existing building visualisation" }).click();
    await page.getByRole("button", { name: /Prepared reconstruction/ }).click();
    await page.locator(selector).first().waitFor({ timeout: 90000 });
    await page.getByRole("button", { name: "Renders", exact: true }).click();
    const card = page.locator("section", { hasText: "Model camera snapshot" }).first();
    await card.getByText(note, { exact: false }).waitFor({ timeout: 30000 });
    const cardText = (await card.innerText()).replace(/\s+/g, " ");
    record(run, "restored-render-page-shows-recorded-note", cardText.includes(note), cardText);
    await capture(page, runDir, "13-restored-record-card.png");
    await page.getByRole("button", { name: "Restore camera in Model", exact: true }).click();
    await page.locator(selector).first().waitFor({ timeout: 90000 });
    const restoredCamera = await page.locator(selector).evaluate(canvas => ({
      position: canvas.dataset.cameraPosition || "",
      target: canvas.dataset.cameraTarget || "",
      selectedPart: canvas.dataset.selectedPart || "",
      displayMode: canvas.dataset.displayMode || "",
      roof: canvas.dataset.roof || "",
    }));
    const original = JSON.parse(expectedRaw);
    const closeVector = (actual, expected) => {
      const a = String(actual).split(",").map(Number);
      const e = Array.isArray(expected) ? expected : [];
      return a.length === e.length && a.every((value, index) => Math.abs(value - e[index]) <= 0.001);
    };
    const match = closeVector(restoredCamera.position, original.camera.position) && closeVector(restoredCamera.target, original.camera.target) &&
      restoredCamera.selectedPart === (original.selection || "") && restoredCamera.displayMode === (original.view?.wireframe ? "wireframe" : "solid") &&
      restoredCamera.roof === String(original.view?.roof ?? true);
    record(run, "restored-model-camera-selection-and-display-match-backup", match, JSON.stringify({ restoredCamera, original: { camera: original.camera, selection: original.selection, view: original.view } }));
    await capture(page, runDir, "14-restored-camera-in-model.png");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "PNG", exact: true }).click()]);
    const restoredPng = join(exportRoot, run.name + "-restored-view.png");
    await download.saveAs(restoredPng);
    const bytes = readFileSync(restoredPng);
    const png = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
    record(run, "restored-view-can-be-exported-as-png", png, download.suggestedFilename() + " " + bytes.subarray(0, 8).toString("hex"));
    evidence.exports.push({ run: run.name, type: "restored-recorded-view-png", path: restoredPng.slice(root.length + 1), sha256: createHash("sha256").update(bytes).digest("hex"), dimensions: { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) } });
  } finally {
    evidence.browserErrors.push(...errors);
    await context.close();
  }
}

for (const viewport of viewports) {
  const runDir = join(runRoot, viewport.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: viewport.name, viewport, checks: [], restoreBrowserChannel: null };
  evidence.runs.push(run);
  const errors = [], profiles = [];
  let context, page, channel, expectedRaw, backupPath;
  try {
    ({ context, page, channel } = await freshContext(viewport, viewport.name + "-source", errors, profiles));
    run.browserChannel = channel;
    await openRufflesFromFirstScreen(page, run, runDir);
    const changed = await changeModelView(page, run, runDir);
    const exportPath = join(exportRoot, viewport.name + "-recorded-view.png");
    const recorded = await recordAndExport(page, run, runDir, exportPath);
    expectedRaw = recorded.raw;
    record(run, "recorded-selection-matches-the-clicked-part", !!changed.selected && recorded.value.selection === changed.selected,
      JSON.stringify({ clickedPart: changed.selected, recordedPart: recorded.value.selection }));
    backupPath = join(exportRoot, viewport.name + "-workspace-backup.json");
    await saveBackup(page, run, runDir, backupPath, viewport.name);
  } catch (error) {
    run.error = String(error?.stack || error).slice(0, 2500);
  } finally {
    evidence.browserErrors.push(...errors);
    if (context) await context.close();
    const tempRoot = resolve(tmpdir()) + sep;
    for (const profile of profiles) {
      const resolvedProfile = resolve(profile);
      if (resolvedProfile.startsWith(tempRoot) && existsSync(resolvedProfile)) rmSync(resolvedProfile, { recursive: true, force: true });
    }
  }
  if (expectedRaw && backupPath && existsSync(backupPath)) {
    try {
      await importAndRestore(viewport, backupPath, expectedRaw, run, runDir, []);
    } catch (error) {
      run.restoreError = String(error?.stack || error).slice(0, 2500);
    }
  }
  run.pass = run.checks.filter(check => check.pass).length;
  run.fail = run.checks.filter(check => !check.pass && check.category === "assertion").length;
  run.blockedEnv = run.checks.filter(check => check.category === "blocked-env").length;
}

evidence.finishedAt = new Date().toISOString();
evidence.counts = {
  pass: evidence.runs.reduce((total, run) => total + (run.pass || 0), 0),
  fail: evidence.runs.reduce((total, run) => total + (run.fail || 0), 0),
  blockedEnv: evidence.runs.reduce((total, run) => total + (run.blockedEnv || 0), 0),
};
const resultPath = join(packageDir, "browser/r07-r08-first-screen-audit.json");
writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: resultPath.slice(root.length + 1), testedCodeCommit: sourceCommit, counts: evidence.counts,
  runs: evidence.runs.map(run => ({ name: run.name, pass: run.pass, fail: run.fail, blockedEnv: run.blockedEnv, error: run.error || run.restoreError || null })) }, null, 2));
if (evidence.counts.fail || evidence.runs.some(run => run.error || run.restoreError)) process.exitCode = 1;
