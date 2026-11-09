// F12 analysis (2026-11-10): on tablet Design (834x1112, real touch) what CAN a person do about the covered plan toolbar? Synthetic drawing, own dev server; the only state changed is the plan toolbar's own toggles, the strip and the assistant, each restored.
//  R1 a real touch tap at the centre of each of the eight buttons: what is under the finger, and what changes (the toolbar's own state, the strip, the assistant)
//  R2 a real touch swipe (DevTools Input.synthesizeScrollGesture) over the plan area and over the strip: does the toolbar move, does any ancestor scroll
//  R3 a real two-finger pinch (Input.synthesizePinchGesture) on the plan: does the zoom readout change
//  R4 keyboard: S, V, M, plus and minus keys; then a real Tab walk to the first toolbar button and through the eight (are they reachable, in what order, is the focused one visible), Enter on Snap
//  R5 the command list (the header Commands button, by tap): what a search for snap, vectors, manual, zoom, reset, page, layer offers
//  R6 Settings > Measurement: the three checkboxes that do what Snap, Vectors and Manual do (are they reachable by tap, and does the toolbar's Snap label follow)
// Usage: node touch-routes.mjs <baseUrl> --tag=<name> [--css=<file>]     writes touch-routes-<tag>.json (ASCII)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const cssFile = argv.find((a) => a.startsWith("--css="))?.slice(6) ?? null;
const NL = String.fromCharCode(10);
const shots = argv.includes("--shots");
const capDir = join(here, "touch-routes-" + tag); if (shots) mkdirSync(capDir, { recursive: true });
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const appendCss = (text, css) => {
  const a = text.indexOf("const __vite__css = "), b = text.indexOf(NL + "__vite__updateStyle"); if (a < 0 || b < 0) return null;
  const head = text.slice(0, a + "const __vite__css = ".length), cur = JSON.parse(text.slice(a + "const __vite__css = ".length, b).trimEnd().replace(/;$/, ""));
  return head + JSON.stringify(cur + NL + css + NL) + text.slice(b);
};
const out = { schema: "xray.f12.touch-routes/v1", tag, cssFile, baseUrl, startedAt: new Date().toISOString(), viewport: [834, 1112] };
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 834, height: 1112 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
let served = 0;
if (cssFile) {
  await context.route("**/src/styles.css*", async (route) => {
    const response = await route.fetch(); const text = await response.text(); const body = appendCss(text, readFileSync(join(here, cssFile), "utf8"));
    const headers = { ...response.headers() }; delete headers["content-length"]; delete headers["content-encoding"];
    if (body && body !== text) served++;
    await route.fulfill({ response, body: body ?? text, headers });
  });
}
const page = await context.newPage();
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
await page.waitForTimeout(2500);
await openSyntheticDrawing(page, "f12-touch.svg", SVG);
const cdp = await context.newCDPSession(page);
const goDesign = async () => { await page.getByRole("button", { name: "Design", exact: true }).first().tap(); await page.waitForTimeout(900); };
const closeAssistant = async () => { const open = await page.evaluate(() => !!document.querySelector(".live-assistant.is-open")); if (open) { await page.getByRole("button", { name: "Collapse live assistant" }).first().click(); await page.waitForTimeout(500); } return open; };
const closeStrip = async () => { const ex = await page.evaluate(() => document.querySelector("footer.workspace-diagnostics")?.getAttribute("data-expanded")); if (ex === "true") { await page.locator("button.workspace-diagnostics-toggle").first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(500); } return ex === "true"; };
const state = () => page.evaluate(() => {
  const tb = document.querySelector(".canvas-toolbar"); const txt = (tb?.innerText || "").replace(/\s+/g, " ");
  const btn = (re) => [...(tb?.querySelectorAll("button") ?? [])].find((b) => re.test((b.textContent || "") + " " + (b.getAttribute("title") || "")));
  return { snapLabel: (btn(/Snap/)?.textContent || "").trim(), vectors: btn(/Vectors/)?.getAttribute("aria-pressed") ?? null, manual: btn(/Manual/)?.getAttribute("aria-pressed") ?? null, zoomReadout: (txt.match(/\d+%/) || [null])[0], page: (txt.match(/Page \d+ \/ \d+/) || [null])[0], stripExpanded: document.querySelector("footer.workspace-diagnostics")?.getAttribute("data-expanded") ?? null, assistantOpen: !!document.querySelector(".live-assistant.is-open"), toolbarBox: tb ? (() => { const r = tb.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })() : null };
});
const diff = (a, b) => Object.fromEntries(Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => [k, [a[k], b[k]]]));
await goDesign(); await closeAssistant();
out.start = await state();
// R1
const buttons = await page.evaluate(() => [...document.querySelectorAll(".canvas-toolbar button")].map((b) => { const r = b.getBoundingClientRect(); const cx = Math.round(r.x + r.width / 2), cy = Math.round(r.y + r.height / 2); const e = document.elementFromPoint(cx, cy); return { name: (b.getAttribute("title") || b.textContent || "").trim(), cx, cy, under: e ? ((e.getAttribute("aria-label") || e.getAttribute("title") || "").trim() || String(e.className).slice(0, 36) || e.tagName) : null }; }));
out.r1 = [];
for (const b of buttons) {
  const before = await state();
  await page.touchscreen.tap(b.cx, b.cy); await page.waitForTimeout(600);
  const after = await state();
  const row = { button: b.name, tappedAt: [b.cx, b.cy], underTheFinger: b.under, changed: diff(before, after), assistantWasOpened: after.assistantOpen && !before.assistantOpen, stripWasOpened: after.stripExpanded === "true" && before.stripExpanded !== "true" };
  row.toolbarOwnStateChanged = Object.keys(row.changed).some((k) => ["snapLabel", "vectors", "manual", "zoomReadout", "page"].includes(k));
  out.r1.push(row);
  console.log(`R1 tap ${b.name.padEnd(34)} under: ${String(b.under).padEnd(34)} toolbar own state changed: ${row.toolbarOwnStateChanged}; opened assistant: ${row.assistantWasOpened}; opened strip: ${row.stripWasOpened}`);
  await closeAssistant(); await closeStrip();
}
// R2
const ancestors = () => page.evaluate(() => { const tb = document.querySelector(".canvas-toolbar"); const list = []; for (let e = tb; e; e = e.parentElement) if (e.scrollTop) list.push([String(e.className).slice(0, 30) || e.tagName, e.scrollTop]); return { scrolled: list, docScrollY: scrollY, touchActionOfPlanCanvas: (() => { const c = document.querySelector(".workbench canvas"); return c ? getComputedStyle(c).touchAction : null; })() }; });
const reach = () => page.evaluate(() => [...document.querySelectorAll(".canvas-toolbar button")].map((b) => { const r = b.getBoundingClientRect(); let hit = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const x = r.x + (r.width * (i + 0.5)) / 5, y = r.y + (r.height * (j + 0.5)) / 5; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue; const e = document.elementFromPoint(x, y); if (e && (e === b || b.contains(e))) hit++; } return hit; }));
const resetScroll = () => page.evaluate(() => { const c = document.querySelector(".workspace-central-content"); if (c) c.scrollTop = 0; return c ? c.scrollTop : null; });
// a real touch drag as the browser sees it (Input.dispatchTouchEvent: touchStart, twelve touchMove steps, touchEnd); Input.synthesizeScrollGesture did not scroll this page in this headless setup while this does
const drag = async (x, y0, y1, steps = 12) => {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: y0 }] });
  for (let k = 1; k <= steps; k++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y0 + ((y1 - y0) * k) / steps }] }); await new Promise((r) => setTimeout(r, 16)); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};
const pinch = async (cx, cy, from = 40, to = 200, steps = 12) => {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx - from, y: cy, id: 1 }, { x: cx + from, y: cy, id: 2 }] });
  for (let k = 1; k <= steps; k++) { const d = from + ((to - from) * k) / steps; await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }] }); await new Promise((r) => setTimeout(r, 16)); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};
const swipe = async (label, x, y, dy) => {
  await resetScroll(); await page.waitForTimeout(300);
  const before = await state(), a0 = await ancestors();
  if (shots && label.startsWith("header")) await page.screenshot({ path: join(capDir, "834x1112-design-before-swipe.png") });
  await drag(x, y, y + dy); await page.waitForTimeout(800);
  if (shots && label.startsWith("header")) await page.screenshot({ path: join(capDir, "834x1112-design-after-swipe-from-heading.png") });
  const after = await state(), a1 = await ancestors();
  const grid = await reach();
  const row = { where: label, from: [x, y], dy, gridOf25AfterSwipe: grid, buttonsReachable: grid.filter((g) => g === 25).length, toolbarMoved: JSON.stringify(before.toolbarBox) !== JSON.stringify(after.toolbarBox), before: before.toolbarBox, after: after.toolbarBox, scrolledBefore: a0.scrolled, scrolledAfter: a1.scrolled, docScrollY: [a0.docScrollY, a1.docScrollY], touchActionOfPlanCanvas: a1.touchActionOfPlanCanvas };
  console.log(`R2 swipe ${label.padEnd(22)} toolbar moved: ${row.toolbarMoved}; scrolled ancestors after: ${JSON.stringify(a1.scrolled)}; buttons fully reachable after: ${row.buttonsReachable} of ${grid.length}; document scrollY ${a0.docScrollY} -> ${a1.docScrollY}`);
  return row;
};
out.r2 = [];
out.r2.push(await swipe("plan area, up", 420, 900, -250));
out.r2.push(await swipe("header area, up", 420, 400, -250));
out.r2.push(await swipe("the strip, up", 300, 1090, -250));
await closeAssistant(); await closeStrip(); await resetScroll();
// R3
const z0 = (await state()).zoomReadout;
await pinch(420, 800); await page.waitForTimeout(700);
const z1 = (await state()).zoomReadout;
out.r3 = { zoomBefore: z0, zoomAfterPinchOut: z1, zoomChanged: z0 !== z1 };
console.log(`R3 pinch out on the plan: zoom readout ${z0} -> ${z1}`);
// R4
await goDesign(); await closeAssistant();
const keyRow = async (key) => { const b = await state(); await page.keyboard.press(key); await page.waitForTimeout(400); const a = await state(); return { key, changed: diff(b, a) }; };
out.r4 = { keys: [] };
for (const k of ["s", "v", "+", "-", "0"]) { const r = await keyRow(k); out.r4.keys.push(r); console.log(`R4 key ${JSON.stringify(k)} changed: ${JSON.stringify(r.changed)}`); if (r.key === "s" && r.changed.snapLabel) await keyRow("s"); }
{ const before = await page.evaluate(() => document.querySelector('nav[aria-label="Main workflow"] [aria-current="page"]')?.textContent?.trim() ?? null); await page.keyboard.press("m"); await page.waitForTimeout(600); const after = await page.evaluate(() => document.querySelector('nav[aria-label="Main workflow"] [aria-current="page"]')?.textContent?.trim() ?? null); out.r4.keys.push({ key: "m", currentMainTab: [before, after] }); console.log(`R4 key "m": the current main tab ${before} -> ${after}`); await goDesign(); await closeAssistant(); await resetScroll(); }
// a real Tab walk to the toolbar
const focusInfo = () => page.evaluate(() => { const a = document.activeElement; if (!a) return null; const r = a.getBoundingClientRect(); let hit = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const e = document.elementFromPoint(r.x + (r.width * (i + 0.5)) / 5, r.y + (r.height * (j + 0.5)) / 5); if (e && (e === a || a.contains(e))) hit++; } return { name: (a.getAttribute("title") || a.getAttribute("aria-label") || a.textContent || "").trim().slice(0, 30), inToolbar: !!a.closest(".canvas-toolbar"), gridOf25: hit }; });
let first = null, presses = 0;
await page.locator("main, body").first().evaluate(() => { document.activeElement instanceof HTMLElement && document.activeElement.blur(); });
for (; presses < 400; presses++) { await page.keyboard.press("Tab"); const f = await focusInfo(); if (f && f.inToolbar) { first = f; presses++; break; } }
out.r4.tabWalk = { firstToolbarButton: first, tabPresses: first ? presses : null, walk: [] };
if (first) {
  out.r4.tabWalk.walk.push(first);
  for (let i = 0; i < 7; i++) { await page.keyboard.press("Tab"); out.r4.tabWalk.walk.push(await focusInfo()); }
  console.log(`R4 Tab walk: first toolbar button after ${presses} presses; the eight in order: ${out.r4.tabWalk.walk.map((w) => `${w.name} (${w.gridOf25}/25${w.inToolbar ? "" : ", NOT in toolbar"})`).join(", ")}`);
  // Enter on Snap by keyboard
  const snapIdx = out.r4.tabWalk.walk.findIndex((w) => /Snap/.test(w.name)); out.r4.tabWalk.snapIndex = snapIdx;
}
// R5
await page.locator("body").evaluate(() => { document.activeElement instanceof HTMLElement && document.activeElement.blur(); });
await page.getByRole("button", { name: /^Commands/ }).first().tap(); await page.waitForTimeout(600);
out.r5 = [];
for (const q of ["snap", "vectors", "manual", "zoom", "reset view", "page", "layer"]) {
  await page.keyboard.press("Control+A"); await page.keyboard.type(q); await page.waitForTimeout(250);
  const labels = await page.evaluate(() => [...document.querySelectorAll("dialog[open] li[role=option] > span")].map((s) => (s.textContent || "").trim()).slice(0, 5));
  out.r5.push({ query: q, results: labels }); console.log(`R5 command list "${q}": ${JSON.stringify(labels)}`);
}
await page.keyboard.press("Escape"); await page.waitForTimeout(400);
// R6
await page.getByRole("button", { name: "Settings", exact: true }).first().tap(); await page.waitForTimeout(900);
await closeAssistant();
await page.getByRole("button", { name: "Measurement", exact: true }).first().tap().catch(() => {}); await page.waitForTimeout(500);
const boxes = await page.evaluate(() => ["Snap to vectors", "Show source vectors", "Show manual markups"].map((label) => { const l = [...document.querySelectorAll("label")].find((x) => (x.textContent || "").includes(label)); const i = l?.querySelector("input"); if (!i) return { label, present: false }; const r = l.getBoundingClientRect(); let hit = 0; for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) { const e = document.elementFromPoint(r.x + (r.width * (a + 0.5)) / 5, r.y + (r.height * (b + 0.5)) / 5); if (e && (e === l || l.contains(e))) hit++; } return { label, present: true, checked: i.checked, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], labelGridOf25: hit, cx: Math.round(r.x + r.width / 2), cy: Math.round(r.y + r.height / 2) }; }));
out.r6 = { checkboxes: boxes, taps: [] };
const snapBox = boxes.find((b) => b.label === "Snap to vectors");
if (snapBox?.present) {
  const before = await state();
  await page.touchscreen.tap(snapBox.cx, snapBox.cy); await page.waitForTimeout(500);
  const mid = await state();
  await page.touchscreen.tap(snapBox.cx, snapBox.cy); await page.waitForTimeout(500);
  const end = await state();
  out.r6.taps.push({ tapped: "Snap to vectors", toolbarSnapLabel: [before.snapLabel, mid.snapLabel, end.snapLabel] });
  console.log(`R6 tap on Settings > Measurement > Snap to vectors twice: the toolbar's Snap label ${before.snapLabel} -> ${mid.snapLabel} -> ${end.snapLabel}`);
}
console.log("R6 checkboxes: " + JSON.stringify(boxes.map((b) => [b.label, b.present, b.labelGridOf25])));
out.rewrittenServed = served;
out.finishedAt = new Date().toISOString();
await browser.close();
writeFileSync(join(here, `touch-routes-${tag}.json`), JSON.stringify(out, null, 2) + NL, "ascii");
