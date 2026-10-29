// R-07 browser journey (w-services, 2026-10-29): "Export matches saved camera and material settings".
// The bundled public Ruffles reconstruction, headless Playwright Chromium, desktop 1280x800 and tablet 834x1112, deviceScaleFactor 1,
// real pointer drags and real keyboard on the Visual settings sliders (selects are set with selectOption).
// 1. Open Ruffles, open Visual settings and set a look: preset Cobalt, lighting raised 4 steps (keyboard), Background effect Storm front,
//    weather intensity lowered 3 steps (keyboard), storm animation off (so frames are still). Record camera with a note on the Render page.
// 2. Change everything: drag the camera, preset Chrome, lighting down 6 steps, Background effect Clear daylight.
// 3. Restore camera in Model. The Visual settings show the recorded look again, the canvas reports the recorded appearance, the canvas
//    pixels equal those at record time, the recorded view is the export, and the downloaded PNG's model area equals the canvas pixels.
// --expect-red: the run passes only if every viewport fails (used with the fix broken).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, modelPixels, openRuffles, repoRootOf, scrollCanvasIntoView, sha, viewports, RUFFLES_PDF } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((value) => value.startsWith("http")) ?? "http://127.0.0.1:8131/";
const red = process.argv.includes("--expect-red");
const runsName = red ? "runs-red" : "runs";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const evidence = { schema: "xray.r07.visual-settings-in-recorded-view/v1", baseUrl, mode: red ? "expected-red" : "green", startedAt: new Date().toISOString(),
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { path: RUFFLES_PDF, sha256: sha(readFileSync(join(repoRoot, RUFFLES_PDF))) },
  input: "Playwright bundled Chromium headless; real pointer drag on the canvas; real keyboard arrows on the sliders; selectOption on native selects; real clicks",
  runs: [], screenshots: [], exports: [], failures: [], browserErrors: [] };
const SELECTOR = ".building-canvas canvas";

async function runOne(browser, vp) {
  const errors = [];
  const run = { name: vp.name, checks: [] };
  evidence.runs.push(run);
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const shot = async (file, label) => {
    const relative = `${runsName}/${vp.name}/${file}`, path = join(packageDir, relative);
    mkdirSync(join(packageDir, runsName, vp.name), { recursive: true });
    const bytes = await page.screenshot({ path });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  const check = (id, detail) => run.checks.push({ id, ...detail });
  try {
    await openRuffles(page, repoRoot);
    await scrollCanvasIntoView(page, SELECTOR);
    const views = () => page.evaluate(async () => {
      const app = await (await fetch("/src/studio/RenderStudio.tsx")).text();
      const url = app.match(/from "([^"]*\/modelViewSnapshot\.ts(?:\?[^"]*)?)"/)[1];
      const m = await import(url); const latest = m.latestModelView(), saved = m.recordedModelView();
      return { latest: latest && { appearance: latest.appearance ?? null, position: latest.camera.position }, saved: saved && { appearance: saved.appearance ?? null, position: saved.camera.position, annotation: saved.annotation },
        exportIsRecord: !!saved && m.recordedViewForExport() === saved };
    });
    const canvasAppearance = () => page.locator(SELECTOR).first().evaluate((canvas) => JSON.parse(canvas.dataset.appearance ?? "null"));
    const settingsButton = page.getByRole("button", { name: "Visual settings" }).first();
    const panel = page.locator("#building-visual-panel");
    const openSettings = async () => { if (!(await panel.isVisible().catch(() => false))) await settingsButton.click(); await panel.waitFor(); };
    const closeSettings = async () => { if (await panel.isVisible().catch(() => false)) await page.getByRole("button", { name: "Close visual settings" }).click(); };
    const slide = async (label, key, times) => { const slider = panel.getByLabel(label, { exact: true }); await slider.focus(); for (let i = 0; i < times; i++) await page.keyboard.press(key); };

    // 1. A look, then record.
    await openSettings();
    await panel.getByLabel("Visual preset", { exact: true }).selectOption("cobalt");
    await slide("Lighting intensity", "ArrowRight", 4);
    await panel.getByLabel("Background effect", { exact: true }).selectOption("storm");
    await slide("Weather intensity", "ArrowLeft", 3);
    const animate = panel.getByRole("checkbox", { name: "Animate storm sky" });
    if (await animate.isChecked()) await animate.click();
    await closeSettings();
    await page.waitForTimeout(1500);
    const recordedLook = await canvasAppearance();
    const pixelsAtRecord = await modelPixels(page, SELECTOR);
    await shot("01-look-set.png", "Ruffles with the look set: Cobalt, lighting up, storm front, weather lowered, animation off");
    await page.getByRole("button", { name: "Renders", exact: true }).click();
    await page.waitForTimeout(600);
    await page.getByLabel("Snapshot note").fill("R-07 storm look");
    await page.getByRole("button", { name: "Record camera", exact: true }).click();
    await page.waitForTimeout(500);
    const atRecord = await views();
    await shot("02-recorded.png", "Render page after Record camera");
    check("record-keeps-visual-settings", { recordedLook, savedAppearance: atRecord.saved?.appearance ?? null });
    assert.deepEqual(atRecord.saved?.appearance, recordedLook, "the record keeps the Visual settings in force");
    assert.equal(recordedLook.preset, "custom", "a slider change after a preset makes the look custom");
    assert.equal(recordedLook.environment, "storm");
    assert.equal(recordedLook.animateWeather, false);

    // 2. Change camera and look.
    await page.getByRole("button", { name: "Adjust Model camera" }).click();
    await page.getByRole("tab", { name: "Existing building visualisation" }).click();
    await page.getByRole("button", { name: /Prepared reconstruction/ }).click();
    await page.locator(SELECTOR).first().waitFor({ timeout: 90000 });
    await dragOn(page, SELECTOR, 76, 34);
    await openSettings();
    await panel.getByLabel("Visual preset", { exact: true }).selectOption("chrome");
    await slide("Lighting intensity", "ArrowLeft", 6);
    await panel.getByLabel("Background effect", { exact: true }).selectOption("daylight");
    await closeSettings();
    await page.waitForTimeout(1200);
    const changedLook = await canvasAppearance();
    const changed = await views();
    await shot("03-changed.png", "Camera and look changed after the record");
    check("changed-away", { changedLook, exportIsRecord: changed.exportIsRecord });
    assert.notDeepEqual(changedLook, recordedLook, "the look changed after the record");
    assert.equal(changed.exportIsRecord, false, "a changed view is not the recorded view");

    // 3. Restore and export.
    await page.getByRole("button", { name: "Renders", exact: true }).click();
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: "Restore camera in Model" }).click();
    await page.locator(SELECTOR).first().waitFor({ timeout: 90000 });
    await scrollCanvasIntoView(page, SELECTOR);
    await page.waitForTimeout(3500);
    const restoredLook = await canvasAppearance();
    const restored = await views();
    const pixelsAfterRestore = await modelPixels(page, SELECTOR);
    await openSettings();
    const panelValues = { preset: await panel.getByLabel("Visual preset", { exact: true }).inputValue(), environment: await panel.getByLabel("Background effect", { exact: true }).inputValue(),
      lighting: Number(await panel.getByLabel("Lighting intensity", { exact: true }).inputValue()), weather: Number(await panel.getByLabel("Weather intensity", { exact: true }).inputValue()),
      animate: await panel.getByRole("checkbox", { name: "Animate storm sky" }).isChecked() };
    await shot("04-restored.png", "After Restore camera in Model: the recorded camera and look, Visual settings showing the recorded values");
    await closeSettings();
    await page.waitForTimeout(800);
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.getByRole("button", { name: "Download model PNG", exact: true }).click()]);
    mkdirSync(join(packageDir, "exports"), { recursive: true });
    const exportPath = join(packageDir, "exports", `${red ? "red-" : ""}${vp.name}-recorded-view.png`);
    await download.saveAs(exportPath);
    const pngBytes = readFileSync(exportPath);
    const pngModelArea = await page.evaluate(async ({ dataUrl, sel }) => {
      const canvas = document.querySelector(sel), w = canvas.width, h = canvas.height;
      const img = new Image(); img.src = dataUrl; await img.decode();
      const o = document.createElement("canvas"); o.width = w; o.height = h; const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, w, h).data; let hash = 0;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((i & 7) === 0 && (j & 7) === 0) { const k = (j * w + i) * 4; hash = (hash * 31 + d[k] + d[k + 1] * 3 + d[k + 2] * 7) % 1000000007; }
      return { width: img.naturalWidth, height: img.naturalHeight, canvasWidth: w, canvasHeight: h, hash };
    }, { dataUrl: `data:image/png;base64,${pngBytes.toString("base64")}`, sel: SELECTOR });
    evidence.exports.push({ viewport: vp.name, file: `exports/${red ? "red-" : ""}${vp.name}-recorded-view.png`, sha256: sha(pngBytes), ...pngModelArea });
    check("restored", { restoredLook, panelValues, exportIsRecord: restored.exportIsRecord, pixelsAtRecord: pixelsAtRecord?.hash, pixelsAfterRestore: pixelsAfterRestore?.hash, pngModelHash: pngModelArea.hash });
    assert.deepEqual(restoredLook, recordedLook, "the canvas shows the recorded Visual settings again");
    assert.deepEqual(panelValues, { preset: recordedLook.preset, environment: recordedLook.environment, lighting: recordedLook.lighting, weather: recordedLook.weatherIntensity, animate: recordedLook.animateWeather }, "the Visual settings panel shows the recorded values");
    assert.equal(restored.exportIsRecord, true, "the restored view is the recorded view for export");
    assert.equal(pixelsAfterRestore.hash, pixelsAtRecord.hash, "the restored canvas pixels equal those at record time");
    assert.ok(pngModelArea.width === pngModelArea.canvasWidth && pngModelArea.height >= pngModelArea.canvasHeight, "the PNG is the canvas width (a note footer may be added below)");
    assert.equal(pngModelArea.hash, pixelsAfterRestore.hash, "the PNG's model area equals the canvas pixels");
    if (errors.length) throw Error(`browser errors: ${errors.join(" | ")}`);
  } finally {
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    await context.close();
  }
}

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    try { await runOne(browser, vp); }
    catch (error) { evidence.failures.push({ viewport: vp.name, error: String(error?.message ?? error).split("\n").slice(0, 4).join(" ") }); }
  }
} finally { await browser.close(); }
evidence.result = red ? (evidence.failures.length === viewports.length ? "RED-AS-EXPECTED" : "NOT-RED") : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(import.meta.dirname, red ? "r07-settings-red.json" : "r07-settings-green.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, checks: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.map((c) => c.id) })) }, null, 2));
if (red ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
