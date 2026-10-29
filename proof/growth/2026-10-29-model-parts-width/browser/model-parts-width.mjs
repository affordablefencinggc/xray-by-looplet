// Measurements table column widths: every column, Model parts included, has room, so a measurement row is not stretched tall.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile.
// Setup (not the behaviour under test): the synthetic SC10 job (a calibrated 5 m run and a 4 m run) is seeded.
// Under test: Takeoff > Measure shows the measurements table; each column's rendered width and the first row's height are
// measured; then a real horizontal wheel over the table scrolls it sideways until Model parts is in view.
//   node model-parts-width.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { SEED } from "../../2026-10-22-e08-e09-build-up/browser/seed-source.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `model-parts-width-red${tag ? "-" + tag : ""}.json` : "model-parts-width.json");
const evidence = makeEvidence({ schema: "xray.takeoff.measurement-columns/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  fixtures: { seed: "proof/growth/2026-10-22-e08-e09-build-up/browser/seed-source.mjs" }, sourcePaths: ["src/styles.css", "src/studio/TakeoffItemsView.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const projectId = "job-model-parts-width", supplierId = "10000000-0000-4000-8000-000000000071";
const EXPECTED = ["Measurement", "Sheet", "Calibration", "Quantity", "Item", "Source", "Model parts"];

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      await page.evaluate("(" + SEED + ")(" + JSON.stringify(projectId) + "," + JSON.stringify(supplierId) + ",\"model-parts-width\")");
      note("setup-seeded", "SC10: a calibrated 5 m run and a 4 m run");
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(800);
      await page.getByRole("button", { name: "Measure", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(800);
      const region = page.getByRole("region", { name: "Measurements table", exact: true });
      await region.waitFor({ timeout: 60000 });
      await page.locator('section[aria-label="Measurements on this drawing"]').evaluate((el) => {
        el.scrollIntoView({ block: "start" }); let p = el.parentElement;
        while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
        if (p) p.scrollTop -= 170; });
      await page.waitForTimeout(300);
      await shot(page, vp.name, "01-measurements-table.png", "the measurements table: both runs on rows of normal height, Measurement to Item in view");

      const layout = await region.evaluate((el) => {
        const heads = [...el.querySelectorAll("thead th")].map((th) => ({ name: th.textContent.trim(), width: Math.round(th.getBoundingClientRect().width) }));
        const rows = [...el.querySelectorAll("tbody tr")].map((tr) => Math.round(tr.getBoundingClientRect().height));
        const parts = el.querySelector("tbody tr td.takeoff-model-parts-cell");
        return { heads, rows, partsText: parts?.innerText.replace(/\s+/g, " ").trim() ?? "", partsOverflow: parts ? parts.scrollWidth - parts.clientWidth : -1 };
      });
      note("seven-columns-each-with-room", JSON.stringify(layout.heads),
        JSON.stringify(layout.heads.map((h) => h.name)) === JSON.stringify(EXPECTED) && layout.heads.every((h) => h.width >= 50)
        && layout.heads.find((h) => h.name === "Model parts").width >= 200 && layout.heads.find((h) => h.name === "Calibration").width >= 150);
      note("rows-are-not-stretched", `row heights ${JSON.stringify(layout.rows)} px`, layout.rows.length === 2 && layout.rows.every((h) => h <= 200));
      note("model-parts-text-fits-its-column", `"${layout.partsText}", overflow ${layout.partsOverflow} px`, layout.partsText.length > 0 && layout.partsOverflow <= 0);

      const box = await region.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 60));
      for (let i = 0; i < 6; i++) { await page.mouse.wheel(300, 0); await page.waitForTimeout(120); }
      await page.waitForTimeout(300);
      const scrolled = await region.evaluate((el) => {
        const r = el.getBoundingClientRect(); const th = [...el.querySelectorAll("thead th")].at(-1).getBoundingClientRect();
        return { scrollLeft: Math.round(el.scrollLeft), max: el.scrollWidth - el.clientWidth, partsInView: th.left >= r.left - 1 && th.right <= r.right + 1 };
      });
      note("a-sideways-wheel-brings-model-parts-into-view", JSON.stringify(scrolled), scrolled.scrollLeft > 0 && scrolled.partsInView);
      await shot(page, vp.name, "02-scrolled-to-model-parts.png", "after a sideways wheel over the table: Source and Model parts in view, the part text on a few lines");

      await context.close();
      const real = errors.filter((e) => !/pricing-research|Failed to load resource/.test(e));
      if (real.length) throw Error(`${vp.name}: browser errors: ${real.slice(0, 3).join(" | ")}`);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 600)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Model parts width red run failed as expected: ${evidence.failure}` : "Model parts width red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Model parts width PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
