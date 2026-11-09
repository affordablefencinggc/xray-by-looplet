// R-06 browser journey (w-services, 2026-10-29): "Gables join roof slopes without floating faces or hidden duplicate surfaces".
// The bundled Caroline reconstruction (public/models/caroline, CC BY-SA 4.0 source, the app's model with real gables), headless Playwright
// Chromium, desktop 1280x800 and tablet 834x1112, real clicks.
// 1. Open Caroline's bundled source drawing (public/models/caroline/source.pdf) and choose Prepared reconstruction in the 3D viewer.
// 2. Show the gable ends: turn the camera toward the west gable with a pointer drag; capture.
// 3. Check mesh: the integrity check reads every face of the model and must report no floating faces and no duplicate surfaces.
// The expected face count and the gable geometry come from public/models/caroline/source-building.json, read by this harness.
// --expect-red: the run passes only if every viewport fails (used with the committed, unfixed model file put back).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, dragOn, openDrawing, repoRootOf, scrollCanvasIntoView, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((value) => value.startsWith("http")) ?? "http://127.0.0.1:8131/";
const red = process.argv.includes("--expect-red");
const runsName = red ? "runs-red" : "runs";
const MODEL_FILE = "public/models/caroline/source-building.json";
const modelBytes = readFileSync(join(repoRoot, MODEL_FILE));
const model = JSON.parse(modelBytes.toString("utf8"));
const expectedFaces = model.objects.reduce((sum, o) => sum + o.indices.length / 3, 0);
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const evidence = { schema: "xray.r06.caroline-gables-integrity/v1", baseUrl, mode: red ? "expected-red" : "green", startedAt: new Date().toISOString(),
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src", "public/models/caroline"]) },
  fixtures: { model: { path: MODEL_FILE, sha256: sha(modelBytes), objects: model.objects.length, faces: expectedFaces } },
  input: "Playwright bundled Chromium headless; real clicks and a real pointer drag",
  runs: [], screenshots: [], failures: [], browserErrors: [] };
const SELECTOR = ".building-canvas canvas";

async function runOne(browser, vp) {
  const errors = [];
  const run = { name: vp.name, checks: [] };
  evidence.runs.push(run);
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const shot = async (file, label) => {
    mkdirSync(join(packageDir, runsName, vp.name), { recursive: true });
    const relative = `${runsName}/${vp.name}/${file}`, bytes = await page.screenshot({ path: join(packageDir, relative) });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  try {
    // Caroline's own source drawing (bundled, public/models/caroline/source.pdf) opened like walk-lib's openRuffles opens Ruffles.
    await openDrawing(page, "source.pdf", "application/pdf", readFileSync(join(repoRoot, "public/models/caroline/source.pdf")), 5000);
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click(); await page.waitForTimeout(1200);
    await page.getByRole("tab", { name: "Existing building visualisation" }).click(); await page.waitForTimeout(1500);
    await page.getByRole("button", { name: /Prepared reconstruction/ }).click();
    await page.locator(SELECTOR).first().waitFor({ timeout: 90000 });
    await page.waitForTimeout(4000);
    const meshCount = Number(await page.locator(SELECTOR).first().getAttribute("data-mesh-count"));
    await scrollCanvasIntoView(page, SELECTOR);
    await shot("01-caroline.png", "Caroline in the 3D viewer");
    await dragOn(page, SELECTOR, -150, 10);
    await page.waitForTimeout(800);
    await shot("02-caroline-gable-end.png", "Turned toward a gable end: the gable meets the roof slopes");
    run.checks.push({ id: "caroline-shown", meshCount });
    assert.ok(meshCount >= 1000, `Caroline's parts are drawn (${meshCount})`);

    const integrity = page.getByTestId("model-integrity-controls");
    await integrity.scrollIntoViewIfNeeded();
    await integrity.getByRole("button", { name: "Check mesh", exact: true }).click();
    const results = page.getByTestId("model-integrity-results");
    await results.waitFor({ timeout: 60000 });
    const text = (await results.innerText()).replace(/\s+/g, " ").trim();
    const findings = await page.getByTestId("model-integrity-finding").count();
    await results.scrollIntoViewIfNeeded();
    await shot("03-check-mesh.png", "Check mesh on Caroline");
    const checked = Number((text.match(/Checked ([\d,]+) faces/)?.[1] ?? "").replace(/,/g, ""));
    run.checks.push({ id: "check-mesh", text: text.slice(0, 400), checkedFaces: checked, findings });
    assert.equal(checked, expectedFaces, "every face of the model is checked");
    assert.equal(findings, 0, "no findings");
    assert.match(text, /No possible floating faces or duplicate surfaces were found in the checked faces\./);
    if (errors.length) throw Error(`browser errors: ${errors.join(" | ")}`);
  } finally {
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    await context.close();
  }
}

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    try { await runOne(browser, vp); }
    catch (error) { evidence.failures.push({ viewport: vp.name, error: String(error?.message ?? error).split("\n").slice(0, 4).join(" ") }); }
  }
} finally { await browser.close(); }
evidence.result = red ? (evidence.failures.length === viewports.length ? "RED-AS-EXPECTED" : "NOT-RED") : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(import.meta.dirname, red ? "r06-red.json" : "r06-green.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, checks: evidence.runs.map((r) => ({ name: r.name, checks: r.checks })) }, null, 2));
if (red ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
