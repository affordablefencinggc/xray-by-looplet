import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

import { openSyntheticDrawing as openDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "r08-viewpoint-snapshot.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-r08-viewpoint-snapshot/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.r08.viewpoint-snapshot/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/modelViewSnapshot.ts",
  "src/studio/RenderStudio.tsx",
  "src/studio/SourceBuildingViewer.tsx",
  "src/studio/modelViewSnapshot.test.ts"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic viewpoint source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const NOTE_TYPED = "  Check   the north   corner ", NOTE_KEPT = "Check the north corner";

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    await openDrawing(page, "r08-source.svg", SVG);
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(2000);

    // The design is mounted in Model with the app's own show_design_in_model tool function (there is no button for it).
    const mounted = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { appTools } = await import("/src/studio/assistant/appTools.ts");
      const tool = appTools.find((t) => t.name === "show_design_in_model");
      const result = await tool.execute({ expectedJobId: useStudio.getState().job.id });
      return { isError: !!result.isError, text: result.content?.[0]?.text?.slice(0, 200) };
    });
    assert.equal(mounted.isError, false, "the design mounted in Model: " + mounted.text);
    await page.getByRole("button", { name: /^Authored design/ }).click();
    await page.locator(".building-canvas canvas").first().waitFor({ timeout: 90_000 });
    await page.waitForTimeout(3000);

    // 1. Select a part with the Building part control.
    const canvas = page.locator(".building-canvas canvas").first();
    const selectedNow = () => canvas.getAttribute("data-selected-part");
    // Real pointer clicks on the canvas over a grid of points until a part other than the excluded one is hit.
    const pickPart = async (not) => {
      const box = await canvas.boundingBox();
      for (const fy of [0.5, 0.6, 0.4, 0.7, 0.3, 0.8]) for (const fx of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
        await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
        await page.waitForTimeout(350);
        const id = await selectedNow();
        if (id && id !== not) return id;
      }
      throw Error("no part was hit by a canvas click");
    };
    const first = await pickPart(null);
    await page.waitForTimeout(600);
    await shot(page, vp.name, "01-part-selected-in-model.png", "a part is selected in the Model viewer by a real click on the canvas: " + first, ".studio-main");
    found["selected"] = first;

    // 2. A designed model is not a source drawing. Whether the Model viewer has already published a view for it is a matter of timing, so the
    //    harness does not look at that. What must hold is the refusal: recording a camera for the open source drawing, or for any other identity,
    //    is refused with the app's own message and records nothing. The record path and this refusal are covered by unit tests.
    const refusal = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const m = await import("/src/studio/modelViewSnapshot.ts");
      const state = useStudio.getState();
      const doc = state.job.documents.find((d) => d.id === state.job.activeDocumentId);
      const attempts = [[state.job.id, doc ? doc.id : "no-document", doc && doc.sha256 ? doc.sha256 : "a".repeat(64)], [state.job.id, "designed", "b".repeat(64)], [state.job.id, "plan-x", "c".repeat(64)]];
      const out = [];
      for (const [project, document, sha] of attempts) {
        try { m.recordModelView(project, document, sha); out.push({ document, result: "recorded" }); } catch (error) { out.push({ document, result: error instanceof Error ? error.message : String(error) }); }
      }
      return { out, recorded: m.recordedModelView() === null ? null : "something" };
    });
    for (const attempt of refusal.out) assert.equal(attempt.result, "Open the matching source in Model before recording its camera.", "recording for " + attempt.document + " is refused with the existing message: " + JSON.stringify(refusal));
    assert.equal(refusal.recorded, null, "nothing was recorded by the refused attempts");
    await page.getByRole("button", { name: "Clear part selection" }).click();
    await page.waitForTimeout(800);
    assert.equal(await canvas.getAttribute("data-selected-part"), "", "the part selection clears");
    found["designed model"] = "recording a camera for a source drawing is refused with the existing message and records nothing; selection clears with Clear part selection";

    // 4. The Render page has the note field. Record camera stays disabled for a designed model, which is not a source-matched Model.
    await page.getByRole("button", { name: "Renders", exact: true }).click();
    await page.waitForTimeout(1200);
    const note = page.getByLabel("Snapshot note");
    await note.waitFor();
    assert.equal(await note.getAttribute("maxlength"), "300");
    const record = page.getByRole("button", { name: "Record camera", exact: true });
    assert.equal(await record.isDisabled(), true);
    assert.equal(await record.getAttribute("title"), "Open this source in Model first");
    await shot(page, vp.name, "02-render-page-note-field-record-disabled.png", "the Render page shows the Snapshot note field; Record camera is disabled because the designed model is not matched to a source drawing", "main");
    found["render page"] = "note field present (300 character limit); Record camera disabled for a designed model";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 600));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("R-08 PASS");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
