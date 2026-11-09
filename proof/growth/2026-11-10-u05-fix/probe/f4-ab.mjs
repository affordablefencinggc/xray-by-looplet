// U-05 fix F4 (2026-11-10): the same page with the tip's workflowNavigation.css and with the fixed one, side by side, in normal colours and in forced colors, at 1280x800 and 834x1112. The tip's sheet is served to the page by route override
// (the module is fetched from the dev server and its CSS string is swapped for `git show 126d1248e:src/studio/workflowNavigation.css`; no file of src/ is touched), the fixed sheet is served as it is. For each element of interest the script takes
// an element screenshot in both states and compares them byte for byte (sha256) and pixel by pixel (a canvas decodes both PNGs in the page and counts the pixels that differ, and where). The claim being tested:
//   normal colours: the two states are PIXEL-IDENTICAL for every element (the new rules are only inside @media (forced-colors: active), so nothing may change);
//   forced colors:  the current main tab, the current sub-tab and the pressed Settings skin choice DIFFER between the two states (the new frame), and no neighbour that is not current does.
// It also captures, in forced colors on the fixed sheet, the current control UNFOCUSED and FOCUSED (to look at: is the browser's focus ring still there beside the frame?), and records the controls' boxes in both states (the layout must not change).
// Look only: nothing is saved, sent or deleted. Usage: node f4-ab.mjs <baseUrl> --tag=<name>     writes f4-ab-<tag>.json and captures under f4-ab-<tag>/<viewport>/
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const repoRoot = join(here, "..", "..", "..", "..");
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const TIP = "126d1248e";
const capRoot = join(here, `f4-ab-${tag}`);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const NL = String.fromCharCode(10);
const tipCss = execFileSync("git", ["show", TIP + ":src/studio/workflowNavigation.css"], { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const swapCss = (text, css) => { const a = text.indexOf("const __vite__css = "), b = text.indexOf(NL + "__vite__updateStyle"); return a < 0 || b < 0 ? null : text.slice(0, a) + "const __vite__css = " + JSON.stringify(css) + text.slice(b); };
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
// the elements compared: a screen to open (clicks), a selector for the element to photograph, and what it is
const ELEMENTS = [
  { id: "main-tabs-takeoff", path: ["Takeoff"], selector: ".workflow-nav", what: "the main tab strip with Takeoff current" },
  { id: "sub-tabs-measure", path: ["Takeoff"], selector: ".workflow-context", what: "the Takeoff sub-tab strip with Measure current" },
  { id: "main-tabs-checks", path: ["Checks"], selector: ".workflow-nav", what: "the main tab strip with Checks current" },
  { id: "skin-choice", path: ["Settings"], selector: ".settings-actions", what: "the Settings skin choice with Cream pressed" },
];
const CURRENT = { "main-tabs-takeoff": ".workflow-main-tabs button[aria-current]", "sub-tabs-measure": ".workflow-context button[aria-current]", "main-tabs-checks": ".workflow-nav button[aria-current]", "skin-choice": '.settings-actions .pill[aria-pressed="true"]' };
const sha = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 16);
// in the page: decode two PNGs, count differing pixels (any channel by more than 0) and the bounding box of the differences
const DIFF = async ([a64, b64]) => {
  const load = async (b64) => { const blob = await (await fetch("data:image/png;base64," + b64)).blob(); const bmp = await createImageBitmap(blob); const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bmp, 0, 0); return { w: bmp.width, h: bmp.height, d: x.getImageData(0, 0, bmp.width, bmp.height).data }; };
  const A = await load(a64), B = await load(b64);
  if (A.w !== B.w || A.h !== B.h) return { sameSize: false, a: [A.w, A.h], b: [B.w, B.h] };
  let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) { const i = (y * A.w + x) * 4; if (A.d[i] !== B.d[i] || A.d[i + 1] !== B.d[i + 1] || A.d[i + 2] !== B.d[i + 2] || A.d[i + 3] !== B.d[i + 3]) { n++; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; } }
  return { sameSize: true, size: [A.w, A.h], differingPixels: n, bounds: n ? [x0, y0, x1, y1] : null };
};
const boxes = (page, selector) => page.evaluate((sel) => [...document.querySelectorAll(sel + " button")].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; }), selector);
const out = { schema: "xray.u05.fix-f4-ab/v1", tag, tip: TIP, baseUrl, startedAt: new Date().toISOString(), served: {}, results: [] };
const browser = await chromium.launch({ headless: true });
for (const mode of ["normal", "forced-colors"]) {
  for (const vp of viewports) {
    const shots = {}, layout = {};
    for (const state of ["tip", "fixed"]) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, ...(mode === "forced-colors" ? { forcedColors: "active", colorScheme: "light" } : {}) });
      await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
      let served = 0;
      if (state === "tip") {
        await context.route("**/src/studio/workflowNavigation.css*", async (route) => {
          const response = await route.fetch(); const text = await response.text(); const body = swapCss(text, tipCss);
          const headers = { ...response.headers() }; delete headers["content-length"]; delete headers["content-encoding"];
          if (body) served++;
          await route.fulfill({ response, body: body ?? text, headers });
        });
      }
      const page = await context.newPage();
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
      await page.waitForTimeout(2500);
      await openSyntheticDrawing(page, "u05-f4-ab.svg", SVG);
      // is the frame rule in the page's style sheets at all? (the fixed state has it, the tip state must not)
      const hasFrame = async () => page.evaluate(() => { const re = /\.workflow-nav button\[aria-current\]::after/; for (const s of document.querySelectorAll("style")) if (re.test(s.textContent)) return true; return false; });
      let lastPath = "";
      for (const el of ELEMENTS) {
        const key = el.path.join(">");
        if (key !== lastPath) { for (const label of el.path) { await page.getByRole("button", { name: label, exact: true }).first().click(); await page.waitForTimeout(700); } lastPath = key; }
        await page.mouse.move(2, 2); await page.waitForTimeout(150);
        const loc = page.locator(el.selector).first();
        const buf = await loc.screenshot();
        shots[state + "|" + el.id] = buf;
        layout[state + "|" + el.id] = await boxes(page, el.selector);
        const dir = join(capRoot, vp.name, mode); mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, `${state}-${el.id}.png`), buf);
        if (mode === "forced-colors" && state === "fixed") {
          // the current control, unfocused (above) and with keyboard focus: a capture of it with 10 px around
          await page.keyboard.press("Tab");
          await page.locator(CURRENT[el.id]).first().focus(); await page.waitForTimeout(150);
          const box = await page.locator(CURRENT[el.id]).first().boundingBox();
          await page.screenshot({ path: join(dir, `fixed-${el.id}-current-focused.png`), clip: { x: Math.max(0, box.x - 10), y: Math.max(0, box.y - 10), width: box.width + 20, height: box.height + 20 } });
          await page.evaluate(() => document.activeElement && document.activeElement.blur());
        }
      }
      out.served[`${mode}|${vp.name}|${state}`] = { moduleServedRewritten: served, frameRulePresentInPage: await hasFrame() };
      await context.close();
    }
    for (const el of ELEMENTS) {
      const a = shots["tip|" + el.id], b = shots["fixed|" + el.id];
      const row = { mode, viewport: vp.name, element: el.id, what: el.what, sha256Tip: sha(a), sha256Fixed: sha(b), byteIdentical: sha(a) === sha(b), layoutIdentical: JSON.stringify(layout["tip|" + el.id]) === JSON.stringify(layout["fixed|" + el.id]) };
      const page2 = await browser.newPage();
      row.pixels = await page2.evaluate(DIFF, [a.toString("base64"), b.toString("base64")]);
      await page2.close();
      out.results.push(row);
      console.log(`[${mode} ${vp.name}] ${el.id.padEnd(18)} bytes ${row.byteIdentical ? "IDENTICAL" : "differ"} | differing pixels ${row.pixels.sameSize ? row.pixels.differingPixels + (row.pixels.bounds ? " in " + row.pixels.bounds.join(",") : "") : "SIZE DIFFERS " + JSON.stringify(row.pixels)} | layout ${row.layoutIdentical ? "same boxes" : "BOXES DIFFER"}`);
    }
  }
}
await browser.close();
console.log("page state: " + JSON.stringify(out.served));
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `f4-ab-${tag}.json`), JSON.stringify(out, null, 2) + "\n");
console.log("wrote f4-ab-" + tag + ".json");
