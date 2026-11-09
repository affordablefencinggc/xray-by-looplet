// U-05 fix F1 (2026-11-10): the structure of the diagnostics bar on a screen where the toggle is covered (Drawings) and on one where it is not (Takeoff), at 1280x800: ancestors, children, computed layout. Look only.
// Usage: node bar-structure.mjs <baseUrl> --tag=<name>      writes bar-structure-<tag>.json next to this file
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const DUMP = () => {
  const b = (el) => { const r = el.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`; };
  const desc = (el) => `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : ""}${el.getAttribute("data-expanded") ? `[data-expanded=${el.getAttribute("data-expanded")}]` : ""}`;
  const toggle = document.querySelector("button.workspace-diagnostics-toggle");
  if (!toggle) return { error: "no toggle" };
  const chain = []; for (let e = toggle.parentElement; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); chain.push({ el: desc(e), box: b(e), display: cs.display, position: cs.position, justify: cs.justifyContent }); if (chain.length > 7) break; }
  const bar = toggle.parentElement;
  const kids = [...bar.children].map((k) => { const cs = getComputedStyle(k); return { el: desc(k), text: (k.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40), box: b(k), flex: cs.flex, justify: cs.justifyContent, marginLeft: cs.marginLeft, width: cs.width, display: cs.display }; });
  const cs = getComputedStyle(toggle);
  return { toggle: { el: desc(toggle), box: b(toggle), flex: cs.flex, justify: cs.justifyContent, marginLeft: cs.marginLeft, width: cs.width, label: toggle.getAttribute("aria-label") }, inWorkspaceRails: !!toggle.closest(".workspace-rails"), chain, kids };
};
const out = { schema: "xray.u05.fix-f1-bar/v1", tag, baseUrl, startedAt: new Date().toISOString(), results: [] };
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
const page = await context.newPage();
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
await page.waitForTimeout(2500);
await openSyntheticDrawing(page, "u05-f1.svg", SVG);
for (const name of ["Drawings", "Takeoff"]) {
  await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(900);
  const d = await page.evaluate(DUMP); out.results.push({ screen: name, ...d });
  console.log("=== " + name); console.log(JSON.stringify(d, null, 1));
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `bar-structure-${tag}.json`), JSON.stringify(out, null, 2) + "\n");
