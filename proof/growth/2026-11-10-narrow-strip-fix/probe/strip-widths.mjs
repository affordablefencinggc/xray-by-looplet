// Narrow-width follow-up (F11; 2026-11-10): the closed diagnostics strip's two buttons ('Report a problem', the Diagnostics toggle) against the closed Live assistant launcher across phone and small tablet widths, on Drawings: their boxes, the area of each under the launcher,
// whether the Report button's text is cut (scrollWidth over clientWidth), the room the bar leaves them (its content box). Look only.
// Usage: node strip-widths.mjs <baseUrl> --tag=<name>     writes strip-widths-<tag>.json (ASCII)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const WIDTHS = [320, 360, 375, 390, 414, 430, 480, 600, 768, 834, 940];
const MEASURE = () => {
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; };
  const inter = (a, b) => { if (!a || !b) return 0; const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && h > 0 ? Math.round(w * h) : 0; };
  const report = document.querySelector("button.workspace-report-problem"), toggle = document.querySelector("button.workspace-diagnostics-toggle"), launcher = document.querySelector("button.live-assistant-launcher");
  const rb = box(report), tb = box(toggle), lb = box(launcher);
  const bar = document.querySelector("footer.workspace-diagnostics .workspace-diagnostics-bar");
  const cs = bar ? getComputedStyle(bar) : null;
  const grid = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); let n = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const e = document.elementFromPoint(r.x + (r.width * (i + 0.5)) / 5, r.y + (r.height * (j + 0.5)) / 5); if (e && (e === el || el.contains(e))) n++; } return n; };
  return { report: rb, toggle: tb, launcher: lb, reportUnderLauncher: inter(rb, lb), toggleUnderLauncher: inter(tb, lb), reportGridOf25: grid(report), toggleGridOf25: grid(toggle), reportTextCut: report ? report.scrollWidth > report.clientWidth + 1 : null, reportText: report ? report.textContent.trim() : null, barContentWidth: bar ? Math.round(bar.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) : null, buttonsWidth: rb && tb ? Math.round(rb.w + tb.w) : null, overflowsBar: bar ? bar.scrollWidth > bar.clientWidth + 1 : null };
};
const out = { schema: "xray.narrow-strip.widths/v1", tag, baseUrl, startedAt: new Date().toISOString(), results: [] };
const browser = await chromium.launch({ headless: true });
for (const w of WIDTHS) {
  const context = await browser.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2200);
  await openSyntheticDrawing(page, "u05-widths.svg", SVG);
  await page.waitForTimeout(500);
  const m = await page.evaluate(MEASURE);
  out.results.push({ width: w, ...m });
  console.log(`${String(w).padStart(4)} px | report ${m.report ? `${m.report.x}..${Math.round(m.report.x + m.report.w)}` : "-"} (${m.report?.w}) toggle ${m.toggle ? `${m.toggle.x}..${Math.round(m.toggle.x + m.toggle.w)}` : "-"} (${m.toggle?.w}) launcher from ${m.launcher?.x} | under the launcher: report ${m.reportUnderLauncher} toggle ${m.toggleUnderLauncher} px2 | grid report ${m.reportGridOf25}/25 toggle ${m.toggleGridOf25}/25 | bar room ${m.barContentWidth} for ${m.buttonsWidth} | report text cut ${m.reportTextCut} "${m.reportText}"`);
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `strip-widths-${tag}.json`), asciiJson(out) + "\n", "ascii");
