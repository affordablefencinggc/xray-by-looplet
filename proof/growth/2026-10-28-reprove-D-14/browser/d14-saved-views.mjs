// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-21-d14-saved-views/browser/d14-saved-views.mjs. Changes: outputs go to this package; fixtures are read from the original package. One harness fix, marked "Harness fix" below (Reset View before zooming on a new page). Assertions unchanged.
// D-14 acceptance: named saved views restore the correct original page and viewport across
// page switches, a window resize, a full reload and a removal. Real mouse and wheel input only.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), the same browser and profile model the B-04, C-09 and E-03 register proofs recorded.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-21-d14-saved-views"), repoRoot = resolve(packageDir, "..", "..", "..");
const fixturePath = join(sourcePackage, "fixture", "Synthetic-D14-Plan.pdf");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdf = readFileSync(fixturePath), sourceSha256 = createHash("sha256").update(pdf).digest("hex");
const DESKTOP = { width: 1280, height: 800 }, TABLET = { width: 834, height: 1112 };
const CENTRE_TOLERANCE = 0.003, DETAIL_TOLERANCE = 0.02;
// Marked details from fixture/make-fixture.mjs as top-left page fractions (circle centre, nudged down to include its label).
const DETAILS = { stair: { x: 220 / 1191, y: (842 - 600) / 842 }, drainage: { x: 760 / 1191, y: (842 - 540) / 842 } };
const RUNS = [
  { name: "desktop-1280x800", start: DESKTOP, resize: TABLET },
  { name: "tablet-834x1112", start: TABLET, resize: DESKTOP },
];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const evidence = {
  schema: "xray.d14.saved-views/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { name: "Synthetic-D14-Plan.pdf", path: "proof/growth/2026-10-21-d14-saved-views/fixture/Synthetic-D14-Plan.pdf", bytes: pdf.length, sha256: sourceSha256, pages: 3 },
  input: "Playwright page.mouse (CDP Input.dispatchMouseEvent, pointerType mouse) for clicks, drag-pan and wheel zoom; no touch tap",
  centreTolerance: CENTRE_TOLERANCE, runs: [], browserErrors: [],
};

function pngInfo(bytes) {
  assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG", "screenshot is a PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d14-profile-"));
  const run = { name: spec.name, startViewport: spec.start, resizeViewport: spec.resize, checks: [], screenshots: [], views: {} };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.start,
    args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail) => { run.checks.push({ id, pass: true, ...detail }); };
  const shot = async (file, label) => {
    const path = join(runDir, file), bytes = await page.screenshot({ path, fullPage: false });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), ...pngInfo(bytes) });
    // The drawing sits below the panel at both sizes, so also capture the drawing viewport itself.
    const drawing = file.replace(/\.png$/, "-drawing.png"), view = page.locator(".measure-document-preview .document-preview-viewport").first();
    await view.scrollIntoViewIfNeeded();
    const crop = await view.screenshot({ path: join(runDir, drawing) });
    run.screenshots.push({ file: `runs/${spec.name}/${drawing}`, label: `${label} (drawing viewport)`, viewport: page.viewportSize(), bytes: crop.length, sha256: createHash("sha256").update(crop).digest("hex"), ...pngInfo(crop) });
  };
  const studio = () => page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const s = useStudio.getState();
    return { pane: s.pane, sheet: s.sheet, zoom: s.zoom2d, pan: { ...s.pan2d }, showSrc: s.showSrc, jobId: s.job.id,
      document: s.job.documents.find(d => d.id === s.job.activeDocumentId) ?? null, activeSha: s.activePlanBinary?.sha256 ?? null };
  });
  const settle = async () => {
    await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ state: "visible", timeout: 30_000 });
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.hydrationStatus === "ready" && s.persistenceHydrated; }, null, { timeout: 30_000 });
  };
  /** The source-page fraction under the drawing viewport centre, measured from the rendered DOM. */
  const shown = () => page.evaluate(() => {
    const preview = document.querySelector('.measure-document-preview[data-source-ready="true"]');
    const vp = preview?.querySelector(".document-preview-viewport")?.getBoundingClientRect(), img = preview?.querySelector("img.document-source-page");
    const r = img?.getBoundingClientRect();
    if (!vp || !r || !img.complete || r.width <= 0) return null;
    return { viewport: { width: vp.width, height: vp.height }, centre: { x: (vp.left + vp.width / 2 - r.left) / r.width, y: (vp.top + vp.height / 2 - r.top) / r.height } };
  });
  const waitPage = async index => {
    await page.waitForFunction(async i => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().sheet === i; }, index);
    await page.waitForFunction(() => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); return Boolean(img?.complete && img.naturalWidth > 0); });
    await page.waitForTimeout(250);
  };
  const stored = () => page.evaluate(() => {
    const keys = Object.keys(localStorage).filter(k => k.startsWith("xray.sheet-lifecycle.v1:"));
    return keys.length === 1 ? { key: keys[0], raw: localStorage.getItem(keys[0]), value: JSON.parse(localStorage.getItem(keys[0])) } : { keys };
  });
  const canvasCentre = async () => {
    const box = await page.locator(".measure-document-preview canvas").first().boundingBox();
    assert.ok(box, "plan canvas is laid out"); return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const stepPage = async (title, delta) => { const target = (await studio()).sheet + delta; await page.getByTitle(title, { exact: true }).first().click(); await waitPage(target); };
  /** Screen point of a source-page fraction, read from the rendered page image. */
  const pagePoint = target => page.evaluate(t => {
    const r = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page').getBoundingClientRect();
    return { x: r.left + t.x * r.width, y: r.top + t.y * r.height };
  }, target);
  /** Wheel-zoom over a marked detail, then drag that detail to the viewport centre. */
  const zoomTo = async (target, wheelSteps) => {
    // Harness fix (2026-10-28 re-proof): the zoom now carries over a page change (page 3 opened at page 2's 1.77 zoom, its
    // detail off screen), so each page starts from Reset View before the wheel zoom.
    await page.getByTitle("Reset View", { exact: true }).first().click(); await page.waitForTimeout(250);
    await page.locator(".measure-document-preview .document-preview-viewport").first().scrollIntoViewIfNeeded();
    const at = await pagePoint(target);
    await page.mouse.move(at.x, at.y);
    for (let i = 0; i < wheelSteps; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(40); }
    await page.waitForTimeout(200);
    const from = await pagePoint(target), c = await canvasCentre();
    await page.mouse.move(from.x, from.y); await page.mouse.down({ button: "left" });
    await page.mouse.move(c.x, c.y, { steps: 12 });
    await page.mouse.up({ button: "left" }); await page.waitForTimeout(250);
  };
  const panel = page.locator("section.sheet-bookmarks").first();
  const openPanel = async () => {
    if (!(await panel.locator("details").evaluate(d => d.open))) await panel.locator("summary").click();
    await page.waitForFunction(() => document.querySelector("section.sheet-bookmarks details")?.open === true);
  };
  const toMeasure = async () => {
    if ((await studio()).pane !== "measure") {
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
      if ((await studio()).pane !== "measure") await page.getByRole("button", { name: "Measure", exact: true }).first().click();
    }
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
  };
  const saveView = async (name, target) => {
    await openPanel();
    const before = await shown(), state = await studio();
    assert.ok(before, "source page is rendered before saving");
    await panel.getByLabel("Saved view name").click(); await panel.getByLabel("Saved view name").fill(name);
    await panel.getByRole("button", { name: "Save view", exact: true }).click();
    await panel.getByRole("status").filter({ hasText: "Saved view stored with this original page" }).waitFor();
    const record = (await stored()).value.pages.find(p => p.pageIndex === state.sheet)?.bookmarks?.find(b => b.name === name);
    assert.ok(record, `${name} stored on original page ${state.sheet + 1}`);
    assert.equal(record.zoom, state.zoom);
    assert.ok(Math.abs(record.center.x - before.centre.x) < CENTRE_TOLERANCE && Math.abs(record.center.y - before.centre.y) < CENTRE_TOLERANCE, `${name} stored centre ${JSON.stringify(record.center)} matches the screen ${JSON.stringify(before.centre)}`);
    assert.ok(record.zoom > 1.2, `${name} was saved zoomed in, not at the default fit`);
    assert.ok(Math.abs(record.center.x - target.x) < DETAIL_TOLERANCE && Math.abs(record.center.y - target.y) < DETAIL_TOLERANCE, `${name} is centred on its marked detail ${JSON.stringify(target)}, got ${JSON.stringify(record.center)}`);
    run.views[name] = { id: record.id, pageIndex: state.sheet, zoom: record.zoom, center: record.center, aspect: record.aspect };
    check(`save-${name}`, { pageIndex: state.sheet, zoom: record.zoom, detail: target, storedCentre: record.center, shownCentre: before.centre, viewport: before.viewport });
  };
  const assertRestored = async (name, label) => {
    const view = run.views[name];
    await waitPage(view.pageIndex);
    await page.waitForTimeout(300);
    const state = await studio(), now = await shown();
    assert.equal(state.sheet, view.pageIndex, `${label}: original page`);
    assert.equal(state.zoom, view.zoom, `${label}: zoom`);
    const dx = Math.abs(now.centre.x - view.center.x), dy = Math.abs(now.centre.y - view.center.y);
    assert.ok(dx < CENTRE_TOLERANCE && dy < CENTRE_TOLERANCE, `${label}: centre ${JSON.stringify(now.centre)} vs saved ${JSON.stringify(view.center)}`);
    check(label, { view: name, pageIndex: state.sheet, zoom: state.zoom, viewport: now.viewport, shownCentre: now.centre, savedCentre: view.center, error: { x: dx, y: dy } });
  };
  const openView = async (name, label) => {
    await openPanel();
    await panel.getByRole("button", { name: `Open saved view ${name}`, exact: true }).click();
    await panel.getByRole("status").filter({ hasText: `Opened ${name} on original page ${run.views[name].pageIndex + 1}` }).waitFor();
    await page.waitForFunction(id => document.querySelector("section.sheet-bookmarks")?.dataset.restoredView === id, run.views[name].id);
    await assertRestored(name, label);
  };
  const reload = async () => {
    await page.reload({ waitUntil: "domcontentloaded" }); await settle();
    await page.waitForFunction(async sha => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().activePlanBinary?.sha256 === sha; }, sourceSha256, { timeout: 30_000 });
    await toMeasure(); await openPanel();
  };

  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" }); await settle();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
    await chooser.setFiles({ name: "Synthetic-D14-Plan.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.waitForFunction(async sha => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.activePlanBinary?.sha256 === sha && s.lastSavedJobRevision === s.job.revision; }, sourceSha256, { timeout: 30_000 });
    await toMeasure(); await waitPage(0);
    const initial = await studio();
    assert.equal(initial.pane, "measure"); assert.equal(initial.document?.pageCount, 3); assert.equal(initial.document?.sha256, sourceSha256); assert.equal(initial.showSrc, true);
    check("source-opened-in-measure", { documentId: initial.document.id, pageCount: 3, sha256: sourceSha256 });
    await openPanel(); await shot("01-measure-page1-empty.png", "Measure pane, original page 1, saved views panel open with no views");

    await stepPage("Next Page", 1); await zoomTo(DETAILS.stair, 6);
    await saveView("Stair detail", DETAILS.stair);
    await shot("02-saved-stair-page2.png", "Stair detail saved on original page 2 after wheel zoom and drag pan");
    await stepPage("Next Page", 1); await zoomTo(DETAILS.drainage, 9);
    await saveView("Drainage pit", DETAILS.drainage);
    await shot("03-saved-drainage-page3.png", "Drainage pit saved on original page 3 at a different zoom and centre");

    await stepPage("Previous Page", -1); await stepPage("Previous Page", -1);
    await page.getByTitle("Reset View", { exact: true }).first().click();
    const away = await studio(); assert.equal(away.sheet, 0); assert.equal(away.zoom, 1);
    check("navigated-away-and-reset", { pageIndex: away.sheet, zoom: away.zoom, pan: away.pan });

    await openView("Stair detail", "open-stair-from-page1");
    await shot("04-opened-stair.png", "Opening Stair detail from page 1 returns to original page 2 at its saved zoom and centre");
    await openView("Drainage pit", "open-drainage-from-page2");

    await page.setViewportSize(spec.resize); await page.waitForTimeout(700);
    await assertRestored("Drainage pit", `resize-${spec.resize.width}x${spec.resize.height}-keeps-drainage`);
    await shot("05-resized-drainage.png", `Window resized to ${spec.resize.width}x${spec.resize.height}; Drainage pit keeps original page 3, zoom and centre`);
    await page.setViewportSize(spec.start); await page.waitForTimeout(700);
    await assertRestored("Drainage pit", "resize-back-keeps-drainage");

    const beforeReload = await stored();
    await reload();
    const afterReload = await stored();
    assert.equal(afterReload.raw, beforeReload.raw, "saved views are byte-identical after reload");
    assert.equal(await panel.getAttribute("data-saved-view-count"), "2");
    check("reload-keeps-both-views", { revision: afterReload.value.revision, views: 2, bytes: afterReload.raw.length });
    await openView("Stair detail", "reload-open-stair");
    await openView("Drainage pit", "reload-open-drainage");
    await shot("06-reload-opened-drainage.png", "After a full reload, Drainage pit opens on original page 3 at its saved zoom and centre");

    await panel.getByRole("button", { name: "Remove saved view Stair detail", exact: true }).click();
    await panel.getByRole("status").filter({ hasText: "Saved view removed" }).waitFor();
    await reload();
    assert.equal(await panel.getAttribute("data-saved-view-count"), "1");
    assert.equal(await panel.getByRole("button", { name: "Open saved view Stair detail", exact: true }).count(), 0);
    const remaining = (await stored()).value;
    assert.equal(remaining.pages.find(p => p.pageIndex === 1).bookmarks, undefined);
    assert.equal(remaining.pages.find(p => p.pageIndex === 2).bookmarks.length, 1);
    check("remove-persists-after-reload", { views: 1, removed: "Stair detail", kept: "Drainage pit" });
    await openView("Drainage pit", "after-remove-open-drainage");
    await shot("07-after-remove.png", "Stair detail removed and gone after reload; Drainage pit still opens on original page 3");

    const errors = evidence.browserErrors.filter(e => e.includes(`[${spec.name}]`));
    assert.deepEqual(errors, [], `browser errors: ${errors.join("; ")}`);
    check("browser-errors", { count: 0 });
    run.result = "PASS";
  } catch (error) {
    run.result = "FAIL"; run.failure = error instanceof Error ? `${error.name}: ${error.message}` : String(error); run.failureUrl = page.url();
    await page.screenshot({ path: join(runDir, "failure.png") }).catch(() => {});
  } finally {
    await context.close().catch(() => {});
    for (let attempt = 0; attempt < 8; attempt++) { try { rmSync(profile, { recursive: true, force: true }); run.profileRemoved = true; break; } catch { await new Promise(r => setTimeout(r, 500)); } }
  }
}

for (const spec of RUNS) await runOne(spec);
evidence.result = evidence.runs.every(r => r.result === "PASS") ? "PASS" : "FAIL";
evidence.completedAt = new Date().toISOString();
writeFileSync(join(browserDir, "d14-saved-views.json"), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(JSON.stringify({ result: evidence.result, fixture: evidence.fixture, runs: evidence.runs.map(r => ({ name: r.name, result: r.result, failure: r.failure, checks: r.checks.length, screenshots: r.screenshots.map(s => s.file) })), browserErrors: evidence.browserErrors }, null, 2));
if (evidence.result !== "PASS") process.exitCode = 1;
