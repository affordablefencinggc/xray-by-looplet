// U-05 fix F1 (2026-11-10): where the diagnostics toggle and the Live assistant launcher sit on each screen, measured as boxes. Look only: no save, no send, no delete.
// For each screen at each size it reports the boxes of the diagnostics bar, its toggle ("Expand workspace diagnostics"), the Live assistant launcher and its wrapper, the published seam
// (--assistant-seam-left), the area of the toggle that the launcher covers (the box overlap), and whether the toggle's own centre is the element at its centre point.
// Usage: node geometry.mjs <baseUrl> --tag=<name>      writes geometry-<tag>.json next to this file
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const SCREENS = [
  { name: "Drawings", path: ["Drawings"] },
  { name: "Takeoff", path: ["Takeoff"] },
  { name: "Design", path: ["Design"] },
  { name: "Design > Architectural workspace", path: ["Design", "Architectural workspace"] },
  { name: "Visualise", path: ["Visualise"] },
  { name: "Estimate", path: ["Estimate"] },
  { name: "Checks", path: ["Checks"] },
  { name: "Settings", path: ["Settings"] },
];
const MEASURE = () => {
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
  const inter = (a, b) => { if (!a || !b) return 0; const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x); const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && h > 0 ? w * h : 0; };
  const toggle = document.querySelector("button.workspace-diagnostics-toggle");
  const bar = toggle ? toggle.closest(".workspace-diagnostics") : document.querySelector(".workspace-diagnostics");
  const launcher = document.querySelector("button.live-assistant-launcher");
  const wrapper = launcher ? launcher.closest(".live-assistant") : null;
  const tb = box(toggle), lb = box(launcher);
  let topAtCentre = null;
  if (tb) { const e = document.elementFromPoint(tb.x + tb.w / 2, tb.y + tb.h / 2); topAtCentre = e ? (e === toggle || toggle.contains(e) ? "toggle" : (e.className && String(e.className).slice(0, 40)) || e.tagName) : null; }
  return {
    toggle: tb, toggleLabel: toggle ? (toggle.getAttribute("aria-label") || toggle.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40) : null,
    bar: box(bar), barExpanded: bar ? bar.getAttribute("data-expanded") : null,
    launcher: lb, wrapper: box(wrapper), wrapperLeftStyle: wrapper ? getComputedStyle(wrapper).left : null,
    seamVar: getComputedStyle(document.documentElement).getPropertyValue("--assistant-seam-left").trim() || "(unset)",
    coveredArea: inter(tb, lb), toggleArea: tb ? tb.w * tb.h : 0, topAtToggleCentre: topAtCentre,
    docClientWidth: document.documentElement.clientWidth,
  };
};
const out = { schema: "xray.u05.fix-f1-geometry/v1", tag, baseUrl, startedAt: new Date().toISOString(), results: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openSyntheticDrawing(page, "u05-f1.svg", SVG);
  for (const s of SCREENS) {
    for (const label of s.path) { await page.getByRole("button", { name: label, exact: true }).first().click(); await page.waitForTimeout(700); }
    await page.waitForTimeout(500);
    const m = await page.evaluate(MEASURE);
    out.results.push({ viewport: vp.name, screen: s.name, ...m });
    const t = m.toggle, l = m.launcher;
    console.log(`[${vp.name}] ${s.name.padEnd(34)} toggle ${t ? `${t.x},${t.y} ${t.w}x${t.h}` : "none"} launcher ${l ? `${l.x},${l.y} ${l.w}x${l.h}` : "none"} seam ${m.seamVar} covered ${m.coveredArea}/${m.toggleArea} px2 top-at-centre: ${m.topAtToggleCentre}`);
  }
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `geometry-${tag}.json`), JSON.stringify(out, null, 2) + "\n");
console.log("wrote geometry-" + tag + ".json");
