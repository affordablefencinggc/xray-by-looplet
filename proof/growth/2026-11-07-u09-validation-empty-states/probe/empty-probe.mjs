// Exploration probe (wk-b12, 2026-11-07): what each main screen says on a first run with nothing loaded, and what the Design screen's two views say. Reads only.
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";
const browser = await chromium.launch({ headless: true });
const { page } = await bootPage(browser, { name: "desktop", width: 1280, height: 800 }, process.argv[2] ?? "http://127.0.0.1:8128/", []);
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
for (const t of ["Drawings", "Takeoff", "Design", "Visualise", "Estimate", "Checks"]) {
  await page.getByRole("button", { name: t, exact: true }).first().click(); await page.waitForTimeout(1200);
  const text = squash(await page.evaluate(() => document.body.innerText));
  console.log("TAB", t, text.length, text.slice(text.indexOf(t === "Drawings" ? "Open a drawing" : t, 60) - 0, 600).slice(0, 420));
}
await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(800);
await page.getByRole("button", { name: "Source annotations", exact: true }).click(); await page.waitForTimeout(1000);
console.log("DESIGN > Source annotations:", squash(await page.evaluate(() => document.body.innerText)).slice(150, 700));
await browser.close();
