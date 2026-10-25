// Re-walk 30: independent, evidence-only check of R-01 (orbit, pan, zoom and fit; ticked verified, merged at c008d8a3). Headless Chromium only.
// Three models: the traced synthetic plan (Visualise), the demonstration design (Design > Architectural workspace) and the same design as Authored design
// in Visualise. The model is measured from the canvas pixels with my own probe (background = most common colour, not the corners), plus how much of the
// model box a person can actually see (elementFromPoint over the box: inside the window and not covered by a toolbar).
// Navigation to each model reuses the R-01 walk's open helpers (the Authored design has no button; that helper calls the app's own tool function).
// Usage: node r01-walk.mjs <baseUrl> <outDir>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openPlanTrace, openDesignWorkspace, openDesignInVisualise, repoRootOf } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const [baseUrl = "http://127.0.0.1:8121/", outDir = "."] = process.argv.slice(2);
const repoRoot = repoRootOf(import.meta.url);
mkdirSync(outDir, { recursive: true });
const VIEWPORTS = [{ name: "desktop", width: 1280, height: 800 }, { name: "tablet", width: 834, height: 1112 }];
const MODELS = [
  { id: "PT", label: "traced synthetic plan (Visualise)", open: (p) => openPlanTrace(p, repoRoot), tol: 180, ctrl: true, field: () => ({ role: "searchbox" }) },
  { id: "DW", label: "demonstration design (Design workspace)", open: (p) => openDesignWorkspace(p), tol: 120, ctrl: false, field: () => ({ label: "Design name" }) },
  { id: "AV", label: "authored design (Visualise)", open: (p) => openDesignInVisualise(p), tol: 120, ctrl: false, field: () => null },
];
const r = (n) => (n == null ? null : Math.round(n * 100) / 100);
const report = { baseUrl, startedAt: new Date().toISOString(), runs: [], touch: [] };

async function boot(browser, vp, extra = {}) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, ...extra });
  const page = await context.newPage(); page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await page.waitForTimeout(2000);
  return { context, page, errors };
}

/** Model pixels on the canvas, and how much of the model box is really visible to a person (in the window and not under another element). */
const measure = (page, sel, tol) => page.evaluate(({ sel, tol }) => {
  const c = document.querySelector(sel); if (!c) return null;
  const w = c.width, h = c.height, o = document.createElement("canvas"); o.width = w; o.height = h;
  const x = o.getContext("2d", { willReadFrequently: true }); x.drawImage(c, 0, 0);
  const d = x.getImageData(0, 0, w, h).data;
  const counts = new Map();
  for (let j = 0; j < h; j += 3) for (let i = 0; i < w; i += 3) { const k = (j * w + i) * 4, q = ((d[k] >> 3) << 10) | ((d[k + 1] >> 3) << 5) | (d[k + 2] >> 3); counts.set(q, (counts.get(q) ?? 0) + 1); }
  let bq = 0, bn = -1; for (const [q, n] of counts) if (n > bn) { bn = n; bq = q; }
  const bg = [((bq >> 10) & 31) * 8 + 4, ((bq >> 5) & 31) * 8 + 4, (bq & 31) * 8 + 4];
  let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0, hash = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = (j * w + i) * 4;
    if (Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]) > tol) { n++; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    if ((i & 7) === 0 && (j & 7) === 0) hash = (hash * 31 + d[k] + d[k + 1] * 3 + d[k + 2] * 7) % 1000000007;
  }
  const rect = c.getBoundingClientRect(), sx = rect.width / w, sy = rect.height / h;
  let visible = null;
  if (n) {
    let seen = 0, total = 0;
    for (let a = 0; a <= 11; a++) for (let b = 0; b <= 11; b++) {
      const px = rect.left + (x0 + ((x1 - x0) * a) / 11) * sx, py = rect.top + (y0 + ((y1 - y0) * b) / 11) * sy; total++;
      if (px >= 0 && py >= 0 && px < innerWidth && py < innerHeight && document.elementFromPoint(px, py) === c) seen++;
    }
    visible = Math.round((seen / total) * 100);
  }
  return { w, h, css: [Math.round(rect.left), Math.round(rect.top), Math.round(rect.width), Math.round(rect.height)], n, hash,
    box: n ? { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, bw: x1 - x0 + 1, bh: y1 - y0 + 1 } : null,
    inside: !!n && x0 >= 2 && y0 >= 2 && x1 <= w - 3 && y1 <= h - 3, visiblePct: visible, focused: document.activeElement === c, scrollY: Math.round(scrollY) };
}, { sel, tol });

/** How far a view is from the opening view: centre offset in canvas px and box size as a ratio of the opening box. */
const versus = (m, m0) => (m?.box && m0?.box ? { dx: r(m.box.cx - m0.box.cx), dy: r(m.box.cy - m0.box.cy), wRatio: r(m.box.bw / m0.box.bw), hRatio: r(m.box.bh / m0.box.bh), inside: m.inside, visiblePct: m.visiblePct } : { lost: true, n: m?.n ?? null });
const centreOf = async (page, sel) => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const intoView = async (page, sel) => { await page.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(400); };
async function drag(page, sel, dx, dy, button = "left") {
  await intoView(page, sel); const { x, y } = await centreOf(page, sel);
  await page.mouse.move(x, y); await page.mouse.down({ button });
  for (let i = 1; i <= 14; i++) { await page.mouse.move(x + (dx * i) / 14, y + (dy * i) / 14); await page.waitForTimeout(12); }
  await page.mouse.up({ button }); await page.waitForTimeout(700);
}
async function wheel(page, sel, dy, times, ctrl) {
  await intoView(page, sel); const { x, y } = await centreOf(page, sel); await page.mouse.move(x, y);
  if (ctrl) await page.keyboard.down("Control");
  for (let i = 0; i < times; i++) { await page.mouse.wheel(0, dy); await page.waitForTimeout(40); }
  if (ctrl) await page.keyboard.up("Control");
  await page.waitForTimeout(800);
}
const press = async (page, key, times = 1) => { for (let i = 0; i < times; i++) { await page.keyboard.press(key); await page.waitForTimeout(30); } await page.waitForTimeout(700); };

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of VIEWPORTS) for (const model of MODELS) {
    const { context, page, errors } = await boot(browser, vp);
    const run = { viewport: vp.name, model: model.id, label: model.label, steps: {} }; report.runs.push(run);
    const S = run.steps, shot = (name) => page.screenshot({ path: join(outDir, `r01-${model.id}-${name}-${vp.name}.png`) });
    try {
      const sel = await model.open(page);
      const m = () => measure(page, sel, model.tol);
      const fit = async () => { await page.getByRole("button", { name: "Fit", exact: true }).first().click(); await page.waitForTimeout(1100); };
      S.canvas = await page.locator(sel).first().evaluate((c) => ({ label: c.getAttribute("aria-label"), role: c.getAttribute("role"), tabindex: c.getAttribute("tabindex"), description: c.getAttribute("aria-description"), touchAction: getComputedStyle(c).touchAction }));
      S.keyHintVisibleOnPage = await page.evaluate(() => /arrow keys|Shift and arrow|Shift \+ arrow/i.test(document.body.innerText));
      S.ctrlWheelHintVisibleOnPage = await page.evaluate(() => /Ctrl[^.\n]{0,20}(scroll|wheel)/i.test(document.body.innerText));
      S.asOpened = await m();
      await shot("01-as-opened");
      await intoView(page, sel);
      const m0 = await m(); S.opening = m0;

      // Pointer: orbit, pan, zoom, then Fit.
      await drag(page, sel, -150, 60); const mo = await m(); S.pointerOrbit = { hashChanged: mo.hash !== m0.hash, ...versus(mo, m0) };
      await drag(page, sel, 160, 0, "right"); const mp = await m(); S.pointerPan = { dxFromOrbit: mp.box && mo.box ? r(mp.box.cx - mo.box.cx) : null };
      const a0 = mp.box ? mp.box.bw * mp.box.bh : 0;
      await wheel(page, sel, -300, 3, model.ctrl); const mi = await m(); S.pointerWheelIn = { areaRatio: mi.box && a0 ? r((mi.box.bw * mi.box.bh) / a0) : null, ctrl: model.ctrl };
      await wheel(page, sel, 300, 6, model.ctrl); const mOut = await m(); S.pointerWheelOut = { areaRatio: mOut.box && mi.box ? r((mOut.box.bw * mOut.box.bh) / (mi.box.bw * mi.box.bh)) : null };
      if (model.ctrl) {
        await fit(); await intoView(page, sel);
        const before = await m(); const textBefore = await page.evaluate(() => document.body.innerText.length);
        const { x, y } = await centreOf(page, sel); await page.mouse.move(x, y);
        for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, -300); await page.waitForTimeout(60); } await page.waitForTimeout(800);
        const after = await m();
        S.plainWheel = { scrollYBefore: before.scrollY, scrollYAfter: after.scrollY, modelChanged: after.hash !== before.hash, pageTextLengthChange: (await page.evaluate(() => document.body.innerText.length)) - textBefore };
      }
      await fit(); S.fitAfterPointer = versus(await m(), m0);

      // Lose the model three ways; bring it back with the Fit button and with Home.
      S.recover = {};
      for (const way of ["pan", "farOut", "farIn"]) for (const how of ["Fit", "Home"]) {
        await fit(); await intoView(page, sel);
        if (way === "pan") for (let i = 0; i < 4; i++) await drag(page, sel, 500, 0, "right");
        if (way === "farOut") await wheel(page, sel, 900, 12, model.ctrl);
        if (way === "farIn") await wheel(page, sel, -900, 12, model.ctrl);
        const lost = await m();
        if (way === "pan" && how === "Fit") await shot("02-panned-away");
        if (how === "Fit") await fit();
        else { if (!lost.focused) await page.locator(sel).first().focus(); await press(page, "Home"); }
        const back = await m();
        S.recover[`${way}-${how}`] = { lost: versus(lost, m0), canvasHadFocusAfterPointer: lost.focused, back: versus(back, m0) };
        if (way === "pan" && how === "Fit") await shot("03-after-fit");
      }

      // Keyboard: reach the canvas by Tab from the top of the page; is there a visible focus ring and a name; then each key.
      await page.evaluate(() => { window.scrollTo(0, 0); const s = document.createElement("span"); s.tabIndex = 0; s.id = "__origin"; document.body.prepend(s); s.focus(); });
      let tabs = -1; for (let i = 1; i <= 200; i++) { await page.keyboard.press("Tab"); if (await page.evaluate((s) => document.activeElement === document.querySelector(s), sel)) { tabs = i; break; } }
      await page.evaluate(() => document.getElementById("__origin")?.remove());
      S.tabsToCanvas = tabs;
      await intoView(page, sel);
      S.focusStyle = await page.locator(sel).first().evaluate((c) => { const s = getComputedStyle(c); return { focused: document.activeElement === c, focusVisible: c.matches(":focus-visible"), outlineStyle: s.outlineStyle, outlineWidth: s.outlineWidth, outlineColor: s.outlineColor, outlineOffset: s.outlineOffset, boxShadow: s.boxShadow }; });
      const cb = await page.locator(sel).first().boundingBox();
      const clip = { x: Math.max(0, cb.x - 10), y: Math.max(0, cb.y - 10), width: Math.min(vp.width - Math.max(0, cb.x - 10), cb.width + 20), height: Math.min(vp.height - Math.max(0, cb.y - 10), Math.min(cb.height + 20, 260)) };
      await page.screenshot({ path: join(outDir, `r01-${model.id}-04-tab-focus-${vp.name}.png`), clip });
      if (tabs > 0) {
        await press(page, "Home"); const k0 = await m();
        await press(page, "ArrowLeft", 6); const kl = await m();
        await press(page, "ArrowUp", 6); const ku = await m();
        await press(page, "Home"); await press(page, "Shift+ArrowLeft", 6); const ko = await m();
        await press(page, "Shift+ArrowUp", 6); const kou = await m();
        S.keys = { home: versus(k0, m0), arrowLeft6_dx: kl.box ? r(kl.box.cx - k0.box.cx) : "lost", arrowUp6_dy: ku.box && kl.box ? r(ku.box.cy - kl.box.cy) : "lost",
          shiftLeft6_changed: ko.hash !== k0.hash, shiftUp6_changed: kou.hash !== ko.hash, zoom: {} };
        for (const key of ["=", "+", "NumpadAdd", "-", "NumpadSubtract"]) {
          await press(page, "Home"); const z0 = await m(); await press(page, key, 4); const z1 = await m();
          S.keys.zoom[key] = z1.box && z0.box ? r((z1.box.bw * z1.box.bh) / (z0.box.bw * z0.box.bh)) : "lost";
        }
        await press(page, "ArrowLeft", 40); await press(page, "0"); S.keys.zeroFits = versus(await m(), m0);
        S.keys.stillFocused = await page.evaluate((s) => document.activeElement === document.querySelector(s), sel);
      }

      // Hold a key (auto-repeat, about 1 s), then check the view stops moving after the key is released.
      const cdp = await context.newCDPSession(page);
      await page.locator(sel).first().focus(); await press(page, "Home"); const h0 = await m();
      const key = { key: "ArrowLeft", code: "ArrowLeft", windowsVirtualKeyCode: 37, nativeVirtualKeyCode: 37 };
      await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...key });
      for (let i = 0; i < 30; i++) { await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", autoRepeat: true, ...key }); await page.waitForTimeout(33); }
      await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
      await page.waitForTimeout(300); const h1 = await m(); await page.waitForTimeout(1500); const h2 = await m();
      await press(page, "Home"); const h3 = await m();
      S.holdArrowLeft = { dxAfterHold: h1.box ? r(h1.box.cx - h0.box.cx) : "lost", stillMovingAfterRelease: h2.hash !== h1.hash, homeAfter: versus(h3, m0) };
      const zkey = { key: "=", code: "Equal", windowsVirtualKeyCode: 187, nativeVirtualKeyCode: 187, text: "=" };
      await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", ...zkey });
      for (let i = 0; i < 30; i++) { await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", autoRepeat: true, ...zkey }); await page.waitForTimeout(33); }
      await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", ...zkey });
      await page.waitForTimeout(500); const z = await m(); await press(page, "Home");
      S.holdEquals = { afterHold: versus(z, m0), homeAfter: versus(await m(), m0) };

      // Typing in a text field outside the canvas must not move the model.
      const f = model.field();
      if (f) {
        const field = f.role ? page.getByRole(f.role).first() : page.getByLabel(f.label, { exact: true }).first();
        await page.locator(sel).first().focus(); await press(page, "Home");
        await field.scrollIntoViewIfNeeded(); await field.click(); await field.press("Control+A"); await field.press("Delete");
        const t0 = await m();
        await page.keyboard.type("Wall 0=+-", { delay: 25 });
        for (const k of ["ArrowLeft", "ArrowLeft", "Shift+ArrowLeft", "Home", "End", "ArrowUp", "ArrowDown"]) await page.keyboard.press(k);
        await page.waitForTimeout(700); const t1 = await m();
        S.typingInField = { field: f.role ?? f.label, value: await field.inputValue(), modelChanged: t1.hash !== t0.hash, canvasFocused: t1.focused };
      } else S.typingInField = "no text field on this screen";

      // A different window shape with the model open: orbit and pan, switch to the other size, then Fit.
      const other = VIEWPORTS.find((v) => v !== vp);
      await fit(); await drag(page, sel, -120, 40); await drag(page, sel, 200, 0, "right");
      await page.setViewportSize({ width: other.width, height: other.height }); await page.waitForTimeout(1500);
      await intoView(page, sel); const rs0 = await m(); await fit(); const rs1 = await m();
      S.resize = { to: other.name, beforeFit: rs0.box ? { inside: rs0.inside, visiblePct: rs0.visiblePct } : "lost", afterFit: rs1, rel: rs1.box ? { cx: r(rs1.box.cx / rs1.w), cy: r(rs1.box.cy / rs1.h), bw: r(rs1.box.bw / rs1.w), bh: r(rs1.box.bh / rs1.h) } : null };
      await shot(`05-resized-to-${other.name}-fit`);
      await page.setViewportSize({ width: vp.width, height: vp.height }); await page.waitForTimeout(1200);
      S.openingRel = { cx: r(m0.box.cx / m0.w), cy: r(m0.box.cy / m0.h), bw: r(m0.box.bw / m0.w), bh: r(m0.box.bh / m0.h) };

      // A very small canvas: drag the splitter beside the 3D view as far as it goes, then Fit.
      const splitter = model.id === "DW" ? "Resize plan and 3D view" : model.id === "AV" ? "Resize left menu" : null;
      if (splitter) {
        const sp = page.getByRole("separator", { name: splitter }).first();
        if (await sp.count()) {
          await sp.scrollIntoViewIfNeeded(); const b = await sp.boundingBox();
          await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
          for (let i = 1; i <= 20; i++) { await page.mouse.move(b.x + b.width / 2 + i * 60, b.y + b.height / 2); await page.waitForTimeout(15); }
          await page.mouse.up(); await page.waitForTimeout(1200);
          await intoView(page, sel); await fit(); const sm = await m();
          await page.locator(sel).first().focus(); await press(page, "Home"); const sm2 = await m();
          S.smallCanvas = { splitter, canvasCss: sm.css, fit: sm.box ? { inside: sm.inside, fill: r(sm.box.bw / sm.w), visiblePct: sm.visiblePct } : "lost", home: sm2.box ? { inside: sm2.inside, fill: r(sm2.box.bw / sm2.w) } : "lost" };
          await shot("06-small-canvas");
        } else S.smallCanvas = `no separator named ${splitter}`;
      }

      // Two views on one screen (Design workspace: the 2D plan beside the 3D canvas): keys on one must not move the other.
      if (model.id === "DW") {
        const planSig = () => page.evaluate(() => { const svgs = [...document.querySelectorAll("svg")].filter((s) => { const b = s.getBoundingClientRect(); return b.width > 200 && b.height > 150; }); const s = svgs.sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0]; if (!s) return null; const g = s.querySelector("g"); return (s.getAttribute("viewBox") ?? "") + "|" + (g?.getAttribute("transform") ?? "") + "|" + s.innerHTML.length; });
        await page.locator(sel).first().focus(); await press(page, "Home");
        const p0 = await planSig(), c0 = await m();
        await press(page, "ArrowLeft", 6); await press(page, "=", 2);
        const p1 = await planSig(), c1 = await m();
        S.twoViews = { planSignatureFound: !!p0, planChangedByCanvasKeys: p0 !== p1, canvasMoved: c1.hash !== c0.hash };
      }
      run.errors = errors;
    } catch (e) { run.error = e.message.slice(0, 500); run.errors = errors; await shot("99-error").catch(() => {}); }
    console.log(vp.name, model.id, run.error ? "ERROR " + run.error : "ok");
    await context.close();
  }

  // Touch (not in the R-01 proof): a tablet-sized window with touch, one-finger drag and two-finger pinch on each canvas.
  const tvp = VIEWPORTS[1];
  for (const model of MODELS) {
    const { context, page, errors } = await boot(browser, tvp, { hasTouch: true });
    const t = { model: model.id };
    try {
      const sel = await model.open(page); await intoView(page, sel);
      const m = () => measure(page, sel, model.tol), cdp = await context.newCDPSession(page);
      const { x, y } = await centreOf(page, sel);
      const touch = async (type, points) => { await cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([px, py], id) => ({ x: px, y: py, id })) }); await page.waitForTimeout(16); };
      const t0 = await m(), scroll0 = t0.scrollY;
      await touch("touchStart", [[x, y]]); for (let i = 1; i <= 12; i++) await touch("touchMove", [[x - 12 * i, y + 5 * i]]); await touch("touchEnd", []); await page.waitForTimeout(800);
      const t1 = await m();
      t.oneFingerDrag = { modelChanged: t1.hash !== t0.hash, pageScrolled: t1.scrollY - scroll0 };
      await page.getByRole("button", { name: "Fit", exact: true }).first().click(); await page.waitForTimeout(1100); await intoView(page, sel);
      const p0 = await m(); const c = await centreOf(page, sel);
      await touch("touchStart", [[c.x - 40, c.y], [c.x + 40, c.y]]); for (let i = 1; i <= 12; i++) await touch("touchMove", [[c.x - 40 - 10 * i, c.y], [c.x + 40 + 10 * i, c.y]]); await touch("touchEnd", []); await page.waitForTimeout(800);
      const p1 = await m();
      t.pinchOut = { areaRatio: p1.box && p0.box ? r((p1.box.bw * p1.box.bh) / (p0.box.bw * p0.box.bh)) : "lost", pageScrolled: p1.scrollY - p0.scrollY };
      await page.screenshot({ path: join(outDir, `r01-${model.id}-07-touch-tablet.png`) });
    } catch (e) { t.error = e.message.slice(0, 300); }
    t.errors = errors; report.touch.push(t); console.log("touch", model.id, JSON.stringify(t));
    await context.close();
  }
} finally {
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(outDir, "r01-walk.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
