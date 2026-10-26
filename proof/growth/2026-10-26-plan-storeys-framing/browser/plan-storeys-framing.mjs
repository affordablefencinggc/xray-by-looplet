// Topic 4, wave 5 (framing): the walls of every stacked floor are framed on their own floor. Synthetic sheets only (the plan-coverage generator: the house on sheet 1 and its four
// outer walls as a first-floor plan on sheet 2). Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock
// guard in boot(). Real pointer events (button clicks, a mouse drag to orbit, ctrl + wheel to zoom).
//   node plan-storeys-framing.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, dragOn, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-storeys-framing-red${tag ? "-" + tag : ""}.json` : "plan-storeys-framing.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.storeys-framing/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/traceFraming.ts", "src/studio/LiveWireframeViewer.tsx", "src/studio/planTraceFloors.ts", "engine/python/xray/plan_trace.py", "engine/python/xray/plan_trace_protocol.py"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

/** Ctrl + wheel over the visible 3D canvas, so the stacked floors fill the capture. */
async function zoomIn(page, times = 5) {
  const box = await page.locator("canvas:visible").first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down("Control");
  for (let i = 0; i < times; i++) { await page.mouse.wheel(0, -400); await page.waitForTimeout(150); }
  await page.keyboard.up("Control");
  await page.waitForTimeout(800);
}
const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
const statusOf = async (page) => clean(await page.locator("section.live-wireframe .live-wireframe-status").first().innerText()).replace(/\s+/g, " ");
/** The framing button's part count once framing has finished ("Framing | 313 parts" or "Show framing | 313 parts"), else null. */
const framingParts = async (page) => {
  const text = clean(await page.getByTestId("live-trace-framing").innerText().catch(() => ""));
  const match = /\| (\d+) parts/.exec(text);
  return match ? Number(match[1]) : null;
};
const waitForFramingParts = async (page, differentFrom = null) => {
  // A framing that never changes is a result too (the check that follows names it), so a timeout is not an error here.
  await page.waitForFunction((other) => {
    const button = document.querySelector('[data-testid="live-trace-framing"]');
    const match = /(\d+) parts/.exec(button?.textContent ?? "");
    return Boolean(match) && Number(match[1]) !== other;
  }, differentFrom, { timeout: 120000 }).catch(() => {});
  return framingParts(page);
};

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic ground floor and first-floor sheets", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    // A set of two plan sheets: framed as one floor, stacked, framed again on both floors, put back.
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openDrawing(page, "House-Two-Floors.pdf", "application/pdf", pdfFor({ style: "fill", thicknessMm: 90, upperFloors: 1 }), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await waitForModel(page);
      const oneSheet = await waitForFramingParts(page);
      note("one-sheet-is-framed-as-before", `framing button reads ${oneSheet} parts`, oneSheet !== null && oneSheet > 0);
      await page.getByTestId("live-trace-stack-2").click();
      await page.waitForSelector('[data-testid="live-trace-unstack"]', { timeout: 120000 });
      await waitForModel(page);
      const stackedParts = await waitForFramingParts(page, oneSheet);
      const stacked = clean(await page.getByTestId("live-trace-floors").innerText()).replace(/\s+/g, " ");
      note("the-view-says-which-floors-and-no-longer-says-only-the-ground-floor", `floors: ${stacked}`, /Floors, ground first: page 1 \(ground floor\), page 2 \(first floor\)\./.test(stacked) && /3 m apart/.test(stacked) && /Framing puts each floor's walls on that floor/.test(stacked) && !/Only the ground floor is framed/.test(stacked));
      const status = await statusOf(page);
      note("the-stacked-model-has-both-floors-walls", `status: ${status.slice(0, 140)}`, /12 wall runs/.test(status));
      note("framing-the-stacked-floors-makes-more-parts-than-the-ground-floor-alone", `ground floor sheet ${oneSheet} parts, both floors ${stackedParts} parts`, stackedParts !== null && stackedParts > oneSheet);
      const body = clean(await page.locator("body").innerText()).replace(/\s+/g, " ");
      note("nothing-says-the-upper-floors-were-left-unframed", "no 'Only the ground floor is framed' and no 'upper floors ... not framed' anywhere on the screen", !/Only the ground floor is framed/.test(body) && !/upper floors? (is|are) shown as traced, not framed/.test(body));
      const framing = page.getByTestId("live-trace-framing-notes");
      const framingText = (await framing.count()) ? (await framing.locator("summary").click(), clean(await framing.innerText()).replace(/\s+/g, " ")) : "";
      note("the-framing-notes-name-no-wall-of-the-first-floor", `framing notes: ${framingText ? framingText.slice(0, 200) : "none"}`, !/floor2-wall/.test(framingText));
      await page.getByTestId("live-trace-floors").scrollIntoViewIfNeeded();
      await shot(page, vp.name, "01-stacked-top.png", "The two sheets stacked and framed: the view names the floors, and the framing button counts the parts of both floors");
      await page.locator("section.live-wireframe canvas").first().scrollIntoViewIfNeeded().catch(() => {});
      await zoomIn(page, vp.width < 900 ? 1 : 4);
      await shot(page, vp.name, "02-framed-from-above.png", "Both floors framed, seen from above: the first floor's framing stands over the ground floor's, one roof on top");
      await dragOn(page, "section.live-wireframe canvas:visible", 0, -45);
      await page.waitForTimeout(1200);
      await shot(page, vp.name, "03-framed-from-the-side.png", "After dragging the model to a lower viewpoint: the first floor's framing stands one level height above the ground floor's");
      await page.getByTestId("live-trace-unstack").scrollIntoViewIfNeeded();
      await page.getByTestId("live-trace-unstack").click();
      await waitForModel(page);
      const back = await waitForFramingParts(page, stackedParts);
      note("back-to-one-sheet-frames-exactly-as-it-did-before-stacking", `parts ${back} (before stacking ${oneSheet})`, back === oneSheet);
      await context.close();
    }
    // A single plan sheet: framed, nothing offered.
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openDrawing(page, "House-One-Floor.pdf", "application/pdf", pdfFor({ style: "fill", thicknessMm: 90 }), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await waitForModel(page);
      const parts = await waitForFramingParts(page);
      note("a-single-plan-sheet-is-framed-and-offers-no-floors", `${parts} parts, floors block count ${await page.getByTestId("live-trace-floors").count()}`, parts > 0 && (await page.getByTestId("live-trace-floors").count()) === 0);
      await context.close();
    }
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Storeys-framing red run failed as expected: ${evidence.failure}` : "Storeys-framing red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Storeys-framing PASS: ${evidence.runs.length} sizes, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
