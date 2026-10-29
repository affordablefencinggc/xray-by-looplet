// Re-run copy (2026-10-29, w-lifecycle, B-02 branch) of proof/growth/2026-10-29-wave9-reprove-D-02/browser/d02-rename.mjs. Outputs go to this package; the only change: each throwaway Chrome profile is deleted after its run.
// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-D-02/browser/d02-rename.mjs. Outputs go to this package. Nothing else changed.
// D-02 re-proof (2026-10-28, w-reprove): renaming a sheet changes its labels and leaves every evidence reference unchanged.
// New Playwright harness (the 2026-10-19 proof used a fast-CDP scenario runner at desktop only); its setup follows the D-05
// harness (proof/growth/2026-10-22-d05-restore-removed-sheets/browser/d05-restore.mjs) and reuses that package's synthetic
// three-page PDF unchanged. Real mouse clicks, keyboard typing and the real file chooser, at 1280x800 and 834x1112.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const fixturePath = join(repoRoot, "proof", "growth", "2026-10-22-d05-restore-removed-sheets", "fixture", "Synthetic-D05-Plan.pdf");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const pdf = readFileSync(fixturePath), sha = v => createHash("sha256").update(v).digest("hex"), pdfSha = sha(pdf);
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const NEW_NAME = "Ground floor plan", NEW_DISCIPLINE = "Architecture";
const evidence = { schema: "xray.d02.rename-reprove/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { path: "proof/growth/2026-10-22-d05-restore-removed-sheets/fixture/Synthetic-D05-Plan.pdf", bytes: pdf.length, sha256: pdfSha, pages: 3 },
  input: "Playwright page.mouse, locator clicks and keyboard typing (CDP input, pointerType mouse); the real file chooser", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d02-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const shot = async (file, label, target) => {
    if (target) { await target.evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(250); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  /** Every evidence reference the rename must not touch, read from the app's own state and storage. */
  const refs = () => page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState();
    const doc = s.job.documents.find(d => d.id === s.job.activeDocumentId);
    const key = Object.keys(localStorage).find(k => k.startsWith("xray.sheet-lifecycle.v1:"));
    const lifecycle = key ? JSON.parse(localStorage.getItem(key)) : null;
    const p1 = lifecycle?.pages.find(p => p.pageIndex === 0) ?? null;
    return { jobId: s.job.id, documentId: doc?.id, documentSha256: doc?.sha256, pageCount: doc?.pageCount, lifecycleKey: key ?? null,
      calibrations: JSON.stringify(s.job.calibrations), runs: JSON.stringify(s.job.runs), annotations: JSON.stringify(s.job.annotations ?? []),
      page1Views: JSON.stringify(p1?.bookmarks ?? []), calibrationSheets: s.job.calibrations.map(c => c.sheet), lockedSheets: s.job.calibrations.filter(c => c.locked).map(c => c.sheet), runSheets: s.job.runs.map(r => r.sheet),
      annotationSheets: (s.job.annotations ?? []).map(a => a.sheet ?? a.pageIndex ?? null),
      page1: p1 ? { pageIndex: p1.pageIndex, name: p1.name ?? null, discipline: p1.discipline ?? null } : null,
      order: lifecycle ? lifecycle.pages.map(p => p.pageIndex) : null };
  });
  const manager = page.locator("section.sheet-manager");
  const openManager = async () => {
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.getByRole("button", { name: /Sheets/ }).first().click();
    const summary = page.locator("details.drawing-sheet-manager > summary"); await summary.waitFor();
    if (!(await page.locator("details.drawing-sheet-manager").evaluate(d => d.open))) await summary.click();
    await manager.waitFor();
  };
  const rowFor = n => manager.locator(`ol.sheet-manager-list > li[data-original-page="${n}"]`);
  const rowInfo = n => rowFor(n).evaluate(li => ({ originalPage: li.dataset.originalPage, discipline: li.dataset.discipline ?? null, title: li.querySelector(".sheet-manager-title strong")?.textContent ?? null, text: li.innerText }));
  const railLabel = () => page.locator('button.sheet-btn[aria-label="Open source page 1"]').first().evaluate(b => ({ text: b.textContent.trim(), visible: !!(b.offsetWidth || b.offsetHeight) })).catch(() => null);
  const exportRegister = async () => {
    const [download] = await Promise.all([page.waitForEvent("download"), manager.getByRole("button", { name: "Export sheet register", exact: true }).click()]);
    const path = join(runDir, download.suggestedFilename()); await download.saveAs(path);
    return JSON.parse(readFileSync(path, "utf8"));
  };

  try {
    await page.goto(baseUrl); await settle();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
    await chooser.setFiles({ name: "Synthetic-D05-Plan.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.waitForFunction(async expected => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();

    // Evidence on original page 1: a locked scale, a measured run, a saved view and a source annotation, all made with the mouse.
    await page.getByPlaceholder("e.g. 5.4").fill("4");
    await page.getByRole("button", { name: "Pick two points", exact: true }).click();
    await page.locator(".measure-document-preview .document-preview-viewport").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const box = await page.locator(".measure-document-preview canvas").first().boundingBox();
    const at = (x, y, b = box) => ({ x: b.x + b.width * x, y: b.y + b.height * y });
    const tap = async p => { await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(300); };
    for (const p of [at(0.3, 0.35), at(0.6, 0.35)]) await tap(p);
    await page.getByRole("button", { name: "Lock scale", exact: true }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
    await page.getByRole("button", { name: /^Run/ }).first().click();
    // At 834x1112 Lock scale leaves the page scrolled to the calibration panel below the plan: bring the plan back and measure it again.
    await page.locator(".measure-document-preview .document-preview-viewport").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const runBox = await page.locator(".measure-document-preview canvas").first().boundingBox();
    for (const p of [at(0.3, 0.35, runBox), at(0.6, 0.35, runBox)]) await tap(p);
    await page.getByRole("button", { name: "Finish trace", exact: true }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.length === 1);
    const bookmarks = page.locator("section.sheet-bookmarks").first();
    await bookmarks.locator("summary").click();
    await bookmarks.getByLabel("Saved view name").fill("Check view");
    await bookmarks.getByRole("button", { name: "Save view", exact: true }).click();
    await bookmarks.getByRole("status").filter({ hasText: "Saved view stored" }).waitFor();
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Source annotations" }).click();
    await page.getByRole("button", { name: "Manual layer" }).click();
    await page.locator(".document-preview-viewport").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const box2 = await page.locator("canvas").first().boundingBox();
    for (const [x, y] of [[0.3, 0.3], [0.5, 0.3], [0.5, 0.5]]) await tap(at(x, y, box2));
    await page.getByRole("button", { name: /Commit trace/ }).click();
    await page.waitForFunction(async () => ((await import("/src/studio/store.ts")).useStudio.getState().job.annotations ?? []).length === 1);

    await openManager();
    const before = await refs();
    assert.deepEqual(before.lockedSheets, [0]); assert.deepEqual(before.runSheets, [0]); assert.equal(JSON.parse(before.page1Views).length, 1);
    assert.equal(JSON.parse(before.annotations).length, 1);
    const rowBefore = await rowInfo(1);
    assert.equal(rowBefore.title, "Sheet 1");
    await shot("01-before-rename.png", "Sheet manager before the rename: original page 1 is 'Sheet 1' and carries the page-1 work", rowFor(1));
    check("before-rename", { row: rowBefore, rail: await railLabel(), lockedSheets: before.lockedSheets, calibrationSheets: before.calibrationSheets, runSheets: before.runSheets, annotationSheets: before.annotationSheets, savedViews: JSON.parse(before.page1Views).length });

    // Rename with the real keyboard: select all in each field, then type.
    await rowFor(1).getByRole("button", { name: "Rename Sheet 1", exact: true }).click();
    const form = manager.locator("form.sheet-manager-rename");
    const nameField = form.getByLabel("Sheet name"), discField = form.getByLabel("Discipline");
    await nameField.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(NEW_NAME);
    await discField.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(NEW_DISCIPLINE);
    await form.getByRole("button", { name: "Save name", exact: true }).click();
    await form.waitFor({ state: "detached" });
    await page.waitForFunction(n => document.querySelector('section.sheet-manager li[data-original-page="1"] .sheet-manager-title strong')?.textContent === n, NEW_NAME);
    const after = await refs(), rowAfter = await rowInfo(1);
    assert.equal(rowAfter.title, NEW_NAME); assert.equal(rowAfter.discipline, NEW_DISCIPLINE); assert.match(rowAfter.text, /Original page 1/);
    assert.deepEqual(after.page1, { pageIndex: 0, name: NEW_NAME, discipline: NEW_DISCIPLINE });
    for (const k of ["jobId", "documentId", "documentSha256", "pageCount", "lifecycleKey", "calibrations", "runs", "annotations", "page1Views"]) assert.equal(after[k], before[k], `${k} unchanged by the rename`);
    assert.deepEqual(after.order, before.order);
    const rail = await railLabel();
    assert.ok(rail && rail.text === `01 ${NEW_NAME}`, `the sheet rail button for page 1 reads '01 ${NEW_NAME}' (got ${JSON.stringify(rail)})`);
    await shot("02-renamed.png", "Renamed to 'Ground floor plan', discipline Architecture; still original page 1", rowFor(1));
    const register = await exportRegister();
    check("renamed", { row: rowAfter, rail, page1: after.page1, referencesUnchanged: true, calibrationsSha256: sha(after.calibrations), runsSha256: sha(after.runs), annotationsSha256: sha(after.annotations), registerExport: register });

    // The labels show where the sheet is used: Measure shows the renamed sheet with its locked scale and saved view.
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForFunction(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.sheet === 0 && s.currentCalibration.locked; });
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
    const panel = page.locator("section.sheet-bookmarks").first();
    if (!(await panel.locator("details").evaluate(d => d.open))) await panel.locator("summary").click();
    await panel.getByRole("button", { name: "Open saved view Check view", exact: true }).waitFor();
    await shot("03-measure-after-rename.png", "Measure after the rename: page 1 scale still locked and its saved view listed", page.locator(".measure-document-preview"));
    check("evidence-still-usable", { calibrationLocked: true, savedViewListed: true, rail: await railLabel() });

    await page.reload(); await settle(); await openManager();
    await page.waitForFunction(n => document.querySelector('section.sheet-manager li[data-original-page="1"] .sheet-manager-title strong')?.textContent === n, NEW_NAME);
    const reloaded = await refs(), rowReloaded = await rowInfo(1);
    assert.equal(rowReloaded.discipline, NEW_DISCIPLINE);
    for (const k of ["jobId", "documentId", "documentSha256", "pageCount", "lifecycleKey", "calibrations", "runs", "annotations", "page1Views"]) assert.equal(reloaded[k], before[k], `${k} unchanged after reload`);
    assert.deepEqual(reloaded.page1, after.page1);
    const railReloaded = await railLabel();
    assert.equal(railReloaded?.text, `01 ${NEW_NAME}`);
    await shot("04-after-reload.png", "After a reload the name, discipline and original page 1 are kept", rowFor(1));
    check("after-reload", { row: rowReloaded, rail: railReloaded, page1: reloaded.page1, referencesUnchanged: true });
    check("browser-errors", { count: evidence.browserErrors.length });
  } finally { await context.close(); rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d02-rename.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-02 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
