// U-05 fix F4 (2026-11-10), PROTOTYPE: which cue for the current tab, the current sub-tab and the pressed skin choice in forced colors (Windows high contrast) works without changing the layout and without hiding the keyboard ring?
// Each candidate is injected as a style tag into the page (the source is not touched), in a forced-colors context, and measured: (1) the boxes of every button of the group before and after (a change of the layout shows),
// (2) the pixel cue of the current control against an inactive sibling (the same method as forced-cues.mjs: the mean colour of the four 3 px edge strips and of the corner, largest channel difference), (3) a capture of the
// current control with keyboard focus on it, to look at (does the browser's focus ring still show beside the cue?). Look only: nothing is saved, sent or deleted.
// Usage: node proto-forced-cue.mjs <baseUrl> --tag=<name>     writes proto-forced-cue-<tag>.json and the captures under proto-forced-cue-<tag>/
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const capDir = join(here, `proto-forced-cue-${tag}`); mkdirSync(capDir, { recursive: true });
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const GROUPS = [
  { name: "main workflow tabs (Takeoff)", path: ["Takeoff"], selector: ".workflow-main-tabs button" },
  { name: "Checks tab (current)", path: ["Checks"], selector: ".workflow-nav button.workflow-checks, .workflow-main-tabs button" },
  { name: "Takeoff sub-tabs (Measure)", path: ["Takeoff"], selector: ".workflow-context-controls button" },
  { name: "Settings skin (Cream)", path: ["Settings"], selector: ".settings-actions button" },
];
// candidate cues, as CSS text
const GROUP_SELECTORS = ".workflow-nav button[aria-current], .workflow-context button[aria-current], .settings-actions .pill[aria-pressed=\"true\"]";
const CANDIDATES = {
  none: "",
  "pseudo-frame": `@media (forced-colors: active) { ${GROUP_SELECTORS} { position: relative; } ${GROUP_SELECTORS.split(", ").map((s) => s + "::after").join(", ")} { content: ""; position: absolute; inset: 0; border: 2px solid Highlight; border-radius: inherit; pointer-events: none; box-sizing: border-box; } }`,
  "outline-inside": `@media (forced-colors: active) { ${GROUP_SELECTORS} { outline: 2px solid Highlight; outline-offset: -2px; } }`,
  "border-2px": `@media (forced-colors: active) { ${GROUP_SELECTORS} { border: 2px solid Highlight; } }`,
};
const STRIP = 3;
const COMPARE = async ([a64, b64]) => {
  const load = async (b64) => { const blob = await (await fetch("data:image/png;base64," + b64)).blob(); const bmp = await createImageBitmap(blob); const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bmp, 0, 0); return { w: bmp.width, h: bmp.height, x }; };
  const A = await load(a64), B = await load(b64);
  const mean = (img, x0, y0, w, h) => { const d = img.x.getImageData(Math.max(0, x0), Math.max(0, y0), Math.max(1, Math.min(w, img.w - x0)), Math.max(1, Math.min(h, img.h - y0))).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } return [r / n, g / n, b / n]; };
  const diff = (p, q) => Math.round(Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2])));
  const parts = { bottom: (i) => mean(i, 0, i.h - 3, i.w, 3), top: (i) => mean(i, 0, 0, i.w, 3), left: (i) => mean(i, 0, 0, 3, i.h), right: (i) => mean(i, i.w - 3, 0, 3, i.h), corner: (i) => mean(i, 2, 2, 5, 5) };
  const out = {}; for (const [k, f] of Object.entries(parts)) out[k] = diff(f(A), f(B));
  return out;
};
const out = { schema: "xray.u05.proto-forced-cue/v1", tag, baseUrl, startedAt: new Date().toISOString(), results: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of viewports) {
  for (const [cname, css] of Object.entries(CANDIDATES)) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, forcedColors: "active", colorScheme: "light" });
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const page = await context.newPage();
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await openSyntheticDrawing(page, "u05-proto.svg", SVG);
    let lastPath = "";
    for (const g of GROUPS) {
      const key = g.path.join(">");
      if (key !== lastPath) { for (const label of g.path) { await page.getByRole("button", { name: label, exact: true }).first().click(); await page.waitForTimeout(700); } lastPath = key; }
      const boxes = () => page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; }), g.selector);
      const before = await boxes();
      const tagHandle = css ? await page.addStyleTag({ content: css }) : null;
      await page.waitForTimeout(300);
      const after = await boxes();
      const layoutChanged = JSON.stringify(before) !== JSON.stringify(after);
      const items = page.locator(g.selector);
      const n = await items.count();
      const states = [];
      for (let i = 0; i < n; i++) { const el = items.nth(i); if (!(await el.isVisible())) continue; const s = await el.evaluate((e) => ["aria-current", "aria-pressed", "aria-selected", "aria-checked"].some((a) => e.hasAttribute(a) && e.getAttribute(a) !== "false")); states.push({ i, on: s }); }
      const current = states.find((s) => s.on), other = states.filter((s) => !s.on);
      const row = { viewport: vp.name, candidate: cname, group: g.name, buttons: states.length, layoutChanged };
      if (!current) { row.skipped = "no current element"; out.results.push(row); console.log(`[${vp.name} ${cname}] ${g.name}: skipped (no current)`); if (tagHandle) await tagHandle.evaluate((e) => e.remove()); continue; }
      const a = (await items.nth(current.i).screenshot()).toString("base64");
      const cmp = [];
      for (const o of other.slice(0, 2)) { const b = (await items.nth(o.i).screenshot()).toString("base64"); cmp.push(await page.evaluate(COMPARE, [a, b])); }
      const max = {}; for (const k of ["bottom", "top", "left", "right", "corner"]) max[k] = cmp.length ? Math.max(...cmp.map((c) => c[k])) : null;
      row.edgeAndCornerDifference = max;
      // the keyboard ring on the current control: press Tab once so that the page is in keyboard mode, then focus the control and capture it with 12 px around it
      await page.keyboard.press("Tab");
      await items.nth(current.i).focus();
      await page.waitForTimeout(150);
      const box = await items.nth(current.i).boundingBox();
      const clip = { x: Math.max(0, box.x - 12), y: Math.max(0, box.y - 12), width: box.width + 24, height: box.height + 24 };
      const file = `${vp.name}-${cname}-${g.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-focused.png`;
      await page.screenshot({ path: join(capDir, file), clip });
      row.focusedCapture = file;
      row.focusRing = await items.nth(current.i).evaluate((e) => { const cs = getComputedStyle(e); return { outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, outlineOffset: cs.outlineOffset, focusVisible: e.matches(":focus-visible") }; });
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      out.results.push(row);
      console.log(`[${vp.name} ${cname.padEnd(14)}] ${g.name.padEnd(30)} layout ${layoutChanged ? "CHANGED" : "same"} cue ${JSON.stringify(max)} ring ${JSON.stringify(row.focusRing)}`);
      if (tagHandle) await tagHandle.evaluate((e) => e.remove());
    }
    await context.close();
  }
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `proto-forced-cue-${tag}.json`), JSON.stringify(out, null, 2) + "\n");
console.log("wrote proto-forced-cue-" + tag + ".json");
