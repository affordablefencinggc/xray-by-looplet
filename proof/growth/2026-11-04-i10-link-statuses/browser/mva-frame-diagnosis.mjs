// Why the unchanged baseline harness fails at its multi-view-audit step on this dev server: the device frame loads a second copy of the app
// and that copy does not start ($_TSR is not defined). Look-only: the page is opened, the overlay is injected, nothing is clicked or saved.
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8125/";
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
page.on("pageerror", (e) => console.log("pageerror:", e.message.slice(0, 300)));
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
await page.waitForTimeout(2000);
const src = readFileSync("C:/Users/danie/.codex/skills/multi-view-audit/inject.js", "utf8");
console.log("inject:", await page.evaluate((s) => (0, eval)(s), src));
await page.evaluate(() => window.__mva.moveTo(920, 14));
await page.waitForTimeout(8000);
for (const [i, f] of page.frames().entries()) {
  console.log("frame", i, f.url(), JSON.stringify(await f.evaluate(() => ({ hydrationStatus: document.querySelector("[data-hydration-status]")?.getAttribute("data-hydration-status") ?? null, bodyTextLength: document.body.innerText.length, title: document.title })).catch((e) => "ERR " + e.message.slice(0, 80))));
}
await browser.close();
