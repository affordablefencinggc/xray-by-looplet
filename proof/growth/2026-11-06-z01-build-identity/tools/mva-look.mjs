// Look-only multi-view audit (the user's global rule): the multi-view-audit skill's inject.js run in a headless page on the dev server,
// phone then tablet device frame, with a screenshot of the whole window each time. Nothing is clicked in the app.
import { readFileSync, mkdirSync } from "node:fs";
const { chromium } = await import("file:///C:/repos/xray-engine-w-lifecycle/node_modules/playwright/index.mjs");
const [, , url, outDir, tag] = process.argv;
mkdirSync(outDir, { recursive: true });
const inject = readFileSync("C:/Users/danie/.claude/skills/multi-view-audit/inject.js", "utf8");
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
const page = await context.newPage(); page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
await page.goto(url, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
await page.waitForTimeout(2000);
// the main page opens Settings > About this build (a click in the app's own UI, no write)
await page.getByRole("button", { name: "Settings", exact: true }).first().click();
await page.getByRole("button", { name: "About this build", exact: true }).click();
await page.locator('[data-testid="about-this-copy"]').waitFor();
console.log(await page.evaluate(inject));
await page.waitForTimeout(4000);
console.log("phone:", JSON.stringify(await page.evaluate(() => window.__mva?.state?.())));
await page.screenshot({ path: `${outDir}/${tag}-desktop-with-phone-frame.png` });
// what the framed page itself says (it is the same app at 390 wide)
const frame = page.frames().find((f) => f !== page.mainFrame());
if (frame) {
  const text = await frame.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 600)).catch((e) => "frame text unreadable: " + e.message);
  console.log("phone frame text:", text);
  console.log("phone frame width:", await frame.evaluate(() => innerWidth).catch(() => "?"));
} else console.log("no child frame found");
await page.evaluate(() => window.__mva.tablet());
await page.waitForTimeout(4000);
await page.screenshot({ path: `${outDir}/${tag}-desktop-with-tablet-frame.png` });
const frame2 = page.frames().find((f) => f !== page.mainFrame());
if (frame2) console.log("tablet frame width:", await frame2.evaluate(() => innerWidth).catch(() => "?"), "text:", await frame2.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 300)).catch(() => "?"));
console.log("errors:", JSON.stringify(errors));
await page.evaluate(() => window.__mva.close());
await browser.close();
