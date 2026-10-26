// The 3D view of a traced plan is the plan, not a mirror of it, and no roof slope draws black. Synthetic sheets only (the plan-coverage generator's house: a door gap in the top
// wall at the left, one in the bottom wall right of centre, one in the inner wall). Visualise > Existing building visualisation, desktop 1280x800 and tablet 834x1112, headless,
// fresh profile per size, the pointer-lock guard in boot(). Real clicks. The openings are found in the canvas by their colour (walls and roof hidden), so the check reads what
// is drawn, not the model behind it.
//   node orientation.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { pdfFor } from "../../2026-10-26-plan-coverage/matrix.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `orientation-red${tag ? "-" + tag : ""}.json` : "orientation.json");
const evidence = makeEvidence({ schema: "xray.plan-orientation/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/planTrace.ts", "src/studio/SourceModelViewer.tsx", "src/studio/LiveWireframeViewer.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });

const waitForModel = (page) => page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 170000 });
const openInVisualise = async (page, name, pdf) => {
  await openDrawing(page, name, "application/pdf", pdf, 4500);
  await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
  await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
  await waitForModel(page);
  await page.waitForTimeout(2000);
};
const toggle = async (page, name) => { await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(400); };

/** What the canvas draws: the clusters of teal pixels (an opening is the only teal thing once walls and roof are hidden) and the count of near-black pixels. */
const readCanvas = (page) => page.evaluate(() => {
  const c = document.querySelector("canvas"); const w = c.width, h = c.height, o = document.createElement("canvas"); o.width = w; o.height = h;
  const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0); const d = x.getImageData(0, 0, w, h).data;
  const teal = new Uint8Array(w * h); let dark = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = (j * w + i) * 4, r = d[k], g = d[k + 1], b = d[k + 2];
    if (g - r > 20 && b - r > 20) teal[j * w + i] = 1;
    if (r < 45 && g < 45 && b < 45) dark++;
  }
  const clusters = [];
  for (let start = 0; start < teal.length; start++) {
    if (teal[start] !== 1) continue;
    const stack = [start]; teal[start] = 2; let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0;
    while (stack.length) {
      const at = stack.pop(), i = at % w, j = (at - i) / w; count++; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue; const to = nj * w + ni; if (teal[to] === 1) { teal[to] = 2; stack.push(to); } }
    }
    if (count >= 6) clusters.push({ x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, bw: x1 - x0 + 1, bh: y1 - y0 + 1, count });
  }
  return { w, h, dark, clusters: clusters.sort((a, b) => a.cy - b.cy) };
});

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic house (door gaps at known places) and a three-storey set", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openInVisualise(page, "House.pdf", pdfFor({ style: "fill", thicknessMm: 212, doors: [true, false, false] }));
      const text = clean(await page.locator("section.live-wireframe").first().innerText()).replace(/\s+/g, " ");
      note("the-sheet-is-read-as-8-walls-and-3-openings", `section says: ${text.slice(0, 150)}`, /8 wall runs/.test(text) && /3 openings/.test(text));
      await page.getByRole("button", { name: "2D source lines" }).click(); await page.waitForTimeout(2500);
      await page.locator("section.live-wireframe").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
      await shot(page, vp.name, "01-2d-source-lines-the-drawing-as-drawn.png", "The 2D source lines of the house: the door in the top wall is at the left, the gap in the bottom wall is right of centre");
      await page.getByRole("button", { name: "Interactive 3D" }).click(); await page.waitForTimeout(2500);
      await page.locator("canvas").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
      await toggle(page, "Walls"); await toggle(page, "Roof");
      await page.getByRole("button", { name: "Plan", exact: true }).first().click(); await page.waitForTimeout(1800);
      const read = await readCanvas(page), clusters = read.clusters;
      note("three-openings-are-drawn-in-the-plan-view", `${clusters.length} teal clusters: ${clusters.map((c) => `(${Math.round(c.cx)},${Math.round(c.cy)} ${c.bw}x${c.bh})`).join(" ")}`, clusters.length === 3);
      const [top, middle, bottom] = clusters, gap = bottom.cy - top.cy;
      note("the-opening-in-the-top-wall-is-at-the-top-and-left", `top opening centre x ${Math.round(top.cx)}, bottom opening centre x ${Math.round(bottom.cx)}, ${Math.round(gap)} px apart`, top.bw > top.bh && bottom.cx - top.cx > 0.3 * gap);
      note("the-opening-in-the-inner-wall-is-between-them-and-runs-up-and-down", `middle opening ${middle.bw}x${middle.bh} at y ${Math.round(middle.cy)}`, middle.bh > middle.bw && middle.cy > top.cy && middle.cy < bottom.cy);
      await shot(page, vp.name, "02-plan-view-openings-only.png", "Plan view with walls and roof hidden: the openings as drawn, top opening at the top and left like the 2D lines", page.locator("canvas").first());
      await toggle(page, "Walls"); await toggle(page, "Roof"); await page.waitForTimeout(800);
      await shot(page, vp.name, "03-plan-view-whole-model.png", "Plan view of the whole house, north at the top like the drawing", page.locator("canvas").first());
      await context.close();
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    }
    {
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      await openInVisualise(page, "Set.pdf", pdfFor({ style: "fill", thicknessMm: 90, upperFloors: 3 }));
      await page.getByLabel("Source page").selectOption("3"); await page.waitForTimeout(500); await waitForModel(page); await page.waitForTimeout(3500);
      await page.locator("canvas").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
      const read = await readCanvas(page);
      note("no-roof-slope-draws-black", `${read.dark} near-black pixels in a ${read.w}x${read.h} canvas (a lit roof leaves fewer than 300)`, read.dark < 300);
      await shot(page, vp.name, "04-roof-with-the-framing-third-sheet.png", "The third sheet's framing view: both roof slopes lit, neither black", page.locator("canvas").first());
      await context.close();
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Orientation red run failed as expected: ${evidence.failure}` : "Orientation red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Orientation PASS: ${evidence.runs.length} sizes, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
