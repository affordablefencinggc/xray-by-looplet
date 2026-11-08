// U-06 analysis (2026-11-08): why is the account button ("Log in") cut off by the right edge of a small phone screen? Look only. At each width it walks from the button up to the body and prints, for every ancestor,
// its class, computed display, flex-wrap, white-space, width, scrollWidth, overflow-x and whether it is wider than the screen, so the row that does not shrink can be named. No click, no typing, no save.
// Usage: node header-clip-look.mjs <baseUrl>      writes header-clip-look.json next to this file
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const here = import.meta.dirname;
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8127/";
const widths = [[414, 896], [390, 844], [375, 667], [360, 740], [320, 568]];
const browser = await chromium.launch({ headless: true });
const out = [];
for (const [width, height] of widths) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2000);
  const report = await page.evaluate(() => {
    const name = (el) => el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/).slice(0, 3).join(".") : "");
    const buttons = [...document.querySelectorAll("header button, header a, [class*=header] button")].filter((b) => /log in/i.test(b.textContent || ""));
    const target = buttons[0] ?? [...document.querySelectorAll("button")].find((b) => /log in/i.test(b.textContent || ""));
    if (!target) return { found: false };
    const chain = [];
    for (let el = target; el && el !== document.documentElement; el = el.parentElement) {
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      chain.push({ el: name(el), display: cs.display, flexWrap: cs.flexWrap, whiteSpace: cs.whiteSpace, overflowX: cs.overflowX, minWidth: cs.minWidth, width: Math.round(r.width), left: Math.round(r.left), right: Math.round(r.right), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, widerThanScreen: r.right > innerWidth + 1 });
    }
    const tr = target.getBoundingClientRect();
    return { found: true, innerWidth, button: { left: Math.round(tr.left), right: Math.round(tr.right), width: Math.round(tr.width), visiblePercent: Math.round(Math.max(0, Math.min(tr.right, innerWidth) - Math.max(tr.left, 0)) / tr.width * 100) }, chain };
  });
  out.push({ viewport: width + "x" + height, ...report });
  await context.close();
}
await browser.close();
const text = JSON.stringify(out, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? "?" : c)).join("");
writeFileSync(join(here, "header-clip-look.json"), text);
for (const entry of out) {
  console.log(entry.viewport, entry.found ? "button " + entry.button.left + ".." + entry.button.right + " (" + entry.button.visiblePercent + "% on screen)" : "no Log in button");
  if (entry.found) for (const row of entry.chain.filter((r) => r.widerThanScreen || r.scrollWidth > r.clientWidth + 1).slice(0, 6)) console.log("   ", row.el, "display", row.display, "wrap", row.flexWrap, "overflow-x", row.overflowX, "width", row.width, "right", row.right, "scrollW", row.scrollWidth, "clientW", row.clientWidth);
}
