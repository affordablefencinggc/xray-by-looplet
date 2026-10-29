// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-D-04/browser/d04-impact-preview.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-d04-remove-impact-preview/browser/d04-impact-preview.mjs. Changes: outputs go to this package; fixtures are read from the original package. One harness fix, marked "Harness fix" below (re-measure the plan before drawing the run). Assertions unchanged.
// D-04 acceptance: removing (archiving) a source sheet first shows a review listing what depends on it - calibration, measured
// takeoff, located items, annotations, linked photos and saved views - changes nothing until confirmed, and keeps the work after.
// A real calibration, a real measured run and a real saved view are created with the mouse, then the Sheets pane is driven.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-d04-remove-impact-preview"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdf = readFileSync(join(sourcePackage, "fixture", "Synthetic-D04-Plan.pdf")), pdfSha = createHash("sha256").update(pdf).digest("hex");
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.d04.impact-preview/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/SheetManager.tsx", "src/studio/sheetLifecycle.ts", "src/studio/store.ts", "src/studio/Studio.tsx"]) },
  fixture: { name: "Synthetic-D04-Plan.pdf", bytes: pdf.length, sha256: pdfSha, pages: 3, note: "the D-14 synthetic three-page plan, reused unchanged" },
  input: "Playwright page.mouse and locator clicks (CDP input, pointerType mouse); no touch tap", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d04-profile-"));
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
  const state = () => page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState();
    const key = Object.keys(localStorage).find(k => k.startsWith("xray.sheet-lifecycle.v1:"));
    return { sheet: s.sheet, runs: s.job.runs.map(r => ({ sheet: r.sheet, lengthM: r.lengthM })), calibrationLocked: s.currentCalibration.locked,
      lifecycle: key ? localStorage.getItem(key) : null };
  });
  const openManager = async () => {
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.getByRole("button", { name: /Sheets/ }).first().click();
    const summary = page.locator("details.drawing-sheet-manager > summary");
    await summary.waitFor();
    if (!(await page.locator("details.drawing-sheet-manager").evaluate(d => d.open))) await summary.click();
    await page.locator("section.sheet-manager").waitFor();
  };
  const manager = page.locator("section.sheet-manager");
  const review = () => page.locator(".sheet-archive-review");
  const impact = async () => Object.fromEntries((await review().locator("dl > div").evaluateAll(rows => rows.map(r => [r.querySelector("dt").textContent, Number(r.querySelector("dd").textContent)]))));

  await page.goto(baseUrl); await settle();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Synthetic-D04-Plan.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async expected => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();

  // Real dependent work on original page 1: a locked calibration, one measured run and one saved view.
  await page.getByPlaceholder("e.g. 5.4").fill("4");
  await page.getByRole("button", { name: "Pick two points", exact: true }).click();
  await page.locator(".measure-document-preview .document-preview-viewport").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  const box = await page.locator(".measure-document-preview canvas").first().boundingBox();
  const pts = [[0.3, 0.35], [0.6, 0.35]].map(([x, y]) => ({ x: box.x + box.width * x, y: box.y + box.height * y }));
  const tap = async p => { await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(300); };
  for (const p of pts) await tap(p);
  await page.getByRole("button", { name: "Lock scale", exact: true }).click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
  await page.getByRole("button", { name: /^Run/ }).first().click();
  // Harness fix (2026-10-28 re-proof): at 834x1112 Lock scale now leaves the page scrolled to the calibration panel below the plan,
  // so the plan is scrolled back into view and its box measured again before the run is drawn (same fix as the D-05 re-proof).
  await page.locator(".measure-document-preview .document-preview-viewport").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  const runBox = await page.locator(".measure-document-preview canvas").first().boundingBox();
  for (const [x, y] of [[0.3, 0.35], [0.6, 0.35]]) await tap({ x: runBox.x + runBox.width * x, y: runBox.y + runBox.height * y });
  await page.getByRole("button", { name: "Finish trace", exact: true }).click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.length === 1);
  const bookmarks = page.locator("section.sheet-bookmarks").first();
  await bookmarks.locator("summary").click();
  await bookmarks.getByLabel("Saved view name").fill("Check view");
  await bookmarks.getByRole("button", { name: "Save view", exact: true }).click();
  await bookmarks.getByRole("status").filter({ hasText: "Saved view stored" }).waitFor();
  let st = await state();
  assert.deepEqual(st.runs.map(r => r.sheet), [0]); assert.ok(Math.abs(st.runs[0].lengthM - 4) < 0.3, "the calibrated run is about 4 m (snapping may move a point), got " + JSON.stringify(st.runs)); assert.equal(st.calibrationLocked, true);
  check("dependent-work-created", { runs: st.runs, calibrationLocked: st.calibrationLocked });

  await openManager();
  const before = await state();
  const rows = manager.locator("ol.sheet-manager-list > li");
  assert.equal(await rows.count(), 3, "three active sheets");
  await shot("01-sheet-register.png", "Sheet register with three active sheets, page 1 carrying work", manager);

  // 1. The preview for page 1 lists its dependent work and changes nothing.
  await manager.getByRole("button", { name: /^Archive /, exact: false }).first().click();
  await review().waitFor();
  const full = await impact();
  assert.deepEqual(full, { "Calibrations retained": 1, "Measured traces retained": 1, "Located items retained": 0, "Annotations retained": 0, "Linked photos retained": 0, "Saved views retained": 1 });
  assert.match(await review().innerText(), /Estimates and evidence totals are unchanged/);
  const during = await state();
  assert.equal(during.lifecycle, before.lifecycle, "opening the review writes nothing");
  assert.deepEqual(during.runs, before.runs);
  assert.equal(await rows.count(), 3, "the sheet is still listed while under review");
  await shot("02-preview-page-1.png", "Archive review for page 1 listing 1 calibration, 1 measured trace and 1 saved view", review());
  check("preview-lists-dependents", { impact: full, unchangedWhileOpen: true });

  // 2. Cancel changes nothing.
  await review().getByRole("button", { name: "Cancel", exact: true }).click();
  await review().waitFor({ state: "detached" });
  assert.equal((await state()).lifecycle, before.lifecycle, "cancel leaves the sheet register untouched");
  await shot("03-after-cancel.png", "After Cancel the register is unchanged", manager);
  check("cancel-changes-nothing", { lifecycleSha256: sha(before.lifecycle ?? "") });

  // 3. A sheet with no work shows an empty impact, so the preview is per sheet.
  await rows.nth(1).getByRole("button", { name: /^Archive /, exact: false }).click();
  await review().waitFor();
  const empty = await impact();
  assert.ok(Object.values(empty).every(v => v === 0), "page 2 has no dependents: " + JSON.stringify(empty) + " " + await review().innerText());
  await shot("04-preview-page-2-empty.png", "Archive review for page 2 shows no dependents", review());
  await review().getByRole("button", { name: "Cancel", exact: true }).click();
  check("preview-is-per-sheet", { impact: empty });

  // 4. Confirming removes the page from active navigation but keeps the work.
  await rows.nth(0).getByRole("button", { name: /^Archive /, exact: false }).click();
  await review().waitFor();
  await review().getByRole("button", { name: "Confirm archive", exact: true }).click();
  await manager.getByRole("button", { name: /^Active \(2\)/ }).waitFor();
  const archivedState = await state();
  assert.deepEqual(archivedState.runs, before.runs, "the measured run is retained");
  assert.match(archivedState.lifecycle, /"archived":true|archived/);
  assert.notEqual(archivedState.lifecycle, before.lifecycle);
  await manager.getByRole("button", { name: /^Archived \(1\)/ }).click();
  await manager.locator("ol.sheet-manager-list > li").first().waitFor();
  assert.match(await manager.locator("ol.sheet-manager-list > li").first().innerText(), /Original page 1.*1 saved views/);
  await shot("05-archived-list.png", "Page 1 archived; its saved view and original page number are kept", manager);
  check("confirm-archives-and-keeps-work", { runs: archivedState.runs, archivedCount: 1 });

  // 5. Reload: the archive and the work persist.
  await page.reload(); await settle(); await openManager();
  await manager.getByRole("button", { name: /^Active \(2\)/ }).waitFor();
  const reloaded = await state();
  assert.equal(reloaded.lifecycle, archivedState.lifecycle, "the archive persisted");
  assert.deepEqual(reloaded.runs, before.runs, "the run persisted");
  await shot("06-after-reload.png", "After reload two sheets are active and the run is intact", manager);
  check("reload", { lifecycleSha256: sha(reloaded.lifecycle), runs: reloaded.runs });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d04-impact-preview.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-04 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
