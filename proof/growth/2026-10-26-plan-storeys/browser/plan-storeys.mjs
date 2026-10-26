// Topic 4, wave 5: two plan sheets the person says are floors are stacked. Synthetic sheets only (the plan-coverage generator: the house on sheet 1 and its four outer walls as a
// first-floor plan on sheet 2). Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot().
//   node plan-storeys.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-storeys-red${tag ? "-" + tag : ""}.json` : "plan-storeys.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.storeys/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace.py", "engine/python/xray/plan_trace_protocol.py", "src/studio/planTraceFloors.ts", "src/studio/LiveWireframeViewer.tsx", "src/studio/planTrace.ts", "src/lib/planTrace.server.ts", "src/studio/traceFraming.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

/** Ctrl + wheel over the visible 3D canvas, so the stacked floors fill the capture. */
async function zoomIn(page) {
  const box = await page.locator("canvas:visible").first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down("Control");
  for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, -400); await page.waitForTimeout(150); }
  await page.keyboard.up("Control");
  await page.waitForTimeout(800);
}
const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
const statusOf = async (page) => clean(await page.locator("section.live-wireframe .live-wireframe-status").first().innerText()).replace(/\s+/g, " ");

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic ground floor and first-floor sheets", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    // A set of two plan sheets: offered, stacked, shown, and put back.
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openDrawing(page, "House-Two-Floors.pdf", "application/pdf", pdfFor({ style: "fill", thicknessMm: 90, upperFloors: 1 }), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await waitForModel(page);
      await page.waitForTimeout(1500);
      const offer = clean(await page.getByTestId("live-trace-floors").innerText().catch(() => "")).replace(/\s+/g, " ");
      note("the-other-plan-sheet-is-offered-as-a-floor", `offer: ${offer}`, /Page 2 also reads as a plan \(4 walls\)\./.test(offer) && /Stack page 2 as the first floor/.test(offer));
      const before = await statusOf(page);
      note("one-sheet-is-the-default", `status: ${before.slice(0, 120)}`, /8 wall runs/.test(before));
      await shot(page, vp.name, "01-offered.png", "Two plan sheets: the model is of the ground floor, and the second sheet is offered as the first floor");
      await page.getByTestId("live-trace-stack-2").click();
      await page.waitForSelector('[data-testid="live-trace-unstack"]', { timeout: 120000 });
      await waitForModel(page);
      await page.waitForTimeout(2500);
      const stacked = clean(await page.getByTestId("live-trace-floors").innerText()).replace(/\s+/g, " ");
      note("the-floors-are-stacked-and-the-view-says-which", `floors: ${stacked}`, /Floors, ground first: page 1 \(ground floor\), page 2 \(first floor\)\./.test(stacked) && /3 m apart/.test(stacked) && /Only the ground floor is framed/.test(stacked));
      const status = await statusOf(page);
      note("the-stacked-model-has-both-floors-walls", `status: ${status.slice(0, 140)}`, /12 wall runs/.test(status));
      const framing = page.getByTestId("live-trace-framing-notes");
      if (await framing.count()) await framing.locator("summary").click();
      const framingText = (await framing.count()) ? clean(await framing.innerText()).replace(/\s+/g, " ") : "";
      note("framing-says-only-the-ground-floor-is-framed", `framing notes: ${framingText.slice(0, 200)}`, /Only the ground floor is framed: the 4 walls on the upper floors are shown as traced, not framed\./.test(framingText));
      await page.getByTestId("live-trace-floors").scrollIntoViewIfNeeded();
      await shot(page, vp.name, "02-stacked-top.png", "The two sheets stacked: the view names the floors and says only the ground floor is framed");
      await page.getByTestId("live-trace-framing").click();       // the plain model, with both floors
      await page.waitForTimeout(1500);
      await page.locator("section.live-wireframe canvas").first().scrollIntoViewIfNeeded().catch(() => {});
      await zoomIn(page);
      await shot(page, vp.name, "03-stacked-model.png", "The stacked model: the ground floor's walls and the first floor above them, one roof on top");
      await page.getByTestId("live-trace-unstack").scrollIntoViewIfNeeded();
      await page.getByTestId("live-trace-unstack").click();
      await waitForModel(page);
      await page.waitForTimeout(1500);
      const back = await statusOf(page);
      note("back-to-one-sheet-restores-the-single-floor-model", `status: ${back.slice(0, 120)}`, /8 wall runs/.test(back) && (await page.getByTestId("live-trace-unstack").count()) === 0);
      await context.close();
    }
    // A single plan sheet offers nothing.
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openDrawing(page, "House-One-Floor.pdf", "application/pdf", pdfFor({ style: "fill", thicknessMm: 90 }), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await waitForModel(page);
      await page.waitForTimeout(1500);
      note("a-single-plan-sheet-offers-nothing", "no floors block", (await page.getByTestId("live-trace-floors").count()) === 0);
      await context.close();
    }
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Storeys red run failed as expected: ${evidence.failure}` : "Storeys red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Storeys PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
