// Walk 37: the route found on desktop, replayed at a given size with a fresh profile, recording what is on screen at each step (controls on screen, headings,
// messages, a capture). The tablet run uses what was learned on desktop, so it measures the layout and the number of steps, not how long a stranger looks.
// Plans: Synthetic-Printed-Scale-Plan.pdf (main) and Plan-Style-A-Solid-Fill.pdf (a second plan opened with Add drawing at the end).
// Usage: node replay.mjs <baseUrl> <outDir> <width> <height>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const [baseUrl, outDir, w, h] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const tag = +w > 1000 ? "desktop" : "tablet";
const repo = "C:/repos/xray-engine-48";
const PLAN = `${repo}/proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf`, PLAN_A = `${repo}/proof/growth/2026-10-26-plan-styles/fixture/Plan-Style-A-Solid-Fill.pdf`;
const RATES = `${repo}/proof/growth/2026-10-24-chrome-checklist/walk-37/my-rates.csv`;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, acceptDownloads: true });
const page = await context.newPage(); page.setDefaultTimeout(45000);
const log = [], steps = [];
page.on("pageerror", (e) => log.push(e.message.slice(0, 200))); page.on("console", (m) => { if (m.type() === "error") log.push("console: " + m.text().slice(0, 200)); });
const screen = () => page.evaluate(() => {
  const onScreen = (e) => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false; const t = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))); return !!t && (t === e || e.contains(t) || t.contains(e)); };
  const controls = [...document.querySelectorAll("button, [role=tab], a[href], select, summary")].filter(onScreen);
  return { controlsOnScreen: controls.length, headings: [...document.querySelectorAll("h1,h2,h3")].filter(onScreen).map((e) => e.textContent.trim().slice(0, 60)), messages: [...document.querySelectorAll("[role=alert],[role=status]")].filter(onScreen).map((e) => e.textContent.replace(/\s+/g, " ").trim().slice(0, 160)).filter(Boolean) };
});
let i = 0;
async function step(name, clicks, fn) {
  i++; const t0 = Date.now(); let error = null, data = null;
  try { data = (await fn()) ?? null; await page.waitForTimeout(800); } catch (e) { error = e.message.slice(0, 300); }
  const s = await screen().catch(() => null); const shot = `w37-${String(i).padStart(2, "0")}-${name}-${tag}.png`; await page.screenshot({ path: join(outDir, shot) }).catch(() => {});
  steps.push({ step: i, name, clicks, ms: Date.now() - t0, error, data, ...s, shot }); console.log(tag, i, name, error ? "ERROR " + error.slice(0, 120) : "ok");
}
const click = (name, opts = {}) => page.getByRole("button", { name, exact: opts.exact ?? true }).first().click();
try {
  await step("open-app", 0, async () => { await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(1500); });
  await step("open-drawing", 1, async () => { const [ch] = await Promise.all([page.waitForEvent("filechooser"), click("Open drawing")]); await ch.setFiles(PLAN); await page.waitForTimeout(3500); });
  await step("visualise-3d", 1, async () => { await click("Visualise"); await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running" && s.getAttribute("data-live-status") !== "idle"; }, null, { timeout: 120000 }); await page.waitForTimeout(1500);
    return page.evaluate(() => { const c = document.querySelector("section.live-wireframe canvas"); const r = c?.getBoundingClientRect(); return { canvasTop: r ? Math.round(r.top) : null, canvasVisiblePx: r ? Math.round(Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0))) : 0, status: document.querySelector("section.live-wireframe .live-wireframe-status")?.textContent?.trim().slice(0, 120) }; }); });
  await step("takeoff", 1, async () => { await click("Takeoff"); await page.waitForTimeout(1500); });
  await step("apply-printed-scale", 3, async () => { await click("Apply printed scale"); await page.keyboard.type("100"); const b = page.getByRole("button", { name: "Apply printed scale", exact: true }); await b.nth((await b.count()) - 1).click(); await page.waitForTimeout(1200); });
  await step("quantities-and-components", 1, async () => { await click("Quantities & components"); await page.waitForTimeout(1500); });
  await step("measure-a-run", 2, async () => { await click("Measure"); await page.waitForTimeout(1000); await click("Measure a run"); await page.waitForTimeout(800);
    const svg = page.locator("svg[data-testid*=plan], .measure-plan svg, main svg").first(); return { planOnScreen: await page.evaluate(() => { const c = [...document.querySelectorAll("canvas, svg")].filter((e) => e.getBoundingClientRect().width > 300).map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }); return c.slice(0, 3); }) }; });
  await step("estimate", 1, async () => { await click("Estimate"); await page.waitForTimeout(1800); });
  await step("import-price-sheet", 8, async () => { const s = page.locator('section[aria-label="Project price books"]'); await s.getByRole("button", { name: "Import price sheet" }).click(); await s.locator('input[aria-label="Supplier price file"]').setInputFiles(RATES); await page.waitForTimeout(800);
    await s.getByLabel("Price book name", { exact: true }).fill("My rates"); await s.getByLabel("Supplier", { exact: true }).fill("Me"); await s.getByLabel("Currency code", { exact: true }).fill("AUD"); await s.locator("label:has-text('Tax basis') select").selectOption("exclusive");
    await s.getByLabel("Effective date", { exact: true }).fill("2026-10-26"); await s.getByLabel("Source reference", { exact: true }).fill("my own rates"); await s.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500); await s.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900); });
  await step("use-rate-type-quantity", 5, async () => { const s = page.locator('section[aria-label="Project price books"]'); await s.getByRole("button", { name: /^Library/ }).click(); await s.getByText(/^Browse 1 rate/).click(); await s.getByRole("button", { name: "Use rate" }).first().click(); await page.waitForTimeout(500);
    const pre = await s.getByLabel("Quantity (m)", { exact: true }).inputValue(); await s.getByLabel("Quantity (m)", { exact: true }).fill("22.13"); await s.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(1000);
    return { quantityPrefilled: pre, strip: (await page.locator("[data-testid=price-lines-summary]").innerText().catch(() => "")).replace(/\s+/g, " ") }; });
  await step("draft-quote-section", 3, async () => { await click("Go to sections"); await page.waitForTimeout(600); await click("Draft quote"); await page.waitForTimeout(800); await page.locator("summary", { hasText: "Prepare a draft quote PDF" }).first().click(); await page.waitForTimeout(800); });
  await step("download-draft-quote", 1, async () => { for (const [l, v] of [["Quote from", "Checker Builds (synthetic)"], ["Quote customer", "Synthetic client"], ["Quote reference", "Q-001"], ["Quote validity days", "30"], ["Quote site address", "Synthetic site"]]) await page.getByLabel(l, { exact: true }).fill(v);
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), click("Download draft quote PDF")]); const p = join(outDir, `quote-${tag}.pdf`); await dl.saveAs(p); return { file: dl.suggestedFilename(), bytes: readFileSync(p).length }; });
  await step("reload-next-day", 0, async () => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(2000); });
  await step("add-second-plan-A", 2, async () => { await click("Drawings"); await page.waitForTimeout(800); const [ch] = await Promise.all([page.waitForEvent("filechooser"), click("Add drawing")]); await ch.setFiles(PLAN_A); await page.waitForTimeout(3500); await click("Visualise"); await page.waitForTimeout(6000); return page.evaluate(() => document.querySelector("section.live-wireframe .live-wireframe-status")?.textContent?.trim().slice(0, 160)); });
} finally {
  writeFileSync(join(outDir, `replay-${tag}.json`), JSON.stringify({ baseUrl, viewport: { width: +w, height: +h }, steps, browserLog: log }, null, 2) + "\n");
  await browser.close();
}
