// Topic 4: which sheet of a set is the plan. A roof plan whose roof sheeting is hundreds of parallel strokes reads, as paired lines, as hundreds of "walls"; it must not be the sheet the model is
// built from when the set has a floor plan. Synthetic sheets only (the plan-coverage generator: the house on page 1, a page titled PROPOSED ROOF PLAN with 2,400 parallel strokes on page 2).
// Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(). Real clicks.
//   node plan-sheet-choice.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-sheet-choice-red${tag ? "-" + tag : ""}.json` : "plan-sheet-choice.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.sheet-choice/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace_protocol.py", "src/studio/LiveWireframeViewer.tsx", "src/studio/planTraceNotes.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
const statusOf = async (page) => clean(await page.locator("section.live-wireframe .live-wireframe-status").first().innerText()).replace(/\s+/g, " ");

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic floor plan and a roof plan of parallel strokes", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    await openDrawing(page, "House-And-Roof-Plan.pdf", "application/pdf", pdfFor({ style: "fill", thicknessMm: 90, roofSheet: 2400 }), 4500);
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
    await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
    await waitForModel(page);
    await page.waitForTimeout(2500);
    const status = await statusOf(page);
    note("the-model-is-of-the-floor-plan-not-the-roof-plan", `status: ${status.slice(0, 140)}`, /Plan sheet 1 \| 8 wall runs/.test(status));
    const header = clean(await page.locator("section.live-wireframe").first().innerText()).replace(/\s+/g, " ");
    note("the-header-names-page-1-of-2", `header: ${header.slice(0, 120)}`, /Plan sheet 1 of 2/.test(header));
    note("the-roof-plan-is-not-offered-as-a-floor", "no floors offer", (await page.getByTestId("live-trace-floors").count()) === 0);
    await shot(page, vp.name, "01-floor-plan-chosen.png", "A set of a floor plan and a roof plan of 2,400 strokes: the model is of the floor plan, 8 wall runs");
    await page.getByLabel("Source page").selectOption("2");
    await page.waitForTimeout(500);
    await waitForModel(page);
    await page.waitForTimeout(2500);
    const roof = await statusOf(page);
    note("choosing-the-roof-plan-reads-it-as-asked-and-says-how-many-walls", `status: ${roof.slice(0, 140)}`, /Plan sheet 2 \| \d{3} wall runs/.test(roof));
    await shot(page, vp.name, "02-roof-plan-chosen-by-the-person.png", "Choosing page 2 in Source page reads the roof plan as asked: hundreds of wall runs, which is the number that used to win");
    await context.close();
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Sheet-choice red run failed as expected: ${evidence.failure}` : "Sheet-choice red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Sheet-choice PASS: ${evidence.runs.length} sizes, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
