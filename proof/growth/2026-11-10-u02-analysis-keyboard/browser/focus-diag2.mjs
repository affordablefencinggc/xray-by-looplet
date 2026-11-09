// U-02 analysis (2026-11-10), diagnostic 2 for the focus loss found by focus-diag.mjs: is the dialog's own focus restore broken, or is the opener element replaced by a Studio re-render while the list is open?
// A button added to the page OUTSIDE the app's React root (it can never be re-rendered) is focused, Ctrl+K and Esc are pressed, and focus is read; the same is done for the Takeoff tab, whose DOM node is also checked with isConnected. Look only (the injected button is removed again).
// Usage: node focus-diag2.mjs <baseUrl>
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
await openDrawing(page, "u02-diag2.svg", SVG);
const act = () => page.evaluate(() => { const e = document.activeElement; return e ? `${e.tagName.toLowerCase()}${e === document.body ? "(BODY)" : ""}${e.id ? "#" + e.id : ""} "${(e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24)}"` : "none"; });
console.log("--- 1: a button outside the React root");
await page.evaluate(() => { const b = document.createElement("button"); b.id = "probe-outside-root"; b.textContent = "probe"; document.body.appendChild(b); b.focus(); });
console.log("before: " + await act());
await page.keyboard.press("Control+k"); await page.waitForTimeout(400);
console.log("open  : " + await act());
await page.keyboard.press("Escape"); await page.waitForTimeout(500);
console.log("after Esc: " + await act());
await page.evaluate(() => document.getElementById("probe-outside-root")?.remove());
console.log("--- 2: the Takeoff tab: is the node replaced while the list is open?");
await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(600);
await page.evaluate(() => { window.__tab = [...document.querySelectorAll(".workflow-main-tabs button")].find((b) => b.textContent.trim() === "Takeoff"); window.__tab.focus(); });
console.log("before: " + await act() + " | node connected: " + await page.evaluate(() => window.__tab.isConnected));
await page.keyboard.press("Control+k"); await page.waitForTimeout(400);
console.log("open  : node connected: " + await page.evaluate(() => window.__tab.isConnected));
await page.keyboard.press("Escape"); await page.waitForTimeout(500);
console.log("after Esc: " + await act() + " | the SAME node still connected: " + await page.evaluate(() => window.__tab.isConnected) + " | a Takeoff tab exists: " + await page.evaluate(() => [...document.querySelectorAll(".workflow-main-tabs button")].some((b) => b.textContent.trim() === "Takeoff")));
await browser.close();
