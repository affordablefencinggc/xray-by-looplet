import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { chromium } from "playwright";
import { boot, openDesignWorkspace, openPlanTrace, openRuffles, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const baseUrl = process.argv.find((value) => value.startsWith("http")) ?? "http://127.0.0.1:8214/";
const model = process.argv.find((value) => value.startsWith("--model="))?.slice(8) ?? "plan";
const red = process.argv.includes("--expect-red");
const allowedModels = ["plan", "reconstruction", "design"];
assert.ok(allowedModels.includes(model), "use --model=plan|reconstruction|design");
const canvasSelector = {
  plan: "section.live-wireframe canvas",
  reconstruction: ".building-canvas canvas",
  design: 'canvas[aria-label="Live architectural 3D model"]',
}[model];
const mode = red ? "red" : "green";
const outputDir = join(packageDir, red ? "runs-red" : "runs");
mkdirSync(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
let expectedRedObserved = 0;

async function visibleIds(page) {
  return page.locator(canvasSelector).first().evaluate((canvas) => JSON.parse(canvas.dataset.visibleObjectIds ?? "[]"));
}

async function waitForIds(page, expected) {
  await page.waitForFunction(({ selector, ids }) => {
    const canvas = document.querySelector(selector);
    return canvas && JSON.stringify(JSON.parse(canvas.dataset.visibleObjectIds ?? "[]")) === JSON.stringify(ids);
  }, { selector: canvasSelector, ids: expected }, { timeout: 30000 });
}

async function goRenders(page) {
  await page.getByRole("button", { name: "Renders", exact: true }).click();
  await page.getByRole("button", { name: "Record camera", exact: true }).waitFor({ timeout: 30000 });
}

async function restoreRecordedView(page, expectedIds) {
  await page.getByRole("button", { name: "Restore camera in Model", exact: true }).click();
  await page.locator(canvasSelector).first().waitFor({ timeout: 90000 });
  await waitForIds(page, expectedIds);
}

// The parts list is a closed "Show or hide parts" row since the wave 70 first-screen change: open every visible closed one with a real click before a chip is pressed.
async function openParts(page) {
  const closed = page.locator('[data-testid="model-visibility-details"]:not([open]) > summary'), n = await closed.count();
  for (let i = 0; i < n; i++) { const summary = closed.nth(i); if (await summary.isVisible()) { await summary.scrollIntoViewIfNeeded(); await summary.click(); await page.waitForTimeout(300); } }
}

try {
  for (const viewport of viewports) {
    const errors = [];
    const { context, page } = await boot(browser, viewport, baseUrl, errors);
    try {
      if (red) {
        if (model === "plan") {
          await openPlanTrace(page, repoRoot);
          await page.addStyleTag({ content: '[data-testid="model-visibility"] { display: none !important; }' });
          const visibleControls = await page.locator('[data-testid="model-visibility"]').evaluateAll((nodes) => nodes.filter((node) => node.getClientRects().length > 0).length);
          let expectedFailure = false;
          try { assert.equal(visibleControls, 1, "visibility controls should be visible"); } catch { expectedFailure = true; }
          assert.equal(expectedFailure, true, "the browser assertion fails when the old-viewer control gap is simulated");
          await page.screenshot({ path: join(outputDir, `plan-controls-missing-${viewport.name}.png`) });
          console.log(`${viewport.name} expected-red: visibility assertion failed as expected; controls visible=${visibleControls}.`);
        } else if (model === "reconstruction") {
          await openRuffles(page, repoRoot);
          await page.locator('[data-testid="model-visibility"]').evaluate((section) => section.scrollIntoView({ block: "start", behavior: "instant" }));
          const before = await visibleIds(page);
          const button = page.locator('[data-testid="model-visibility"] button[aria-pressed="true"]').first();
          const box = await button.boundingBox();
          assert.ok(box, "a visible category control is present before the pointer-interception mutation");
          await page.addStyleTag({ content: '[data-testid="model-visibility"] button { pointer-events: none !important; }' });
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
          const after = await visibleIds(page);
          let expectedFailure = false;
          try { assert.notDeepEqual(after, before, "a pointer click should change the visible object identities"); } catch { expectedFailure = true; }
          assert.equal(expectedFailure, true, "the browser assertion fails when the filter hit target is deliberately disabled");
          await page.screenshot({ path: join(outputDir, `reconstruction-controls-unresponsive-${viewport.name}.png`) });
          console.log(`${viewport.name} expected-red: pointer-filter assertion failed as expected; visible IDs stayed at ${after.length}.`);
        } else {
          throw Error("expected-red is prepared for the plan trace and catalogued reconstruction");
        }
        expectedRedObserved++;
        continue;
      }

      if (model === "plan") {
        await openPlanTrace(page, repoRoot);
        const initial = await visibleIds(page);
        assert.ok(initial.length > 1, `plan trace has stable visible identities: ${initial.length}`);
        assert.equal(await page.locator('[data-testid="model-visibility-no-phase"]').count(), 1, "trace does not invent phase labels");
        const providedFacets = await page.locator('[data-testid="model-visibility"] button[data-visibility-facet]').evaluateAll((nodes) => nodes.map((node) => ({ key: node.getAttribute("data-visibility-facet"), label: node.textContent.trim() })));
        console.log(`${viewport.name} trace facets: ${JSON.stringify(providedFacets)}`);
        await openParts(page);
        await page.getByRole("button", { name: "Hide Roof", exact: true }).click();
        await page.waitForFunction(({ selector, before }) => JSON.parse(document.querySelector(selector).dataset.visibleObjectIds).length < before.length, { selector: canvasSelector, before: initial });
        const noRoof = await visibleIds(page);
        assert.ok(noRoof.length < initial.length && noRoof.every((id) => initial.includes(id)), "hiding roof removes only stable identities");
        assert.equal(await page.getByRole("button", { name: "Show Roof", exact: true }).getAttribute("aria-pressed"), "false");
        await openParts(page);
        await page.getByRole("button", { name: "Hide Walls", exact: true }).click();
        await page.getByRole("status", { name: "" }).filter({ hasText: "hidden: 2 kinds" }).waitFor();
        const onlyOpenings = await visibleIds(page);
        assert.ok(onlyOpenings.length > 0 && onlyOpenings.length < noRoof.length, "hiding walls leaves a smaller visible object set");
        await goRenders(page);
        const recordButton = page.getByRole("button", { name: "Record camera", exact: true });
        assert.equal(await recordButton.isDisabled(), false, `the source-matched plan camera is recordable: ${await page.locator('[data-testid="record-blocked-reason"]').innerText().catch(() => "no refusal shown")}`);
        await recordButton.click();
        const record = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith("xray:model-view-record")));
        assert.equal(record.length, 1, "one model-view record is saved for the synthetic plan");
        assert.ok(record[0][1].includes('"schema":"xray.model-view/v5"') && record[0][1].includes('"hidden":["kind:roof","kind:wall"]'), "the saved record includes the exact hidden visibility facets");
        await page.getByRole("button", { name: "Adjust Model camera", exact: true }).click();
        await page.locator(canvasSelector).first().waitFor({ timeout: 90000 });
        await openParts(page);
        await page.getByRole("button", { name: "Hide Roof", exact: true }).click();
        const changedBeforeRestore = await visibleIds(page);
        assert.ok(changedBeforeRestore.length > onlyOpenings.length && changedBeforeRestore.join("|") !== onlyOpenings.join("|"), "changed visibility before restore");
        await goRenders(page);
        await restoreRecordedView(page, onlyOpenings);
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
        await page.getByRole("button", { name: "Visualise", exact: true }).click();
        await goRenders(page);
        await restoreRecordedView(page, onlyOpenings);
        assert.equal((await visibleIds(page)).join("|"), onlyOpenings.join("|"), "after reload, the saved view restores the same stable visible IDs");
        await page.screenshot({ path: join(outputDir, `plan-saved-set-restored-${viewport.name}.png`) });
        console.log(`${viewport.name} green plan: ${initial.length} initial IDs, ${noRoof.length} after hiding roof, ${onlyOpenings.length} after hiding walls; exact set restored after reload.`);
      } else if (model === "reconstruction") {
        await openRuffles(page, repoRoot);
        await page.locator('[data-testid="model-visibility"]').evaluate((section) => section.scrollIntoView({ block: "start", behavior: "instant" }));
        const initial = await visibleIds(page);
        assert.ok(initial.length > 1, `public sample reconstruction has visible stable identities: ${initial.length}`);
        assert.equal(await page.locator('[data-testid="model-visibility-no-phase"]').count(), 1, "catalogued reconstruction reports phase tags are unavailable");
        const facet = page.locator('[data-testid="model-visibility"] button[aria-pressed="true"]').first();
        const facetKey = await facet.getAttribute("data-visibility-facet");
        const label = await facet.getAttribute("aria-label");
        assert.ok(facetKey && label?.startsWith("Hide "), "a named category facet can be hidden");
        await openParts(page);
        await facet.click();
        await page.waitForFunction(({ selector, before }) => JSON.parse(document.querySelector(selector).dataset.visibleObjectIds).length < before.length, { selector: canvasSelector, before: initial });
        const hiddenSet = await visibleIds(page);
        assert.ok(hiddenSet.length > 0 && hiddenSet.every((id) => initial.includes(id)), `facet ${facetKey} removes only existing model identities`);
        await goRenders(page);
        await page.getByRole("button", { name: "Record camera", exact: true }).click();
        const saved = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith("xray:model-view-record")));
        assert.ok(saved.length === 1 && saved[0][1].includes(facetKey), "the recorded view includes the selected category facet");
        await page.getByRole("button", { name: "Adjust Model camera", exact: true }).click();
        await page.getByRole("button", { name: /Prepared reconstruction/ }).click().catch(() => {});
        await page.locator(canvasSelector).first().waitFor({ timeout: 90000 });
        await openParts(page);
        await page.locator(`[data-visibility-facet="${facetKey}"]`).click();
        await goRenders(page);
        await restoreRecordedView(page, hiddenSet);
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
        await page.getByRole("button", { name: "Visualise", exact: true }).click();
        await goRenders(page);
        await restoreRecordedView(page, hiddenSet);
        assert.equal((await visibleIds(page)).join("|"), hiddenSet.join("|"), "after reload, reconstruction view restores the exact visible identity set");
        const layout = await page.evaluate(() => Object.fromEntries(["[data-testid='model-visibility']", ".building-stage", ".building-canvas"].map((selector) => {
          const rect = document.querySelector(selector)?.getBoundingClientRect();
          return [selector, rect ? { top: Math.round(rect.top), bottom: Math.round(rect.bottom), height: Math.round(rect.height) } : null];
        })));
        console.log(`${viewport.name} reconstruction layout before capture: ${JSON.stringify(layout)}`);
        await page.screenshot({ path: join(outputDir, `reconstruction-saved-set-restored-${viewport.name}.png`) });
        await page.locator(".building-stage").evaluate((stage) => stage.scrollIntoView({ block: "end", behavior: "instant" }));
        await page.waitForTimeout(200);
        const finalLayout = await page.evaluate(() => Object.fromEntries(["[data-testid='model-visibility']", ".building-stage", ".building-canvas"].map((selector) => {
          const rect = document.querySelector(selector)?.getBoundingClientRect();
          return [selector, rect ? { top: Math.round(rect.top), bottom: Math.round(rect.bottom), height: Math.round(rect.height) } : null];
        })));
        console.log(`${viewport.name} reconstruction layout for model capture: ${JSON.stringify(finalLayout)}`);
        await page.screenshot({ path: join(outputDir, `reconstruction-model-visible-${viewport.name}.png`) });
        console.log(`${viewport.name} green reconstruction: ${initial.length} initial IDs, ${hiddenSet.length} after ${facetKey}; exact set restored after reload.`);
      } else {
        await openDesignWorkspace(page);
        await page.locator(".alteration-panel summary").click();
        for (const [name, status, reference] of [
          ["Wall 1", "existing", "Synthetic visibility fixture S01"],
          ["Wall 2", "new", "Synthetic visibility fixture N01"],
        ]) {
          await page.getByRole("button", { name: new RegExp(name) }).click();
          await page.getByLabel("Alteration work status").selectOption(status);
          await page.locator(".alteration-panel textarea").first().fill(reference);
          await page.getByRole("button", { name: "Apply work status" }).click();
          await page.waitForTimeout(500);
        }
        const assignedRows = await page.locator(".alteration-panel tbody").innerText();
        assert.match(assignedRows, /Wall 1[\s\S]*Existing[\s\S]*Synthetic visibility fixture S01/);
        assert.match(assignedRows, /Wall 2[\s\S]*New[\s\S]*Synthetic visibility fixture N01/);
        const phase = page.locator('[data-visibility-group="phase"]');
        const phases = await phase.locator("button").evaluateAll((nodes) => nodes.map((node) => ({ label: node.getAttribute("aria-label"), key: node.getAttribute("data-visibility-facet"), pressed: node.getAttribute("aria-pressed") })));
        assert.ok(phases.some((facet) => facet.key === "phase:before") && phases.some((facet) => facet.key === "phase:proposed"), `synthetic assignments expose before and proposed lifecycle facets: ${JSON.stringify(phases)}`);
        const proposed = phase.locator('[data-visibility-facet="phase:proposed"]');
        assert.equal(await proposed.count(), 1, "the authored model exposes a proposed phase filter");
        const initial = await visibleIds(page);
        await openParts(page);
        await proposed.click();
        const hiddenSet = await visibleIds(page);
        assert.ok(hiddenSet.length > 0 && hiddenSet.length < initial.length && hiddenSet.every((id) => initial.includes(id)), "hiding proposed geometry changes the stable visible identity set");
        assert.equal(await phase.locator('[data-visibility-facet="phase:proposed"]').getAttribute("aria-pressed"), "false");
        const currentProject = await page.evaluate(async () => {
          const { useStudio } = await import("/src/studio/store.ts");
          const projectId = useStudio.getState().job.id;
          const project = JSON.parse(localStorage.getItem(`xray:architect:v1:${encodeURIComponent(projectId)}`));
          return { projectId, revision: project.revision };
        });
        const storage = await page.evaluate(({ projectId, revision }) => Object.entries(localStorage).filter(([key]) => key === `xray.model-visibility/v1:${encodeURIComponent(projectId)}:${revision}`), currentProject);
        assert.equal(storage.length, 1, "visibility is stored for this authored project revision");
        assert.ok(storage[0][1].includes('"phase:proposed"'), "stored visibility records the proposed facet");
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
        await page.getByRole("button", { name: "Design", exact: true }).click();
        await page.getByRole("button", { name: "Architectural workspace", exact: true }).click();
        await page.locator(canvasSelector).waitFor({ timeout: 90000 });
        await page.locator(".alteration-panel summary").click();
        const persistedRows = await page.locator(".alteration-panel tbody").innerText();
        assert.match(persistedRows, /Wall 1[\s\S]*Existing[\s\S]*Synthetic visibility fixture S01/);
        assert.match(persistedRows, /Wall 2[\s\S]*New[\s\S]*Synthetic visibility fixture N01/);
        await page.waitForFunction(({ selector, ids }) => JSON.stringify(JSON.parse(document.querySelector(selector).dataset.visibleObjectIds ?? "[]")) === JSON.stringify(ids), { selector: canvasSelector, ids: hiddenSet }, { timeout: 30000 });
        assert.equal(await page.locator('[data-visibility-group="phase"] [data-visibility-facet="phase:proposed"]').getAttribute("aria-pressed"), "false", "the same project revision reloads with proposed hidden");
        assert.equal((await visibleIds(page)).join("|"), hiddenSet.join("|"), "phase filter restores the exact visible IDs after reload");
        await page.locator('[data-testid="architect-model-visibility"]').scrollIntoViewIfNeeded();
        const layout = await page.evaluate(() => Object.fromEntries(['[data-testid="architect-model-visibility"]', 'canvas[aria-label="Live architectural 3D model"]'].map((selector) => {
          const rect = document.querySelector(selector)?.getBoundingClientRect();
          return [selector, rect ? { top: Math.round(rect.top), bottom: Math.round(rect.bottom) } : null];
        })));
        console.log(`${viewport.name} authored model layout for phase capture: ${JSON.stringify(layout)}`);
        await page.screenshot({ path: join(outputDir, `design-phase-restored-${viewport.name}.png`) });
        console.log(`${viewport.name} green design: ${phases.length} phase facets from two UI-assigned synthetic lifecycle records, ${initial.length} initial IDs, ${hiddenSet.length} after hiding proposed; assignments and exact set restored after reload.`);
      }
      assert.deepEqual(errors, [], `${viewport.name} has no browser errors`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
if (red) assert.equal(expectedRedObserved, viewports.length, "expected-red reproduced missing controls at both viewports");
console.log(`R04 ${mode} ${model} pass at ${viewports.map((viewport) => viewport.name).join(" and ")}.`);
