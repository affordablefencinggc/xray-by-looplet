// R-07(b): restore a recorded synthetic plan-trace view and export its note in the PNG footer.
// Every viewport is headless Playwright; the pointer-lock guard is installed by walk-lib boot before page.goto.
//   node r07-recorded-png.mjs <base url> [--expect-red] [--tag=<name>]
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, finish, makeEvidence, modelPixels, openPlanTrace, repoRootOf, scrollCanvasIntoView, sha, shotWriter, SYNTHETIC_PDF, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find(value => value.startsWith("http")) ?? "http://127.0.0.1:8121/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find(value => value.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `r07-recorded-png-red${tag ? `-${tag}` : ""}.json` : "r07-recorded-png.json");
const evidence = makeEvidence({ schema: "xray.r07.recorded-png/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { "Synthetic-Printed-Scale-Plan.pdf": SYNTHETIC_PDF },
  sourcePaths: ["src/studio/modelViewSnapshot.ts", "src/studio/SourceModelViewer.tsx", "src/studio/recordedViewPng.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const selector = "section.live-wireframe canvas";
const annotation = "T7 synthetic view note: north corner";

let browser = null, failure = null, redReason = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const viewport of viewports) {
    const errors = [], run = { name: viewport.name, viewport, model: "synthetic printed-scale plan trace", steps: [] };
    evidence.runs.push(run);
    const check = (id, text, pass = true) => {
      run.steps.push({ id, pass, text });
      if (!pass) {
        const reason = `${viewport.name}: ${id}: ${text}`;
        if (red) redReason ??= reason;
        else throw Error(reason);
      }
    };
    const { context, page } = await boot(browser, viewport, baseUrl, errors);
    try {
      await openPlanTrace(page, repoRoot);
      await scrollCanvasIntoView(page, selector);
      const pixelAtRecord = await modelPixels(page, selector);
      await page.getByRole("button", { name: "Renders", exact: true }).click();
      await page.waitForTimeout(1200);
      await page.getByLabel("Snapshot note").fill(annotation);
      await page.getByRole("button", { name: "Record camera", exact: true }).click();
      await page.waitForTimeout(600);
      const recordText = (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");
      check("record-has-the-note", recordText, recordText.includes(annotation));
      await page.getByRole("button", { name: "Restore camera in Model" }).click();
      await page.waitForTimeout(1800);
      await page.locator(selector).first().waitFor({ timeout: 90000 });
      await scrollCanvasIntoView(page, selector);
      await page.waitForTimeout(1200);
      const pixelRestored = await modelPixels(page, selector);
      check("restore-shows-the-recorded-trace", `recorded ${pixelAtRecord.hash}; restored ${pixelRestored.hash}`, pixelAtRecord.hash === pixelRestored.hash);
      await shot(page, viewport.name, "01-restored-recorded-trace.png", "The recorded synthetic plan-trace view is restored in Model");

      await page.evaluate(() => {
        window.__t7PngText = [];
        const original = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
          window.__t7PngText.push(String(text));
          return original.call(this, text, ...args);
        };
      });
      const canvasSize = await page.locator(selector).first().evaluate(canvas => ({ width: canvas.width, height: canvas.height }));
      await scrollCanvasIntoView(page, selector);
      const pngButton = page.locator("section.live-wireframe").getByRole("button", { name: "PNG", exact: true });
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), pngButton.click()]);
      const exportPath = join(packageDir, "exports", `${viewport.name}-recorded-view.png`);
      mkdirSync(join(packageDir, "exports"), { recursive: true });
      await download.saveAs(exportPath);
      const bytes = readFileSync(exportPath);
      const dimensions = { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
      const footerText = (await page.evaluate(() => window.__t7PngText.join(" "))).replace(/\s+/g, " ");
      check("download-is-a-png", `${download.suggestedFilename()} ${bytes.subarray(0, 8).toString("hex")}`, bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a");
      check("png-includes-the-recorded-note", footerText, footerText.includes(annotation));
      check("png-preserves-the-canvas-and-adds-a-note-footer", `${dimensions.width}x${dimensions.height}; canvas ${canvasSize.width}x${canvasSize.height}`,
        dimensions.width === canvasSize.width && dimensions.height > canvasSize.height);
      evidence.exports.push({ viewport: viewport.name, path: `exports/${viewport.name}-recorded-view.png`, sha256: sha(bytes), dimensions, canvasSize, footerText });
      await shot(page, viewport.name, "02-model-after-recorded-png-export.png", "Model after the recorded-view PNG export");
      if (errors.length) throw Error(`${viewport.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally {
      evidence.browserErrors.push(...errors.map(error => `${viewport.name}: ${error}`));
      await context.close();
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
const expectedRed = red && !failure && redReason;
if (expectedRed) failure = Error(redReason);
finish(evidence, resultPath, failure);
if (red) {
  if (expectedRed) { console.log(`R-07 recorded PNG red run failed as expected at both viewports: ${redReason}`); process.exitCode = 0; }
  else { console.error(failure ? `R-07 red run hit an unexpected error: ${evidence.failure}` : "R-07 recorded PNG red run passed; the expected defect is absent"); process.exitCode = 1; }
} else if (failure) {
  console.error(evidence.failure); process.exitCode = 1;
} else {
  console.log(`R-07 recorded PNG PASS: ${evidence.walks.length} viewport walks, ${evidence.walks.reduce((total, run) => total + run.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
}
