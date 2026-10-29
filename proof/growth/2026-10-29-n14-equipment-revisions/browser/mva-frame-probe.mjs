import { chromium } from "playwright";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8117/";
const outDir = process.argv[3];
if (!outDir) throw new Error("Usage: node mva-frame-probe.mjs <base-url> <output-dir>");
await mkdir(outDir, { recursive: true });
const asciiJson = (value) => JSON.stringify(value, null, 2).replace(/[^\x00-\x7f]/g, (character) => {
  const point = character.codePointAt(0);
  if (point <= 0xffff) return `\\u${point.toString(16).padStart(4, "0")}`;
  const adjusted = point - 0x10000;
  return `\\u${(0xd800 + (adjusted >> 10)).toString(16)}\\u${(0xdc00 + (adjusted & 0x3ff)).toString(16)}`;
});
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await context.addInitScript(() => {
  Element.prototype.requestPointerLock = function () {
    return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError"));
  };
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
try {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  const injection = await readFile("C:/Users/danie/.agents/skills/multi-view-audit/inject.js", "utf8");
  const injectionResult = await page.evaluate((script) => window.eval(script), injection);
  const iframeElement = await page.locator("#__multi_view_audit iframe").elementHandle();
  if (!iframeElement) throw new Error("Multi-view audit did not create its iframe");
  const frame = await iframeElement.contentFrame();
  if (!frame) throw new Error("Multi-view audit iframe has no frame context");
  await page.waitForTimeout(6000);
  const frameState = await frame.evaluate(() => ({
    url: location.href,
    readyState: document.readyState,
    title: document.title,
    hydration: document.querySelector("[data-hydration-status]")?.getAttribute("data-hydration-status") ?? null,
    bodyText: document.body?.innerText.slice(0, 1200) ?? "",
    viewport: { width: innerWidth, height: innerHeight },
  }));
  const screenshotPath = `${outDir}/mva-frame-probe.png`;
  await page.screenshot({ path: screenshotPath });
  const result = { baseUrl, injectionResult, frameState, errors, screenshotPath };
  await writeFile(`${outDir}/mva-frame-probe.json`, asciiJson(result) + "\n", "ascii");
  console.log(asciiJson(result));
} finally {
  await page.evaluate(() => window.__mva?.close()).catch(() => {});
  await browser.close();
}
