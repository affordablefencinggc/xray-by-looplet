// Visualise first screen, part two. The 25 Oct work put the plan summary and the framing message under the model, measured on a synthetic plan that carries almost no notes. Since then the
// openings note, the dimension check, "this model is of one sheet", the floors offer and the read notes were added above the canvas, so a plan with notes pushes the model back below the fold.
// This run measures four sheets that carry different amounts of notes (a synthetic printed-scale plan, a synthetic house with marks and an opening schedule, the public shed plan, and the public
// Ruffles drawing set) at desktop 1280x800 and tablet 834x1112, nothing scrolled: where the canvas starts, how much of it shows, and which notes sit above it.
// Target (green): at least 60 percent of the canvas shows on every sheet at both sizes, no information note sits above the canvas, and every note still exists, reachable by scrolling.
//   node first-screen-notes.mjs <base url> [--expect-red] [--tag=name] [--measure-only=before]     (--measure-only writes <name>.json and asserts nothing)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { RUFFLES_PDF, SYNTHETIC_PDF, boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const measureOnly = (process.argv.find((a) => a.startsWith("--measure-only=")) ?? "").slice(15);
const resultPath = join(import.meta.dirname, measureOnly ? `measure-${measureOnly}.json` : red ? `first-screen-notes-red${tag ? "-" + tag : ""}.json` : "first-screen-notes.json");
const TARGET = 0.6;
const fixtures = {
  synthetic: { label: "synthetic printed-scale plan", file: SYNTHETIC_PDF },
  house: { label: "synthetic house with marks and an opening schedule", file: "proof/growth/2026-10-27-plan-opening-schedule/fixtures/schedule-house.pdf" },
  shed: { label: "public shed plan", file: "engine/fixtures/shed-manners-aline.pdf" },
  ruffles: { label: "public Ruffles drawing set", file: RUFFLES_PDF },
};
const NOTE_IDS = ["live-trace-openings", "live-trace-dimension-check", "live-trace-sheets-not-read", "live-trace-read-notes"];
const evidence = makeEvidence({ schema: "xray.visualise.first-screen-notes/v1", baseUrl, mode: measureOnly ? "measure" : red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/LiveWireframeViewer.tsx", "src/studio/liveWireframe.css", "src/studio/SourceModelViewer.tsx"], fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, v]) => [k, v.file])) });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 170000 });

let browser = null, failure = null;
const table = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    for (const [id, fixture] of Object.entries(fixtures)) {
      const errors = [], run = { name: vp.name, viewport: vp, model: fixture.label, steps: [] }; evidence.runs.push(run);
      const note = (stepId, text, pass = true) => { run.steps.push({ id: stepId, pass, text }); if (!pass && !measureOnly) throw Error(`${vp.name}: ${id}: ${stepId}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles(join(repoRoot, fixture.file)); await page.waitForTimeout(5000);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await waitForModel(page); await page.waitForSelector("section.live-wireframe canvas", { timeout: 60000 }); await page.waitForTimeout(2500);
      const m = await page.evaluate((noteIds) => {
        const section = document.querySelector("section.live-wireframe"), canvas = section.querySelector("canvas").getBoundingClientRect();
        const edge = Math.min(section.getBoundingClientRect().bottom, innerHeight);
        const visible = Math.max(0, Math.min(canvas.bottom, edge) - Math.max(canvas.top, 0));
        const above = [...section.querySelectorAll(".live-wireframe-notice, [data-testid=\"live-trace-read-notes\"]")].filter((e) => e.getBoundingClientRect().bottom <= canvas.top + 1 && !e.closest("details:not([open])"));
        const noteTops = Object.fromEntries(noteIds.map((n) => { const e = section.querySelector(`[data-testid="${n}"]`); return [n, e ? Math.round(e.getBoundingClientRect().top) : null]; }));
        return { canvasTop: Math.round(canvas.top), canvasHeight: Math.round(canvas.height), visible: Math.round(visible), share: Math.round((visible / canvas.height) * 100) / 100, window: innerHeight,
          noticesAbove: above.length, noticesAboveTestIds: above.map((e) => e.getAttribute("data-testid") ?? e.closest("[data-testid]")?.getAttribute("data-testid") ?? "(plain note)"), noteTops };
      }, NOTE_IDS);
      table.push({ viewport: vp.name, sheet: id, canvasTop: m.canvasTop, visible: m.visible, of: m.canvasHeight, share: m.share, noticesAbove: m.noticesAbove, aboveIds: m.noticesAboveTestIds });
      await shot(page, vp.name, `${id}-01-first-screen.png`, `${fixture.label}: the first screen after the plan is traced, nothing scrolled`);
      note(`${id}-the-model-shows-on-the-first-screen`, `canvas top ${m.canvasTop}, ${m.visible} of ${m.canvasHeight} px visible (${Math.round(m.share * 100)}%), window ${m.window}`, m.share >= TARGET);
      note(`${id}-no-information-note-sits-above-the-model`, `${m.noticesAbove} note(s) above the canvas: ${m.noticesAboveTestIds.join(", ") || "none"}`, m.noticesAbove === 0);
      const present = NOTE_IDS.filter((n) => m.noteTops[n] !== null);
      const below = present.filter((n) => m.noteTops[n] >= m.canvasTop);
      note(`${id}-every-note-the-sheet-has-is-still-there-below-the-model`, `notes present: ${present.join(", ") || "none"}; below the canvas: ${below.join(", ") || "none"}`, present.length === below.length);
      if (present.length) {
        await page.getByTestId(present[present.length - 1]).scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
        const shown = await page.getByTestId(present[present.length - 1]).isVisible();
        note(`${id}-the-last-note-can-be-scrolled-to`, `${present[present.length - 1]} visible after scrolling: ${shown}`, shown);
        await shot(page, vp.name, `${id}-02-notes-below-the-model.png`, `${fixture.label}: scrolled to the notes that now sit under the model`);
      }
      await context.close();
      if (errors.length) throw Error(`${vp.name}: ${id}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
console.log(table.map((r) => `${r.viewport.padEnd(17)} ${r.sheet.padEnd(10)} canvas top ${String(r.canvasTop).padStart(4)}  visible ${String(r.visible).padStart(3)} of ${r.of} (${Math.round(r.share * 100)}%)  notes above: ${r.noticesAbove} ${r.aboveIds.join(",")}`).join("\n"));
if (measureOnly) { writeFileSync(resultPath, JSON.stringify({ label: measureOnly, table }, null, 2) + "\n"); console.log(`wrote ${resultPath}`); }
else {
  evidence.table = table;
  finish(evidence, resultPath, failure);
  if (red) { console.log(failure ? `First-screen-notes red run failed as expected: ${evidence.failure}` : "First-screen-notes red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
  else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`First-screen-notes PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
}
