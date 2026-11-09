// Narrow-width follow-up (F9, F10, F11 of the U-05 fixes; 2026-11-10): can a TOUCH user reach, open and close the diagnostics strip at 834x1112 and 390x844? Real taps (hasTouch and isMobile, page.touchscreen.tap), and NO scrolling: a person cannot scroll an overflow:hidden column,
// so a toggle that is not inside the viewport at rest is reported as unreachable, not scrolled to. Per screen: the closed toggle's box and whether it is inside the viewport, the element at its centre, a tap on it (does the strip open), the OPENED toggle's box and the element at its centre,
// a tap on that (does the strip close), the opened strip's bottom edge against the viewport. The strip is closed again by keyboard if a tap could not close it, so no screen's state leaks into the next. Look only: the only state changed is the strip opening and closing.
// --tip: the three new narrow blocks of src/studio/diagnosticsToggleClearance.css (@media (max-width: 940px), (max-width: 440px) and (min-width: 761px) and (max-width: 940px)) are cut out of the served styles.css module by route override (no file of src/ is touched), which is the tree as it was before this follow-up
// (the desktop F1 block stays). The run counts that the cut was served, per viewport, and refuses to call itself a tip run if not.
// Usage: node strip-touch.mjs <baseUrl> --tag=<name> [--tip] [--shots]     writes strip-touch-<tag>.json (ASCII) and, with --shots, captures of Takeoff closed and opened under strip-touch-<tag>/
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const tipRun = argv.includes("--tip"), shots = argv.includes("--shots");
const capDir = join(here, `strip-touch-${tag}`); if (shots) mkdirSync(capDir, { recursive: true });
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const viewports = [{ name: "tablet-834x1112", width: 834, height: 1112 }, { name: "phone-390x844", width: 390, height: 844 }];
const SCREENS = [
  { name: "Drawings", path: ["Drawings"] }, { name: "Takeoff", path: ["Takeoff"] }, { name: "Design", path: ["Design"] }, { name: "Visualise", path: ["Visualise"] },
  { name: "Estimate", path: ["Estimate"] }, { name: "Checks", path: ["Checks"] }, { name: "Settings", path: ["Settings"] },
  // Settings opened straight over Takeoff: the column keeps the Measure pane's zero padding there, which a first version of the Settings rule did not allow for
  { name: "Settings (over Takeoff)", path: ["Takeoff", "Settings"] },
];
const NL = String.fromCharCode(10), BS = String.fromCharCode(92);
const cutNarrowBlocks = (text) => {
  const key = ".workspace-rails .studio-main > .workspace-diagnostics {";
  const i = text.indexOf(key); if (i < 0) return null;
  const start = text.lastIndexOf("@media (max-width: 940px) {", i); if (start < 0) return null;
  const endKey = "- 12px);" + BS + "n  }" + BS + "n}"; // the end of the third and last new block (the tablet Settings cap)
  const e = text.indexOf(endKey, i); if (e < 0) return null;
  return text.slice(0, start) + text.slice(e + endKey.length);
};
const TOGGLE = "button.workspace-diagnostics-toggle";
const state = (page) => page.evaluate(() => document.querySelector("footer.workspace-diagnostics")?.getAttribute("data-expanded") ?? null);
const probe = (page) => page.evaluate((sel) => {
  const t = document.querySelector(sel); if (!t) return { present: false };
  const r = t.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
  let hits = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const e = document.elementFromPoint(r.x + (r.width * (i + 0.5)) / 5, r.y + (r.height * (j + 0.5)) / 5); if (e && (e === t || t.contains(e))) hits++; }
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const inViewport = r.x >= 0 && r.right <= vw && r.y >= 0 && r.bottom <= vh;
  const e = inViewport ? document.elementFromPoint(cx, cy) : null;
  const strip = document.querySelector("footer.workspace-diagnostics")?.getBoundingClientRect();
  return { present: true, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], inViewport, gridHitsOf25: hits, topAtCentre: !inViewport ? "outside the viewport" : (e === t || t.contains(e) ? "toggle" : ((e && String(e.className).slice(0, 40)) || (e && e.tagName))), stripBottom: strip ? Math.round(strip.bottom) : null, viewportHeight: vh };
}, TOGGLE);
const out = { schema: "xray.narrow-strip.touch/v1", tag, tipRun, baseUrl, startedAt: new Date().toISOString(), served: {}, results: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  let served = 0;
  if (tipRun) await context.route("**/src/styles.css*", async (route) => {
    const response = await route.fetch(); const text = await response.text(); const body = cutNarrowBlocks(text);
    const headers = { ...response.headers() }; delete headers["content-length"]; delete headers["content-encoding"];
    if (body && body !== text) served++;
    await route.fulfill({ response, body: body ?? text, headers });
  });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openSyntheticDrawing(page, "u05-touch.svg", SVG);
  const closeAssistant = async () => { if (await page.evaluate(() => !!document.querySelector(".live-assistant.is-open"))) { await page.getByRole("button", { name: "Collapse live assistant" }).first().tap(); await page.waitForTimeout(500); } };
  for (const s of SCREENS) {
    for (const label of s.path) { await page.getByRole("button", { name: label, exact: true }).first().tap(); await page.waitForTimeout(700); }
    await closeAssistant();
    await page.waitForTimeout(300);
    const row = { viewport: vp.name, screen: s.name, closed: await probe(page) };
    if (shots && s.name === "Takeoff") await page.screenshot({ path: join(capDir, `${vp.name}-takeoff-closed.png`), clip: { x: 0, y: Math.max(0, vp.height - 330), width: vp.width, height: 330 } });
    // 1. tap the closed toggle where it is (no scrolling)
    row.tapOpen = { attempted: false };
    if (row.closed.present && row.closed.inViewport) {
      const [x, y, w, h] = row.closed.box;
      await page.touchscreen.tap(x + w / 2, y + h / 2); await page.waitForTimeout(600); row.tapOpen = { attempted: true, stripNow: await state(page), assistantOpened: await page.evaluate(() => !!document.querySelector(".live-assistant.is-open")) };
      await closeAssistant();
    }
    // 2. if it is open (by the tap), tap the OPENED toggle; otherwise open it by keyboard only to measure the opened state (and say so)
    let openedBy = "tap";
    if ((await state(page)) !== "true") { openedBy = "keyboard (the tap did not open it or could not be made)"; await page.locator(TOGGLE).first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(600); }
    row.openedBy = openedBy;
    row.opened = await probe(page);
    if (shots && s.name === "Takeoff") await page.screenshot({ path: join(capDir, `${vp.name}-takeoff-opened.png`), clip: { x: 0, y: Math.max(0, vp.height - 330), width: vp.width, height: 330 } });
    row.tapClose = { attempted: false };
    if (row.opened.present && row.opened.inViewport) {
      const [x, y, w, h] = row.opened.box;
      await page.touchscreen.tap(x + w / 2, y + h / 2); await page.waitForTimeout(600); row.tapClose = { attempted: true, stripNow: await state(page) };
    }
    if ((await state(page)) === "true") { await page.locator(TOGGLE).first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(500); row.closedByKeyboardAfter = true; }
    out.results.push(row);
    const c = row.closed, o = row.opened;
    console.log(`[${vp.name}] ${s.name.padEnd(9)} closed toggle ${c.present ? JSON.stringify(c.box) : "none"} in viewport ${c.inViewport} top "${c.topAtCentre}" grid ${c.gridHitsOf25}/25 | tap opens: ${row.tapOpen.attempted ? row.tapOpen.stripNow + (row.tapOpen.assistantOpened ? " (ASSISTANT OPENED)" : "") : "NOT POSSIBLE (outside the viewport)"} | opened by ${row.openedBy.slice(0, 8)}: toggle ${JSON.stringify(o.box)} top "${o.topAtCentre}" grid ${o.gridHitsOf25}/25 strip bottom ${o.stripBottom}/${o.viewportHeight} | tap closes: ${row.tapClose.attempted ? row.tapClose.stripNow : "NOT POSSIBLE"}`);
  }
  out.served[vp.name] = served;
  if (tipRun) console.log(`[${vp.name}] the narrow blocks were cut from the served styles.css ${served} time(s)`);
  await context.close();
}
await browser.close();
if (tipRun && viewports.some((vp) => !out.served[vp.name])) { console.log("TIP RUN NOT VALID: the cut was not served at every size"); process.exitCode = 2; }
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `strip-touch-${tag}.json`), asciiJson(out) + "\n", "ascii");
