// Re-walk 30, touch follow-up (not part of the R-01 proof): at 834x1112 with touch, two-finger spread and pinch of two sizes, a two-finger pan,
// and a tap on Fit after each, on the three R-01 canvases. Touch is synthetic (Chrome DevTools Input.dispatchTouchEvent), not a real finger.
// Usage: node touch.mjs <baseUrl> <outDir>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openPlanTrace, openDesignWorkspace, openDesignInVisualise, repoRootOf } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const [baseUrl = "http://127.0.0.1:8121/", outDir = "."] = process.argv.slice(2);
const repoRoot = repoRootOf(import.meta.url);
mkdirSync(outDir, { recursive: true });
const MODELS = [
  { id: "PT", open: (p) => openPlanTrace(p, repoRoot), tol: 180 },
  { id: "DW", open: (p) => openDesignWorkspace(p), tol: 120 },
  { id: "AV", open: (p) => openDesignInVisualise(p), tol: 120 },
];
const r = (n) => Math.round(n * 100) / 100;
// Same probe as r01-walk.mjs, plus the share of the canvas in the single most common colour (a camera inside a wall fills the canvas with one colour).
const measure = (page, sel, tol) => page.evaluate(({ sel, tol }) => {
  const c = document.querySelector(sel), w = c.width, h = c.height, o = document.createElement("canvas"); o.width = w; o.height = h;
  const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0); const d = x.getImageData(0, 0, w, h).data;
  const counts = new Map(); let total = 0;
  for (let j = 0; j < h; j += 3) for (let i = 0; i < w; i += 3) { const k = (j * w + i) * 4, q = ((d[k] >> 3) << 10) | ((d[k + 1] >> 3) << 5) | (d[k + 2] >> 3); counts.set(q, (counts.get(q) ?? 0) + 1); total++; }
  let bq = 0, bn = -1; for (const [q, n] of counts) if (n > bn) { bn = n; bq = q; }
  const bg = [((bq >> 10) & 31) * 8 + 4, ((bq >> 5) & 31) * 8 + 4, (bq & 31) * 8 + 4];
  let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0, hash = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = (j * w + i) * 4;
    if (Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]) > tol) { n++; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    if ((i & 7) === 0 && (j & 7) === 0) hash = (hash * 31 + d[k] + d[k + 1] * 3 + d[k + 2] * 7) % 1000000007;
  }
  return { w, h, hash, oneColourPct: Math.round((bn / total) * 100), box: n ? { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, bw: x1 - x0 + 1, bh: y1 - y0 + 1 } : null, inside: !!n && x0 >= 2 && y0 >= 2 && x1 <= w - 3 && y1 <= h - 3, scrollY: Math.round(scrollY) };
}, { sel, tol });
const vs = (m, m0) => (m.box && m0.box ? { dx: r(m.box.cx - m0.box.cx), dy: r(m.box.cy - m0.box.cy), areaRatio: r((m.box.bw * m.box.bh) / (m0.box.bw * m0.box.bh)), inside: m.inside, oneColourPct: m.oneColourPct } : { lost: true, oneColourPct: m.oneColourPct });

const report = { baseUrl, startedAt: new Date().toISOString(), viewport: "tablet 834x1112, hasTouch", models: [] };
const browser = await chromium.launch({ headless: true });
try {
  for (const model of MODELS) {
    const context = await browser.newContext({ viewport: { width: 834, height: 1112 }, deviceScaleFactor: 1, hasTouch: true });
    const page = await context.newPage(); page.setDefaultTimeout(60000);
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
    const out = { model: model.id, steps: {} }; report.models.push(out);
    try {
      const sel = await model.open(page);
      const cdp = await context.newCDPSession(page), m = () => measure(page, sel, model.tol);
      const touch = async (type, pts) => { await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }); await page.waitForTimeout(16); };
      const centre = async () => { await page.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(400); const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
      const tapFit = async () => { const f = page.getByRole("button", { name: "Fit", exact: true }).first(); await f.scrollIntoViewIfNeeded(); const b = await f.boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(1100); await centre(); };
      const twoFinger = async (from, to, shift = 0) => { const c = await centre(); await touch("touchStart", [[c.x - from, c.y], [c.x + from, c.y]]); for (let i = 1; i <= 12; i++) { const s = from + ((to - from) * i) / 12, p = (shift * i) / 12; await touch("touchMove", [[c.x - s + p, c.y], [c.x + s + p, c.y]]); } await touch("touchEnd", []); await page.waitForTimeout(900); };
      await centre(); const m0 = await m(); out.steps.opening = { oneColourPct: m0.oneColourPct, inside: m0.inside };
      for (const [name, from, to, shift] of [["spread-2x", 60, 120, 0], ["spread-4x", 40, 160, 0], ["pinch-quarter", 160, 40, 0], ["two-finger-pan", 60, 60, 150]]) {
        await tapFit(); const before = await m();
        await twoFinger(from, to, shift); const after = await m();
        if (name === "spread-4x") await page.screenshot({ path: join(outDir, `touch-${model.id}-spread-4x.png`) });
        await tapFit(); const back = await m();
        if (name === "spread-4x") await page.screenshot({ path: join(outDir, `touch-${model.id}-spread-4x-then-fit.png`) });
        out.steps[name] = { after: vs(after, before), afterTapFit: vs(back, m0), pageScrolled: after.scrollY - before.scrollY };
      }
    } catch (e) { out.error = e.message.slice(0, 300); }
    out.errors = errors; console.log(model.id, JSON.stringify(out));
    await context.close();
  }
} finally {
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(outDir, "touch.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
