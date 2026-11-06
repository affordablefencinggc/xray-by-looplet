// Exploration probe 7 (wk-b12, 2026-11-07): select and delete a wall of the demonstration; where does the word demonstration live in the saved design after a rename.
import { chromium } from "playwright";
import { bootPage, clean } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const base = process.argv[2] ?? "http://127.0.0.1:8128/";
const browser = await chromium.launch({ headless: true });
const errors = [];
const { page } = await bootPage(browser, { name: "desktop", width: 1280, height: 800 }, base, errors);
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const tab = async (n) => { await page.getByRole("button", { name: n, exact: true }).first().click(); await page.waitForTimeout(900); };
const header = async () => squash(await page.locator(".architect-header").first().innerText());
await tab("Design"); await page.waitForTimeout(800);
await page.getByRole("button", { name: "Load demonstration", exact: true }).click(); await page.waitForTimeout(1800);
const ids = await page.evaluate(() => [...document.querySelectorAll(".arch-design-tree button")].filter((b) => /^Wall \d$/.test(b.textContent.trim())).map((b) => [b.textContent.trim(), b.getAttribute("data-id")]));
console.log("tree ids", JSON.stringify(ids));
const svgEls = await page.evaluate((idList) => idList.map(([n, id]) => { const els = [...document.querySelectorAll("svg.architect-plan *")].filter((e) => [...e.attributes].some((a) => a.value === id)); return [n, els.map((e) => e.tagName + "[" + [...e.attributes].filter((a) => a.value === id).map((a) => a.name).join(",") + "]." + (e.getAttribute("class") || ""))]; }), ids);
console.log("svg elements per wall", JSON.stringify(svgEls));
const sel = await page.evaluate(() => [...new Set([...document.querySelectorAll("svg.architect-plan [class]")].map((e) => e.tagName + "." + e.getAttribute("class")))].slice(0, 40));
console.log("svg classes", JSON.stringify(sel));
const raw0 = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("xray:architect:v1:")); return localStorage.getItem(k); });
// rename via inspector after deselect
const hdr0 = await header(); console.log("header before delete:", hdr0.slice(0, 200));
if (await page.getByRole("button", { name: /^Delete selected/ }).count()) { await page.getByRole("button", { name: /^Delete selected/ }).first().click(); await page.waitForTimeout(900); console.log("dialogs after delete:", await page.locator('dialog[open],[role="dialog"]').count()); console.log("header after delete:", (await header()).slice(0, 200)); }
const raw1 = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("xray:architect:v1:")); return localStorage.getItem(k); });
const walls = JSON.parse(raw1).walls.length; console.log("stored walls", walls);
// rename
const svg = page.locator("svg.architect-plan").first(); await svg.scrollIntoViewIfNeeded(); const b = await svg.boundingBox();
await page.getByRole("button", { name: "Select", exact: true }).first().click();
for (const [fx, fy] of [[0.15, 0.8], [0.8, 0.85], [0.85, 0.15], [0.5, 0.92]]) { if (await page.getByLabel("Design name").count()) break; await page.mouse.move(b.x + b.width * fx, b.y + b.height * fy); await page.mouse.click(b.x + b.width * fx, b.y + b.height * fy); await page.waitForTimeout(500); }
const input = page.getByLabel("Design name"); console.log("name input", await input.count());
if (await input.count()) { await input.fill("Studio plan A"); await input.blur(); await page.waitForTimeout(900); }
console.log("header after rename:", (await header()).slice(0, 220));
const raw2 = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith("xray:architect:v1:") && !x.includes("history")); return localStorage.getItem(k); });
const re = /demonstration/gi; let m; const where = [];
while ((m = re.exec(raw2))) where.push(raw2.slice(Math.max(0, m.index - 60), m.index + 40).replace(/\s+/g, " "));
console.log("current record mentions demonstration", where.length, JSON.stringify(where.slice(0, 3)));
console.log("errors", JSON.stringify(errors));
await browser.close();
