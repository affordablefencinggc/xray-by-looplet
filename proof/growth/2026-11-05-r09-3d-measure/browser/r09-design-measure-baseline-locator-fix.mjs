// R-09 on an authored design (w-services, 2026-10-30): "Picked distance reports coordinates and units with known accuracy", on the authored design
// shown in Visualise > 3D viewer with the Show my design button. Headless Playwright Chromium, desktop 1280x800 and tablet 834x1112, real pointer
// clicks on the canvas (page.mouse), real key presses (Escape) and real button clicks.
//   node r09-design-measure.mjs <base url> [--expect-red --red-name=<name>]
// The corners to click are found by the harness, not the app: it reads the published camera (the app's own modelViewSnapshot, read only) and
// projects known scene vertices to a pixel. Each click is then checked against the corner the harness meant: the app must report that corner (as a
// corner), or the harness tries a nearby pixel, and fails when none works.
//   Hand checks: A. a vertical edge of the walls: bottom to top of one outer corner is the authored wall height, read from the Design workspace
//   ("Wall height mm" = 2700) = 2.700 m. B. the long outer edge of Wall 1 at the top: 9.160 m (authored Wall 1 length 9000 mm plus the 80 mm build-up
//   at each end, as the scene's own vertices state). C. a diagonal between two outer corners: Pythagoras on the stated coordinates.
//   Also: a click in the middle of a face keeps the surface point (not a corner); Escape cancels; an ordinary click selects a part again after the
//   measure ends and while it is not running; Explode refuses the measure in words.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, openDesignWorkspace, openDrawing, repoRootOf, scrollCanvasIntoView, sha, SYNTHETIC_SVG, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { showDesignWithButton } from "../../2026-10-25-r08-record-restore/browser/button-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((v) => v.startsWith("http")) ?? "http://127.0.0.1:8131/";
const red = process.argv.includes("--expect-red");
const redName = (process.argv.find((v) => v.startsWith("--red-name=")) ?? "--red-name=red").slice(11);
const runsName = red ? `runs-${redName}` : "runs";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const CANVAS = "canvas[aria-label='Interactive source building model']";
const evidence = { schema: "xray.r09.design-measure/v1", baseUrl, mode: red ? `expected-red:${redName}` : "green", startedAt: new Date().toISOString(),
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]), srcDiff: red ? git(["diff", "--", "src"]) : "" },
  input: "Playwright bundled Chromium headless, fresh context per viewport; real mouse clicks on the canvas, Escape key, button clicks; the design is shown with the Show my design button",
  runs: [], screenshots: [], failures: [], browserErrors: [] };
const m3 = (v) => `${(v + 0).toFixed(3)} m`;
const close = (a, b, tol) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);
const OFFSETS = [[0, 0], [0, 4], [4, 4], [-4, 4], [0, -4], [4, -4], [-4, -4]];
const only = (process.argv.find((v) => v.startsWith("--viewport=")) ?? "").slice(11);
const verbose = process.argv.includes("--verbose");

/** Pixel (client coordinates) of a scene point from the app's published camera. */
async function projectToClient(page, point) {
  return page.evaluate(async ({ point, sel }) => {
    const { latestModelView } = await import("/src/studio/modelViewSnapshot.ts");
    const cam = latestModelView().camera;
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const norm = (a) => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
    const z = norm(sub(cam.position, cam.target)), x = norm(cross(cam.up, z)), y = cross(z, x);
    const rel = sub(point, cam.position), view = [dot(x, rel), dot(y, rel), dot(z, rel)];
    const P = cam.projectionMatrix; // column-major
    const clip = [0, 1, 2, 3].map((r) => P[r] * view[0] + P[4 + r] * view[1] + P[8 + r] * view[2] + P[12 + r]);
    const ndc = [clip[0] / clip[3], clip[1] / clip[3]];
    const rect = document.querySelector(sel).getBoundingClientRect();
    return { x: rect.left + ((ndc[0] + 1) / 2) * rect.width, y: rect.top + ((1 - ndc[1]) / 2) * rect.height, onScreen: Math.abs(ndc[0]) < 1 && Math.abs(ndc[1]) < 1 };
  }, { point, sel: CANVAS });
}
const readMeasure = (page) => page.evaluate((sel) => { const c = document.querySelector(sel); return c?.dataset.designMeasure ? JSON.parse(c.dataset.designMeasure) : null; }, CANVAS);

async function runOne(browser, vp) {
  const errors = [], run = { name: vp.name, checks: [], measures: [] }; evidence.runs.push(run);
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const check = (id, detail) => run.checks.push({ id, pass: true, ...(detail === undefined ? {} : { detail }) });
  const shot = async (file, label) => {
    mkdirSync(join(packageDir, runsName, vp.name), { recursive: true });
    const relative = `${runsName}/${vp.name}/${file}`, bytes = await page.screenshot({ path: join(packageDir, relative) });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  const panel = page.getByTestId("design-measure");
  const status = async () => (await page.getByTestId("design-measure-status").innerText().catch(() => "")).replace(/\s+/g, " ");
  const startMeasure = async () => { await panel.scrollIntoViewIfNeeded(); await page.getByTestId("design-measure-start").click(); await page.waitForTimeout(250); };
  const clickScene = async (point, offset) => {
    await scrollCanvasIntoView(page, CANVAS);
    const p = await projectToClient(page, point);
    if (!p.onScreen) return { ...p, offScreen: true };
    // A corner under a toolbar button cannot be clicked with the pointer: leave it alone instead of pressing the button.
    const target = await page.evaluate(({ x, y, sel }) => document.elementFromPoint(x, y) === document.querySelector(sel), { x: p.x + offset[0], y: p.y + offset[1], sel: CANVAS });
    if (!target) return { ...p, offScreen: true };
    await page.mouse.click(p.x + offset[0], p.y + offset[1]);
    await page.waitForTimeout(200);
    return p;
  };
  /** Whether a click near a scene corner makes the app report that corner as a corner. Returns the pixel offset that worked, or null. Leaves the measure cancelled. */
  async function probeCorner(point) {
    for (const offset of OFFSETS) {
      await startMeasure();
      const p = await clickScene(point, offset);
      if (p.offScreen) { await page.keyboard.press("Escape"); await page.waitForTimeout(100); continue; }
      const ds = await readMeasure(page);
      await page.keyboard.press("Escape"); await page.waitForTimeout(100);
      if (verbose) console.log("probe", JSON.stringify(point), offset, ds && JSON.stringify([ds.phase, ds.points[0], ds.corners[0]]));
      if (ds && ds.phase === "second" && close(ds.points[0], point, 1e-3) && ds.corners[0]) return offset;
    }
    return null;
  }
  /** Measure between two scene vertices by real clicks near them, using the offsets the probe found. */
  async function measureCorners(label, a, b, offsetA, offsetB) {
    await startMeasure();
    const pa = await clickScene(a, offsetA);
    let ds = await readMeasure(page);
    assert.ok(ds && ds.phase === "second" && close(ds.points[0], a, 1e-3) && ds.corners[0], `${label}: the first click reports corner ${JSON.stringify(a)}: ${JSON.stringify(ds)}`);
    const pb = await clickScene(b, offsetB);
    ds = await readMeasure(page);
    assert.ok(ds && ds.phase === "done" && close(ds.points[1], b, 1e-3) && ds.corners[1], `${label}: the second click reports corner ${JSON.stringify(b)}: ${JSON.stringify(ds)}`);
    return { label, ds, clicks: { a: { at: [Math.round(pa.x), Math.round(pa.y)], offset: offsetA }, b: { at: [Math.round(pb.x), Math.round(pb.y)], offset: offsetB } } };
  }
  const verifyResult = async (m, expected, tolerance) => {
    const ds = m.ds;
    assert.ok(Math.abs(ds.distance - expected) <= tolerance, `${m.label}: the app's distance ${ds.distance} is the hand calculation ${expected}`);
    assert.equal(await page.getByTestId("design-measure-distance").innerText(), m3(expected), `${m.label}: the stated distance`);
    assert.equal(ds.units, "m");
    assert.ok(ds.accuracyMm > 0.17 && ds.accuracyMm < 0.2, `${m.label}: accuracy bound ${ds.accuracyMm} mm`);
    const resultText = (await page.getByTestId("design-measure-result").innerText()).replace(/\s+/g, " ");
    for (const point of ds.points) assert.ok(resultText.includes(`X ${m3(point[0])} · Y ${m3(point[1])} · Z ${m3(point[2])}`), `${m.label}: the result states the point ${JSON.stringify(point)}: ${resultText}`);
    assert.ok(resultText.includes("(corner)") && /within 0\.\d+ mm/.test(resultText) && /exact by construction/.test(resultText), resultText);
    run.measures.push({ label: m.label, points: ds.points, corners: ds.corners, distance: ds.distance, expected, accuracyMm: ds.accuracyMm, clicks: m.clicks, text: resultText.slice(0, 700) });
  };
  try {
    // Authored numbers, read from the Design workspace before the design is shown in 3D.
    await openDrawing(page, "viewpoint-source.svg", "image/svg+xml", Buffer.from(SYNTHETIC_SVG), 3000);
    await openDesignWorkspace(page);
    const tree = page.locator("details.arch-design-tree");
    if (!(await tree.evaluate((el) => el.open))) await tree.locator("summary").click();
    await tree.getByRole("button", { name: "Wall 1", exact: true }).click();
    await page.waitForTimeout(600);
    const authored = { heightMm: Number(await page.getByLabel("Wall height mm", { exact: true }).inputValue()), lengthMm: Number(await page.getByLabel("Wall length mm", { exact: true }).first().inputValue()) };
    run.authored = authored;
    assert.deepEqual(authored, { heightMm: 2700, lengthMm: 9000 });
    run.showDesign = await showDesignWithButton(page);
    // The roof is turned off with the toolbar button (its label says the state: Roof on / Roof off), so the wall tops can be clicked from above.
    if ((await page.locator(CANVAS).getAttribute("data-roof")) === "true") await page.getByRole("button", { name: /^Roof (on|off)$/ }).first().click({ timeout: 15000 });
    await page.waitForFunction((sel) => document.querySelector(sel)?.dataset.roof === "false", CANVAS, { timeout: 15000 });
    await page.waitForTimeout(600);
    const scene = await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const b = useStudio.getState().designedBuilding; return { units: b.units, bounds: b.bounds, objects: b.objects.length }; });
    run.scene = scene;
    assert.equal(scene.units, "m");

    // Not measuring: the panel is idle and an ordinary click still selects a part.
    await panel.scrollIntoViewIfNeeded();
    assert.equal(await panel.getAttribute("data-phase"), "idle");
    await shot("01-measure-panel-idle.png", "The design's evidence panel with the Measure distance button, idle");
    const heading = () => page.locator(".building-inspector h2").innerText();
    const before = await heading();
    await scrollCanvasIntoView(page, CANVAS);
    const midPx = await projectToClient(page, [1.5, 1.35, 6.08]);
    await page.mouse.click(midPx.x, midPx.y); await page.waitForTimeout(400);
    const picked = await heading();
    run.selectionBeforeMeasure = { before, picked };
    assert.notEqual(picked, before, "an ordinary click selects a part while no measure is running");
    check("selection-works-when-not-measuring", { before, picked });

    // Which of the eight outer corners the app reports as a corner when it is clicked (a corner hidden behind the building is not reachable from this view).
    const XS = [-0.08, 9.08], ZS = [-0.08, 6.08], YS = [0, 2.7];
    const reach = new Map();
    for (const x of XS) for (const z of ZS) for (const y of YS) { const off = await probeCorner([x, y, z]); if (off) reach.set(JSON.stringify([x, y, z]), off); }
    run.reachableCorners = [...reach.keys()].map((k) => JSON.parse(k));
    const has = (pt) => reach.has(JSON.stringify(pt)), off = (pt) => reach.get(JSON.stringify(pt));
    assert.ok(run.reachableCorners.length >= 3, "at least three outer corners can be clicked from this view: " + JSON.stringify(run.reachableCorners));
    const pairs = (pred) => { const out = []; for (const pa of run.reachableCorners) for (const pb of run.reachableCorners) if (pa !== pb && pred(pa, pb)) out.push([pa, pb]); return out; };
    const pickPair = (list, label) => { assert.ok(list.length, "a pair of reachable corners for " + label + " (reachable: " + JSON.stringify(run.reachableCorners) + ")"); return list[0]; };

    // A. a vertical edge = the authored wall height.
    const [va, vb] = pickPair(pairs((p, q) => p[0] === q[0] && p[2] === q[2] && p[1] === 0 && q[1] === 2.7), "a vertical edge");
    const vertical = await measureCorners("A vertical outer corner edge", va, vb, off(va), off(vb));
    await verifyResult(vertical, authored.heightMm / 1000, 1e-6);
    await shot("02-vertical-edge-on-canvas.png", "Vertical corner edge measured: markers on the two corners and the line between them");
    await panel.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
    await shot("03-vertical-edge-result.png", "The result: both corner points with X, Y (vertical) and Z, components, distance 2.700 m and the accuracy basis");
    check("vertical-edge-equals-authored-wall-height", run.measures.at(-1));
    await page.getByTestId("design-measure-clear").click(); await page.waitForTimeout(200);
    assert.equal(await panel.getAttribute("data-phase"), "idle");
    assert.equal((await readMeasure(page)).points.length, 0);

    // B. a long outer edge of the walls (same height, same z): 9.160 m, the outer run of Wall 1 and Wall 3 (authored 9000 mm plus the 80 mm build-up at each end).
    const [ea, eb] = pickPair(pairs((p, q) => p[1] === q[1] && p[2] === q[2] && p[0] < q[0]), "a long outer edge at one height");
    const longEdge = await measureCorners("B long outer edge (same height, same z)", ea, eb, off(ea), off(eb));
    await verifyResult(longEdge, 9.16, 1e-6);
    check("long-edge-9.160", run.measures.at(-1));
    await page.getByTestId("design-measure-clear").click();

    // C. a diagonal between two reachable outer corners that differ in plan: Pythagoras on the stated coordinates (a 3D diagonal when they also differ in height).
    const [da, db] = pickPair([...pairs((p, q) => p[0] !== q[0] && p[2] !== q[2] && p[1] !== q[1]), ...pairs((p, q) => p[0] !== q[0] && p[2] !== q[2])], "a diagonal");
    const diag = await measureCorners("C diagonal between outer corners", da, db, off(da), off(db));
    const d = [db[0] - da[0], db[1] - da[1], db[2] - da[2]], expectedDiag = Math.hypot(...d);
    await verifyResult(diag, expectedDiag, 1e-6);
    run.diagonalHand = { from: da, to: db, components: d, sumSquares: d.reduce((n, v) => n + v * v, 0), distance: expectedDiag };
    await scrollCanvasIntoView(page, CANVAS);
    await shot("04-diagonal-on-canvas.png", "The diagonal between two outer corners");
    await panel.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
    await shot("05-diagonal-result.png", "Result of the diagonal");
    check("diagonal-pythagoras", run.measures.at(-1));
    await page.getByTestId("design-measure-clear").click();

    // A click in the middle of a face keeps the surface point (not a corner).
    await startMeasure();
    await scrollCanvasIntoView(page, CANVAS);
    const face = await projectToClient(page, [1.5, 1.35, 6.08]);
    await page.mouse.click(face.x, face.y); await page.waitForTimeout(300);
    const mid = await readMeasure(page);
    run.midFace = mid;
    assert.equal(mid.phase, "second"); assert.equal(mid.corners[0], false, "mid-face is not a corner");
    assert.ok(Math.abs(mid.points[0][2] - 6.08) < 1e-3, `the surface point lies on the wall face (z ${mid.points[0][2]})`);
    check("mid-face-keeps-surface-point", mid);
    // Escape cancels.
    await page.keyboard.press("Escape"); await page.waitForTimeout(250);
    assert.equal(await panel.getAttribute("data-phase"), "idle");
    assert.match(await status(), /Measurement cancelled/);
    assert.equal((await readMeasure(page)).points.length, 0);
    await panel.scrollIntoViewIfNeeded();
    await shot("06-escape-cancelled.png", "Escape cancels: the status says Measurement cancelled and no points remain");
    check("escape-cancels");

    // Explode refuses in words.
    await page.getByRole("button", { name: /Explode/ }).first().click(); await page.waitForTimeout(600);
    await startMeasure();
    const refused = await status();
    run.refused = refused;
    assert.match(refused, /Turn Explode off/); assert.equal(await panel.getAttribute("data-phase"), "idle");
    await shot("07-explode-refused.png", "With Explode on the measure says why it will not run");
    await page.getByRole("button", { name: /Explode/ }).first().click(); await page.waitForTimeout(400);
    check("explode-refuses");
    run.checks.push({ id: "all", pass: true });
  } catch (error) {
    evidence.failures.push({ viewport: vp.name, error: String(error?.message ?? error).split("\n").slice(0, 4).join(" ") });
    if (!red) console.error(error);
  } finally {
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    await context.close();
  }
}

const browser = await chromium.launch({ headless: true });
try { for (const vp of viewports.filter((v) => !only || v.name.startsWith(only))) await runOne(browser, vp); } finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
evidence.result = red ? (evidence.failures.length === evidence.runs.length ? "RED-AS-EXPECTED" : "NOT-RED") : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(import.meta.dirname, red ? `r09-design-${redName}.json` : "r09-design-green.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, browserErrors: evidence.browserErrors.slice(0, 5) }, null, 2));
if (red ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exitCode = 1;
