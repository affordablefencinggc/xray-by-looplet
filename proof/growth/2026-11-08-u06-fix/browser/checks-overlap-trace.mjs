// U-06 fixes (2026-11-08): TRACE of the overlap the U-06 analysis found on Checks > Review issues at phone width (finding (e); the chief said: trace first and report, do not fix). Look only: the only things done to the app are
// the cited journey's own touch taps up to a traced run (open a synthetic drawing, calibrate, lock the scale, trace a 20 m run) and one tap on the Checks tab; nothing is saved, sent or deleted, and no source file is edited.
// What it records at each width: the boxes of the review workspace, of its two panels (.review-blockers, .review-decisions), of the last readiness item (a button) and of the heading that follows, how much they overlap, the
// computed style of every ancestor from the last item up to the workspace, and, for each candidate cause, the overlap again after a style rule is INJECTED on top of the served code (page.addStyleTag), so that the cause is
// named by what removes the overlap and not by reading the CSS.
// Usage: node checks-overlap-trace.mjs <baseUrl> --tag=<name> [--widths=390,360,414]      writes checks-overlap-trace-<tag>.json next to this file and captures in ../runs/checks-<tag>/
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const here = import.meta.dirname;
const packageDir = dirname(here);
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const widths = (argv.find((a) => a.startsWith("--widths="))?.slice(9) ?? "390,360,414,834").split(",").map(Number);
const heights = { 834: 1112, 414: 896, 390: 844, 375: 812, 360: 740, 320: 568 };
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const W = 240, H = 120;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '"><title>Synthetic pointer source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/><line x1="20" y1="100" x2="120" y2="100" stroke="#173b38" stroke-width="2"/><line x1="20" y1="20" x2="220" y2="20" stroke="#173b38" stroke-width="2"/></svg>';
const HYPOTHESES = {
  "H0 nothing injected": "",
  "H1 panels min-height: auto instead of 100%": ".review-workspace .review-blockers, .review-workspace .review-decisions { min-height: auto !important; }",
  "H2 workspace overflow: visible": ".review-workspace { overflow: visible !important; }",
  "H3 readiness buttons height: auto": ".review-blockers li button { height: auto !important; min-height: 0 !important; }",
  "H4 workspace rows auto-sized (grid-auto-rows: auto; align-content: start)": ".review-workspace { grid-auto-rows: auto !important; align-content: start !important; }",
};

// In the page: measure the overlap between the readiness list and what follows it.
const MEASURE = () => {
  const r = (el) => { const b = el.getBoundingClientRect(); return { top: +b.top.toFixed(1), bottom: +b.bottom.toFixed(1), left: +b.left.toFixed(1), right: +b.right.toFixed(1), height: +b.height.toFixed(1) }; };
  const overlapY = (a, b) => Math.max(0, +(Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)).toFixed(1));
  const ws = document.querySelector(".review-workspace");
  if (!ws) return { found: false };
  const blockers = ws.querySelector(".review-blockers"), decisions = ws.querySelector(".review-decisions");
  const items = blockers ? [...blockers.querySelectorAll("li")] : [];
  const lastItem = items[items.length - 1], lastButton = lastItem?.querySelector("button") ?? lastItem;
  const headings = decisions ? [...decisions.querySelectorAll("h1, h2, h3, h4, strong")].slice(0, 4).map((h) => ({ text: (h.textContent || "").trim().slice(0, 40), tag: h.tagName.toLowerCase(), ...r(h) })) : [];
  const first = headings[0];
  const cs = (el) => { const s = getComputedStyle(el); return { el: el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : ""), display: s.display, position: s.position, height: s.height, minHeight: s.minHeight, maxHeight: s.maxHeight, overflowY: s.overflowY, alignSelf: s.alignSelf, gridTemplateRows: s.gridTemplateRows === "none" ? "none" : s.gridTemplateRows.split(" ").slice(0, 4).join(" "), ...r(el) }; };
  const chain = [];
  for (let el = lastButton; el && el !== ws.parentElement; el = el.parentElement) chain.push(cs(el));
  const buttonBox = lastButton ? r(lastButton) : null;
  const contentBottom = lastButton ? Math.max(...[...lastButton.querySelectorAll("*")].map((c) => c.getBoundingClientRect().bottom), lastButton.getBoundingClientRect().bottom) : null;
  return {
    found: true, innerWidth,
    workspace: r(ws), blockers: blockers ? r(blockers) : null, decisions: decisions ? r(decisions) : null,
    readinessItems: items.length, lastItemText: (lastButton?.textContent || "").trim().replace(/\s+/g, " ").slice(0, 80), lastButton: buttonBox, lastButtonContentBottom: contentBottom === null ? null : +contentBottom.toFixed(1),
    headings,
    overlapButtonVsFirstHeading: buttonBox && first ? overlapY(buttonBox, first) : null,
    overlapBlockersVsDecisions: blockers && decisions ? overlapY(r(blockers), r(decisions)) : null,
    blockersOverflowsItsBox: blockers ? +(blockers.scrollHeight - blockers.clientHeight).toFixed(1) : null,
    chain,
  };
};

const out = { schema: "xray.u06-fix.checks-overlap-trace/v1", tag, baseUrl, startedAt: new Date().toISOString(), widths: [], captures: [] };
const browser = await chromium.launch({ headless: true });
for (const width of widths) {
  const height = heights[width] ?? 800;
  const mobile = width < 800;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: mobile ? 2 : 1, hasTouch: true, isMobile: mobile });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2200);
  const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, W, H]);
  const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
  const tap = async (target) => { await target.scrollIntoViewIfNeeded(); const box = await target.boundingBox(); assert.ok(box, "visible"); await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(500); };
  const press = (name, opts = {}) => tap(page.getByRole("button", { name, ...opts }).first());
  const pointAt = async (pt) => { const p = await toScreen(pt); await page.touchscreen.tap(p.x, p.y); await page.waitForTimeout(300); };
  const entry = { viewport: width + "x" + height, journey: "completed", hypotheses: [] };
  try {
    await openSyntheticDrawing(page, "u06-pointer.svg", SVG);
    await press("Takeoff", { exact: true });
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
    await page.waitForTimeout(1500);
    await focusSheet();
    await page.getByPlaceholder("e.g. 5.4").fill("10");
    await press("Pick two points", { exact: true });
    await focusSheet();
    await pointAt([20, 100]); await pointAt([120, 100]);
    await press("Lock scale", { exact: true });
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked, null, { timeout: 15_000 });
    await press(/^Run/);
    await focusSheet();
    await pointAt([20, 20]); await pointAt([220, 20]);
    await press("Finish trace", { exact: true });
    await page.waitForTimeout(800);
  } catch (error) { entry.journey = "stopped: " + String(error?.message ?? error).split("\n")[0].slice(0, 160); }
  try {
    await press("Checks", { exact: true });
    await page.waitForTimeout(900);
    for (const [name, css] of Object.entries(HYPOTHESES)) {
      let handle = null;
      if (css) handle = await page.addStyleTag({ content: css });
      await page.waitForTimeout(250);
      const m = await page.evaluate(MEASURE);
      if (!entry.base) entry.base = { ...m };
      entry.hypotheses.push({ name, overlapButtonVsFirstHeading: m.overlapButtonVsFirstHeading, overlapBlockersVsDecisions: m.overlapBlockersVsDecisions, blockersOverflowsItsBox: m.blockersOverflowsItsBox, workspaceHeight: m.workspace?.height, blockersHeight: m.blockers?.height, decisionsTop: m.decisions?.top, lastButtonBottom: m.lastButton?.bottom, lastButtonContentBottom: m.lastButtonContentBottom });
      if (name.startsWith("H0") || name.startsWith("H1")) {
        await page.evaluate(() => document.querySelector(".review-workspace")?.scrollIntoView({ block: "start" }));
        await page.evaluate(() => { const last = [...document.querySelectorAll(".review-blockers li")].pop(); last?.scrollIntoView({ block: "center" }); });
        await page.waitForTimeout(250);
        const relative = `runs/checks-${tag}/${width}x${height}-${name.split(" ")[0].toLowerCase()}.png`;
        mkdirSync(dirname(join(packageDir, relative)), { recursive: true });
        await page.screenshot({ path: join(packageDir, relative) });
        out.captures.push(relative);
      }
      if (handle) await handle.evaluate((el) => el.remove());
    }
  } catch (error) { entry.checks = "stopped: " + String(error?.message ?? error).split("\n")[0].slice(0, 200); }
  out.widths.push(entry);
  const b = entry.base;
  console.log(`[${entry.viewport}] journey ${entry.journey}; ` + (b?.found ? `${b.readinessItems} readiness item(s); last: "${b.lastItemText}"; button ${b.lastButton?.top}..${b.lastButton?.bottom} (${b.lastButton?.height} px) vs first heading "${b.headings[0]?.text}" at ${b.headings[0]?.top}..${b.headings[0]?.bottom}; overlap ${b.overlapButtonVsFirstHeading} px; panels overlap ${b.overlapBlockersVsDecisions} px` : "no review workspace found (" + (entry.checks ?? "") + ")"));
  for (const h of entry.hypotheses) console.log(`      ${h.name}: button-vs-heading overlap ${h.overlapButtonVsFirstHeading} px, panels overlap ${h.overlapBlockersVsDecisions} px, blockers box ${h.blockersHeight} px, scrollHeight over box ${h.blockersOverflowsItsBox} px`);
  await context.close();
}
await browser.close();
out.finishedAt = new Date().toISOString();
writeFileSync(join(here, `checks-overlap-trace-${tag}.json`), asciiJson(out) + String.fromCharCode(10));
