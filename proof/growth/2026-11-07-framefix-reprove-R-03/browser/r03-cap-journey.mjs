// R-03 Section boxes and clipping: do the clipped geometry and the caps reveal the intended interior section?
// A synthetic design is restored through the real Restore control, then cut with the real section controls (typed numbers, a real pointer drag on a
// face handle, keyboard orbit and zoom). After every change the canvas is read back pixel by pixel and compared with what an independent ray caster
// (journey-geometry.mjs: plain numbers for the design, a textbook camera, no app code) says each pixel should show. Soft checks: a failed check is
// recorded and the journey goes on. `--expect-red=<break>` applies ONE deliberate source break, runs, requires exactly the predicted checks to fail,
// and restores the source byte for byte.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { boot, viewports, makeEvidence, sha } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { DESIGN, makeCamera, designSolids, designCentre, keepPlanes, castRay, classifyRgb, sunVisible } from "./journey-geometry.mjs";
import { BREAKS, applyBreak, sha256 } from "./breaks.mjs";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const redArg = args.find((a) => a.startsWith("--expect-red"));
const redName = redArg ? (redArg.split("=")[1] ?? "no-caps") : null;
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const sizes = only ? viewports.filter((v) => v.name.startsWith(only)) : viewports;
const SOURCE_PATHS = ["src/studio/modelSection.ts", "src/studio/ModelSectionControls.tsx", "src/studio/architect/Architect3D.tsx"];
const CANVAS = 'canvas[aria-label="Live architectural 3D model"]';
const FIXTURE = "proof/growth/2026-11-05-r03-section-caps/fixture/r03-section-design.json";
const shotDir = join(packageDir, redName ? `runs-expect-red-${redName}` : "runs");
mkdirSync(shotDir, { recursive: true });

const CODE = { light: 0, wall: 1, slab: 2, door: 3, other: 4 };
const NAME = ["light", "wall", "slab", "door", "other"];
const NORMAL = (n) => (n[0] > 0.99 ? 1 : n[0] < -0.99 ? 2 : n[1] > 0.99 ? 3 : n[1] < -0.99 ? 4 : n[2] > 0.99 ? 5 : n[2] < -0.99 ? 6 : 0);

const { centre: CENTRE, size: MODEL_SIZE, groundY: GROUND_Y } = designCentre();
const SOLIDS = designSolids();

// --------------------------------------------------------------------------------------------- reading the canvas
const readCanvas = (page) => page.evaluate((sel) => {
  const c = document.querySelector(sel), o = document.createElement("canvas");
  o.width = c.width; o.height = c.height;
  const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data; let bin = ""; const chunk = 0x8000;
  for (let i = 0; i < d.length; i += chunk) bin += String.fromCharCode.apply(null, d.subarray(i, i + chunk));
  return { w: c.width, h: c.height, cam: c.dataset.cameraPosition, caps: Number(c.dataset.sectionCapCount ?? -1), ids: JSON.parse(c.dataset.visibleObjectIds ?? "[]"), frame: Number(c.dataset.frameCount ?? 0), b64: btoa(bin) };
}, CANVAS).then((r) => ({ ...r, rgba: Buffer.from(r.b64, "base64"), P: r.cam.split(",").map(Number), b64: undefined }));

async function settledSnapshot(page) {
  await page.waitForTimeout(450);
  let previous = await readCanvas(page);
  for (let attempt = 0; attempt < 14; attempt++) {
    await page.waitForTimeout(220);
    const next = await readCanvas(page);
    if (next.frame === previous.frame && Buffer.compare(next.rgba, previous.rgba) === 0 && next.cam === previous.cam) return next;
    previous = next;
  }
  return previous;
}

// --------------------------------------------------------------------------------------------- the independent prediction for one frame
class Frame {
  constructor(snapshot, section) {
    this.snap = snapshot; this.w = snapshot.w; this.h = snapshot.h; this.section = section;
    this.cam = makeCamera({ position: snapshot.P, target: CENTRE, width: this.w, height: this.h });
    this.keep = keepPlanes(section);
    const n = this.w * this.h;
    this.cls = new Uint8Array(n); this.obs = new Uint8Array(n); this.cap = new Uint8Array(n); this.nrm = new Uint8Array(n); this.hid = new Int16Array(n); this.t = new Float32Array(n);
    this.ids = []; const index = new Map();
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const k = j * this.w + i, hit = castRay(SOLIDS, this.keep, this.cam.ray(i, j), GROUND_Y);
      this.cls[k] = hit.cls === "ground" || hit.cls === "sky" ? 0 : CODE[hit.cls];
      this.cap[k] = hit.cap ? 1 : 0; this.nrm[k] = NORMAL(hit.n); this.t[k] = hit.t === Infinity ? 1e9 : hit.t;
      if (!index.has(hit.id)) { index.set(hit.id, this.ids.length); this.ids.push(hit.id); }
      this.hid[k] = index.get(hit.id);
      const r = snapshot.rgba;
      this.obs[k] = CODE[classifyRgb([r[k * 4], r[k * 4 + 1], r[k * 4 + 2]])];
    }
    // stable = the predicted class is the same 3 px away in the four directions (the edge band is where antialiasing lives)
    this.stable = new Uint8Array(n); this.inner = new Uint8Array(n); this.stable1 = new Uint8Array(n);
    for (let j = 3; j < this.h - 3; j++) for (let i = 3; i < this.w - 3; i++) {
      const k = j * this.w + i, c = this.cls[k];
      this.stable1[k] = this.cls[k - 1] === c && this.cls[k + 1] === c && this.cls[k - this.w] === c && this.cls[k + this.w] === c ? 1 : 0;
      this.stable[k] = this.cls[k - 3] === c && this.cls[k + 3] === c && this.cls[k - 3 * this.w] === c && this.cls[k + 3 * this.w] === c ? 1 : 0;
      // inner = the same solid, face and cap flag 2 px away in the four directions (the pixels well inside one surface)
      const same = (m) => this.hid[m] === this.hid[k] && this.cap[m] === this.cap[k] && this.nrm[m] === this.nrm[k];
      this.inner[k] = same(k - 2) && same(k + 2) && same(k - 2 * this.w) && same(k + 2 * this.w) ? 1 : 0;
    }
  }
  rgb(k) { const r = this.snap.rgba; return [r[k * 4], r[k * 4 + 1], r[k * 4 + 2]]; }
  agreement() {
    let total = 0, agree = 0; const conf = {};
    for (let k = 0; k < this.cls.length; k++) {
      if (!this.stable[k]) continue;
      total++;
      if (this.obs[k] === this.cls[k]) agree++; else { const key = NAME[this.cls[k]] + "->" + NAME[this.obs[k]]; conf[key] = (conf[key] ?? 0) + 1; }
    }
    return { total, agree, ratio: total ? agree / total : 0, conf };
  }
  /** Mean colour and count over pixels where `pick(k)` is true. */
  mean(pick) {
    let n = 0; const s = [0, 0, 0];
    for (let k = 0; k < this.cls.length; k++) if (pick(k)) { n++; const c = this.rgb(k); s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; }
    return { n, mean: n ? s.map((v) => v / n) : [NaN, NaN, NaN] };
  }
  /** Pixels whose ray crosses the plane `axis = value` inside a rectangle before meeting any solid (so the pixel is about that part of the cut plane). */
  planeRegion(axis, value, rects) {
    const out = new Uint8Array(this.cls.length), o = this.cam.position, other = [0, 1, 2].filter((a) => a !== axis);
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const k = j * this.w + i, ray = this.cam.ray(i, j), dv = ray.d[axis];
      if (Math.abs(dv) < 1e-9) continue;
      const t = (value - o[axis]) / dv;
      if (t <= 0 || this.t[k] <= t + 1e-6) continue;
      const q = [o[0] + ray.d[0] * t, o[1] + ray.d[1] * t, o[2] + ray.d[2] * t];
      for (const r of rects) if (q[other[0]] >= r.lo[0] && q[other[0]] <= r.hi[0] && q[other[1]] >= r.lo[1] && q[other[1]] <= r.hi[1]) { out[k] = 1; break; }
    }
    return out;
  }
  pixelBox(points) {
    const px = points.map((p) => this.cam.project(p)).filter(Boolean);
    return { x0: Math.min(...px.map((p) => p[0])), x1: Math.max(...px.map((p) => p[0])), y0: Math.min(...px.map((p) => p[1])), y1: Math.max(...px.map((p) => p[1])) };
  }
}

// --------------------------------------------------------------------------------------------- the checks
const DIFF_TOL = 14, MEAN_TOL = 8;
function makeRecorder(evidence, walk) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    evidence.checks.push({ viewport: walk.name, stage, id, pass: !!pass, detail });
    console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name.split("-")[0]} ${stage} ${id}: ${detail}`);
    return !!pass;
  };
}
const fmt = (v) => (Number.isFinite(v) ? v.toFixed(3) : String(v));
const fmtC = (c) => "(" + c.map((v) => v.toFixed(1)).join(",") + ")";

/** class map, gone, void regions and cap colour for one stage */
function stageChecks(record, stage, frame, base, opts) {
  const ag = frame.agreement();
  record(stage, "class-map", ag.ratio >= 0.995, `${ag.agree}/${ag.total} stable pixels carry the class the ray caster predicts (${fmt(ag.ratio)}); mismatches ${JSON.stringify(ag.conf)}`);
  // removed geometry: pixels the uncut view showed as wall or door and the cut view should show as something else
  let removed = 0, removedWall = 0;
  for (let k = 0; k < frame.cls.length; k++) {
    if (!frame.stable[k] || !base.stable[k]) continue;
    const was = base.cls[k], now = frame.cls[k];
    if ((was === CODE.wall || was === CODE.door) && now !== CODE.wall && now !== CODE.door) { removed++; if (frame.obs[k] === CODE.wall || frame.obs[k] === CODE.door) removedWall++; }
  }
  if (opts.expectRemoved !== false) record(stage, "gone", removed >= opts.minRemoved && removedWall / Math.max(removed, 1) <= 0.02, `${removed} pixels showed wall or door before the cut and must not now; ${removedWall} still do (${fmt(removedWall / Math.max(removed, 1))})`);
  // void regions: parts of the cut plane that are open in the design; the pixels there must show what lies behind, not a cap
  for (const v of opts.voids ?? []) {
    const mask = frame.planeRegion(v.axis, v.value, v.rects);
    let n = 0, ok = 0;
    for (let k = 0; k < mask.length; k++) if (mask[k] && frame.stable[k] && frame.cls[k] !== v.capClass) { n++; if (frame.obs[k] === frame.cls[k]) ok++; }
    record(stage, v.id, n >= v.minPixels && ok / Math.max(n, 1) >= 0.95, `${v.says}: ${n} pixels look through the opening and none may be capped; ${ok} show what the design says lies behind (${fmt(ok / Math.max(n, 1))})`);
  }
}
/** cap pixels (predicted cap, one solid and one face, well inside it) have the colour of the same material and the same face direction left uncut */
function capFillCheck(record, stage, frame, reference, cls, minPixels, label) {
  const pick = (k) => frame.cap[k] === 1 && frame.cls[k] === cls && frame.inner[k] === 1;
  const m = frame.mean(pick);
  let within = 0;
  for (let k = 0; k < frame.cls.length; k++) if (pick(k)) { const c = frame.rgb(k); if (Math.abs(c[0] - reference.mean[0]) <= DIFF_TOL && Math.abs(c[1] - reference.mean[1]) <= DIFF_TOL && Math.abs(c[2] - reference.mean[2]) <= DIFF_TOL) within++; }
  const diff = [0, 1, 2].map((c) => Math.abs(m.mean[c] - reference.mean[c]));
  const pass = m.n >= minPixels && reference.n >= 50 && within / Math.max(m.n, 1) >= 0.95 && Math.max(...diff) <= MEAN_TOL;
  record(stage, "cap-fill", pass, `${label}: ${m.n} pixels well inside the predicted cut face, mean ${fmtC(m.mean)} against ${fmtC(reference.mean)} for the same material and face direction uncut (${reference.n} px); ${within} of ${m.n} within ${DIFF_TOL} levels`);
  return m;
}
/** how much of what was cut in the previous stage is gone and how much of the new cut shows. With a reference colour the test is the cap colour itself
 *  (nothing else uncut faces up and shows that colour once the walls are cut); without one it is the predicted class. */
function movedCheck(record, stage, previous, frame, label, { ref = null, newRef = null, minOld = 40, minNew = 40 } = {}) {
  let oldOnly = 0, oldGone = 0, newOnly = 0, newShown = 0;
  const isColour = (k, r) => { const c = frame.rgb(k); return Math.abs(c[0] - r.mean[0]) <= DIFF_TOL && Math.abs(c[1] - r.mean[1]) <= DIFF_TOL && Math.abs(c[2] - r.mean[2]) <= DIFF_TOL; };
  const isRef = (k) => isColour(k, ref);
  for (let k = 0; k < frame.cls.length; k++) {
    const wasCap = previous.cap[k] === 1 && previous.cls[k] !== 0, isCap = frame.cap[k] === 1 && frame.cls[k] !== 0;
    if (ref) {
      if (wasCap && !isCap && previous.inner[k]) { oldOnly++; if (!isRef(k)) oldGone++; }
      if (isCap && !wasCap && frame.inner[k]) { newOnly++; if (isRef(k)) newShown++; }
    } else {
      if (wasCap && !isCap && frame.stable[k] && previous.stable[k] && frame.cls[k] !== previous.cls[k]) { oldOnly++; if (frame.obs[k] !== previous.cls[k]) oldGone++; }
      if (newRef) { if (isCap && !wasCap && frame.inner[k] && frame.cls[k] === CODE.wall) { newOnly++; if (isColour(k, newRef)) newShown++; } }
      else if (isCap && !wasCap && frame.stable[k] && previous.stable[k] && frame.cls[k] !== previous.cls[k]) { newOnly++; if (frame.obs[k] === frame.cls[k]) newShown++; }
    }
  }
  record(stage, "moved", oldOnly >= minOld && newOnly >= minNew && oldGone / Math.max(oldOnly, 1) >= 0.95 && newShown / Math.max(newOnly, 1) >= 0.95, `${label}: the old cut face (${oldOnly} px) no longer shows ${ref ? "the cap colour" : "its class"} in ${oldGone}; the new cut face (${newOnly} px) shows ${ref || newRef ? "the cap colour" : "its class"} in ${newShown}`);
}

// --------------------------------------------------------------------------------------------- driving the page
async function openDesign(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  const fixture = readFileSync(join(repoRoot, FIXTURE));
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /Restore/ }).click()]);
  await chooser.setFiles({ name: "r03-section-design.json", mimeType: "application/json", buffer: fixture });
  await page.getByRole("button", { name: "Confirm design change" }).waitFor({ timeout: 20000 });
  await page.getByRole("button", { name: "Confirm design change" }).click();
  await page.waitForFunction((sel) => { const c = document.querySelector(sel); return c && c.dataset.projectRevision && Number(c.dataset.meshCount) > 5 && Number(c.dataset.frameCount) > 1; }, CANVAS, { timeout: 60000 });
  await page.waitForTimeout(1500);
}
const sectionControls = (page) => page.locator('[data-testid="architect-model-sections"] [data-testid="model-sections"]');
async function openControls(page) {
  const controls = sectionControls(page);
  await controls.scrollIntoViewIfNeeded();
  if (!(await controls.evaluate((e) => e.open))) await controls.locator("summary").click();
}
const showCanvas = async (page) => { await page.locator(CANVAS).scrollIntoViewIfNeeded(); await page.waitForTimeout(350); };
const keepShot = (name) => !redName || (RED_PLAN[redName].shots ?? []).some((prefix) => name.startsWith(prefix));
async function shot(page, evidence, walk, name) {
  if (!keepShot(name)) return;
  const path = join(shotDir, `${name}-${walk.name}.png`);
  const bytes = await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: path.slice(packageDir.length + 1).replace(/\\/g, "/"), viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}
async function cropShot(page, evidence, walk, name, box, scale) {
  if (!keepShot(name)) return;
  const w = Math.max(8, Math.round(box.x1 - box.x0)), h = Math.max(8, Math.round(box.y1 - box.y0));
  const region = { x: Math.max(0, Math.round(box.x0)), y: Math.max(0, Math.round(box.y0)), w, h };
  const url = await page.evaluate(({ sel, region, scale }) => {
    const c = document.querySelector(sel); region.w = Math.min(region.w, c.width - region.x); region.h = Math.min(region.h, c.height - region.y);
    const o = document.createElement("canvas"); o.width = region.w * scale; o.height = region.h * scale;
    const x = o.getContext("2d"); x.imageSmoothingEnabled = false; x.drawImage(c, region.x, region.y, region.w, region.h, 0, 0, o.width, o.height);
    return o.toDataURL("image/png");
  }, { sel: CANVAS, region, scale });
  const bytes = Buffer.from(url.split(",")[1], "base64"), path = join(shotDir, `${name}-${walk.name}.png`);
  writeFileSync(path, bytes);
  evidence.screenshots.push({ file: path.slice(packageDir.length + 1).replace(/\\/g, "/"), viewport: walk.name, kind: `canvas crop ${region.w}x${region.h} px enlarged ${scale}x, nearest neighbour`, bytes: bytes.length, sha256: sha(bytes) });
}
async function setPlane(page, offset) {
  const input = page.locator('input[type="number"][aria-label^="Section plane position in "]');
  await input.fill(String(offset)); await input.press("Enter");
}
async function readBox(page) {
  const read = async (axis, face) => Number(await page.locator(`input[type="number"][aria-label^="Section box ${axis} ${face} face in "]`).inputValue());
  return { min: [await read("X", "minimum"), await read("Y", "minimum"), await read("Z", "minimum")], max: [await read("X", "maximum"), await read("Y", "maximum"), await read("Z", "maximum")] };
}
async function dragRange(page, input, fraction) {
  await input.scrollIntoViewIfNeeded();
  const box = await input.boundingBox();
  const current = await input.evaluate((e) => ({ min: Number(e.min), max: Number(e.max), value: Number(e.value) }));
  const inset = Math.min(10, box.width / 8), y = box.y + box.height / 2;
  const startX = box.x + inset + ((current.value - current.min) / (current.max - current.min)) * (box.width - inset * 2);
  const targetX = box.x + inset + fraction * (box.width - inset * 2);
  await page.mouse.move(startX, y); await page.mouse.down(); await page.mouse.move(targetX, y, { steps: 14 }); await page.mouse.up();
  await page.waitForTimeout(450);
}
async function focusCanvas(page) {
  await showCanvas(page);
  const box = await page.locator(CANVAS).boundingBox();
  await page.mouse.click(box.x + box.width - 12, box.y + 12); // an empty corner of the canvas: focuses it, selects nothing
  await page.waitForTimeout(250);
  return page.evaluate((sel) => document.activeElement === document.querySelector(sel), CANVAS);
}
async function keys(page, key, times) { for (let i = 0; i < times; i++) { await page.keyboard.press(key); await page.waitForTimeout(100); } await page.waitForTimeout(500); }

// --------------------------------------------------------------------------------------------- the journey for one size
const uncutSection = null;
async function walkOne(browser, vp, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk);
  try {
    // ---- setup: the synthetic design through the real Restore control
    await openDesign(page);
    const header = await page.evaluate(() => document.body.innerText);
    record("setup", "design-restored", /4 walls\s*.\s*2 openings\s*.\s*1 levels/.test(header) && header.includes("R-03 section fixture (synthetic)"), "the Design header names the restored synthetic design: 4 walls, 2 openings, 1 level");
    await showCanvas(page);
    {
      const rects = await page.evaluate((sel) => { const c = document.querySelector(sel).getBoundingClientRect(), l = document.querySelector('[data-testid="architect-lifecycle-legend"]')?.getBoundingClientRect(); return { canvas: [c.left, c.top, c.right, c.bottom], legend: l ? [l.left, l.top, l.right, l.bottom] : null }; }, CANVAS);
      const [cl, ct, cr, cb] = rects.canvas, [ll, lt, lr, lb] = rects.legend ?? [0, 0, 0, 0];
      const overlap = Math.max(0, Math.min(cr, lr) - Math.max(cl, ll)) * Math.max(0, Math.min(cb, lb) - Math.max(ct, lt)), share = overlap / ((cr - cl) * (cb - ct));
      evidence.observations.push({ viewport: walk.name, stage: "setup", id: "legend-covers-canvas", canvasCssPx: [Math.round(cr - cl), Math.round(cb - ct)], legendCoversShareOfCanvas: +share.toFixed(3), says: "the Lifecycle legend is drawn over the lower part of the 3D canvas in the Design workspace" });
      console.log(`  obs  ${walk.name.split("-")[0]} legend-covers-canvas: the lifecycle legend overlaps ${(share * 100).toFixed(1)}% of the ${Math.round(cr - cl)}x${Math.round(cb - ct)} canvas`);
    }
    const A0 = await settledSnapshot(page);
    const expectedIds = [...DESIGN.walls.map((w) => w.id), "door-d01", DESIGN.slab.id].sort();
    record("setup", "uncut-state", A0.caps === 0 && JSON.stringify(A0.ids) === JSON.stringify(expectedIds), `uncut: ${A0.caps} cap surfaces; objects drawn ${A0.ids.join(", ")}`);

    // ---- the camera the independent model assumes: the viewer's Fit looks at the centre of the design's bounding box from the fixed direction
    const dir = A0.P.map((v, i) => v - CENTRE[i]), len = Math.hypot(...dir), unit = dir.map((v) => v / len), want = [0.85, 0.85, 1.15], wl = Math.hypot(...want);
    const aspect = A0.w / A0.h, fitDist = (Math.max(MODEL_SIZE[0] / aspect, MODEL_SIZE[2], MODEL_SIZE[1], 3) / Math.tan((19 * Math.PI) / 180)) * 0.9;
    record("A0", "camera-fit-ray", unit.every((v, i) => Math.abs(v - want[i] / wl) < 1e-4) && Math.abs(len - fitDist) < 0.01, `camera ${A0.P.map((v) => v.toFixed(3)).join(",")} is ${len.toFixed(3)} m from the design centre along (${unit.map((v) => v.toFixed(4)).join(",")}); the fit rule gives ${fitDist.toFixed(3)} m along (${want.map((v) => (v / wl).toFixed(4)).join(",")})`);
    const fA0 = new Frame(A0, uncutSection);
    stageChecks(record, "A0", fA0, fA0, { expectRemoved: false });
    const refTop = fA0.mean((k) => fA0.cls[k] === CODE.wall && fA0.cap[k] === 0 && fA0.nrm[k] === 3 && fA0.inner[k] === 1);
    // slab top, lit by the sun and well clear of any shadow edge, uncut (the colour an unshadowed upward slab face has)
    const slabRef = fA0.mean((k) => {
      if (!(fA0.cls[k] === CODE.slab && fA0.nrm[k] === 3 && fA0.inner[k] === 1)) return false;
      const j = Math.floor(k / fA0.w), i = k % fA0.w, ray = fA0.cam.ray(i, j), p = [ray.o[0] + ray.d[0] * fA0.t[k], ray.o[1] + ray.d[1] * fA0.t[k], ray.o[2] + ray.d[2] * fA0.t[k]];
      return sunVisible(SOLIDS, [], p, [0, 1, 0]);
    });
    record("A0", "reference-colours", refTop.n > 100 && slabRef.n > 100, `uncut wall top (n=${refTop.n}) ${fmtC(refTop.mean)}; sunlit slab top (n=${slabRef.n}) ${fmtC(slabRef.mean)}`);
    await shot(page, evidence, walk, "A0-uncut-design");

    // ---- A: a horizontal section plane, kept side below, typed into the control, moved three times and then dropped into the slab
    await openControls(page);
    await page.getByLabel("Enable single section plane", { exact: true }).check();
    await page.getByLabel("Section plane axis", { exact: true }).selectOption("y");
    await page.getByLabel("Section plane kept side", { exact: true }).selectOption("negative");
    const stagesA = [
      { id: "A1", y: 1.0, says: "plane at 1.0 m: through the door and the aperture" },
      { id: "A2", y: 0.4, says: "plane moved to 0.4 m: under the aperture sill, still through the door" },
      { id: "A3", y: 2.3, says: "plane moved to 2.3 m: above the door head and the aperture" },
      { id: "A4", y: -0.075, says: "plane moved to -0.075 m: inside the slab" },
    ];
    let previous = fA0;
    const wallVoids = (y, withDoor, withAperture) => {
      const v = [];
      v.push({ id: "room-uncapped", says: `the room inside the wall ring at ${y} m`, axis: 1, value: y, rects: [{ lo: [0.15, 0.15], hi: [5.85, 3.85] }], capClass: CODE.wall, minPixels: 600 });
      if (withDoor) v.push({ id: "door-gap-uncapped", says: `the door opening either side of the leaf at ${y} m`, axis: 1, value: y, rects: [{ lo: [1.1, -0.09], hi: [1.9, -0.03] }, { lo: [1.1, 0.03], hi: [1.9, 0.09] }], capClass: CODE.wall, minPixels: 40 });
      if (withAperture) v.push({ id: "aperture-uncapped", says: `the void aperture in the back wall at ${y} m`, axis: 1, value: y, rects: [{ lo: [2.45, 3.91], hi: [3.55, 4.09] }], capClass: CODE.wall, minPixels: 30 });
      return v;
    };
    for (const s of stagesA) {
      await setPlane(page, s.y);
      const controlsText = await page.evaluate(() => ({ plane: document.querySelector('input[aria-label^="Section plane position in "]').value, axis: document.querySelector('select[aria-label="Section plane axis"]').value, keep: document.querySelector('select[aria-label="Section plane kept side"]').value, on: [...document.querySelectorAll('input[type=checkbox]')].find((e) => e.parentElement?.textContent?.includes("Enable single section plane"))?.checked }));
      if (!redName) await page.screenshot({ path: join(shotDir, `${s.id}-controls-${walk.name}.png`) }).then(async (bytes) => evidence.screenshots.push({ file: `${shotDir.slice(packageDir.length + 1).replace(/\\/g, "/")}/${s.id}-controls-${walk.name}.png`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) }));
      await showCanvas(page);
      const snap = await settledSnapshot(page);
      const section = { plane: { axis: 1, offset: s.y, keep: "negative" } };
      record(s.id, "controls", controlsText.on && controlsText.axis === "y" && controlsText.keep === "negative" && Math.abs(Number(controlsText.plane) - s.y) < 1e-9, `${s.says}: the controls read back plane on, axis ${controlsText.axis}, keep ${controlsText.keep}, position ${controlsText.plane}`);
      record(s.id, "object-list", JSON.stringify(snap.ids) === JSON.stringify(expectedIds), `objects drawn still ${snap.ids.length} (${snap.ids.join(", ")}) after the cut`);
      record(s.id, "caps-built", snap.caps > 0, `the viewer reports ${snap.caps} cap surfaces for this cut`);
      const f = new Frame(snap, section);
      const voids = s.id === "A4"
        ? [{ id: "notch-uncapped", says: "the planter notch in the concave slab at -0.075 m", axis: 1, value: s.y, rects: [{ lo: [2.05, -1.45], hi: [2.95, -0.85] }], capClass: CODE.slab, minPixels: 60 }]
        : wallVoids(s.y, false, s.y > 0.85 && s.y < 1.95);
      stageChecks(record, s.id, f, fA0, { voids, minRemoved: s.id === "A4" ? 3000 : 800 });
      if (s.id === "A4") capFillCheck(record, s.id, f, slabRef, CODE.slab, 1500, "slab cap");
      else capFillCheck(record, s.id, f, refTop, CODE.wall, s.id === "A1" ? 150 : 150, "wall cap");
      if (s.id === "A2" || s.id === "A3") movedCheck(record, s.id, previous, f, s.says, { ref: refTop, minOld: 100, minNew: 100 });
      if (s.id === "A4") movedCheck(record, s.id, previous, f, s.says);
      if (s.id === "A4") {
        // Observation, not a check: the sun's shadow of geometry the section removed. Ground pixels lit by the sun in the CUT design but shadowed in the uncut design.
        const lum = (k) => { const c = f.rgb(k); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
        const keepA4 = keepPlanes(section); let ghost = 0, ghostLum = 0, lit = 0, litLum = 0;
        for (let j = 4; j < f.h - 4; j += 2) for (let i = 4; i < f.w - 4; i += 2) {
          const k = j * f.w + i; if (f.ids[f.hid[k]] !== "ground" || !f.stable[k]) continue;
          const ray = f.cam.ray(i, j), p = [ray.o[0] + ray.d[0] * f.t[k], ray.o[1] + ray.d[1] * f.t[k], ray.o[2] + ray.d[2] * f.t[k]];
          const litCut = sunVisible(SOLIDS, keepA4, p, [0, 1, 0]), litUncut = sunVisible(SOLIDS, [], p, [0, 1, 0]);
          if (litCut && !litUncut) { ghost++; ghostLum += lum(k); } else if (litCut && litUncut) { lit++; litLum += lum(k); }
        }
        evidence.observations.push({ viewport: walk.name, stage: "A4", id: "shadow-of-removed-geometry", ghostGroundSamples: ghost, ghostMeanLuminance: ghost ? +(ghostLum / ghost).toFixed(1) : null, litGroundSamples: lit, litMeanLuminance: lit ? +(litLum / lit).toFixed(1) : null,
          says: "ground pixels the sun reaches once the section has removed the walls, but which the uncut design shades: they are drawn in shadow (the removed walls still cast theirs)" });
        console.log(`  obs  ${walk.name.split("-")[0]} A4 shadow-of-removed-geometry: ${ghost} ground samples that the cut design leaves in sun are drawn at luminance ${(ghostLum / Math.max(ghost, 1)).toFixed(1)}; sunlit ground elsewhere ${(litLum / Math.max(lit, 1)).toFixed(1)}`);
      }
      await shot(page, evidence, walk, `${s.id}-section-fit`);
      if (s.id === "A4") {
        const box = f.pixelBox([[-0.3, -0.075, -1.5], [6.3, -0.075, -1.5], [6.3, -0.075, 4.3], [-0.3, -0.075, 4.3]]);
        await cropShot(page, evidence, walk, "A4-slab-cap-notch-crop", { x0: box.x0 - 6, x1: box.x1 + 6, y0: box.y0 - 6, y1: box.y1 + 6 }, 2);
      }
      previous = f;
    }

    // ---- B: close-up of the cap round the door (zoom with the keyboard to the viewer's nearest allowed distance)
    await setPlane(page, 1.0);
    const focused = await focusCanvas(page);
    record("B1", "canvas-focused", focused, "a real click on an empty corner of the 3D canvas gave it keyboard focus without selecting anything");
    await keys(page, "+", 6);
    const snapB = await settledSnapshot(page);
    const distB = Math.hypot(...snapB.P.map((v, i) => v - CENTRE[i]));
    const sectionB = { plane: { axis: 1, offset: 1.0, keep: "negative" } };
    const fB0 = new Frame(snapB, uncutSection);
    // the uncut camera for B is read before the plane goes in: replay the uncut model through the same camera for the removed-geometry set
    const fB = new Frame(snapB, sectionB);
    record("B1", "zoom-distance", distB < 5.5 && distB > 4.4, `six real '+' key presses moved the camera to ${distB.toFixed(3)} m from the design centre (the viewer stops at 4.6 m)`);
    stageChecks(record, "B1", fB, fB0, { minRemoved: 800, voids: wallVoids(1.0, true, true).filter((v) => v.id !== "aperture-uncapped") });
    capFillCheck(record, "B1", fB, refTop, CODE.wall, 2000, "wall cap close-up");
    // the door's own members are capped in their own colour: jambs and leaf amber
    const doorCap = fB.mean((k) => fB.cap[k] === 1 && fB.cls[k] === CODE.door && fB.stable1[k] === 1);
    let doorOk = 0; for (let k = 0; k < fB.cls.length; k++) if (fB.cap[k] === 1 && fB.cls[k] === CODE.door && fB.stable1[k]) if (fB.obs[k] === CODE.door) doorOk++;
    record("B1", "door-members-capped", doorCap.n >= 20 && doorOk / doorCap.n >= 0.9, `${doorCap.n} predicted door-member cap pixels (two jambs, one leaf, cut at 1.0 m), ${doorOk} painted in the door colour`);
    await shot(page, evidence, walk, "B1-section-closeup-door");
    const doorBox = fB.pixelBox([[1.0, 1.0, -0.15], [2.0, 1.0, -0.15], [2.0, 1.0, 0.15], [1.0, 1.0, 0.15]]);
    await cropShot(page, evidence, walk, "B1-cap-closeup-door-gap-crop", { x0: doorBox.x0 - 70, x1: doorBox.x1 + 70, y0: doorBox.y0 - 55, y1: doorBox.y1 + 45 }, 4);

    // ---- C: a six-face section box on the X axis, dragged with a real pointer, seen from the west
    await page.getByLabel("Enable single section plane", { exact: true }).uncheck();
    await focusCanvas(page);
    await page.keyboard.press("Home"); await page.waitForTimeout(700);
    await keys(page, "Shift+ArrowLeft", 24);
    const snapC0 = await settledSnapshot(page);
    const fC0 = new Frame(snapC0, uncutSection);
    const azimuth = (Math.atan2(snapC0.P[0] - CENTRE[0], snapC0.P[2] - CENTRE[2]) * 180) / Math.PI;
    stageChecks(record, "C0", fC0, fC0, { expectRemoved: false });
    record("C0", "orbit-west", azimuth < -95 && azimuth > -120, `twenty-four real Shift+ArrowLeft presses put the camera at azimuth ${azimuth.toFixed(1)} degrees (south-west of the design), still ${Math.hypot(...snapC0.P.map((v, i) => v - CENTRE[i])).toFixed(3)} m away`);
    const refWest = fC0.mean((k) => fC0.cls[k] === CODE.wall && fC0.cap[k] === 0 && fC0.nrm[k] === 2 && fC0.inner[k] === 1);
    record("C0", "reference-colour", refWest.n > 100, `uncut wall face looking along +X (n=${refWest.n}) ${fmtC(refWest.mean)}`);
    await shot(page, evidence, walk, "C0-uncut-from-west");
    await openControls(page);
    await page.getByLabel("Enable six-face section box", { exact: true }).check();
    const bounds = await readBox(page);
    const handle = page.locator('input[type="range"][aria-label^="Drag X min section face in "]');
    const stagesC = [
      { id: "C1", target: 1.5, lo: 1.2, hi: 1.8, says: "box X minimum face dragged to about 1.5 m: through the door" },
      { id: "C2", target: 3.2, lo: 2.6, hi: 3.45, says: "box X minimum face dragged on to about 3.2 m: through the aperture, past the planter notch" },
    ];
    let prevC = fC0;
    for (const s of stagesC) {
      await dragRange(page, handle, (s.target - bounds.min[0]) / (bounds.max[0] - bounds.min[0]));
      const box = await readBox(page);
      await showCanvas(page);
      const snap = await settledSnapshot(page);
      const xc = box.min[0];
      record(s.id, "box-drag-moved", xc >= s.lo && xc <= s.hi && Math.abs(box.max[0] - bounds.max[0]) < 1e-9, `${s.says}: the real drag left the X minimum face at ${xc} m (expected between ${s.lo} and ${s.hi}); the other five faces stay at the model bounds`);
      record(s.id, "object-list", JSON.stringify(snap.ids) === JSON.stringify(expectedIds), `objects drawn still ${snap.ids.length} (${snap.ids.join(", ")}) after the cut`);
      record(s.id, "caps-built", snap.caps > 0, `the viewer reports ${snap.caps} cap surfaces for this cut`);
      const section = { box: { min: box.min, max: box.max } };
      const f = new Frame(snap, section);
      const voids = [{ id: "room-uncapped", says: `the room's air inside the walls at x = ${xc} m`, axis: 0, value: xc, rects: [{ lo: [0.12, 0.15], hi: [2.6, 3.85] }], capClass: CODE.wall, minPixels: 400 }];
      if (xc > 1.12 && xc < 1.88) voids.push({ id: "door-gap-uncapped", says: `the door opening either side of the leaf at x = ${xc} m`, axis: 0, value: xc, rects: [{ lo: [0.05, -0.09], hi: [2.0, -0.03] }, { lo: [0.05, 0.03], hi: [2.0, 0.09] }], capClass: CODE.wall, minPixels: 25 });
      if (xc > 2.45 && xc < 3.55) voids.push({ id: "aperture-uncapped", says: `the void aperture in the back wall at x = ${xc} m`, axis: 0, value: xc, rects: [{ lo: [0.85, 3.91], hi: [1.95, 4.09] }], capClass: CODE.wall, minPixels: 40 });
      stageChecks(record, s.id, f, fC0, { voids, minRemoved: 1500 });
      capFillCheck(record, s.id, f, refWest, CODE.wall, 150, "wall cap facing the camera (normal -X)");
      if (s.id !== "C1") movedCheck(record, s.id, prevC, f, s.says, { newRef: refWest, minOld: 40, minNew: 100 });
      await shot(page, evidence, walk, `${s.id}-section-box-fit`);
      if (s.id === "C1") {
        const b = f.pixelBox([[xc, 0, -0.2], [xc, 2.8, -0.2], [xc, 2.8, 0.2], [xc, 0, 0.2]]);
        await cropShot(page, evidence, walk, "C1-cap-around-door-crop", { x0: b.x0 - 50, x1: b.x1 + 50, y0: b.y0 - 25, y1: b.y1 + 30 }, 4);
      } else {
        const b = f.pixelBox([[xc, 0, 3.8], [xc, 2.8, 3.8], [xc, 2.8, 4.2], [xc, 0, 4.2]]);
        await cropShot(page, evidence, walk, "C2-cap-around-aperture-crop", { x0: b.x0 - 50, x1: b.x1 + 50, y0: b.y0 - 25, y1: b.y1 + 30 }, 4);
      }
      prevC = f;
    }
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 400) : "no page errors or console errors");
  } finally {
    await context.close();
  }
}

// --------------------------------------------------------------------------------------------- red plan: decided before the red runs, from what each break does to the pixels
// must   = checks that have to turn red (at both sizes).
// either = checks whose outcome is a coincidence of geometry or of a size-dependent tolerance under that break (reason beside each); they are reported, not required.
// Every other check has to stay green: a break at one layer must not be masked or mimicked by a failure somewhere else.
const at = (stages, ...ids) => stages.flatMap((s) => ids.map((i) => `${s}:${i}`));
const CUTS = ["A1", "A2", "A3", "A4", "B1", "C1", "C2"];
const RED_PLAN = {
  // no cap surfaces: the cut solids are open shells; their interior faces have the solid's own hue, so a class map cannot see it; the cap colour and the viewer's own cap count can
  "no-caps": { must: [...at(["A1", "A2", "A3", "A4", "C1", "C2"], "caps-built"), ...at(CUTS, "cap-fill"), ...at(["A2", "A3", "C2"], "moved")], either: ["B1:door-members-capped"], shots: ["B1-cap-closeup", "C1-cap-around"] }, // door members keep their amber hue as dark interior faces: the hue test is borderline (0.895 of 67 px at desktop, 1.0 at tablet)
  // clipping planes never reach the solids: nothing is removed and the caps sit hidden inside the solids
  "clipping-ignored": { must: [...at(CUTS, "class-map", "gone", "cap-fill"), ...at(["A2", "A3", "A4", "C2"], "moved")],
    either: [...at(["A1", "A2", "A3", "B1", "C1", "C2"], "room-uncapped"), ...at(["A1", "C2"], "aperture-uncapped"), ...at(["B1", "C1"], "door-gap-uncapped"), "A4:notch-uncapped", "B1:door-members-capped"],
    shots: ["A1-section-fit", "C1-section-box-fit"] },
  // magenta caps: wrong colour on every cut face (the door members' caps too); the class map sees it only where the caps are a big enough share of the picture
  "cap-colour-wrong": { must: [...at(CUTS, "cap-fill"), ...at(["A2", "A3", "A4", "C2"], "moved"), "A4:class-map", "B1:door-members-capped"],
    either: [...at(["A1", "A2", "A3", "B1", "C1", "C2"], "class-map")], shots: ["B1-cap-closeup", "A4-slab-cap"] },
  // convex-hull caps: only the concave slab has a notch to fill (every wall piece, jamb and leaf is convex); the notch is under 0.5 percent of the picture
  "cap-over-notch": { must: ["A4:notch-uncapped"], either: ["A4:class-map"], shots: ["A4-slab-cap"] },
  // a dragged section-box face does nothing (typed numbers still work, so every A and B check is untouched): the box stays at the model bounds, nothing is cut
  "box-drag-ignored": { must: [...at(["C1", "C2"], "box-drag-moved", "gone", "cap-fill"), "C2:moved"], either: [...at(["C1", "C2"], "room-uncapped", "caps-built")], shots: ["C1-section-box-fit", "C2-section-box-fit"] },
};

// --------------------------------------------------------------------------------------------- main
const evidence = makeEvidence({ schema: "xray.r03-section-caps/v1", baseUrl, mode: redName ? `expect-red:${redName}` : "green", repoRoot, sourcePaths: SOURCE_PATHS, fixtures: { design: FIXTURE } });
evidence.observations = [];
let broke = null, failure = null, restored = null;
const dirty = execFileSync("git", ["status", "--porcelain"], { cwd: repoRoot, encoding: "utf8" }).split("\n").filter((l) => l.trim() && !l.includes("proof/growth/2026-11-05-r03-section-caps/"));
if (dirty.length) { console.error("refusing to start: changes outside the proof folder:\n" + dirty.join("\n")); process.exit(3); }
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
  if (redName) await new Promise((r) => setTimeout(r, 2500)); // let the dev server pick the edit up
  for (const vp of sizes) { console.log(`--- ${vp.name}`); await walkOne(browser, vp, evidence); }
} catch (error) { failure = error; console.error(error); }
finally {
  await browser.close();
  if (broke) { restored = broke.restore(); restoredDone = true; }
}
if (redName) evidence.restored = restored;
const failed = evidence.checks.filter((c) => !c.pass);
let result;
if (!redName) {
  result = failure || failed.length ? "FAIL" : "PASS";
} else {
  const failedKeys = (vpName) => new Set(evidence.checks.filter((c) => c.viewport === vpName && !c.pass).map((c) => `${c.stage}:${c.id}`));
  const plan = RED_PLAN[redName]; evidence.redPlan = plan;
  const perSize = sizes.map((vp) => {
    const got = failedKeys(vp.name), must = new Set(plan.must), either = new Set(plan.either);
    const missing = [...must].filter((k) => !got.has(k)), unpredicted = [...got].filter((k) => !must.has(k) && !either.has(k));
    return { viewport: vp.name, failedChecks: [...got].sort(), mustFailAndDid: [...must].filter((k) => got.has(k)).length, predictedMissing: missing, unpredictedFailures: unpredicted, eitherFailed: [...either].filter((k) => got.has(k)), eitherPassed: [...either].filter((k) => !got.has(k)), exact: !missing.length && !unpredicted.length };
  });
  evidence.redResult = perSize;
  result = !failure && perSize.every((p) => p.exact) ? "PASS (expected red reproduced exactly)" : "FAIL (expected-red mismatch)";
  for (const p of perSize) console.log(p.viewport, "failed:", p.failedChecks.length, "must-fail satisfied:", p.mustFailAndDid, "missing", p.predictedMissing, "unpredicted", p.unpredictedFailures, "either failed", p.eitherFailed, "either passed", p.eitherPassed);
}
evidence.result = result; evidence.finishedAt = new Date().toISOString();
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
const name = redName ? `evidence-expect-red-${redName}.json` : "evidence-green.json";
evidence.runs = evidence.runs.map((w) => ({ name: w.name, viewport: w.viewport, checks: w.checks.length, passed: w.checks.filter((c) => c.pass).length }));
writeFileSync(join(packageDir, name), JSON.stringify(evidence, null, 2) + "\n");
console.log(`R03 cap journey ${redName ? "expect-red " + redName : "green"}: ${result}; ${evidence.checks.filter((c) => c.pass).length}/${evidence.checks.length} checks pass`);
process.exit(result.startsWith("PASS") ? 0 : 1);
