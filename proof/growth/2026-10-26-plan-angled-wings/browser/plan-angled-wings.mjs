// Topic 4, wave 3 (angles): a block drawn at another angle than the rest of the plan is read, shown at its angle, left unframed, and the view says so. Synthetic sheets only (the
// plan-coverage generator: the house, and a separate block of four walls turned 30 degrees beside it). Visualise > Existing building visualisation, desktop 1280x800 and
// tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(). Real clicks, ctrl + wheel to zoom.
//   node plan-angled-wings.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-angled-wings-red${tag ? "-" + tag : ""}.json` : "plan-angled-wings.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.angled-wings/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace.py", "engine/python/xray/plan_trace_protocol.py", "src/studio/traceFraming.ts", "src/studio/planTraceNotes.ts", "src/studio/sourceBuilding.ts", "src/studio/LiveWireframeViewer.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

/** Ctrl + wheel over the visible 3D canvas, so the model fills the capture. */
async function zoom(page, times, deltaY = -400) {
  const box = await page.locator("canvas:visible").first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down("Control");
  for (let i = 0; i < times; i++) { await page.mouse.wheel(0, deltaY); await page.waitForTimeout(150); }
  await page.keyboard.up("Control");
  await page.waitForTimeout(800);
}
const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
const statusOf = async (page) => clean(await page.locator("section.live-wireframe .live-wireframe-status").first().innerText()).replace(/\s+/g, " ");
const framingParts = async (page) => {
  await page.waitForFunction(() => /(\d+) parts/.test(document.querySelector('[data-testid="live-trace-framing"]')?.textContent ?? ""), null, { timeout: 120000 });
  const match = /(\d+) parts/.exec(clean(await page.getByTestId("live-trace-framing").innerText()));
  return match ? Number(match[1]) : null;
};
const textOf = async (page, id) => ((await page.getByTestId(id).count()) ? clean(await page.getByTestId(id).innerText()).replace(/\s+/g, " ") : "");

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic house with a separate block turned 30 degrees", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    let plainParts = null;
    // The house alone: nothing about angles, framed as before.
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openDrawing(page, "House-Alone.pdf", "application/pdf", pdfFor({ style: "fill", thicknessMm: 90 }), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await waitForModel(page);
      plainParts = await framingParts(page);
      const status = await statusOf(page);
      note("the-house-alone-reads-8-walls-and-says-nothing-about-angles", `status: ${status.slice(0, 100)}; ${plainParts} framing parts; read notes: ${(await textOf(page, "live-trace-read-notes")) || "none"}`,
        /8 wall runs/.test(status) && plainParts > 0 && !/off the rest of the plan/.test(await textOf(page, "live-trace-read-notes")));
      await context.close();
    }
    // The house and the block at 30 degrees.
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openDrawing(page, "House-And-Block.pdf", "application/pdf", pdfFor({ style: "fill", thicknessMm: 90, wing: 30 }), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await waitForModel(page);
      const parts = await framingParts(page);
      const status = await statusOf(page);
      note("the-block-s-four-walls-are-counted", `status: ${status.slice(0, 110)}`, /12 wall runs/.test(status));
      const notes = await textOf(page, "live-trace-read-notes");
      note("the-view-says-which-walls-were-read-at-an-angle", `read notes: ${notes}`,
        /4 walls drawn about 30 degrees off the rest of the plan were read by turning the sheet back by that angle\. They are shown at their angle, with no roof over them, and are not framed\. The openings in them are not read\./.test(notes));
      note("the-block-adds-no-framing-members", `${parts} parts with the block, ${plainParts} for the house alone`, parts === plainParts);
      const framing = page.getByTestId("live-trace-framing-notes");
      if (await framing.count()) await framing.locator("summary").click();
      const framingText = await textOf(page, "live-trace-framing-notes");
      note("the-framing-says-4-walls-were-not-framed-and-why", `framing notes: ${framingText.slice(0, 260)}`,
        /4 walls are drawn at another angle than the rest of the plan and are shown as traced, not framed: the framing builds walls square to the plan's axes\./.test(framingText));
      await page.getByTestId("live-trace-read-notes").scrollIntoViewIfNeeded();
      await shot(page, vp.name, "01-notes.png", "The house with a block turned 30 degrees: the view says four walls were read at their angle and are not framed");
      await page.locator("section.live-wireframe canvas").first().scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(800);
      await zoom(page, vp.width < 900 ? 3 : 5);
      await shot(page, vp.name, "02-model.png", "The framed house, and beside it the block of four walls at its angle, solid because it is not framed, with no roof over it");
      await page.getByRole("button", { name: "Plan", exact: true }).first().click();
      await page.waitForTimeout(1500);
      await page.locator("section.live-wireframe canvas").first().scrollIntoViewIfNeeded().catch(() => {});
      await zoom(page, vp.width < 900 ? 2 : 3);
      await shot(page, vp.name, "03-plan-view.png", "The same model from above: the block stands at 30 degrees to the house's walls");
      await context.close();
    }
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Angled-wings red run failed as expected: ${evidence.failure}` : "Angled-wings red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Angled-wings PASS: ${evidence.runs.length} sizes, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
