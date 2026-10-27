// A roof slope drew black after the viewer went from its transparent (wireframe) state to solid, because the double-sided material kept the shader three.js had compiled for the
// transparent pass. The case: the third sheet of a synthetic three-storey set, in the framing view, read from the canvas pixels (near-black pixels on a lit roof: none), first as the
// view opens and again after the person switches Wireframe on and back to Solid. Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless, fresh
// profile per size, the pointer-lock guard in boot(). Real clicks.
//   node material-refresh.mjs <base url> [--expect-red] [--tag=name]
// With --tag and no --expect-red the run is green but written beside the others under that name (used for the run with the outward winding switched off, so the roof is a slope
// the viewer must light from the back).
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, `material-refresh${red ? "-red" : ""}${tag ? "-" + tag : ""}.json`);
const evidence = makeEvidence({ schema: "xray.viewer-material-refresh/v1", baseUrl, mode: red ? "red" : tag ? "variant" : "green", repoRoot,
  sourcePaths: ["src/studio/SourceModelViewer.tsx", "src/studio/materialTransparency.ts", "src/studio/planTrace.ts"] });
const shot = shotWriter({ packageDir, evidence, red: red || Boolean(tag), redDir: tag ? `runs-${red ? "red-" : ""}${tag}` : "runs-red" });

const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 170000 });
/** The count of near-black pixels in the canvas: a lit roof leaves none. */
const darkPixels = (page) => page.evaluate(() => {
  const c = document.querySelector("canvas"); const w = c.width, h = c.height, o = document.createElement("canvas"); o.width = w; o.height = h;
  const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0); const d = x.getImageData(0, 0, w, h).data; let dark = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 45 && d[i + 1] < 45 && d[i + 2] < 45) dark++;
  return { w, h, dark };
});

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic three-storey set, third sheet", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    await openDrawing(page, "Set.pdf", "application/pdf", pdfFor({ style: "fill", thicknessMm: 90, upperFloors: 3 }), 4500);
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
    await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
    await waitForModel(page); await page.waitForTimeout(1500);
    await page.getByLabel("Source page").selectOption("3"); await page.waitForTimeout(500); await waitForModel(page); await page.waitForTimeout(3500);
    await page.locator("canvas").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
    const opened = await darkPixels(page);
    note("the-roof-is-lit-as-the-view-opens", `${opened.dark} near-black pixels in a ${opened.w}x${opened.h} canvas (a lit roof leaves fewer than 300)`, opened.dark < 300);
    await shot(page, vp.name, "01-roof-as-the-view-opens.png", "The framing view of the third sheet as it opens: the roof is lit", page.locator("canvas").first());
    await page.getByRole("button", { name: "Wireframe", exact: true }).first().click(); await page.waitForTimeout(1200);
    const wire = await darkPixels(page);
    note("wireframe-draws-no-black-either", `${wire.dark} near-black pixels in wireframe`, wire.dark < 300);
    await page.getByRole("button", { name: "Solid", exact: true }).first().click(); await page.waitForTimeout(1500);
    const solid = await darkPixels(page);
    note("the-roof-is-lit-again-after-wireframe-and-back-to-solid", `${solid.dark} near-black pixels after Wireframe and back to Solid`, solid.dark < 300);
    await shot(page, vp.name, "02-roof-after-wireframe-and-back-to-solid.png", "The same view after Wireframe and back to Solid: the roof is lit on both slopes", page.locator("canvas").first());
    await context.close();
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Material-refresh red run failed as expected: ${evidence.failure}` : "Material-refresh red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Material-refresh PASS: ${evidence.runs.length} sizes, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
