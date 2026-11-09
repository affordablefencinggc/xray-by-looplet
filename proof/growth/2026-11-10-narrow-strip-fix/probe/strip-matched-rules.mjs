// Narrow-width follow-up (2026-11-10), diagnostic: which CSS rules (and inline styles) set width, max-width, margin or align-self on the diagnostics strip after Drawings > Takeoff > Settings at 834x1112 (the Chrome DevTools protocol's CSS.getMatchedStylesForNode). Look only.
// Usage: node strip-matched-rules.mjs <baseUrl>
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
const baseUrl = process.argv.slice(2).find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 834, height: 1112 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
const page = await context.newPage();
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
await page.waitForTimeout(2500);
await openSyntheticDrawing(page, "u05-matched.svg", SVG);
for (const label of ["Drawings", "Takeoff", "Settings"]) { await page.getByRole("button", { name: label, exact: true }).first().tap(); await page.waitForTimeout(700); }
await page.waitForTimeout(500);
console.log("classes: " + await page.evaluate(() => document.querySelector("footer.workspace-diagnostics").className));
console.log("inline style: " + JSON.stringify(await page.evaluate(() => document.querySelector("footer.workspace-diagnostics").getAttribute("style"))));
const cdp = await context.newCDPSession(page);
await cdp.send("DOM.enable"); await cdp.send("CSS.enable");
const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: "footer.workspace-diagnostics" });
const m = await cdp.send("CSS.getMatchedStylesForNode", { nodeId });
const interesting = new Set(["width", "max-width", "min-width", "margin", "margin-left", "margin-right", "margin-inline", "align-self", "flex", "inline-size"]);
for (const r of m.matchedCSSRules) {
  const props = (r.rule.style.cssProperties || []).filter((p) => interesting.has(p.name) && !p.disabled);
  if (!props.length) continue;
  console.log(`${r.rule.selectorList.text.slice(0, 110).padEnd(110)} ${props.map((p) => `${p.name}: ${p.value}`).join("; ")}  [${(r.rule.origin || "")} ${(r.rule.styleSheetId ? "sheet" : "")}${r.rule.media ? " media " + r.rule.media.map((x) => x.text).join(",") : ""}]`);
}
if (m.inlineStyle) console.log("inline: " + JSON.stringify((m.inlineStyle.cssProperties || []).filter((p) => interesting.has(p.name)).map((p) => `${p.name}: ${p.value}`)));
await browser.close();
