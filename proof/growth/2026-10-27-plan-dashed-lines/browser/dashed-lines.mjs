// A dashed line and a band drawn inside a longer wall are not read as walls. The sheet is the public shed plan in this repository (engine/fixtures/shed-manners-aline.pdf, a real
// garage floor plan with dashed portal lines), opened by path. Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the
// pointer-lock guard in boot(). Real clicks. The wall count is read from the header of the 2D source lines view ("Plan sheet 1 - N wall runs"), the model from its Plan view.
//   node dashed-lines.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `dashed-lines-red${tag ? "-" + tag : ""}.json` : "dashed-lines.json");
const evidence = makeEvidence({ schema: "xray.plan-dashed-lines/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace.py", "src/lib/planTrace.server.ts"], fixtures: { shed: "engine/fixtures/shed-manners-aline.pdf" } });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const pdfPath = join(repoRoot, "engine/fixtures/shed-manners-aline.pdf");

const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 170000 });

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "public shed plan (engine/fixtures/shed-manners-aline.pdf)", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles(pdfPath); await page.waitForTimeout(5000);
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
    await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
    await waitForModel(page); await page.waitForTimeout(2500);
    await page.getByRole("button", { name: "2D source lines" }).click(); await page.waitForTimeout(2500);
    const header = clean(await page.locator("section.live-wireframe").first().innerText()).replace(/\s+/g, " ");
    const walls = Number((/Plan sheet 1 \| (\d+) wall runs/.exec(header) ?? [])[1]);
    const parts = Number((/Framing \| (\d+) parts/.exec(header) ?? [])[1]);
    note("the-shed-reads-as-its-few-real-walls-not-dozens-of-dashes", `${walls} wall runs (59 before the filters)`, walls >= 4 && walls <= 8);
    note("the-framing-follows-the-walls-that-are-there", `${parts} framing parts (980 before the filters)`, parts > 0 && parts < 600);
    note("its-printed-dimensions-still-agree-with-the-model", `dimension line shown: ${await page.getByTestId("live-trace-dimension-check").count()}`, (await page.getByTestId("live-trace-dimension-check").count()) === 1);
    await page.locator("section.live-wireframe").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
    await shot(page, vp.name, "01-2d-source-lines-and-the-wall-count.png", "The shed's 2D source lines with the header giving the wall runs read");
    const framing = page.getByRole("button", { name: /^Framing/ }), interactive = page.getByRole("button", { name: "Interactive 3D" });
    if ((await framing.getAttribute("aria-pressed")) === "true") { await framing.click(); await page.waitForTimeout(1500); }
    if ((await interactive.getAttribute("aria-pressed")) !== "true") { await interactive.click(); await page.waitForTimeout(3000); }
    await page.locator("canvas").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
    await page.getByRole("button", { name: "Roof", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(300);
    await page.getByRole("button", { name: "Plan", exact: true }).first().click(); await page.waitForTimeout(1800);
    await shot(page, vp.name, "02-plan-view-of-the-traced-walls.png", "The shed's traced walls from above, roof hidden: the outline and its portal lines, no ladder of dashes", page.locator("canvas").first());
    await context.close();
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Dashed-lines red run failed as expected: ${evidence.failure}` : "Dashed-lines red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Dashed-lines PASS: ${evidence.runs.length} sizes, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
