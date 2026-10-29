// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-D-05/browser/d05-restore.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-d05-restore-removed-sheets/browser/d05-restore.mjs. Changes: outputs go to this package; fixtures are read from the original package. One harness fix, marked "Harness fix" below (re-measure the plan before drawing the run). Assertions unchanged.
// D-05 acceptance: an archived ("removed") sheet is recovered with its annotations, locked scale, measured run, saved view and its
// original place in the sheet order, including after a reload. Real calibration, run, annotation and saved view are made with the mouse.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-d05-restore-removed-sheets"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdf = readFileSync(join(sourcePackage, "fixture", "Synthetic-D05-Plan.pdf")), pdfSha = createHash("sha256").update(pdf).digest("hex");
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.d05.restore/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/SheetManager.tsx", "src/studio/sheetLifecycle.ts", "src/studio/store.ts", "src/studio/Studio.tsx"]) },
  fixture: { name: "Synthetic-D05-Plan.pdf", bytes: pdf.length, sha256: pdfSha, pages: 3, note: "the D-14 synthetic three-page plan, reused unchanged" },
  input: "Playwright page.mouse and locator clicks (CDP input, pointerType mouse); no touch tap", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d05-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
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
  /** Everything the row says a restored sheet must recover, read from the app's own state. */
  const work = () => page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState();
    const key = Object.keys(localStorage).find(k => k.startsWith("xray.sheet-lifecycle.v1:"));
    const lifecycle = key ? JSON.parse(localStorage.getItem(key)) : null;
    return { calibrations: JSON.stringify(s.job.calibrations), runs: JSON.stringify(s.job.runs), annotations: JSON.stringify(s.job.annotations ?? []),
      page1Views: JSON.stringify(lifecycle?.pages.find(p => p.pageIndex === 0)?.bookmarks ?? []),
      order: lifecycle ? lifecycle.pages.map(p => p.pageIndex) : null, archived: lifecycle ? lifecycle.pages.filter(p => p.archived).map(p => p.pageIndex) : null,
      lockedSheets: s.job.calibrations.filter(c => c.locked).map(c => c.sheet), runCount: s.job.runs.length, annotationCount: (s.job.annotations ?? []).length };
  });
  const manager = page.locator("section.sheet-manager");
  const openManager = async () => {
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.getByRole("button", { name: /Sheets/ }).first().click();
    const summary = page.locator("details.drawing-sheet-manager > summary"); await summary.waitFor();
    if (!(await page.locator("details.drawing-sheet-manager").evaluate(d => d.open))) await summary.click();
    await manager.waitFor();
  };
  const listed = () => manager.locator("ol.sheet-manager-list > li").evaluateAll(rows => rows.map(r => Number(r.dataset.originalPage)));
  const tab = async name => { await manager.getByRole("button", { name }).click(); await page.waitForTimeout(250); };
  const rowFor = n => manager.locator(`ol.sheet-manager-list > li[data-original-page="${n}"]`);

  await page.goto(baseUrl); await settle();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Synthetic-D05-Plan.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async expected => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();

  // Real work on original page 1: locked scale, measured run, saved view, source annotation.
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
  // Harness fix (2026-10-28 re-proof): at 834x1112 Lock scale now leaves the page scrolled to the calibration panel below the plan,
  // so the plan is scrolled back into view and its box measured again before the run is drawn (the old box was off screen).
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
  // Put page 3 before page 2 so "original place" is not just "first" or "last".
  await rowFor(2).getByRole("button", { name: /Move .* down/ }).click();
  await page.waitForFunction(() => document.querySelector("section.sheet-manager ol.sheet-manager-list > li")?.dataset.originalPage === "1");
  await page.waitForFunction(() => [...document.querySelectorAll("section.sheet-manager ol.sheet-manager-list > li")].map(li => li.dataset.originalPage).join() === "1,3,2");
  const before = await work();
  assert.deepEqual(await listed(), [1, 3, 2]);
  assert.deepEqual(before.lockedSheets, [0]); assert.equal(before.runCount, 1); assert.equal(before.annotationCount, 1);
  assert.equal(JSON.parse(before.page1Views).length, 1);
  await shot("01-before-removal.png", "Page 1 carries a locked scale, a run, an annotation and a saved view; order is 1, 3, 2", manager);
  check("work-and-order-before", { order: await listed(), locked: before.lockedSheets, runs: before.runCount, annotations: before.annotationCount, savedViews: JSON.parse(before.page1Views).length });

  // Remove (archive) the first sheet.
  await rowFor(1).getByRole("button", { name: /^Archive / }).click();
  await page.locator(".sheet-archive-review").getByRole("button", { name: "Confirm archive", exact: true }).click();
  await manager.getByRole("button", { name: /^Active \(2\)/ }).waitFor();
  assert.deepEqual(await listed(), [3, 2]);
  const removed = await work();
  assert.deepEqual(removed.archived, [0]);
  await shot("02-page-1-removed.png", "Page 1 removed; the active list is 3, 2", manager);
  check("removed", { active: await listed(), archived: removed.archived });

  // Recover it: same work, back in its original slot (first), not appended.
  await tab(/^Archived \(1\)/);
  await rowFor(1).getByRole("button", { name: /^Recover / }).click();
  await manager.getByRole("button", { name: /^Active \(3\)/ }).waitFor();
  await tab(/^Active \(3\)/);
  const restored = await work();
  assert.deepEqual(await listed(), [1, 3, 2], "recovered to its original place, not the end");
  assert.deepEqual(restored.archived, []);
  for (const key of ["calibrations", "runs", "annotations", "page1Views"]) assert.equal(restored[key], before[key], `${key} identical after recovery`);
  assert.deepEqual(restored.order, before.order);
  await shot("03-page-1-recovered.png", "Page 1 recovered at the head of the list with its work", manager);
  check("recovered-in-place-with-work", { order: await listed(), calibrationsSha256: sha(restored.calibrations), runsSha256: sha(restored.runs), annotationsSha256: sha(restored.annotations), savedViews: JSON.parse(restored.page1Views).length });

  // The recovered page is usable: its scale is still locked in Measure and its saved view is listed.
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.waitForFunction(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.sheet === 0 && s.currentCalibration.locked; });
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  const panel = page.locator("section.sheet-bookmarks").first();
  if (!(await panel.locator("details").evaluate(d => d.open))) await panel.locator("summary").click();
  await panel.getByRole("button", { name: "Open saved view Check view", exact: true }).waitFor();
  await shot("04-recovered-page-measure.png", "Recovered page 1 in Measure: scale locked and its saved view listed", page.locator(".measure-document-preview"));
  check("recovered-page-is-usable", { calibrationLocked: true, savedViewListed: true });

  // Middle sheet: remove, reload, recover; it must return to the middle.
  await openManager();
  await rowFor(3).getByRole("button", { name: /^Archive / }).click();
  await page.locator(".sheet-archive-review").getByRole("button", { name: "Confirm archive", exact: true }).click();
  await manager.getByRole("button", { name: /^Active \(2\)/ }).waitFor();
  assert.deepEqual(await listed(), [1, 2]);
  await page.reload(); await settle(); await openManager();
  await manager.getByRole("button", { name: /^Active \(2\)/ }).waitFor();
  await tab(/^Archived \(1\)/);
  await rowFor(3).getByRole("button", { name: /^Recover / }).click();
  await manager.getByRole("button", { name: /^Active \(3\)/ }).waitFor();
  await tab(/^Active \(3\)/);
  assert.deepEqual(await listed(), [1, 3, 2], "the middle sheet returns to the middle after a reload");
  const finalWork = await work();
  for (const key of ["calibrations", "runs", "annotations", "page1Views"]) assert.equal(finalWork[key], before[key], `${key} unchanged through the second removal`);
  await shot("05-middle-recovered-after-reload.png", "Page 3 removed, reloaded and recovered into its middle slot", manager);
  check("middle-sheet-after-reload", { order: await listed() });

  await page.reload(); await settle(); await openManager();
  await manager.getByRole("button", { name: /^Active \(3\)/ }).waitFor();
  assert.deepEqual(await listed(), [1, 3, 2]);
  const reloaded = await work();
  for (const key of ["calibrations", "runs", "annotations", "page1Views"]) assert.equal(reloaded[key], before[key], `${key} after final reload`);
  await shot("06-final-reload.png", "After a final reload the order and all work are as before removal", manager);
  check("final-reload", { order: await listed() });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d05-restore.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-05 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
