// R-09 observations about the snap (not pass/fail checks): where the reach of a click picks a point the person did not mean, by the independent model.
// Same page driving and the same independent camera as r09-journey.mjs; the house design only.
//   node snap-observations.mjs <base url>
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { viewports, sha } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import * as G from "./r09-geometry.mjs";
import * as L from "./r09-lib.mjs";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const shotDir = join(packageDir, "runs");
mkdirSync(shotDir, { recursive: true });
const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const out = { schema: "xray.r09-snap-observations/v1", baseUrl, startedAt: new Date().toISOString(), source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--untracked-files=no", "--", "src"]) }, runs: [], screenshots: [] };
const f = (v, d = 4) => +v.toFixed(d);

const browser = await chromium.launch({ headless: true });
for (const vp of viewports) {
  const errors = [], run = { viewport: vp.name, observations: [] };
  out.runs.push(run);
  const { context, page } = await L.loadDesign(browser, vp, baseUrl, "house", errors);
  try {
    const solids = G.designSolids(), box = G.houseBox();
    const design = G.solidVertices(solids), all = G.snapCandidates(solids, [0, 2.7, 0.8, 2.0, 2.1]);
    const isDesign = (v) => design.some((d) => G.dist(d, v) < 1e-6);
    let world = null;
    const refresh = async () => { const rect = await L.canvasRect(page); const fit = G.fitCamera(box, rect.width, rect.height); world = { rect, cam: G.cameraFor({ position: fit.position, target: fit.centre, width: rect.width, height: rect.height }) }; };
    const nearest = (list, x, y) => list.map((v) => { const p = G.clientOf(world.cam, world.rect, v); return p ? { v, d: Math.hypot(p.x - x, p.y - y) } : null; }).filter(Boolean).sort((a, b) => a.d - b.d)[0];
    const shot = async (name) => { const path = join(shotDir, `snap-${name}-${vp.name}.png`); const bytes = await page.screenshot({ path }); out.screenshots.push({ file: `runs/snap-${name}-${vp.name}.png`, viewport: vp.name, sha256: sha(bytes) }); };
    const press = async (x, y) => {
      await L.startMeasure(page); await refresh();
      const click = await L.clickAt(page, x, y);
      const st = await L.readState(page);
      return { click, st };
    };

    // (d) two Measure distance buttons on the page of an authored design: the one in the middle column is disabled with the plan-trace words, the one in the evidence panel works.
    {
      const two = await page.evaluate(() => {
        const gate = document.querySelector('[data-testid="building-measurement-needs-scale"]'), real = document.querySelector('[data-testid="design-measure-start"]');
        return { gate: gate ? { text: gate.innerText.replace(/\s+/g, " ").trim(), buttonDisabled: gate.querySelector("button")?.disabled ?? null } : null, real: real ? { text: real.innerText.trim(), disabled: real.disabled } : null };
      });
      run.observations.push({ id: "two-measure-buttons-one-disabled", says: "on an authored design the middle column offers a disabled Measure distance button with the words for a plan trace, while the evidence panel's button works", data: two });
    }
    // (a) a labelled corner that is not a corner of the design: the viewer cuts every wall into slices at 0, 0.8, 2.0, 2.1 and 2.7 m (where the design changes), so a
    // straight corner edge has extra vertices at those heights. Look for a click on the east wall's outer face that is far from every design corner but near a slice vertex.
    await refresh();
    let found = null;
    for (let z = 0.2; z <= 3.8 && !found; z += 0.1) for (let y = 0.3; y <= 2.6 && !found; y += 0.1) {
      const p = G.clientOf(world.cam, world.rect, [6.1, y, z]), x = Math.round(p.x), yy = Math.round(p.y);
      const s = G.firstSurface(solids, world.cam, world.rect, x, yy);
      if (!s || s.id !== "wall-east:whole" || s.n[0] < 0.9 || !(await L.onCanvas(page, x, yy))) continue;
      const nd = nearest(design, x, yy), nsl = nearest(all.filter((v) => !isDesign(v)), x, yy);
      if (nd.d > 20 && nsl.d <= 12) found = { x, y: yy, nd, nsl, s };
    }
    if (found) {
      await refresh();
      const { click, st } = await press(found.x, found.y);
      const got = st?.points?.[0];
      run.observations.push({ id: "corner-label-on-a-slice-vertex", says: "a click far from every design corner but within reach of a mid-edge slice vertex is reported as a corner",
        click: [click.x, click.y], independent: { nearestDesignCornerPx: f(found.nd.d, 1), nearestDesignCorner: found.nd.v.map((v) => f(v)), nearestSliceVertexPx: f(found.nsl.d, 1), nearestSliceVertex: found.nsl.v.map((v) => f(v)), rayHit: found.s.point.map((v) => f(v)) },
        app: { corner: st?.corners?.[0], point: got?.map((v) => f(v)), isDesignCorner: got ? isDesign(got.map((v) => +v.toFixed(6))) : null, distanceFromRayHitMm: got ? f(G.dist(got, found.s.point) * 1000, 1) : null } });
      await shot("slice-vertex-labelled-corner");
      await page.keyboard.press("Escape");
    }

    // (b) at the corner of an opening: the click snaps only when it lands on the slice that has the corner as a vertex. Clicks about 3 px from the aperture's bottom-left corner,
    // by the side of the sill line the independent ray lands on.
    await refresh();
    const ap = [2.4, 0.8, 4.1], base = G.clientOf(world.cam, world.rect, ap), rows = [];
    for (const [dx, dy] of [[-3, -3], [0, -3], [3, -3], [-3, 3], [0, 3], [3, 3]]) {
      const x = Math.round(base.x + dx), y = Math.round(base.y + dy), s = G.firstSurface(solids, world.cam, world.rect, x, y);
      if (!s || s.id.startsWith("slab") || !(await L.onCanvas(page, x, y))) { rows.push({ offsetPx: [dx, dy], skipped: s?.id ?? "none" }); continue; }
      const { st } = await press(x, y);
      rows.push({ offsetPx: [dx, dy], click: [x, y], independentHit: s.point.map((v) => f(v)), above: s.point[1] > 0.8 + 1e-6 ? "above the sill line" : "below the sill line", nearestDesignCornerPx: f(nearest(design, x, y).d, 1), app: { corner: st?.corners?.[0], point: st?.points?.[0]?.map((v) => f(v)) } });
      await page.keyboard.press("Escape"); await page.waitForTimeout(100);
    }
    run.observations.push({ id: "opening-corner-snap-depends-on-the-sill-line", says: "clicks within 3 px of the aperture's bottom-left corner (2.4, 0.8, 4.1) snap or not by which slice they land on", rows });

    // (c) the foot of a wall sits flush on the slab: a click exactly on the wall's foot corner lands on the slab's top, whose own corner is the nearest vertex of the face hit.
    await refresh();
    const foot = [6.1, 0, 4.1], fp = G.clientOf(world.cam, world.rect, foot), fx = Math.round(fp.x), fy = Math.round(fp.y), fs = G.firstSurface(solids, world.cam, world.rect, fx, fy);
    if (fs && (await L.onCanvas(page, fx, fy))) {
      const { st } = await press(fx, fy);
      run.observations.push({ id: "wall-foot-corner-takes-the-slab-corner", says: "a click on the wall's foot corner is reported as the slab's corner 0.28 m away",
        click: [fx, fy], independent: { nearestDesignCornerPx: f(nearest(design, fx, fy).d, 2), nearestDesignCorner: nearest(design, fx, fy).v.map((v) => f(v)), firstSurface: fs.id, rayHit: fs.point.map((v) => f(v)) }, app: { corner: st?.corners?.[0], point: st?.points?.[0]?.map((v) => f(v)) } });
      await shot("wall-foot-takes-slab-corner");
      await page.keyboard.press("Escape");
    }
    run.pageErrors = errors.slice(0, 5);
  } finally { await context.close(); }
  console.log(JSON.stringify(run, null, 1).slice(0, 6000));
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "evidence-snap-observations.json"), JSON.stringify(out, null, 2) + "\n");
