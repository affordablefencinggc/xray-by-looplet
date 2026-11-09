// U-05 fix F1 (2026-11-10): can a person reach and use the diagnostics toggle ("Expand workspace diagnostics") after the fix? By keyboard (a real Tab walk, then Enter) at 1280x800 and 834x1112, with the mouse at 1280x800 and by a real touch tap
// at 834x1112 (a context with hasTouch and isMobile, page.touchscreen.tap). Per screen it records: whether the toggle is inside the viewport at rest; the element at the toggle's centre point; the number of Tab presses until focus is on it; a
// 5x5 grid of points over the focused toggle (how many hit the toggle itself: the test of the cited focus walk); its focus ring; what Enter, a click or a tap does (the strip's data-expanded goes false -> true -> false); and the same grid on the
// toggle of the OPENED strip. The strip is closed again after each screen (by keyboard if a tap could not), so that one screen's state never leaks into the next. Look only: the only state changed is the strip opening and closing; nothing is saved, sent or deleted.
// --tip: the page is served the integration tip's three style sheets instead of the fixed ones, by route override (no file of src/ is touched): workflowNavigation.css, sheetsLayout.css and adjustableTopRow.css as git show 126d1248e: gives them, and the
// two clearance rules cut out of the served styles.css module. That makes a controlled before/after from one server and one session. The run counts how many times each module was served rewritten, per viewport, and refuses to call itself a tip run if not.
// Usage: node f1-reach.mjs <baseUrl> --tag=<name> [--tip]     writes f1-reach-<tag>.json and captures under f1-reach-<tag>/
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const repoRoot = join(here, "..", "..", "..", "..");
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const tipRun = argv.includes("--tip");
const TIP = "126d1248e";
const capDir = join(here, `f1-reach-${tag}`); mkdirSync(capDir, { recursive: true });
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const SCREENS = [
  { name: "Drawings", path: ["Drawings"] }, { name: "Takeoff", path: ["Takeoff"] }, { name: "Design", path: ["Design"] },
  { name: "Design > Architectural workspace", path: ["Design", "Architectural workspace"] }, { name: "Visualise", path: ["Visualise"] },
  { name: "Estimate", path: ["Estimate"] }, { name: "Checks", path: ["Checks"] }, { name: "Settings", path: ["Settings"] },
];
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800, touch: false },
  { name: "tablet-834x1112", width: 834, height: 1112, touch: true },
];
const TOGGLE = "button.workspace-diagnostics-toggle";
const MAX_TABS = 400;
const NL = String.fromCharCode(10), BS = String.fromCharCode(92), Q = String.fromCharCode(34);
const gitShow = (path) => execFileSync("git", ["show", TIP + ":" + path], { cwd: repoRoot, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
// a Vite dev module for a style sheet is: const __vite__css = "<json string>" followed by a line starting __vite__updateStyle
const swapCss = (text, css) => { const a = text.indexOf("const __vite__css = "), b = text.indexOf(NL + "__vite__updateStyle"); return a < 0 || b < 0 ? null : text.slice(0, a) + "const __vite__css = " + JSON.stringify(css) + text.slice(b); };
// the two clearance rules, as they sit inside the served (JSON-escaped) styles.css text
const dropClearance = (text) => {
  const startKey = ".workspace-rails .workspace-diagnostics[data-expanded=" + BS + Q + "false" + BS + Q + "] .workspace-diagnostics-bar {" + BS + "n    justify-content: flex-start;";
  const i = text.indexOf(startKey); if (i < 0) return null;
  const media = text.lastIndexOf("@media (min-width: 941px) {", i);
  const endKey = "margin-right: 0;" + BS + "n  }" + BS + "n}";
  const j = text.indexOf(endKey, i); if (media < 0 || j < 0) return null;
  return text.slice(0, media) + text.slice(j + endKey.length);
};
const MODULES = tipRun ? [
  { name: "workflowNavigation.css", pattern: "**/src/studio/workflowNavigation.css*", rewrite: (t) => swapCss(t, gitShow("src/studio/workflowNavigation.css")) },
  { name: "sheetsLayout.css", pattern: "**/src/studio/sheetsLayout.css*", rewrite: (t) => swapCss(t, gitShow("src/studio/sheetsLayout.css")) },
  { name: "adjustableTopRow.css", pattern: "**/src/studio/adjustableTopRow.css*", rewrite: (t) => swapCss(t, gitShow("src/studio/adjustableTopRow.css")) },
  { name: "styles.css (clearance rules cut out)", pattern: "**/src/styles.css*", rewrite: dropClearance },
] : [];
const state = (page) => page.evaluate(() => { const f = document.querySelector("footer.workspace-diagnostics"); return f ? f.getAttribute("data-expanded") : null; });
const probe = (page) => page.evaluate((sel) => {
  const t = document.querySelector(sel); if (!t) return { present: false };
  const r = t.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
  const at = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === t || t.contains(e)); };
  let hits = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (at(r.x + (r.width * (i + 0.5)) / 5, r.y + (r.height * (j + 0.5)) / 5)) hits++;
  const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
  const top = document.elementFromPoint(cx, cy);
  const cs = getComputedStyle(t);
  const cover = top && !(top === t || t.contains(top)) ? (() => { const c = top.getBoundingClientRect(); return { tag: top.tagName, cls: String(top.className).slice(0, 50), label: top.getAttribute("aria-label") || top.getAttribute("title") || (top.textContent || "").trim().replace(/\s+/g, " ").slice(0, 30), box: [Math.round(c.x), Math.round(c.y), Math.round(c.width), Math.round(c.height)] }; })() : null;
  return { cover, present: true, box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], inViewport: r.y >= 0 && r.bottom <= vh && r.x >= 0 && r.right <= vw, gridHitsOf25: hits, topAtCentre: top ? (top === t || t.contains(top) ? "toggle" : (String(top.className).slice(0, 40) || top.tagName)) : null, outline: `${cs.outlineStyle} ${cs.outlineWidth}`, label: t.getAttribute("aria-label") };
}, TOGGLE);
const out = { schema: "xray.u05.fix-f1-reach/v1", tag, tipRun, baseUrl, startedAt: new Date().toISOString(), served: {}, results: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, ...(vp.touch ? { hasTouch: true, isMobile: true } : {}) });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const served = Object.fromEntries(MODULES.map((m) => [m.name, 0]));
  for (const m of MODULES) {
    await context.route(m.pattern, async (route) => {
      const response = await route.fetch(); const text = await response.text(); const body = m.rewrite(text);
      const headers = { ...response.headers() }; delete headers["content-length"]; delete headers["content-encoding"];
      if (body && body !== text) served[m.name]++;
      await route.fulfill({ response, body: body ?? text, headers });
    });
  }
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  await openSyntheticDrawing(page, "u05-f1-reach.svg", SVG);
  // a click that lands on the Live assistant launcher opens the assistant, which changes the layout of every later screen: it is closed again after each screen so that screens are compared in the same state
  const closeAssistant = async () => { const open = await page.evaluate(() => !!document.querySelector(".live-assistant.is-open")); if (!open) return false; await page.getByRole("button", { name: "Collapse live assistant" }).first().click(); await page.waitForTimeout(600); return true; };
  for (const s of SCREENS) {
    for (const label of s.path) { await page.getByRole("button", { name: label, exact: true }).first().click(); await page.waitForTimeout(700); }
    await closeAssistant();
    await page.waitForTimeout(400);
    const row = { viewport: vp.name, screen: s.name, atRest: await probe(page), stateAtRest: await state(page) };
    // keyboard: Tab until the toggle has focus (forward, capped; focus starts where the last click left it)
    let presses = 0, found = false;
    for (; presses < MAX_TABS; presses++) {
      await page.keyboard.press("Tab");
      if (await page.evaluate((sel) => document.activeElement && document.activeElement.matches(sel), TOGGLE)) { found = true; presses++; break; }
    }
    row.keyboard = { found, tabPresses: found ? presses : null };
    if (found) {
      row.keyboard.focused = await probe(page);
      const file = `${vp.name}-${s.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-toggle-focused.png`;
      await page.screenshot({ path: join(capDir, file), clip: { x: 0, y: Math.max(0, vp.height - 140), width: vp.width, height: 140 } });
      row.keyboard.capture = file;
      await page.keyboard.press("Enter"); await page.waitForTimeout(500); row.keyboard.afterEnter = await state(page);
      await page.keyboard.press("Enter"); await page.waitForTimeout(500); row.keyboard.afterSecondEnter = await state(page);
    }
    // the strip is closed from here on (keyboard if need be)
    const closeByKeyboard = async () => { if ((await state(page)) === "true") { await page.locator(TOGGLE).first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(500); } };
    await closeByKeyboard();
    // pointer: a mouse click (desktop) or a real touch tap (tablet), after scrolling the toggle into view if it is not in the viewport at rest (a person would scroll)
    const toggle = page.locator(TOGGLE).first();
    row.pointer = { kind: vp.touch ? "touch tap" : "mouse click", scrolledFirst: false };
    if (await toggle.count()) {
      if (!row.atRest.inViewport) { await toggle.scrollIntoViewIfNeeded(); row.pointer.scrolledFirst = true; await page.waitForTimeout(300); }
      const press = async (b) => { if (vp.touch) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(600); };
      const b = await toggle.boundingBox();
      row.pointer.topAtPoint = await page.evaluate(([x, y, sel]) => { const t = document.querySelector(sel); const e = document.elementFromPoint(x, y); return e ? (e === t || t.contains(e) ? "toggle" : (String(e.className).slice(0, 40) || e.tagName)) : null; }, [b.x + b.width / 2, b.y + b.height / 2, TOGGLE]);
      await press(b); row.pointer.afterFirst = await state(page);
      row.pointer.assistantOpenedByThePress = await page.evaluate(() => !!document.querySelector(".live-assistant.is-open"));
      if (row.pointer.assistantOpenedByThePress) { await closeAssistant(); await page.waitForTimeout(300); }
      row.pointer.openedToggle = await probe(page);
      const b2 = await page.locator(TOGGLE).first().boundingBox();
      await press(b2); row.pointer.afterSecond = await state(page);
      await closeByKeyboard(); row.pointer.closedAgainByKeyboard = (await state(page)) === "false";
      await page.evaluate(() => { for (const e of document.querySelectorAll("*")) if (e.scrollTop) e.scrollTop = 0; window.scrollTo(0, 0); });
    }
    out.results.push(row);
    const k = row.keyboard, p = row.pointer;
    console.log(`[${vp.name}] ${s.name.padEnd(34)} rest: ${row.atRest.present ? `box ${row.atRest.box.join(",")} inViewport ${row.atRest.inViewport} top "${row.atRest.topAtCentre}"` : "no toggle"} | keyboard: ${k.found ? `${k.tabPresses} Tabs, grid ${k.focused.gridHitsOf25}/25, ring ${k.focused.outline}, Enter ${row.stateAtRest}->${k.afterEnter}->${k.afterSecondEnter}` : "NOT REACHED in " + MAX_TABS} | ${p.kind}${p.scrolledFirst ? " (scrolled first)" : ""}: top "${p.topAtPoint ?? "-"}", ${p.afterFirst ?? "-"} -> ${p.afterSecond ?? "-"}; assistant opened by the press: ${p.assistantOpenedByThePress ?? "-"}; opened toggle grid ${p.openedToggle ? p.openedToggle.gridHitsOf25 + "/25 top " + p.openedToggle.topAtCentre + (p.openedToggle.cover ? ` (${p.openedToggle.cover.tag} "${p.openedToggle.cover.label}" ${p.openedToggle.cover.box.join(",")})` : "") : "-"}`);
  }
  out.served[vp.name] = served;
  if (tipRun) console.log(`[${vp.name}] modules served rewritten: ${JSON.stringify(served)}`);
  await context.close();
}
await browser.close();
if (tipRun) { const bad = viewports.filter((vp) => !out.served[vp.name]["workflowNavigation.css"] || !out.served[vp.name]["styles.css (clearance rules cut out)"]); if (bad.length) { console.log("TIP RUN NOT VALID: the navigation sheet or the clearance cut was not served rewritten at " + bad.map((v) => v.name).join(", ")); process.exitCode = 2; } }
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `f1-reach-${tag}.json`), JSON.stringify(out, null, 2) + "\n");
console.log("wrote f1-reach-" + tag + ".json");
