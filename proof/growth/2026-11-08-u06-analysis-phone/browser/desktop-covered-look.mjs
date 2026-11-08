// U-06 analysis (2026-11-08): the cover probe of the collecting journey reports, at desktop 1280x800 on Drawings, Design, Design > Architectural workspace and Visualise, a control "Expand workspace diagnostics" whose
// centre point lies under the Live assistant launcher button. Look only: this opens the app (no drawing, no typing, no click) at 1280x800, finds every control with that name, and says for each where it is, whether it is
// visible and what is on top of its centre point; it also takes a capture of the bottom of the screen. Usage: node desktop-covered-look.mjs <baseUrl>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const here = import.meta.dirname;
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8127/";
const outDir = join(here, "..", "runs", "desktop-covered-look");
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await context.newPage();
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
await page.waitForTimeout(2500);
const report = await page.evaluate(() => {
  const name = (el) => el ? el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/).slice(0, 3).join(".") : "") + ' "' + (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 40) + '"' : "nothing";
  const rows = [];
  for (const el of document.querySelectorAll('[aria-label="Expand workspace diagnostics"], button')) {
    const label = (el.getAttribute("aria-label") || "").trim();
    if (label !== "Expand workspace diagnostics") continue;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const top = document.elementFromPoint(Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1));
    rows.push({ control: name(el), left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), visibility: cs.visibility, opacity: cs.opacity, pointerEvents: cs.pointerEvents, parent: name(el.parentElement), topmostAtCentre: name(top), centreHitsTheControl: top === el || el.contains(top) });
  }
  const launcher = document.querySelector("button.live-assistant-launcher");
  const lr = launcher ? launcher.getBoundingClientRect() : null;
  return { found: rows.length, rows, launcher: lr ? { left: Math.round(lr.left), top: Math.round(lr.top), right: Math.round(lr.right), bottom: Math.round(lr.bottom) } : null };
});
await page.screenshot({ path: join(outDir, "01-bottom-of-drawings-at-1280x800.png"), clip: { x: 640, y: 700, width: 640, height: 100 } });
const text = JSON.stringify(report, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? "?" : c)).join("");
writeFileSync(join(outDir, "look.json"), text);
console.log(text.slice(0, 2500));
await browser.close();
