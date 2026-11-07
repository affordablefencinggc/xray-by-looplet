import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { chromium } from "playwright";
import { boot, modelPixels, openDesignWorkspace, openPlanTrace, openRuffles, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const baseUrl = process.argv.find((value) => value.startsWith("http")) ?? "http://127.0.0.1:8214/";
const red = process.argv.includes("--expect-red");
const model = process.argv.find((value) => value.startsWith("--model="))?.slice(8) ?? "plan";
assert.ok(["plan", "reconstruction", "design"].includes(model), "use --model=plan|reconstruction|design");
assert.ok(!red || model === "plan", "expected-red is the plan viewer's missing-control regression simulation");
const requestedViewport = process.argv.find((value) => value.startsWith("--viewport="))?.slice(11);
const selectedViewports = requestedViewport ? viewports.filter((viewport) => viewport.name.startsWith(requestedViewport)) : viewports;
const canvasSelector = { plan: "section.live-wireframe canvas", reconstruction: ".building-canvas canvas", design: 'canvas[aria-label="Live architectural 3D model"]' }[model];
const outputDir = join(packageDir, red ? "runs-red" : "runs");
mkdirSync(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
let expectedRedObserved = 0;

async function openModel(page) {
  if (model === "plan") return openPlanTrace(page, repoRoot);
  if (model === "reconstruction") return openRuffles(page, repoRoot);
  return openDesignWorkspace(page);
}

async function metrics(page) {
  const state = await page.locator(canvasSelector).first().evaluate((canvas) => ({
    capCount: Number(canvas.dataset.sectionCapCount ?? 0),
    ids: JSON.parse(canvas.dataset.visibleObjectIds ?? "[]"),
    wireframe: canvas.dataset.wireframe,
  }));
  return { ...state, pixels: await modelPixels(page, canvasSelector) };
}

async function metricsUntilPixelHash(page, expectedHash) {
  let observed;
  for (let attempt = 0; attempt < 16; attempt++) {
    observed = await metrics(page);
    if (observed.capCount > 0 && observed.pixels.hash === expectedHash) return observed;
    await page.waitForTimeout(180);
  }
  return observed;
}

async function openSectionControls(page) {
  const controls = page.locator('[data-testid="model-sections"]');
  await controls.scrollIntoViewIfNeeded();
  if (!(await controls.evaluate((element) => element.open))) await controls.locator("summary").click();
  await page.getByLabel("Enable six-face section box", { exact: true }).check();
  const xRange = page.locator('input[type="range"][aria-label^="Drag X min section face in "]');
  if (process.argv.includes("--diagnostic")) console.log("section control diagnostic", JSON.stringify(await controls.evaluate((element) => ({ open: element.open, text: element.innerText, inputs: [...element.querySelectorAll("input")].map((input) => ({ type: input.type, aria: input.getAttribute("aria-label"), disabled: input.disabled, visible: input.getClientRects().length > 0, value: input.value })) }))));
  await xRange.waitFor({ state: "visible", timeout: 5000 });
  return { controls, xRange };
}

async function moveRangeWithPointer(page, input, fraction) {
  await input.scrollIntoViewIfNeeded();
  const box = await input.boundingBox();
  assert.ok(box, "the section face drag handle is visible");
  const current = await input.evaluate((element) => ({ min: Number(element.min), max: Number(element.max), value: Number(element.value) }));
  const thumbInset = Math.min(10, box.width / 8);
  const startX = box.x + thumbInset + ((current.value - current.min) / (current.max - current.min)) * (box.width - thumbInset * 2);
  const targetX = box.x + thumbInset + fraction * (box.width - thumbInset * 2);
  const y = box.y + box.height / 2;
  await page.mouse.move(startX, y);
  await page.mouse.down();
  await page.mouse.move(targetX, y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(350);
}

async function goRenders(page) {
  await page.getByRole("button", { name: "Renders", exact: true }).click();
  await page.getByRole("button", { name: "Record camera", exact: true }).waitFor({ timeout: 30000 });
}

async function restoreRecordedView(page) {
  await page.getByRole("button", { name: "Restore camera in Model", exact: true }).click();
  await page.locator(canvasSelector).first().waitFor({ timeout: 90000 });
  await page.waitForFunction((selector) => Number(document.querySelector(selector)?.dataset.sectionCapCount ?? 0) > 0, canvasSelector, { timeout: 30000 });
}

try {
  for (const viewport of selectedViewports) {
    const errors = [];
    const { context, page } = await boot(browser, viewport, baseUrl, errors);
    try {
      await openModel(page);
      const baseline = await metrics(page);
      assert.ok(baseline.ids.length > 1, `${model} produced stable model identities`);
      assert.equal(await page.locator('[data-testid="model-sections"]').count(), 1, "the plan-trace viewer exposes section controls");
      if (red) {
        await page.addStyleTag({ content: '[data-testid="model-sections"] { display: none !important; }' });
        const visible = await page.locator('[data-testid="model-sections"]').evaluate((element) => element.getClientRects().length > 0);
        let assertionFailed = false;
        try { assert.equal(visible, true, "section controls must be visible"); } catch { assertionFailed = true; }
        assert.equal(assertionFailed, true, "the browser-visible regression simulation fails the section-control assertion");
        await page.screenshot({ path: join(outputDir, `${model}-section-controls-missing-${viewport.name}.png`) });
        expectedRedObserved++;
        console.log(`${viewport.name} expected-red: section control visibility assertion failed as expected; visible=${visible}.`);
        continue;
      }

      if (model === "plan") await page.getByRole("button", { name: "Solid", exact: true }).click();
      const solidBaseline = await metrics(page);
      await page.locator(canvasSelector).first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(outputDir, `${model}-uncut-solid-model-${viewport.name}.png`) });
      const { controls, xRange } = await openSectionControls(page);
      const rangeBounds = await xRange.evaluate((input) => ({ min: Number(input.min), max: Number(input.max), value: Number(input.value) }));
      await xRange.focus();
      await page.keyboard.press("ArrowRight");
      const keyboardValue = await xRange.inputValue();
      assert.notEqual(Number(keyboardValue), rangeBounds.value, "keyboard arrow changes a focused drag handle");
      await moveRangeWithPointer(page, xRange, 0.50);
      const pointerValue = Number(await xRange.inputValue());
      assert.ok(pointerValue > rangeBounds.min + (rangeBounds.max - rangeBounds.min) * 0.25, "the real pointer drag moves the X minimum far enough to cut a substantial part of the model");

      const yMin = page.locator('input[type="number"][aria-label^="Section box Y minimum face in "]');
      const yBounds = await yMin.evaluate((input) => ({ min: Number(input.min), max: Number(input.max), value: Number(input.value) }));
      const numericValue = yBounds.min + (yBounds.max - yBounds.min) * 0.04;
      await yMin.fill(numericValue.toFixed(5));
      await yMin.press("Enter");
      assert.ok(Math.abs(Number(await yMin.inputValue()) - numericValue) < 0.001, "numeric face entry accepts the displayed project units");

      await page.getByLabel("Enable single section plane", { exact: true }).check();
      await page.getByLabel("Section plane axis", { exact: true }).selectOption("z");
      await page.getByLabel("Section plane kept side", { exact: true }).selectOption("positive");
      const zMin = Number(await page.locator('input[type="number"][aria-label^="Section box Z minimum face in "]').inputValue());
      const zMax = Number(await page.locator('input[type="number"][aria-label^="Section box Z maximum face in "]').inputValue());
      const planeOffset = page.locator('input[type="number"][aria-label^="Section plane position in "]');
      await planeOffset.fill(((zMin + zMax) / 2).toFixed(5));
      await planeOffset.press("Enter");
      const beforeCut = await metrics(page);
      assert.ok(beforeCut.capCount > 0, `closed mesh cuts receive cap geometry (${beforeCut.capCount} surfaces)`);
      assert.notEqual(beforeCut.pixels.hash, solidBaseline.pixels.hash, "the clipped model changes rendered pixels");
      assert.deepEqual(beforeCut.ids, baseline.ids, "sectioning clips geometry without changing the source identity set");
      await page.screenshot({ path: join(outputDir, `${model}-section-controls-set-${viewport.name}.png`) });
      await page.locator(canvasSelector).first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(outputDir, `${model}-section-cut-and-caps-${viewport.name}.png`) });

      if (model === "design") {
        const { projectId, revision: beforeRevision } = await page.locator(canvasSelector).first().evaluate((canvas) => ({ projectId: canvas.dataset.projectId, revision: canvas.dataset.projectRevision }));
        const sectionStore = await page.evaluate(({ projectId, revision }) => Object.entries(localStorage).filter(([key]) => key === `xray.model-section/v1:${encodeURIComponent(projectId)}:${revision}`), { projectId, revision: Number(beforeRevision) });
        assert.equal(sectionStore.length, 1, "the authored section is stored under the project and revision identity");
        assert.ok(sectionStore[0][1].includes('"box":{"enabled":true') && sectionStore[0][1].includes('"plane":{"enabled":true'), "the authored project section storage includes both cuts");
        await page.getByRole("button", { name: "Drawings", exact: true }).click();
        await page.getByRole("button", { name: "Design", exact: true }).click();
        await page.getByRole("button", { name: "Architectural workspace", exact: true }).click();
        await page.locator(canvasSelector).first().waitFor({ timeout: 90000 });
        const remounted = await metricsUntilPixelHash(page, beforeCut.pixels.hash);
        assert.equal(await page.locator(canvasSelector).first().getAttribute("data-project-revision"), String(beforeRevision), "remount stays on the authored revision that owns the saved section");
        assert.equal(await page.getByLabel("Enable six-face section box", { exact: true }).isChecked(), true, "the authored section box restores when its viewer remounts");
        assert.ok(remounted.capCount > 0 && remounted.pixels.hash === beforeCut.pixels.hash, "the remounted authored model shows the stored cut and caps");
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
        await page.getByRole("button", { name: "Design", exact: true }).click();
        await page.getByRole("button", { name: "Architectural workspace", exact: true }).click();
        await page.locator(canvasSelector).first().waitFor({ timeout: 90000 });
        const afterReload = await metricsUntilPixelHash(page, beforeCut.pixels.hash);
        assert.equal(await page.locator(canvasSelector).first().getAttribute("data-project-revision"), String(beforeRevision), "reload restores the same authored revision");
        assert.equal(await page.getByLabel("Enable six-face section box", { exact: true }).isChecked(), true, "the authored section survives a reload");
        assert.equal(await page.getByLabel("Enable single section plane", { exact: true }).isChecked(), true, "the authored plane survives a reload");
        assert.ok(afterReload.capCount > 0 && afterReload.pixels.hash === beforeCut.pixels.hash, "the reloaded authored model shows the stored cut and caps");
      } else {
        await goRenders(page);
        await page.getByRole("button", { name: "Record camera", exact: true }).click();
        const records = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith("xray:model-view-record")));
        assert.equal(records.length, 1, "one saved view is bound to this model source");
        assert.ok(records[0][1].includes('"schema":"xray.model-view/v5"') && records[0][1].includes('"box":{"enabled":true') && records[0][1].includes('"plane":{"enabled":true'), "the v5 camera record includes both section controls");
        await page.getByRole("button", { name: "Adjust Model camera", exact: true }).click();
        if (model === "reconstruction") await page.getByRole("button", { name: /Prepared reconstruction/ }).click().catch(() => {});
        await page.locator(canvasSelector).first().waitFor({ timeout: 90000 });
        if (model === "reconstruction") await openSectionControls(page);
        const restoredBox = page.getByLabel("Enable six-face section box", { exact: true });
        const restoredPlane = page.getByLabel("Enable single section plane", { exact: true });
        await restoredBox.uncheck(); await restoredPlane.uncheck();
        await page.waitForFunction((selector) => Number(document.querySelector(selector)?.dataset.sectionCapCount ?? 0) === 0, canvasSelector, { timeout: 30000 });
        await goRenders(page);
        await restoreRecordedView(page);
        assert.equal(await page.getByLabel("Enable six-face section box", { exact: true }).isChecked(), true, "Restore camera reapplies the section box");
        assert.equal(await page.getByLabel("Enable single section plane", { exact: true }).isChecked(), true, "Restore camera reapplies the single plane");
        const restored = await metricsUntilPixelHash(page, beforeCut.pixels.hash);
        assert.ok(restored.capCount > 0 && restored.pixels.hash === beforeCut.pixels.hash, "restored geometry and pixels match the saved section view");
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
        await page.getByRole("button", { name: "Visualise", exact: true }).click();
        await goRenders(page);
        await restoreRecordedView(page);
        assert.equal(await page.getByLabel("Enable six-face section box", { exact: true }).isChecked(), true, "the saved section survives a reload");
        assert.equal(await page.getByLabel("Enable single section plane", { exact: true }).isChecked(), true, "the saved plane survives a reload");
        const afterReload = await metricsUntilPixelHash(page, beforeCut.pixels.hash);
        assert.ok(afterReload.capCount > 0 && afterReload.pixels.hash === beforeCut.pixels.hash, "the reloaded model shows the saved cut and caps");
      }
      await page.locator(canvasSelector).first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(outputDir, `${model}-section-view-restored-after-reload-${viewport.name}.png`) });
      console.log(`${viewport.name} green ${model}: ${baseline.ids.length} source identities, numeric and pointer section edits, keyboard range operation, ${beforeCut.capCount} caps, section restored after ${model === "design" ? "viewer remount and reload" : "saved-view navigation and reload"}.`);
      assert.deepEqual(errors, [], `${viewport.name} has no browser errors`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
if (red) assert.equal(expectedRedObserved, selectedViewports.length, "expected-red reproduced missing section controls at both viewport sizes");
console.log(`R03 ${red ? "expected-red" : "green"} ${model} passed at ${selectedViewports.map((viewport) => viewport.name).join(" and ")}.`);
