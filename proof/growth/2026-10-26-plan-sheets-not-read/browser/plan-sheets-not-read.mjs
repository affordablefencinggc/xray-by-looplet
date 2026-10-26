// Topic 4, wave 7: the status line says how many sheets of the drawing were not read for want of a verified scale. Synthetic sheets only (the plan-coverage generator: the house on sheet 1 and three note sheets with no printed scale). Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless,
// fresh profile per size, the pointer-lock guard in boot().
//   node plan-sheets-not-read.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-sheets-not-read-red${tag ? "-" + tag : ""}.json` : "plan-sheets-not-read.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.sheets-not-read/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace_protocol.py", "src/studio/planTraceNotes.ts", "src/studio/LiveWireframeViewer.tsx", "src/studio/planTrace.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const SETS = [
  { key: "four", name: "House-With-Three-Note-Sheets.pdf", extraSheets: 3, expect: "3 of the 4 sheets have no verified scale and were not read", caption: "A plan and three note sheets with no printed scale: the status line says three of the four sheets were not read" },
  { key: "one", name: "House-Only.pdf", extraSheets: 0, expect: null, caption: "A single plan sheet: nothing is said about unread sheets" },
];

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic house with and without note sheets", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    for (const [index, set] of SETS.entries()) {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openDrawing(page, set.name, "application/pdf", pdfFor({ style: "fill", thicknessMm: 90, extraSheets: set.extraSheets }), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
      await page.waitForTimeout(1500);
      const status = clean(await page.locator("section.live-wireframe .live-wireframe-status").first().innerText().catch(() => "")).replace(/\s+/g, " ");
      note(`${set.key}-the-plan-is-read`, `status: ${status.slice(0, 190)}`, /8 wall runs/.test(status));
      const top = clean(await page.getByTestId("live-trace-sheets-not-read").innerText().catch(() => "")).replace(/\s+/g, " ");
      if (set.expect) {
        note(`${set.key}-the-status-line-counts-the-unread-sheets`, `status says: ${set.expect}`, status.includes(set.expect));
        note(`${set.key}-the-top-of-the-model-says-so-and-what-to-do`, `note at the top: ${top}`, top.includes(set.expect) && /another floor, set its scale in Takeoff and regenerate/.test(top));
      } else {
        note(`${set.key}-nothing-is-said-about-unread-sheets`, "no sheets-not-read wording", !/were not read|was not read/.test(status) && top === "");
      }
      await page.locator("section.live-wireframe").first().scrollIntoViewIfNeeded().catch(() => {});
      await shot(page, vp.name, `0${index + 1}-${set.key}.png`, set.caption);
      await context.close();
    }
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Sheets-not-read red run failed as expected: ${evidence.failure}` : "Sheets-not-read red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Sheets not read PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
