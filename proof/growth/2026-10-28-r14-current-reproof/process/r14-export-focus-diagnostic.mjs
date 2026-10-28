import { chromium } from "playwright";
import { openDesignInVisualise, repoRootOf, scrollCanvasIntoView, tabToCanvas } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url);
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:8214/", { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await openDesignInVisualise(page);
  const selector = ".building-canvas canvas";
  await scrollCanvasIntoView(page, selector);
  const tabsToCanvas = await tabToCanvas(page, selector);
  const inspect = () => page.evaluate(() => {
    const active = document.activeElement;
    const button = [...document.querySelectorAll("button")].find((item) => item.getAttribute("aria-label") === "Download model PNG");
    const canvas = document.querySelector(".building-canvas canvas");
    const info = (item) => item && ({ tag: item.tagName, label: item.getAttribute("aria-label") || item.textContent?.replace(/\s+/g, " ").trim(), focused: item === active,
      disabled: item.disabled, tabIndex: item.tabIndex, display: getComputedStyle(item).display, visibility: getComputedStyle(item).visibility,
      rect: (() => { const r = item.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })() });
    return { active: info(active), canvas: info(canvas), button: info(button), order: canvas.compareDocumentPosition(button) };
  });
  const atCanvas = await inspect();
  const walk = async (key) => {
    const hits = [];
    for (let i = 1; i <= 65; i++) {
      await page.keyboard.press(key);
      const current = await inspect();
      if (current.active?.label === "Download model PNG") { hits.push(i); break; }
      if (i <= 8) hits.push(`${i}:${current.active?.label ?? current.active?.tag ?? "none"}`);
    }
    return hits;
  };
  const backwards = await walk("Shift+Tab");
  await page.locator(selector).first().focus();
  const forwards = await walk("Tab");
  console.log(JSON.stringify({ tabsToCanvas, atCanvas, backwards, forwards }, null, 2));
  await context.close();
} finally { await browser.close(); }
