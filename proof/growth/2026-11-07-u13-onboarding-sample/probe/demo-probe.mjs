// Exploration probe 2 (wk-b12, 2026-11-07): Design > Load demonstration on a fresh project: what is stored, what is on screen, what can a person do with it.
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { snapshotStorage, diffSnapshots } from "../../2026-11-06-i13-i14/browser/lib.mjs";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:8128/";
const out = new URL("./out/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
const vp = process.argv.includes("--tablet") ? { name: "tablet", width: 834, height: 1112 } : { name: "desktop", width: 1280, height: 800 };
const { page } = await bootPage(browser, vp, base, errors);
const s0 = await snapshotStorage(page);
await page.getByRole("button", { name: "Design", exact: true }).first().click();
await page.waitForTimeout(1500);
const subs = await page.evaluate(() => [...document.querySelectorAll('nav[aria-label="Workspace tools"] button')].map((b) => b.textContent.trim() + (b.getAttribute("aria-current") === "page" ? "*" : "")));
console.log("Design sub-tabs", JSON.stringify(subs));
const s0b = await snapshotStorage(page);
console.log("after opening Design (no click): changed keys", JSON.stringify(diffSnapshots(s0, s0b)));
const btns = async () => clean(JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim()).filter(Boolean).slice(0, 140))));
console.log("buttons before:", (await btns()).slice(0, 1800));
await page.screenshot({ path: out + vp.name + "-10-design-before.png" });
await page.getByRole("button", { name: "Load demonstration", exact: true }).click();
await page.waitForTimeout(1800);
const confirmText = await page.evaluate(() => (document.querySelector('[role="dialog"],[role="alertdialog"]')?.innerText ?? "").slice(0, 300));
console.log("dialog after click:", JSON.stringify(clean(confirmText)));
const s1 = await snapshotStorage(page);
const d = diffSnapshots(s0, s1);
console.log("storage diff after Load demonstration:", JSON.stringify(d));
const ls = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => /architect|design/i.test(k)).map((k) => [k, localStorage.getItem(k).length + " bytes; name=" + (localStorage.getItem(k).match(/"name":"([^"]{0,60})"/) || [])[1] + "; has demonstration=" + /demonstration/i.test(localStorage.getItem(k))])));
console.log("architect keys:", JSON.stringify(ls));
const body = clean(await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ");
console.log("body:", body.slice(0, 700));
await page.screenshot({ path: out + vp.name + "-11-design-after.png" });
console.log("buttons after:", (await btns()).slice(0, 1800));
for (const t of ["Takeoff", "Estimate", "Visualise", "Checks", "Drawings"]) {
  await page.getByRole("button", { name: t, exact: true }).first().click();
  await page.waitForTimeout(1200);
  const text = clean(await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ");
  const hits = [...text.matchAll(/[^.|]{0,70}(demonstration|Courtyard|sample|example)[^.|]{0,70}/gi)].map((m) => m[0].trim());
  console.log("TAB after demo:", t, JSON.stringify(hits.slice(0, 6)));
}
console.log("errors", JSON.stringify(errors));
await browser.close();
