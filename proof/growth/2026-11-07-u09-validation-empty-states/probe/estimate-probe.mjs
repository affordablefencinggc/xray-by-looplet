// Exploration probe 2 (wk-b12, 2026-11-07): where the Estimate empty sentence is on a first run. Reads only.
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";
const browser = await chromium.launch({ headless: true });
const { page } = await bootPage(browser, { name: "desktop", width: 1280, height: 800 }, process.argv[2] ?? "http://127.0.0.1:8128/", []);
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1500);
let text = squash(await page.evaluate(() => document.body.innerText));
console.log("has 'Keep supplier pricing in one place':", text.includes("Keep supplier pricing in one place"), "| has sentence:", text.includes("Import a supplier sheet, check its columns"));
const i = text.indexOf("Price books"); console.log(text.slice(i, i + 700));
const btns = await page.evaluate(() => [...document.querySelectorAll('section[aria-label="Project price books"] button')].map((b) => b.textContent.trim()).slice(0, 14));
console.log("price book buttons:", JSON.stringify(btns));
const sec = page.locator('section[aria-label="Project price books"]');
console.log("section count", await sec.count(), "details open?", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("details")].map((d) => d.open + ":" + (d.querySelector("summary")?.textContent ?? "").trim().slice(0, 40)).slice(0, 12))));
await browser.close();
