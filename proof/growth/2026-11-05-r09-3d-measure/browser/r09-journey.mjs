// R-09 Measurement in 3D: "Picked distance reports coordinates and units with known accuracy", read against an independent calculation.
// Synthetic designs are restored through the real Restore control and shown in Visualise > 3D viewer with the Show my design button. Points are picked
// with real mouse clicks on the canvas. Every EXPECTED value (a corner's coordinates, the distance between corners, where a click on a face lands, what
// lies behind an opening, the stated accuracy) comes from r09-geometry.mjs: the designs as plain millimetre numbers, a textbook camera and a convex-solid
// ray caster. The app is only asked what it reports. Soft checks: a failed check is recorded and the journey goes on.
//   node r09-journey.mjs <base url> [--viewport=desktop|tablet] [--designs=house,irregular,tiny,huge] [--expect-red=<break>] [--tag=<text>]
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { viewports, makeEvidence, sha } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import * as G from "./r09-geometry.mjs";
import * as L from "./r09-lib.mjs";
import { BREAKS, applyBreak } from "./breaks.mjs";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const redArg = args.find((a) => a.startsWith("--expect-red"));
const redName = redArg ? (redArg.split("=")[1] ?? null) : null;
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const designsArg = args.find((a) => a.startsWith("--designs="))?.slice(10).split(",");
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "";
const sizes = only ? viewports.filter((v) => v.name.startsWith(only)) : viewports;
const DESIGNS = designsArg ?? ["house", "irregular", "tiny", "huge"];
const SOURCE_PATHS = ["src/studio/designMeasureLayer.ts", "src/studio/designMeasurement.ts", "src/studio/DesignMeasureControls.tsx", "src/studio/modelMeasurement.ts", "src/studio/SourceBuildingViewer.tsx"];
const runsName = redName ? `runs-expect-red-${redName}` : tag ? `runs-${tag}` : "runs";
const shotDir = join(packageDir, runsName);
mkdirSync(shotDir, { recursive: true });
const fmt = (v, d = 4) => (Number.isFinite(v) ? v.toFixed(d) : String(v));
const mm = (m) => m * 1000;

const evidence = makeEvidence({ schema: "xray.r09-3d-measure/v1", baseUrl, mode: redName ? `expect-red:${redName}` : "green", repoRoot, sourcePaths: SOURCE_PATHS, fixtures: Object.fromEntries(["house", "irregular", "tiny", "huge"].map((k) => [k, `proof/growth/2026-11-05-r09-3d-measure/fixture/r09-${k}.json`])) });
evidence.observations = [];
evidence.measures = [];

function makeRecorder(walk) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    evidence.checks.push({ viewport: walk.name, design: walk.design, stage, id, pass: !!pass, detail });
    console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name.split("-")[0]} ${walk.design} ${stage} ${id}: ${detail}`);
    return !!pass;
  };
}
const observe = (walk, id, says, data) => { evidence.observations.push({ viewport: walk.name, design: walk.design, id, says, data }); console.log(`  obs  ${walk.name.split("-")[0]} ${walk.design} ${id}: ${says}`); };

let redShots = [];
async function shot(page, walk, name) {
  if (redName && !redShots.some((prefix) => `${walk.design}-${name}`.startsWith(prefix))) return;
  const path = join(shotDir, `${walk.design}-${name}-${walk.name}.png`);
  const bytes = await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: path.slice(packageDir.length + 1).replace(/\\/g, "/"), viewport: walk.name, design: walk.design, bytes: bytes.length, sha256: sha(bytes) });
}

// ------------------------------------------------------------------------------------------------ one design, one size
async function walkDesign(browser, vp, key) {
  const errors = [];
  const walk = { name: vp.name, design: key, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(walk);
  let session = null;
  try {
    session = await L.loadDesign(browser, vp, baseUrl, key, errors);
    const { page } = session;
    const isHouse = key === "house", ring = isHouse ? null : G.RINGS[key];
    const box = isHouse ? G.houseBox() : G.ringBox(ring), solids = isHouse ? G.designSolids() : G.ringSolids(ring);
    const maxAbs = isHouse ? L.houseMaxAbs() : L.ringMaxAbs(ring);
    const boundMm = L.independentBoundMm(maxAbs);
    const world = { rect: null, cam: null };
    /** Scroll the canvas to the middle, read its box, and build the independent camera for it. */
    const refresh = async () => {
      world.rect = await L.canvasRect(page);
      const fit = G.fitCamera(box, world.rect.width, world.rect.height);
      world.cam = G.cameraFor({ position: fit.position, target: fit.centre, width: world.rect.width, height: world.rect.height });
      world.fit = fit;
      return world;
    };
    await refresh();
    const header = session.header;
    record("setup", "design-restored", isHouse ? /4 walls\s*.\s*2 openings\s*.\s*1 levels/.test(header) && header.includes("R-09 measure house (synthetic)") : /4 walls\s*.\s*0 openings\s*.\s*1 levels/.test(header) && header.includes(ring.name), `the Design header names the restored synthetic design (${isHouse ? "4 walls, 2 openings" : ring.name})`);
    {
      const app = await L.cameraNow(page);
      const dPos = G.dist(app.position, world.fit.position), dTgt = G.dist(app.target, world.fit.centre);
      record("setup", "camera-fit", dPos < 2e-4 && dTgt < 2e-4, `the viewer's camera (position ${app.position.map((v) => fmt(v, 3)).join(",")}) is where the Fit rule puts it for this design: position ${fmt(dPos, 9)} m, target ${fmt(dTgt, 9)} m from the independent calculation (the design is drawn to 0.1 mm, so they agree to about that)${world.fit.unclamped < G.FIT.minDistance ? " (distance held at the viewer's 2 m minimum)" : ""}`);
    }

    // ---------------------------------------------------------------- helpers bound to this page
    const pxSize = (t) => (2 * t * world.cam.tanHalf) / world.rect.height;           // metres per pixel at depth t
    /** Candidate click pixels around a world point, nearest to `wantPx` first. */
    const offsets = (wantPx) => { const out = []; for (let dx = -8; dx <= 8; dx++) for (let dy = -8; dy <= 8; dy++) out.push([dx, dy, Math.abs(Math.hypot(dx, dy) - wantPx)]); return out.sort((a, b) => a[2] - b[2]); };
    /** A whole-pixel click near the drawing of `target` where the independent ray caster says the click lands on a surface that satisfies `accept`. */
    // Every point the model can offer as a snap corner (independent: solid corners, plus the wall slices cut at each height where the design changes).
    const cuts = isHouse ? [0, DESIGN_HEIGHT_M, 0.8, 2.0, 2.1] : [0, G.ringNumbers(ring).H];
    const vertices = G.snapCandidates(solids, cuts);
    const vertexPixels = () => vertices.map((v) => ({ v, p: G.clientOf(world.cam, world.rect, v) })).filter((e) => e.p);
    /**
     * A whole-pixel click near the drawing of `target` where the independent ray caster says the click lands on a surface that satisfies `accept`.
     * mode "corner": the target must be the nearest snap corner to the click by at least 1.5 px (so the intended corner is the unambiguous answer);
     * mode "surface": no snap corner may lie within 16 px of the click (so a snap is not expected and a surface point is).
     */
    const choosePixel = async (target, wantPx, accept = () => true, mode = wantPx > 0 ? "corner" : "surface") => {
      const base = G.clientOf(world.cam, world.rect, target);
      if (!base) return null;
      const tCorner = G.dist(target, world.cam.position), vp2 = vertexPixels();
      for (const [dx, dy] of offsets(wantPx)) {
        const x = Math.round(base.x + dx), y = Math.round(base.y + dy);
        if (x < world.rect.left + 6 || x > world.rect.left + world.rect.width - 6 || y < world.rect.top + 6 || y > world.rect.top + world.rect.height - 6) continue;
        const s = G.firstSurface(solids, world.cam, world.rect, x, y);
        if (!s) continue;
        if (G.dist(s.point, target) > 8 * pxSize(tCorner)) continue;          // the click lands on the surface right at the target, not behind it
        if (!accept(s)) continue;
        const others = vp2.filter((e) => G.dist(e.v, target) > 1e-4).map((e) => Math.hypot(e.p.x - x, e.p.y - y));
        const nearestOther = Math.min(...others), own = Math.hypot(x - base.x, y - base.y);
        if (mode === "corner" && !(own + 1.5 <= nearestOther)) continue;
        if (mode === "surface" && !(nearestOther >= 16)) continue;
        if (!(await L.onCanvas(page, x, y))) continue;
        return { x, y, offset: [dx, dy], px: own, nearestOtherCornerPx: +nearestOther.toFixed(1), surface: s, base };
      }
      return null;
    };
    const reachable = async (target) => {
      const p = G.clientOf(world.cam, world.rect, target);
      return !!p && G.visibleFromCamera(solids, world.cam, target) && p.x > world.rect.left + 6 && p.x < world.rect.left + world.rect.width - 6 && p.y > world.rect.top + 6 && p.y < world.rect.top + world.rect.height - 6 && (await L.onCanvas(page, Math.round(p.x), Math.round(p.y)));
    };
    const stateText = async () => ({ status: await L.readStatus(page), phase: await L.readPhase(page), ds: await L.readState(page) });

    /** The standard family of checks on a finished two-corner measurement against numbers from the design. */
    const reportChecks = async (stage, label, expect, clicks, extra = {}) => {
      const ds = await L.readState(page), rep = await L.readReport(page);
      const exp = expect.points, expDist = G.dist(exp[0], exp[1]);
      if (!ds || !rep || ds.phase !== "done" || rep.points.length !== 2) { record(stage, "measure-done", false, `${label}: the measure did not finish (phase ${ds?.phase}, ${rep?.points.length ?? 0} points shown)`); return null; }
      const boundDs = ds.accuracyMm, tolM = boundDs / 1000;
      record(stage, "corners", ds.corners.every(Boolean) && rep.points.every((p) => p.kind === "corner"), `${label}: both points are reported as corners (${ds.corners.join(",")}; panel: ${rep.points.map((p) => p.kind).join(",")})`);
      const dev = ds.points.map((p, i) => Math.max(...[0, 1, 2].map((a) => Math.abs(p[a] - exp[i][a]))));
      record(stage, "coords", dev.every((d) => d <= tolM), `${label}: reported coordinates ${ds.points.map((p) => "(" + p.map((v) => fmt(v, 5)).join(", ") + ")").join(" and ")} against the design's ${exp.map((p) => "(" + p.map((v) => fmt(v, 5)).join(", ") + ")").join(" and ")}: largest difference ${fmt(mm(Math.max(...dev)), 4)} mm, stated accuracy ${fmt(boundDs, 4)} mm`);
      const devText = rep.points.map((p, i) => Math.max(...[0, 1, 2].map((a) => Math.abs(p.xyz[a] - exp[i][a]))));
      record(stage, "coords-text", devText.every((d) => d <= rep.accuracyMm / 1000 + 1e-9), `${label}: the figures a person reads (${rep.points.map((p) => "(" + p.xyz.join(", ") + ")").join(" and ")}) differ from the design by at most ${fmt(mm(Math.max(...devText)), 3)} mm; the accuracy line states ${fmt(rep.accuracyMm, 2)} mm`);
      record(stage, "distance", Math.abs(ds.distance - expDist) <= tolM, `${label}: reported distance ${fmt(ds.distance, 6)} m against the design's ${fmt(expDist, 6)} m (the distance between those corners computed from the design numbers): difference ${fmt(mm(Math.abs(ds.distance - expDist)), 4)} mm, stated accuracy ${fmt(boundDs, 4)} mm${expect.authored ? "; authored: " + expect.authored : ""}`);
      record(stage, "distance-text", Math.abs(rep.distance - expDist) <= rep.accuracyMm / 1000 + 1e-9, `${label}: the distance a person reads (${rep.distanceText}) differs from the design's ${fmt(expDist, 6)} m by ${fmt(mm(Math.abs(rep.distance - expDist)), 3)} mm; the accuracy line states ${fmt(rep.accuracyMm, 2)} mm`);
      const compExp = [0, 1, 2].map((a) => exp[1][a] - exp[0][a]);
      record(stage, "components", rep.components && rep.components.every((c, a) => Math.abs(c - compExp[a]) <= 0.0005 + tolM), `${label}: signed components shown ${JSON.stringify(rep.components)} against the design's ${JSON.stringify(compExp.map((v) => +v.toFixed(5)))}`);
      record(stage, "units", ds.units === "m" && /Distance \S+ \d[\d.]* m\b/.test(rep.text) && /X -?[\d.]+ m/.test(rep.text) && /\(vertical\)/.test(rep.text), `${label}: units stated as metres in the state (${ds.units}) and on every figure of the panel; Y named as the vertical axis`);
      record(stage, "accuracy", Math.abs(boundDs - boundMm) < 1e-6 && Math.abs(rep.accuracyMm - L.independentStatedMm(boundMm)) < 1e-9 && /Float32/.test(rep.accuracyLine) && /figures shown to 0\.1 mm/.test(rep.accuracyLine) && /not a survey/.test(rep.accuracyLine), `${label}: the state's bound ${fmt(boundDs, 5)} mm equals ${fmt(boundMm, 5)} mm (Float32 spacing at this design's largest coordinates ${maxAbs.map((v) => fmt(v, 3)).join(", ")} m plus 0.05 mm at each end); the panel states "within ${rep.accuracyMm} mm", which is that bound plus half the 0.1 mm display step rounded up (${fmt(L.independentStatedMm(boundMm), 2)}); the line names its basis`);
      evidence.measures.push({ viewport: vp.name, design: key, stage, label, clicks, expectedPoints: exp, expectedDistance: expDist, reported: { points: ds.points, corners: ds.corners, distance: ds.distance, accuracyMm: ds.accuracyMm }, panel: { points: rep.points, distance: rep.distanceText, accuracyMm: rep.accuracyMm, text: rep.text.slice(0, 600) }, ...extra });
      return { ds, rep };
    };

    /** Start a measure and pick two world corners with real clicks near them; returns the click records. */
    const pickCorners = async (stage, label, a, b, want = { aPx: 3.5, bPx: 3.5 }, acceptA, acceptB) => {
      await refresh();
      if (!(await reachable(a)) || !(await reachable(b))) { record(stage, "reachable", false, `${label}: both corners can be clicked from this view (independent visibility and element-under-pointer): ${JSON.stringify(a)} ${await reachable(a)}, ${JSON.stringify(b)} ${await reachable(b)}`); return null; }
      const ca = await choosePixel(a, want.aPx, acceptA), cb = await choosePixel(b, want.bPx, acceptB);
      if (!ca || !cb) { record(stage, "reachable", false, `${label}: a click pixel on a surface at each corner was found (${!!ca}, ${!!cb})`); return null; }
      await L.startMeasure(page);
      await refresh();                                                       // starting the measure may move the page; the camera maths is re-based on the box now
      const ca2 = await choosePixel(a, want.aPx, acceptA), cb2 = await choosePixel(b, want.bPx, acceptB);
      const first = await L.clickAt(page, ca2.x, ca2.y);
      const mid = await L.readState(page);
      const marker = await markerCheck(stage, label + " first point", a, mid);
      const second = await L.clickAt(page, cb2.x, cb2.y);
      return { ca: ca2, cb: cb2, first, second, mid, marker };
    };

    /** The marker ring the layer draws at a reported point: its centre, read from the canvas pixels, is where the independent camera draws the design point. */
    const markerCheck = async (stage, label, expectedWorld, state) => {
      const p = G.clientOf(world.cam, world.rect, expectedWorld);
      const px = [p.x - world.rect.left, p.y - world.rect.top];
      const found = await page.evaluate(({ sel, px }) => {
        const c = document.querySelector(sel), o = document.createElement("canvas"); o.width = c.width; o.height = c.height;
        const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0);
        const R = 14, x0 = Math.max(0, Math.round(px[0]) - R), y0 = Math.max(0, Math.round(px[1]) - R), w = Math.min(c.width - x0, 2 * R + 1), h = Math.min(c.height - y0, 2 * R + 1);
        const d = x.getImageData(x0, y0, w, h).data; let n = 0, sx = 0, sy = 0;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (j * w + i) * 4, r = d[k], g = d[k + 1], b = d[k + 2]; if (r > 150 && g < 100 && b > 70 && b < 190 && r - g > 80) { n++; sx += x0 + i + 0.5; sy += y0 + j + 0.5; } }
        return { n, cx: n ? sx / n : null, cy: n ? sy / n : null };
      }, { sel: L.CANVAS, px });
      const err = found.n ? Math.hypot(found.cx - px[0], found.cy - px[1]) : Infinity;
      record(stage, "marker", found.n >= 20 && err <= 2.5, `${label}: the marker ring the app draws (${found.n} magenta pixels) is centred ${fmt(err, 2)} px from where the independent camera draws the design point (${fmt(px[0], 1)}, ${fmt(px[1], 1)})`);
      return { ...found, err };
    };

    const clear = async () => { const c = page.getByTestId("design-measure-clear"); if (await c.count()) { await c.click(); await page.waitForTimeout(150); } const cancel = page.getByTestId("design-measure-cancel"); if (await cancel.count()) { await cancel.click(); await page.waitForTimeout(150); } };

    // ---------------------------------------------------------------- corner measurements
    const near = (target, tolPx = 8) => (s) => G.dist(s.point, target) <= tolPx * pxSize(G.dist(target, world.cam.position));
    if (isHouse) {
      const T = { neTop: [6.1, 2.7, 4.1], seTop: [6.1, 2.7, -0.1], neFoot: [6.1, 0, 4.1], neInnerTop: [5.9, 2.7, 3.9], slabNW: [-0.3, 0, 4.3], slabSE: [6.3, 0, -1.5], apBL: [2.4, 0.8, 4.1], apBR: [3.6, 0.8, 4.1] };
      // V: the vertical edge of the outer corner = the authored wall height (2700 mm). The foot is clicked on the wall face just above the foot (the slab top is flush with it).
      {
        const stage = "V";
        const r = await pickCorners(stage, "vertical outer corner edge", T.neFoot, T.neTop, { aPx: 4, bPx: 3.5 }, (s) => s.cls === "wall" && s.point[1] > 0.02, (s) => s.cls === "wall");
        if (r) {
          await reportChecks(stage, "vertical outer corner edge (6.1, 0, 4.1) to (6.1, 2.7, 4.1)", { points: [T.neFoot, T.neTop], authored: "Wall height 2700 mm" }, { a: r.ca, b: r.cb });
          record(stage, "distance-is-authored-height", Math.abs((await L.readState(page)).distance - DESIGN_HEIGHT_M) <= 0.0002, `the vertical edge measures ${fmt((await L.readState(page)).distance, 5)} m; the design's level height is ${DESIGN_HEIGHT_M} m`);
          await refresh(); await shot(page, walk, "V-vertical-edge-on-canvas");
          await page.getByTestId("design-measure-result").scrollIntoViewIfNeeded(); await page.waitForTimeout(250); await shot(page, walk, "V-vertical-edge-result");
        }
        await clear();
      }
      // L: the long outer edge at the top of the east wall: the design's depth 4000 plus the wall thickness 200 = 4.2 m
      {
        const stage = "L";
        const r = await pickCorners(stage, "outer top edge of the east wall", T.neTop, T.seTop, { aPx: 3.5, bPx: 3.5 }, near(T.neTop), near(T.seTop));
        if (r) { await reportChecks(stage, "outer top edge (6.1, 2.7, 4.1) to (6.1, 2.7, -0.1)", { points: [T.neTop, T.seTop], authored: "depth 4000 + wall thickness 200 mm" }, { a: r.ca, b: r.cb }); await refresh(); await shot(page, walk, "L-long-edge-on-canvas"); }
        await clear();
      }
      // W: across the top of the mitred corner: the outer corner and the inner corner of the same wall top are about 10 px apart on screen, both within the snap reach; the nearer one must win
      {
        const stage = "W";
        const r = await pickCorners(stage, "across the wall top at the NE corner", T.neTop, T.neInnerTop, { aPx: 3, bPx: 3 }, near(T.neTop, 6), near(T.neInnerTop, 6));
        if (r) {
          const pa = G.clientOf(world.cam, world.rect, T.neTop), pb = G.clientOf(world.cam, world.rect, T.neInnerTop);
          await reportChecks(stage, "wall top at the NE corner, outer (6.1, 2.7, 4.1) to inner (5.9, 2.7, 3.9)", { points: [T.neTop, T.neInnerTop], authored: "mitre of a 200 mm wall: 0.2 m both ways" }, { a: r.ca, b: r.cb, cornersApartOnScreenPx: +Math.hypot(pa.x - pb.x, pa.y - pb.y).toFixed(1) });
        }
        await clear();
      }
      // A: the width of the aperture (design: 1200 mm), picked on the wall face between the sill (0.8 m) and the head (2.0 m)
      {
        const stage = "A";
        const inBand = (xMin, xMax) => (s) => s.cls === "wall" && s.point[1] > 0.84 && s.point[1] < 1.96 && s.point[0] >= xMin && s.point[0] <= xMax;
        const r = await pickCorners(stage, "aperture width", T.apBL, T.apBR, { aPx: 3.5, bPx: 3.5 }, inBand(2.2, 2.4), inBand(3.6, 3.8));
        if (r) { await reportChecks(stage, "aperture bottom left (2.4, 0.8, 4.1) to bottom right (3.6, 0.8, 4.1)", { points: [T.apBL, T.apBR], authored: "opening width 1200 mm" }, { a: r.ca, b: r.cb }); await refresh(); await shot(page, walk, "A-aperture-width-on-canvas"); }
        await clear();
      }
      // F: the farthest two corners of the design that can both be clicked: opposite corners of the slab top
      {
        const stage = "F";
        const r = await pickCorners(stage, "far corners of the slab", T.slabNW, T.slabSE, { aPx: 3.5, bPx: 3.5 }, near(T.slabNW), near(T.slabSE));
        if (r) { await reportChecks(stage, "slab corners (-0.3, 0, 4.3) to (6.3, 0, -1.5)", { points: [T.slabNW, T.slabSE], authored: "slab outline -300..6300 by -1500..4300 mm" }, { a: r.ca, b: r.cb }); await refresh(); await shot(page, walk, "F-far-corners-on-canvas"); }
        await clear();
      }

      // ---------------------------------------------------------------- snap reach: 14 px, the nearest corner, a surface point beyond it
      {
        const stage = "N";
        const rows = [];
        for (const want of [4, 10, 16, 22]) {
          await L.startMeasure(page);                                           // starting may scroll the page: everything below is computed after it
          await refresh();
          const base = G.clientOf(world.cam, world.rect, T.neTop), along = G.clientOf(world.cam, world.rect, [6.1, 2.7, 3.0]);
          const dir = [along.x - base.x, along.y - base.y], len = Math.hypot(...dir), u = [dir[0] / len, dir[1] / len], vp2 = vertexPixels();
          // along the top edge of the east wall's outer face, a few px down onto the face, so the click is on that face and nothing else
          const perp = want <= 6 ? 2 : 6, along6 = Math.sqrt(Math.max(want * want - perp * perp, 0)), x = Math.round(base.x + u[0] * along6), y = Math.round(base.y + u[1] * along6 + perp);
          const s = G.firstSurface(solids, world.cam, world.rect, x, y);
          const near = vp2.map((e) => ({ v: e.v, d: Math.hypot(e.p.x - x, e.p.y - y) })).sort((a, b) => a.d - b.d)[0];
          const onFace = !!s && s.id === "wall-east:whole" && s.n[0] > 0.9 && (await L.onCanvas(page, x, y));
          if (!onFace) { record(stage, `snap-${want}px`, false, `the independent ray at (${x}, ${y}) lands on ${s?.id} with normal ${JSON.stringify(s?.n)}, not on the east wall's outer face (or the pixel is covered)`); await page.keyboard.press("Escape"); continue; }
          await L.clickAt(page, x, y);
          const st = await L.readState(page);
          await page.keyboard.press("Escape"); await page.waitForTimeout(120);
          const wantCorner = near.d <= 14;
          const gotPoint = st?.points?.[0], isCorner = !!st?.corners?.[0];
          const onTarget = gotPoint && G.dist(gotPoint, near.v) <= boundMm / 1000;
          const matchesRay = gotPoint && G.dist(gotPoint, s.point) <= boundMm / 1000;
          rows.push({ want, click: [x, y], nearestCornerPx: +near.d.toFixed(2), nearestCorner: near.v, expectCorner: wantCorner, gotCorner: isCorner, point: gotPoint, ray: s.point });
          record(stage, `snap-${want}px`, wantCorner ? isCorner && onTarget : !isCorner && matchesRay, `click at (${x}, ${y}), ${fmt(near.d, 1)} px from the nearest corner ${JSON.stringify(near.v.map((v) => +v.toFixed(3)))} on the east wall's outer face: the stated rule (a corner within a few pixels snaps to it; the code's reach is 14 px) expects ${wantCorner ? "that corner" : "a surface point at the independent ray's hit " + JSON.stringify(s.point.map((v) => +v.toFixed(4)))}; the app reports ${gotPoint ? (isCorner ? "corner" : "surface") : "nothing"} ${JSON.stringify(gotPoint?.map((v) => +v.toFixed(4)))}`);
        }
        evidence.measures.push({ viewport: vp.name, design: key, stage, label: "snap reach", rows });
      }

      // ---------------------------------------------------------------- surface picks
      {
        const surfaceStage = async (stage, label, target, planeCheck) => {
          await refresh();
          const c = await choosePixel(target, 0, (s) => s.cls !== "door");
          if (!c) { record(stage, "reachable", false, `${label}: no clickable pixel at ${JSON.stringify(target)}`); return null; }
          await L.startMeasure(page);
          await refresh();
          const c2 = await choosePixel(target, 0, (s) => s.cls !== "door");
          const click = await L.clickAt(page, c2.x, c2.y);
          const st = await L.readState(page), status = await L.readStatus(page);
          const rect = world.rect, got = st?.points?.[0];
          // the expected point is the independent ray's first surface for the client position the page really received
          const recv = click.received, s = G.firstSurface(solids, world.cam, rect, recv[0], recv[1]);
          const dev = got && s ? G.dist(got, s.point) : Infinity;
          record(stage, "surface-point", !!got && st.corners[0] === false && dev <= boundMm / 1000, `${label}: click at (${recv[0]}, ${recv[1]}); the app reports a surface point ${JSON.stringify(got?.map((v) => +v.toFixed(5)))}; the independent ray (camera and design only) lands at ${JSON.stringify(s?.point?.map((v) => +v.toFixed(5)))} on ${s?.id}: ${fmt(mm(dev), 4)} mm apart, independent bound ${fmt(boundMm, 4)} mm`);
          if (planeCheck) record(stage, "on-face-plane", got && planeCheck.every(([axis, value]) => Math.abs(got[axis] - value) <= boundMm / 1000), `${label}: the point lies on the design's face plane ${planeCheck.map(([a, v]) => "xyz"[a] + " = " + v).join(", ")} (reported ${planeCheck.map(([a]) => "xyz"[a] + " " + fmt(got?.[a], 5)).join(", ")})`);
          record(stage, "status-says-surface", /picked on a surface at X -?[\d.]+ m, Y -?[\d.]+ m, Z -?[\d.]+ m/.test(status), `${label}: the status line says "${status.slice(0, 160)}"`);
          return { c: c2, st, s, click };
        };
        // S1: a point on the outer face of the north wall left of the aperture (face plane z = 4.1)
        const s1 = await surfaceStage("S1", "face of the north wall", [1.0, 1.5, 4.1], [[2, 4.1]]);
        if (s1) {
          // the same pixel a second time ends the measure with a distance of zero
          const again = await L.clickAt(page, s1.c.x, s1.c.y);
          const rep = await L.readReport(page), ds = await L.readState(page);
          record("S1", "same-point-twice", ds?.phase === "done" && ds.distance === 0 && /^0\.0+ m$/.test(rep?.distanceText ?? ""), `the same pixel picked twice: distance ${fmt(ds?.distance, 9)} m, panel "${rep?.distanceText}", components ${JSON.stringify(rep?.components)}`);
          record("S1", "same-point-accuracy", Number.isFinite(rep?.accuracyMm) && /within/.test(rep?.accuracyLine ?? ""), `the zero distance still states its accuracy ("${rep?.accuracyLine?.slice(0, 60)}...")`);
          await refresh(); await shot(page, walk, "S1-same-point-twice-on-canvas");
          void again;
        }
        await clear();
        // S2: the top face of the east wall (face plane y = 2.7)
        await surfaceStage("S2", "top of the east wall", [6.0, 2.7, 2.0], [[1, 2.7]]);
        await clear();
        // S3: the east face of the east wall (plane x = 6.1), lower down, together with S2's point a distance between two surface points
        {
          const stage = "S3";
          await refresh();
          const a = await choosePixel([6.1, 1.5, 3.0], 0, () => true), b = await choosePixel([6.1, 1.4, 1.6], 0, () => true);
          if (!a || !b) record(stage, "reachable", false, "two clickable pixels on the east face");
          else {
            await L.startMeasure(page); await refresh();
            const a2 = await choosePixel([6.1, 1.5, 3.0], 0, () => true), b2 = await choosePixel([6.1, 1.4, 1.6], 0, () => true);
            const ca = await L.clickAt(page, a2.x, a2.y), cb = await L.clickAt(page, b2.x, b2.y);
            const ds = await L.readState(page), rep = await L.readReport(page);
            const sa = G.firstSurface(solids, world.cam, world.rect, ca.received[0], ca.received[1]), sb = G.firstSurface(solids, world.cam, world.rect, cb.received[0], cb.received[1]);
            const expD = G.dist(sa.point, sb.point), tol = ds.accuracyMm / 1000; // the result states its accuracy
            record(stage, "surface-distance", ds.phase === "done" && ds.corners.every((c) => !c) && Math.abs(ds.distance - expD) <= 2 * tol && ds.points.every((p, i) => G.dist(p, [sa, sb][i].point) <= tol), `two surface points on the east face: reported ${fmt(ds.distance, 6)} m between ${JSON.stringify(ds.points.map((p) => p.map((v) => +v.toFixed(4))))}; the independent rays land at ${JSON.stringify([sa, sb].map((s) => s.point.map((v) => +v.toFixed(4))))}, ${fmt(expD, 6)} m apart; stated accuracy ${fmt(ds.accuracyMm, 4)} mm`);
            record(stage, "surface-on-plane", ds.points.every((p) => Math.abs(p[0] - 6.1) <= tol), `both surface points lie on the east face plane x = 6.1 (reported ${ds.points.map((p) => fmt(p[0], 5)).join(", ")})`);
            record(stage, "surface-labels", rep?.points.every((p) => p.kind === "surface"), `the panel labels both points as surface points (${rep?.points.map((p) => p.kind).join(", ")})`);
            evidence.measures.push({ viewport: vp.name, design: key, stage, label: "two surface points", reported: ds.points, expected: [sa.point, sb.point], distance: ds.distance, expectedDistance: expD });
          }
          await clear();
        }
        // S4: a click through the void aperture lands on what is behind it, not on the wall
        {
          const stage = "S4";
          await refresh();
          const target = [3.0, 1.4, 4.1];
          const p = G.clientOf(world.cam, world.rect, target), x = Math.round(p.x), y = Math.round(p.y);
          const s = G.firstSurface(solids, world.cam, world.rect, x, y);
          const behind = s && Math.abs(s.point[2] - 4.1) > 0.3;
          record(stage, "independent-sees-through", !!behind, `the independent ray through the middle of the aperture (client ${x}, ${y}) passes the wall plane and lands at ${JSON.stringify(s?.point?.map((v) => +v.toFixed(4)))} on ${s?.id} (z = 4.1 is the wall's outer face)`);
          if (behind && (await L.onCanvas(page, x, y))) {
            await L.startMeasure(page); await refresh();
            const q = G.clientOf(world.cam, world.rect, target), x2 = Math.round(q.x), y2 = Math.round(q.y);
            const click = await L.clickAt(page, x2, y2);
            const st = await L.readState(page), got = st?.points?.[0], s2 = G.firstSurface(solids, world.cam, world.rect, click.received[0], click.received[1]);
            record(stage, "through-opening", !!got && !!s2 && G.dist(got, s2.point) <= boundMm / 1000 && Math.abs(got[2] - 4.1) > 0.3, `a click through the aperture is reported at ${JSON.stringify(got?.map((v) => +v.toFixed(5)))} (the wall face would be z = 4.1); independent: ${JSON.stringify(s2?.point?.map((v) => +v.toFixed(5)))} on ${s2?.id}, ${fmt(mm(got && s2 ? G.dist(got, s2.point) : Infinity), 4)} mm apart`);
            await page.keyboard.press("Escape"); await page.waitForTimeout(150);
          }
        }
      }
    }

    // ---------------------------------------------------------------- the rings (irregular, tiny, huge): vertical edge, top edge, accuracy
    if (!isHouse) {
      const n = G.ringNumbers(ring), o = n.outer;
      const T = { neTop: [o.x1, n.H, o.z1], seTop: [o.x1, n.H, o.z0], neFoot: [o.x1, 0, o.z1], neInnerTop: [n.inner.x1, n.H, n.inner.z1] };
      {
        const stage = "V";
        const r = await pickCorners(stage, "vertical outer corner edge", T.neFoot, T.neTop, { aPx: 4, bPx: 3.5 }, (s) => s.point[1] > 0.02 * Math.max(n.H, 1e-9), () => true);
        if (r) {
          await reportChecks(stage, `vertical outer corner edge, wall height ${ring.heightMm} mm`, { points: [T.neFoot, T.neTop], authored: `wall height ${ring.heightMm} mm` }, { a: r.ca, b: r.cb });
          await refresh(); await shot(page, walk, "V-vertical-edge-on-canvas");
          await page.getByTestId("design-measure-result").scrollIntoViewIfNeeded(); await page.waitForTimeout(250); await shot(page, walk, "V-vertical-edge-result");
        }
        await clear();
      }
      {
        const stage = "L";
        const r = await pickCorners(stage, "outer top edge of the east wall", T.neTop, T.seTop, { aPx: 3.5, bPx: 3.5 }, near(T.neTop), near(T.seTop));
        if (r) { await reportChecks(stage, `outer top edge, depth ${ring.depthMm} + thickness ${ring.thicknessMm} mm`, { points: [T.neTop, T.seTop], authored: `depth ${ring.depthMm} + wall thickness ${ring.thicknessMm} mm` }, { a: r.ca, b: r.cb }); await refresh(); await shot(page, walk, "L-long-edge-on-canvas"); }
        await clear();
      }
    }

    // ---------------------------------------------------------------- empty space is refused in words; the measure carries on
    {
      const stage = "E";
      await refresh();
      // a pixel the independent ray caster says shows no solid, on the canvas itself, away from every toolbar
      let spot = null;
      for (const [fx, fy] of [[0.93, 0.55], [0.07, 0.6], [0.93, 0.8], [0.5, 0.06], [0.06, 0.92]]) {
        const x = Math.round(world.rect.left + fx * world.rect.width), y = Math.round(world.rect.top + fy * world.rect.height);
        if (!G.firstSurface(solids, world.cam, world.rect, x, y) && (await L.onCanvas(page, x, y))) { spot = { x, y }; break; }
      }
      if (!spot) record(stage, "empty-spot", false, "a clickable pixel showing no solid was found");
      else {
        await L.startMeasure(page);
        await refresh();                                                        // starting may scroll the page: the spot is found again after it
        spot = null;
        for (const [fx, fy] of [[0.93, 0.55], [0.07, 0.6], [0.93, 0.8], [0.5, 0.06], [0.06, 0.92]]) {
          const x = Math.round(world.rect.left + fx * world.rect.width), y = Math.round(world.rect.top + fy * world.rect.height);
          if (!G.firstSurface(solids, world.cam, world.rect, x, y) && (await L.onCanvas(page, x, y))) { spot = { x, y }; break; }
        }
        await L.clickAt(page, spot.x, spot.y);
        const a = await stateText();
        record(stage, "first-refused-in-words", /No visible model surface was hit/.test(a.status) && a.phase === "first" && a.ds.points.length === 0, `empty space at (${spot.x}, ${spot.y}) as the first point: status "${a.status}", phase ${a.phase}, ${a.ds.points.length} points kept`);
        // a valid first point, then empty space again, then a valid second point: the measure is still alive
        const tgt = isHouse ? [6.1, 2.7, 4.1] : null;
        const t = tgt ?? (() => { const n = G.ringNumbers(ring); return [n.outer.x1, n.H, n.outer.z1]; })();
        const c1 = await choosePixel(t, 3.5, near(t, 8));
        if (c1) {
          await L.clickAt(page, c1.x, c1.y);
          const b0 = await stateText();
          await L.clickAt(page, spot.x, spot.y);
          const b1 = await stateText();
          record(stage, "second-refused-in-words", /No visible model surface was hit/.test(b1.status) && b1.phase === "second" && b1.ds.points.length === 1, `empty space as the second point: status "${b1.status}", phase ${b1.phase}, the first point (${b1.ds.points[0]?.map((v) => +v.toFixed(3)).join(", ")}) is kept`);
          const c2 = await choosePixel(isHouse ? [6.1, 2.7, -0.1] : (() => { const n = G.ringNumbers(ring); return [n.outer.x1, n.H, n.outer.z0]; })(), 3.5, () => true);
          if (c2) { await L.clickAt(page, c2.x, c2.y); const b2 = await L.readState(page); record(stage, "carries-on", b2?.phase === "done" && Number.isFinite(b2.distance), `after the refusals a valid second point still ends the measure: phase ${b2?.phase}, distance ${fmt(b2?.distance, 4)} m`); }
          void b0;
        }
        await refresh(); await shot(page, walk, "E-after-empty-click");
        await clear();
      }
    }

    // ---------------------------------------------------------------- reload (house only): the design persists, the same clicks give the same report
    if (isHouse) {
      const stage = "R";
      const T = { neFoot: [6.1, 0, 4.1], neTop: [6.1, 2.7, 4.1] };
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
      const { showDesignWithButton } = await import("../../2026-10-25-r08-record-restore/browser/button-lib.mjs");
      let reshown = false;
      try { await showDesignWithButton(page); reshown = true; } catch { reshown = false; }
      record(stage, "design-back-after-reload", reshown, "after a reload the design is still stored and Show my design shows it again");
      if (reshown) {
        await L.recordPointerUps(page); await page.waitForTimeout(1000); await refresh();
        const r = await pickCorners(stage, "vertical edge after reload", T.neFoot, T.neTop, { aPx: 4, bPx: 3.5 }, (s) => s.cls === "wall" && s.point[1] > 0.02, (s) => s.cls === "wall");
        if (r) await reportChecks(stage, "vertical edge after reload", { points: [T.neFoot, T.neTop], authored: "Wall height 2700 mm" }, { a: r.ca, b: r.cb });
        await clear();
        // Units: Imperial is a per-device choice (Settings > Measurement > Units). Observation only: what the 3D measure shows once it is chosen.
        await page.getByRole("button", { name: "Settings", exact: true }).first().click(); await page.waitForTimeout(500);
        const aside = page.locator("aside.workspace-settings");
        await aside.getByRole("button", { name: "Measurement", exact: true }).click();
        await aside.locator("fieldset.unit-choice").getByRole("radio", { name: /^Imperial/ }).click(); await page.waitForTimeout(400);
        await page.getByRole("button", { name: "Settings", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(400);
        const stored = await page.evaluate(() => { try { return localStorage.getItem("xray:unit-system:v1"); } catch { return "unreadable"; } });
        await refresh();
        const r2 = await pickCorners("U", "vertical edge with Imperial chosen", T.neFoot, T.neTop, { aPx: 4, bPx: 3.5 }, (s) => s.cls === "wall" && s.point[1] > 0.02, (s) => s.cls === "wall");
        const rep2 = await L.readReport(page);
        observe(walk, "units-imperial-not-applied", "with Imperial chosen in Settings the 3D measure still reports metres", { unitSystemStored: stored, distanceShown: rep2?.distanceText, firstPoint: rep2?.points?.[0]?.xyz, hadMeasure: !!r2 });
        await page.getByTestId("design-measure-result").scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(250); await shot(page, walk, "U-imperial-chosen-result");
        await page.evaluate(() => { try { localStorage.removeItem("xray:unit-system:v1"); } catch { /* none */ } });
      }
    }
    if (errors.length) observe(walk, "browser-errors", "page errors during this walk", errors.slice(0, 5));
    walk.pageErrors = errors.length;
  } catch (error) {
    record("walk", "stage-error", false, String(error?.stack ?? error).split("\n").slice(0, 4).join(" | "));
    if (session?.page) await shot(session.page, walk, "stage-error").catch(() => {});
  } finally {
    await session?.context.close().catch(() => {});
  }
}
const DESIGN_HEIGHT_M = 2.7;

// ------------------------------------------------------------------------------------------------ the prepared reconstruction: refused in words, not measured
async function walkReconstruction(browser, vp) {
  const errors = [];
  const walk = { name: vp.name, design: "reconstruction", viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(walk);
  const { boot, openRuffles } = await import("../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs");
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  try {
    await openRuffles(page, repoRoot);
    const gate = page.getByTestId("building-measurement-needs-scale");
    await gate.scrollIntoViewIfNeeded();
    const button = gate.getByRole("button", { name: "Measure distance" });
    const reason = (await gate.innerText()).replace(/\s+/g, " ").trim();
    record("P", "measure-disabled-with-reason", (await button.isDisabled()) && /Set and verify the scale in Takeoff/.test(reason) && /Nothing is guessed/.test(reason), `the prepared reconstruction offers Measure distance disabled, with the words "${reason}"`);
    const box = await button.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(400);
    const after = await page.evaluate((sel) => ({ panel: document.querySelectorAll('[data-testid="design-measure"]').length, state: document.querySelector(sel)?.dataset.designMeasure ?? null }), L.CANVAS);
    record("P", "no-measure-started", after.panel === 0 && after.state === null, `a real click on the disabled button starts nothing: ${after.panel} design measure panels, canvas state ${after.state}`);
    await shot(page, walk, "P-reconstruction-measure-refused");
  } catch (error) {
    record("walk", "stage-error", false, String(error?.stack ?? error).split("\n").slice(0, 4).join(" | "));
  } finally { await context.close().catch(() => {}); }
}

// ------------------------------------------------------------------------------------------------ the expected-red plan
// Written before the red runs. A check is named by design:stage:id. `must` has to fail at BOTH sizes; `either` is a check whose outcome depends on
// geometry or scale (reason given); every other check has to stay green.
const CORNER_STAGES = new Set(["V", "L", "W", "A", "F", "R"]);
const corner = (c, ...ids) => CORNER_STAGES.has(c.stage) && ids.includes(c.id);
const RED_PLAN = {
  "offset-x": { says: "every picked point 2 mm too far along X: coordinates and surface points fail, distances (translation-invariant) and everything else stay green",
    must: (c) => corner(c, "coords", "coords-text") || c.stage === "N" || (c.stage === "S1" && c.id === "surface-point") || (c.stage === "S2" && c.id === "surface-point") || (c.stage === "S3" && (c.id === "surface-distance" || c.id === "surface-on-plane")) || (c.stage === "S4" && c.id === "through-opening"),
    either: () => false, shots: ["house-V-vertical-edge-result"] },
  "empty-pick-silent": { says: "a click on empty space is no longer refused in words",
    must: (c) => c.stage === "E" && (c.id === "first-refused-in-words" || c.id === "second-refused-in-words"), either: () => false, shots: ["house-E-after-empty-click"] },
  "marker-offset": { says: "the marker ring is drawn 0.6 m from the point it reports",
    must: (c) => c.id === "marker" && c.design !== "huge", either: (c) => c.id === "marker" && c.design === "huge" /* 0.6 m is under one pixel at the 910 m design */, shots: ["house-V-vertical-edge-on-canvas"] },
  // Plan 2 (after the first run, kept as *-plan1): with the farthest corner taken, the first pick near the outer corner still returns the outer corner (the marker is right) and
  // the second pick, near the inner corner, is pulled to the outer one too, so both points are the outer corner: coordinates, components and the distance (0) are wrong.
  "snap-wrong-vertex": { says: "the farthest corner in reach is taken instead of the nearest",
    must: (c) => c.design === "house" && c.stage === "W" && ["coords", "coords-text", "components", "distance", "distance-text"].includes(c.id),
    either: (c) => (corner(c, "coords", "coords-text", "components", "marker", "distance", "distance-text") && !(c.design === "house" && c.stage === "W")) || c.stage === "N" || c.stage === "U" || (c.stage === "V" && c.id === "distance-is-authored-height") || (c.stage === "W" && c.design === "house" && (c.id === "corners" || c.id === "marker")) /* whether a second corner lies in reach of a click depends on the face the click lands on and the zoom */,
    shots: ["house-W-"] },
  "accuracy-bound-wrong": { says: "the stated bound is a tenth of what it should be",
    must: (c) => corner(c, "accuracy") || (c.design === "irregular" && (c.stage === "V" || c.stage === "L") && c.id === "coords"),
    either: (c) => corner(c, "coords", "coords-text", "distance", "distance-text") /* only a design whose numbers carry sub-0.1 mm fractions has an error larger than a tenth of the bound */, shots: [] },
  "accuracy-line-removed": { says: "the result no longer shows its accuracy line",
    must: (c) => corner(c, "accuracy", "coords-text", "distance-text") || (c.stage === "S1" && c.id === "same-point-accuracy"), either: () => false, shots: ["house-V-vertical-edge-result"] },
  "wrong-unit": { says: "the distance is computed in centimetres and labelled metres",
    must: (c) => corner(c, "distance", "distance-text") || c.id === "distance-is-authored-height" || (c.stage === "S3" && c.id === "surface-distance"), either: () => false, shots: ["house-V-vertical-edge-result"] },
};
if (redName) { if (!RED_PLAN[redName]) { console.error("no red plan for " + redName); process.exit(2); } redShots = RED_PLAN[redName].shots ?? []; }

// ------------------------------------------------------------------------------------------------ main
let broke = null, failure = null, restored = null;
// Tracked files must be unchanged outside this proof folder; the only untracked files allowed in src/ are the new format module and its test.
const gitLines = (extra) => execFileSync("git", ["status", "--porcelain", ...extra], { cwd: repoRoot, encoding: "utf8" }).split("\n").filter((l) => l.trim());
const dirty = [...gitLines(["--untracked-files=no"]), ...gitLines(["--", "src"]).filter((l) => l.startsWith("??"))].filter((l) => !l.includes("proof/growth/2026-11-05-r09-3d-measure/") && !/^\?\? src\/studio\/designMeasureFormat(\.test)?\.ts$/.test(l));
if (dirty.length && !args.includes("--allow-dirty")) { console.error("refusing to start: changes outside the proof folder:\n" + dirty.join("\n")); process.exit(3); }
if (redName) {
  broke = applyBreak(repoRoot, redName);
  evidence.break = { name: redName, file: broke.spec.file, says: broke.spec.says, sha256Before: broke.hashBefore, sha256Broken: broke.hashBroken, diffWhileBroken: broke.diff };
  evidence.source.changes = execFileSync("git", ["status", "--porcelain", "--", ...SOURCE_PATHS], { cwd: repoRoot, encoding: "utf8" }).trim();
  console.log("break applied:", redName, "-", broke.spec.says);
}
let restoredDone = false;
process.on("exit", () => { if (broke && !restoredDone) { try { broke.restore(); } catch { /* reported by the caller's git diff check */ } } });
const browser = await chromium.launch({ headless: true });
try {
  if (redName) await new Promise((r) => setTimeout(r, 2500));
  for (const vp of sizes) for (const key of DESIGNS) { console.log(`--- ${vp.name} ${key}`); await walkDesign(browser, vp, key); }
  if (!designsArg) for (const vp of sizes) { console.log(`--- ${vp.name} reconstruction`); await walkReconstruction(browser, vp); }
} catch (error) { failure = error; console.error(error); }
finally {
  await browser.close();
  if (broke) { restored = broke.restore(); restoredDone = true; }
}
if (redName) evidence.restored = restored;
const failed = evidence.checks.filter((c) => !c.pass);
evidence.summary = Object.fromEntries(sizes.map((vp) => [vp.name, { passed: evidence.checks.filter((c) => c.viewport === vp.name && c.pass).length, total: evidence.checks.filter((c) => c.viewport === vp.name).length }]));
let result;
if (!redName) result = failure || failed.length ? "FAIL" : "PASS";
else {
  const plan = RED_PLAN[redName], perSize = [];
  for (const vp of sizes) {
    const checks = evidence.checks.filter((c) => c.viewport === vp.name), key = (c) => `${c.design}:${c.stage}:${c.id}`;
    const mustChecks = checks.filter((c) => plan.must(c)), failedChecks = checks.filter((c) => !c.pass);
    const missing = mustChecks.filter((c) => c.pass).map(key);
    const unpredicted = failedChecks.filter((c) => !plan.must(c) && !plan.either(c)).map(key);
    perSize.push({ viewport: vp.name, checks: checks.length, failed: failedChecks.length, mustCount: mustChecks.length, mustFailed: mustChecks.length - missing.length, predictedMissing: missing, unpredictedFailures: unpredicted, eitherFailed: failedChecks.filter((c) => !plan.must(c) && plan.either(c)).map(key), exact: !missing.length && !unpredicted.length && mustChecks.length > 0 });
    console.log(vp.name, "failed", failedChecks.length, "must-fail satisfied", mustChecks.length - missing.length, "/", mustChecks.length, "missing", missing, "unpredicted", unpredicted, "either failed", perSize.at(-1).eitherFailed.length);
  }
  evidence.redPlan = { says: plan.says }; evidence.redResult = perSize;
  result = !failure && perSize.every((p) => p.exact) ? "PASS (expected red reproduced exactly)" : "FAIL (expected-red mismatch)";
}
evidence.result = result; evidence.finishedAt = new Date().toISOString();
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.runs = evidence.runs.map((w) => ({ name: w.name, design: w.design, viewport: w.viewport, checks: w.checks.length, passed: w.checks.filter((c) => c.pass).length, pageErrors: w.pageErrors ?? null }));
const outName = redName ? `evidence-expect-red-${redName}.json` : tag ? `evidence-${tag}.json` : "evidence-green.json";
writeFileSync(join(packageDir, outName), JSON.stringify(evidence, null, 2) + "\n");
console.log(`R09 journey ${redName ? "expect-red " + redName : tag || "green"}: ${result}; ${evidence.checks.filter((c) => c.pass).length}/${evidence.checks.length} checks pass`);
process.exit(result.startsWith("PASS") ? 0 : 1);
