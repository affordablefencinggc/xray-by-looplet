// Probe 1: does X-Ray hide a React tree anywhere a person can take it? The hide hook (hide-hook.mjs) listens to every commit while the probe does what a person does:
// every workspace tab, the Design workspace with the demonstration design, the Before / proposed preview, Settings, the project menu, the commands palette, the Live assistant
// and its drawers, a rail resize with the real pointer. Then, in the SAME page, it mounts a tree under React's Activity and a Suspense boundary that suspends again (the positive
// control): the hook must report those, otherwise "no hidden subtree" would only mean the listener is blind.
//   node probe-app-hides-nothing.mjs [http://127.0.0.1:8128/] [--size=tablet]   > app-hides-nothing-desktop.json
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { hideHookInit } from "./hide-hook.mjs";

const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8128/";
const tablet = process.argv.includes("--size=tablet");
const viewport = tablet ? { width: 834, height: 1112 } : { width: 1280, height: 800 };
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
await context.addInitScript(hideHookInit);
const page = await context.newPage();
const errors = [], steps = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
await page.waitForTimeout(2500);

const state = () => page.evaluate(() => ({ strictAt: window.__strictAt, commits: window.__hideCommits(), hiddenNow: window.__hideEvents.at(-1)?.hidden.length ?? 0, hideEvents: window.__hideEvents.length }));
const step = async (label, fn) => { try { await fn(); await page.waitForTimeout(900); steps.push({ label, ...(await state()) }); } catch (e) { steps.push({ label, skipped: String(e.message).split("\n")[0].slice(0, 120) }); } };
const press = (name, opts = {}) => page.getByRole("button", { name, exact: opts.exact ?? true }).first().click({ timeout: 5000 });

await step("loaded", async () => {});
for (const pane of ["Takeoff", "Visualise", "Estimate", "Checks", "Drawings", "Design"]) await step("workspace tab " + pane, () => press(pane));
await step("Architectural workspace", () => press("Architectural workspace"));
await step("Load demonstration", () => page.getByRole("button", { name: "Load demonstration" }).click({ timeout: 5000 }));
await page.waitForTimeout(2500);
await step("open Before / proposed preview", () => page.locator("details.alteration-stage-preview > summary").click({ timeout: 5000 }));
await step("Settings", () => press("Settings"));
await step("Settings again (close)", () => press("Settings"));
await step("project menu", () => press("Project", { exact: true }));
await step("Escape", () => page.keyboard.press("Escape"));
await step("commands palette", () => page.keyboard.press("Control+K"));
await step("Escape", () => page.keyboard.press("Escape"));
await step("Live assistant open", () => page.locator("aside.live-assistant").getByRole("button").first().click({ timeout: 5000 }));
await step("Live assistant: every drawer button inside the panel", async () => {
  const panel = page.locator("aside.live-assistant");
  const names = await panel.getByRole("button").evaluateAll((els) => els.map((e) => (e.getAttribute("aria-label") || e.textContent || "").trim()).filter(Boolean).slice(0, 14));
  for (const name of names) { try { await panel.getByRole("button", { name, exact: true }).first().click({ timeout: 1500 }); await page.waitForTimeout(250); } catch { /* not clickable now */ } }
});
await step("rail resize with the real pointer", async () => {
  const seam = page.locator('[role="separator"], .rail-resizer, [class*="resizer"], [class*="seam"]').first();
  const box = await seam.boundingBox();
  if (!box) throw new Error("no rail seam found");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  for (let i = 1; i <= 8; i++) { await page.mouse.move(box.x + box.width / 2 + i * 6, box.y + box.height / 2); await page.waitForTimeout(20); }
  await page.mouse.up();
});
for (const pane of ["Drawings", "Design", "Visualise"]) await step("workspace tab " + pane + " (again)", () => press(pane));

const appResult = await state();
const appEvents = await page.evaluate(() => window.__hideEvents.slice());

// Positive control, in this same page: React's own hide (Activity) and a Suspense boundary that suspends over existing content.
const moduleSource = readFileSync(new URL("./mechanism-module.mjs", import.meta.url), "utf8");
const control = await page.evaluate(async (moduleSource) => {
  const urls = performance.getEntriesByType("resource").map((e) => e.name);
  const React = await import(urls.find((u) => /\/node_modules\/\.vite\/deps\/react\.js/.test(u))), dom = await import(urls.find((u) => /\/node_modules\/\.vite\/deps\/react-dom_client\.js/.test(u)));
  const mod = await import(URL.createObjectURL(new Blob([moduleSource], { type: "text/javascript" })));
  const before = window.__hideEvents.length;
  await mod.runMechanism(React.default ?? React, (dom.default ?? dom).createRoot ?? dom.createRoot);
  return { newEvents: window.__hideEvents.slice(before).map((e) => ({ commit: e.commit, hidden: e.hidden.map((h) => ({ below: h.below, chain: h.chain })) })) };
}, moduleSource);
const out = { viewport, app: { ...appResult, hiddenEventsDuringApp: appEvents.filter((e) => e.hidden.length > 0).length, everHidden: appEvents.some((e) => e.hidden.length > 0) }, steps, positiveControl: { reportedHiddenSubtrees: control.newEvents.filter((e) => e.hidden.length > 0).length, events: control.newEvents }, errors };
console.log(JSON.stringify(out, null, 2));
await browser.close();
