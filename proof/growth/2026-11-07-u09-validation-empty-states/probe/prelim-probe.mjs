// Exploration probe 5 (wk-b12, 2026-11-07): is the Preliminaries form still reachable and does it still carry the label the 2026-10-27 walk waits for? Reads and clicks only.
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";
const browser = await chromium.launch({ headless: true });
const { page } = await bootPage(browser, { name: "desktop", width: 1280, height: 800 }, process.argv[2] ?? "http://127.0.0.1:8128/", []);
await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1500);
const sec = page.locator('section[aria-label="Project price books"]');
const count = async (q) => await sec.locator(q).count();
console.log("before click: prelim region", await count('[aria-label="Preliminaries and site allowances"]'), "| tax label", await sec.getByLabel("Preliminary tax percent").count());
await sec.getByRole("button", { name: "Preliminaries", exact: true }).click(); await page.waitForTimeout(800);
console.log("after clicking Preliminaries: region", await count('[aria-label="Preliminaries and site allowances"]'), "| tax label", await sec.getByLabel("Preliminary tax percent").count(), "| visible", await sec.getByLabel("Preliminary tax percent").first().isVisible().catch(() => false));
console.log("labels in region:", JSON.stringify(await sec.locator('[aria-label="Preliminaries and site allowances"]').first().evaluate((r) => [...r.querySelectorAll("input,select,textarea,button")].map((e) => (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 40))).catch(() => null)));
await browser.close();
