// R-09 browser proof: measure two visible mesh points from an engine-scaled synthetic plan.
// The expected-red run marks only the trace calibration unverified in the local API response;
// the visible model must then refuse the distance rather than inventing a scale.
//   node r09-measurement.mjs <base url> [--expect-red]
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import {
  boot, clean, finish, makeEvidence, modelPixels, openPlanTrace, repoRootOf, scrollCanvasIntoView, shotWriter, viewports,
} from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url);
const packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8213/";
const red = process.argv.includes("--expect-red");
const resultPath = join(packageDir, red ? "r09-browser-red.json" : "r09-browser-green.json");
const fixture = "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf";
const evidence = makeEvidence({
  schema: "xray.r09-model-measurement/v1", baseUrl, mode: red ? "expected-red" : "green", repoRoot,
  sourcePaths: ["src/studio/modelMeasurement.ts", "src/studio/modelMeasurement.test.ts", "src/studio/SourceModelViewer.tsx", "src/studio/SourceBuildingViewer.tsx", "src/studio/LiveWireframeViewer.tsx"],
  fixtures: { syntheticPlan: fixture },
});
const shot = shotWriter({ packageDir, evidence, red });
const scaleNeeded = "Set and verify the scale in Takeoff (Measure, Pick two points, Lock scale) to see the traced building. Nothing is guessed.";

function step(run, id, text, pass = true) {
  run.steps.push({ id, pass, text: clean(text) });
  if (!pass && !red) throw Error(`${run.name}: ${id}: ${text}`);
}

async function surfacePoint(page, canvas, status, { first, avoid = null }) {
  const box = await page.locator(canvas).boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, "the 3D canvas has visible dimensions");
  const pixels = await modelPixels(page, canvas);
  const region = pixels?.box;
  const cssWidth = pixels?.css.w ?? box.width, cssHeight = pixels?.css.h ?? box.height;
  const mapPixel = (x, y) => ({ x: box.x + x / (pixels?.w ?? cssWidth) * box.width, y: box.y + y / (pixels?.h ?? cssHeight) * box.height });
  const cx = region?.cx ?? (pixels?.w ?? cssWidth) / 2, cy = region?.cy ?? (pixels?.h ?? cssHeight) / 2;
  const rx = Math.max(region?.bw ? region.bw * 0.48 : (pixels?.w ?? cssWidth) * 0.38, 18);
  const ry = Math.max(region?.bh ? region.bh * 0.48 : (pixels?.h ?? cssHeight) * 0.38, 18);
  const candidates = [];
  for (const y of [0, -0.8, 0.8, -0.55, 0.55, -0.3, 0.3, -0.12, 0.12]) {
    for (const x of [0, -0.8, 0.8, -0.55, 0.55, -0.3, 0.3, -0.12, 0.12]) candidates.push(mapPixel(cx + rx * x, cy + ry * y));
  }
  if (avoid) candidates.sort((a, b) => Math.hypot(b.x - avoid.x, b.y - avoid.y) - Math.hypot(a.x - avoid.x, a.y - avoid.y));
  let pickedAt = null;
  for (const point of candidates) {
    if (avoid && Math.hypot(point.x - avoid.x, point.y - avoid.y) < 60) continue;
    await page.mouse.click(point.x, point.y);
    await page.waitForTimeout(120);
    const text = await status.innerText().catch(() => "");
    if (first ? text.startsWith("First point picked on ") : await page.getByTestId("model-measurement-result").isVisible().catch(() => false)) {
      pickedAt = point;
      break;
    }
  }
  return pickedAt;
}

let browser = null;
let failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [];
    const run = { name: vp.name, viewport: vp, model: "Synthetic 1:100 printed-scale plan", steps: [] };
    evidence.runs.push(run);
    let traceScale = null;
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    if (red) {
      await page.route("**/api/plan-trace", async (route) => {
        const response = await route.fetch();
        const body = await response.json();
        const calibration = body?.scene?.summary?.calibration;
        traceScale = calibration ? { ...calibration } : null;
        if (calibration) body.scene.summary.calibration = { ...calibration, verified: false };
        await route.fulfill({ response, body: JSON.stringify(body) });
      });
    } else {
      page.on("response", async (response) => {
        if (new URL(response.url()).pathname !== "/api/plan-trace") return;
        try { traceScale = (await response.json())?.scene?.summary?.calibration ?? null; } catch {}
      });
    }

    const canvas = await openPlanTrace(page, repoRoot);
    await page.getByRole("button", { name: "Solid", exact: true }).click();
    await page.waitForTimeout(700);
    await scrollCanvasIntoView(page, canvas);
    await shot(page, vp.name, "00-solid-synthetic-model.png", "The synthetic 1:100 plan model in solid display before measurement");
    const start = page.getByTestId("model-measurement-start");
    await start.waitFor({ state: "visible", timeout: 30000 });
    run.traceScale = traceScale;
    step(run, "synthetic-trace-has-verified-scale", JSON.stringify(traceScale), Boolean(traceScale?.verified && traceScale?.source === "xray-engine"));

    if (red) {
      await start.focus();
      await page.keyboard.press("Enter");
      const status = page.getByTestId("model-measurement-status");
      await status.waitFor({ state: "visible", timeout: 10000 });
      const actual = clean(await status.innerText());
      const resultVisible = await page.getByTestId("model-measurement-result").isVisible().catch(() => false);
      run.expectedRed = { injectedFault: "Marked the otherwise valid plan scale unverified while preserving the rendered trace model", status: actual, resultVisible };
      step(run, "distance-result-available-without-scale", `Expected a calibrated distance, but the UI refused it: ${actual}`, resultVisible);
      await status.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
      await page.waitForTimeout(250);
      await shot(page, vp.name, "01-measurement-refused-without-scale.png", "Expected-red: model remains visible but distance measurement refuses missing scale");
      if (actual !== scaleNeeded || resultVisible) throw Error(`${vp.name}: expected-red did not show the exact scale refusal`);
      await context.close();
      evidence.browserErrors.push(...errors.map((error) => `${vp.name}: ${error}`));
      continue;
    }

    step(run, "measurement-start-uses-keyboard", "Focused Measure distance and pressed Enter.");
    await start.focus();
    await page.keyboard.press("Enter");
    assert.equal(await start.getAttribute("aria-pressed"), "true", "keyboard starts two-point measurement");
    const status = page.getByTestId("model-measurement-status");
    await status.waitFor({ state: "visible", timeout: 10000 });
    await scrollCanvasIntoView(page, canvas);
    const first = await surfacePoint(page, canvas, status, { first: true });
    step(run, "first-pointer-pick-hits-visible-model", JSON.stringify(first), Boolean(first));
    const second = await surfacePoint(page, canvas, status, { first: false, avoid: first });
    step(run, "second-pointer-pick-completes-distance", JSON.stringify(second), Boolean(second));
    const result = page.getByTestId("model-measurement-result");
    await result.waitFor({ state: "visible", timeout: 10000 });
    const resultText = clean((await result.innerText()).replace(/\s+/g, " "));
    const accuracy = clean((await page.getByTestId("model-measurement-accuracy").innerText()).replace(/\s+/g, " "));
    run.result = { text: resultText, accuracy };
    step(run, "distance-is-reported-in-project-units", resultText, /Distance\s*[|·]\s*(?!0\.000000)[0-9]+\.[0-9]+\s*m/.test(resultText));
    step(run, "accuracy-names-scale-and-bound-limit", accuracy,
      accuracy.includes("Float32 mesh rounding bound") && accuracy.includes("engine-verified printed scale") &&
      accuracy.includes("source-scale and plan-reading uncertainty are not quantified") && accuracy.includes("not included in the mesh bound"));
    await result.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "01-measured-distance-and-accuracy.png", "Green: two pointer picks report distance, scale source and limited mesh precision bound");
    await context.close();
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((error) => `${vp.name}: ${error}`));
  }
  if (red) {
    const redRuns = evidence.runs.filter((run) => run.steps.some((item) => item.id === "distance-result-available-without-scale" && item.pass === false));
    if (redRuns.length !== viewports.length) throw Error(`expected two browser-visible red failures, got ${redRuns.length}`);
    failure = new Error(`Expected-red confirmed at both viewports: marking the scale unverified made Measure distance refuse with the explicit Takeoff scale message.`);
  }
} catch (error) {
  failure = error;
} finally {
  await browser?.close();
}
finish(evidence, resultPath, failure);
if (red) {
  const expected = evidence.walks.length === viewports.length && evidence.walks.every((run) => run.expectedRed?.status === scaleNeeded && !run.expectedRed.resultVisible);
  console.log(expected ? `R-09 expected-red confirmed: ${evidence.walks.length} viewport failures, ${evidence.screenshots.length} captures` : `R-09 expected-red failed: ${evidence.failure ?? "missing expected refusal"}`);
  if (!expected) process.exitCode = 1;
} else if (failure) {
  console.error(clean(failure instanceof Error ? failure.message : failure));
  process.exitCode = 1;
} else {
  console.log(`R-09 PASS: ${evidence.walks.length} viewports, ${evidence.walks.reduce((sum, run) => sum + run.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
}
