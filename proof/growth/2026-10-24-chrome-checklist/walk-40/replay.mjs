// Walk 40: the fresh-owner pricing route found on desktop (plan in, Estimate, Priced worksheet, type one line), replayed at a given size with a fresh
// profile, recording controls on screen, headings, messages, the form's field sizes and a capture at each step. Synthetic printed-scale plan only.
// Usage: node replay.mjs <baseUrl> <outDir> <width> <height>
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const [baseUrl, outDir, w, h] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const tag = +w > 1000 ? "desktop" : "tablet";
const PLAN = join(resolve(import.meta.dirname, "..", "..", "..", ".."), "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf");
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 })).newPage(); page.setDefaultTimeout(30000);
const log = [], steps = [];
page.on("pageerror", (e) => log.push(e.message.slice(0, 200))); page.on("console", (m) => { if (m.type() === "error") log.push("console: " + m.text().slice(0, 200)); });
const screen = () => page.evaluate(() => {
  const onScreen = (e) => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false; const t = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))); return !!t && (t === e || e.contains(t) || t.contains(e)); };
  const controls = [...document.querySelectorAll("button, [role=tab], a[href], select, summary")].filter(onScreen);
  return { controlsOnScreen: controls.length, headings: [...document.querySelectorAll("h1,h2,h3")].filter(onScreen).map((e) => e.textContent.trim().slice(0, 60)), messages: [...document.querySelectorAll("[role=alert],[role=status]")].filter(onScreen).map((e) => e.textContent.replace(/\s+/g, " ").trim().slice(0, 160)).filter(Boolean), pageOverflowPx: document.documentElement.scrollWidth - innerWidth };
});
let i = 0;
async function step(name, clicks, fields, fn) {
  i++; const t0 = Date.now(); let error = null, data = null;
  try { data = (await fn()) ?? null; await page.waitForTimeout(700); } catch (e) { error = e.message.slice(0, 300); }
  const s = await screen().catch(() => null); const shot = `w40-route-${String(i).padStart(2, "0")}-${name}-${tag}.png`; await page.screenshot({ path: join(outDir, shot) }).catch(() => {});
  steps.push({ step: i, name, clicks, typedFields: fields, ms: Date.now() - t0, error, data, ...s, shot }); console.log(tag, i, name, error ? "ERROR " + error.slice(0, 120) : "ok");
}
const sec = () => page.locator('section[aria-label="Project price books"]');
const form = () => page.locator("form[data-typed-rate]");
try {
  await step("open-app", 0, 0, async () => { await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(1500);
    return { guidePriceStep: await page.evaluate(() => (document.body.innerText.match(/Price it[^\n]*\n[^\n]*/) ?? [""])[0].replace(/\n/g, " | ")) }; });
  await step("open-drawing", 1, 0, async () => { const [ch] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]); await ch.setFiles(PLAN); await page.waitForTimeout(3500); });
  await step("estimate", 1, 0, async () => { await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click(); await page.waitForTimeout(1500);
    return { typedRateFormOnFirstEstimateScreen: await form().count(), mentionsTyping: await sec().evaluate((e) => /own rate|type/i.test(e.innerText)) }; });
  await step("priced-worksheet", 1, 0, async () => { await sec().getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(500); await form().scrollIntoViewIfNeeded();
    return { fields: await form().locator("input, select, button").evaluateAll((es) => es.filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return { name: (e.labels?.[0]?.textContent ?? e.textContent ?? "").trim().slice(0, 30), height: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right) }; })) }; });
  await step("type-and-add", 1, 4, async () => { const f = form(); await f.getByLabel("What is it", { exact: true }).fill("Walls"); await f.getByLabel("Quantity", { exact: true }).fill("22.13"); await f.getByLabel("Unit", { exact: true }).fill("m"); await f.getByLabel("Your rate for one unit (AUD)", { exact: true }).fill("85");
    await f.getByRole("button", { name: "Add priced line", exact: true }).click(); await page.waitForTimeout(1000); return { strip: (await sec().innerText()).match(/\d+ priced lines?[^\n]*(\n[^\n]*){0,2}/)?.[0]?.replace(/\n/g, " | ") }; });
  await step("draft-quote-section", 2, 0, async () => { await page.getByRole("button", { name: "Draft quote", exact: true }).first().click(); await page.waitForTimeout(600); const s = page.locator("summary", { hasText: "Prepare a draft quote PDF" }).first(); if (!(await s.evaluate((x) => x.parentElement.open))) await s.click(); await page.waitForTimeout(500); });
} finally {
  writeFileSync(join(outDir, `replay-${tag}.json`), JSON.stringify({ baseUrl, viewport: { width: +w, height: +h }, steps, browserLog: log }, null, 2) + "\n");
  await browser.close();
}
