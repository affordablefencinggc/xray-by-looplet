// Topic 4, wave 5: the window and door tags printed on a sheet give the openings of a traced model their kind, size and heights. Synthetic plans only (the plan-coverage
// generator: the same house with tags written beside its three openings, as text, the way the owner's plan writes them). Visualise > Existing building visualisation,
// desktop 1280x800 and tablet 834x1112, headless, fresh profile per size, the pointer-lock guard in boot().
//   node plan-opening-tags.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `plan-opening-tags-red${tag ? "-" + tag : ""}.json` : "plan-opening-tags.json");
const evidence = makeEvidence({ schema: "xray.plan-trace.opening-tags/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["engine/python/xray/plan_trace.py", "engine/python/xray/opening_tags.py", "engine/python/xray/source_wireframe.py", "src/studio/planTraceNotes.ts", "src/studio/traceFraming.ts", "src/studio/sourceBuilding.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const USUAL = "A door has a swing arc drawn on it; a window has paired interior lines confirming it; a bare gap is not guessed.";
const PLANS = [
  { key: "none", name: "House-No-Tags.pdf", tags: [null, null, null], line: `Openings: 3 (0 doors, 0 windows, 3 not classified). ${USUAL}`, framed: ["2.1/0", "2.1/0", "2.1/0"], kinds: false,
    caption: "No tags on the sheet: all three openings are not classified, heads at the assumed 2.1 m" },
  { key: "all", name: "House-Tags-On-All.pdf", tags: ["1200H -2800W ASW", "2800 @ 2040", "900H -3300W ASW"], kinds: true,
    line: "Openings: 3 (1 door, 2 windows, 0 not classified). 3 of the 3 window and door tags on the sheet sit at an opening and give it its size. Without a tag, a door has a swing arc drawn on it, a window has paired interior lines confirming it, and a bare gap is not guessed.",
    framed: ["2.04/0", "2.04/0.84", "2.04/1.14"], caption: "Tags beside all three openings: a 2040 door, a 1200 high window (sill 840) and a 900 high window (sill 1140)" },
  { key: "stray", name: "House-Tags-On-Two-And-A-Stray.pdf", tags: ["1200H -2800W ASW", null, "900H -3300W ASW"], stray: "1200H -1510W ASW", kinds: true,
    line: "Openings: 3 (0 doors, 2 windows, 1 not classified). 2 of the 3 window and door tags on the sheet sit at an opening and give it its size. 1 tag sits away from every opening found, so 1 window is missing from this model. Without a tag, a door has a swing arc drawn on it, a window has paired interior lines confirming it, and a bare gap is not guessed.",
    framed: ["2.1/0", "2.1/0.9", "2.1/1.2"], caption: "Two tags beside openings and one tag away from every opening: the view says one window is missing" },
];

/** Ctrl + wheel over the visible 3D canvas: the synthetic house is small on the sheet, and the openings are what the capture is for. */
async function zoomIn(page) {
  const box = await page.locator("canvas:visible").first().boundingBox();
  await page.mouse.move(box.x + box.width / 2 - 20, box.y + box.height / 2 + 40);
  await page.keyboard.down("Control");
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -400); await page.waitForTimeout(150); }
  await page.keyboard.up("Control");
  await page.waitForTimeout(800);
}

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic house, window and door tags", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    for (const [index, plan] of PLANS.entries()) {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      const sent = [];
      page.on("request", (request) => { if (request.url().includes("/api/wall-framing")) { try { sent.push(JSON.parse(request.postData() ?? "{}")); } catch { /* not json */ } } });
      await openDrawing(page, plan.name, "application/pdf", pdfFor({ style: "fill", thicknessMm: 90, tags: plan.tags, stray: plan.stray }), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
      await page.waitForSelector('[data-testid="live-trace-framing-summary"]', { timeout: 120000 });
      await page.waitForTimeout(1500);
      const line = clean(await page.getByTestId("live-trace-openings").innerText().catch(() => "")).replace(/\s+/g, " ");
      note(`${plan.key}-the-view-says-what-the-tags-gave`, `openings line: ${line || "none"}`, line === plan.line);
      // The same walls are sent in more than one request, so the distinct head/sill pairs are compared, not their number.
      const heights = [...new Set(sent.flatMap((body) => (body.walls ?? []).flatMap((wall) => (wall.openings ?? []).map((opening) => `${opening.headM}/${opening.sillM}`))))].sort();
      note(`${plan.key}-the-framing-is-asked-for-these-heads-and-sills`, `head/sill (m) sent to the framing: ${heights.join(", ") || "none"}`, JSON.stringify(heights) === JSON.stringify([...new Set(plan.framed)].sort()));
      const framedLines = clean(await page.locator('[data-testid="live-trace-framing-summary"]').innerText()).replace(/\s+/g, " ");
      note(`${plan.key}-the-framing-has-members-under-the-windows`, `framing summary: ${framedLines.slice(0, 200)}`, plan.key === "none" || /Sill trimmers/.test(clean(await page.locator("section.live-wireframe").first().innerText())));
      await page.locator('[aria-label="Generated wall framing 3D model"] canvas').first().scrollIntoViewIfNeeded();
      await page.getByRole("button", { name: "Wireframe", exact: true }).first().click();      // the roof is shown only in the solid view; the studs are what this capture shows
      await page.waitForTimeout(800);
      await zoomIn(page);
      await shot(page, vp.name, `0${index + 1}-${plan.key}-framed.png`, `${plan.caption} (the framed walls, zoomed in)`);
      await page.getByTestId("live-trace-framing").click();
      await page.waitForTimeout(1500);
      const kinds = await page.evaluate(() => [...document.querySelectorAll("button.pill[data-kind]")].map((button) => button.getAttribute("data-kind")));
      note(`${plan.key}-the-model-offers-the-parts-of-a-window`, `kinds shown: ${kinds.join(", ") || "none"}`, plan.kinds ? kinds.includes("window") && kinds.includes("trim") : !kinds.includes("window") && !kinds.includes("trim"));
      await page.locator("section.live-wireframe canvas").first().scrollIntoViewIfNeeded().catch(() => {});
      await zoomIn(page);
      await shot(page, vp.name, `0${index + 1}-${plan.key}-model.png`, `${plan.caption} (the plain 3D model, zoomed in)`);
      await context.close();
    }
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Opening tags red run failed as expected: ${evidence.failure}` : "Opening tags red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Opening tags PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
