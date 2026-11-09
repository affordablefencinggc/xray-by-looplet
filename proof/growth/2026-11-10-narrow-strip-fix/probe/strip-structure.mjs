// Narrow-width follow-up (F9, F10, F11 of the U-05 fixes; 2026-11-10): the structure of the diagnostics strip at 834x1112 and 390x844 on Drawings, Takeoff and Settings, closed and opened. Look only (the strip is opened and closed again by keyboard; nothing is saved, sent or deleted).
// Per screen and state: the strip (footer.workspace-diagnostics), its toggle and bar, the Live assistant launcher, the Settings panel, the viewport, the ancestors of the strip that scroll (scrollHeight against clientHeight), the page scroll, and what is the element at the toggle's centre point.
// Usage: node strip-structure.mjs <baseUrl> --tag=<name>     writes strip-structure-<tag>.json (ASCII)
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
const viewports = [{ name: "tablet-834x1112", width: 834, height: 1112 }, { name: "phone-390x844", width: 390, height: 844 }];
const SCREENS = [{ name: "Drawings", path: ["Drawings"] }, { name: "Takeoff", path: ["Takeoff"] }, { name: "Settings", path: ["Settings"] }];
const MEASURE = () => {
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
  const desc = (el) => (el ? `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : ""}` : null);
  const strip = document.querySelector("footer.workspace-diagnostics");
  const toggle = document.querySelector("button.workspace-diagnostics-toggle");
  const launcher = document.querySelector("button.live-assistant-launcher");
  const settings = document.querySelector("aside.workspace-settings, .workspace-settings");
  const chain = []; for (let e = strip ? strip.parentElement : null; e && e !== document.documentElement && chain.length < 9; e = e.parentElement) { const cs = getComputedStyle(e); chain.push({ el: desc(e), box: box(e), overflowY: cs.overflowY, scrollH: e.scrollHeight, clientH: e.clientHeight, scrollTop: Math.round(e.scrollTop), position: cs.position, display: cs.display }); }
  let top = null, cover = null;
  if (toggle) { const r = toggle.getBoundingClientRect(); const e = document.elementFromPoint(Math.min(window.innerWidth - 1, Math.max(0, r.x + r.width / 2)), Math.min(window.innerHeight - 1, Math.max(0, r.y + r.height / 2))); top = e ? (e === toggle || toggle.contains(e) ? "toggle" : desc(e)) : "offscreen"; }
  return { state: strip ? strip.getAttribute("data-expanded") : null, strip: box(strip), toggle: box(toggle), toggleLabel: toggle ? (toggle.getAttribute("aria-label") || "").slice(0, 40) : null, bar: box(strip && strip.querySelector(".workspace-diagnostics-bar")), panel: box(strip && strip.querySelector("[role=tabpanel]")), launcher: box(launcher), settingsPanel: box(settings), viewport: [window.innerWidth, window.innerHeight], pageScroll: [Math.round(window.scrollX), Math.round(window.scrollY)], docScrollH: document.documentElement.scrollHeight, elementAtToggleCentre: top, chain };
};
const out = { schema: "xray.narrow-strip.structure/v1", tag, baseUrl, startedAt: new Date().toISOString(), results: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openSyntheticDrawing(page, "u05-narrow.svg", SVG);
  for (const s of SCREENS) {
    for (const label of s.path) { await page.getByRole("button", { name: label, exact: true }).first().tap(); await page.waitForTimeout(700); }
    await page.waitForTimeout(400);
    const row = { viewport: vp.name, screen: s.name, closed: await page.evaluate(MEASURE) };
    // open by keyboard (reliable even when the toggle is out of the viewport), measure, close by keyboard
    await page.locator("button.workspace-diagnostics-toggle").first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(600);
    row.opened = await page.evaluate(MEASURE);
    await page.locator("button.workspace-diagnostics-toggle").first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
    row.closedAgain = (await page.evaluate(MEASURE)).state;
    out.results.push(row);
    const c = row.closed, o = row.opened;
    console.log(`[${vp.name}] ${s.name.padEnd(9)} CLOSED strip ${JSON.stringify(c.strip)} toggle ${JSON.stringify(c.toggle)} top "${c.elementAtToggleCentre}" launcher ${JSON.stringify(c.launcher)} | OPENED strip ${JSON.stringify(o.strip)} bar ${JSON.stringify(o.bar)} panel ${JSON.stringify(o.panel)} toggle ${JSON.stringify(o.toggle)} top "${o.elementAtToggleCentre}" settings ${JSON.stringify(o.settingsPanel)} | viewport ${JSON.stringify(c.viewport)} docScrollH ${c.docScrollH}`);
  }
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `strip-structure-${tag}.json`), asciiJson(out) + "\n", "ascii");
console.log("wrote strip-structure-" + tag + ".json");
