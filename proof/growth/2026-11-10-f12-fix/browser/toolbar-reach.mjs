// F12 fix (2026-11-10): the plan canvas toolbar on Design (div.canvas-toolbar in IsoCanvas.tsx) per window size: its geometry, a 5 x 5 grid of points over each of the eight buttons (how many hit the button itself; gridInViewport counts the points inside the window),
// the elements at each button's centre, the plan preview's height, and with --taps real taps (touch where the window is a touch window, a mouse click on desktop) on Zoom in and Snap with their read-back. Look only apart from those taps: the drawing is a synthetic SVG; the taps are undone.
// Controlled states from ONE server and ONE session by route override (no file of src/ is touched; every rewrite is counted per context and a run asked for a state refuses to call itself that state if nothing was rewritten):
//   --cut-sheet   the planToolbarReach.css rule cut out of the served styles.css (the tip's behaviour, the state before the fix, same drawing, same server)
//   --css=<file>  the text of that file appended to the served styles.css (the deliberate breaks: with --cut-sheet, a variant of the rule)
// --calibrate locks a 4 m scale first, with the pointer (the drawing is then calibrated and the two banners above the plan are gone).
// Usage: node toolbar-reach.mjs <baseUrl> --tag=<name> [--cut-sheet] [--css=<file>] [--calibrate] [--taps] [--sizes=834x1112,1280x800] [--shots]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const cutSheet = argv.includes("--cut-sheet");
const cssFile = argv.find((a) => a.startsWith("--css="))?.slice(6) ?? null;
const sweepScreens = argv.includes("--screens");
const taps = argv.includes("--taps");
const shots = argv.includes("--shots");
const calibrateFirst = argv.includes("--calibrate");
const sizesArg = argv.find((a) => a.startsWith("--sizes="))?.slice(8);
const SIZES = (sizesArg ?? "390x844,600x900,744x1133,760x1000,761x1000,768x1024,780x900,800x800,800x850,800x1280,810x1080,820x1180,834x1112,834x1150,834x1155,834x1156,834x1194,912x1368,940x1100,941x1100,1024x768,1024x1366,1112x834,1180x820,1280x800,1440x900").split(",").map((s) => s.split("x").map(Number));
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const SCREENS = [
  { name: "Drawings", path: ["Drawings"] }, { name: "Takeoff", path: ["Takeoff"] }, { name: "Design", path: ["Design"] },
  { name: "Design > Architectural workspace", path: ["Design", "Architectural workspace"] }, { name: "Visualise", path: ["Visualise"] },
  { name: "Estimate", path: ["Estimate"] }, { name: "Checks", path: ["Checks"] }, { name: "Settings", path: ["Settings"] },
];
const capDir = join(here, `toolbar-reach-${tag}`);
if (shots) mkdirSync(capDir, { recursive: true });
const NL = String.fromCharCode(10);
// the sheet's media block as it sits in the served (JSON-escaped, reformatted by the build) styles.css text: the line breaks are a backslash followed by n
const BS = String.fromCharCode(92);
const SHEET_START = "@media (orientation: portrait) and (min-width: 761px) and (max-height: 1155px) {";
const SHEET_END = BS + "n  }" + BS + "n}";
const cutSheetRule = (text) => { const i = text.indexOf(SHEET_START); if (i < 0) return null; const j = text.indexOf(SHEET_END, i); if (j < 0) return null; return text.slice(0, i) + text.slice(j + SHEET_END.length); };
const appendCss = (text, css) => {
  // a Vite dev module for a style sheet is: const __vite__css = "<json string>" followed by a line starting __vite__updateStyle
  const a = text.indexOf("const __vite__css = "), b = text.indexOf(NL + "__vite__updateStyle");
  if (a < 0 || b < 0) return null;
  const head = text.slice(0, a + "const __vite__css = ".length), cur = JSON.parse(text.slice(a + "const __vite__css = ".length, b).trimEnd().replace(/;$/, ""));
  return head + JSON.stringify(cur + NL + css + NL) + text.slice(b);
};
const rewrite = (text) => {
  let t = text;
  if (cutSheet) { const t1 = cutSheetRule(t); if (!t1) return null; t = t1; }
  if (cssFile) { const t2 = appendCss(t, readFileSync(join(here, cssFile), "utf8")); if (!t2) return null; t = t2; }
  return t;
};
const measure = (page) => page.evaluate(() => {
  const label = (e) => e ? ((e.getAttribute("aria-label") || e.getAttribute("title") || "").trim() || String(e.className).slice(0, 34) || e.tagName) : null;
  const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
  const vw = innerWidth, vh = innerHeight;
  const strip = document.querySelector("footer.workspace-diagnostics"), launcher = document.querySelector(".live-assistant-launcher"), light = document.querySelector(".assistant-status-light");
  const out = { pane: document.querySelector(".workspace-rails")?.getAttribute("data-pane") ?? null, viewport: [vw, vh], strip: strip ? { box: rect(strip), position: getComputedStyle(strip).position, zIndex: getComputedStyle(strip).zIndex, expanded: strip.getAttribute("data-expanded") } : null, launcher: launcher ? { box: rect(launcher), z: getComputedStyle(launcher).zIndex } : null, light: rect(light), toolbars: [] };
  for (const tb of document.querySelectorAll(".canvas-toolbar")) {
    if (!tb.getClientRects().length) continue;
    const cs = getComputedStyle(tb), op = tb.offsetParent;
    const entry = { box: rect(tb), position: cs.position, bottomCss: cs.bottom, zIndex: cs.zIndex, positionedParent: op ? { cls: String(op.className).slice(0, 60), box: rect(op) } : null, buttons: [], scrollAncestors: [], chain: [] };
    for (let e = tb.parentElement; e && e !== document.documentElement; e = e.parentElement) {
      const c = getComputedStyle(e);
      entry.chain.push({ cls: (String(e.className).slice(0, 44) || e.tagName), box: rect(e), overflowY: c.overflowY, scrollable: e.scrollHeight > e.clientHeight + 1 && c.overflowY !== "visible" && c.overflowY !== "hidden" });
      if (e.scrollHeight > e.clientHeight + 1 && ["auto", "scroll"].includes(c.overflowY)) entry.scrollAncestors.push({ cls: String(e.className).slice(0, 44), scrollHeight: e.scrollHeight, clientHeight: e.clientHeight });
    }
    for (const b of tb.querySelectorAll("button")) {
      const r = b.getBoundingClientRect();
      let hit = 0, inView = 0;
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        const x = r.x + (r.width * (i + 0.5)) / 5, y = r.y + (r.height * (j + 0.5)) / 5;
        if (x < 0 || y < 0 || x >= vw || y >= vh) continue;
        inView++;
        const e = document.elementFromPoint(x, y); if (e && (e === b || b.contains(e))) hit++;
      }
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const stack = cx >= 0 && cy >= 0 && cx < vw && cy < vh ? document.elementsFromPoint(cx, cy).slice(0, 4).map(label) : [];
      entry.buttons.push({ name: label(b) || (b.textContent || "").trim(), box: rect(b), gridOf25: hit, gridInViewport: inView, centreStack: stack, pressed: b.getAttribute("aria-pressed") });
    }
    out.toolbars.push(entry);
  }
  return out;
});
const out = { schema: "xray.f12.fix-toolbar-reach/v1", tag, cutSheet, cssFile, baseUrl, startedAt: new Date().toISOString(), rewritten: {}, runs: [] };
const browser = await chromium.launch({ headless: true });
for (const [W, H] of SIZES) {
  const touch = W <= 1180;
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  let served = 0;
  if (cutSheet || cssFile) {
    await context.route("**/src/styles.css*", async (route) => {
      const response = await route.fetch(); const text = await response.text(); const body = rewrite(text);
      const headers = { ...response.headers() }; delete headers["content-length"]; delete headers["content-encoding"];
      if (body && body !== text) served++;
      await route.fulfill({ response, body: body ?? text, headers });
    });
  }
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openSyntheticDrawing(page, "f12-toolbar.svg", SVG);
  let calibration = null;
  if (calibrateFirst) {
    // calibrate with the pointer, the way the editor journeys do: Takeoff, the known distance, Pick two points, two points on the plan, the scale evidence, Lock scale
    const tap = async (loc) => { if (touch) await loc.tap(); else await loc.click(); await page.waitForTimeout(500); };
    await tap(page.getByRole("button", { name: "Takeoff", exact: true }).first()); await page.waitForTimeout(600);
    await page.getByLabel(/Known distance/).first().fill("4");
    await tap(page.getByRole("button", { name: "Pick two points", exact: true }).first());
    await page.locator("canvas").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
    const cb = await page.locator("canvas").first().boundingBox();
    const vis = { x: Math.max(cb.x, 0), y: Math.max(cb.y, 0), w: Math.min(cb.width, (W - Math.max(cb.x, 0))), h: Math.min(cb.height, 400) };
    for (const fx of [0.15, 0.85]) { const px = vis.x + vis.w * fx, py = vis.y + Math.min(vis.h * 0.5, 300); if (touch) await page.touchscreen.tap(px, py); else await page.mouse.click(px, py); await page.waitForTimeout(600); }
    const radio = page.locator('input[type="radio"]').first(); if (await radio.count()) await radio.check({ force: true });
    await tap(page.getByRole("button", { name: "Lock scale", exact: true }).first());
    calibration = await page.evaluate(() => ({ lockScaleStillOffered: [...document.querySelectorAll("button")].some((b) => (b.textContent || "").trim() === "Lock scale"), locked: document.body.innerText.includes("locked") }));
  }
  const screens = sweepScreens ? SCREENS : [SCREENS[2]];
  for (const s of screens) {
    for (const label of s.path) { const b = page.getByRole("button", { name: label, exact: true }).first(); if (touch) await b.tap(); else await b.click(); await page.waitForTimeout(800); }
    const open = await page.evaluate(() => !!document.querySelector(".live-assistant.is-open"));
    if (open) { await page.getByRole("button", { name: "Collapse live assistant" }).first().click(); await page.waitForTimeout(500); }
    const m = await measure(page);
    let tapResult = null;
    if (taps && m.toolbars[0]) {
      const read = () => page.evaluate(() => { const tb = document.querySelector(".canvas-toolbar"); const txt = (tb?.innerText || "").replace(/\s+/g, " "); const snap = [...(tb?.querySelectorAll("button") ?? [])].find((x) => /Snap/.test(x.textContent || "")); return { zoom: (txt.match(/\d+%/) || [null])[0], snap: (snap?.textContent || "").trim(), assistantOpen: !!document.querySelector(".live-assistant.is-open"), stripExpanded: document.querySelector("footer.workspace-diagnostics")?.getAttribute("data-expanded") ?? null }; });
      const centre = (name) => { const b = m.toolbars[0].buttons.find((x) => x.name.startsWith(name)); return b ? [b.box[0] + b.box[2] / 2, b.box[1] + b.box[3] / 2] : null; };
      const press = async ([x, y]) => { if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await page.waitForTimeout(500); };
      const cleanUp = async () => { if ((await read()).assistantOpen) { await page.getByRole("button", { name: "Collapse live assistant" }).first().click(); await page.waitForTimeout(400); } const st = await read(); if (st.stripExpanded === "true") { await page.locator("button.workspace-diagnostics-toggle").first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(400); } };
      tapResult = { kind: touch ? "touch tap" : "mouse click" };
      const zi = centre("Zoom In"), sn = centre("Toggle Vector Snapping");
      const r0 = await read();
      if (zi) { await press(zi); const r1 = await read(); tapResult.zoomIn = { before: r0.zoom, after: r1.zoom, worked: r1.zoom !== r0.zoom, openedAssistant: r1.assistantOpen && !r0.assistantOpen, openedStrip: r1.stripExpanded === "true" && r0.stripExpanded !== "true" }; await cleanUp(); const zo = centre("Zoom Out"); if (zo && tapResult.zoomIn.worked) await press(zo); }
      const r2 = await read();
      if (sn) { await press(sn); const r3 = await read(); tapResult.snap = { before: r2.snap, after: r3.snap, worked: r3.snap !== r2.snap, openedAssistant: r3.assistantOpen && !r2.assistantOpen, openedStrip: r3.stripExpanded === "true" && r2.stripExpanded !== "true" }; await cleanUp(); if (tapResult.snap.worked) await press(sn); }
      tapResult.restored = (await read()).snap === r2.snap;
    }
    const banners = await page.evaluate(() => ({ calibrateBanner: document.body.innerText.includes("Calibrate this source before drawing"), sketchingPaused: document.body.innerText.includes("Sketching paused") }));
    const run = { size: `${W}x${H}`, touch, screen: s.name, calibrated: calibrateFirst, calibration, tapResult, ...banners, ...m };
    if (shots) { const file = `${W}x${H}-${s.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`; await page.screenshot({ path: join(capDir, file) }); run.capture = file; }
    out.runs.push(run);
    const tbs = m.toolbars.map((t) => { const g = t.buttons.map((b) => b.gridOf25); return `${t.buttons.length} buttons, grid ${g.join("/")}`; });
    console.log(`${(W + "x" + H).padEnd(9)} ${s.name.padEnd(32)} strip ${m.strip ? m.strip.position + " " + JSON.stringify(m.strip.box) : "none"}; ${m.toolbars.length ? m.toolbars.map((t) => "toolbar " + JSON.stringify(t.box) + " bottom " + t.bottomCss + " in " + (t.positionedParent ? JSON.stringify(t.positionedParent.box) : "?") + "; " + t.buttons.map((b) => b.gridOf25).join("/")).join(" | ") : "no toolbar"}`);
  }
  out.rewritten[`${W}x${H}`] = served;
  if ((cutSheet || cssFile) && served === 0) { out.refused = `the styles.css rewrite was not served at ${W}x${H}; this run is not the state it was asked for`; console.log("REFUSED: " + out.refused); }
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `toolbar-reach-${tag}.json`), JSON.stringify(out, null, 2) + NL, "ascii");
console.log("rewritten per size: " + JSON.stringify(out.rewritten));
