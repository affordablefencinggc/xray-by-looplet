// R-13 re-proof copy (w-services, 2026-10-29) of proof/growth/2026-10-28-review-3d-review/browser/r11-r13-review-proof.mjs (codex-b).
// Changes: the app URL is taken from the command line (default http://127.0.0.1:8214); outputs go to this package; and, after the R-11
// comparison has moved the authored model to a different revision, the run now checks the other half of "comments bind to the exact
// presented revision": on the changed revision the presentation is NOT shown (no record, "not started"), and when the presented
// revision is put back the record returns with its comment and typed decision. The original design is kept in the page before the
// R-11 change and restored through the same store action the R-11 step uses (setDesignedBuilding); this is not a Design-workspace edit.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignInVisualise, openDesignWorkspace, openPlanTrace, repoRootOf, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const DOT = String.fromCharCode(0xb7), DEG = String.fromCharCode(0xb0); // the middle dot and degree sign in the panel labels
const repoRoot = repoRootOf(import.meta.url);
const packageDir = join(repoRoot, "proof/growth/2026-10-29-review3d-R-13/browser");
const resultPath = join(packageDir, "r11-r13-review-proof.json");
mkdirSync(packageDir, { recursive: true });
const evidence = makeEvidence({
  schema: "xray-r11-r13-review-proof/v1",
  baseUrl: (process.argv.find(value => value.startsWith("http")) ?? "http://127.0.0.1:8214").replace(/\/$/, ""),
  mode: "green-and-expected-red",
  repoRoot,
  sourcePaths: ["src/studio/SourceModelViewer.tsx", "src/studio/SourceBuildingViewer.tsx", "src/studio/ModelReviewControls.tsx",
    "src/studio/ModelFederationControls.tsx", "src/studio/modelComparison.ts", "src/studio/modelFederation.ts", "src/studio/modelPresentation.ts"],
});
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

async function capture(page, relative, kind) {
  const path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false });
  const viewport = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), viewport.width);
  assert.equal(bytes.readUInt32BE(20), viewport.height);
  evidence.screenshots.push({ file: relative, kind, viewport, bytes: bytes.length, sha256: sha(bytes) });
}

async function reopenAuthoredDesign(page) {
  await openDesignWorkspace(page);
  const mounted = await page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { appTools } = await import("/src/studio/assistant/appTools.ts");
    const tool = appTools.find(item => item.name === "show_design_in_model");
    if (!tool) throw Error("The authored-model viewer action is unavailable.");
    const result = await tool.execute({ expectedJobId: useStudio.getState().job.id });
    return { isError: !!result.isError, text: result.content?.[0]?.text?.slice(0, 200) };
  });
  assert.equal(mounted.isError, false, "the current project can reopen its synthetic authored design: " + mounted.text);
  await page.getByRole("button", { name: /^Authored design/ }).click();
  await page.locator('canvas[aria-label="Interactive source building model"]').first().waitFor({ state: "visible", timeout: 90000 });
}

let failure = null;
for (const vp of viewports) {
  const errors = [];
  const browser = await chromium.launch({ headless: true });
  try {
    const sourcePlan = await boot(browser, vp, evidence.baseUrl, errors);
    try {
      await openPlanTrace(sourcePlan.page, repoRoot);
      const sourceReview = sourcePlan.page.getByTestId("model-review-issues");
      await sourceReview.waitFor({ state: "visible" });
      const sourceRevision = sourcePlan.page.getByTestId("model-revision-comparison");
      await sourceRevision.scrollIntoViewIfNeeded();
      await sourceRevision.locator("summary").click();
      const sourceSave = sourcePlan.page.getByTestId("model-revision-save");
      await sourcePlan.page.waitForFunction(() => {
        const button = document.querySelector('[data-testid="model-revision-save"]');
        return button && !button.disabled;
      });
      await sourceSave.click();
      await sourcePlan.page.waitForFunction(() => /1 saved/.test(document.querySelector('[data-testid="model-revision-comparison"] summary')?.textContent ?? ""));
      const sourceArchive = await sourcePlan.page.evaluate(() => {
        const prefix = "xray:model-revisions:v1:";
        const key = Object.keys(localStorage).find(item => item.startsWith(prefix));
        if (!key) return null;
        const archive = JSON.parse(localStorage.getItem(key));
        return { sceneId: archive.sceneId, revisionCount: archive.revisions.length, objectCount: archive.revisions[0]?.objects.length ?? 0 };
      });
      assert.ok(sourceArchive && sourceArchive.objectCount > 0, "the source plan viewer saves object identities and geometry signatures");
      await sourceRevision.scrollIntoViewIfNeeded();
      await capture(sourcePlan.page, `r11-r13/runs/${vp.name}/r11-source-model-baseline.png`, "green-r11-source-model-baseline");

      await sourcePlan.page.addStyleTag({ content: '[data-testid="model-revision-comparison"]{display:none!important}' });
      let sourceExpectedRedFailed = false;
      try { assert.equal(await sourceRevision.isVisible(), true, "source-model revision controls are available"); }
      catch (error) { sourceExpectedRedFailed = error instanceof assert.AssertionError; if (!sourceExpectedRedFailed) throw error; }
      assert.equal(sourceExpectedRedFailed, true, "the source-model expected-red assertion fails when the revision control is hidden");
      await capture(sourcePlan.page, `r11-r13/runs-red/${vp.name}/r11-source-model-controls-hidden-expected-red.png`, "expected-red-r11-source-model-controls-missing");
      evidence.runs.push({ viewport: vp, row: "R-11", scenario: "source-linked plan model saves a baseline by stable source object identity", checks: [
        { name: "source-model-review-controls-mounted", result: "PASS" },
        { name: "source-model-baseline-stores-source-object-signatures", result: "PASS", ...sourceArchive },
        { name: "source-model-revision-control-presence-assertion", result: "EXPECTED-FAIL", assertion: "source-model revision controls are available" },
      ] });
    } finally { await sourcePlan.context.close(); }

    const design = await boot(browser, vp, evidence.baseUrl, errors);
    try {
      await openDesignInVisualise(design.page);
      const page = design.page;
      const canvas = page.locator('canvas[aria-label="Interactive source building model"]').first();
      await canvas.waitFor({ state: "visible" });
      const review = page.getByTestId("model-review-issues");
      await review.waitFor({ state: "visible" });

      // R-13: save a view, comment and typed decision against one exact revision, then reload and read it back.
      const presentationDetails = page.getByTestId("model-presentation-controls");
      await presentationDetails.locator("summary").click();
      const startPresentation = page.getByTestId("model-presentation-start");
      await page.waitForFunction(() => {
        const button = document.querySelector('[data-testid="model-presentation-start"]');
        return button && !button.disabled;
      });
      const baselineRevision = await canvas.getAttribute("data-scene-sha256");
      assert.ok(baselineRevision, "the authored model canvas exposes its displayed revision");
      await startPresentation.click();
      const presentation = page.getByTestId("model-presentation-record");
      await presentation.waitFor({ state: "visible" });
      assert.equal(await presentation.getAttribute("data-revision"), baselineRevision, "presentation record binds to the visible model revision");
      await page.getByTestId("presentation-comment-author").fill("Review Example");
      await page.getByTestId("presentation-comment-text").fill("Check the entry opening against the current layout.");
      await page.getByTestId("presentation-comment-add").click();
      await page.getByTestId("presentation-decision-name").fill("Review Example");
      await page.getByTestId("presentation-decision-date").fill("2026-10-28");
      await page.getByTestId("presentation-decision-save").click();
      await page.getByText("Check the entry opening against the current layout.").waitFor({ state: "visible" });
      await page.getByText(/Approved for this review.*Review Example.*2026-10-28/).waitFor({ state: "visible" });
      assert.match(await presentationDetails.innerText(), /not a signature or legal acceptance/i);
      await presentation.scrollIntoViewIfNeeded();
      await capture(page, `r11-r13/runs/${vp.name}/r13-revision-bound-presentation.png`, "green-r13-view-comment-decision");

      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      if (await page.getByTestId("model-presentation-record").count() === 0) {
        // The persisted project returns to its drawing route after reload; reopen its synthetic design without replacing the project source.
        await reopenAuthoredDesign(page);
        await page.getByTestId("model-review-issues").waitFor({ state: "visible" });
      }
      const reloadedPresentationDetails = page.getByTestId("model-presentation-controls");
      if (!(await reloadedPresentationDetails.evaluate(element => element.open))) await reloadedPresentationDetails.locator("summary").click();
      const reloadedRecord = page.getByTestId("model-presentation-record");
      await reloadedRecord.waitFor({ state: "visible" });
      assert.equal(await reloadedRecord.getAttribute("data-revision"), baselineRevision, "reloaded presentation stays bound to the exact saved revision");
      assert.match(await reloadedRecord.innerText(), /Check the entry opening against the current layout/);
      assert.match(await reloadedRecord.innerText(), /Review Example.*2026-10-28/);
      if (await reloadedPresentationDetails.evaluate(element => element.open)) await reloadedPresentationDetails.locator("summary").click();

      // R-12: load a second bundled model and show typed version, discipline, origin, rotation and transformed extents.
      const federation = page.getByTestId("model-federation-controls");
      await federation.scrollIntoViewIfNeeded();
      await federation.locator("summary").click();
      await page.getByTestId("federation-align").waitFor({ state: "visible" });
      await page.waitForFunction(() => !document.querySelector('[data-testid="federation-align"]')?.disabled);
      const modelA = page.locator(`fieldset[aria-label="Model A ${DOT} current model federation metadata"]`);
      const modelB = page.locator(`fieldset[aria-label="Model B ${DOT} loaded model federation metadata"]`);
      await modelA.getByLabel("Version", { exact: true }).fill("A-2026.10");
      await modelA.getByLabel("Discipline", { exact: true }).fill("Architecture");
      await modelA.getByLabel("Origin X (m)", { exact: true }).fill("10");
      await modelA.getByLabel(`Rotation Z (${DEG})`, { exact: true }).fill("90");
      await modelB.getByLabel("Version", { exact: true }).fill("B-2026.10");
      await modelB.getByLabel("Discipline", { exact: true }).fill("Electrical");
      await modelB.getByLabel("Origin X (m)", { exact: true }).fill("12");
      await page.getByTestId("federation-align").click();
      const alignment = page.getByTestId("federation-summary");
      await alignment.waitFor({ state: "visible" });
      const alignmentText = await alignment.innerText();
      assert.match(alignmentText, /A-2026\.10.*Architecture/s);
      assert.match(alignmentText, /B-2026\.10.*Electrical/s);
      assert.match(alignmentText, /2\.000 m, 0\.000 m, 0\.000 m/);
      assert.equal(await page.getByTestId("model-federation-extents").locator("[data-federation-member]").count(), 2,
        "the shared-coordinate preview draws both transformed bundled model extents");
      await alignment.scrollIntoViewIfNeeded();
      await capture(page, `r11-r13/runs/${vp.name}/r12-two-model-alignment.png`, "green-r12-explicit-federation");
      if (await federation.evaluate(element => element.open)) await federation.locator("summary").click();

      // R-11: compare a baseline against deterministic synthetic added, removed and changed object identities.
      const revisionDetails = page.getByTestId("model-revision-comparison");
      await revisionDetails.scrollIntoViewIfNeeded();
      await revisionDetails.locator("summary").click();
      await page.getByTestId("model-revision-label").fill("Synthetic baseline");
      await page.getByTestId("model-revision-save").click();
      const baselineSelect = page.getByTestId("model-revision-baseline");
      await baselineSelect.waitFor({ state: "visible" });
      const baselineId = await baselineSelect.inputValue();
      assert.ok(baselineId, "the saved baseline is selectable");
      const mutation = await page.evaluate(async () => {
        const { useStudio } = await import("/src/studio/store.ts");
        const state = useStudio.getState(), source = state.designedBuilding;
        if (!source) throw Error("The authored demonstration is not in the project store.");
        const candidates = source.objects.filter(item => item.category === "wall" && item.indices.length >= 3);
        if (candidates.length < 2) throw Error("The authored demonstration needs two triangulated walls for the option comparison.");
        const changed = candidates[0], removed = candidates[1];
        const added = { ...changed, id: "proof-added-wall", label: "Proof added wall" };
        const objects = source.objects.filter(item => item.id !== removed.id).map(item => item.id === changed.id
          ? { ...item, label: `${item.label} revised`, note: `${item.note ?? ""} reviewed revision` }
          : item);
        objects.push(added);
        const nextSha = "c".repeat(64);
        window.__r13PresentedDesign = source; // R-13 re-proof: keep the presented revision so it can be put back.
        state.setDesignedBuilding({ ...source, source: { ...source.source, sha256: nextSha }, objects });
        return { changedId: changed.id, removedId: removed.id, addedId: added.id, nextSha, objectCount: objects.length };
      });
      await page.getByRole("button", { name: /^Authored design/ }).click();
      await page.waitForFunction(({ sha256, count }) => {
        const canvas = document.querySelector('canvas[aria-label="Interactive source building model"]');
        return canvas?.getAttribute("data-scene-sha256") === sha256 && Number(canvas.getAttribute("data-mesh-count")) === count;
      }, { sha256: mutation.nextSha, count: mutation.objectCount });
      await revisionDetails.scrollIntoViewIfNeeded();
      if (!(await revisionDetails.evaluate(element => element.open))) await revisionDetails.locator("summary").click();
      await baselineSelect.waitFor({ state: "visible" });
      await page.getByTestId("model-revision-compare").click();
      const diff = page.getByTestId("model-revision-diff");
      await diff.waitFor({ state: "visible" });
      assert.equal(await diff.getAttribute("data-added-count"), "1");
      assert.equal(await diff.getAttribute("data-removed-count"), "1");
      assert.equal(await diff.getAttribute("data-changed-count"), "1");
      assert.match(await diff.innerText(), new RegExp(mutation.addedId));
      assert.match(await diff.innerText(), new RegExp(mutation.removedId));
      assert.match(await diff.innerText(), new RegExp(mutation.changedId));
      await diff.locator('[data-change-kind="added"]').getByRole("button", { name: "Highlight in model" }).click();
      await page.waitForFunction(id => document.querySelector('canvas[aria-label="Interactive source building model"]')?.getAttribute("data-selected-part") === id, mutation.addedId);
      await diff.scrollIntoViewIfNeeded();
      await capture(page, `r11-r13/runs/${vp.name}/r11-object-diff-highlight.png`, "green-r11-identity-diff-highlight");
      await canvas.scrollIntoViewIfNeeded();
      await capture(page, `r11-r13/runs/${vp.name}/r11-highlighted-model-canvas.png`, "green-r11-highlighted-model-canvas");

      // R-13 re-proof: on the changed revision the presentation must not appear; on the presented revision it must come back.
      const changedDetails = page.getByTestId("model-presentation-controls");
      await changedDetails.scrollIntoViewIfNeeded();
      if (!(await changedDetails.evaluate(element => element.open))) await changedDetails.locator("summary").click();
      await page.waitForFunction(sha256 => document.querySelector('canvas[aria-label="Interactive source building model"]')?.getAttribute("data-scene-sha256") === sha256, mutation.nextSha);
      await page.waitForTimeout(500);
      const changedSummary = (await changedDetails.locator("summary").innerText()).replace(/\s+/g, " ").trim();
      const changedRecords = await page.getByTestId("model-presentation-record").count();
      await capture(page, `r11-r13/runs/${vp.name}/r13-changed-revision-not-presented.png`, "green-r13-changed-revision-has-no-presentation");
      assert.equal(changedRecords, 0, "the presentation is not shown on a different model revision");
      assert.match(changedSummary, /not started/, `summary on the changed revision: ${changedSummary}`);
      await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); useStudio.getState().setDesignedBuilding(window.__r13PresentedDesign); });
      await page.getByRole("button", { name: /^Authored design/ }).click();
      await page.waitForFunction(sha256 => document.querySelector('canvas[aria-label="Interactive source building model"]')?.getAttribute("data-scene-sha256") === sha256, baselineRevision);
      const backDetails = page.getByTestId("model-presentation-controls");
      await backDetails.scrollIntoViewIfNeeded();
      if (!(await backDetails.evaluate(element => element.open))) await backDetails.locator("summary").click();
      const backRecord = page.getByTestId("model-presentation-record");
      await backRecord.waitFor({ state: "visible" });
      await backRecord.scrollIntoViewIfNeeded();
      await capture(page, `r11-r13/runs/${vp.name}/r13-presented-revision-back.png`, "green-r13-presented-revision-record-returns");
      assert.equal(await backRecord.getAttribute("data-revision"), baselineRevision, "the record returns bound to the presented revision");
      assert.match(await backRecord.innerText(), /Check the entry opening against the current layout/);
      assert.match(await backRecord.innerText(), /Review Example.*2026-10-28/);
      if (await backDetails.evaluate(element => element.open)) await backDetails.locator("summary").click();

      // A deliberate UI mutation supplies an expected-red control-presence run.
      const presentationControls = page.getByTestId("model-presentation-controls");
      await presentationControls.scrollIntoViewIfNeeded();
      const presentationBounds = await presentationControls.boundingBox();
      assert.ok(presentationBounds && presentationBounds.y >= 0 && presentationBounds.y < vp.height,
        "expected-red screenshot begins with presentation controls in the captured viewport");
      await page.addStyleTag({ content: '[data-testid="model-presentation-controls"]{display:none!important}' });
      let expectedRedFailed = false;
      try { assert.equal(await presentationControls.isVisible(), true, "revision-bound presentation controls are available"); }
      catch (error) { expectedRedFailed = error instanceof assert.AssertionError; if (!expectedRedFailed) throw error; }
      assert.equal(expectedRedFailed, true, "the expected-red assertion fails when presentation controls are hidden");
      await capture(page, `r11-r13/runs-red/${vp.name}/r13-presentation-hidden-expected-red.png`, "expected-red-r13-controls-missing");

      evidence.runs.push({ viewport: vp, row: "R-11/R-12/R-13", scenario: "synthetic authored model identity diff, two bundled model extents, and exact revision-bound presentation", checks: [
        { name: "presentation-revision-binding", result: "PASS", sceneSha256: baselineRevision },
        { name: "presentation-comment-and-typed-decision-survive-reload", result: "PASS", comments: 1, decisions: 1 },
        { name: "presentation-absent-on-changed-revision", result: "PASS", changedSceneSha256: mutation.nextSha, summary: changedSummary },
        { name: "presentation-returns-on-presented-revision", result: "PASS", sceneSha256: baselineRevision },
        { name: "two-model-shared-coordinate-alignment", result: "PASS", originDeltaMetres: [2, 0, 0], models: 2 },
        { name: "identity-based-object-diff-and-highlight", result: "PASS", mutation },
        { name: "presentation-control-presence-assertion", result: "EXPECTED-FAIL", assertion: "revision-bound presentation controls are available" },
      ] });
    } finally { await design.context.close(); }
    evidence.browserErrors.push(...errors.map(clean));
    assert.equal(errors.length, 0, `${vp.name} browser errors: ${errors.join(" | ")}`);
  } catch (error) {
    failure ??= error;
  } finally { await browser.close(); }
  if (failure) break;
}

if (!failure && evidence.runs.length !== viewports.length * 2) failure = new Error(`Expected ${viewports.length * 2} viewport/scenario runs, got ${evidence.runs.length}.`);
if (!failure) evidence.checks.push({ name: "desktop-and-tablet-green-plus-expected-red", result: "PASS", viewports: viewports.map(({ name, width, height }) => ({ name, width, height })) });
finish(evidence, resultPath, failure);
if (failure) throw failure;
console.log(JSON.stringify({ resultPath, runs: evidence.runs.length, screenshots: evidence.screenshots.length, browserErrors: evidence.browserErrors.length, result: evidence.result }, null, 2));
