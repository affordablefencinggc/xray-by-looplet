// Topic 4, waves 6 and 7: a sheet too detailed to read is refused in words, and a drawing set too big to read at once is read from its most plan-like sheets and says how many
// were not checked. Synthetic sheets only (the plan-coverage generator: the house and tiny hollow squares that are not walls). Visualise > Existing building visualisation,
// desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(). Real clicks.
//   node plan-limits.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-limits-red${tag ? "-" + tag : ""}.json` : "plan-limits.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.limits/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace_protocol.py", "engine/python/xray/plan_trace.py", "src/studio/planTraceNotes.ts", "src/studio/LiveWireframeViewer.tsx", "src/lib/planTrace.server.ts", "src/studio/planTrace.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 170000 });
const sectionText = async (page) => clean(await page.locator("section.live-wireframe").first().innerText()).replace(/\s+/g, " ");
const openInVisualise = async (page, name, pdf) => {
  await openDrawing(page, name, "application/pdf", pdf, 4500);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
  await waitForModel(page);
  await page.waitForTimeout(1500);
};

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic house with busy sheets", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    // One sheet with more shapes than the trace reads.
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openInVisualise(page, "Too-Detailed.pdf", pdfFor({ style: "fill", thicknessMm: 90, noiseShapes: 61000 }));
      const text = await sectionText(page);
      note("no-3d-model-is-built", `section says: ${text.slice(0, 120)}`, /No automatic 3D plan model is available yet/.test(text));
      note("the-refusal-says-which-sheet-how-many-shapes-and-the-limit", `reason: ${text.slice(text.indexOf("Page 1"), text.indexOf("Page 1") + 160)}`,
        /Page 1 is too detailed to read as a plan: it has 61,008 drawing shapes and the 3D trace reads at most 60,000 on one sheet\./.test(text));
      note("the-refusal-says-what-to-do", "the reason names printing the plan alone, Takeoff, Design and the drawing in Drawings",
        /on its own from the CAD program/.test(text) && /measure it in Takeoff/.test(text) && /Design > Architectural workspace/.test(text) && /The drawing itself still opens in Drawings/.test(text));
      note("the-refusal-does-not-blame-the-scale", "no 'scale' in the reason apart from setting it for Takeoff", !/scale (was|is) (wrong|not)/i.test(text) && !/Set and verify the scale/.test(text));
      await page.waitForFunction(() => /drawing shapes, more than one answer can carry/.test(document.querySelector("section.live-wireframe")?.textContent ?? ""), null, { timeout: 90000 }).catch(() => {});
      const after = await sectionText(page);
      const drawn = await page.locator("section.live-wireframe svg path").count();
      note("the-2d-source-lines-show-the-longest-shapes-and-say-how-many-were-left-out", `after the outline came: ${drawn} paths drawn; ${after.slice(after.indexOf("This sheet has 61"), after.indexOf("This sheet has 61") + 220)}`,
        /This sheet has 61,008 drawing shapes, more than one answer can carry, so the [\d,]+ shortest are left out: none of them reaches further than 0\.6 points on the page \(text outlines, hatching and small symbols go first\)\. The [\d,]+ longest are drawn\./.test(after)
        && drawn > 20000 && /the 2D source lines remain available/.test(after) && !/could not be generated/.test(after));
      await shot(page, vp.name, "01-too-detailed.png", "A sheet of 61,008 shapes is refused in words (which sheet, how many shapes, the limit, what to do), and its 2D source lines are drawn from the longest shapes with a note of how many were left out");
      await context.close();
    }
    // A set of four plan sheets that is too big for the extractor to hold at once.
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openInVisualise(page, "Big-Set.pdf", pdfFor({ style: "fill", thicknessMm: 90, upperFloors: 3, noiseShapes: 55000 }));
      const text = await sectionText(page);
      const line = await page.getByTestId("live-trace-sheets-not-read").innerText().catch(() => "");
      note("the-model-is-read-from-the-first-sheets", `status: ${text.slice(0, 120)}`, /Plan sheet 1/.test(text) && /8 wall runs/.test(text));
      note("the-view-says-how-many-sheets-were-not-checked-and-what-to-do", `line: ${clean(line).replace(/\s+/g, " ")}`,
        /This model is of one sheet: 2 more sheets that have a scale were not checked because the set was too big to read in one go\. If one of them is the plan you want, choose its page in Source page\./.test(clean(line).replace(/\s+/g, " ")));
      await page.getByTestId("live-trace-sheets-not-read").scrollIntoViewIfNeeded();
      await shot(page, vp.name, "02-big-set.png", "A four-sheet set of busy sheets: the model of the first sheet, and the line saying two more sheets were not checked");
      await page.getByLabel("Source page").selectOption("3");
      await page.waitForTimeout(500);
      await waitForModel(page);
      await page.waitForTimeout(2500);
      const third = await sectionText(page);
      note("choosing-a-page-the-set-was-not-read-for-reads-it-alone", `status: ${third.slice(0, 140)}`, /Plan sheet 3/.test(third) && /4 wall runs/.test(third));
      note("a-page-chosen-alone-says-nothing-about-sheets-not-checked", "no sheets-not-read line", (await page.getByTestId("live-trace-sheets-not-read").count()) === 0);
      await page.locator("section.live-wireframe").first().scrollIntoViewIfNeeded();
      await shot(page, vp.name, "03-third-sheet-alone.png", "Choosing page 3 in Source page reads that sheet alone");
      await context.close();
    }
    // An ordinary busy sheet that fits is read and says nothing about limits.
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openInVisualise(page, "Busy-But-Fits.pdf", pdfFor({ style: "fill", thicknessMm: 90, noiseShapes: 20000 }));
      const text = await sectionText(page);
      note("a-busy-sheet-that-fits-is-read-and-says-nothing-about-limits", `status: ${text.slice(0, 120)}`, /8 wall runs/.test(text) && !/too detailed|not checked/.test(text) && (await page.getByTestId("live-trace-sheets-not-read").count()) === 0);
      await context.close();
    }
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Limits red run failed as expected: ${evidence.failure}` : "Limits red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Limits PASS: ${evidence.runs.length} sizes, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
