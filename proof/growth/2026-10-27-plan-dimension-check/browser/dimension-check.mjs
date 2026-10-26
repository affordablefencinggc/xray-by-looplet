// The traced model is checked against the overall dimensions the sheet prints, and the view says so when they agree. Synthetic sheets only (the plan-coverage generator's house, 22,579 x
// 15,523 mm at 1:100): one that prints the house's own overall dimensions, one that prints two that are not, and one that prints none. Visualise > Existing building visualisation, desktop
// 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(). Real clicks.
//   node dimension-check.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `dimension-check-red${tag ? "-" + tag : ""}.json` : "dimension-check.json");
const evidence = makeEvidence({ schema: "xray.plan-dimension-check/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/dimension_strings.py", "engine/python/xray/plan_trace.py", "engine/python/xray/source_wireframe.py", "src/studio/planTraceNotes.ts", "src/studio/LiveWireframeViewer.tsx", "src/studio/sourceBuilding.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 170000 });
const openInVisualise = async (page, name, pdf) => {
  await openDrawing(page, name, "application/pdf", pdf, 4500);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
  await waitForModel(page);
  await page.waitForTimeout(2000);
};
const SAYS = "The sheet's own dimensions agree with the model: it is 22.58 m wide (the sheet prints 22580) and 15.52 m deep (the sheet prints 15520). That confirms the drawing scale across the sheet and down it. Heights are not checked.";

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic house printing its overall dimensions, wrong ones, and none", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openInVisualise(page, "Dimensions.pdf", pdfFor({ style: "fill", dimensions: true }));
      const line = page.getByTestId("live-trace-dimension-check");
      note("a-sheet-printing-the-houses-dimensions-says-they-agree", `lines shown: ${await line.count()}`, (await line.count()) === 1);
      const text = clean(await line.innerText()).replace(/\s+/g, " ");
      note("the-line-gives-both-figures-and-what-it-does-not-check", `says: ${text}`, text === SAYS);
      await line.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
      await shot(page, vp.name, "01-dimensions-agree.png", "A sheet that prints 22580 and 15520: the view says the model agrees with both and gives the figures");
      await context.close();
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    }
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openInVisualise(page, "Other-Dimensions.pdf", pdfFor({ style: "fill", dimensions: "wrong" }));
      const text = clean(await page.locator("section.live-wireframe").first().innerText()).replace(/\s+/g, " ");
      note("a-sheet-printing-other-numbers-confirms-nothing-and-is-still-read", `dimension lines: ${await page.getByTestId("live-trace-dimension-check").count()}; says: ${text.slice(0, 110)}`,
        (await page.getByTestId("live-trace-dimension-check").count()) === 0 && /8 wall runs/.test(text) && !/own dimensions agree/.test(text));
      await shot(page, vp.name, "02-other-dimensions-say-nothing.png", "A sheet that prints 18000 and 9000: the model is read as before and the view makes no claim about the dimensions");
      await context.close();
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    }
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openInVisualise(page, "No-Dimensions.pdf", pdfFor({ style: "fill" }));
      const text = clean(await page.locator("section.live-wireframe").first().innerText()).replace(/\s+/g, " ");
      note("a-sheet-printing-no-dimensions-says-nothing-about-them", `dimension lines: ${await page.getByTestId("live-trace-dimension-check").count()}`,
        (await page.getByTestId("live-trace-dimension-check").count()) === 0 && /8 wall runs/.test(text));
      await context.close();
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Dimension-check red run failed as expected: ${evidence.failure}` : "Dimension-check red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Dimension-check PASS: ${evidence.runs.length} sizes, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
