// U-05 fixes F2, F4, F1 (2026-11-10): the phone look (390x844, touch, device scale 2; LOOK ONLY, nothing is saved, sent or deleted). The two fixes that are not width-limited are F2 (opacity removed: applies at every width) and F4 (forced colors: applies at every width);
// F1 is scoped to 941 px and wider by its media query, so at a phone width it must change nothing: the toggle must sit where it sat (it was never under the launcher at phone width: the launcher takes the right half of the bottom row below 941 px).
// Per screen, normal colours: the diagnostics toggle box, the launcher box, the covered area, the 5x5 grid and the element at the toggle's centre; the effective opacity (the product up the ancestors) and colour of the two F2 texts where they are on the screen.
// Per screen, forced colors: the computed ::after of the current main tab, the current sub-tab and (Settings) the pressed skin choice (content, position, border), and a capture of the screen to look at.
// This is the plain-viewport phone look the multi-view-audit frame cannot give this app headless (memory: reference-multi-view-audit-frame-xray); it is not a device test.
// Usage: node phone-look.mjs <baseUrl> --tag=<name>     writes phone-look-<tag>.json and captures under phone-look-<tag>/
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const tipRun = argv.includes("--tip");
const TIP = "126d1248e";
const repoRoot = join(here, "..", "..", "..", "..");
// --tip: the tip's style sheets are served to the page by route override (the same method as f1-reach.mjs), so the phone look has a controlled before
const NL = String.fromCharCode(10), BS = String.fromCharCode(92), Q = String.fromCharCode(34);
const gitShow = (path) => execFileSync("git", ["show", TIP + ":" + path], { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const swapCss = (text, css) => { const a = text.indexOf("const __vite__css = "), b = text.indexOf(NL + "__vite__updateStyle"); return a < 0 || b < 0 ? null : text.slice(0, a) + "const __vite__css = " + JSON.stringify(css) + text.slice(b); };
const dropClearance = (text) => { const startKey = ".workspace-rails .workspace-diagnostics[data-expanded=" + BS + Q + "false" + BS + Q + "] .workspace-diagnostics-bar {" + BS + "n    justify-content: flex-start;"; const i = text.indexOf(startKey); if (i < 0) return null; const media = text.lastIndexOf("@media (min-width: 941px) {", i); const endKey = "margin-right: 0;" + BS + "n  }" + BS + "n}"; const j = text.indexOf(endKey, i); if (media < 0 || j < 0) return null; return text.slice(0, media) + text.slice(j + endKey.length); };
const MODULES = tipRun ? [
  { name: "workflowNavigation.css", pattern: "**/src/studio/workflowNavigation.css*", rewrite: (t) => swapCss(t, gitShow("src/studio/workflowNavigation.css")) },
  { name: "sheetsLayout.css", pattern: "**/src/studio/sheetsLayout.css*", rewrite: (t) => swapCss(t, gitShow("src/studio/sheetsLayout.css")) },
  { name: "adjustableTopRow.css", pattern: "**/src/studio/adjustableTopRow.css*", rewrite: (t) => swapCss(t, gitShow("src/studio/adjustableTopRow.css")) },
  { name: "styles.css (clearance rules cut out)", pattern: "**/src/styles.css*", rewrite: dropClearance },
] : [];
const served = Object.fromEntries(MODULES.map((m) => [m.name, 0]));
const capDir = join(here, `phone-look-${tag}`); mkdirSync(capDir, { recursive: true });
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const SCREENS = [
  { name: "Drawings", path: ["Drawings"] }, { name: "Takeoff", path: ["Takeoff"] }, { name: "Design", path: ["Design"] },
  { name: "Visualise", path: ["Visualise"] }, { name: "Estimate", path: ["Estimate"] }, { name: "Checks", path: ["Checks"] }, { name: "Settings", path: ["Settings"] },
];
const MEASURE = () => {
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
  const toggle = document.querySelector("button.workspace-diagnostics-toggle"), launcher = document.querySelector("button.live-assistant-launcher");
  let hits = null, centre = null, covered = null;
  if (toggle) {
    const r = toggle.getBoundingClientRect(); hits = 0;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const e = document.elementFromPoint(r.x + (r.width * (i + 0.5)) / 5, r.y + (r.height * (j + 0.5)) / 5); if (e && (e === toggle || toggle.contains(e))) hits++; }
    const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); centre = e ? (e === toggle || toggle.contains(e) ? "toggle" : (String(e.className).slice(0, 40) || e.tagName)) : null;
    if (launcher) { const l = launcher.getBoundingClientRect(); const w = Math.min(r.right, l.right) - Math.max(r.x, l.x), h = Math.min(r.bottom, l.bottom) - Math.max(r.y, l.y); covered = w > 0 && h > 0 ? Math.round(w * h) : 0; }
  }
  const opacity = (el) => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return Math.round(o * 1000) / 1000; };
  const text = (sel) => { const e = document.querySelector(sel); return e ? { box: box(e), effectiveOpacity: opacity(e), color: getComputedStyle(e).color, fontSize: getComputedStyle(e).fontSize, text: (e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40) } : null; };
  const frame = (sel) => { const e = document.querySelector(sel); if (!e) return null; const a = getComputedStyle(e, "::after"); return { box: box(e), position: getComputedStyle(e).position, after: { content: a.content, position: a.position, border: `${a.borderTopWidth} ${a.borderTopStyle} ${a.borderTopColor}`, inset: `${a.top} ${a.right} ${a.bottom} ${a.left}` } }; };
  return {
    toggle: box(toggle), launcher: box(launcher), coveredArea: covered, gridHitsOf25: hits, elementAtToggleCentre: centre,
    sizeHandleHint: text(".size-handle-hint"), topRowContains: text(".top-row-contains"),
    docScrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
    frames: { mainTab: frame(".workflow-nav button[aria-current]"), subTab: frame(".workflow-context button[aria-current]"), skin: frame('.settings-actions .pill[aria-pressed="true"]') },
  };
};
const out = { schema: "xray.u05.fix-phone-look/v1", tag, baseUrl, startedAt: new Date().toISOString(), results: [] };
const browser = await chromium.launch({ headless: true });
for (const mode of ["normal", "forced-colors"]) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, ...(mode === "forced-colors" ? { forcedColors: "active", colorScheme: "light" } : {}) });
  for (const m of MODULES) {
    await context.route(m.pattern, async (route) => {
      const response = await route.fetch(); const text = await response.text(); const body = m.rewrite(text);
      const headers = { ...response.headers() }; delete headers["content-length"]; delete headers["content-encoding"];
      if (body && body !== text) served[m.name]++;
      await route.fulfill({ response, body: body ?? text, headers });
    });
  }
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openSyntheticDrawing(page, "u05-phone.svg", SVG);
  for (const s of SCREENS) {
    for (const label of s.path) { await page.getByRole("button", { name: label, exact: true }).first().tap(); await page.waitForTimeout(700); }
    await page.waitForTimeout(400);
    const m = await page.evaluate(MEASURE);
    const file = `${mode}-${s.name.toLowerCase()}.png`;
    await page.screenshot({ path: join(capDir, file) });
    out.results.push({ mode, screen: s.name, capture: file, ...m });
    const f = m.frames;
    console.log(`[${mode} 390x844] ${s.name.padEnd(10)} toggle ${m.toggle ? m.toggle.join(",") : "none"} launcher ${m.launcher ? m.launcher.join(",") : "none"} covered ${m.coveredArea} grid ${m.gridHitsOf25}/25 top "${m.elementAtToggleCentre}" | hint opacity ${m.sizeHandleHint ? m.sizeHandleHint.effectiveOpacity : "-"} contains opacity ${m.topRowContains ? m.topRowContains.effectiveOpacity : "-"} | frames main ${f.mainTab ? f.mainTab.after.border : "-"} sub ${f.subTab ? f.subTab.after.border : "-"} skin ${f.skin ? f.skin.after.border : "-"} | scrollW ${m.docScrollWidth}/${m.innerWidth}`);
  }
  await context.close();
}
await browser.close();
out.tipRun = tipRun; out.served = served;
if (tipRun) console.log("modules served rewritten (both contexts together): " + JSON.stringify(served));
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `phone-look-${tag}.json`), asciiJson(out) + "\n");
console.log("wrote phone-look-" + tag + ".json");
