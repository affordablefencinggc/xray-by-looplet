// U-06 fixes (2026-11-08), look only: no save, no send, no delete. Two parts, on whatever code the dev server serves.
// Part 1, the header: at each phone width, where do the four header actions (MCP, Commands, Settings, Log in) sit? For each: its box, how much of it is on the screen, which row it is on (rows are told apart by their top edge),
//   whether another element covers its centre, the header's height, the width of the Ctrl+K hint inside Commands and the width the row would need without it.
// Part 2, the plan at 360x740: the cited journey is followed with real taps up to the Run tool, then the element under each of the two points where the run is traced is recorded (a tap on a bar is not a tap on the plan),
//   with the boxes of the bars around the plan, and one capture is taken.
// Usage: node header-and-run-look.mjs <baseUrl> --tag=<name>      writes header-and-run-look-<tag>.json next to this file and captures in ../runs/look-<tag>/
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const packageDir = dirname(here);
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const widths = [[414, 896], [390, 844], [375, 812], [360, 740], [340, 700], [320, 568]];
const out = { schema: "xray.u06-fix.header-and-run-look/v1", tag, baseUrl, startedAt: new Date().toISOString(), header: [], run360: null, captures: [] };
const browser = await chromium.launch({ headless: true });

async function ready(context) {
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2200);
  return page;
}

// Part 1
for (const [width, height] of widths) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ready(context);
  const report = await page.evaluate(() => {
    const header = document.querySelector("header.studio-header");
    const actions = header.querySelector(".studio-header-actions");
    const hr = header.getBoundingClientRect(), ar = actions.getBoundingClientRect();
    const cs = getComputedStyle(actions), hcs = getComputedStyle(header);
    const gap = parseFloat(cs.columnGap) || 0;
    const items = [...actions.children].filter((el) => el.getBoundingClientRect().width > 0).map((el) => {
      const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      return { name: (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height),
        visiblePercent: Math.round(Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) / r.width * 100), coveredBy: top === el || el.contains(top) ? null : (top?.tagName.toLowerCase() + "." + String(top?.className).trim().split(/\s+/).slice(0, 2).join(".")) };
    });
    const kbd = actions.querySelector("kbd"), kr = kbd?.getBoundingClientRect();
    const rows = [...new Set(items.map((i) => i.top))].length;
    const sum = items.reduce((s, i) => s + i.width, 0) + gap * Math.max(0, items.length - 1);
    return { innerWidth, headerHeight: Math.round(hr.height), headerContentWidth: Math.round(hr.width - parseFloat(hcs.paddingLeft) - parseFloat(hcs.paddingRight)), actions: { left: Math.round(ar.left), right: Math.round(ar.right), width: Math.round(ar.width), flexWrap: cs.flexWrap, gap }, rows, items, widthNeeded: Math.round(sum), kbdWidth: kr ? Math.round(kr.width) : 0, kbdDisplay: kbd ? getComputedStyle(kbd).display : null };
  });
  out.header.push({ viewport: width + "x" + height, ...report });
  const relative = `runs/look-${tag}/header-${width}x${height}.png`;
  mkdirSync(dirname(join(packageDir, relative)), { recursive: true });
  await page.screenshot({ path: join(packageDir, relative), clip: { x: 0, y: 0, width, height: Math.min(height, 170) } });
  out.captures.push(relative);
  console.log(`[${width}x${height}] header ${report.headerHeight} px tall, ${report.rows} row(s) of actions; ` + report.items.map((i) => `${i.name} ${i.visiblePercent}%${i.coveredBy ? " COVERED by " + i.coveredBy : ""}`).join(", ") + `; row needs ${report.widthNeeded} px of ${report.headerContentWidth} (hint ${report.kbdWidth} px)`);
  await context.close();
}

// Part 2: 360x740 with real taps up to the Run tool.
{
  const W = 240, H = 120;
  const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '"><title>Synthetic pointer source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/><line x1="20" y1="100" x2="120" y2="100" stroke="#173b38" stroke-width="2"/><line x1="20" y1="20" x2="220" y2="20" stroke="#173b38" stroke-width="2"/></svg>';
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await ready(context);
  const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, W, H]);
  const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
  const tap = async (target) => { await target.scrollIntoViewIfNeeded(); const box = await target.boundingBox(); assert.ok(box, "visible"); await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(500); };
  const click = (name, opts = {}) => tap(page.getByRole("button", { name, ...opts }).first());
  const pointAt = async (pt) => { const p = await toScreen(pt); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(300); };
  await openSyntheticDrawing(page, "u06-pointer.svg", SVG);
  await click("Takeoff", { exact: true });
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await focusSheet();
  await page.getByPlaceholder("e.g. 5.4").fill("10");
  await click("Pick two points", { exact: true });
  await focusSheet();
  await pointAt([20, 100]); await pointAt([120, 100]);
  await click("Lock scale", { exact: true });
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked, null, { timeout: 15_000 });
  await click(/^Run/);
  await focusSheet();
  const state = await page.evaluate(({ points, W, H }) => {
    const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const ir = img.getBoundingClientRect();
    const label = (el) => el ? el.tagName.toLowerCase() + "." + String(el.className).trim().split(/\s+/).slice(0, 2).join(".") + ' "' + (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30) + '"' : null;
    const box = (el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), position: getComputedStyle(el).position }; };
    const bars = [...document.querySelectorAll(".adjustable-top-row, .canvas-toolbar, .studio-header, nav[aria-label='Main workflow'], .studio-pane-nav")].map((el) => ({ el: label(el), ...box(el) }));
    const finish = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Finish trace");
    return {
      innerHeight, plan: { top: Math.round(ir.top), bottom: Math.round(ir.bottom), left: Math.round(ir.left), right: Math.round(ir.right) },
      points: points.map(([x, y]) => { const sx = ir.left + x / W * ir.width, sy = ir.top + y / H * ir.height; return { plan: [x, y], screen: [Math.round(sx), Math.round(sy)], stack: document.elementsFromPoint(sx, sy).slice(0, 4).map(label) }; }),
      finishTrace: finish ? { ...box(finish) } : null, bars,
    };
  }, { points: [[20, 20], [220, 20]], W, H });
  out.run360 = state;
  const relative = `runs/look-${tag}/run-state-360x740.png`;
  mkdirSync(dirname(join(packageDir, relative)), { recursive: true });
  await page.screenshot({ path: join(packageDir, relative) });
  out.captures.push(relative);
  console.log("[360x740 before the run taps] plan top " + state.plan.top + " bottom " + state.plan.bottom + " of " + state.innerHeight + "; the two tap points are on: " + state.points.map((p) => "(" + p.screen + ") " + p.stack[0]).join(" || "));
  // Part 3: what a person would do when the top of the plan lies under the sticky tool palette: scroll the page until the plan's top edge is just below the palette, then trace the same run.
  const moved = await page.evaluate(() => {
    const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page');
    const palette = [...document.querySelectorAll(".adjustable-top-row")].find((el) => getComputedStyle(el).position === "sticky" && /^Run/.test((el.textContent || "").trim()));
    let scroller = img.parentElement;
    while (scroller && !(/(auto|scroll)/.test(getComputedStyle(scroller).overflowY) && scroller.scrollHeight > scroller.clientHeight + 1)) scroller = scroller.parentElement;
    if (!palette || !scroller) return { found: false, palette: Boolean(palette), scroller: Boolean(scroller) };
    const before = scroller.scrollTop, planTop = img.getBoundingClientRect().top, paletteBottom = palette.getBoundingClientRect().bottom;
    scroller.scrollTop = Math.max(0, before - Math.max(0, paletteBottom + 12 - planTop));
    return { found: true, scroller: scroller.tagName.toLowerCase() + "." + String(scroller.className).trim().split(/\s+/).slice(0, 2).join("."), scrollTopBefore: Math.round(before), scrollTopAfter: Math.round(scroller.scrollTop), planTopBefore: Math.round(planTop), planTopAfter: Math.round(img.getBoundingClientRect().top), paletteBottom: Math.round(paletteBottom) };
  });
  await page.waitForTimeout(400);
  const rel2 = `runs/look-${tag}/run-state-360x740-scrolled-clear-of-the-palette.png`;
  await page.screenshot({ path: join(packageDir, rel2) });
  out.captures.push(rel2);
  const afterScroll = await page.evaluate(({ points, W, H }) => {
    const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const ir = img.getBoundingClientRect();
    const label = (el) => el ? el.tagName.toLowerCase() + "." + String(el.className).trim().split(/\s+/).slice(0, 2).join(".") + ' "' + (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30) + '"' : null;
    return points.map(([x, y]) => { const sx = ir.left + x / W * ir.width, sy = ir.top + y / H * ir.height; return { plan: [x, y], screen: [Math.round(sx), Math.round(sy)], top: label(document.elementFromPoint(sx, sy)) }; });
  }, { points: [[20, 20], [220, 20]], W, H });
  await pointAt([20, 20]); await pointAt([220, 20]);
  await click("Finish trace", { exact: true });
  await page.waitForTimeout(800);
  const runs = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.map((r) => r.lengthM));
  out.run360.afterScroll = { moved, points: afterScroll, runsAfterTheTaps: runs };
  console.log("[360x740 after scrolling the plan clear of the palette] " + JSON.stringify(moved) + "; tap points on: " + afterScroll.map((p) => "(" + p.screen + ") " + p.top).join(" || ") + "; runs traced: " + JSON.stringify(runs));
  await context.close();
}
// Part 4: is "Log in" reachable by a real tap at 360x740? A fresh page: the element at the centre of the button is the button, one real touch tap on it, and what opens is recorded (it opens Settings at the Account section;
// nothing is typed or saved), then Escape closes it.
{
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ready(context);
  const before = await page.evaluate(() => {
    const button = [...document.querySelectorAll("header button")].find((b) => /log in/i.test(b.textContent || ""));
    if (!button) return { found: false };
    const b = button.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2, top = document.elementFromPoint(cx, cy);
    return { found: true, centre: [Math.round(cx), Math.round(cy)], box: [Math.round(b.left), Math.round(b.right), Math.round(b.top), Math.round(b.bottom)], visiblePercent: Math.round(Math.max(0, Math.min(b.right, innerWidth) - Math.max(b.left, 0)) / b.width * 100), centreIsTheButton: top === button || button.contains(top), settingsOpen: document.querySelector(".workbench")?.getAttribute("data-settings-open") ?? null };
  });
  let after = null;
  if (before.found) {
    await page.touchscreen.tap(before.centre[0], before.centre[1]);
    await page.waitForTimeout(900);
    after = await page.evaluate(() => ({ settingsOpen: document.querySelector(".workbench")?.getAttribute("data-settings-open") ?? null, panel: (document.querySelector(".workspace-settings")?.innerText || "").trim().replace(/\s+/g, " ").slice(0, 120) }));
    const relative = `runs/look-${tag}/log-in-tapped-360x740.png`;
    mkdirSync(dirname(join(packageDir, relative)), { recursive: true });
    await page.screenshot({ path: join(packageDir, relative) });
    out.captures.push(relative);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
  }
  out.logInTap360 = { before, after };
  console.log("[360x740 Log in tap] " + JSON.stringify(before) + " -> after the tap: " + JSON.stringify(after));
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `header-and-run-look-${tag}.json`), asciiJson(out) + String.fromCharCode(10));
