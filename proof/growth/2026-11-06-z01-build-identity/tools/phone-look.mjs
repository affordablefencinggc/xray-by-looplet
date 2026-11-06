// Look-only phone view (390x844) of Settings > About this build, in its own headless context (the multi-view frame does not boot this app).
// Opens the two screens with the app's own buttons; writes nothing. Prints the About lines it reads.
import { mkdirSync } from "node:fs";
const { chromium } = await import("file:///C:/repos/xray-engine-w-lifecycle/node_modules/playwright/index.mjs");
const [, , url, outDir, tag] = process.argv;
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
const page = await context.newPage(); page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
await page.waitForTimeout(2200);
await page.getByRole("button", { name: "Settings", exact: true }).first().click();
await page.getByRole("button", { name: "About this build", exact: true }).click();
const line = page.locator('[data-testid="about-this-copy"]');
await line.waitFor();
await line.scrollIntoViewIfNeeded();
const full = page.locator('[data-testid="about-this-copy-full"]');
const box = await full.evaluate((el) => { const r = el.getBoundingClientRect(); return { right: Math.round(r.right), viewport: innerWidth, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }; }).catch(() => null);
const sideways = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
console.log(JSON.stringify({ width: 390, thisCopy: (await line.innerText()).trim(), full: (await full.innerText()).trim(), box, pageScrollsSideways: sideways, errors }));
await page.screenshot({ path: `${outDir}/${tag}-phone-390x844.png` });
await browser.close();
