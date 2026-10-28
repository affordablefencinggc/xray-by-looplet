import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, openDesignInVisualise, openRuffles, repoRootOf, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url);
const packageDir = join(repoRoot, "proof/growth/2026-10-28-r05-r06-integrity");
const resultPath = join(packageDir, "browser/r05-r06-integrity-proof.json");
mkdirSync(dirname(resultPath), { recursive: true });
const evidence = makeEvidence({ schema: "xray-r05-r06-integrity-proof/v1", baseUrl: "http://127.0.0.1:8214", mode: "green-and-expected-red", repoRoot,
  sourcePaths: ["src/studio/SourceBuildingViewer.tsx", "src/studio/SourceModelViewer.tsx", "src/studio/ModelIntegrityControls.tsx", "src/studio/modelIntegrity.ts", "src/studio/MagicPencilDraftsman.ts"] });
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const clean = (value) => String(value ?? "").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let failure = null;

async function capture(page, relative, kind) {
  const path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false });
  const viewport = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), viewport.width);
  assert.equal(bytes.readUInt32BE(20), viewport.height);
  evidence.screenshots.push({ file: relative, kind, viewport, bytes: bytes.length, sha256: sha(bytes) });
}

for (const vp of viewports) {
  const errors = [];
  const browser = await chromium.launch({ headless: true });
  try {
    const catalog = await boot(browser, vp, evidence.baseUrl, errors);
    try {
      await openRuffles(catalog.page, repoRoot);
      console.log(`${vp.name}: catalog model mounted`);
      const picker = catalog.page.locator(".building-part-picker select");
      catalog.page.setDefaultTimeout(20000);
      await picker.waitFor({ state: "visible" });
      const id = await picker.locator("option").evaluateAll((options) => options.find((option) => option.value)?.value);
      assert.ok(id, "the catalog reconstruction exposes selectable source geometry");
      await picker.selectOption(id);
      const sourceEvidence = catalog.page.getByTestId("catalog-source-evidence");
      await sourceEvidence.waitFor({ state: "visible" });
      const sourcePage = catalog.page.locator(".building-sheet-label");
      await sourcePage.waitFor({ state: "visible" });
      assert.match(await sourceEvidence.innerText(), /source|inferred|evidence|page/i, "catalog panel identifies its drawing evidence");
      const sourceSurface = catalog.page.locator(".building-source-image, .building-source-document, .building-source-unavailable").first();
      await sourceSurface.waitFor({ state: "visible" });
      await sourceEvidence.scrollIntoViewIfNeeded();
      await capture(catalog.page, `r05-r06/runs/${vp.name}/r05-catalog-source-evidence.png`, "green-catalog-source-evidence");
      evidence.runs.push({ viewport: vp, row: "R-05", scenario: "catalogued reconstruction source sheet and selected-part evidence", checks: [
        { name: "part-selectable", result: "PASS", objectId: id }, { name: "source-evidence-panel", result: "PASS" }, { name: "source-page-visible", result: "PASS", pageLabel: clean(await sourcePage.innerText()) }
      ] });
    } finally { await catalog.context.close(); }

    const design = await boot(browser, vp, evidence.baseUrl, errors);
    try {
      const canvasSelector = await openDesignInVisualise(design.page);
      const picker = design.page.locator(".building-part-picker select");
      await picker.waitFor({ state: "visible" });
      const target = await design.page.evaluate(async () => {
        const { useStudio } = await import("/src/studio/store.ts");
        const scene = useStudio.getState().designedBuilding;
        const part = scene?.objects.find((item) => item.category === "wall" && item.indices?.length >= 9);
        return part ? { id: part.id, label: part.label } : null;
      });
      assert.ok(target, "the authored demonstration includes a triangulated wall for inspection");
      await picker.selectOption(target.id);
      const authoredEvidence = design.page.getByTestId("designed-element-parameters");
      await authoredEvidence.waitFor({ state: "visible" });
      assert.match(await design.page.getByTestId("designed-scene-inferred").innerText(), /authored design input.*no source drawing or surveyed evidence/i);
      assert.equal(await design.page.locator(".building-source-image").count(), 0, "authored geometry does not present a source drawing page");
      await authoredEvidence.scrollIntoViewIfNeeded();
      await capture(design.page, `r05-r06/runs/${vp.name}/r05-authored-parameters.png`, "green-designed-element-parameters");

      await design.page.getByRole("button", { name: "Check mesh", exact: true }).click();
      const results = design.page.getByTestId("model-integrity-results");
      await results.waitFor({ state: "visible" });
      assert.match(await results.innerText(), /No possible floating faces or duplicate surfaces were found/i, "the authored demo geometry should not create false integrity findings");
      assert.equal(await design.page.getByTestId("model-integrity-finding").count(), 0);

      const injected = await design.page.evaluate(async (targetId) => {
        const { useStudio } = await import("/src/studio/store.ts");
        const state = useStudio.getState(), source = state.designedBuilding;
        if (!source) throw new Error("No authored model is mounted.");
        const original = source.objects.find((item) => item.id === targetId);
        if (!original || !original.indices?.length) throw new Error("Selected test wall has no indexed mesh.");
        const positions = [...original.positions], indices = [...original.indices];
        const duplicateTriangle = indices.slice(-3);
        indices.push(...duplicateTriangle);
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        for (let i = 0; i < positions.length; i += 3) {
          maxX = Math.max(maxX, positions[i]); maxY = Math.max(maxY, positions[i + 1]); maxZ = Math.max(maxZ, positions[i + 2]);
        }
        const x = maxX + 0.25, y = maxY + 0.2, z = maxZ + 0.2;
        const floatBase = positions.length / 3;
        positions.push(x, y, z, x + 0.1, y, z, x, y + 0.1, z);
        indices.push(floatBase, floatBase + 1, floatBase + 2);
        const objects = source.objects.map((item) => item.id === targetId ? { ...item, positions, indices } : item);
        const updated = { ...source, objects, bounds: { ...source.bounds, max: [Math.max(source.bounds.max[0], x + 0.1), Math.max(source.bounds.max[1], y + 0.1), Math.max(source.bounds.max[2], z)] } };
        state.setDesignedBuilding(updated);
        return { targetId, sourceFaces: original.indices.length / 3, duplicateFaceIndex: original.indices.length / 3, floatingFaceIndex: original.indices.length / 3 + 1, injectedFaces: 2, farPoint: [x, y, z] };
      }, target.id);
      await design.page.getByRole("button", { name: "Check mesh", exact: true }).click();
      await results.waitFor({ state: "visible" });
      const floating = design.page.locator('[data-finding-kind="floating-face"]');
      const duplicate = design.page.locator('[data-finding-kind="duplicate-surface"]');
      await floating.first().waitFor({ state: "visible" });
      await duplicate.first().waitFor({ state: "visible" });
      const findingText = await results.innerText();
      assert.match(findingText, /floating face/i);
      assert.match(findingText, /matching corners/i);
      assert.match(await duplicate.first().innerText(), new RegExp(`face ${injected.duplicateFaceIndex}\\b`), "the duplicate finding identifies the injected face");
      await floating.first().getByRole("button", { name: "Isolate and highlight" }).click();
      const canvas = design.page.locator(canvasSelector).first();
      await design.page.waitForFunction(({ selector, id }) => {
        const element = document.querySelector(selector);
        try { return element?.dataset.selectedPart === id && JSON.parse(element.dataset.visibleObjectIds ?? "[]").length === 1; }
        catch { return false; }
      }, { selector: canvasSelector, id: target.id });
      assert.equal(await design.page.getByRole("button", { name: "Show full model" }).isVisible(), true);
      await capture(design.page, `r05-r06/runs/${vp.name}/r06-integrity-findings-isolated.png`, "green-integrity-findings-isolated");
      await design.page.getByRole("button", { name: "Show full model" }).click();
      await design.page.waitForFunction((selector) => {
        const element = document.querySelector(selector);
        try { return JSON.parse(element?.dataset.visibleObjectIds ?? "[]").length > 1; } catch { return false; }
      }, canvasSelector);

      evidence.runs.push({ viewport: vp, row: "R-05/R-06", scenario: "authored parameters; synthetic detached and duplicate faces; isolate, highlight and restore", checks: [
        { name: "authored-parameters-explicit-no-source", result: "PASS", objectId: target.id },
        { name: "authored-baseline-no-false-integrity-findings", result: "PASS" },
        { name: "bounded-integrity-detection", result: "PASS", injected },
        { name: "floating-face-found", result: "PASS", count: await floating.count() },
        { name: "duplicate-surface-found", result: "PASS", count: await duplicate.count() },
        { name: "isolate-highlights-selected-object", result: "PASS", selectedPart: await canvas.getAttribute("data-selected-part") ?? target.id },
        { name: "show-full-model-restores-visibility", result: "PASS" }
      ] });

      await design.page.addStyleTag({ content: '[data-testid="model-integrity-controls"]{display:none!important}' });
      let expectedRedFailed = false;
      try { assert.equal(await design.page.getByTestId("model-integrity-controls").isVisible(), true, "integrity control must be available"); }
      catch (error) { expectedRedFailed = error instanceof assert.AssertionError; if (!expectedRedFailed) throw error; }
      assert.equal(expectedRedFailed, true, "the expected-red assertion fails when the integrity controls are hidden");
      await capture(design.page, `r05-r06/runs-red/${vp.name}/r06-controls-hidden-expected-red.png`, "expected-red-integrity-control-missing");
      evidence.runs.push({ viewport: vp, row: "R-06", scenario: "expected-red visibility guard with controls hidden", checks: [{ name: "integrity-control-presence-assertion", result: "EXPECTED-FAIL", assertion: "integrity control must be available" }] });
    } finally { await design.context.close(); }
    evidence.browserErrors.push(...errors.map(clean));
    assert.equal(errors.length, 0, `${vp.name} browser console/page errors: ${errors.join(" | ")}`);
  } finally { await browser.close(); }
}

if (evidence.runs.length !== 6) failure = new Error(`Expected six viewport/scenario runs, got ${evidence.runs.length}.`);
if (!failure) evidence.checks.push({ name: "desktop-and-tablet-green-plus-expected-red", result: "PASS", viewports: viewports.map(({ name, width, height }) => ({ name, width, height })) });
finish(evidence, resultPath, failure);
if (failure) throw failure;
console.log(JSON.stringify({ resultPath, runs: evidence.runs.length, screenshots: evidence.screenshots.length, browserErrors: evidence.browserErrors.length, result: evidence.result }, null, 2));
