// A PDF over the 30 MB that automatic 3D tracing reads: the person is told its size, the limit and what to do. The PDF is the public 71 MB civil sample in this repository
// (public/sources/thornton-materials/thornton-civil.pdf, 35 sheets), opened by path (the file chooser refuses a 71 MB buffer). Visualise > Existing building visualisation,
// desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(). Real clicks.
//   node big-pdf.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `big-pdf-red${tag ? "-" + tag : ""}.json` : "big-pdf.json");
const evidence = makeEvidence({ schema: "xray.big-pdf-words/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/liveWireframe.ts", "src/studio/planTrace.ts", "src/studio/SourceBuildingViewer.tsx", "src/studio/LiveWireframeViewer.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const pdfPath = join(repoRoot, "public/sources/thornton-materials/thornton-civil.pdf");

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "public 71 MB civil sample, 35 sheets", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles(pdfPath);
    await page.waitForFunction(() => /PROJECT SHEETS\s*35/i.test(document.body.innerText) || /Sheet 35/.test(document.body.innerText), null, { timeout: 120000 });
    note("the-71-mb-pdf-opens-in-drawings-with-its-35-sheets", "the Drawings page lists Sheet 35");
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
    await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
    await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
    await page.waitForTimeout(2500);
    const text = clean(await page.locator("section.live-wireframe").first().innerText()).replace(/\s+/g, " ");
    note("the-tracing-words-give-the-size-the-limit-and-what-to-do", `reason: ${text.slice(text.indexOf("This PDF is"), text.indexOf("This PDF is") + 330)}`,
      /This PDF is 71 MB, and automatic 3D tracing reads PDFs up to 30 MB\. To see it in 3D, print or export just the plan sheets you need as a smaller PDF and open that one\. The drawing itself still opens in Drawings and can be measured in Takeoff\./.test(text));
    note("the-2d-source-lines-say-the-same-limit-briefly", "the outline line", /The 2D source lines could not be generated either: This PDF is 71 MB, and the 2D source lines read PDFs up to 30 MB too\./.test(text));
    note("nothing-says-the-format-is-not-connected-or-promises-source-lines", "no old words; the status line does not promise the 2D source lines", !/this format is not connected/.test(text) && !/the 2D source lines remain available/.test(text));
    await shot(page, vp.name, "01-existing-building-visualisation.png", "A 71 MB PDF in Visualise: its size, the 30 MB limit and what to do, and the same limit for the 2D source lines");
    const unavailable = clean(await page.getByTestId("live-trace-source-unavailable").innerText().catch(() => "")).replace(/\s+/g, " ");
    note("the-line-above-the-view-says-the-size-too", `line above the view: ${unavailable.slice(0, 260)}`, /^This PDF is 71 MB, and automatic 3D tracing reads PDFs up to 30 MB\. To see it in 3D/.test(unavailable));
    await context.close();
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Big-pdf red run failed as expected: ${evidence.failure}` : "Big-pdf red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Big-pdf PASS: ${evidence.runs.length} sizes, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
