// Re-run copy (2026-10-29, w-lifecycle, B-02 branch) of proof/growth/2026-10-29-wave9-reprove-T-01/browser/t01-rotate-calibrate.mjs. Outputs go to this package; the only change: each throwaway Chrome profile is deleted after its run.
// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-T-01/browser/t01-rotate-calibrate.mjs. Outputs go to this package. Nothing else changed.
// T-01 re-proof (2026-10-28, w-reprove): a known distance measures correctly after page rotation and reload.
// New Playwright harness. The 2026-10-18 proof (SC-04e) imported through the store API and placed points in script; this
// run uses the real file chooser, the Rotate right button and real mouse picks on the rotated page, at 1280x800 and
// 834x1112. Fixture reused unchanged: proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf
// (page 1 is 600 x 800 pt with a labelled 400 pt line from (100,400) to (500,400) in PDF coordinates; page 2 is 800 x 600).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const fixtureRel = "proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf";
const pdf = readFileSync(join(repoRoot, fixtureRel)), sha = v => createHash("sha256").update(v).digest("hex"), pdfSha = sha(pdf);
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
// The 400 pt line in top-left page coordinates: y = 800 - 400 = 400, x from 100 to 500. After a clockwise quarter turn the
// displayed frame is 800 wide and 600 high and a point (x, y) shows at (800 - y, x): the line is vertical at x' = 400,
// from y' = 100 to y' = 500, i.e. at 0.5 of the width and from 1/6 to 5/6 of the height.
const ENDS = [{ fx: 400 / 800, fy: 100 / 600 }, { fx: 400 / 800, fy: 500 / 600 }];
const evidence = { schema: "xray.t01.rotate-calibrate-reprove/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { path: fixtureRel, bytes: pdf.length, sha256: pdfSha }, input: "real file chooser, Playwright locator clicks and page.mouse (CDP mouse), keyboard typing", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-t01-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const preview = page.locator('.measure-document-preview[data-source-ready="true"]').first();
  const shot = async (file, label) => {
    await preview.evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const state = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); const c = s.currentCalibration;
    const doc = s.job.documents.find(d => d.id === s.job.activeDocumentId);
    return { sheet: s.sheet, rotation: c.pageRotationDeg, locked: c.locked, candidates: c.candidates.map(k => ({ knownDistanceM: k.knownDistanceM, method: k.method, points: k.points ?? null })),
      documentId: doc?.id, documentSha256: doc?.sha256, binarySha256: s.activePlanBinary?.sha256 ?? null, runs: s.job.runs.map(r => ({ sheet: r.sheet, points: r.points })),
      calibrations: s.job.calibrations.map(k => ({ sheet: k.sheet, rotation: k.pageRotationDeg, locked: k.locked })) }; });
  const imgRotation = () => page.locator(".measure-document-preview img.document-source-page").first().getAttribute("data-source-rotation");
  /** Screen point for a fraction of the displayed (rotated) page image, scrolled into view first. */
  const pagePoint = async f => {
    // Scroll so the point sits in the middle of the area below the sticky header and tool bar (the Run tool bar is
    // taller than the calibration one, and at 1280x800 the top end of the line otherwise lies under it).
    await page.locator(".measure-document-preview img.document-source-page").first().evaluate((img, fy) => {
      img.scrollIntoView({ block: "center" });
      const r = img.getBoundingClientRect(), y = r.top + r.height * fy, target = (window.innerHeight + 320) / 2;
      const scrolls = el => { const was = el.scrollTop; el.scrollTop = was + 1; const moved = el.scrollTop !== was; el.scrollTop = was; if (!moved) { el.scrollTop = was - 1; const back = el.scrollTop !== was; el.scrollTop = was; return back; } return true; };
      let el = img.parentElement; while (el && el !== document.body && !scrolls(el)) el = el.parentElement;
      (el && el !== document.body ? el : document.scrollingElement).scrollBy(0, y - target);
    }, f.fy);
    await page.waitForTimeout(300);
    const r = await page.locator(".measure-document-preview img.document-source-page").first().boundingBox();
    return { x: r.x + r.width * f.fx, y: r.y + r.height * f.fy };
  };
  const tap = async p => { await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(350); };

  try {
    await page.goto(baseUrl); await settle();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
    await chooser.setFiles({ name: "rotation-calibration-two-sheet-synthetic.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.waitForFunction(async w => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === w && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await preview.waitFor({ timeout: 30_000 });
    assert.equal(await imgRotation(), "0");
    const start = await state();
    check("imported", { documentId: start.documentId, sha256: start.documentSha256, rotation: start.rotation });

    // Rotate page 1 clockwise before calibrating.
    await page.getByRole("button", { name: "Rotate source page clockwise", exact: true }).click();
    await page.waitForFunction(() => document.querySelector(".measure-document-preview img.document-source-page")?.dataset.sourceRotation === "90");
    await page.waitForTimeout(500);
    const img = await page.locator(".measure-document-preview img.document-source-page").first().evaluate(i => ({ w: i.naturalWidth, h: i.naturalHeight }));
    assert.ok(img.w > img.h, `the rotated page shows landscape (${img.w} x ${img.h})`);
    await shot("01-page-1-rotated.png", "Page 1 rotated clockwise before calibration: the 400 pt line now runs vertically");
    check("rotated", { rotation: (await state()).rotation, naturalSize: img });

    // Calibrate: 4 m between the two ends of the line, picked with the mouse on the rotated page.
    await page.getByPlaceholder("e.g. 5.4").fill("4");
    await page.getByRole("button", { name: "Pick two points", exact: true }).click();
    run.calDebug = [];
    for (const f of ENDS) { const p = await pagePoint(f); const hit = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + "." + String(e.className).slice(0, 40) : null; }, [p.x, p.y]); await tap(p); run.calDebug.push({ p, hit, st: await page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return { tool: s.tool, pending: s.pending, cand: s.currentCalibration.candidates.length, capture: s.calibrationCapture ?? s.captureActive ?? null }; }) }); }
    await shot("02-calibration-picked.png", "Two ends of the 4.00 m line picked on the rotated page");
    await page.getByRole("button", { name: "Lock scale", exact: true }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
    const locked = await state();
    assert.equal(locked.rotation, 90); assert.equal(locked.candidates[0]?.knownDistanceM, 4);
    assert.ok(await page.getByRole("button", { name: "Rotate source page clockwise", exact: true }).isDisabled(), "rotation is disabled once the sheet is calibrated");
    check("locked", { rotation: locked.rotation, candidate: locked.candidates[0], rotateDisabled: true });

    // Page 2 keeps its own orientation and no scale.
    await page.getByTitle("Next Page", { exact: true }).first().click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().sheet === 1);
    await page.waitForFunction(() => document.querySelector(".measure-document-preview img.document-source-page")?.dataset.sourceRotation === "0");
    const p2 = await state();
    assert.equal(p2.rotation, 0); assert.equal(p2.locked, false); assert.equal(p2.candidates.length, 0);
    assert.deepEqual(p2.calibrations.find(c => c.sheet === 0), { sheet: 0, rotation: 90, locked: true });
    await shot("03-page-2-own-orientation.png", "Page 2 keeps 0 degrees and no scale while page 1 stays rotated and locked");
    check("page-2-independent", { page2: { rotation: p2.rotation, locked: p2.locked }, page1: p2.calibrations.find(c => c.sheet === 0) });

    // Reload, return to page 1, measure the same line.
    await page.reload(); await settle();
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await preview.waitFor({ timeout: 30_000 });
    if ((await state()).sheet !== 0) { await page.getByTitle("Previous Page", { exact: true }).first().click(); await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().sheet === 0); }
    await page.waitForFunction(() => document.querySelector(".measure-document-preview img.document-source-page")?.dataset.sourceRotation === "90");
    const after = await state();
    assert.equal(after.locked, true); assert.equal(after.rotation, 90); assert.equal(after.documentId, start.documentId); assert.equal(after.documentSha256, pdfSha); assert.equal(after.binarySha256, pdfSha);
    await page.getByRole("button", { name: /^Run/ }).first().click();
    for (const f of ENDS) { const p = await pagePoint(f); const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName ?? null, [p.x, p.y]); assert.equal(hit, "CANVAS", "the pick lands on the drawing canvas"); await tap(p); }
    run.beforeFinish = await page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return { tool: s.tool, pending: s.pending, traceError: s.traceError ?? null }; });
    await shot("04a-run-picked.png", "After reload: the two ends of the line picked with the Run tool");
    await page.getByRole("button", { name: "Finish trace", exact: true }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.length === 1);
    const measured = await page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); const r = s.job.runs[0];
      const row = [...document.querySelectorAll("li, div, tr")].find(e => /^Run 01\b/.test((e.innerText ?? "").trim()) && /\d+\.\d+ m/.test(e.innerText ?? "") && (e.innerText ?? "").length < 80);
      return { sheet: r.sheet, points: r.points, lengthM: r.lengthM ?? r.length ?? null, rowText: row?.innerText ?? null }; });
    const shown = Number((measured.rowText ?? "").match(/(\d+\.\d+) m/)?.[1]);
    assert.ok(Math.abs(shown - 4) <= 0.01, `the known 4.00 m dimension measures ${shown} m after rotation and reload`);
    await shot("04-measured-after-reload.png", "After reload: page 1 still rotated and locked; the line measures 4.00 m");
    check("measured-after-reload", { documentId: after.documentId, sha256: after.documentSha256, rotation: after.rotation, locked: after.locked, run: measured, shownM: shown });
    check("browser-errors", { count: evidence.browserErrors.length });
  } finally { await context.close(); rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "t01-rotate-calibrate.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`T-01 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
