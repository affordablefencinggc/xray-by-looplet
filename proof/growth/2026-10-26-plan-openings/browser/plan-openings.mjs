// Topic 4, wave 4: the openings of a traced model are told apart. A door is an opening a swing arc sits on; the rest are not classified, never guessed.
// Synthetic plans only (the plan-coverage generator: the same house with door swings drawn on none, two or all three of its openings, as the run of short stroked
// segments many CAD exports write). Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size,
// the pointer-lock guard in boot().
//   node plan-openings.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-openings-red${tag ? "-" + tag : ""}.json` : "plan-openings.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.openings/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace.py", "src/studio/planTraceNotes.ts", "src/studio/LiveWireframeViewer.tsx", "src/studio/sourceBuilding.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const PLANS = [
  { key: "none", name: "House-No-Door-Swings.pdf", doors: [false, false, false], expect: "Openings: 3 (0 doors, 0 windows, 3 not classified)", caption: "No door swings drawn: all three openings are not classified" },
  { key: "two", name: "House-Door-Swings-On-Two.pdf", doors: [true, true, false], expect: "Openings: 3 (2 doors, 0 windows, 1 not classified)", caption: "Swings on two of the three openings: two doors, one not classified" },
  { key: "all", name: "House-Door-Swings-On-All.pdf", doors: [true, true, true], expect: "Openings: 3 (3 doors, 0 windows, 0 not classified)", caption: "Swings on all three openings: three doors" },
];

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic house, door swings", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    for (const [index, plan] of PLANS.entries()) {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openDrawing(page, plan.name, "application/pdf", pdfFor({ style: "fill", doors: plan.doors }), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
      await page.waitForTimeout(1500);
      const line = clean(await page.getByTestId("live-trace-openings").innerText().catch(() => "")).replace(/\s+/g, " ");
      note(`${plan.key}-the-view-counts-doors-windows-and-the-rest`, `openings line: ${line || "none"}`, line.startsWith(plan.expect) && /a bare gap is not guessed/.test(line));
      await shot(page, vp.name, `0${index + 1}-${plan.key}.png`, plan.caption);
      await context.close();
    }
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Openings red run failed as expected: ${evidence.failure}` : "Openings red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Openings PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
