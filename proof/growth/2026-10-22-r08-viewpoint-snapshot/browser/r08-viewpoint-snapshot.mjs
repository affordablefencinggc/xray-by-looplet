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
    await page.getByRole("button", { name: "Interactive 3D", exact: true }).click();
    await page.getByLabel("Building part").waitFor({ timeout: 90_000 });
    await page.waitForTimeout(1500);

    // 1. Select a part with the Building part control.
    const picker = page.getByLabel("Building part");
    const ids = await picker.locator("option").evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
    assert.ok(ids.length >= 2, "the model has parts to select: " + ids.length);
    const first = ids[1], second = ids[0];
    await picker.selectOption(first);
    await page.waitForTimeout(1200);
    assert.equal(await page.locator("canvas[data-selected-part]").first().getAttribute("data-selected-part"), first);
    await shot(page, vp.name, "01-part-selected-in-model.png", "a part is selected in the Model viewer: " + first, ".studio-main");
    found["selected"] = first;

    // 2. Render page: type a note and record the camera.
    await page.getByRole("button", { name: "Renders", exact: true }).click();
    await page.waitForTimeout(1200);
    await page.getByLabel("Snapshot note").fill(NOTE_TYPED);
    await page.getByRole("button", { name: "Record camera", exact: true }).click();
    await page.waitForTimeout(800);
    const line = page.locator("[data-snapshot-selection]");
    await line.waitFor();
    assert.equal(await line.getAttribute("data-snapshot-selection"), first);
    assert.equal((await line.innerText()).replace(/\s+/g, " "), "Selected part: " + first + " \u00b7 Note: " + NOTE_KEPT);
    await shot(page, vp.name, "02-recorded-view-shows-selection-and-note.png", "the recorded view states the selected part and the note, with whitespace collapsed", "[data-snapshot-selection]");
    found["recorded"] = "Selected part: " + first + " | Note: " + NOTE_KEPT;

    // 3. The brief carries selection, note and the revision identity.
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download local brief" }).click()]);
    const brief = JSON.parse(readFileSync(await dl.path(), "utf8"));
    assert.equal(brief.modelView.selection, first);
    assert.equal(brief.modelView.annotation, NOTE_KEPT);
    assert.match(brief.modelView.sourceSha256, /^[a-f0-9]{64}$/);
    assert.match(brief.modelView.sceneSha256, /^[a-f0-9]{64}$/);
    assert.equal(brief.modelView.schema, "xray.model-view/v3");
    assert.ok(["perspective", "orthographic"].includes(brief.modelView.camera.projection));
    found["brief"] = "selection, annotation, source and scene identity, camera in the downloaded brief";

    // 4. Changing the selection afterwards does not rewrite the recorded view.
    await page.getByRole("button", { name: "3D viewer", exact: true }).click();
    await page.getByLabel("Building part").waitFor({ timeout: 90_000 });
    await picker.selectOption(second);
    await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Renders", exact: true }).click();
    await page.waitForTimeout(1000);
    assert.equal(await page.locator("[data-snapshot-selection]").getAttribute("data-snapshot-selection"), first, "the record still names the part selected when it was recorded");
    found["later selection"] = "recorded view still names " + first + " after " + second + " was selected";

    // 5. Recording again with no note and no selection says so.
    await page.getByRole("button", { name: "3D viewer", exact: true }).click();
    await page.getByLabel("Building part").waitFor({ timeout: 90_000 });
    await picker.selectOption("");
    await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Renders", exact: true }).click();
    await page.waitForTimeout(800);
    await page.getByLabel("Snapshot note").fill("");
    await page.getByRole("button", { name: "Record camera", exact: true }).click();
    await page.waitForTimeout(800);
    assert.equal((await page.locator("[data-snapshot-selection]").innerText()).replace(/\s+/g, " "), "Selected part: none \u00b7 No note");
    found["none"] = "a view recorded with nothing selected and no note says so";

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
