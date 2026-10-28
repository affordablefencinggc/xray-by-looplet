// R-07(b): a Plan camera is published honestly, and its PNG note follows the recorded camera.
//   node r07-recorded-png.mjs <base url> [--expect-red] [--tag=<name>]
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, modelPixels, openPlanTrace, repoRootOf, scrollCanvasIntoView, sha, shotWriter, SYNTHETIC_PDF, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url);
const packageDir = join(repoRoot, "proof/growth/2026-10-28-t7-review-fixes");
const browserDir = join(packageDir, "browser");
mkdirSync(browserDir, { recursive: true });
const baseUrl = process.argv.find(value => value.startsWith("http")) ?? "http://127.0.0.1:8121/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find(value => value.startsWith("--tag=")) ?? "").slice(6) || "plan-review";
const resultPath = join(browserDir, red ? `r07-plan-view-red-${tag}.json` : "r07-plan-view.json");
const evidence = makeEvidence({ schema: "xray.r07.plan-view-recorded-png/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { "Synthetic-Printed-Scale-Plan.pdf": SYNTHETIC_PDF },
  sourcePaths: ["src/studio/modelViewSnapshot.ts", "src/studio/SourceModelViewer.tsx", "src/studio/traceRecord.ts", "src/studio/recordedViewPng.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: `runs-red-${tag}` });
const selector = "section.live-wireframe canvas";
const annotation = "T7 plan-view note: north corner";
const ascii = value => String(value).replace(/[^\x00-\x7F]/g, "?");
const asciiTree = value => Array.isArray(value) ? value.map(asciiTree) : value && typeof value === "object"
  ? Object.fromEntries(Object.entries(value).map(([key, item]) => [ascii(key), asciiTree(item)]))
  : typeof value === "string" ? ascii(value) : value;

let browser = null, failure = null, redReason = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const viewport of viewports) {
    const errors = [], run = { name: viewport.name, viewport, model: "synthetic printed-scale plan trace", steps: [] };
    evidence.runs.push(run);
    const check = (id, text, pass = true) => {
      const safeText = ascii(text);
      run.steps.push({ id, pass, text: safeText });
      if (!pass) {
        const reason = `${viewport.name}: ${id}: ${safeText}`;
        if (red) redReason ??= reason;
        else throw Error(reason);
      }
    };
    const { context, page } = await boot(browser, viewport, baseUrl, errors);
    try {
      await openPlanTrace(page, repoRoot);
      await scrollCanvasIntoView(page, selector);
      const pixelBeforeRecord = await modelPixels(page, selector);
      await page.getByRole("button", { name: "Renders", exact: true }).click();
      await page.waitForTimeout(900);
      await page.getByLabel("Snapshot note").fill(annotation);
      await page.getByRole("button", { name: "Record camera", exact: true }).click();
      await page.waitForTimeout(400);
      const recordText = (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");
      check("isometric-camera-and-note-are-recorded", recordText, recordText.includes(annotation));
      await page.getByRole("button", { name: "Restore camera in Model" }).click();
      await page.locator(selector).first().waitFor({ timeout: 90000 });
      await scrollCanvasIntoView(page, selector);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

      const beforePlan = await page.evaluate(async () => {
        const [views, store, scope] = await Promise.all([
          import("/src/studio/modelViewSnapshot.ts"), import("/src/studio/store.ts"), import("/src/studio/activePlanScope.ts"),
        ]);
        const state = store.useStudio.getState(), plan = scope.activePlanForCurrentProject(state);
        window.__t7ModelViewEvents = [];
        views.subscribeModelViews(() => {
          const live = views.latestModelView();
          window.__t7ModelViewEvents.push({ plan: live?.view.plan ?? null, documentId: live?.documentId ?? null, sceneId: live?.sceneId ?? null });
        });
        const latest = views.latestModelView();
        return { latestPlan: latest?.view.plan ?? null, latestDocumentId: latest?.documentId ?? null, latestSceneId: latest?.sceneId ?? null,
          jobId: state.job.id, activePlanDocumentId: plan?.documentId ?? null, activePlanSha256: plan?.sha256 ?? null };
      });
      await page.locator("section.live-wireframe").getByRole("button", { name: "Plan", exact: true }).click();
      if (!red) await page.waitForFunction(async () => {
        const { latestModelView } = await import("/src/studio/modelViewSnapshot.ts");
        return latestModelView()?.view.plan === true;
      }, null, { timeout: 90000 });
      else await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const planState = await page.evaluate(async (beforePlan) => {
        const views = await import("/src/studio/modelViewSnapshot.ts");
        const samples = [];
        for (let i = 0; i < 8; i++) {
          await new Promise(resolve => setTimeout(resolve, 100));
          const latest = views.latestModelView();
          samples.push({ plan: latest?.view.plan ?? null, projection: latest?.camera.projection ?? null, sceneId: latest?.sceneId ?? null });
        }
        const latest = views.latestModelView(), recorded = views.recordedModelView();
        return { preClick: beforePlan, plan: latest?.view.plan === true, projection: latest?.camera.projection ?? null,
          recordedPlan: recorded?.view.plan === true, noteMatches: views.recordedViewForExport() === recorded, samples,
          events: window.__t7ModelViewEvents };
      }, beforePlan);
      check("top-down-plan-view-publishes-its-perspective-camera", JSON.stringify(planState), planState.plan && planState.projection === "perspective");
      const planPixels = await modelPixels(page, selector);
      check("plan-camera-changes-the-rendered-view", `before ${pixelBeforeRecord.hash}; Plan ${planPixels.hash}`, pixelBeforeRecord.hash !== planPixels.hash);
      await shot(page, viewport.name, "01-plan-view-camera-published.png", "The Plan button shows the top-down trace view");

      await page.evaluate(() => {
        window.__t7PngText = [];
        const original = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
          window.__t7PngText.push(String(text));
          return original.call(this, text, ...args);
        };
      });
      const downloadPng = async (name, expectedName, expectNote) => {
        const canvasSize = await page.locator(selector).first().evaluate(canvas => ({ width: canvas.width, height: canvas.height }));
        const pngButton = page.locator("section.live-wireframe").getByRole("button", { name: "PNG", exact: true });
        const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), pngButton.click()]);
        const exportName = `${red ? `red-${tag}` : "green"}-${viewport.name}-${name}.png`;
        const exportPath = join(packageDir, "exports", exportName);
        mkdirSync(join(packageDir, "exports"), { recursive: true });
        await download.saveAs(exportPath);
        const bytes = readFileSync(exportPath);
        const dimensions = { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
        const footerText = ascii((await page.evaluate(() => window.__t7PngText.join(" "))).replace(/\s+/g, " "));
        const isPng = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a";
        check(`${name}-download-is-a-png`, `${download.suggestedFilename()} ${bytes.subarray(0, 8).toString("hex")}`, isPng && download.suggestedFilename().endsWith(expectedName));
        check(`${name}-note-matches-the-current-record`, footerText, expectNote ? footerText.includes(annotation) : !footerText.includes(annotation));
        check(`${name}-png-dimensions-match-note-applicability`, `${dimensions.width}x${dimensions.height}; canvas ${canvasSize.width}x${canvasSize.height}`,
          dimensions.width === canvasSize.width && (expectNote ? dimensions.height > canvasSize.height : dimensions.height === canvasSize.height));
        evidence.exports.push({ viewport: viewport.name, path: `exports/${exportName}`, sha256: sha(bytes), dimensions, canvasSize,
          footerText, expectedNote: expectNote });
        return { path: exportPath, suggestedFilename: download.suggestedFilename(), footerText };
      };

      const mismatchedExport = await downloadPng("plan-before-rerecord", "source-model.png", false);
      await shot(page, viewport.name, "02-plan-view-after-mismatched-note-export.png", "The old isometric note is not attached to the changed Plan camera");
      if (red && redReason) continue;

      await page.getByRole("button", { name: "Renders", exact: true }).click();
      await page.waitForTimeout(900);
      await page.getByLabel("Snapshot note").fill(annotation);
      await page.getByRole("button", { name: "Record camera", exact: true }).click();
      await page.waitForTimeout(400);
      const planRecord = await page.evaluate(async () => {
        const { latestModelView, recordedModelView } = await import("/src/studio/modelViewSnapshot.ts");
        return { latestPlan: latestModelView()?.view.plan === true, latestProjection: latestModelView()?.camera.projection ?? null,
          recordedPlan: recordedModelView()?.view.plan === true, recordedProjection: recordedModelView()?.camera.projection ?? null,
          annotation: recordedModelView()?.annotation ?? null };
      });
      check("record-camera-saves-the-plan-camera-and-note", JSON.stringify(planRecord), planRecord.latestPlan && planRecord.recordedPlan &&
        planRecord.latestProjection === "perspective" && planRecord.recordedProjection === "perspective" && planRecord.annotation === annotation);
      const planCard = (await page.locator("section", { hasText: "Model camera snapshot" }).first().innerText()).replace(/\s+/g, " ");
      check("renders-card-identifies-the-recorded-plan-camera", planCard, planCard.includes("Recorded perspective") && planCard.includes(annotation));
      await page.getByRole("button", { name: "Restore camera in Model" }).click();
      await page.locator(selector).first().waitFor({ timeout: 90000 });
      await scrollCanvasIntoView(page, selector);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const matching = await page.evaluate(async () => {
        const { latestModelView, recordedViewForExport, recordedModelView } = await import("/src/studio/modelViewSnapshot.ts");
        return latestModelView()?.view.plan === true && recordedViewForExport() === recordedModelView();
      });
      check("restored-plan-camera-matches-its-record", String(matching), matching);
      await page.evaluate(() => { window.__t7PngText = []; });
      const matchingExport = await downloadPng("plan-after-rerecord", "recorded-view.png", true);
      await shot(page, viewport.name, "03-plan-view-after-matching-note-export.png", "The Plan camera and its recorded note match again");
      if (errors.length) throw Error(`${viewport.name}: browser errors: ${errors.slice(0, 3).map(ascii).join(" | ")}`);
      run.outputs = { mismatchedExport: { file: mismatchedExport.suggestedFilename, note: mismatchedExport.footerText.includes(annotation) },
        matchingExport: { file: matchingExport.suggestedFilename, note: matchingExport.footerText.includes(annotation) } };
    } finally {
      evidence.browserErrors.push(...errors.map(error => `${viewport.name}: ${ascii(error)}`));
      await context.close();
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
const expectedRed = red && !failure && redReason;
if (expectedRed) failure = Error(redReason);
evidence.expectation = red ? (expectedRed ? "expected-red" : "unexpected") : "green";
if (red) evidence.expectedRedReason = redReason;
const safeFailure = failure ? Error(ascii(failure.message)) : null;
finish(asciiTree(evidence), resultPath, safeFailure);
if (red) {
  if (expectedRed) { console.log(`R-07 Plan-view red run failed as expected at both viewports: ${redReason}`); process.exitCode = 0; }
  else { console.error(failure ? `R-07 red run hit an unexpected error: ${ascii(failure.message)}` : "R-07 Plan-view red run passed; the expected defect is absent"); process.exitCode = 1; }
} else if (failure) {
  console.error(ascii(failure.message)); process.exitCode = 1;
} else {
  console.log(`R-07 Plan-view PASS: ${evidence.runs.length} viewport walks, ${evidence.runs.reduce((total, run) => total + run.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
}
