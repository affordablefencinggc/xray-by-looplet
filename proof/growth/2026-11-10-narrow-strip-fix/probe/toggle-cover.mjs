// Narrow-width follow-up (2026-11-10): which elements cover which points of the closed diagnostics toggle (5x5 grid) on a chosen screen at a chosen size. Look only.
// Usage: node toggle-cover.mjs <baseUrl> --screen=Takeoff --size=390x844
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const screen = argv.find((a) => a.startsWith("--screen="))?.slice(9) ?? "Takeoff";
const [W, H] = (argv.find((a) => a.startsWith("--size="))?.slice(7) ?? "390x844").split("x").map(Number);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
const page = await context.newPage();
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
await page.waitForTimeout(2500);
await openSyntheticDrawing(page, "u05-cover.svg", SVG);
await page.getByRole("button", { name: screen, exact: true }).first().tap(); await page.waitForTimeout(800);
const r = await page.evaluate(() => {
  const t = document.querySelector("button.workspace-diagnostics-toggle"); const b = t.getBoundingClientRect();
  const d = (e) => { const s = getComputedStyle(e); return `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).slice(0, 3).join(".") : ""} [${s.position}, z ${s.zIndex}]`; };
  const box0 = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }; const covers = {}; const boxes = {}; const grid = [];
  for (let j = 0; j < 5; j++) { const row = []; for (let i = 0; i < 5; i++) { const x = b.x + (b.width * (i + 0.5)) / 5, y = b.y + (b.height * (j + 0.5)) / 5; const e = document.elementFromPoint(x, y); const hit = e && (e === t || t.contains(e)); row.push(hit ? "T" : "x"); if (!hit && e) { const k = d(e); (covers[k] ??= []).push([Math.round(x), Math.round(y)]); boxes[k] = box0(e); } } grid.push(row.join("")); }
  const box = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
  return { toggle: box(t), grid, covers, boxes };
});
console.log(`${screen} ${W}x${H}: toggle ${JSON.stringify(r.toggle)} grid (T = the toggle, x = something else):`); console.log(r.grid.join("\n")); console.log(JSON.stringify(r.covers)); console.log("boxes: " + JSON.stringify(r.boxes));
await browser.close();
