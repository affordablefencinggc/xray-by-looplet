// Re-walk 34: independent, evidence-only check of chat 89's batch on integration 0fc35230 (merged 7d04c53d): R-08 recorded view per drawing and project,
// Record camera reasons, the note counter and refusal, old per-project records; R-01 canvas role, focus, key hint (and its hiding in Fly and Walk), Fit into
// view and the Design zoom limits; Takeoff notice links and gated shortcuts; the Estimate summary strip; collapsed bars that name their contents.
// Headless Chromium only, desktop 1280x800 and tablet 834x1112, real clicks, keys, wheel, uploads and reloads. Opening the 3D models reuses the R-01 walk's
// open helpers; my own price sheet (walk-34/my-price-sheet.csv) and the synthetic plan; the bundled Ruffles sample is only opened, never committed as a picture.
// Usage: node batch.mjs <baseUrl> <outDir> [scenarios, e.g. A1,A2,A3,A4,B1,C1,C2,C3]   (ONLY_VP=desktop|tablet for one size)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openRuffles, openPlanTrace, openDesignWorkspace, openDesignInVisualise, repoRootOf, SYNTHETIC_PDF } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const [baseUrl = "http://127.0.0.1:8121/", outDir = ".", only = "A1,A2,A3,A4,B1,C1,C2,C3"] = process.argv.slice(2);
const repoRoot = repoRootOf(import.meta.url);
mkdirSync(outDir, { recursive: true });
const VIEWPORTS = [{ name: "desktop", width: 1280, height: 800 }, { name: "tablet", width: 834, height: 1112 }].filter((v) => !process.env.ONLY_VP || v.name === process.env.ONLY_VP);
const PRICE_CSV = join(import.meta.dirname, "my-price-sheet.csv");
const BCANVAS = ".building-canvas canvas";
const report = { baseUrl, startedAt: new Date().toISOString(), runs: [] };
const r3 = (n) => Math.round(n * 1000) / 1000;

async function boot(browser, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await context.newPage(); page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message.slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error" && !/status of 422/.test(m.text())) errors.push("console: " + m.text().slice(0, 200)); });
  page.on("dialog", (d) => { errors.push("dialog: " + d.message().slice(0, 100)); d.dismiss().catch(() => {}); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await ready(page);
  return { context, page, errors };
}
const ready = async (page) => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000); };
const go = async (page, name) => { await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(1300); };
const recordKeys = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record")).map((k) => k.replace(/job-[0-9a-f-]{36}/g, "<project>").replace(/[0-9a-f]{64}/g, "<sha>").replace(/doc[-_][\w-]+/g, "<doc>")));
const jobId = (page) => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
const tele = (page) => page.locator(BCANVAS).first().evaluate((c) => ({ pos: (c.dataset.cameraPosition ?? "").split(",").map(Number), target: (c.dataset.cameraTarget ?? "").split(",").map(Number), selected: c.dataset.selectedPart ?? "" }));
const maxDelta = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
/** The recorded camera position as the Render page prints it (2 decimals), against the live camera after Restore. */
const vsCard = (card, t) => { const m = /position ([-\d.]+), ([-\d.]+), ([-\d.]+)/.exec(card ?? ""); return m ? { card: m.slice(1).map(Number), live: t.pos.map((v) => Math.round(v * 100) / 100), equalAt2dp: m.slice(1).map(Number).every((v, i) => Math.abs(v - Math.round(t.pos[i] * 100) / 100) < 0.006) } : null; };
const renderState = async (page) => {
  const rec = page.getByRole("button", { name: "Record camera", exact: true });
  return { line: await page.locator("[data-snapshot-selection]").first().innerText().catch(() => null), cameraBrief: await page.getByText(/^Camera brief$/i).first().locator("..").innerText().catch(() => null),
    recordEnabled: await rec.isEnabled().catch(() => null), recordTitle: await rec.getAttribute("title").catch(() => null), reason: await page.locator('[data-testid="record-blocked-reason"]').first().innerText().catch(() => null),
    restoreEnabled: await page.getByRole("button", { name: "Restore camera in Model" }).isEnabled().catch(() => null), counter: await page.locator('[data-testid="snapshot-note-count"]').first().innerText().catch(() => null) };
};
async function recordView(page, note) {
  await go(page, "Visualise"); await go(page, "Renders");
  const f = page.getByLabel("Snapshot note"); await f.fill(""); if (note) await f.pressSequentially(note, { delay: 2 });
  await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(800);
  return renderState(page);
}
async function restoreView(page) {
  await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(1500);
  await page.locator(BCANVAS).first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3500);
}
async function orbit(page, sel, dx, dy) {
  const c = page.locator(sel).first(); await c.evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); const b = await c.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); for (let i = 1; i <= 12; i++) { await page.mouse.move(b.x + b.width / 2 + (dx * i) / 12, b.y + b.height / 2 + (dy * i) / 12); await page.waitForTimeout(12); } await page.mouse.up(); await page.waitForTimeout(700);
}
async function newProject(page) { await go(page, "Project"); await page.locator("button.workspace-plan-new-btn").first().click(); await page.waitForTimeout(900); await page.getByRole("button", { name: "Save and start new project" }).click(); await page.waitForTimeout(3500); await ready(page); }
async function openProjectFromLibrary(page) { await go(page, "Project"); await page.getByRole("button", { name: "Project library", exact: true }).click(); await page.waitForTimeout(1200); const o = page.locator(".project-library-actions button:not([disabled])", { hasText: /^Open$/ }); const n = await o.count(); if (n) { await o.first().click(); await page.waitForTimeout(3500); await ready(page); } return n; }
async function selectPlan(page, label) { await go(page, "Project"); await page.getByLabel("Current plan").selectOption({ label }); await page.waitForTimeout(3000); await page.keyboard.press("Escape"); await page.waitForTimeout(500); }
async function addDrawing(page, file) { await go(page, "Drawings"); const [ch] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Add drawing", exact: true }).click()]); await ch.setFiles(file); await page.waitForTimeout(4000); }
/** Model pixels, and how much of the model box a person can see (in the window and not under another element). */
const measure = (page, sel, tol) => page.evaluate(({ sel, tol }) => {
  const c = document.querySelector(sel); if (!c) return null; const w = c.width, h = c.height, o = document.createElement("canvas"); o.width = w; o.height = h;
  const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0); const d = x.getImageData(0, 0, w, h).data; const counts = new Map(); let total = 0;
  for (let j = 0; j < h; j += 3) for (let i = 0; i < w; i += 3) { const k = (j * w + i) * 4, q = ((d[k] >> 3) << 10) | ((d[k + 1] >> 3) << 5) | (d[k + 2] >> 3); counts.set(q, (counts.get(q) ?? 0) + 1); total++; }
  let bq = 0, bn = -1; for (const [q, n] of counts) if (n > bn) { bn = n; bq = q; } const bg = [((bq >> 10) & 31) * 8 + 4, ((bq >> 5) & 31) * 8 + 4, (bq & 31) * 8 + 4];
  let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4; if (Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]) > tol) { n++; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; } }
  const r = c.getBoundingClientRect(), sx = r.width / w, sy = r.height / h; let seen = 0, all = 0;
  if (n) for (let a = 0; a <= 11; a++) for (let b = 0; b <= 11; b++) { const px = r.left + (x0 + ((x1 - x0) * a) / 11) * sx, py = r.top + (y0 + ((y1 - y0) * b) / 11) * sy; all++; if (px >= 0 && py >= 0 && px < innerWidth && py < innerHeight && document.elementFromPoint(px, py) === c) seen++; }
  return { n, oneColourPct: Math.round((bn / total) * 100), box: n ? [x0, y0, x1, y1] : null, visiblePct: n ? Math.round((seen / all) * 100) : 0, canvasTop: Math.round(r.top) };
}, { sel, tol });
const hintState = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid="canvas-key-hint"]')].map((h) => { const r = h.getBoundingClientRect(); return { hidden: h.hidden, shown: !h.hidden && r.width > 0, text: h.textContent, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }; }));
const shot = (page, vp, name) => page.screenshot({ path: join(outDir, `b34-${name}-${vp.name}.png`) });

const S = {
  // A1: record on drawing A, open drawing B, start a new project, come back: is the record still there and does Restore still work.
  async A1(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    await openRuffles(page, repoRoot); await orbit(page, BCANVAS, -120, 40);
    const at = await tele(page); out.project1 = (await jobId(page)).slice(-12);
    out.recordA = await recordView(page, "View A, north corner");
    out.keysAfterRecord = await recordKeys(page);
    await addDrawing(page, join(repoRoot, SYNTHETIC_PDF)); await go(page, "Visualise"); await go(page, "Renders");
    out.onDrawingB = { ...(await renderState(page)), keys: await recordKeys(page) };
    await selectPlan(page, "source.pdf"); await go(page, "Visualise"); await go(page, "Renders");
    out.backOnA = { ...(await renderState(page)), keys: await recordKeys(page) };
    if (out.backOnA.restoreEnabled) { await restoreView(page); const t = await tele(page); out.restoreBackOnA = { vsRecordedCard: vsCard(out.recordA.cameraBrief, t), vsMyReadBeforeRecording: maxDelta(t.pos, at.pos), firstRestorePos: t.pos }; }
    await newProject(page); out.project2 = (await jobId(page)).slice(-12); await go(page, "Visualise"); await go(page, "Renders");
    out.inNewProject = { ...(await renderState(page)), keys: await recordKeys(page) };
    await shot(page, vp, "A1-new-project-render-page");
    out.libraryOpen = await openProjectFromLibrary(page); out.projectAfterReopen = (await jobId(page)).slice(-12);
    await selectPlan(page, "source.pdf"); await go(page, "Visualise"); await go(page, "Renders");
    out.backInProject1 = { ...(await renderState(page)), keys: await recordKeys(page) };
    await shot(page, vp, "A1-back-in-project-1-render-page");
    if (out.backInProject1.restoreEnabled) { await restoreView(page); const t = await tele(page); out.restoreBackInProject1 = { vsRecordedCard: vsCard(out.recordA.cameraBrief, t), vsFirstRestore: out.restoreBackOnA ? maxDelta(t.pos, out.restoreBackOnA.firstRestorePos) : null }; }
    await context.close();
  },
  // A2: Record camera off with a reason: before any model is opened; with only the plan trace on screen; with Ruffles shown as the automatic trace.
  async A2(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    await go(page, "Visualise"); await go(page, "Renders"); out.nothingOpen = await renderState(page);
    await shot(page, vp, "A2-nothing-open");
    await go(page, "Drawings"); await openPlanTrace(page, repoRoot); await go(page, "Renders"); out.planTraceOnly = await renderState(page);
    await context.close();
    const b = await boot(browser, vp); out.errors2 = b.errors; const p = b.page;
    await openRuffles(p, repoRoot); await go(p, "Visualise"); await go(p, "3D viewer");
    await p.getByRole("button", { name: /automatic 3D trace/ }).first().click(); await p.waitForTimeout(1000);
    await p.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return !s || (s.getAttribute("data-live-status") !== "running" && s.getAttribute("data-live-status") !== "idle"); }, null, { timeout: 150000 }).catch(() => {});
    await go(p, "Renders"); out.rufflesTraceShown = await renderState(p);
    await shot(p, vp, "A2-trace-shown-record-off");
    await b.context.close();
  },
  // A3: the note counter, 300 accepted, 301 and 400 refused with a sentence, not cut; emoji count.
  async A3(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    await openRuffles(page, repoRoot); await go(page, "Visualise"); await go(page, "Renders");
    const f = page.getByLabel("Snapshot note"); out.cases = {};
    for (const [k, v, how] of [["300", "N".repeat(300), "type"], ["301", "N".repeat(301), "type"], ["400 typed", "0123456789".repeat(40), "type"], ["400 pasted", "abcdefghij".repeat(40), "paste"], ["a+150 emoji", "a" + "\u{1F3E0}".repeat(150), "type"], ["150 emoji", "\u{1F3E0}".repeat(150), "type"]]) {
      await f.fill(""); if (how === "paste") { await f.click(); await page.keyboard.insertText(v); } else await f.pressSequentially(v, { delay: 1 });
      const st = await renderState(page); const fieldLen = (await f.inputValue()).length;
      let stored = null;
      if (st.recordEnabled) { await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(600); stored = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("xray:model-view-record:v2:")); return k ? (JSON.parse(localStorage.getItem(k)).annotation ?? "").length : null; }); }
      out.cases[k] = { typedLength: v.length, fieldLength: fieldLen, counter: st.counter, recordEnabled: st.recordEnabled, reason: st.reason, recordTitle: st.recordTitle, storedLength: stored };
      if (k === "301") await shot(page, vp, "A3-note-301-refused");
    }
    await context.close();
  },
  // A4: an old record under the earlier per-project key is read and moved; a corrupted old record is reported or ignored.
  async A4(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    await openRuffles(page, repoRoot); out.recorded = (await recordView(page, "Old style record")).line;
    out.toLegacy = await page.evaluate(async () => { const id = (await import("/src/studio/store.ts")).useStudio.getState().job.id; const k = Object.keys(localStorage).find((x) => x.startsWith("xray:model-view-record:v2:")); if (!k) return null; const v = localStorage.getItem(k); localStorage.removeItem(k); localStorage.setItem("xray:model-view-record:v1:" + id, v); return { moved: true }; });
    await page.reload({ waitUntil: "domcontentloaded" }); await ready(page); await go(page, "Visualise"); await go(page, "Renders");
    out.afterReloadLegacy = { ...(await renderState(page)), keys: await recordKeys(page) };
    // Corrupt old record: garbage under the old key, no new key.
    await page.evaluate(async () => { const id = (await import("/src/studio/store.ts")).useStudio.getState().job.id; for (const k of Object.keys(localStorage)) if (k.startsWith("xray:model-view-record")) localStorage.removeItem(k); localStorage.setItem("xray:model-view-record:v1:" + id, '{"schema":"xray.model-view/v3","camera":'); });
    await page.reload({ waitUntil: "domcontentloaded" }); await ready(page); await go(page, "Visualise"); await go(page, "Renders");
    out.afterReloadCorrupt = { ...(await renderState(page)), keys: await recordKeys(page), pageMentionsUnreadable: await page.evaluate(() => /unreadable|could not be read|cannot be read|damaged|corrupt/i.test(document.body.innerText)) };
    await shot(page, vp, "A4-corrupt-old-record");
    await context.close();
  },
  // B1: the three orbit canvases: role, label, Tab and click focus, key hint on focus and off on blur, hint hidden in Fly and Walk, Fit into view, Design zoom limits.
  async B1(browser, vp, out) {
    out.models = {};
    for (const [id, open, sel, tol] of [["PT", (p) => openPlanTrace(p, repoRoot), "section.live-wireframe canvas", 180], ["DW", (p) => openDesignWorkspace(p), 'canvas[aria-label="Live architectural 3D model"]', 120], ["AV", (p) => openDesignInVisualise(p), BCANVAS, 120]]) {
      const { context, page, errors } = await boot(browser, vp); const m = { errors }; out.models[id] = m;
      try {
        await open(page);
        m.canvas = await page.locator(sel).first().evaluate((c) => ({ role: c.getAttribute("role"), label: c.getAttribute("aria-label"), tabindex: c.getAttribute("tabindex") }));
        await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0; const s = document.createElement("span"); s.tabIndex = 0; s.id = "__o"; document.body.prepend(s); s.focus(); });
        let tabs = -1; for (let i = 1; i <= 200; i++) { await page.keyboard.press("Tab"); if (await page.evaluate((s) => document.activeElement === document.querySelector(s), sel)) { tabs = i; break; } }
        await page.evaluate(() => document.getElementById("__o")?.remove());
        m.tabsToCanvas = tabs; await page.waitForTimeout(300); m.hintAfterTab = await hintState(page);
        await shot(page, vp, `B1-${id}-hint-on-focus`);
        await page.keyboard.press("Tab"); await page.waitForTimeout(300); m.hintAfterTabAway = await hintState(page);
        const c = page.locator(sel).first(); await c.evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
        const b = await c.boundingBox(); m.clickTests = [];
        for (const [fx, fy] of [[0.5, 0.5], [0.85, 0.75]]) {
          const px = b.x + b.width * fx, py = b.y + b.height * fy;
          const target = await page.evaluate(({ px, py, s }) => { const e = document.elementFromPoint(px, py); return e === document.querySelector(s) ? "canvas" : (e?.tagName + "." + (e?.className?.toString?.() ?? "")).slice(0, 60); }, { px, py, s: sel });
          await page.evaluate(() => document.activeElement?.blur?.()); await page.mouse.click(px, py); await page.waitForTimeout(400);
          m.clickTests.push({ at: [fx, fy], elementUnderPointer: target, focused: await page.evaluate((s) => document.activeElement === document.querySelector(s), sel), activeElement: await page.evaluate(() => (document.activeElement?.tagName + "." + (document.activeElement?.getAttribute("aria-label") ?? "")).slice(0, 60)), hint: (await hintState(page)).map((h) => h.shown) });
        }
        // Fly and Walk (where the viewer has them): the orbit hint must be hidden; the WASD strip is the viewer's own.
        for (const mode of ["Fly", "Walk-through"]) {
          const btn = page.getByRole("button", { name: mode, exact: true }).first();
          if (!(await btn.count()) || !(await btn.isVisible())) { m[mode] = "no such button on this screen"; continue; }
          await btn.click(); await page.waitForTimeout(800); await c.focus(); await page.waitForTimeout(300);
          const strip = await page.evaluate(() => [...document.querySelectorAll(".building-navigation-hint, .architect-3d-caption")].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return { text: e.textContent.slice(0, 80), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }; }));
          m[mode] = { hint: await hintState(page), strip };
          if (mode === "Fly") await shot(page, vp, `B1-${id}-fly-focused`);
          await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(300);
          const orbitBtn = page.getByRole("button", { name: "Orbit", exact: true }).first(); if (await orbitBtn.count()) { await orbitBtn.click(); await page.waitForTimeout(600); }
        }
        if (m.Fly && typeof m.Fly === "object") { await c.focus(); await page.waitForTimeout(300); m.hintBackInOrbit = await hintState(page); }
        // Fit from the top of the page: how much of the model is on screen afterwards.
        await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0; }); await page.waitForTimeout(400);
        m.beforeFit = await measure(page, sel, tol);
        await page.getByRole("button", { name: "Fit", exact: true }).first().click(); await page.waitForTimeout(1500);
        m.afterFit = await measure(page, sel, tol);
        await shot(page, vp, `B1-${id}-after-fit-from-top`);
        if (id === "DW") {
          const wheel = async (dy, n) => { await c.evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); const bb = await c.boundingBox(); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); for (let i = 0; i < n; i++) { await page.mouse.wheel(0, dy); await page.waitForTimeout(30); } await page.waitForTimeout(900); };
          await wheel(900, 40); m.farOut = await measure(page, sel, tol);
          await page.getByRole("button", { name: "Fit", exact: true }).first().click(); await page.waitForTimeout(1200);
          await wheel(-900, 40); m.farIn = await measure(page, sel, tol);
          await shot(page, vp, "B1-DW-far-in");
        }
      } catch (e) { m.error = e.message.slice(0, 300); }
      await context.close();
    }
  },
  // C1: Takeoff notice: Apply printed scale brings the card into view and focuses its field; Review drawing register opens the register; tools say why they are off; shortcuts do not pick a tool.
  async C1(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    const [ch] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]); await ch.setFiles(join(repoRoot, SYNTHETIC_PDF)); await page.waitForTimeout(3500);
    await go(page, "Takeoff");
    out.notice = (await page.getByText(/Run and Area will become available/).first().locator("xpath=..").innerText().catch(() => null))?.replace(/\s+/g, " ");
    out.applyButtonPlaces = await page.getByRole("button", { name: /Apply printed scale/ }).evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return { text: b.textContent.trim(), top: Math.round(r.top), inNotice: !!b.closest("[role=status], .measure-notice, [data-testid*=notice]"), disabled: b.disabled }; }));
    out.collapsedMeasureBar = await page.locator('[data-testid="top-row-contains"]').allInnerTexts();
    const apply = page.getByRole("button", { name: /Apply printed scale/ }).first();
    out.applyButtons = await page.getByRole("button", { name: /Apply printed scale/ }).count();
    await apply.click(); await page.waitForTimeout(800);
    out.afterApply = await page.evaluate(() => { const a = document.activeElement; const r = a?.getBoundingClientRect(); return { activeTag: a?.tagName, activeLabel: a?.getAttribute("aria-label") || a?.closest("label")?.textContent?.trim().slice(0, 60) || a?.id, activeOnScreen: !!r && r.top >= 0 && r.bottom <= innerHeight }; });
    await shot(page, vp, "C1-after-apply-printed-scale");
    // Shortcuts while the scale is unset.
    await page.keyboard.press("Escape"); await page.locator("body").click({ position: { x: 5, y: 5 } }).catch(() => {});
    const pressedTools = () => page.evaluate(() => [...document.querySelectorAll("button[aria-pressed=true]")].map((b) => (b.getAttribute("aria-label") || b.textContent).trim().slice(0, 30)));
    out.pressedBefore = await pressedTools();
    for (const k of ["l", "a", "c", "k"]) await page.keyboard.press(k);
    await page.waitForTimeout(500); out.pressedAfterShortcuts = await pressedTools();
    await page.getByRole("button", { name: "Expand measurement tools" }).click().catch(() => {}); await page.waitForTimeout(500);
    out.toolsWhy = await page.evaluate(() => { const run = [...document.querySelectorAll("button")].find((b) => /^Run/.test(b.textContent.trim())); const fs = run?.closest("fieldset,[role=toolbar],[title]"); return { runDisabled: run?.disabled ?? null, runTitle: run?.getAttribute("title"), groupTitle: fs?.getAttribute("title") ?? null }; });
    // Review drawing register.
    const rev = page.getByRole("button", { name: /Review drawing register/ }).first(); out.reviewButtons = await page.getByRole("button", { name: /Review drawing register/ }).count();
    await rev.click(); await page.waitForTimeout(1200);
    out.afterReview = await page.evaluate(() => { const d = document.querySelector("dialog[open], [role=dialog]"); const reg = d ? [...d.querySelectorAll("h1,h2,h3,h4,summary,legend")].find((e) => /drawing register/i.test(e.textContent)) : null; const r = reg?.getBoundingClientRect();
      return { dialog: !!d, dialogTitle: d?.querySelector("h1,h2,h3")?.textContent?.trim() ?? null, registerHeading: reg?.textContent?.trim().slice(0, 60) ?? null, registerHeadingOnScreen: !!r && r.top >= 0 && r.bottom <= innerHeight }; });
    await shot(page, vp, "C1-after-review-register");
    await context.close();
  },
  // C2: Estimate with my own three-line price sheet: the summary strip above the first line, its count and subtotal against my hand sums; notice under the lines.
  async C2(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    await go(page, "Estimate"); const section = page.locator('section[aria-label="Project price books"]'); await section.waitFor();
    await section.getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(600);
    await section.getByRole("button", { name: "Import price sheet" }).click(); await section.locator('input[aria-label="Supplier price file"]').setInputFiles(PRICE_CSV); await page.waitForTimeout(600);
    await section.getByLabel("Price book name", { exact: true }).fill("Checker electrical rates"); await section.getByLabel("Supplier", { exact: true }).fill("Checker synthetic wholesaler");
    await section.locator("label:has-text('Tax basis') select").selectOption("exclusive"); await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
    await section.getByLabel("Effective date", { exact: true }).fill("2026-10-26"); await section.getByLabel("Source reference", { exact: true }).fill("My synthetic sheet, walk 34");
    await section.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500); await section.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900);
    for (const [i, q] of [[0, 2], [1, 3], [2, 4]]) {
      await section.getByRole("button", { name: /^Library/ }).click(); await page.waitForTimeout(300); await section.getByText(/^Browse 3 rates/).click(); await page.waitForTimeout(250);
      await section.getByRole("button", { name: "Use rate" }).nth(i).click(); await page.waitForTimeout(400); await section.getByLabel("Quantity (ea)", { exact: true }).fill(String(q)); await page.waitForTimeout(300);
      await section.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(900);
    }
    await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0; }); await page.waitForTimeout(400);
    const facts = () => page.evaluate(() => { const s = document.querySelector('[data-testid="price-lines-summary"]'), first = document.querySelector("section.price-books article.price-book-card"), n = document.querySelector('[data-testid="price-notice-below-lines"]'), cards = [...document.querySelectorAll("section.price-books article.price-book-card")];
      const rs = s?.getBoundingClientRect(), rf = first?.getBoundingClientRect(); return { strip: s?.textContent.replace(/\s+/g, " ").trim() ?? null, stripTop: rs ? Math.round(rs.top) : null, stripBottom: rs ? Math.round(rs.bottom) : null, firstLineTop: rf ? Math.round(rf.top) : null, lines: cards.length, notice: n?.textContent.replace(/\s+/g, " ").trim().slice(0, 120) ?? null, noticeBelowLast: n && cards.length ? n.getBoundingClientRect().top >= cards.at(-1).getBoundingClientRect().bottom : null, vh: innerHeight }; });
    out.afterAdding = await facts(); await shot(page, vp, "C2-summary-strip");
    const goto = page.getByRole("button", { name: /Go to sections/ }).first(); out.goToButtons = await page.getByRole("button", { name: /Go to sections/ }).count();
    if (out.goToButtons) { await goto.click(); await page.waitForTimeout(800); out.afterGoTo = await page.evaluate(() => { const n = document.querySelector("nav.section-jump"); const r = n?.getBoundingClientRect(); return { sectionJumpFound: !!n, sectionJumpTop: r ? Math.round(r.top) : null, sectionJumpOnScreen: !!r && r.top >= 0 && r.top < innerHeight, sectionJumpText: n?.textContent.replace(/\s+/g, " ").trim().slice(0, 160) ?? null }; }); await shot(page, vp, "C2-after-go-to-sections"); }
    await page.reload({ waitUntil: "domcontentloaded" }); await ready(page); await go(page, "Estimate"); await page.locator('section[aria-label="Project price books"]').getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(700);
    await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0; }); await page.waitForTimeout(400);
    out.afterReload = await facts();
    await context.close();
  },
  // C3: collapsed bars name what they hold: Design header and Drawing tools (Design > Architectural workspace), Measurement tools (Takeoff, collapsed while the scale is unset).
  async C3(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    await go(page, "Design"); await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(1200);
    for (const name of ["Collapse design header", "Collapse drawing tools"]) await page.getByRole("button", { name }).first().click().catch((e) => (out[name] = e.message.slice(0, 80)));
    await page.waitForTimeout(600);
    const bars = () => page.evaluate(() => [...document.querySelectorAll('[data-testid="top-row-contains"]')].map((s) => { const cap = s.closest(".top-row-caption") ?? s.parentElement, btn = s.closest("button"); return { text: s.textContent.trim(), caption: cap.textContent.trim(), clipped: cap.scrollWidth > cap.clientWidth, buttonName: btn?.getAttribute("aria-label") ?? btn?.textContent.trim().slice(0, 40), description: btn?.getAttribute("aria-description") ?? null }; }));
    out.designBars = await bars(); await shot(page, vp, "C3-design-bars-collapsed");
    await go(page, "Takeoff"); out.takeoffBars = await bars();
    await context.close();
  },
};

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of VIEWPORTS) for (const id of only.split(",")) {
    const out = { viewport: vp.name, scenario: id }; report.runs.push(out);
    try { await S[id](browser, vp, out); } catch (e) { out.error = e.message.slice(0, 500); }
    console.log(vp.name, id, out.error ? "ERROR " + out.error.slice(0, 200) : "ok");
    writeFileSync(join(outDir, "batch.json"), JSON.stringify(report, null, 2) + "\n");
  }
} finally {
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(outDir, "batch.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
