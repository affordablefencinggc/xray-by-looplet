// Topic 4, wave 6: a site plan (slanted shapes, curves, no square walls) is refused in words that say what it is and what to do. Synthetic sheet only (../fixture/make-site.mjs). Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless,
// fresh profile per size, the pointer-lock guard in boot().
//   node plan-site-refusal.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { sitePlanPdf } from "../fixture/make-site.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-site-refusal-red${tag ? "-" + tag : ""}.json` : "plan-site-refusal.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.site-refusal/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace.py", "engine/python/xray/plan_trace_protocol.py"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic site plan", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    await openDrawing(page, "Site-Plan.pdf", "application/pdf", sitePlanPdf(), 3500);
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
    await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
    await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
    await page.waitForTimeout(1500);
    const text = clean(await page.locator("section.live-wireframe").first().innerText()).replace(/\s+/g, " ");
    note("no-3d-model-is-built", `section says: ${text.slice(0, 120)}`, /No automatic 3D plan model is available yet/.test(text));
    note("the-refusal-says-what-the-sheet-is", "the reason names the angles and a site or survey plan", /neither square to the page nor all tilted the same way/.test(text) && /site or survey plan/.test(text) && /curved segments/.test(text));
    note("the-refusal-says-what-to-do", "the reason names the 2D source lines and measuring in Takeoff", /The 2D source lines show everything on the sheet/.test(text) && /can be measured on it in Takeoff/.test(text) && /A 1:250 scale was read/.test(text));
    const wireframe = await page.getByRole("button", { name: "2D source lines" }).count();
    note("the-2d-source-lines-are-offered", `2D source lines buttons: ${wireframe}`, wireframe >= 1);
    await shot(page, vp.name, "01-site-plan-refusal.png", "A site plan is refused in words: what it is, why it is not read, and the 2D source lines and Takeoff as next steps");
    await page.getByRole("button", { name: "2D source lines" }).first().click();
    await page.waitForTimeout(2000);
    await shot(page, vp.name, "02-site-plan-2d-source-lines.png", "The 2D source lines show the whole sheet");
    await context.close();
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Site plan refusal red run failed as expected: ${evidence.failure}` : "Site plan refusal red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Site plan refusal PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
