// Narrow-width follow-up (2026-11-10): the children of the column that holds the diagnostics strip (section.studio-main) on Drawings, Takeoff and Settings at 834x1112 and 390x844, with the layout properties that decide whether they give way when the strip opens
// (flex, min-height, height, overflow, position) and the sum of their heights against the column's. Look only.
// Usage: node strip-children.mjs <baseUrl> --tag=<name>     writes strip-children-<tag>.json (ASCII)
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
const DUMP = () => {
  const col = document.querySelector("section.studio-main"); if (!col) return null;
  const cs = getComputedStyle(col);
  const kids = [...col.children].filter((k) => k.getClientRects().length).map((k) => { const s = getComputedStyle(k), r = k.getBoundingClientRect(); return { el: `${k.tagName.toLowerCase()}${k.className && typeof k.className === "string" ? "." + k.className.trim().split(/\s+/).slice(0, 3).join(".") : ""}`.slice(0, 70), h: Math.round(r.height), y: Math.round(r.y), flex: s.flex, minH: s.minHeight, height: s.height, maxH: s.maxHeight, overflowY: s.overflowY, position: s.position }; });
  return { column: { h: Math.round(col.getBoundingClientRect().height), scrollH: col.scrollHeight, clientH: col.clientHeight, overflowY: cs.overflowY, display: cs.display, flexDirection: cs.flexDirection, gap: cs.rowGap, padding: cs.padding }, sumOfChildHeights: kids.reduce((a, k) => a + k.h, 0), kids };
};
const out = { schema: "xray.narrow-strip.children/v1", tag, baseUrl, startedAt: new Date().toISOString(), results: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openSyntheticDrawing(page, "u05-narrow-kids.svg", SVG);
  for (const s of SCREENS) {
    for (const label of s.path) { await page.getByRole("button", { name: label, exact: true }).first().tap(); await page.waitForTimeout(700); }
    await page.waitForTimeout(400);
    const d = await page.evaluate(DUMP);
    out.results.push({ viewport: vp.name, screen: s.name, ...d });
    console.log(`== [${vp.name}] ${s.name}: column ${JSON.stringify(d.column)} sum of children ${d.sumOfChildHeights}`);
    for (const k of d.kids) console.log(`   ${k.el.padEnd(70)} y ${String(k.y).padStart(4)} h ${String(k.h).padStart(4)} flex "${k.flex}" min-h ${k.minH} height ${k.height} max-h ${k.maxH} overflow-y ${k.overflowY} ${k.position}`);
  }
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `strip-children-${tag}.json`), asciiJson(out) + "\n", "ascii");
