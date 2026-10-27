// A drawing office's shorthand tags ("12-30asw", "30-30roller door", "21-24SD": height and width in decimetres, then a type): a tag beside a gap of about its width gives the opening its
// kind and size, nothing is made from a tag that sits at no gap, and the note under the model says so. Three sheets, opened by path: the public Ruffles drawing set in this repository on its
// page 20 (the shed floor plan: a sliding window and two roller doors, all matched) and on its page 13 (three shorthand tags that stand at no opening the wall reader found, said in words),
// and a synthetic house with one shorthand tag beside each of its three gaps. Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless, fresh profile per
// sheet and size, the pointer-lock guard in boot(); the Ruffles pages are chosen with the Plan source page control after the automatic choice (page 9) has been shown.
//   node shorthand-tags.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8126/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `shorthand-tags-red${tag ? "-" + tag : ""}.json` : "shorthand-tags.json");
const fixtures = { ruffles: "public/models/ruffles/source.pdf", house: "proof/growth/2026-10-27-plan-tag-shorthand/fixtures/shorthand-house.pdf" };
const evidence = makeEvidence({ schema: "xray.plan-tag-shorthand/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/opening_tags.py", "engine/python/xray/plan_trace.py", "src/studio/planTraceNotes.ts", "src/studio/sourceBuilding.ts", "src/lib/planTrace.server.ts"], fixtures });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 170000 });
/** After the automatic choice is on screen, ask for another page of the set and wait until that page's model is the one shown. */
async function choosePage(page, number) {
  await page.getByLabel("Plan source page").selectOption(String(number));
  await page.waitForFunction((n) => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running" && s.getAttribute("data-page") === String(n); }, number, { timeout: 170000 });
  await page.waitForTimeout(2500);
}
const SHORTHAND = "They are the sheet's shorthand: height and width in decimetres, then a type (21-24SD is 2100 high and 2400 wide). A roller, sectional or panelift door sets no head for the other openings, and no opening is made from a tag.";

const cases = [
  { id: "ruffles20", fixture: "ruffles", page: 20, label: "public Ruffles set, page 20 (the shed floor plan)", shot: "01-ruffles-p20-openings-note.png",
    caption: "Ruffles page 20: a sliding window and two roller doors take their kind and size from their shorthand tags",
    checks: (note) => [
      ["the-openings-line-counts-3-doors-1-window-and-0-not-classified", "Openings: 4 (3 doors, 1 window, 0 not classified).", note.includes("Openings: 4 (3 doors, 1 window, 0 not classified).")],
      ["all-3-shorthand-tags-sit-at-an-opening-and-give-its-size", "3 of the 3 window and door tags on the sheet sit at an opening and give it its size.", note.includes("3 of the 3 window and door tags on the sheet sit at an opening and give it its size.")],
      ["it-says-what-the-shorthand-is-and-that-no-opening-is-made-from-a-tag", SHORTHAND, note.includes(SHORTHAND)],
      ["it-reports-no-tag-away-from-every-opening", "no 'sit away from every opening'", !note.includes("away from every opening")],
    ] },
  { id: "ruffles13", fixture: "ruffles", page: 13, label: "public Ruffles set, page 13 (the proposed ground floor plan)", shot: "02-ruffles-p13-openings-note.png",
    caption: "Ruffles page 13: its three shorthand tags stand at no opening the wall reader found, and the note says those doors are missing",
    checks: (note) => [
      ["the-openings-line-counts-3-doors-5-windows-and-7-not-classified", "Openings: 15 (3 doors, 5 windows, 7 not classified).", note.includes("Openings: 15 (3 doors, 5 windows, 7 not classified).")],
      ["none-of-the-3-tags-sits-at-an-opening", "0 of the 3 window and door tags on the sheet sit at an opening and give it its size.", note.includes("0 of the 3 window and door tags on the sheet sit at an opening and give it its size.")],
      ["it-says-3-doors-are-missing-and-makes-none", "3 tags sit away from every opening found, so 3 doors are missing from this model.", note.includes("3 tags sit away from every opening found, so 3 doors are missing from this model.")],
      ["it-says-what-the-shorthand-is", SHORTHAND, note.includes(SHORTHAND)],
    ] },
  { id: "house", fixture: "house", page: null, label: "synthetic house with a shorthand tag beside each gap", shot: "03-house-openings-note.png",
    caption: "The synthetic house: a sliding window, a sectional door and a window, each sized by its shorthand tag",
    checks: (note) => [
      ["the-openings-line-counts-1-door-and-2-windows", "Openings: 3 (1 door, 2 windows, 0 not classified).", note.includes("Openings: 3 (1 door, 2 windows, 0 not classified).")],
      ["all-3-shorthand-tags-sit-at-an-opening-and-give-its-size", "3 of the 3 window and door tags on the sheet sit at an opening and give it its size.", note.includes("3 of the 3 window and door tags on the sheet sit at an opening and give it its size.")],
      ["it-says-what-the-shorthand-is-and-that-no-opening-is-made-from-a-tag", SHORTHAND, note.includes(SHORTHAND)],
    ] },
];

let browser = null, failure = null;
const failedChecks = [];      // a red run keeps going after a failed check, so that both viewports and every sheet show what broke
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    for (const c of cases) {
      const errors = [], run = { name: vp.name, viewport: vp, model: c.label, steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) { failedChecks.push(`${vp.name}: ${c.id}: ${id}`); if (!red) throw Error(`${vp.name}: ${c.id}: ${id}: ${text}`); } };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles(join(repoRoot, fixtures[c.fixture])); await page.waitForTimeout(5000);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await waitForModel(page); await page.waitForTimeout(2500);
      if (c.page) await choosePage(page, c.page);
      const status = clean(await page.locator("section.live-wireframe").getAttribute("data-live-status"));
      note("the-model-was-read", `section.live-wireframe data-live-status is "${status}"${c.page ? `, data-page ${await page.locator("section.live-wireframe").getAttribute("data-page")}` : ""}`, status.startsWith("automatic"));
      const openings = page.getByTestId("live-trace-openings");
      await openings.waitFor({ state: "visible", timeout: 20000 });
      const text = clean(await openings.innerText()).replace(/\s+/g, " ");
      for (const [id, wanted, pass] of c.checks(text)) note(id, `${wanted} | the note reads: ${text.slice(0, 900)}`, pass);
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
if (red) { console.log(failure ? `Shorthand-tags red run failed as expected: ${evidence.failure}` : "Shorthand-tags red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Shorthand-tags PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
