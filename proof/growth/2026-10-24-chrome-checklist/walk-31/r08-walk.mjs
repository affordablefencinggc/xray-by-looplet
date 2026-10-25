// Re-walk 31: independent, evidence-only check of R-08 (recorded view: camera, selection, display options, note, saved per project on this device) and
// R-07 (PNG export after Restore). Headless Chromium only, desktop 1280x800 and tablet 834x1112. Canvas telemetry (data-camera-*, data-selected-part,
// data-display-mode, data-roof, data-cutaway) is read, never set. Opening the bundled Ruffles reconstruction reuses the R-01 walk's openRuffles helper.
// Scenarios per size: A record, change, export, reload, restore, export, switch model and source; B a project with no record and a second project;
// C hostile and edge notes; D backup and restore in the same profile and in a clean profile.
// Usage: node r08-walk.mjs <baseUrl> <outDir> [scenarios, e.g. ABCD]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openRuffles, repoRootOf, SYNTHETIC_PDF } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const [baseUrl = "http://127.0.0.1:8121/", outDir = ".", only = "ABCD"] = process.argv.slice(2);
const repoRoot = repoRootOf(import.meta.url);
mkdirSync(outDir, { recursive: true });
const VIEWPORTS = [{ name: "desktop", width: 1280, height: 800 }, { name: "tablet", width: 834, height: 1112 }];
const SEL = ".building-canvas canvas";
const report = { baseUrl, startedAt: new Date().toISOString(), runs: [] };

async function boot(browser, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await context.newPage(); page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message.slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
  page.on("dialog", (d) => { errors.push("dialog: " + d.message().slice(0, 100)); d.dismiss().catch(() => {}); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await ready(page);
  return { context, page, errors };
}
const ready = async (page) => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200); };
const tele = (page) => page.locator(SEL).first().evaluate((c) => ({ pos: (c.dataset.cameraPosition ?? "").split(",").map(Number), target: (c.dataset.cameraTarget ?? "").split(",").map(Number), zoom: Number(c.dataset.cameraZoom), selected: c.dataset.selectedPart ?? "", mode: c.dataset.displayMode, roof: c.dataset.roof, cutaway: c.dataset.cutaway, explode: c.dataset.explode, level: c.dataset.level, scene: (c.dataset.sceneSha256 ?? "").slice(0, 12), projection: c.dataset.projection }));
/** Every 4th pixel of the canvas (or of an image's top rows), for exact comparison between two pictures. */
const samplesOfCanvas = (page) => page.locator(SEL).first().evaluate((c) => {
  const o = document.createElement("canvas"); o.width = c.width; o.height = c.height; const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, out = [];
  for (let j = 0; j < c.height; j += 4) for (let i = 0; i < c.width; i += 4) { const k = (j * c.width + i) * 4; out.push((d[k] << 16) | (d[k + 1] << 8) | d[k + 2]); }
  return { w: c.width, h: c.height, s: out };
});
const samplesOfPng = (page, b64, w, h) => page.evaluate(async ({ b64, w, h }) => {
  const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
  const o = document.createElement("canvas"); o.width = img.naturalWidth; o.height = img.naturalHeight; const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, o.width, o.height).data, out = [];
  if (o.width !== w) return { w: o.width, h: o.height, s: null };
  for (let j = 0; j < h; j += 4) for (let i = 0; i < w; i += 4) { const k = (j * o.width + i) * 4; out.push((d[k] << 16) | (d[k + 1] << 8) | d[k + 2]); }
  return { w: o.width, h: o.height, s: out };
}, { b64, w, h });
const diffPct = (a, b) => { if (!a?.s || !b?.s || a.s.length !== b.s.length) return null; let n = 0; for (let i = 0; i < a.s.length; i++) if (a.s[i] !== b.s[i]) n++; return Math.round((n / a.s.length) * 10000) / 100; };
const maxDelta = (a, b) => (a.length === b.length ? Math.max(...a.map((v, i) => Math.abs(v - b[i]))) : null);
const intoView = async (page) => { await page.locator(SEL).first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(500); };
async function drag(page, dx, dy, button = "left") {
  await intoView(page); const b = await page.locator(SEL).first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down({ button }); for (let i = 1; i <= 14; i++) { await page.mouse.move(x + (dx * i) / 14, y + (dy * i) / 14); await page.waitForTimeout(12); }
  await page.mouse.up({ button }); await page.waitForTimeout(700);
}
async function wheel(page, dy, times) { await intoView(page); const b = await page.locator(SEL).first().boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); for (let i = 0; i < times; i++) { await page.mouse.wheel(0, dy); await page.waitForTimeout(50); } await page.waitForTimeout(900); }
async function pickPart(page) {
  await intoView(page); const b = await page.locator(SEL).first().boundingBox();
  for (const fy of [0.5, 0.6, 0.4, 0.7, 0.3]) for (const fx of [0.5, 0.4, 0.6, 0.3, 0.7]) { await page.mouse.click(b.x + b.width * fx, b.y + b.height * fy); await page.waitForTimeout(300); const t = await tele(page); if (t.selected) return t.selected; }
  return "";
}
const goVisualise = async (page) => { await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1200); };
const goRenders = async (page) => { await page.getByRole("button", { name: "Renders", exact: true }).first().click(); await page.waitForTimeout(1500); };
const renderCard = async (page) => {
  const card = (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText().catch(() => "")).replace(/\s+/g, " ");
  const sel = page.locator("[data-snapshot-selection]");
  return { card: card.slice(0, 400), selectionLine: (await sel.count()) ? (await sel.first().innerText()).replace(/\s+/g, " ") : null,
    recordEnabled: await page.getByRole("button", { name: "Record camera", exact: true }).isEnabled().catch(() => null),
    restoreEnabled: await page.getByRole("button", { name: "Restore camera in Model" }).isEnabled().catch(() => null),
    noteField: await page.getByLabel("Snapshot note").inputValue().catch(() => null),
    status: (await page.locator(".render-workspace [role=status]").first().innerText().catch(() => "")).slice(0, 300),
    stored: await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record")).map((k) => { let a = null; try { a = JSON.parse(localStorage.getItem(k)).annotation ?? null; } catch {} return { key: k.replace(/:[^:]{12,}$/, ":<project>"), bytes: localStorage.getItem(k).length, annotation: a, loneSurrogate: typeof a === "string" && /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(a) }; })) };
};
async function record(page, note) {
  await goVisualise(page); await goRenders(page);
  const field = page.getByLabel("Snapshot note"); await field.click(); await field.press("Control+A"); await field.press("Delete");
  if (note !== null) await page.keyboard.type(note, { delay: 2 });
  const typedValue = await field.inputValue();
  await page.getByRole("button", { name: "Record camera", exact: true }).click(); await page.waitForTimeout(900);
  return { typedLength: note?.length ?? 0, fieldValueLength: typedValue.length, after: await renderCard(page) };
}
async function restore(page) {
  await page.getByRole("button", { name: "Restore camera in Model" }).click(); await page.waitForTimeout(1500);
  await page.locator(SEL).first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3500); await intoView(page);
}
async function exportPng(page) {
  await intoView(page);
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.getByRole("button", { name: "Download model PNG" }).click()]);
  return { name: dl.suggestedFilename(), bytes: readFileSync(await dl.path()) };
}
const shot = (page, vp, name) => page.screenshot({ path: join(outDir, `r08-${name}-${vp.name}.png`) });

const SCENARIOS = {
  // A: record with a selected part, display options and a note; change everything; export (live); reload; restore; export; switch model and source.
  async A(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    await openRuffles(page, repoRoot); await intoView(page);
    out.picked = await pickPart(page);
    await page.getByRole("button", { name: "Wireframe", exact: true }).click(); await page.waitForTimeout(500);
    await page.getByRole("button", { name: /^Roof/ }).first().click(); await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Wall cutaway", exact: true }).click().catch((e) => (out.cutawayError = e.message.slice(0, 80))); await page.waitForTimeout(500);
    await drag(page, -130, 45); await wheel(page, -300, 2); await page.waitForTimeout(800);
    const t0 = await tele(page), p0 = await samplesOfCanvas(page); out.atRecord = t0;
    await shot(page, vp, "A1-state-to-record");
    out.record = await record(page, "North corner: check flashing at gutter");
    await shot(page, vp, "A2-recorded");
    // Change everything.
    await page.getByRole("button", { name: "Adjust Model camera" }).click(); await page.waitForTimeout(2500);
    await page.getByRole("button", { name: /^Prepared reconstruction/ }).click().catch(() => {}); await page.locator(SEL).first().waitFor({ timeout: 90000 }); await page.waitForTimeout(3000);
    await page.getByRole("button", { name: "Clear part selection" }).click().catch(() => {});
    await page.getByRole("button", { name: "Solid", exact: true }).click().catch(() => {}); await page.getByRole("button", { name: /^Roof/ }).first().click().catch(() => {});
    await drag(page, 170, -40); await wheel(page, 300, 3);
    const t1 = await tele(page), p1 = await samplesOfCanvas(page); out.changed = t1;
    const live = await exportPng(page), liveS = await samplesOfPng(page, live.bytes.toString("base64"), p1.w, p1.h);
    out.exportBeforeRestore = { file: live.name, size: `${liveS.w}x${liveS.h}`, canvas: `${p1.w}x${p1.h}`, diffVsLiveCanvasPct: diffPct(liveS, p1), diffVsRecordPct: diffPct(liveS, p0) };
    // Restore without a reload first.
    await goVisualise(page); await goRenders(page); await restore(page);
    const t2 = await tele(page), p2 = await samplesOfCanvas(page);
    out.restoreSameSession = { posMaxDelta: maxDelta(t2.pos, t0.pos), targetMaxDelta: maxDelta(t2.target, t0.target), zoomDelta: Math.abs(t2.zoom - t0.zoom), selected: t2.selected, mode: t2.mode, roof: t2.roof, cutaway: t2.cutaway, pixelDiffVsRecordPct: diffPct(p2, p0) };
    // Reload, restore, export.
    await page.reload({ waitUntil: "domcontentloaded" }); await ready(page);
    await goVisualise(page); await goRenders(page);
    out.afterReloadCard = await renderCard(page);
    await shot(page, vp, "A3-render-page-after-reload");
    await restore(page);
    const t3 = await tele(page), p3 = await samplesOfCanvas(page);
    out.restoreAfterReload = { posMaxDelta: maxDelta(t3.pos, t0.pos), targetMaxDelta: maxDelta(t3.target, t0.target), zoomDelta: Math.abs(t3.zoom - t0.zoom), selected: t3.selected, mode: t3.mode, roof: t3.roof, cutaway: t3.cutaway, scene: t3.scene, pixelDiffVsRecordPct: diffPct(p3, p0) };
    await shot(page, vp, "A4-restored-after-reload");
    const after = await exportPng(page), afterS = await samplesOfPng(page, after.bytes.toString("base64"), p3.w, p3.h);
    out.exportAfterRestore = { file: after.name, size: `${afterS.w}x${afterS.h}`, signature: after.bytes.subarray(0, 8).toString("hex"), diffVsRecordPct: diffPct(afterS, p0), diffVsChangedViewPct: diffPct(afterS, p1) };
    writeFileSync(join(outDir, `r08-A-export-after-restore-${vp.name}.png`), after.bytes);
    // Material (Visual settings preset) changed after recording: what does a restore show?
    await page.getByRole("button", { name: "Visual settings", exact: true }).click(); await page.waitForTimeout(700);
    await page.locator("button", { hasText: "Next preset" }).first().click(); await page.waitForTimeout(900);
    await page.getByRole("button", { name: "Close visual settings" }).click().catch(() => {}); await page.waitForTimeout(500);
    await goVisualise(page); await goRenders(page); await restore(page);
    out.restoreAfterPresetChange = { pixelDiffVsRecordPct: diffPct(await samplesOfCanvas(page), p0), cameraMaxDelta: maxDelta((await tele(page)).pos, t0.pos) };
    // Switch to another model of the same source: what the Existing building tab offers, then the Render page.
    await goVisualise(page);
    await page.getByRole("button", { name: "3D viewer", exact: true }).click().catch(() => {}); await page.waitForTimeout(800);
    out.modelChoices = await page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => b.offsetParent && /reconstruction|trace|Authored|design|Live/i.test(b.textContent)).map((b) => b.textContent.replace(/\s+/g, " ").trim()).slice(0, 12));
    // Different source: add the synthetic plan, look at the Render page, then go back to the Ruffles sheet.
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(1200);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Add drawing", exact: true }).click()]);
    await chooser.setFiles(join(repoRoot, SYNTHETIC_PDF)); await page.waitForTimeout(4000);
    await goVisualise(page); await goRenders(page);
    out.otherSourceCard = await renderCard(page);
    await shot(page, vp, "A5-other-source-render-page");
    // Back to the Ruffles plan with Project > Current plan: is the record there again?
    await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(1000);
    const planSelect = page.getByLabel("Current plan");
    out.planOptions = await planSelect.evaluate((s) => [...s.options].map((o) => o.textContent.trim()));
    await planSelect.selectOption({ label: "source.pdf" }); await page.waitForTimeout(3000);
    await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    await goVisualise(page); await goRenders(page); out.backToRufflesCard = await renderCard(page); await shot(page, vp, "A6-back-to-ruffles-render-page");
    await context.close();
  },

  // B: a project that never recorded a view, then a second project in the same profile.
  async B(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    out.keysAtStart = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:model-view-record")).length);
    await openRuffles(page, repoRoot);
    await goVisualise(page); await goRenders(page);
    out.freshCard = await renderCard(page);
    await shot(page, vp, "B1-never-recorded");
    out.record = await record(page, "Project one view");
    // A second project: does it show project one's record or note?
    const jobId = () => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    out.projectOneId = await jobId();
    await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(1000);
    await page.locator("button.workspace-plan-new-btn").first().click(); await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Save and start new project" }).click(); await page.waitForTimeout(4000);
    await ready(page).catch(() => {});
    out.projectTwoId = await jobId();
    out.afterNewProject = await renderCard(page).catch(() => null);
    await openRuffles(page, repoRoot).catch((e) => (out.openInSecond = e.message.slice(0, 120)));
    await goVisualise(page); await goRenders(page);
    out.secondProjectCard = await renderCard(page);
    await shot(page, vp, "B2-second-project");
    // Back to project one from the project library.
    await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(1200);
    const opens = page.locator(".project-library-actions button:not([disabled])", { hasText: /^Open$/ });
    out.libraryOpenButtons = await opens.count();
    if (out.libraryOpenButtons) { await opens.first().click(); await page.waitForTimeout(4000); await ready(page).catch(() => {}); }
    out.backId = await jobId();
    await goVisualise(page); await goRenders(page);
    out.backToProjectOneCard = await renderCard(page);
    await context.close();
  },

  // C: hostile and edge notes typed into the note field, each recorded, then a reload.
  async C(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    await openRuffles(page, repoRoot);
    const long = "0123456789".repeat(40);
    const notes = { long400: long, spacesOnly: "      ", emoji: "Roof \u{1F3E0} check \u{1F44D}\u{1F3FD} done", angle: "<img src=x onerror=\"window.__xss=1\"><b>bold</b> & \"quotes\" <script>window.__xss2=1</script>", emoji150: "\u{1F3E0}".repeat(150) + "x", oddEmoji: "a" + "\u{1F3E0}".repeat(150) };
    out.notes = {};
    for (const [k, v] of Object.entries(notes)) {
      const r = await record(page, v);
      out.notes[k] = { typedLength: v.length, fieldValueLength: r.fieldValueLength, line: r.after.selectionLine, status: r.after.status, storedAnnotationLength: r.after.stored[0]?.annotation?.length ?? null, storedEqualsTyped: r.after.stored[0]?.annotation === v.trim().replace(/\s+/g, " "), storedBytes: r.after.stored[0]?.bytes ?? null, loneSurrogate: r.after.stored[0]?.loneSurrogate ?? null };
      if (k === "angle") {
        out.notes[k].injected = await page.evaluate(() => ({ xss: window.__xss ?? null, xss2: window.__xss2 ?? null, imgInCard: !!document.querySelector("[data-snapshot-selection] img, [data-snapshot-selection] b, [data-snapshot-selection] script") }));
        await shot(page, vp, "C1-angle-bracket-note");
      }
      if (k === "long400") await shot(page, vp, "C2-long-note");
    }
    await page.reload({ waitUntil: "domcontentloaded" }); await ready(page); await goVisualise(page); await goRenders(page);
    out.afterReload = await renderCard(page);
    await context.close();
  },

  // D: backup with a recorded view; restore in the same profile after recording again; import and restore in a clean profile.
  async D(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    await openRuffles(page, repoRoot);
    out.record1 = (await record(page, "Before backup")).after.selectionLine;
    const openBackups = async () => {
      await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(1000);
      await page.locator("button.backup-trigger").first().click(); await page.waitForTimeout(1500);
    };
    await openBackups();
    await page.getByLabel("Backup name").fill("R08 walk backup"); await page.getByRole("button", { name: "Save project backup" }).click(); await page.waitForTimeout(4000);
    out.backupList = (await page.locator(".backup-list").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.locator(".backup-item").first().getByRole("button", { name: /Download/ }).click()]);
    const pkg = readFileSync(await dl.path()); out.packageBytes = pkg.length; out.packageMentionsRecordKey = pkg.toString("utf8").includes("model-view-record");
    const pkgPath = join(outDir, `r08-D-backup-${vp.name}.xray-backup.json`); writeFileSync(pkgPath, pkg);
    await page.keyboard.press("Escape"); await page.waitForTimeout(800);
    await page.locator("[role=dialog] button[aria-label*=Close i], [role=dialog] button:has-text('Close')").first().click().catch(() => {});
    await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    out.record2 = (await record(page, "After backup")).after.selectionLine;
    // Same profile: restore the backup taken before "After backup" was recorded.
    await openBackups();
    await page.locator(".backup-item").first().getByRole("button", { name: "Inspect" }).click(); await page.waitForTimeout(1500);
    out.inspectList = (await page.locator(".backup-preview ul").first().innerText().catch(() => "")).replace(/\s+/g, " ");
    await page.getByRole("button", { name: "Review restore impact" }).click(); await page.waitForTimeout(3000);
    out.reviewResult = (await page.locator(".restore-review-result").innerText().catch(() => "")).trim();
    await Promise.all([page.waitForEvent("load", { timeout: 60000 }).catch(() => {}), page.getByRole("button", { name: "Restore this snapshot and reload" }).click()]);
    await page.getByRole("button", { name: "Open workspace" }).waitFor({ timeout: 60000 });
    out.sameProfileInterstitial = (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300);
    await shot(page, vp, "D0-restore-interstitial");
    await page.getByRole("button", { name: "Open workspace" }).click();
    await ready(page); await page.waitForTimeout(1500);
    await goVisualise(page); await goRenders(page);
    out.sameProfileAfterRestore = await renderCard(page);
    await shot(page, vp, "D1-same-profile-after-restore");
    await context.close();
    // Clean profile: import the package, restore it, look at the Render page.
    const fresh = await boot(browser, vp); out.cleanErrors = fresh.errors; const p = fresh.page;
    await p.getByRole("button", { name: "Project", exact: true }).first().click(); await p.waitForTimeout(1000);
    await p.locator("button.backup-trigger").first().click(); await p.waitForTimeout(1500);
    await p.getByLabel("Import project backup file").setInputFiles(pkgPath); await p.waitForTimeout(3000);
    out.cleanPreview = (await p.locator(".backup-preview").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
    await p.getByRole("button", { name: "Review restore impact" }).click(); await p.waitForTimeout(3000);
    out.cleanReview = (await p.locator(".restore-review-result").innerText().catch(() => "")).trim();
    out.cleanConflicts = (await p.locator(".restore-conflicts").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
    await Promise.all([p.waitForEvent("load", { timeout: 60000 }).catch(() => {}), p.getByRole("button", { name: "Restore this snapshot and reload" }).click()]);
    await p.getByRole("button", { name: "Open workspace" }).waitFor({ timeout: 60000 });
    out.cleanInterstitial = (await p.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300);
    await p.getByRole("button", { name: "Open workspace" }).click();
    await ready(p); await p.waitForTimeout(1500);
    out.cleanProjectName = await p.evaluate(() => document.querySelector("[title='Open project overview']")?.textContent ?? null);
    await goVisualise(p); await goRenders(p);
    out.cleanAfterRestore = await renderCard(p);
    await shot(p, vp, "D2-clean-profile-after-restore");
    await fresh.context.close();
  },
};

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of VIEWPORTS) for (const id of only.split("")) {
    const out = { viewport: vp.name, scenario: id }; report.runs.push(out);
    try { await SCENARIOS[id](browser, vp, out); } catch (e) { out.error = e.message.slice(0, 400); }
    console.log(vp.name, id, out.error ? "ERROR " + out.error : "ok");
    writeFileSync(join(outDir, "r08-walk.json"), JSON.stringify(report, null, 2) + "\n");
  }
} finally {
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(outDir, "r08-walk.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
