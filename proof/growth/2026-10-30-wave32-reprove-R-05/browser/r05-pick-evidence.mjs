// R-05 browser journey (w-services, 2026-10-29): "Picked object opens matching source evidence and assumptions".
// The bundled public Ruffles reconstruction, headless Playwright Chromium, desktop 1280x800 and tablet 834x1112, real pointer clicks on the 3D canvas.
// For each of several pointer picks on the model (a grid of points over the canvas; every point that selects a part is a pick):
//   - the part the canvas reports as selected is the part the inspector names (heading = the part's label from the model file);
//   - the evidence list offers exactly that part's source references (one option per reference, "Page N . state");
//   - the sheet shown is the referenced page (label "Page N", image = that page's file) and the highlighted region's box equals the
//     reference's region as a share of the sheet (to 0.1 %);
//   - the reference note is shown, and opening "Source and assumptions" lists the model's assumptions word for word with its PDF SHA-256.
// The expected values come from public/models/ruffles/source-building.json, read by this harness, not from the page.
// --expect-red: the run passes only if every viewport fails (used with the fix broken).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, openRuffles, repoRootOf, scrollCanvasIntoView, sha, viewports, RUFFLES_PDF } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const DOT = String.fromCharCode(0xb7); // the middle dot between a page and its evidence state
const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((value) => value.startsWith("http")) ?? "http://127.0.0.1:8131/";
const red = process.argv.includes("--expect-red");
const runsName = red ? "runs-red" : "runs";
const MODEL_FILE = "public/models/ruffles/source-building.json";
const model = JSON.parse(readFileSync(join(repoRoot, MODEL_FILE), "utf8"));
const parts = new Map(model.objects.map((o) => [o.id, o]));
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const evidence = { schema: "xray.r05.pick-opens-evidence/v1", baseUrl, mode: red ? "expected-red" : "green", startedAt: new Date().toISOString(),
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixtures: { pdf: { path: RUFFLES_PDF, sha256: sha(readFileSync(join(repoRoot, RUFFLES_PDF))) }, model: { path: MODEL_FILE, sha256: sha(readFileSync(join(repoRoot, MODEL_FILE))) } },
  input: "Playwright bundled Chromium headless; real pointer clicks on the canvas; real click on the assumptions summary",
  runs: [], screenshots: [], failures: [], browserErrors: [] };
const SELECTOR = ".building-canvas canvas";
const GRID = [[0.5, 0.5], [0.42, 0.5], [0.58, 0.5], [0.5, 0.42], [0.5, 0.58], [0.35, 0.45], [0.65, 0.55], [0.45, 0.62], [0.6, 0.4], [0.3, 0.55], [0.7, 0.45]];

async function runOne(browser, vp) {
  const errors = [];
  const run = { name: vp.name, picks: [] };
  evidence.runs.push(run);
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const shot = async (file, label) => {
    mkdirSync(join(packageDir, runsName, vp.name), { recursive: true });
    const relative = `${runsName}/${vp.name}/${file}`, bytes = await page.screenshot({ path: join(packageDir, relative) });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  try {
    await openRuffles(page, repoRoot);
    const inspector = page.locator('aside[aria-label="Building source evidence"]');
    const seen = new Set();
    for (const [fx, fy] of GRID) {
      if (run.picks.length >= 3) break;
      await scrollCanvasIntoView(page, SELECTOR);
      const box = await page.locator(SELECTOR).first().boundingBox();
      await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
      await page.waitForTimeout(700);
      const id = await page.locator(SELECTOR).first().getAttribute("data-selected-part");
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const part = parts.get(id);
      assert.ok(part, `the picked id ${id} is a part of the model file`);
      const heading = (await inspector.locator("h2").innerText()).trim();
      const options = (await inspector.locator('[data-testid="catalog-source-evidence"] select option').allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
      const ref = part.sourceRefs[0], sheet = model.sourceSheets.find((s) => s.page === ref.page);
      const shown = await inspector.evaluate((aside) => {
        const label = aside.querySelector(".building-sheet-label b")?.textContent?.trim() ?? null;
        const img = aside.querySelector(".building-source-image img");
        const region = aside.querySelector(".building-source-region");
        const style = region ? { left: parseFloat(region.style.left), top: parseFloat(region.style.top), width: parseFloat(region.style.width), height: parseFloat(region.style.height) } : null;
        const unavailable = aside.querySelector(".building-source-unavailable")?.textContent ?? null;
        return { label, image: img?.getAttribute("src") ?? null, style, unavailable, evidenceText: aside.querySelector('[data-testid="catalog-source-evidence"]')?.textContent?.replace(/\s+/g, " ") ?? "" };
      });
      const pickShot = `0${run.picks.length + 1}-pick-${id.replace(/[^a-z0-9-]/gi, "_")}.png`;
      await inspector.evaluate((aside) => aside.scrollTo({ top: 0 }));
      await shot(pickShot, `Pointer pick on ${id}: inspector names the part and shows its referenced sheet and region`);
      const expectedRegion = { left: (ref.region[0] / sheet.width) * 100, top: (ref.region[1] / sheet.height) * 100, width: ((ref.region[2] - ref.region[0]) / sheet.width) * 100, height: ((ref.region[3] - ref.region[1]) / sheet.height) * 100 };
      run.picks.push({ point: [fx, fy], id, heading, options, shown: { ...shown, evidenceText: shown.evidenceText.slice(0, 200) }, expected: { label: part.label, page: ref.page, image: sheet.image, region: expectedRegion, note: ref.note } });
      assert.equal(heading, part.label, "the inspector names the picked part");
      assert.deepEqual(options, part.sourceRefs.map((r) => `Page ${r.page} ${DOT} ${r.evidenceState}`), "the evidence list is the part's own source references");
      assert.equal(shown.label, `Page ${ref.page}`, "the sheet shown is the referenced page");
      assert.equal(shown.image, sheet.image, "the sheet image is that page");
      assert.ok(shown.style, "the referenced region is highlighted on the sheet");
      for (const key of ["left", "top", "width", "height"]) assert.ok(Math.abs(shown.style[key] - expectedRegion[key]) < 0.1, `region ${key}: ${shown.style[key]} vs ${expectedRegion[key]}`);
      assert.ok(shown.evidenceText.includes(ref.note), "the reference note is shown");
    }
    assert.ok(run.picks.length >= 2, `at least two different parts were picked with the pointer (${run.picks.length})`);
    const details = inspector.locator("details", { has: page.locator("summary", { hasText: "Source and assumptions" }) });
    await details.locator("summary").scrollIntoViewIfNeeded();
    await details.locator("summary").click();
    const assumptionsText = (await details.innerText()).replace(/\s+/g, " ");
    await details.scrollIntoViewIfNeeded();
    await shot("09-assumptions-open.png", "Source and assumptions opened: the PDF SHA-256 and every assumption of the model");
    run.assumptions = { count: model.assumptions.length, shownChars: assumptionsText.length };
    assert.ok(assumptionsText.includes(model.source.sha256), "the PDF SHA-256 is shown");
    for (const text of model.assumptions) assert.ok(assumptionsText.includes(text.replace(/\s+/g, " ")), `assumption shown: ${text.slice(0, 60)}`);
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
writeFileSync(join(import.meta.dirname, red ? "r05-red.json" : "r05-green.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, picks: evidence.runs.map((r) => ({ name: r.name, picks: r.picks.map((p) => p.id) })) }, null, 2));
if (red ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
