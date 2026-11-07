// Exploration probe 4 (wk-b12, 2026-11-07): draw one real wall with the pointer, rename the design in the Inspector, then Load demonstration over it (the replace confirm).
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:8128/";
const out = new URL("./out/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
const vp = process.argv.includes("--tablet") ? { name: "tablet", width: 834, height: 1112 } : { name: "desktop", width: 1280, height: 800 };
const { page } = await bootPage(browser, vp, base, errors);
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
await page.getByRole("button", { name: "Design", exact: true }).first().click();
await page.waitForTimeout(1500);
const info = async () => squash(await page.evaluate(() => document.querySelector(".architect-header")?.innerText ?? ""));
console.log("header0:", await info());
const svgs = await page.evaluate(() => [...document.querySelectorAll("svg")].map((s, i) => ({ i, cls: s.getAttribute("class"), label: s.getAttribute("aria-label"), r: (({ x, y, width, height }) => [Math.round(x), Math.round(y), Math.round(width), Math.round(height)])(s.getBoundingClientRect()) })).filter((s) => s.r[2] > 300));
console.log("big svgs:", JSON.stringify(svgs));
await page.getByRole("button", { name: "Wall", exact: true }).first().click();
const box = svgs.find((s) => /arch|canvas|plan/i.test((s.cls || "") + (s.label || ""))) ?? svgs[0];
const [x, y, w, h] = box.r;
await page.mouse.move(x + w * 0.3, y + h * 0.4); await page.waitForTimeout(150);
await page.mouse.click(x + w * 0.3, y + h * 0.4); await page.waitForTimeout(300);
await page.mouse.move(x + w * 0.5, y + h * 0.4); await page.waitForTimeout(150);
await page.mouse.click(x + w * 0.5, y + h * 0.4); await page.waitForTimeout(300);
await page.keyboard.press("Escape"); await page.waitForTimeout(500);
console.log("header after wall:", await info());
await page.screenshot({ path: out + vp.name + "-30-wall-drawn.png" });
await page.getByRole("button", { name: "Select", exact: true }).first().click();
for (const [fx, fy] of [[0.15, 0.8], [0.8, 0.85], [0.85, 0.15]]) {
  await page.mouse.move(x + w * fx, y + h * fy); await page.waitForTimeout(150);
  await page.mouse.click(x + w * fx, y + h * fy); await page.waitForTimeout(500);
  const n = await page.getByLabel("Design name").count();
  console.log("blank click", fx, fy, "-> Design name inputs", n, "| header:", await info());
  if (n) break;
}
console.log("labels:", JSON.stringify(await page.evaluate(() => [...document.querySelectorAll("label")].map((l) => l.textContent.trim().slice(0, 40)).slice(0, 60))));
console.log("inspector text:", squash(await page.evaluate(() => (document.querySelector(".architect-inspector,[aria-label*='nspector']")?.innerText ?? "NO INSPECTOR").slice(0, 600))));
const nameInput = page.getByLabel("Design name");
console.log("Design name input count", await nameInput.count());
if (await nameInput.count()) { await nameInput.fill("My real house plan"); await nameInput.blur(); await page.waitForTimeout(600); }
console.log("header after rename:", await info());
await page.getByRole("button", { name: "Load demonstration", exact: true }).click();
await page.waitForTimeout(1200);
const dlg = await page.evaluate(() => [...document.querySelectorAll('[role="dialog"],[role="alertdialog"],dialog')].map((d) => d.innerText.slice(0, 400)));
console.log("dialogs:", JSON.stringify(dlg.map(squash)));
const btns = await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] button,[role="alertdialog"] button,dialog button')].map((b) => b.textContent.trim()));
console.log("dialog buttons:", JSON.stringify(btns));
await page.screenshot({ path: out + vp.name + "-31-replace-confirm.png" });
console.log("errors", JSON.stringify(errors));
await browser.close();
