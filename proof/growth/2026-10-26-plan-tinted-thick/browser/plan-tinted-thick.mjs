// Topic 4, wave 2: walls painted in a pale tint, walls thicker than 400 mm, and a sheet that is only half read. Synthetic plans only (the plan-coverage generator: the same
// house drawn with different fills and thicknesses). Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the
// pointer-lock guard in boot().
//   node plan-tinted-thick.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-tinted-thick-red${tag ? "-" + tag : ""}.json` : "plan-tinted-thick.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.tinted-thick/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace.py", "engine/python/xray/plan_trace_protocol.py", "src/studio/planTraceNotes.ts", "src/studio/LiveWireframeViewer.tsx", "src/studio/sourceBuilding.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const PLANS = {
  solid: { name: "Solid-Black-212.pdf", variant: { style: "fill" } },
  tinted: { name: "Tinted-Grey-0.7.pdf", variant: { style: "fill", grey: 0.7 } },
  thick: { name: "Thick-450-mm.pdf", variant: { style: "fill", thicknessMm: 450 } },
  paper: { name: "Paper-Pale-0.95.pdf", variant: { style: "fill", grey: 0.95 } },
  tooThick: { name: "Too-Thick-700-mm.pdf", variant: { style: "fill", thicknessMm: 700 } },
  half: { name: "Double-Line-380-mm.pdf", variant: { style: "double", thicknessMm: 380 } },
};

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic house, tinted and thick walls", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const open = async (plan) => {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openDrawing(page, plan.name, "application/pdf", pdfFor(plan.variant), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
      await page.waitForTimeout(1500);
      return { context, page };
    };
    const text = async (page) => clean(await page.locator("section.live-wireframe").first().innerText()).replace(/\s+/g, " ");
    const counts = (t) => (/(\d+) wall runs . (\d+) openings/.exec(t) ?? [null, null, null]).slice(1, 3).map((v) => (v === null ? null : Number(v)));
    const notes = async (page) => clean(await page.getByTestId("live-trace-read-notes").innerText().catch(() => "")).replace(/\s+/g, " ");

    { const { context, page } = await open(PLANS.solid);
      const t = await text(page), n = await notes(page);
      note("a-plan-with-solid-black-walls-has-no-extra-notes", `counts ${counts(t)}; notes: "${n}"`, counts(t)[0] === 8 && counts(t)[1] === 3 && n === "");
      await context.close(); }

    { const { context, page } = await open(PLANS.tinted);
      const t = await text(page), n = await notes(page);
      note("walls-painted-in-a-pale-grey-are-read-and-the-model-says-so", `counts ${counts(t)}; notes: ${n}`, counts(t)[0] === 8 && counts(t)[1] === 3 && /painted in a pale tint.*Check the model against the plan/.test(n));
      await shot(page, vp.name, "01-tinted-walls-read.png", "Walls painted in grey 0.7: read, with the note that they came from a pale tint");
      await context.close(); }

    { const { context, page } = await open(PLANS.thick);
      const t = await text(page), n = await notes(page);
      note("walls-450-mm-thick-are-read-and-flagged-thick", `counts ${counts(t)}; notes: ${n}`, counts(t)[0] === 8 && counts(t)[1] === 3 && /thicker than 400 mm \(up to 450 mm\).*masonry or retaining/.test(n));
      await shot(page, vp.name, "02-thick-walls-read.png", "Walls 450 mm thick: read, flagged thick with the measured figure");
      await context.close(); }

    { const { context, page } = await open(PLANS.paper);
      const t = await text(page);
      note("paper-pale-fills-are-still-refused-with-the-reason", `counts ${counts(t)}; text: ${t.slice(0, 280)}`, counts(t)[0] === null && /no walls were found/i.test(t) && /(read as walls only when at least four wall-like bands share one tint|no drawing lines or shapes)/.test(t));
      await shot(page, vp.name, "03-paper-pale-refused.png", "A near-white fill is the paper, not a wall: refused, with the reason");
      await context.close(); }

    { const { context, page } = await open(PLANS.tooThick);
      const t = await text(page);
      note("walls-700-mm-thick-are-refused-and-the-sentence-names-the-limit", `counts ${counts(t)}; text: ${t.slice(0, 280)}`, counts(t)[0] === null && /60 to 600 mm/.test(t));
      await shot(page, vp.name, "04-over-600-refused.png", "A 700 mm band is beyond the 600 mm the reader accepts: refused, naming the limit");
      await context.close(); }

    { const { context, page } = await open(PLANS.half);
      const t = await text(page), n = await notes(page);
      note("a-half-read-sheet-says-what-was-left-out", `counts ${counts(t)}; notes: ${n}`, counts(t)[0] > 0 && counts(t)[0] < 8 && /wall-like bands? outside the area the drawing occupies .* not used/.test(n) && /part of the building is missing/.test(n));
      await shot(page, vp.name, "05-half-read-sheet-says-so.png", "A sheet where only part of the house was read says that wall-like bands were left out");
      await context.close(); }

    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Tinted/thick red run failed as expected: ${evidence.failure}` : "Tinted/thick red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Tinted/thick PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
