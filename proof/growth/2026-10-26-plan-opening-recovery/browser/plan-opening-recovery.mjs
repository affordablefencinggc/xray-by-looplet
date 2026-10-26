// Topic 4, wave 5b: an opening beside a wall piece too short for the wall reader is found only where a window or door tag points to it. Synthetic plans only (the plan-coverage
// generator: the same house with its top wall's left piece cut to a 353 mm return). Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless,
// fresh profile per size, the pointer-lock guard in boot().
//   node plan-opening-recovery.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-opening-recovery-red${tag ? "-" + tag : ""}.json` : "plan-opening-recovery.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.opening-recovery/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace.py", "engine/python/xray/opening_tags.py", "src/studio/planTraceNotes.ts", "src/studio/sourceBuilding.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const USUAL = "A door has a swing arc drawn on it; a window has paired interior lines confirming it; a bare gap is not guessed.";
const PLANS = [
  { key: "none", name: "House-Short-Return-No-Tags.pdf", tags: [null, null, null], line: `Openings: 2 (0 doors, 0 windows, 2 not classified). ${USUAL}`,
    caption: "A 353 mm wall return beside the top gap and no tag: the wall reader sees two openings, not three" },
  { key: "tag", name: "House-Short-Return-With-Tag.pdf", tags: ["1200H -2800W ASW", null, null],
    line: "Openings: 3 (0 doors, 1 window, 2 not classified). 1 of the 1 window and door tags on the sheet sit at an opening and give it its size. 1 of those openings was found only because a tag pointed to it: a wall piece beside it was too short for the usual reading. Without a tag, a door has a swing arc drawn on it, a window has paired interior lines confirming it, and a bare gap is not guessed.",
    caption: "The same plan with a window tag beside the top gap: the tag brings the third opening back, as a window, and the short return is kept as wall" },
];

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic house, short wall return", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    for (const [index, plan] of PLANS.entries()) {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openDrawing(page, plan.name, "application/pdf", pdfFor({ style: "fill", thicknessMm: 90, shortReturn: true, tags: plan.tags }), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
      await page.waitForSelector('[data-testid="live-trace-framing-summary"]', { timeout: 120000 });
      await page.waitForTimeout(1500);
      const line = clean(await page.getByTestId("live-trace-openings").innerText().catch(() => "")).replace(/\s+/g, " ");
      note(`${plan.key}-the-view-says-how-many-openings-and-why`, `openings line: ${line || "none"}`, line === plan.line);
      const status = clean(await page.locator("section.live-wireframe .live-wireframe-status").first().innerText().catch(() => "")).replace(/\s+/g, " ");
      note(`${plan.key}-the-status-line-counts-the-same-openings`, `status: ${status.slice(0, 160)}`, status.includes(plan.key === "none" ? "2 openings (0 doors" : "3 openings (0 doors, 1 window"));
      await page.getByTestId("live-trace-framing").click();
      await page.waitForTimeout(1500);
      await page.locator("section.live-wireframe canvas").first().scrollIntoViewIfNeeded().catch(() => {});
      const box = await page.locator("canvas:visible").first().boundingBox();
      await page.mouse.move(box.x + box.width / 2 - 20, box.y + box.height / 2 + 40);
      await page.keyboard.down("Control");
      for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -400); await page.waitForTimeout(150); }
      await page.keyboard.up("Control");
      await page.waitForTimeout(800);
      await shot(page, vp.name, `0${index + 1}-${plan.key}-model.png`, `${plan.caption} (the plain 3D model, zoomed in)`);
      await context.close();
    }
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Opening recovery red run failed as expected: ${evidence.failure}` : "Opening recovery red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Opening recovery PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
