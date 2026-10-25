// Re-walk 36: independent, evidence-only check of R-02 (walk and fly; ticked verified) and R-14(b) (Design 3D PNG) on integration 33a8f43c.
// Headless Chromium only, desktop 1280x800 and tablet 834x1112, real clicks, held keys, drags and a download. My own fixture, built in the page:
// the demonstration design renamed "Checker walk 36 house", a Level 1 added with the Level button and its FFL changed to 3200 mm, a Level 1 slab of my own
// outline (x 2-7 m, z 1-4 m) drawn with the Slab tool. My own starts and approaches: outside the slab east of the building, inside the west wall, the north
// window from x 2.5 m, the internal door D02 from the workshop side walking west. The controller's own telemetry on the canvas is read, never set.
// Then Visualise: the same design as Authored design (fly and walk), and the bundled Ruffles reconstruction (fly; walk refused). No Ruffles picture is kept.
// Usage: node r02-walk.mjs <baseUrl> <outDir> [W1,W2]   (ONLY_VP=desktop|tablet)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openDesignWorkspace, openDesignInVisualise, openRuffles, repoRootOf } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const [baseUrl = "http://127.0.0.1:8121/", outDir = ".", only = "W1,W2"] = process.argv.slice(2);
const repoRoot = repoRootOf(import.meta.url);
mkdirSync(outDir, { recursive: true });
const VIEWPORTS = [{ name: "desktop", width: 1280, height: 800 }, { name: "tablet", width: 834, height: 1112 }].filter((v) => !process.env.ONLY_VP || v.name === process.env.ONLY_VP);
const DW = 'canvas[aria-label="Live architectural 3D model"]', AV = ".building-canvas canvas";
const FFL1 = 3200, DESIGN = "Checker walk 36 house";
const report = { baseUrl, startedAt: new Date().toISOString(), fixture: { design: DESIGN, level1FflMm: FFL1, level1Slab: [[2000, 1000], [7000, 1000], [7000, 4000], [2000, 4000]] }, runs: [] };
const r3 = (n) => (n == null || Number.isNaN(n) ? null : Math.round(n * 1000) / 1000);

async function boot(browser, vp) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await context.newPage(); page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message.slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 200)); });
  page.on("dialog", (d) => { errors.push("dialog: " + d.message().slice(0, 100)); d.dismiss().catch(() => {}); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
  return { context, page, errors };
}
const nav = (canvas) => canvas.evaluate((c) => ({ nav: c.dataset.navigation, blocked: c.dataset.navigationBlocked, transition: c.dataset.navigationTransition, feet: c.dataset.walkFeet ? c.dataset.walkFeet.split(",").map(Number) : null, yaw: Number(c.dataset.navigationYaw ?? NaN), doorOpen: c.dataset.walkDoorOpen ?? null }));
const settled = (page, sel) => page.waitForFunction((s) => { const c = document.querySelector(s); return c && c.dataset.navigationTransition === "idle"; }, sel, { timeout: 15000 }).then(() => page.waitForTimeout(300)).catch(() => {});
const hold = async (page, canvas, code, ms) => { await canvas.focus(); await page.keyboard.down(code); await page.waitForTimeout(ms); await page.keyboard.up(code); await page.waitForTimeout(400); };
async function walkUntilBlocked(page, canvas) {
  await canvas.focus(); await page.keyboard.down("KeyW"); let at = null, last = null, still = 0;
  for (let i = 0; i < 100 && still < 8; i++) { await page.waitForTimeout(60); const t = await nav(canvas); if (t.blocked === "true") { if (last && Math.abs(t.feet[0] - last[0]) < 1e-4 && Math.abs(t.feet[2] - last[2]) < 1e-4) still++; else still = 0; last = t.feet; at = t; } }
  await page.keyboard.up("KeyW"); await page.waitForTimeout(400); return { at, still };
}
const hintAndStrip = (page) => page.evaluate(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && !e.hidden; };
  const hints = [...document.querySelectorAll('[data-testid="canvas-key-hint"]')].map((h) => ({ shown: vis(h) }));
  const strips = [...document.querySelectorAll(".architect-3d-caption, .architect-3d-floor, .building-navigation-hint")].filter(vis).map((e) => e.textContent.replace(/\s+/g, " ").trim().slice(0, 120));
  return { hints, strips };
});
const shot = (page, vp, name) => page.screenshot({ path: join(outDir, `w36-${name}-${vp.name}.png`) });
/** Colour variety of an image's picture area (every 37th pixel, 4 bits per channel): 1 or 2 means a blank sky-and-ground view. */
const variety = (page, src, footer) => page.evaluate(async ({ src, footer }) => { const img = new Image(); img.src = src; await img.decode(); const o = document.createElement("canvas"); o.width = img.naturalWidth; o.height = img.naturalHeight; const x = o.getContext("2d"); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, o.width, Math.max(1, o.height - footer)).data; const set = new Set(); for (let i = 0; i < d.length; i += 4 * 37) set.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); return { width: o.width, height: o.height, distinctColours: set.size }; }, { src, footer });
/** Click Download design PNG; compare the file's picture with what the live canvas shows at that moment. */
async function designPng(page, canvas, vp, tag) {
  await canvas.evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
  const live = await variety(page, await canvas.evaluate((c) => { const o = document.createElement("canvas"); o.width = c.width; o.height = c.height; o.getContext("2d").drawImage(c, 0, 0); return o.toDataURL(); }), 0);
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20000 }), page.getByRole("button", { name: "Download design PNG" }).first().click()]);
  const bytes = readFileSync(await dl.path()); writeFileSync(join(outDir, `w36-design-png-${tag}-${vp.name}.png`), bytes);
  const file = await variety(page, "data:image/png;base64," + bytes.toString("base64"), 70);
  return { name: dl.suggestedFilename(), bytes: bytes.length, signature: bytes.subarray(0, 8).toString("hex"), canvasSize: await canvas.evaluate((c) => [c.width, c.height]), liveCanvasColours: live.distinctColours, file };
}

const S = {
  async W1(browser, vp, out) {
    const { context, page, errors } = await boot(browser, vp); out.errors = errors;
    await openDesignWorkspace(page);
    const canvas = page.locator(DW).first();
    await page.getByLabel("Design name", { exact: true }).fill(DESIGN); await page.keyboard.press("Tab"); await page.waitForTimeout(500);
    out.pngAtOpening = await designPng(page, canvas, vp, "opening");
    const levelSel = page.locator('select[aria-label="Design level"]'), chosen = () => levelSel.evaluate((s) => s.options[s.selectedIndex].text.replace(/\s+/g, " "));
    out.groundControl = await chosen();
    // Fly: the orbit hint must not show behind the fly strip.
    await page.getByRole("button", { name: "Fly", exact: true }).click(); await settled(page, DW); await canvas.focus(); await page.waitForTimeout(300);
    const f0 = await nav(canvas); await hold(page, canvas, "KeyW", 700); const f1 = await nav(canvas);
    out.fly = { nav: f0.nav, ...(await hintAndStrip(page)) };
    await shot(page, vp, "W1-flying-focused");
    await page.keyboard.press("Escape"); await page.waitForTimeout(1200); out.afterFlyEscape = (await nav(canvas)).nav;
    const openPicker = async () => { await page.getByRole("button", { name: "Walk-through", exact: true }).click(); const p = page.locator('svg[aria-label="Choose walking start on floor plan"]').first(); await p.waitFor(); return p; };
    const place = async (p, w) => { const s = await p.evaluate((svg, w) => { const q = new DOMPoint(w[0], w[1]).matrixTransform(svg.getScreenCTM()); return { x: q.x, y: q.y }; }, w); await page.mouse.click(s.x, s.y); await page.waitForTimeout(300); };
    const enter = async (p, turns = 0, key = "ArrowLeft") => { await p.focus(); for (let i = 0; i < turns; i++) await page.keyboard.press(key); await page.keyboard.press("Enter"); await page.waitForTimeout(400); };
    const leave = async () => { await page.keyboard.press("Escape"); await page.waitForTimeout(1300); };
    const alertFacts = () => page.evaluate(() => { const el = [...document.querySelectorAll('[role="alert"]')].find((e) => /landing|refus|cannot|no clear/i.test(e.textContent)); const legend = document.querySelector(".architect-lifecycle-legend"); if (!el) return null;
      const r = el.getBoundingClientRect(), l = legend?.getBoundingClientRect(); const overlap = l ? Math.max(0, Math.min(r.right, l.right) - Math.max(r.left, l.left)) * Math.max(0, Math.min(r.bottom, l.bottom) - Math.max(r.top, l.top)) : 0;
      const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { text: el.textContent.replace(/\s+/g, " ").trim(), overlapPx2: Math.round(overlap), seen: !!t && (t === el || el.contains(t)), rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }; });
    // Refusals: a start east of the building (outside any slab) and a start inside the west exterior wall.
    out.refusals = {};
    for (const [label, w] of [["outside the slab, east of the building", [9700, 3000]], ["inside the west wall", [40, 3000]]]) {
      const p = await openPicker(); await place(p, w); await enter(p); await page.waitForTimeout(1300);
      out.refusals[label] = { ...(await alertFacts()), nav: (await nav(canvas)).nav };
      await shot(page, vp, `W1-refused-${label.startsWith("outside") ? "outside" : "in-wall"}`);
      await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(600);
    }
    // Window wall: from (2.5, 2.0) facing north (the default heading), hold W.
    { const p = await openPicker(); await place(p, [2500, 2000]); await enter(p); await settled(page, DW);
      const w0 = await nav(canvas); const run = await walkUntilBlocked(page, canvas);
      out.window = { startFeet: w0.feet, nav: w0.nav, blockedAt: run.at?.feet ?? null, still: run.still };
      await leave(); }
    // Internal door D02 from the workshop side: start (7.5, 3.0), turn to face west, hold W into the closed door, press E, walk through.
    { const p = await openPicker(); await place(p, [7500, 3000]); await enter(p, 6, "ArrowLeft"); await settled(page, DW);
      const w0 = await nav(canvas); const run = await walkUntilBlocked(page, canvas);
      const prompt = await page.getByLabel("Nearby door").innerText().catch(() => "");
      out.door = { startFeet: w0.feet, yaw: r3(w0.yaw), blockedAt: run.at?.feet ?? null, still: run.still, prompt: prompt.replace(/\s+/g, " ").slice(0, 100) };
      await shot(page, vp, "W1-closed-door-blocks");
      await canvas.focus(); await page.keyboard.press("KeyE"); await page.waitForTimeout(1800);
      out.door.afterEAgainstTheDoor = (await nav(canvas)).doorOpen;
      // The prompt says to step back first: hold S, then E, then walk through.
      await hold(page, canvas, "KeyS", 700); out.door.afterStepBack = (await nav(canvas)).feet;
      out.door.promptAfterStepBack = (await page.getByLabel("Nearby door").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 100);
      await canvas.focus(); await page.keyboard.press("KeyE"); await page.waitForTimeout(1800);
      out.door.afterEStepBack = (await nav(canvas)).doorOpen;
      await shot(page, vp, "W1-door-opened-after-step-back");
      await canvas.focus(); await page.keyboard.down("KeyW"); await page.waitForTimeout(2600); await page.keyboard.up("KeyW"); await page.waitForTimeout(500);
      out.door.afterWalk = (await nav(canvas)).feet;
      await leave(); }
    // A second level of my own: Level button, FFL 3200 mm, a slab of my own outline.
    await page.getByRole("button", { name: /Level/ }).filter({ hasText: /^\s*Level\s*$/ }).first().click(); await page.waitForTimeout(800);
    out.level1Default = await chosen();
    const ffl = page.getByLabel("Level FFL mm", { exact: true }); await ffl.fill(String(FFL1)); await page.keyboard.press("Tab"); await page.waitForTimeout(800);
    out.level1Control = await chosen();
    await page.getByRole("button", { name: "Slab", exact: true }).click(); await page.waitForTimeout(300);
    const svg = page.locator("svg.architect-plan"); await svg.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
    for (const w of report.fixture.level1Slab) { const s = await svg.evaluate((el, w) => { const q = new DOMPoint(w[0], w[1]).matrixTransform(el.getScreenCTM()); return { x: q.x, y: q.y }; }, w); await page.mouse.click(s.x, s.y); await page.waitForTimeout(250); }
    await page.getByRole("button", { name: /Finish boundary/ }).click(); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Select", exact: true }).click(); await page.waitForTimeout(400);
    // Picker with Level 1 only in the 3D view.
    { const p = await openPicker(); const dlg = page.getByRole("dialog");
      out.pickerLevel1Only = { rail: (await dlg.locator(".walk-floor-rail button").allInnerTexts()).map((t) => t.replace(/\s+/g, " ")), howToBringIn: (/[^.]*not in the 3D view[^.]*\.[^.]*\./.exec((await dlg.innerText()).replace(/\s+/g, " ")) ?? [null])[0] };
      out.pickerLevel1Only.contrast = await dlg.locator(".walk-floor-rail button[aria-pressed=true]").first().evaluate((button) => {
        const parse = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c)[1].split(",").map((v) => parseFloat(v)); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
        const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const spans = [...button.querySelectorAll("span")]; const sub = spans.find((s) => /m/.test(s.textContent)) ?? spans.at(-1); const bg = parse(getComputedStyle(button).backgroundColor), fg = parse(getComputedStyle(sub).color), o = parseFloat(getComputedStyle(sub).opacity);
        const a = fg.a * o, mix = { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a) }; const [hi, lo] = [lum(mix), lum(bg)].sort((x, y) => y - x);
        return { text: sub.textContent, ratio: Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100 }; }).catch((e) => ({ error: e.message.slice(0, 80) }));
      await shot(page, vp, "W1-picker-level-1-only");
      await place(p, [4500, 2500]); await enter(p); await settled(page, DW);
      const t = await nav(canvas); out.walkLevel1 = { nav: t.nav, feet: t.feet, ...(await hintAndStrip(page)) };
      await shot(page, vp, "W1-walking-level-1");
      const run = await walkUntilBlocked(page, canvas); out.walkLevel1.slabEdgeStop = run.at?.feet ?? null; out.walkLevel1.still = run.still;
      await leave(); }
    // All levels in 3D, roof on (as it comes), then roof off.
    await page.getByLabel("All levels in 3D").check(); await page.waitForTimeout(1500);
    out.allLevels = {};
    for (const roof of ["on", "off"]) {
      if (roof === "off") { await page.getByLabel("Roof", { exact: true }).uncheck(); await page.waitForTimeout(1500); }
      const res = {};
      for (const [floor, w] of [["Ground", [3000, 3000]], ["Level 1", [4500, 2500]]]) {
        const p = await openPicker(); const dlg = page.getByRole("dialog"); res.rail = (await dlg.locator(".walk-floor-rail button").allInnerTexts()).map((t) => t.replace(/\s+/g, " "));
        await dlg.locator(".walk-floor-rail button", { hasText: floor }).first().click().catch(() => {}); await page.waitForTimeout(300);
        await place(p, w); await enter(p); await settled(page, DW); await page.waitForTimeout(800);
        const t = await nav(canvas); res[floor] = { nav: t.nav, feet: t.feet, strips: (await hintAndStrip(page)).strips, refusal: (await alertFacts())?.text ?? null };
        if (t.nav === "walk") await leave(); else { await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(600); }
      }
      out.allLevels["roof " + roof] = res;
    }
    // R-14(b): the Design 3D PNG at the end of the walk (as the view was left), then after Fit.
    out.pngAfterWalks = await designPng(page, canvas, vp, "after-walks");
    await page.getByRole("button", { name: "Fit", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
    out.pngAfterFit = await designPng(page, canvas, vp, "after-fit");
    await context.close();
  },
  async W2(browser, vp, out) {
    for (const [id, open, walkable] of [["authored", (p) => openDesignInVisualise(p), true], ["ruffles", (p) => openRuffles(p, repoRoot), false]]) {
      const { context, page, errors } = await boot(browser, vp); const m = { errors }; out[id] = m;
      try {
        await open(page); const canvas = page.locator(AV).first(); await canvas.evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
        await page.getByRole("button", { name: "Fly", exact: true }).first().click(); await settled(page, AV); await canvas.focus(); await page.waitForTimeout(300);
        const a = await page.evaluate((s) => { const c = document.querySelector(s); return c.dataset.cameraPosition; }, AV);
        m.flyNav = (await nav(canvas)).nav; await hold(page, canvas, "KeyW", 800);
        m.flyMoved = a !== (await page.evaluate((s) => document.querySelector(s).dataset.cameraPosition, AV)); m.flyHint = await hintAndStrip(page);
        await page.keyboard.press("Escape"); await page.waitForTimeout(1200); m.afterFlyEscape = (await nav(canvas)).nav;
        await page.getByRole("button", { name: "Walk-through", exact: true }).first().click(); await page.waitForTimeout(1000);
        const dlg = page.getByRole("dialog"); m.picker = (await dlg.innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 400);
        const start = dlg.getByRole("button", { name: "Start walking here" }); m.startEnabled = await start.isEnabled().catch(() => null);
        if (walkable && m.startEnabled) { await start.click(); await settled(page, AV); const t = await nav(canvas); m.walk = { nav: t.nav, feet: t.feet, ...(await hintAndStrip(page)) }; await hold(page, canvas, "KeyW", 800); m.walk.afterW = (await nav(canvas)).feet; await shot(page, vp, "W2-authored-walking"); await page.keyboard.press("Escape"); await page.waitForTimeout(1200); }
        else { await page.waitForTimeout(500); m.navAfter = (await nav(canvas)).nav; await page.keyboard.press("Escape").catch(() => {}); }
      } catch (e) { m.error = e.message.slice(0, 300); }
      await context.close();
    }
  },
};

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of VIEWPORTS) for (const id of only.split(",")) {
    const out = { viewport: vp.name, scenario: id }; report.runs.push(out);
    try { await S[id](browser, vp, out); } catch (e) { out.error = e.message.slice(0, 500); }
    console.log(vp.name, id, out.error ? "ERROR " + out.error.slice(0, 200) : "ok");
    writeFileSync(join(outDir, "r02-walk.json"), JSON.stringify(report, null, 2) + "\n");
  }
} finally {
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(outDir, "r02-walk.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
