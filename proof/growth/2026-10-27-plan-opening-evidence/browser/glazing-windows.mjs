// Windows read from their glazing: a gap no tag and no swing arc speaks for is a window when four or more separate lines are drawn across it between its jambs, and the note under the model
// says how many were read that way and warns that a sliding glass door would look the same. Two sheets, opened by path: the public Ruffles drawing set in this repository (the engine picks
// its page 9, the demolition ground floor plan) and a synthetic house (one 1500 mm gap with four glazing lines, and the same four lines across a 2822 mm gap, which is far wider than a window
// and must stay not classified). Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless, fresh profile per sheet and size, the pointer-lock guard in boot().
// The note under the model is read and the openings line is captured.
//   node glazing-windows.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8126/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `glazing-windows-red${tag ? "-" + tag : ""}.json` : "glazing-windows.json");
const fixtures = { ruffles: "public/models/ruffles/source.pdf", house: "proof/growth/2026-10-27-plan-opening-evidence/fixtures/glazed-house.pdf" };
const evidence = makeEvidence({ schema: "xray.plan-glazing-windows/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace.py", "src/studio/planTraceNotes.ts", "src/studio/sourceBuilding.ts", "src/lib/planTrace.server.ts"], fixtures });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 170000 });

const cases = [
  { id: "ruffles", label: "public Ruffles set (public/models/ruffles/source.pdf)", shot: "01-ruffles-openings-note.png",
    caption: "Ruffles, the page the engine picks: 5 of its 8 unclassified openings are windows by their glazing lines",
    checks: (note) => [
      ["the-openings-line-counts-3-doors-5-windows-and-3-not-classified", "Openings: 11 (3 doors, 5 windows, 3 not classified).", note.includes("Openings: 11 (3 doors, 5 windows, 3 not classified).")],
      ["the-note-says-5-windows-were-read-only-from-their-glazing-lines", "5 of the windows were read only because several separate lines are drawn across each gap between their jambs", note.includes("5 of the windows were read only because several separate lines are drawn across each gap between their jambs")],
      ["it-warns-that-a-sliding-glass-door-would-look-the-same", "A sliding glass door drawn the same way would look the same, so check them against the plan.", note.includes("A sliding glass door drawn the same way would look the same, so check them against the plan.")],
      ["it-still-says-a-bare-gap-is-not-guessed", "a bare gap is not guessed", note.includes("a bare gap is not guessed")],
    ] },
  { id: "house", label: "synthetic house, one 1500 mm gap and one 2822 mm gap, each with four glazing lines", shot: "02-house-openings-note.png",
    caption: "The synthetic house: the 1500 mm gap is a window by its lines, the 2822 mm gap with the same lines stays not classified",
    checks: (note) => [
      ["the-openings-line-counts-1-window-and-2-not-classified", "Openings: 3 (0 doors, 1 window, 2 not classified).", note.includes("Openings: 3 (0 doors, 1 window, 2 not classified).")],
      ["the-note-says-1-window-was-read-only-from-its-glazing-lines", "1 of the windows was read only because several separate lines are drawn across its gap between its jambs", note.includes("1 of the windows was read only because several separate lines are drawn across its gap between its jambs")],
      ["it-warns-that-a-sliding-glass-door-would-look-the-same", "A sliding glass door drawn the same way would look the same, so check it against the plan.", note.includes("A sliding glass door drawn the same way would look the same, so check it against the plan.")],
    ] },
];

let browser = null, failure = null;
const failedChecks = [];      // a red run keeps going after a failed check, so that both viewports and both sheets show what broke
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    for (const c of cases) {
      const errors = [], run = { name: vp.name, viewport: vp, model: c.label, steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) { failedChecks.push(`${vp.name}: ${c.id}: ${id}`); if (!red) throw Error(`${vp.name}: ${c.id}: ${id}: ${text}`); } };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles(join(repoRoot, fixtures[c.id])); await page.waitForTimeout(5000);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await waitForModel(page); await page.waitForTimeout(2500);
      const status = clean(await page.locator("section.live-wireframe").getAttribute("data-live-status"));
      note("the-model-was-read", `section.live-wireframe data-live-status is "${status}"`, status.startsWith("automatic"));
      const openings = page.getByTestId("live-trace-openings");
      await openings.waitFor({ state: "visible", timeout: 20000 });
      const text = clean(await openings.innerText()).replace(/\s+/g, " ");
      for (const [id, wanted, pass] of c.checks(text)) note(id, `${wanted} | the note reads: ${text.slice(0, 700)}`, pass);
      await openings.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
      await shot(page, vp.name, c.shot, c.caption);
      await context.close();
      if (errors.length) throw Error(`${vp.name}: ${c.id}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    }
  }
  if (red && failedChecks.length) failure = Error(`${failedChecks.length} checks failed, e.g. ${failedChecks.slice(0, 3).join(" | ")}`);
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Glazing-windows red run failed as expected: ${evidence.failure}` : "Glazing-windows red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Glazing-windows PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
