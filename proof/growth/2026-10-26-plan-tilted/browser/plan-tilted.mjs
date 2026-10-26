// Topic 4, wave 3: a plan drawn tilted on the sheet is turned back to square, read, and said so. Synthetic plans only (the plan-coverage
// generator: the same house turned 15 and 45 degrees about the house centre). Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless,
// fresh profile per size, the pointer-lock guard in boot().
//   node plan-tilted.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-tilted-red${tag ? "-" + tag : ""}.json` : "plan-tilted.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.tilted/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace.py", "engine/python/xray/plan_trace_protocol.py", "src/studio/planTraceNotes.ts", "src/studio/sourceBuilding.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const PLANS = [
  { key: "t15", name: "House-Turned-15.pdf", angle: 15, note: "about 15 degrees off square", caption: "The house turned 15 degrees on the sheet: read, and the view says it was turned back to square" },
  { key: "t45", name: "House-Turned-45.pdf", angle: 45, note: "about 45 degrees off square", caption: "The house turned 45 degrees on the sheet: read the same way" },
];

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic house turned on the sheet", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    for (const [index, plan] of PLANS.entries()) {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openDrawing(page, plan.name, "application/pdf", pdfFor({ style: "fill", thicknessMm: 90, angle: plan.angle }), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
      await page.waitForTimeout(1500);
      const status = clean(await page.locator("section.live-wireframe .live-wireframe-status").first().innerText().catch(() => "")).replace(/\s+/g, " ");
      note(`${plan.key}-the-turned-plan-is-read`, `status: ${status.slice(0, 170)}`, /8 wall runs/.test(status) && /3 openings/.test(status));
      const said = clean(await page.getByTestId("live-trace-read-notes").innerText().catch(() => "")).replace(/\s+/g, " ");
      note(`${plan.key}-the-view-says-it-was-turned-back`, `read note: ${said || "none"}`, said.includes(plan.note) && /turned back to square/.test(said));
      await page.locator("section.live-wireframe canvas").first().scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(1500);
      await shot(page, vp.name, `0${index + 1}-${plan.key}.png`, plan.caption);
      await context.close();
    }
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Tilted plans red run failed as expected: ${evidence.failure}` : "Tilted plans red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Tilted plans PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
