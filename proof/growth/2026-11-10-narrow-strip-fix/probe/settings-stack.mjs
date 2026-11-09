// Narrow-width follow-up (2026-11-10): what is stacked at the centre of the opened diagnostics toggle on Settings at 834x1112 and 390x844 (elementsFromPoint, top first), with each element's position and z-index, and the first ancestors of the Settings panel that create a stacking context. Look only.
// Usage: node settings-stack.mjs <baseUrl>
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
const baseUrl = process.argv.slice(2).find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const browser = await chromium.launch({ headless: true });
for (const vp of [{ name: "tablet-834x1112", width: 834, height: 1112 }, { name: "phone-390x844", width: 390, height: 844 }]) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openSyntheticDrawing(page, "u05-stack.svg", SVG);
  await page.getByRole("button", { name: "Settings", exact: true }).first().tap(); await page.waitForTimeout(800);
  await page.locator("button.workspace-diagnostics-toggle").first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(600);
  const r = await page.evaluate(() => {
    const t = document.querySelector("button.workspace-diagnostics-toggle"); const b = t.getBoundingClientRect();
    const d = (e) => { const s = getComputedStyle(e); return `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).slice(0, 2).join(".") : ""} [${s.position}, z ${s.zIndex}]`; };
    const stack = document.elementsFromPoint(b.x + b.width / 2, b.y + b.height / 2).slice(0, 8).map(d);
    const aside = document.querySelector("aside.workspace-settings, .workspace-settings");
    const ctx = []; for (let e = aside; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); if (s.zIndex !== "auto" || s.position === "fixed" || s.position === "sticky" || s.opacity !== "1" || s.transform !== "none" || s.isolation === "isolate") ctx.push(`${d(e)} opacity ${s.opacity}`); }
    const strip = document.querySelector("footer.workspace-diagnostics"); const sc = []; for (let e = strip; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); if (s.zIndex !== "auto" || s.position === "fixed" || s.position === "sticky") sc.push(d(e)); }
    return { toggleBox: [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)], stack, asideBox: aside ? (({ x, y, width, height }) => [Math.round(x), Math.round(y), Math.round(width), Math.round(height)])(aside.getBoundingClientRect()) : null, settingsContexts: ctx, stripContexts: sc };
  });
  console.log(`== ${vp.name}`); console.log(JSON.stringify(r, null, 1));
  await context.close();
}
await browser.close();
