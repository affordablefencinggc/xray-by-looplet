// U-05 analysis diagnostic (2026-11-09): in the keyboard-only journey, Enter on the focused "Open drawing" button opened no file chooser within 8 s at 1280x800 (it did at 834x1112; and in the first run). Look only: no file is chosen.
// For each viewport: load the page, press Tab until "Open drawing" has focus, record what has focus (and whether it is disabled and where it is), listen for the browser's own file chooser, dialog and popup events and for console
// messages, press Enter and wait 4 s, then Space and wait 4 s, then (as a control, with the pointer) click the same button and wait 4 s. Prints and records every event.
// Usage: node diag-open-drawing.mjs <baseUrl> --tag=<name>      writes diag-open-drawing-<tag>.json next to this file
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const out = { schema: "xray.u05.diag-open-drawing/v1", tag, baseUrl, runs: [] };
const browser = await chromium.launch({ headless: true });
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const events = [];
  page.on("filechooser", () => events.push("filechooser"));
  page.on("dialog", (d) => { events.push("dialog:" + d.type()); void d.dismiss(); });
  page.on("popup", () => events.push("popup"));
  page.on("console", (m) => { if (["error", "warning"].includes(m.type())) events.push("console." + m.type() + ": " + m.text().slice(0, 100)); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);
  const info = () => page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return null; const r = e.getBoundingClientRect(); return { tag: e.tagName, text: (e.textContent || "").trim().slice(0, 30), cls: String(e.className).slice(0, 40), disabled: e.disabled === true, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; });
  const all = await page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => /^Open drawing$/.test((b.textContent || "").trim())).map((b) => { const r = b.getBoundingClientRect(); return { cls: String(b.className).slice(0, 40), disabled: b.disabled, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), visible: r.width > 0 && r.height > 0 }; }));
  let tabs = 0, active = null;
  for (; tabs < 60; tabs++) { await page.keyboard.press("Tab"); active = await info(); if (active && /^Open drawing$/.test(active.text)) { tabs += 1; break; } }
  const run = { viewport: vp.name, openDrawingButtons: all, tabsToReach: tabs, focused: active, afterEnter: null, afterSpace: null, afterClick: null };
  events.length = 0;
  await page.keyboard.press("Enter"); await page.waitForTimeout(4000); run.afterEnter = { events: [...events], focused: await info() };
  events.length = 0;
  await page.keyboard.press("Space"); await page.waitForTimeout(4000); run.afterSpace = { events: [...events], focused: await info() };
  events.length = 0;
  const btn = page.getByRole("button", { name: "Open drawing", exact: true }).first();
  await btn.click({ timeout: 5000 }).catch((e) => events.push("click failed: " + String(e.message).split("\n")[0].slice(0, 120)));
  await page.waitForTimeout(4000); run.afterClick = { events: [...events] };
  out.runs.push(run);
  console.log(`[${vp.name}] Open drawing buttons: ${JSON.stringify(all)}; reached after ${tabs} Tab(s) at ${JSON.stringify(active)}`);
  console.log(`   Enter -> ${JSON.stringify(run.afterEnter)}; Space -> ${JSON.stringify(run.afterSpace)}; pointer click -> ${JSON.stringify(run.afterClick)}`);
  await context.close();
}
await browser.close();
writeFileSync(join(here, `diag-open-drawing-${tag}.json`), asciiJson(out) + String.fromCharCode(10));
