// Narrow-width follow-up (2026-11-10), diagnostic: on tablet Settings the opened strip's width depended on which screens had been visited. Two sequences (Drawings > Takeoff > Settings, and Drawings > Takeoff > Design > Visualise > Estimate > Checks > Settings): the value of --right-menu-width as the strip sees it and as the panel
// sees it, the panel's box, the strip's box and computed max-width, and the width of the strip's containing block. Look only.
// Usage: node settings-width-diag.mjs <baseUrl>
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
const baseUrl = process.argv.slice(2).find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const SEQUENCES = [["Drawings", "Takeoff", "Settings"], ["Drawings", "Takeoff", "Design", "Visualise", "Estimate", "Checks", "Settings"]];
const browser = await chromium.launch({ headless: true });
for (const seq of SEQUENCES) {
  const context = await browser.newContext({ viewport: { width: 834, height: 1112 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openSyntheticDrawing(page, "u05-wdiag.svg", SVG);
  for (const label of seq) { await page.getByRole("button", { name: label, exact: true }).first().tap(); await page.waitForTimeout(700); }
  await page.waitForTimeout(500);
  const r = await page.evaluate(() => {
    const strip = document.querySelector("footer.workspace-diagnostics"), aside = document.querySelector("aside.workspace-settings"), col = strip.parentElement;
    const box = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
    const v = (e) => getComputedStyle(e).getPropertyValue("--right-menu-width").trim() || "(unset)";
    const cs = getComputedStyle(strip), cc = getComputedStyle(col);
    return { varOnStrip: v(strip), varOnAside: v(aside), varOnColumn: v(col), asideBox: box(aside), asideWidthComputed: getComputedStyle(aside).width, stripBox: box(strip), stripMaxWidth: cs.maxWidth, stripMargin: cs.margin, columnBox: box(col), columnPadding: cc.padding, columnContentWidth: Math.round(col.clientWidth - parseFloat(cc.paddingLeft) - parseFloat(cc.paddingRight)) };
  });
  console.log(`sequence ${seq.join(" > ")}\n  ${JSON.stringify(r)}`);
  await context.close();
}
await browser.close();
