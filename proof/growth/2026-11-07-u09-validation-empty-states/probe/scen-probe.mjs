// Exploration probe 6 (wk-b12, 2026-11-07): where is the Scenarios form once a priced line exists. Types only.
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";
const browser = await chromium.launch({ headless: true });
const { page } = await bootPage(browser, { name: "desktop", width: 1280, height: 800 }, process.argv[2] ?? "http://127.0.0.1:8128/", []);
await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1500);
const form = page.locator('form[aria-label="Price a line with your own rate"]').first();
await form.getByLabel("What is it", { exact: true }).fill("Posts"); await form.getByLabel("Quantity", { exact: true }).fill("12"); await form.getByLabel("Unit", { exact: true }).fill("m"); await form.getByLabel(/^Your rate for one unit/).fill("85");
await form.getByRole("button", { name: "Add priced line" }).click(); await page.waitForTimeout(1200);
const where = await page.evaluate(() => { const el = document.querySelector('[aria-label="Tender alternates and scenarios"]'); if (!el) return null; const chain = []; let e = el; while (e && e !== document.body) { if (e.tagName === "DETAILS") chain.push("details:" + (e.querySelector("summary")?.textContent ?? "").trim().slice(0, 40) + " open=" + e.open); e = e.parentElement; } return { chain, visible: !!el.offsetParent }; });
console.log("scenarios element:", JSON.stringify(where));
console.log("tabs:", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('section[aria-label="Project price books"] button')].map((b) => b.textContent.trim()).slice(0, 9))));
await browser.close();
