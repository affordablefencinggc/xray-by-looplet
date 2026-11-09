// Narrow-width follow-up (2026-11-10): what lies in the bottom 45 px of the screen (where a strip pinned to the bottom would sit) on Takeoff and Settings at 834x1112 and 390x844, today: every visible control or text box whose rectangle reaches into that band, and a capture of the bottom 200 px. Look only.
// Usage: node bottom-content.mjs <baseUrl> --tag=<name>     writes bottom-content-<tag>.json (ASCII) and captures under bottom-content-<tag>/
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const capDir = join(here, `bottom-content-${tag}`); mkdirSync(capDir, { recursive: true });
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const viewports = [{ name: "tablet-834x1112", width: 834, height: 1112 }, { name: "phone-390x844", width: 390, height: 844 }];
const SCREENS = [{ name: "Takeoff", path: ["Takeoff"] }, { name: "Settings", path: ["Settings"] }, { name: "Visualise", path: ["Visualise"] }, { name: "Estimate", path: ["Estimate"] }, { name: "Checks", path: ["Checks"] }, { name: "Design", path: ["Design"] }];
const BAND = (h) => () => {
  const top = window.innerHeight - 45;
  const items = [...document.querySelectorAll("button, a[href], input, select, textarea, [role=button], summary, canvas, [role=tab]")].filter((e) => e.getClientRects().length).map((e) => ({ e, r: e.getBoundingClientRect() })).filter((x) => x.r.bottom > top + 2 && x.r.top < window.innerHeight && x.r.width > 0 && !x.e.closest("footer.workspace-diagnostics") && !x.e.closest(".live-assistant"));
  return items.map((x) => ({ el: `${x.e.tagName.toLowerCase()}${x.e.className && typeof x.e.className === "string" ? "." + x.e.className.trim().split(/\s+/).slice(0, 2).join(".") : ""}`.slice(0, 60), name: (x.e.getAttribute("aria-label") || x.e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30), box: [Math.round(x.r.x), Math.round(x.r.y), Math.round(x.r.width), Math.round(x.r.height)] }));
};
const out = { schema: "xray.narrow-strip.bottom-content/v1", tag, baseUrl, startedAt: new Date().toISOString(), results: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openSyntheticDrawing(page, "u05-narrow-band.svg", SVG);
  for (const s of SCREENS) {
    for (const label of s.path) { await page.getByRole("button", { name: label, exact: true }).first().tap(); await page.waitForTimeout(700); }
    await page.waitForTimeout(400);
    const inBand = await page.evaluate(BAND());
    const file = `${vp.name}-${s.name.toLowerCase()}.png`;
    await page.screenshot({ path: join(capDir, file), clip: { x: 0, y: vp.height - 200, width: vp.width, height: 200 } });
    out.results.push({ viewport: vp.name, screen: s.name, controlsReachingTheBottom45px: inBand, capture: file });
    console.log(`[${vp.name}] ${s.name.padEnd(10)} controls or boxes reaching the bottom 45 px (outside the strip and the launcher): ${inBand.length ? JSON.stringify(inBand) : "none"}`);
  }
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `bottom-content-${tag}.json`), asciiJson(out) + "\n", "ascii");
