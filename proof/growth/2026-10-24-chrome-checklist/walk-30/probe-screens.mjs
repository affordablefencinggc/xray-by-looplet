// Re-walk 30 probe: what each R-01 screen offers (canvases, text fields, splitters, Fit buttons, visible key hints). Evidence only, headless.
// Usage: node probe-screens.mjs <baseUrl> <outDir> [width height]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, openPlanTrace, openDesignWorkspace, openDesignInVisualise, repoRootOf } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const [baseUrl = "http://127.0.0.1:8121/", outDir = ".", w = "1280", h = "800"] = process.argv.slice(2);
const repoRoot = repoRootOf(import.meta.url);
mkdirSync(outDir, { recursive: true });
const describe = (page) => page.evaluate(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
  const box = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
  return {
    canvases: [...document.querySelectorAll("canvas")].filter(vis).map((c) => ({ label: c.getAttribute("aria-label"), role: c.getAttribute("role"), tabindex: c.getAttribute("tabindex"), desc: c.getAttribute("aria-description"), kb: c.dataset.orbitKeyboard ?? null, box: box(c), touchAction: getComputedStyle(c).touchAction })),
    inputs: [...document.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]), textarea")].filter(vis).map((e) => ({ label: e.getAttribute("aria-label") || e.placeholder || e.name || e.id, type: e.type, box: box(e) })),
    separators: [...document.querySelectorAll("[role=separator], [aria-orientation], .resize-handle, [data-resize]")].filter(vis).map((e) => ({ label: e.getAttribute("aria-label") || e.className, box: box(e) })),
    fitButtons: [...document.querySelectorAll("button")].filter((b) => vis(b) && /^\s*(fit|home|reset view|zoom (in|out)( model)?)\s*$/i.test(b.getAttribute("aria-label") || b.textContent)).map((b) => (b.getAttribute("aria-label") || b.textContent).trim() + " @" + box(b).join(",")),
    keyHintVisible: /Shift and arrow|arrow keys/i.test(document.body.innerText),
    ctrlWheelHint: (document.body.innerText.match(/[^.\n]*Ctrl[^.\n]*wheel[^.\n]*/i) || [null])[0],
  };
});
const browser = await chromium.launch({ headless: true });
const out = {};
for (const [id, open] of [["plan-trace", (p) => openPlanTrace(p, repoRoot)], ["design-workspace", (p) => openDesignWorkspace(p)], ["authored-in-visualise", (p) => openDesignInVisualise(p)]]) {
  const errors = [];
  const { context, page } = await boot(browser, { width: +w, height: +h }, baseUrl, errors);
  try { await open(page); out[id] = await describe(page); } catch (e) { out[id] = { error: e.message.slice(0, 300) }; }
  await page.screenshot({ path: join(outDir, `screen-${id}-${w}.png`) });
  out[id].errors = errors;
  await context.close();
}
writeFileSync(join(outDir, `screens-${w}.json`), JSON.stringify(out, null, 2));
await browser.close();
console.log(JSON.stringify(out, null, 1));
