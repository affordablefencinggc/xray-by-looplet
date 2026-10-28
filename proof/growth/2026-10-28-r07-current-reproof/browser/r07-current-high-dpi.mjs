// R-07(b) high-density reconstruction PNG: the saved-view note footer follows the renderer's pixel ratio.
//   node r07-high-dpi-building-viewer.mjs <base url> [--expect-red] [--tag=<name>]
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { dragOn, finish, makeEvidence, openRuffles, repoRootOf, scrollCanvasIntoView, sha, viewports, RUFFLES_PDF } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(repoRoot, "proof/growth/2026-10-28-r07-current-reproof");
const browserDir = join(packageDir, "browser"); mkdirSync(browserDir, { recursive: true });
const baseUrl = process.argv.find(value => value.startsWith("http")) ?? "http://127.0.0.1:8214/";
const red = process.argv.includes("--expect-red"), tag = (process.argv.find(value => value.startsWith("--tag=")) ?? "").slice(6) || "pixel-scale";
const resultPath = join(browserDir, red ? `r07-current-red-${tag}.json` : "r07-current-green.json");
const evidence = makeEvidence({ schema: "xray.r07.high-dpi-building-viewer/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { "bundled Ruffles source.pdf": RUFFLES_PDF },
  sourcePaths: ["src/studio/SourceBuildingViewer.tsx", "src/studio/recordedViewPng.ts", "src/studio/modelViewSnapshot.ts"] });
const shot = async (page, runName, file, kind) => {
  await page.waitForTimeout(250);
  const relative = `${red ? `runs-red-high-dpi-${tag}` : "runs"}/${runName}/${file}`, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path }), viewport = page.viewportSize();
  evidence.screenshots.push({ kind, file: relative, viewport, deviceScaleFactor: 2,
    pixelDimensions: { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }, bytes: bytes.length, sha256: sha(bytes) });
};
const ascii = value => String(value).replace(/[^\x00-\x7F]/g, "?");
const asciiTree = value => Array.isArray(value) ? value.map(asciiTree) : value && typeof value === "object"
  ? Object.fromEntries(Object.entries(value).map(([key, item]) => [ascii(key), asciiTree(item)]))
  : typeof value === "string" ? ascii(value) : value;

let browser = null, failure = null;
const redReasons = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const viewport of viewports) {
    const redState = { reason: null }, errors = [];
    const run = { name: viewport.name, viewport, deviceScaleFactor: 2, model: "bundled public Ruffles reconstruction", steps: [] };
    evidence.runs.push(run);
    mkdirSync(join(packageDir, "runs", viewport.name), { recursive: true });
    const check = (id, detail, pass = true) => {
      const safe = ascii(detail); run.steps.push({ id, pass, text: safe });
      if (!pass) {
        const reason = `${viewport.name}: ${id}: ${safe}`;
        if (red) redState.reason ??= reason; else throw Error(reason);
      }
    };
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 2, acceptDownloads: true });
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const page = await context.newPage(); page.setDefaultTimeout(60000);
    page.on("pageerror", error => errors.push(`pageerror: ${error.message}`));
    page.on("console", message => { if (message.type() === "error" && !/Failed to load resource|status of 422/.test(message.text())) errors.push(`console: ${message.text()}`); });
    try {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await page.waitForTimeout(1800);
      const selector = await openRuffles(page, repoRoot);
      await scrollCanvasIntoView(page, selector);
      await page.evaluate(async () => {
        // Use the versioned module URL imported by the app so this probe reads the same singleton state.
        const app = await (await fetch("/src/studio/RenderStudio.tsx")).text();
        const moduleUrl = name => {
          const match = app.match(new RegExp(`from \"([^\"]*/${name}\\.ts(?:\\?[^\"]*)?)\"`));
          if (!match) throw Error(`Could not resolve RenderStudio's ${name} module URL`);
          return match[1];
        };
        window.__r07Views = await import(moduleUrl("modelViewSnapshot"));
        window.__r07Store = await import(moduleUrl("store"));
        const viewState = label => ({ label, hasLatest: !!window.__r07Views.latestModelView(), hasSaved: !!window.__r07Views.recordedModelView(),
          pending: !!window.__r07Views.pendingViewRestore(), annotation: window.__r07Views.recordedModelView()?.annotation ?? null });
        window.__r07ViewTrace = [viewState("model-open")];
        window.__r07Views.subscribeModelViews(() => window.__r07ViewTrace.push(viewState("changed")));
      });
      const before = await page.locator(selector).first().evaluate(canvas => ({
        width: canvas.width, height: canvas.height, cssWidth: canvas.getBoundingClientRect().width,
        cssHeight: canvas.getBoundingClientRect().height, devicePixelRatio: window.devicePixelRatio,
      }));
      const effectiveScale = before.width / before.cssWidth;
      check("reconstruction-canvas-uses-device-pixel-ratio-two", JSON.stringify({ ...before, effectiveScale }), before.devicePixelRatio === 2 && Math.abs(effectiveScale - 2) < 0.02);
      await shot(page, viewport.name, "01-ruffles-model-before-record.png", "high-dpi-model-before-record");

      const note = "High-density saved view note: west gable";
      await page.getByRole("button", { name: "Renders", exact: true }).click();
      await page.waitForTimeout(500);
      await page.getByLabel("Snapshot note").fill(note);
      await page.getByRole("button", { name: "Record camera", exact: true }).click();
      const snapshotCard = page.locator("section", { hasText: "Model camera snapshot" }).first();
      const cardText = (await snapshotCard.innerText()).replace(/\s+/g, " ");
      check("record-keeps-source-bound-reconstruction-note", cardText, cardText.includes(`Note: ${note}`));
      const recorded = await page.evaluate(() => {
        const latest = window.__r07Views.latestModelView(), saved = window.__r07Views.recordedModelView();
        return { hasLatest: !!latest, hasSaved: !!saved, annotation: saved?.annotation ?? null,
          cameraPosition: saved?.camera.position ?? null };
      });
      check("record-publishes-the-saved-camera-and-note", JSON.stringify(recorded), recorded.hasLatest && recorded.hasSaved && recorded.annotation === note);
      await shot(page, viewport.name, "02-ruffles-note-recorded.png", "high-dpi-recorded-note");

      await page.getByRole("button", { name: "Adjust Model camera" }).click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click();
      await page.getByRole("button", { name: /Prepared reconstruction/ }).click();
      await page.locator(selector).first().waitFor({ timeout: 90000 });
      await scrollCanvasIntoView(page, selector);
      await dragOn(page, selector, 76, 34);
      await page.waitForTimeout(1000);
      const changed = await page.evaluate(() => {
        const latest = window.__r07Views.latestModelView(), saved = window.__r07Views.recordedModelView();
        const delta = latest && saved ? Math.hypot(...latest.camera.position.map((value, index) => value - saved.camera.position[index])) : 0;
        return { hasLatest: !!latest, hasSaved: !!saved, positionDelta: delta, latestPosition: latest?.camera.position ?? null,
          savedPosition: saved?.camera.position ?? null };
      });
      check("model-camera-can-change-away-from-the-record", JSON.stringify(changed), changed.hasLatest && changed.hasSaved && changed.positionDelta > 0.5);
      await shot(page, viewport.name, "03-ruffles-camera-changed-after-record.png", "high-dpi-camera-changed-after-record");

      await page.getByRole("button", { name: "Renders", exact: true }).click();
      await page.waitForTimeout(700);
      const savedCard = (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");
      check("saved-note-remains-available-after-camera-change", savedCard, savedCard.includes(`Note: ${note}`));
      await page.getByRole("button", { name: "Restore camera in Model" }).click();
      await page.waitForTimeout(1500);
      await page.locator(selector).first().waitFor({ timeout: 90000 });
      await scrollCanvasIntoView(page, selector);
      await page.waitForTimeout(3500);
      const restored = await page.evaluate(() => {
        const latest = window.__r07Views.latestModelView(), saved = window.__r07Views.recordedModelView();
        const positionDelta = latest && saved ? Math.hypot(...latest.camera.position.map((value, index) => value - saved.camera.position[index])) : Infinity;
        const camera = document.querySelector(".building-canvas canvas")?.dataset.cameraPosition?.split(",").map(Number) ?? [];
        const canvasDelta = saved && camera.length === 3 ? Math.hypot(...camera.map((value, index) => value - saved.camera.position[index])) : Infinity;
        return { hasLatest: !!latest, hasSaved: !!saved, sameSource: !!latest && !!saved && latest.sourceSha256 === saved.sourceSha256,
          note: saved?.annotation ?? "", matchesForExport: !!saved && window.__r07Views.recordedViewForExport() === saved,
          latestPosition: latest?.camera.position ?? null, savedPosition: saved?.camera.position ?? null, positionDelta, canvasDelta,
          viewTrace: window.__r07ViewTrace ?? [] };
      });
      check("restored-view-matches-the-record", JSON.stringify(restored), restored.hasLatest && restored.hasSaved && restored.sameSource && restored.note === note && restored.matchesForExport && changed.positionDelta > 0.5 && restored.positionDelta < 0.001 && restored.canvasDelta < 0.001);
      await shot(page, viewport.name, "04-ruffles-restored-model-view.png", "high-dpi-restored-view");

      await page.evaluate(() => {
        window.__highDpiText = [];
        const original = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
          window.__highDpiText.push({ text: String(text), font: this.font });
          return original.call(this, text, ...args);
        };
      });
      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 30000 }),
        page.getByRole("button", { name: "Download model PNG", exact: true }).click(),
      ]);
      const exportName = `${red ? `red-${tag}` : "green-high-dpi"}-${viewport.name}-ruffles-recorded-view.png`;
      const exportPath = join(packageDir, "exports", exportName); mkdirSync(join(packageDir, "exports"), { recursive: true });
      await download.saveAs(exportPath);
      const bytes = readFileSync(exportPath), canvas = await page.locator(selector).first().evaluate(value => ({ width: value.width, height: value.height }));
      const dimensions = { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
      const fontCalls = await page.evaluate(() => window.__highDpiText);
      const noteCall = fontCalls.find(value => value.text.includes("Recorded view note:"));
      const noteFont = noteCall?.font ?? "missing";
      const footerText = ascii(fontCalls.map(value => value.text).join(" ").replace(/\s+/g, " "));
      const isPng = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
      check("recorded-png-download-is-valid", `${download.suggestedFilename()} ${dimensions.width}x${dimensions.height}`, isPng && dimensions.width === canvas.width && dimensions.height > canvas.height);
      check("detached-recorded-note-uses-renderer-pixel-scale", `${noteFont}; ${footerText}`, noteFont === "22px sans-serif" && footerText.includes(note));
      evidence.exports.push({ viewport: viewport.name, deviceScaleFactor: 2, path: `exports/${exportName}`, sha256: sha(bytes),
        dimensions, canvas, effectiveScale, noteFont, noteText: noteCall?.text ?? null, footerText });
      await shot(page, viewport.name, "05-ruffles-after-high-dpi-png-export.png", "high-dpi-png-export");
      if (errors.length) throw Error(`${viewport.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      evidence.browserErrors.push(...errors.map(error => `${viewport.name}: ${error}`));
      await context.close();
    }
    if (redState.reason) redReasons.push(redState.reason);
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
const expectedRed = red && !failure && redReasons.length === viewports.length;
if (expectedRed) failure = Error(redReasons.join(" | "));
evidence.expectation = red ? (expectedRed ? "expected-red" : "unexpected") : "green";
if (red) evidence.expectedRedReasons = redReasons;
finish(asciiTree(evidence), resultPath, failure ? Error(ascii(failure.message)) : null);
if (red) {
  if (expectedRed) { console.log(`R-07 high-DPI expected red at both viewports: ${redReasons.join(" | ")}`); process.exitCode = 0; }
  else { console.error(failure ? `R-07 high-DPI red run hit an unexpected error: ${evidence.failure}` : "R-07 high-DPI baseline unexpectedly passed"); process.exitCode = 1; }
} else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`R-07 high-DPI PASS: ${evidence.runs.length} viewport walks, ${evidence.runs.reduce((sum, run) => sum + run.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
