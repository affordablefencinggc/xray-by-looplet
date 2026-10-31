import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(here, "..");
const skillPath = "C:/Users/danie/.agents/skills/multi-view-audit/inject.js";
const injection = readFileSync(skillPath, "utf8");
const captures = resolve(packageRoot, "runs", "multi-view");
mkdirSync(captures, { recursive: true });
const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
page.on("pageerror", (error) => errors.push(error.message));

await page.goto("http://127.0.0.1:8136/", { waitUntil: "domcontentloaded" });
await page.locator("[data-hydration-status='ready']").waitFor({ state: "visible", timeout: 20000 });
await page.getByRole("button", { name: "Design", exact: true }).click();
await page.getByRole("button", { name: "Sketch & redesign", exact: true }).click();
const mainExchange = page.locator(".arch-landxml-exchange");
await mainExchange.waitFor({ state: "visible", timeout: 15000 });
await mainExchange.scrollIntoViewIfNeeded();
if (!(await mainExchange.evaluate((node) => node.hasAttribute("open")))) await mainExchange.locator(":scope > summary").click();

const status = await page.evaluate(injection);
if (!String(status).startsWith("multi-view audit on: Phone 390")) throw new Error(`Unexpected MVA state: ${status}`);
await page.evaluate(() => window.__mva.moveTo(850, 22));
const deviceFrame = page.frameLocator("iframe[title='Multi-view audit device frame']");
const frameExchange = deviceFrame.locator(".arch-landxml-exchange");
await page.waitForFunction(() => {
  const frame = document.querySelector("iframe[title='Multi-view audit device frame']");
  const iframeDocument = frame?.contentDocument;
  return Boolean(iframeDocument?.querySelector(".arch-landxml-exchange") || iframeDocument?.querySelector('[data-workspace-access="read-only"]') || iframeDocument?.querySelector('[data-workspace-access="quarantined"]'));
}, null, { timeout: 20000 });
const frameText = (await page.locator("iframe[title='Multi-view audit device frame']").evaluate((frame) => frame.contentDocument?.body?.innerText ?? "")).slice(0, 1200);
const frameShowsExchange = await frameExchange.isVisible().catch(() => false);
if (frameShowsExchange) {
  await frameExchange.scrollIntoViewIfNeeded();
  if (!(await frameExchange.evaluate((node) => node.hasAttribute("open")))) await frameExchange.locator(":scope > summary").click();
}
const phone = resolve(captures, "desktop-and-phone.png");
await page.screenshot({ path: phone, animations: "disabled" });

await page.evaluate(() => window.__mva.tablet());
if (frameShowsExchange) await frameExchange.scrollIntoViewIfNeeded();
const tablet = resolve(captures, "desktop-and-tablet.png");
await page.screenshot({ path: tablet, animations: "disabled" });

const state = await page.evaluate(() => window.__mva.state());
await page.evaluate(() => window.__mva.close());
await context.close();
await browser.close();
const report = {
  desktopViewport: "1280x800",
  phoneFrame: "390x844",
  tabletFrame: "820x1180 scaled within desktop; separate feature journey at 834x1112",
  state,
  deviceFrame: { showsLandXmlExchange: frameShowsExchange, visibleText: frameText },
  captures: [phone, tablet],
  consoleErrors: errors,
  result: errors.length ? "FAIL" : frameShowsExchange ? "PASS" : "LIMITED_BY_READ_ONLY_SESSION_LOCK",
};
writeFileSync(resolve(here, "landxml-mva.json"), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
if (errors.length) process.exitCode = 1;
