// Exploration probe 6 (wk-b12, 2026-11-07): why does Checks read differently after Load demonstration, and where is the Wall 5 button?
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8128/";
const browser = await chromium.launch({ headless: true });
const errors = [];
const { page } = await bootPage(browser, { name: "desktop", width: 1280, height: 800 }, base, errors);
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const body = async () => squash(await page.evaluate(() => document.body.innerText));
const tab = async (n) => { await page.getByRole("button", { name: n, exact: true }).first().click(); await page.waitForTimeout(900); };
await tab("Checks"); const c0 = await body();
await tab("Design"); await page.waitForTimeout(800);
await page.getByRole("button", { name: "Load demonstration", exact: true }).click(); await page.waitForTimeout(1800);
await tab("Checks"); const c1 = await body();
const a = c0.split(" "), b = c1.split(" ");
let i = 0; while (i < a.length && a[i] === b[i]) i++;
console.log("Checks before len", a.length, "after len", b.length, "first difference at word", i);
console.log("BEFORE:", a.slice(Math.max(0, i - 12), i + 40).join(" "));
console.log("AFTER :", b.slice(Math.max(0, i - 12), i + 60).join(" "));
await page.screenshot({ path: new URL("./out/desktop-50-checks-after-demo.png", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1") });
await tab("Design"); await page.waitForTimeout(800);
const info = await page.evaluate(() => [...document.querySelectorAll("button")].filter((b) => /^Wall \d|^D01|^W01/.test(b.textContent.trim())).map((b) => ({ t: b.textContent.trim(), visible: !!(b.offsetParent), hiddenAncestor: (() => { let e = b; while (e) { const s = getComputedStyle(e); if (s.display === "none" || s.visibility === "hidden" || e.hasAttribute("hidden") || e.getAttribute("aria-hidden") === "true") return e.tagName + "." + (e.className || "").toString().slice(0, 40); e = e.parentElement; } return null; })(), parent: b.parentElement?.className?.toString().slice(0, 50), rect: (({ x, y, width, height }) => [Math.round(x), Math.round(y), Math.round(width), Math.round(height)])(b.getBoundingClientRect()) })));
console.log("wall buttons:", JSON.stringify(info));
console.log("errors", JSON.stringify(errors));
await browser.close();
