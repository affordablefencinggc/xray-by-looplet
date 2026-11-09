// U-02 analysis (2026-11-10): how the command list LOOKS and what it says, at 1280x800 and 834x1112, in forced colors, and at a phone 390x844 with real touch taps. Look only: nothing is saved, sent or deleted.
//  L1 contrast of what the list shows (option text, the group word, the hint line, the placeholder, the search box's border, the highlighted row's fill and outline), against the surface each sits on (the first opaque background up the tree; no opacity in the list's CSS);
//  L2 the highlighted row in forced colors: pixel cue of the highlighted option against an unhighlighted one (edges and corner, the method of the U-05 forced-cues probe);
//  L3 what key 1 opens (the shortcut list says "Overview"): the screen, its tab state, whether the list can reach it by name;
//  L4 what a focused plan canvas says about its own keys (the text its aria-describedby points at);
//  L5 the phone: the Commands button's size, the list's box, a real tap on a result.
// Usage: node palette-look.mjs <baseUrl> --tag=<name>     writes palette-look-<tag>.json (ASCII) and a few captures under palette-look-<tag>/
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openDrawing } from "./open-drawing.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const capDir = join(here, `palette-look-${tag}`); mkdirSync(capDir, { recursive: true });
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const DIALOG = 'dialog[open][aria-label="Commands"]';
const CONTRAST = ([sel]) => {
  const rgba = (css) => { const c = document.createElement("canvas"); c.width = c.height = 1; const x = c.getContext("2d", { willReadFrequently: true }); x.clearRect(0, 0, 1, 1); x.fillStyle = css; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
  const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const A = lum(a), B = lum(b); return Math.round(((Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05)) * 100) / 100; };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] === 255) return c; } return [255, 255, 255, 255]; };
  const d = document.querySelector(sel); if (!d) return { error: "no dialog" };
  const q = (s) => d.querySelector(s);
  const text = (el, pseudo) => { const cs = getComputedStyle(el, pseudo); return { color: rgba(cs.color), size: cs.fontSize, weight: cs.fontWeight }; };
  const out = {};
  const opt = q("li:not([data-active]) > span"), small = q("li:not([data-active]) > small"), hint = q(".command-palette-hint"), input = q("input[role=combobox]"), active = q("li[data-active=true]");
  const row = (name, el, pseudo) => { const t = text(el, pseudo); const bg = bgOf(el); out[name] = { size: t.size, ratio: ratio(t.color, bg), fg: t.color.slice(0, 3), bg: bg.slice(0, 3) }; };
  if (opt) row("optionText", opt);
  if (small) row("groupWord", small);
  if (hint) row("hintLine", hint);
  if (input) { row("inputText", input); row("placeholder", input, "::placeholder"); const bc = rgba(getComputedStyle(input).borderTopColor); out.inputBorder = { width: getComputedStyle(input).borderTopWidth, ratio: ratio(bc, bgOf(input.parentElement)), colour: bc.slice(0, 3) }; }
  if (active) { const lb = bgOf(active.parentElement); const ab = rgba(getComputedStyle(active).backgroundColor); const oc = rgba(getComputedStyle(active).outlineColor); out.activeRow = { fillVsList: ratio(ab, lb), outlineVsList: ratio(oc, lb), outline: getComputedStyle(active).outlineWidth + " " + getComputedStyle(active).outlineStyle, textOnFill: ratio(text(active.querySelector("span")).color, ab) }; }
  return out;
};
const COMPARE = async ([a64, b64]) => {
  const load = async (b64) => { const blob = await (await fetch("data:image/png;base64," + b64)).blob(); const bmp = await createImageBitmap(blob); const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bmp, 0, 0); return { w: bmp.width, h: bmp.height, x }; };
  const A = await load(a64), B = await load(b64);
  const mean = (img, x0, y0, w, h) => { const d = img.x.getImageData(Math.max(0, x0), Math.max(0, y0), Math.max(1, Math.min(w, img.w - x0)), Math.max(1, Math.min(h, img.h - y0))).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } return [r / n, g / n, b / n]; };
  const diff = (p, q) => Math.round(Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2])));
  const parts = { bottom: (i) => mean(i, 0, i.h - 3, i.w, 3), top: (i) => mean(i, 0, 0, i.w, 3), left: (i) => mean(i, 0, 0, 3, i.h), right: (i) => mean(i, i.w - 3, 0, 3, i.h), corner: (i) => mean(i, 2, 2, 5, 5) };
  const out = {}; for (const [k, f] of Object.entries(parts)) out[k] = diff(f(A), f(B));
  return out;
};
const out = { schema: "xray.u02.analysis-look/v1", tag, baseUrl, startedAt: new Date().toISOString(), results: [] };
const browser = await chromium.launch({ headless: true });
const boot = async (context) => {
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openDrawing(page, "u02-look.svg", SVG);
  return page;
};
const openList = async (page, touch) => { if (touch) await page.getByRole("button", { name: /^Commands/ }).first().tap(); else await page.keyboard.press("Control+k"); await page.waitForTimeout(500); };
for (const vp of [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }]) {
  const R = { viewport: vp.name };
  const log = (t) => console.log(`[${vp.name}] ${t}`);
  // normal colours
  let context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  let page = await boot(context);
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(600);
  await openList(page, false);
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await page.waitForTimeout(200);
  R.contrast = await page.evaluate(CONTRAST, [DIALOG]);
  await page.screenshot({ path: join(capDir, `${vp.name}-list-open.png`) });
  log("L1 contrast " + JSON.stringify(Object.fromEntries(Object.entries(R.contrast).map(([k, v]) => [k, v.ratio ?? v.fillVsList !== undefined ? (v.ratio ?? { fill: v.fillVsList, outline: v.outlineVsList, text: v.textOnFill }) : v]))));
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  // L6 the pointer rests where the list will appear: which row is highlighted at once (before any key)?
  await openList(page, false);
  const centre = await page.evaluate((sel) => { const r = document.querySelectorAll(sel + " li[role=option]")[5].getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; }, DIALOG);
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  await page.mouse.move(centre[0], centre[1]); await page.waitForTimeout(150);
  await openList(page, false);
  R.pointerParked = await page.evaluate((sel) => { const i = document.querySelector(sel + " input[role=combobox]"); const id = i.getAttribute("aria-activedescendant"); const opts = [...document.querySelectorAll(sel + " li[role=option]")]; return { parkedOverRow: 5, highlightedRowAtOnce: opts.findIndex((o) => o.id === id) }; }, DIALOG);
  await page.screenshot({ path: join(capDir, `${vp.name}-pointer-parked.png`) });
  log("L6 pointer parked over row 5, Ctrl+K pressed, nothing else: highlighted row " + R.pointerParked.highlightedRowAtOnce + " (0 would be the first)");
  await page.keyboard.press("Escape"); await page.waitForTimeout(300); await page.mouse.move(2, 2);
  // L3 key 1, and can the list name it?
  await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Drawings", exact: true }).first().focus(); await page.keyboard.press("1"); await page.waitForTimeout(700);
  R.keyOne = await page.evaluate(() => ({ mainCurrent: document.querySelector(".workflow-main-tabs button[aria-current]")?.textContent?.trim() ?? null, subCurrent: document.querySelector(".workflow-context button[aria-current]")?.textContent?.trim() ?? null, headings: [...document.querySelectorAll("h1, h2")].filter((h) => h.getClientRects().length).map((h) => h.textContent.trim().slice(0, 50)).slice(0, 4), contextLabel: document.querySelector(".workflow-context-label")?.textContent?.trim() ?? null }));
  await page.screenshot({ path: join(capDir, `${vp.name}-key-1.png`) });
  await openList(page, false); await page.keyboard.type("overview"); await page.waitForTimeout(250);
  R.overviewInList = await page.evaluate((sel) => document.querySelectorAll(sel + " li[role=option]").length, DIALOG);
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  log(`L3 key 1 -> ${JSON.stringify(R.keyOne)}; the list finds "overview": ${R.overviewInList} results`);
  // L4 the canvas description
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(700);
  R.canvas = await page.evaluate(() => { const c = document.querySelector("canvas[tabindex='0']"); if (!c) return null; const ids = (c.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean); return { label: c.getAttribute("aria-label"), describedBy: ids.map((i) => document.getElementById(i)?.textContent?.trim().slice(0, 240) ?? null) }; });
  log("L4 plan canvas: " + JSON.stringify(R.canvas));
  await context.close();
  // L2 forced colors
  context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, forcedColors: "active", colorScheme: "light" });
  page = await boot(context);
  await page.mouse.move(2, 2); // the pointer is parked off the list: a row under a resting pointer takes the highlight (L6), which a first version of this probe did not know and so compared two unhighlighted rows
  await openList(page, false); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); await page.waitForTimeout(250);
  const a = (await page.locator(DIALOG + " li[data-active=true]").first().screenshot()).toString("base64"), b = (await page.locator(DIALOG + " li:not([data-active=true])").nth(4).screenshot()).toString("base64");
  R.forcedCue = await page.evaluate(COMPARE, [a, b]);
  await page.screenshot({ path: join(capDir, `${vp.name}-list-forced.png`) });
  log("L2 forced colors, highlighted option against another (bottom, top, left, right, corner): " + JSON.stringify(R.forcedCue));
  await context.close();
  out.results.push(R);
}
// L5 the phone
{
  const R = { viewport: "phone-390x844" };
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await boot(context);
  const btn = page.getByRole("button", { name: /^Commands/ }).first();
  R.commandsButton = { box: await btn.boundingBox(), text: ((await btn.textContent()) || "").trim(), kbdVisible: await btn.evaluate((b) => { const k = b.querySelector("kbd"); return !!k && k.getClientRects().length > 0; }) };
  await openList(page, true);
  R.list = await page.evaluate((sel) => { const d = document.querySelector(sel); if (!d) return null; const r = d.getBoundingClientRect(); const ul = d.querySelector("ul"); const u = ul.getBoundingClientRect(); const i = d.querySelector("input").getBoundingClientRect(); return { dialog: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], listHeight: Math.round(u.height), input: [Math.round(i.width), Math.round(i.height)], options: d.querySelectorAll("li[role=option]").length, optionHeight: Math.round(d.querySelector("li").getBoundingClientRect().height), inputFocused: document.activeElement === d.querySelector("input"), viewport: [window.innerWidth, window.innerHeight] }; }, DIALOG);
  await page.screenshot({ path: join(capDir, "phone-390x844-list-open.png") });
  await page.getByRole("option", { name: /^Takeoff: Measure/ }).tap(); await page.waitForTimeout(800);
  R.afterTap = await page.evaluate(() => ({ dialogOpen: !!document.querySelector("dialog[open]"), main: document.querySelector(".workflow-main-tabs button[aria-current]")?.textContent?.trim() ?? null, sub: document.querySelector(".workflow-context button[aria-current]")?.textContent?.trim() ?? null }));
  console.log(`[phone-390x844] L5 Commands button ${JSON.stringify(R.commandsButton)}; list ${JSON.stringify(R.list)}; a real tap on "Takeoff: Measure" -> ${JSON.stringify(R.afterTap)}`);
  out.results.push(R);
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `palette-look-${tag}.json`), asciiJson(out) + "\n", "ascii");
console.log("wrote palette-look-" + tag + ".json");
