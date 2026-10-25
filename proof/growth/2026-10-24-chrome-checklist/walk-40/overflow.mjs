// Walk 40: does a long description or unit push the priced worksheet sideways? Fresh profile, synthetic plan, one typed line with an ordinary
// description, then one with 300 characters and no spaces, then one with a 40-character unit. After each: page and middle-column overflow, and a capture
// with nothing scrolled sideways. Headless Chromium. Usage: node overflow.mjs <baseUrl> <outDir> <width> <height>
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const [baseUrl, outDir, w, h] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const tag = +w > 1000 ? "desktop" : "tablet";
const PLAN = join(resolve(import.meta.dirname, "..", "..", "..", ".."), "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf");
const browser = await chromium.launch({ headless: true });
const out = { viewport: { width: +w, height: +h }, steps: [] };
try {
  const page = await (await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 })).newPage(); page.setDefaultTimeout(30000);
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(1500);
  const [ch] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]); await ch.setFiles(PLAN); await page.waitForTimeout(3500);
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click(); await page.waitForTimeout(1500);
  const sec = page.locator('section[aria-label="Project price books"]'); await sec.getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(500);
  const measure = () => page.evaluate(() => { const scrollers = [...document.querySelectorAll("*")].filter((e) => e.scrollWidth > e.clientWidth + 1 && ["auto", "scroll"].includes(getComputedStyle(e).overflowX)).map((e) => ({ el: e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.split(" ")[0] : ""), clientWidth: e.clientWidth, scrollWidth: e.scrollWidth }));
    return { pageScrollWidth: document.documentElement.scrollWidth, innerWidth, pageOverflowPx: document.documentElement.scrollWidth - innerWidth, sidewaysScrollers: scrollers.slice(0, 5) }; });
  for (const [name, what, unit] of [["ordinary", "Walls", "m"], ["300-chars-no-spaces", "D".repeat(300), "m"], ["40-char-unit", "Long unit", "u".repeat(40)]]) {
    const d = sec.locator('details:has(> summary:has-text("Price a line with your own rate"))').first(); if (!(await d.evaluate((x) => x.open))) await d.locator("> summary").click();
    const f = page.locator("form[data-typed-rate]"); await f.getByLabel("What is it", { exact: true }).fill(what); await f.getByLabel("Quantity", { exact: true }).fill("10"); await f.getByLabel("Unit", { exact: true }).fill(unit); await f.getByLabel("Your rate for one unit (AUD)", { exact: true }).fill("85");
    await f.getByRole("button", { name: "Add priced line", exact: true }).click(); await page.waitForTimeout(1000);
    await page.evaluate(() => { document.querySelectorAll("*").forEach((e) => { if (e.scrollLeft) e.scrollLeft = 0; }); }); const head = sec.locator("h3, h4").last(); await head.evaluate((e) => e.scrollIntoView({ block: "center", inline: "nearest" })); await page.evaluate(() => { document.querySelectorAll("*").forEach((e) => { if (e.scrollLeft) e.scrollLeft = 0; }); });
    const shot = `w40-overflow-${name}-${tag}.png`; await page.screenshot({ path: join(outDir, shot) });
    out.steps.push({ name, descriptionLength: what.length, unitLength: unit.length, ...(await measure()), shot }); console.log(tag, name, JSON.stringify(out.steps.at(-1)).slice(0, 300));
  }
} catch (e) { out.error = e.message.slice(0, 300); console.log("ERROR", out.error); }
finally { writeFileSync(join(outDir, `overflow-${tag}.json`), JSON.stringify(out, null, 2) + "\n"); await browser.close(); }
