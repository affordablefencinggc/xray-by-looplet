// U-05 analysis (2026-11-09): when a control shows its state (current tab, pressed toggle), does the state survive forced colors? Measured on pixels, not on style names. Look only: no save, no send, no delete.
// For each group (the main workflow tabs, the Takeoff sub-tabs, the Snap toggle of the plan toolbar, the Design tool toggles, the Settings skin choice) the script takes a screenshot of the element that is current or pressed and of one
// sibling that is not, then compares, in the page (a canvas decodes the PNG, so no image library is needed): the mean colour of each of the four edge strips (3 px), and the colour of the top-left corner block. A strip or the corner that differs
// by more than 12 on any channel is a visible cue that is not text. It runs twice at each size: normal colours (the control: the cues should exist) and forced colors (which removes shadows and replaces the page's colours).
// A group where the normal run has a cue and the forced run has none loses its state indicator in forced colors (the text, and aria-current or aria-pressed for a screen reader, are unchanged; this is about the pixels).
// Usage: node forced-cues.mjs <baseUrl> --tag=<name>      writes forced-cues-<tag>.json next to this file
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/><line x1="20" y1="100" x2="120" y2="100" stroke="#173b38" stroke-width="2"/></svg>';
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
// where to look: the screen to open first, and the selector of the group's elements; the current one is the first with an aria state that is not "false"
const GROUPS = [
  { name: "main workflow tabs", path: ["Takeoff"], selector: ".workflow-main-tabs button" },
  { name: "Takeoff sub-tabs", path: ["Takeoff"], selector: ".workflow-context-controls button" },
  { name: "plan toolbar toggles (Snap)", path: ["Takeoff"], selector: ".canvas-toolbar button[aria-pressed]" },
  { name: "Design tools (Select, Wall, ...)", path: ["Design", "Architectural workspace"], selector: ".arch-toolbar button" },
  { name: "Design tabs (Drawing studio, ...)", path: ["Design", "Architectural workspace"], selector: "nav.arch-tabs button" },
  { name: "Settings skin (Cream, Charcoal)", path: ["Settings"], selector: ".settings-actions button" },
];
const STRIP = 3;
// runs in the page: decode two PNGs (base64) and compare the strips and the corner of the current one with the other one
const COMPARE = async ([a64, b64]) => {
  const load = async (b64) => { const blob = await (await fetch("data:image/png;base64," + b64)).blob(); const bmp = await createImageBitmap(blob); const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bmp, 0, 0); return { x, w: bmp.width, h: bmp.height }; };
  const A = await load(a64), B = await load(b64);
  const mean = (img, x0, y0, w, h) => { const d = img.x.getImageData(Math.max(0, x0), Math.max(0, y0), Math.max(1, Math.min(w, img.w - x0)), Math.max(1, Math.min(h, img.h - y0))).data; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } return [r / n, g / n, b / n]; };
  const diff = (p, q) => Math.round(Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2])));
  const parts = { bottom: (i) => mean(i, 0, i.h - 3, i.w, 3), top: (i) => mean(i, 0, 0, i.w, 3), left: (i) => mean(i, 0, 0, 3, i.h), right: (i) => mean(i, i.w - 3, 0, 3, i.h), corner: (i) => mean(i, 2, 2, 5, 5) };
  const out = {}; for (const [k, f] of Object.entries(parts)) out[k] = diff(f(A), f(B));
  return out;
};
const out = { schema: "xray.u05.forced-cues/v1", tag, baseUrl, startedAt: new Date().toISOString(), results: [] };
const browser = await chromium.launch({ headless: true });
for (const mode of ["normal", "forced-colors"]) {
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, ...(mode === "forced-colors" ? { forcedColors: "active", colorScheme: "light" } : {}) });
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const page = await context.newPage();
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await openSyntheticDrawing(page, "u05-cues.svg", SVG);
    let lastPath = "";
    for (const g of GROUPS) {
      const key = g.path.join(">");
      if (key !== lastPath) { for (const label of g.path) { await page.getByRole("button", { name: label, exact: true }).first().click(); await page.waitForTimeout(700); } lastPath = key; }
      const items = page.locator(g.selector);
      const n = await items.count();
      const states = [];
      for (let i = 0; i < n; i++) { const el = items.nth(i); if (!(await el.isVisible())) continue; const s = await el.evaluate((e) => ["aria-current", "aria-pressed", "aria-selected", "aria-checked"].some((a) => e.hasAttribute(a) && e.getAttribute(a) !== "false")); states.push({ i, on: s }); }
      const current = states.find((s) => s.on), other = states.filter((s) => !s.on);
      const row = { mode, viewport: vp.name, group: g.name, visible: states.length, current: current ? current.i : null };
      if (!current || other.length === 0) { row.skipped = "no current element or no inactive sibling on screen"; out.results.push(row); console.log(`[${mode} ${vp.name}] ${g.name}: skipped (${row.skipped})`); continue; }
      const a = (await items.nth(current.i).screenshot()).toString("base64");
      const cmp = [];
      for (const o of other.slice(0, 2)) { const b = (await items.nth(o.i).screenshot()).toString("base64"); cmp.push(await page.evaluate(COMPARE, [a, b])); }
      const max = {}; for (const k of ["bottom", "top", "left", "right", "corner"]) max[k] = Math.max(...cmp.map((c) => c[k]));
      row.edgeAndCornerDifference = max; row.visibleNonTextCue = Object.values(max).some((v) => v > 12);
      row.label = await items.nth(current.i).evaluate((e) => (e.getAttribute("aria-label") || e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24));
      out.results.push(row);
      console.log(`[${mode} ${vp.name}] ${g.name.padEnd(36)} current "${row.label}": ${JSON.stringify(max)} -> ${row.visibleNonTextCue ? "cue" : "NO PIXEL CUE"}`);
    }
    await context.close();
  }
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `forced-cues-${tag}.json`), asciiJson(out) + String.fromCharCode(10));
