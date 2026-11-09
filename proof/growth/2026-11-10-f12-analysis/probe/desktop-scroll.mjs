// F12 analysis (2026-11-10): at 1280x800 the plan toolbar lies below the visible part of the scrolling column on Design and Takeoff (toolbar-reach.mjs: y 837 to 963 of 800). Can a person with a mouse reach it, and is there a cue that there is more below?
// Per screen: the scroller's size, its scrollbar (width and the CSS scrollbar-width), the toolbar's position at rest, then a real mouse wheel over a non-canvas part of the column (does it scroll, is the toolbar then fully reachable), and a real wheel over the plan canvas
// (does it scroll the column or zoom the plan). Calibrated or not (--calibrate), as toolbar-reach.mjs. Look only: nothing is saved; the drawing is a synthetic SVG.
// Usage: node desktop-scroll.mjs <baseUrl> --tag=<name> [--calibrate] [--shots]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const calibrateFirst = argv.includes("--calibrate");
const shots = argv.includes("--shots");
const capDir = join(here, `desktop-scroll-${tag}`); if (shots) mkdirSync(capDir, { recursive: true });
const NL = String.fromCharCode(10);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await context.newPage();
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
await page.waitForTimeout(2500);
await openSyntheticDrawing(page, "f12-desktop-scroll.svg", SVG);
if (calibrateFirst) {
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(600);
  await page.getByLabel(/Known distance/).first().fill("4");
  await page.getByRole("button", { name: "Pick two points", exact: true }).first().click(); await page.waitForTimeout(500);
  await page.locator("canvas").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  const cb = await page.locator("canvas").first().boundingBox();
  for (const fx of [0.15, 0.85]) { await page.mouse.click(cb.x + cb.width * fx, cb.y + Math.min(cb.height * 0.5, 300)); await page.waitForTimeout(600); }
  const radio = page.locator('input[type="radio"]').first(); if (await radio.count()) await radio.check({ force: true });
  await page.getByRole("button", { name: "Lock scale", exact: true }).first().click(); await page.waitForTimeout(600);
}
const info = () => page.evaluate(() => {
  const c = document.querySelector(".workspace-central-content"), tb = document.querySelector(".canvas-toolbar"), cs = c ? getComputedStyle(c) : null;
  const grid = [...(tb?.querySelectorAll("button") ?? [])].map((b) => { const r = b.getBoundingClientRect(); let hit = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const x = r.x + (r.width * (i + 0.5)) / 5, y = r.y + (r.height * (j + 0.5)) / 5; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue; const e = document.elementFromPoint(x, y); if (e && (e === b || b.contains(e))) hit++; } return hit; });
  const t = tb?.innerText.replace(/\s+/g, " ") ?? "";
  const r = tb ? tb.getBoundingClientRect() : null;
  return { scroller: c ? { scrollTop: c.scrollTop, scrollHeight: c.scrollHeight, clientHeight: c.clientHeight, overflowY: cs.overflowY, cssScrollbarWidth: cs.scrollbarWidth, scrollbarPx: c.offsetWidth - c.clientWidth } : null, toolbarBox: r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null, gridOf25: grid, reachable: grid.filter((g) => g === 25).length, zoomReadout: (t.match(/\d+%/) || [null])[0] };
});
const out = { schema: "xray.f12.desktop-scroll/v1", tag, calibrated: calibrateFirst, baseUrl, startedAt: new Date().toISOString(), screens: [] };
for (const name of ["Design", "Takeoff"]) {
  await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(900);
  await page.evaluate(() => { const c = document.querySelector(".workspace-central-content"); if (c) c.scrollTop = 0; });
  await page.waitForTimeout(300);
  const row = { screen: name, atRest: await info() };
  if (shots) await page.screenshot({ path: join(capDir, `${name.toLowerCase()}-at-rest.png`) });
  // a wheel over the heading part of the column (not the plan)
  await page.mouse.move(640, 300); await page.mouse.wheel(0, 400); await page.waitForTimeout(600);
  row.afterWheelOverHeading = await info();
  if (shots) await page.screenshot({ path: join(capDir, `${name.toLowerCase()}-after-wheel-heading.png`) });
  await page.evaluate(() => { const c = document.querySelector(".workspace-central-content"); if (c) c.scrollTop = 0; });
  await page.waitForTimeout(300);
  // a wheel over the plan canvas
  const cv = await page.evaluate(() => { const c = document.querySelector(".workbench canvas"); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const px = Math.round(cv.x + cv.w / 2), py = Math.round(Math.min(cv.y + cv.h / 2, 700));
  await page.mouse.move(px, py); await page.mouse.wheel(0, 400); await page.waitForTimeout(600);
  row.afterWheelOverPlan = await info(); row.wheelOverPlanAt = [px, py];
  out.screens.push(row);
  console.log(`${calibrateFirst ? "calibrated" : "uncalibrated"} ${name.padEnd(8)} at rest: toolbar ${JSON.stringify(row.atRest.toolbarBox)} reachable ${row.atRest.reachable} of ${row.atRest.gridOf25.length}; scroller ${row.atRest.scroller.scrollHeight}/${row.atRest.scroller.clientHeight}, scrollbar ${row.atRest.scroller.scrollbarPx}px (css ${row.atRest.scroller.cssScrollbarWidth}); wheel over heading: scrollTop ${row.afterWheelOverHeading.scroller.scrollTop}, reachable ${row.afterWheelOverHeading.reachable}; wheel over the plan: scrollTop ${row.afterWheelOverPlan.scroller.scrollTop}, zoom ${row.atRest.zoomReadout} -> ${row.afterWheelOverPlan.zoomReadout}`);
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `desktop-scroll-${tag}.json`), JSON.stringify(out, null, 2) + NL, "ascii");
