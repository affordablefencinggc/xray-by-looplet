// U-05 analysis (2026-11-09): "usable without color alone", looked at. Two emulations, both look only (no save, no send, no delete):
//  - FORCED COLORS (Windows high-contrast style: Chromium forcedColors "active"): the page's own colours are replaced by the system palette; what vanishes (borders, icons, focus rings, selected states that were only a fill) shows.
//  - GRAYSCALE (a grayscale(1) filter on the page): colour information is removed; selected tabs, pressed buttons, status chips and error text must still be told apart.
// At 1280x800 and 834x1112, after opening a synthetic drawing, on the screens Drawings, Takeoff, Design, Estimate and Checks, one capture each, plus (forced colors) the keyboard focus ring on the first Tab stops of Takeoff.
// The captures are for a person to open; the script records what it captured and the focused element after each Tab, and states no verdict.
// Usage: node looks.mjs <baseUrl> --tag=<name>      captures in ../runs/<tag>/<mode>/<viewport>/, list in looks-<tag>.json
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const packageDir = dirname(here);
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const SCREENS = [["Drawings"], ["Takeoff"], ["Design"], ["Estimate"], ["Checks"]];
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/><line x1="20" y1="100" x2="120" y2="100" stroke="#173b38" stroke-width="2"/></svg>';
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const out = { schema: "xray.u05.looks/v1", tag, baseUrl, startedAt: new Date().toISOString(), captures: [] };
const browser = await chromium.launch({ headless: true });
for (const mode of ["forced-colors", "grayscale"]) {
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, ...(mode === "forced-colors" ? { forcedColors: "active", colorScheme: "light" } : {}) });
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const page = await context.newPage();
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    if (mode === "grayscale") await page.addStyleTag({ content: "html { filter: grayscale(1) !important; }" });
    const forced = await page.evaluate(() => matchMedia("(forced-colors: active)").matches);
    await openSyntheticDrawing(page, "u05-look.svg", SVG);
    const shot = async (file, what, extra = {}) => {
      const relative = `runs/${tag}/${mode}/${vp.name}/${file}`;
      mkdirSync(dirname(join(packageDir, relative)), { recursive: true });
      await page.screenshot({ path: join(packageDir, relative) });
      out.captures.push({ mode, viewport: vp.name, file: relative, what, forcedColorsMatches: forced, ...extra });
    };
    let n = 0;
    for (const path of SCREENS) {
      for (const label of path) { await page.getByRole("button", { name: label, exact: true }).first().click(); await page.waitForTimeout(700); }
      n += 1; await shot(`${String(n).padStart(2, "0")}-${path.join("-").replace(/[^a-z0-9]+/gi, "").toLowerCase()}.png`, "the " + path.join(" > ") + " screen");
    }
    if (mode === "forced-colors") {
      await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(700);
      await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
      for (let i = 1; i <= 4; i++) {
        await page.keyboard.press("Tab"); await page.waitForTimeout(250);
        const active = await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const s = getComputedStyle(e); return { tag: e.tagName.toLowerCase(), name: (e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30), outline: s.outlineStyle + " " + s.outlineWidth + " " + s.outlineColor }; });
        await shot(`tab-${i}-takeoff.png`, "keyboard focus after Tab " + i + " on Takeoff", { focused: active });
      }
    }
    await context.close();
  }
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `looks-${tag}.json`), asciiJson(out) + String.fromCharCode(10));
console.log("looks: " + out.captures.length + " captures; forced colors matched in " + out.captures.filter((c) => c.mode === "forced-colors" && c.forcedColorsMatches).length + " of " + out.captures.filter((c) => c.mode === "forced-colors").length);
