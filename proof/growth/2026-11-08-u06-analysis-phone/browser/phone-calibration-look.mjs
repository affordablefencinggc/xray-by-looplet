// U-06 analysis (2026-11-08): where do the two calibration taps land on a small phone screen? The collecting journey at 320x568 records that both taps land on an icon button (button.flex.h-6) instead of the plan
// and that the Run tool is then never offered. This script stops after "Pick two points" and looks: it takes a capture after the plan has been brought to the middle of the screen (the journey's own focusSheet), lists the
// bounding boxes of the sticky chrome (header, tabs, bottom bar) and of the plan image, and names the element under the plan's two calibration points. Look only: nothing is saved or changed beyond the synthetic drawing
// and its calibration state in this browser context. Usage: node phone-calibration-look.mjs <baseUrl> [width height]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8127/";
const nums = process.argv.filter((arg) => /^\d+$/.test(arg)).map(Number);
const [width, height] = nums.length >= 2 ? nums : [320, 568];
const W = 240, H = 120;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '"><title>Synthetic pointer source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/><line x1="20" y1="100" x2="120" y2="100" stroke="#173b38" stroke-width="2"/><line x1="20" y1="20" x2="220" y2="20" stroke="#173b38" stroke-width="2"/></svg>';
const outDir = join(here, "..", "runs", `calibration-look-${width}x${height}`);
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
const page = await context.newPage();
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
await page.waitForTimeout(2500);
await openSyntheticDrawing(page, "u06-pointer.svg", SVG);
await page.getByRole("button", { name: "Takeoff", exact: true }).first().tap();
await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
await page.waitForTimeout(1500);
const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
await focusSheet();
await page.getByPlaceholder("e.g. 5.4").fill("10");
await page.getByRole("button", { name: "Pick two points", exact: true }).first().tap();
await focusSheet();
const look = await page.evaluate(() => {
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }; };
  const name = (t) => t ? t.tagName.toLowerCase() + (typeof t.className === "string" && t.className ? "." + t.className.trim().split(/\s+/).slice(0, 3).join(".") : "") + ' "' + (t.getAttribute("aria-label") || t.textContent || "").trim().slice(0, 40) + '"' : "nothing";
  const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page');
  const r = img.getBoundingClientRect();
  const at = (fx, fy) => { const x = r.left + fx * r.width, y = r.top + fy * r.height; return { x: Math.round(x), y: Math.round(y), under: name(document.elementFromPoint(Math.min(Math.max(x, 0), innerWidth - 1), Math.min(Math.max(y, 0), innerHeight - 1))) }; };
  const sticky = [];
  for (const el of document.querySelectorAll("header, nav, aside, [class*=bottom], [class*=sticky], [class*=fixed]")) {
    const cs = getComputedStyle(el);
    if (!/(fixed|sticky)/.test(cs.position)) continue;
    const b = box(el); if (b && b.right > b.left && b.bottom > b.top) sticky.push({ el: name(el), position: cs.position, ...b });
  }
  return { viewport: [innerWidth, innerHeight], plan: box(img), firstPoint: at(20 / 240, 100 / 120), secondPoint: at(120 / 240, 100 / 120), sticky: sticky.slice(0, 12), documentScroll: [document.documentElement.scrollLeft, document.documentElement.scrollTop] };
});
const shotPath = join(outDir, "01-plan-brought-to-the-middle.png");
await page.screenshot({ path: shotPath });
writeFileSync(join(outDir, "look.json"), JSON.stringify(look, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? "?" : c)).join(""));
console.log(JSON.stringify(look, null, 1).slice(0, 2500));
await browser.close();
