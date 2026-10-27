// Topic 4: a door against a corner (wall on one side only along its own line) is found when the tag printed beside it states its width. Synthetic sheets only (the plan-coverage
// generator: the house whose top wall starts 917 mm from the left wall, with and without the tag "870 @ 2040"). Visualise > Existing building visualisation, desktop 1280x800 and
// tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot(). Real clicks.
//   node plan-corner-doors.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-corner-doors-red${tag ? "-" + tag : ""}.json` : "plan-corner-doors.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.corner-doors/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace.py", "src/studio/planTraceNotes.ts", "src/studio/sourceBuilding.ts", "src/studio/LiveWireframeViewer.tsx", "src/studio/traceFraming.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
const textOf = async (page, id) => ((await page.getByTestId(id).count()) ? clean(await page.getByTestId(id).innerText()).replace(/\s+/g, " ") : "");
const statusOf = async (page) => clean(await page.locator("section.live-wireframe .live-wireframe-status").first().innerText()).replace(/\s+/g, " ");
const openInVisualise = async (page, name, pdf) => {
  await openDrawing(page, name, "application/pdf", pdf, 3500);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
  await waitForModel(page);
  await page.waitForFunction(() => /\d+ parts/.test(document.querySelector('[data-testid="live-trace-framing"]')?.textContent ?? ""), null, { timeout: 120000 });
  await page.waitForTimeout(1200);
};

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic house with a door against a corner", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    // The door has its tag: found.
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openInVisualise(page, "Corner-Door-Tagged.pdf", pdfFor({ style: "fill", thicknessMm: 90, cornerDoor: "tag" }));
      const status = await statusOf(page);
      note("the-door-against-the-corner-is-an-opening-of-the-model", `status: ${status.slice(0, 130)}`, /7 wall runs \| 3 openings \(1 door, 0 windows, 2 not classified\)/.test(status));
      const openings = await textOf(page, "live-trace-openings");
      note("the-view-says-the-door-was-found-because-its-tag-pointed-to-it", `openings: ${openings.slice(0, 420)}`,
        /1 of the 1 window and door tags on the sheet sit at an opening and give it its size\. 1 of those openings stands against the side of a wall that crosses its line, with wall on one side only along it: found only because a tag pointed to it\./.test(openings)
        && !/too short for the usual reading/.test(openings));
      const framing = page.getByTestId("live-trace-framing-notes");
      if (await framing.count()) await framing.locator("summary").click();
      const framingText = await textOf(page, "live-trace-framing-notes");
      note("the-framing-still-says-the-door-was-not-framed-and-why", `framing notes: ${framingText.slice(0, 300)}`, /was not framed: it does not sit in or between wall pieces on one line, so there is no wall to put it in/.test(framingText));
      await page.getByTestId("live-trace-openings").scrollIntoViewIfNeeded();
      await shot(page, vp.name, "01-door-found.png", "The house with a door against a corner: three openings, the corner door one of them, and the line saying how it was found");
      await page.locator("section.live-wireframe canvas").first().scrollIntoViewIfNeeded().catch(() => {});
      await page.getByRole("button", { name: "Plan", exact: true }).first().click();
      await page.waitForTimeout(1500);
      await shot(page, vp.name, "02-plan-view.png", "The same model from above");
      await context.close();
    }
    // The same house without the tag: the gap is not guessed.
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openInVisualise(page, "Corner-Door-Untagged.pdf", pdfFor({ style: "fill", thicknessMm: 90, cornerDoor: "none" }));
      const status = await statusOf(page);
      note("without-a-tag-the-gap-is-not-guessed", `status: ${status.slice(0, 130)}`, /7 wall runs \| 2 openings/.test(status));
      note("without-a-tag-nothing-is-said-about-tags", "no tag line", !/tags on the sheet/.test(await textOf(page, "live-trace-openings")));
      await context.close();
    }
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Corner-doors red run failed as expected: ${evidence.failure}` : "Corner-doors red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Corner-doors PASS: ${evidence.runs.length} sizes, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
