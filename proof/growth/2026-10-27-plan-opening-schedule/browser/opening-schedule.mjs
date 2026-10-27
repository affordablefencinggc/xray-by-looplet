// A sheet that prints no size tags but marks its openings ("D1") and lists them in an opening schedule: the marks are what sizes the openings, and the model says so. Two sheets, opened
// by path: a synthetic house (a mark beside each of its three gaps, a schedule table in the corner) and the public shed plan in this repository (engine/fixtures/shed-manners-aline.pdf, whose
// roller doors and personal access door are marks D0 to D3 with a schedule, drawn inside walls that have no gap, so the model says plainly that it could not place them). Visualise >
// Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless, fresh profile per sheet and size, the pointer-lock guard in boot(). The note under the model is read.
//   node opening-schedule.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `opening-schedule-red${tag ? "-" + tag : ""}.json` : "opening-schedule.json");
const fixtures = { house: "proof/growth/2026-10-27-plan-opening-schedule/fixtures/schedule-house.pdf", shed: "engine/fixtures/shed-manners-aline.pdf" };
const evidence = makeEvidence({ schema: "xray.plan-opening-schedule/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/opening_tags.py", "engine/python/xray/plan_trace.py", "src/studio/planTraceNotes.ts", "src/lib/planTrace.server.ts"], fixtures });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 170000 });

const cases = [
  { id: "house", label: "synthetic house with marks and an opening schedule", shot: "01-house-openings-note.png",
    caption: "The synthetic house: the openings note says the schedule sized the three marks",
    checks: (note) => [
      ["the-openings-line-counts-the-door-and-the-two-windows-the-schedule-sized", "Openings: 3 (1 door, 2 windows, 0 not classified).", note.includes("Openings: 3 (1 door, 2 windows, 0 not classified).")],
      ["the-note-says-the-marks-and-schedule-gave-the-size", "3 of the 3 opening marks on the plan sit at an opening and take their size from the sheet's opening schedule.", note.includes("3 of the 3 opening marks on the plan sit at an opening and take their size from the sheet's opening schedule.")],
      ["it-does-not-claim-printed-tags", "no 'window and door tags'", !note.includes("window and door tags")],
    ] },
  { id: "shed", label: "public shed plan (engine/fixtures/shed-manners-aline.pdf)", shot: "02-shed-openings-note.png",
    caption: "The public shed plan: four listed doors, no gap in its walls, said in words",
    checks: (note) => [
      ["the-shed-reads-no-opening-from-its-walls", "Openings: 0", note.includes("Openings: 0 (0 doors, 0 windows, 0 not classified).")],
      ["the-note-says-the-schedule-lists-four-openings-with-nowhere-to-put-them", "The sheet marks 4 openings on the plan and lists them in an opening schedule, but no opening was found in the walls, so 4 doors are missing from this model.", note.includes("The sheet marks 4 openings on the plan and lists them in an opening schedule, but no opening was found in the walls, so 4 doors are missing from this model.")],
      ["it-says-a-mark-gives-a-size-not-a-position", "A mark gives a size, not a position, so none was placed.", note.includes("A mark gives a size, not a position, so none was placed.")],
    ] },
];

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    for (const c of cases) {
      const errors = [], run = { name: vp.name, viewport: vp, model: c.label, steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${c.id}: ${id}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles(join(repoRoot, fixtures[c.id])); await page.waitForTimeout(5000);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await waitForModel(page); await page.waitForTimeout(2500);
      const openings = page.getByTestId("live-trace-openings");
      await openings.waitFor({ state: "visible", timeout: 20000 });
      const text = clean(await openings.innerText()).replace(/\s+/g, " ");
      for (const [id, wanted, pass] of c.checks(text)) note(id, `${wanted} | the note reads: ${text.slice(0, 420)}`, pass);
      await openings.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
      await shot(page, vp.name, c.shot, c.caption);
      await context.close();
      if (errors.length) throw Error(`${vp.name}: ${c.id}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Opening-schedule red run failed as expected: ${evidence.failure}` : "Opening-schedule red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Opening-schedule PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
