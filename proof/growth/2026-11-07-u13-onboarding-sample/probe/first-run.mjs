// Exploration probe (wk-b12, 2026-11-07): what does a first run on EMPTY storage store, and what does the app call a sample?
// Reads only. Not part of the proof journey.
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { snapshotStorage } from "../../2026-11-06-i13-i14/browser/lib.mjs";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:8128/";
const out = new URL("./out/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
const vp = process.argv.includes("--tablet") ? { name: "tablet", width: 834, height: 1112 } : { name: "desktop", width: 1280, height: 800 };
const { page } = await bootPage(browser, vp, base, errors);
const snap = await snapshotStorage(page);
console.log("databases", JSON.stringify(snap.databases));
console.log("ls keys", Object.keys(snap.ls));
console.log("idb keys", Object.keys(snap.idb));
const ls = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k).slice(0, 600)])));
for (const [k, v] of Object.entries(ls)) console.log("LS", k, "=>", clean(v).slice(0, 400));
await page.screenshot({ path: out + vp.name + "-01-first-run.png" });
const tabs = ["Drawings", "Takeoff", "Design", "Visualise", "Estimate", "Checks"];
for (const t of tabs) {
  await page.getByRole("button", { name: t, exact: true }).first().click();
  await page.waitForTimeout(900);
  const text = clean(await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ");
  const hits = [...text.matchAll(/[^.|]{0,60}(sample|example|demo|Crown Wharf|Caroline|Ruffles)[^.|]{0,60}/gi)].map((m) => m[0].trim());
  console.log("TAB", t, "len", text.length, "hits:", JSON.stringify(hits));
}
await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
await page.waitForTimeout(800);
const subs = await page.evaluate(() => [...document.querySelectorAll('nav[aria-label="Workspace tools"] button')].map((b) => b.textContent.trim()));
console.log("Workspace tools", JSON.stringify(subs));
await page.screenshot({ path: out + vp.name + "-02-visualise.png" });
// Project dialog
await page.getByRole("button", { name: /^Project/ }).first().click();
await page.waitForTimeout(900);
const dlg = clean(await page.evaluate(() => (document.querySelector('[role="dialog"]') ?? document.body).innerText)).replace(/\s+/g, " ");
console.log("PROJECT DIALOG:", dlg.slice(0, 1800));
await page.screenshot({ path: out + vp.name + "-03-project-dialog.png" });
console.log("errors", JSON.stringify(errors));
await browser.close();
