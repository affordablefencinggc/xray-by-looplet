// U-05 fix F1 (2026-11-10), diagnostic for the reach probe: when the Live assistant is open, which controls does it have, which of them are visible, and which one closes it? Look only: the assistant is opened and closed again; nothing is typed, saved or sent.
// Usage: node assistant-close-diag.mjs <baseUrl>
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
const baseUrl = process.argv.slice(2).find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
const page = await context.newPage();
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
await page.waitForTimeout(2500);
await openSyntheticDrawing(page, "u05-diag.svg", SVG);
const list = () => page.evaluate(() => [...document.querySelectorAll(".live-assistant button, .live-assistant [role=button]")].map((b) => { const r = b.getBoundingClientRect(); return { cls: String(b.className).slice(0, 40), label: (b.getAttribute("aria-label") || b.textContent || "").trim().replace(/\s+/g, " ").slice(0, 36), expanded: b.getAttribute("aria-expanded"), visible: b.getClientRects().length > 0 && r.width > 0 && r.height > 0, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] }; }));
console.log("closed:", JSON.stringify(await list()));
console.log("wrapper closed:", await page.evaluate(() => document.querySelector(".live-assistant")?.className));
await page.locator("button.live-assistant-launcher").first().click(); await page.waitForTimeout(800);
console.log("wrapper open:", await page.evaluate(() => document.querySelector(".live-assistant")?.className));
console.log("open:", JSON.stringify(await list()));
console.log("launchers in the page:", await page.evaluate(() => [...document.querySelectorAll("button.live-assistant-launcher")].map((b) => { const r = b.getBoundingClientRect(); return { box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], visible: b.getClientRects().length > 0, expanded: b.getAttribute("aria-expanded") }; })));
await page.screenshot({ path: "assistant-open-diag.png" });
await browser.close();
