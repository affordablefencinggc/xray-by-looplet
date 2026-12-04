// R-09 re-proof copy (w-services, 2026-10-29) of proof/growth/2026-10-28-review-measure/browser/r09-measurement.mjs (codex-b).
// Changes: the plan is ../fixture/Synthetic-Dimensioned-Plan.pdf, the same synthetic 1:100 plan that also prints its two overall dimensions
// (22578 above the walls, 15522 to their left). The run now also requires the accuracy line to name the scale's agreement with those printed
// figures ("Matched printed dimensions: width 22578 mm on sheet vs ... mm in model (... mm difference); depth 15522 mm ..."), and records the
// engine's dimension check from the trace response. Default URL 127.0.0.1:8131. Everything else is unchanged.
// R-09 browser proof: measure two visible mesh points from an engine-scaled synthetic plan.
// The expected-red run marks only the trace calibration unverified in the local API response;
// the visible model must then refuse the distance rather than inventing a scale.
//   node r09-measurement.mjs <base url> [--expect-red]
import assert from "node:assert/strict";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { PerspectiveCamera, Vector3 } from "three";
import {
  boot, clean, finish, makeEvidence, openDrawing, repoRootOf, scrollCanvasIntoView, shotWriter, viewports,
} from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url);
const packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8131/";
const red = process.argv.includes("--expect-red");
const resultPath = join(packageDir, red ? "r09-browser-red.json" : "r09-browser-green.json");
const fixture = "proof/growth/2026-10-29-review3d-R-09/fixture/Synthetic-Dimensioned-Plan.pdf";
// The same steps as walk-lib's openPlanTrace, with this package's dimensioned fixture.
async function openPlanTrace(page, root) {
  await openDrawing(page, "Synthetic-Dimensioned-Plan.pdf", "application/pdf", readFileSync(join(root, fixture)), 3500);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
  await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
  await page.waitForSelector("section.live-wireframe canvas", { timeout: 60000 }); await page.waitForTimeout(1800);
  return "section.live-wireframe canvas";
}
const evidence = makeEvidence({
  schema: "xray.r09-model-measurement/v1", baseUrl, mode: red ? "expected-red" : "green", repoRoot,
  sourcePaths: ["src/studio/modelMeasurement.ts", "src/studio/modelMeasurement.test.ts", "src/studio/SourceModelViewer.tsx", "src/studio/SourceBuildingViewer.tsx", "src/studio/LiveWireframeViewer.tsx"],
  fixtures: { syntheticPlan: fixture },
});
const shot = shotWriter({ packageDir, evidence, red });
const scaleNeeded = "Set and verify the scale in Takeoff (Measure, Pick two points, Lock scale) to see the traced building. Nothing is guessed.";

function boundsFor(part) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let offset = 0; offset < part.positions.length; offset += 3) {
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], part.positions[offset + axis]);
      max[axis] = Math.max(max[axis], part.positions[offset + axis]);
    }
  }
  return { min, max, size: min.map((value, axis) => max[axis] - value) };
}

function projectPlanPoint(scene, rawPoint, canvasBox) {
  const modelBounds = {
    min: [scene.bounds.min[0], -scene.bounds.max[2], scene.bounds.min[1]],
    max: [scene.bounds.max[0], -scene.bounds.min[2], scene.bounds.max[1]],
  };
  const center = new Vector3(
    (modelBounds.min[0] + modelBounds.max[0]) / 2,
    (modelBounds.min[2] + modelBounds.max[2]) / 2,
    -(modelBounds.min[1] + modelBounds.max[1]) / 2,
  );
  const extent = Math.max(
    modelBounds.max[0] - modelBounds.min[0], modelBounds.max[1] - modelBounds.min[1],
    modelBounds.max[2] - modelBounds.min[2], 1,
  );
  const camera = new PerspectiveCamera(42, canvasBox.width / canvasBox.height, 0.001, 1e14);
  camera.up.set(0, 0, -1);
  camera.position.set(center.x, center.y + extent * 2.8, center.z);
  camera.lookAt(center);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const projected = new Vector3(rawPoint[0], rawPoint[1], rawPoint[2]).project(camera);
  return { x: canvasBox.x + ((projected.x + 1) * canvasBox.width) / 2, y: canvasBox.y + ((1 - projected.y) * canvasBox.height) / 2 };
}

function step(run, id, text, pass = true) {
  run.steps.push({ id, pass, text: clean(text) });
  if (!pass && !red) throw Error(`${run.name}: ${id}: ${text}`);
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
    let traceScene = null;
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    if (red) {
      await page.route("**/api/plan-trace", async (route) => {
        const response = await route.fetch();
        const body = await response.json();
        const calibration = body?.scene?.summary?.calibration;
        traceScale = calibration ? { ...calibration } : null;
        traceScene = body?.scene ?? null;
        if (calibration) body.scene.summary.calibration = { ...calibration, verified: false };
        await route.fulfill({ response, body: JSON.stringify(body) });
      });
    } else {
      page.on("response", async (response) => {
        if (new URL(response.url()).pathname !== "/api/plan-trace") return;
        try {
          const body = await response.json();
          traceScale = body?.scene?.summary?.calibration ?? null;
          traceScene = body?.scene ?? null;
        } catch {}
      });
    }

    const canvas = await openPlanTrace(page, repoRoot);
    await page.getByRole("button", { name: "Solid", exact: true }).click();
    const planToggle = page.getByRole("button", { name: "Plan", exact: true });
    await planToggle.click();
    // R-04 replaced the trace-kind toolbar with the shared identity facets.
    // Use that visible control so the R-09 model proof stays on the current UI.
    const roofToggle = page.locator('[data-testid="model-visibility"] [data-visibility-facet="kind:roof"]');
    await page.locator('[data-testid="model-visibility-details"] > summary').click();
    await roofToggle.waitFor({ state: "visible", timeout: 30000 });
    await roofToggle.click();
    await page.waitForTimeout(700);
    await scrollCanvasIntoView(page, canvas);
    await shot(page, vp.name, "00-solid-synthetic-model.png", "The synthetic model in plan view with the estimated roof hidden and wall tops visible");
    const start = page.getByTestId("model-measurement-start");
    await start.waitFor({ state: "visible", timeout: 30000 });
    run.traceScale = traceScale;
    step(run, "synthetic-trace-has-verified-scale", JSON.stringify(traceScale), Boolean(traceScale?.verified && traceScale?.source === "xray-engine"));
    run.viewState = { planPressed: await planToggle.getAttribute("aria-pressed"), roofVisible: await roofToggle.getAttribute("aria-pressed") };
    step(run, "plan-view-and-hidden-roof-are-active", JSON.stringify(run.viewState), run.viewState.planPressed === "true" && run.viewState.roofVisible === "false");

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
      await shot(page, vp.name, "01-measurement-refused-without-scale.png", "Expected-red: model remains visible but distance measurement refuses an unverified scale");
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
    assert.ok(traceScene, "the synthetic trace response was captured for the known wall check");
    const fullWallM = 440 * traceScale.mmPerPt / 1000;
    const walls = traceScene.objects.filter((part) => part.category === "wall").map((part) => ({ part, bounds: boundsFor(part) }));
    run.wallCandidates = walls.map(({ part, bounds }) => ({ id: part.id, label: part.label, sourceRefs: part.sourceRefs, bounds }));
    const target = walls.sort((a, b) => Math.abs(a.bounds.size[2] - fullWallM) - Math.abs(b.bounds.size[2] - fullWallM))[0];
    assert.ok(target && Math.abs(target.bounds.size[2] - fullWallM) <= 0.000005, "a traced 440-point exterior wall matches the synthetic generator's known dimension within source vertex rounding");
    const insetM = 0.3;
    const rawA = [target.bounds.min[0] + target.bounds.size[0] / 2, target.bounds.max[1] - 0.05, target.bounds.min[2] + insetM];
    const rawB = [target.bounds.min[0] + target.bounds.size[0] / 2, target.bounds.max[1] - 0.05, target.bounds.max[2] - insetM];
    const expectedM = Math.abs(rawB[2] - rawA[2]);
    const box = await page.locator(canvas).boundingBox();
    const pointA = projectPlanPoint(traceScene, rawA, box);
    const pointB = projectPlanPoint(traceScene, rawB, box);
    run.knownWall = { id: target.part.id, label: target.part.label, sourceRefs: target.part.sourceRefs, rawBounds: target.bounds, fullWallMetres: target.bounds.size[2], measuredSegmentEndInsetMm: insetM * 1000, expectedMetres: expectedM, projectedClicks: [pointA, pointB] };
    await page.mouse.click(pointA.x, pointA.y);
    await status.waitFor({ state: "visible", timeout: 10000 });
    const firstStatus = clean(await status.innerText());
    step(run, "first-pointer-pick-is-on-known-exterior-wall", `${JSON.stringify(pointA)} | ${firstStatus}`, firstStatus.startsWith("First point picked on wall at "));
    await page.mouse.click(pointB.x, pointB.y);
    const result = page.getByTestId("model-measurement-result");
    await result.waitFor({ state: "visible", timeout: 10000 });
    step(run, "second-pointer-pick-is-on-opposite-end-of-known-wall", JSON.stringify(pointB), await result.isVisible());
    const resultText = clean((await result.innerText()).replace(/\s+/g, " "));
    const accuracy = clean((await page.getByTestId("model-measurement-accuracy").innerText()).replace(/\s+/g, " "));
    run.result = { text: resultText, accuracy };
    const distanceMatch = resultText.match(/Distance\s*\|\s*([0-9]+\.[0-9]+)\s*m/);
    const measuredM = distanceMatch ? Number(distanceMatch[1]) : NaN;
    const readPoint = (label) => {
      const match = resultText.match(new RegExp(`Point ${label} \\| X/Y/Z (-?[0-9]+\\.[0-9]+), (-?[0-9]+\\.[0-9]+), (-?[0-9]+\\.[0-9]+) m`));
      return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
    };
    const pointAValues = readPoint("A"), pointBValues = readPoint("B");
    const coordinateDistanceM = pointAValues && pointBValues
      ? Math.hypot(pointBValues[0] - pointAValues[0], pointBValues[1] - pointAValues[1], pointBValues[2] - pointAValues[2])
      : NaN;
    const precisionMatch = accuracy.match(/bound \?([0-9.]+) mm/);
    const precisionMm = precisionMatch ? Number(precisionMatch[1]) : NaN;
    run.knownWall.measuredMetres = measuredM;
    run.knownWall.coordinateDistanceMetres = coordinateDistanceM;
    run.knownWall.differenceFromSelectedCoordinatesMm = Math.abs(measuredM - coordinateDistanceM) * 1000;
    run.knownWall.differenceFromNominalInsetSegmentMm = Math.abs(coordinateDistanceM - expectedM) * 1000;
    run.knownWall.selectedPoints = { a: pointAValues, b: pointBValues };
    run.knownWall.precisionMm = precisionMm;
    run.knownWall.fullWallDifferenceFromScaleMm = Math.abs(run.knownWall.fullWallMetres - fullWallM) * 1000;
    const inWall = (point) => Boolean(point && point[0] >= target.bounds.min[0] && point[0] <= target.bounds.max[0] &&
      -point[1] >= target.bounds.min[2] && -point[1] <= target.bounds.max[2] && point[2] >= target.bounds.min[1] && point[2] <= target.bounds.max[1]);
    step(run, "both-picked-coordinates-fall-on-the-known-440-point-wall", JSON.stringify(run.knownWall.selectedPoints), inWall(pointAValues) && inWall(pointBValues));
    step(run, "traced-440-point-wall-matches-the-scale-within-mesh-bound", `Scale-derived full wall ${fullWallM.toFixed(9)} m; traced full wall ${run.knownWall.fullWallMetres} m; difference ${run.knownWall.fullWallDifferenceFromScaleMm} mm; mesh bound ${precisionMm} mm.`, Number.isFinite(precisionMm) && run.knownWall.fullWallDifferenceFromScaleMm <= precisionMm);
    step(run, "distance-matches-the-picked-coordinate-delta-within-mesh-bound", `Reported ${measuredM} m; coordinate delta ${coordinateDistanceM} m; difference ${run.knownWall.differenceFromSelectedCoordinatesMm} mm; mesh bound ${precisionMm} mm.`, Number.isFinite(measuredM) && Number.isFinite(coordinateDistanceM) && Number.isFinite(precisionMm) && run.knownWall.differenceFromSelectedCoordinatesMm <= precisionMm);
    step(run, "distance-is-reported-in-project-units", resultText, Number.isFinite(measuredM) && measuredM > 0);
    run.dimensionCheck = traceScene?.summary?.dimensionCheck ?? null;
    step(run, "engine-checked-the-printed-overall-dimensions", JSON.stringify(run.dimensionCheck),
      Boolean(run.dimensionCheck?.agree?.some((item) => item.axis === "width" && item.sheetMm === 22578) && run.dimensionCheck?.agree?.some((item) => item.axis === "depth" && item.sheetMm === 15522)));
    const matched = accuracy.match(/Matched printed dimensions: width 22578 mm on sheet vs ([0-9]+) mm in model \(([0-9]+) mm difference\); depth 15522 mm on sheet vs ([0-9]+) mm in model \(([0-9]+) mm difference\)/);
    run.printedDimensionAgreement = matched ? { widthModelMm: Number(matched[1]), widthDifferenceMm: Number(matched[2]), depthModelMm: Number(matched[3]), depthDifferenceMm: Number(matched[4]) } : null;
    step(run, "accuracy-names-mesh-bound-and-agreement-with-the-sheets-printed-dimensions", accuracy,
      accuracy.includes("Float32 mesh rounding bound") && accuracy.includes("engine-verified printed scale") && accuracy.includes("not included in the mesh bound") &&
      Boolean(matched) && run.printedDimensionAgreement.widthDifferenceMm <= 1 && run.printedDimensionAgreement.depthDifferenceMm <= 1);
    await result.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "01-measured-distance-and-accuracy.png", "Green: two pointer picks on the known 440-point wall report coordinates, source scale and mesh precision");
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
