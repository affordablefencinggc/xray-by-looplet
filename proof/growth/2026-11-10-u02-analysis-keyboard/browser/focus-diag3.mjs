// U-02 analysis (2026-11-10), diagnostic 3: why does focus not return to the opener when the command list closes? Every HTMLElement.focus() call and every dialog showModal()/close() around one Ctrl+K and Esc is logged (what it was called on, and what had focus at that moment), by wrapping the prototypes in the page (look only; no file is touched).
// Usage: node focus-diag3.mjs <baseUrl>
import { chromium } from "playwright";
import { openDrawing } from "./open-drawing.mjs";
const baseUrl = process.argv.slice(2).find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
const page = await context.newPage();
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
await page.waitForTimeout(2500);
await openDrawing(page, "u02-diag3.svg", SVG);
await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(600);
await page.evaluate(() => {
  window.__log = [];
  const d = (e) => (e ? `${e.tagName.toLowerCase()}${e === document.body ? "(BODY)" : ""} "${(e.getAttribute?.("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 22)}"` : "null");
  const f = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (...a) { window.__log.push(`focus() on ${d(this)} (connected ${this.isConnected}, in an open dialog ${!!this.closest("dialog[open]")}), active before: ${d(document.activeElement)}`); return f.apply(this, a); };
  const sm = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function () { window.__log.push(`showModal() on "${this.getAttribute("aria-label")}", active before: ${d(document.activeElement)}`); const r = sm.apply(this); window.__log.push(`  ...after showModal active: ${d(document.activeElement)}`); return r; };
  const cl = HTMLDialogElement.prototype.close;
  HTMLDialogElement.prototype.close = function () { window.__log.push(`close() on "${this.getAttribute("aria-label")}" (connected ${this.isConnected}), active before: ${d(document.activeElement)}`); return cl.apply(this); };
  window.__d = d;
});
await page.getByRole("button", { name: "Takeoff", exact: true }).first().focus();
await page.evaluate(() => window.__log.push("---- Ctrl+K pressed with " + window.__d(document.activeElement)));
await page.keyboard.press("Control+k"); await page.waitForTimeout(500);
await page.evaluate(() => window.__log.push("---- Escape pressed with " + window.__d(document.activeElement)));
await page.keyboard.press("Escape"); await page.waitForTimeout(600);
await page.evaluate(() => window.__log.push("---- end: active " + window.__d(document.activeElement)));
for (const l of await page.evaluate(() => window.__log)) console.log(l);
await browser.close();
