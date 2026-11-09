// Probe (not evidence): where the labelled sample network (HVAC) and the sample cuts (roofing) are, and what they say.
import { chromium } from "playwright";
import { bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";
const browser = await chromium.launch({ headless: true });
const errors = [];
const { context, page } = await bootPage(browser, { name: "desktop-1280x800", width: 1280, height: 800 }, "http://127.0.0.1:8128/", errors);
await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click(); await page.waitForTimeout(1200);
const sub = page.getByRole("button", { name: /Industry worksheets|Worksheets/ });
console.log("subtab buttons:", (await page.getByLabel("Main workflow").locator("xpath=ancestor::*[1]").innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 160));
const sum = page.locator('summary[aria-label="Industry worksheets"]');
console.log("industry summary count:", await sum.count());
if (!(await sum.count())) {
  const tabs = await page.locator("button").allInnerTexts(); console.log("buttons:", tabs.filter((t) => t.length < 40).slice(0, 60).join(" | "));
}
await sum.first().scrollIntoViewIfNeeded().catch(() => {}); await sum.first().click().catch((e) => console.log("click summary failed", String(e).slice(0, 100))); await page.waitForTimeout(700);
const sel = page.locator('select[aria-label="Industry worksheet"]');
console.log("select count:", await sel.count(), "options:", (await sel.locator("option").allInnerTexts()).map((o) => o.slice(0, 30)).join(" | "));
await sel.selectOption("hvac"); await page.waitForTimeout(800);
const start = page.getByRole("button", { name: "Start with labelled sample network" });
console.log("sample button:", await start.count());
await start.click(); await page.waitForTimeout(800);
const body = (await page.locator(".industry-workbench").innerText()).replace(/\s+/g, " ");
console.log("HVAC text (head):", body.slice(0, 700));
console.log("evidence select value:", await page.getByLabel("Network evidence").inputValue(), "| reference:", await page.getByLabel("Network source reference").inputValue());
console.log("result line:", (await page.locator("strong", { hasText: /Sample network|Declared network/ }).allInnerTexts()).join(" // "));
await sel.selectOption("roofing"); await page.waitForTimeout(900);
const roof = (await page.locator(".industry-workbench").innerText()).replace(/\s+/g, " ");
console.log("Roofing text (head):", roof.slice(0, 500));
const cut = page.getByRole("button", { name: "Sample cuts" });
console.log("sample cuts button:", await cut.count());
await context.close(); await browser.close();
