// Walk 42: the fencer's route found on desktop, replayed at a given size with a fresh profile. Synthetic sketch only (fixture/Synthetic-Backyard-Fence-Sketch.pdf,
// 14 x 12 m yard, fence 12 + 14 + 12 = 38 m at 1:100). Open drawing, Measure it, apply the printed scale, trace the run, set Fencing / Pool barrier /
// 1.2 m / 2.4 m bays, two gates, two takeoff items, two typed rates, the draft quote PDF, a reload, then a 3 m longer run by dragging the end vertex.
// Records controls on screen, headings, messages and a capture at each step. Usage: node replay.mjs <baseUrl> <outDir> <width> <height>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const [baseUrl, outDir, w, h] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const tag = +w > 1000 ? "desktop" : "tablet";
const repo = resolve(import.meta.dirname, "..", "..", "..", "..");
const SKETCH = join(import.meta.dirname, "fixture", "Synthetic-Backyard-Fence-Sketch.pdf");
const { getDocument } = await import("file:///" + join(repo, "node_modules/pdfjs-dist/legacy/build/pdf.mjs").replace(/\\/g, "/"));
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, acceptDownloads: true })).newPage(); page.setDefaultTimeout(30000);
const log = [], steps = [];
page.on("pageerror", (e) => log.push(e.message.slice(0, 200))); page.on("console", (m) => { if (m.type() === "error") log.push("console: " + m.text().slice(0, 200)); });
page.on("dialog", (d) => { log.push("dialog accepted: " + d.message().slice(0, 120)); d.accept().catch(() => {}); });
const screen = () => page.evaluate(() => {
  const onScreen = (e) => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false; const t = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))); return !!t && (t === e || e.contains(t) || t.contains(e)); };
  const controls = [...document.querySelectorAll("button, [role=tab], a[href], select, summary")].filter(onScreen);
  return { controlsOnScreen: controls.length, headings: [...document.querySelectorAll("h1,h2,h3")].filter(onScreen).map((e) => e.textContent.trim().slice(0, 60)), messages: [...document.querySelectorAll("[role=alert],[role=status]")].filter(onScreen).map((e) => e.textContent.replace(/\s+/g, " ").trim().slice(0, 160)).filter(Boolean), pageOverflowPx: document.documentElement.scrollWidth - innerWidth };
});
let i = 0;
async function step(name, clicks, fields, fn) {
  i++; const t0 = Date.now(); let error = null, data = null;
  try { data = (await fn()) ?? null; await page.waitForTimeout(600); } catch (e) { error = e.message.slice(0, 300); }
  const s = await screen().catch(() => null); const shot = `w42-route-${String(i).padStart(2, "0")}-${name}-${tag}.png`; await page.screenshot({ path: join(outDir, shot) }).catch(() => {});
  steps.push({ step: i, name, clicks, typedFields: fields, ms: Date.now() - t0, error, data, ...s, shot }); console.log(tag, i, name, error ? "ERROR " + error.slice(0, 160) : "ok");
}
const sketchPx = async (x, y) => { const img = page.locator("img.document-source-page"); await img.evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); const r = await img.boundingBox(); return [Math.round(r.x + x * r.width / 297.01), Math.round(r.y + y * r.height / 210.23)]; };
const clickAt = async (p) => { await page.mouse.move(p[0] + 3, p[1] + 3, { steps: 3 }); await page.mouse.move(p[0], p[1], { steps: 3 }); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(350); };
const runText = () => page.evaluate(() => { const x = document.body.innerText; const i = x.indexOf("Selected run"); return i < 0 ? null : x.slice(i, i + 120).replace(/\n+/g, " | "); });
const nav = (n) => page.getByLabel("Main workflow").getByRole("button", { name: n, exact: true }).click();
try {
  await step("open-app", 0, 0, async () => { await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(1500); return { mentionsFencing: await page.evaluate(() => /fenc/i.test(document.body.innerText)) }; });
  await step("open-sketch", 1, 0, async () => { const [ch] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]); await ch.setFiles(SKETCH); await page.waitForTimeout(4000); });
  await step("measure-it-and-scale", 3, 0, async () => { await page.getByRole("button", { name: "Measure it", exact: true }).click(); await page.waitForTimeout(2000); await page.getByRole("button", { name: "Apply printed scale", exact: true }).first().click(); await page.waitForTimeout(800); const pre = await page.evaluate(() => document.activeElement?.value); const b = page.getByRole("button", { name: "Apply printed scale", exact: true }); await b.nth((await b.count()) - 1).click(); await page.waitForTimeout(1500); return { prefilledScale: pre }; });
  await step("trace-run", 6, 0, async () => { await page.getByRole("button", { name: "Run L", exact: true }).click(); for (const [x, y] of [[40, 172], [40, 52], [180, 52], [180, 172]]) await clickAt(await sketchPx(x, y)); await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(1200); return { run: await runText() }; });
  await step("fencing-pool-barrier-1-2-m-2-4-m", 2, 3, async () => { const sel = (lab) => page.locator("select").filter({ has: page.locator(`option:text-is("${lab}")`) }).first();
    await sel("Fencing").selectOption({ label: "Fencing" }); await page.waitForTimeout(800); await sel("Pool barrier").selectOption({ label: "Pool barrier" }); await page.waitForTimeout(500);
    for (const [l, v] of [["Profile / product", "Aluminium pool fence, flat top, 1.2 m"], ["Height (m)", "1.2"], ["Bay width (m)", "2.4"]]) { const x = page.getByLabel(l, { exact: true }); await x.scrollIntoViewIfNeeded(); await x.fill(v); await x.press("Tab"); await page.waitForTimeout(250); }
    return { materialWordsOnPage: await page.evaluate(() => (document.body.innerText.match(/\b(\d+)\s*(posts?|rails?|pickets?|panels?|bags?)\b/gi) || []).slice(0, 10)) }; });
  await step("two-gates", 3, 0, async () => { await page.getByRole("button", { name: "Gate C", exact: true }).click(); await clickAt(await sketchPx(105, 52)); await clickAt(await sketchPx(180, 127)); await page.getByRole("button", { name: "Cancel", exact: true }).first().click(); await page.waitForTimeout(500); return { run: await runText(), list: await page.evaluate(() => (document.body.innerText.match(/(Run|Gate) 0\d \u00b7 sheet 1[^\n]*\n?[^\n]*/g) || []).map((s) => s.replace(/\n/g, " "))) }; });
  await step("takeoff-items", 5, 2, async () => { const hd = page.getByRole("heading", { name: "Takeoff items", exact: true }).first(); await hd.scrollIntoViewIfNeeded(); const box = hd.locator('xpath=ancestor::*[.//button[normalize-space()="Add item"]][1]');
    for (const [nm, ms] of [["Pool fence 1.2 m aluminium", "Length (m)"], ["Pool gates 1.0 m", "Count (ea)"]]) { await box.getByLabel("Item name", { exact: true }).fill(nm); await box.locator("select").first().selectOption({ label: ms }); await box.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(600); }
    const f = page.locator('select:has(option:text-is("Pool fence 1.2 m aluminium"))'); for (let k = 0; k < await f.count(); k++) await f.nth(k).selectOption({ label: "Pool fence 1.2 m aluminium" }); const g = page.locator('select:has(option:text-is("Pool gates 1.0 m"))'); for (let k = 0; k < await g.count(); k++) await g.nth(k).selectOption({ label: "Pool gates 1.0 m" }); await page.waitForTimeout(500);
    return { totals: await page.evaluate(() => { const x = document.body.innerText; const i = x.indexOf("Quantities by item"); return x.slice(i, i + 360).replace(/\n+/g, " | "); }) }; });
  await step("typed-rates", 4, 10, async () => { await nav("Estimate"); await page.waitForTimeout(1500); const s = page.locator('section[aria-label="Project price books"]'); await s.getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(500);
    for (const v of [["Pool fence 1.2 m aluminium", "36", "m", "165"], ["Pool gate 1.0 m", "2", "ea", "590"]]) { const d = s.locator('details:has(> summary:has-text("Price a line with your own rate"))').first(); if (!(await d.evaluate((x) => x.open))) await d.locator("> summary").click(); const f = page.locator("form[data-typed-rate]");
      await f.getByLabel("What is it", { exact: true }).fill(v[0]); await f.getByLabel("Quantity", { exact: true }).fill(v[1]); await f.getByLabel("Unit", { exact: true }).fill(v[2]); await f.getByLabel("Your rate for one unit (AUD)", { exact: true }).fill(v[3]); await f.locator("select").first().selectOption({ label: "Tax not included" }); const pct = f.getByLabel("Tax percent (optional)", { exact: true }); if (await pct.count()) await pct.fill("10"); await f.getByRole("button", { name: "Add priced line", exact: true }).click(); await page.waitForTimeout(900); }
    return { subtotal: await s.evaluate((e) => { const x = e.innerText; const i = x.indexOf("Worksheet subtotals"); return x.slice(i, i + 90).replace(/\n+/g, " | "); }) }; });
  await step("draft-quote-pdf", 3, 5, async () => { await page.getByRole("button", { name: "Draft quote", exact: true }).first().click(); await page.waitForTimeout(600); const sum = page.locator("summary", { hasText: "Prepare a draft quote PDF" }).first(); if (!(await sum.evaluate((x) => x.parentElement.open))) await sum.click();
    for (const [l, v] of [["Quote from", "Synthetic Fencing Co (test)"], ["Quote customer", "Synthetic customer"], ["Quote reference", "F-042"], ["Quote validity days", "30"], ["Quote site address", "Synthetic site"]]) await page.getByLabel(l, { exact: true }).fill(v);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download draft quote PDF", exact: true }).click()]); const p = join(outDir, `quote-${tag}.pdf`); await dl.saveAs(p); const doc = await getDocument({ data: new Uint8Array(readFileSync(p)) }).promise; const text = (await (await doc.getPage(1)).getTextContent()).items.map((x) => x.str).filter((x) => x.trim()).join(" | "); return { pages: doc.numPages, total: (text.match(/Total \| AUD [\d.]+/) || [null])[0], text: text.slice(0, 700) }; });
  await step("reload-next-day", 0, 0, async () => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(2500); return { reopenedOn: await page.evaluate(() => [...document.querySelectorAll("[aria-pressed=true]")].map((e) => e.textContent.trim().slice(0, 30)).slice(0, 3)), priced: await page.evaluate(() => (document.body.innerText.match(/Priced worksheet \(\d+\)/) || [null])[0]) }; });
  await step("drag-end-vertex-3-m", 4, 0, async () => { await nav("Takeoff"); await page.waitForTimeout(1500); const m = page.getByRole("button", { name: "Measure", exact: true }).first(); if ((await m.getAttribute("aria-pressed")) !== "true") { await m.click(); await page.waitForTimeout(1200); }
    await clickAt(await sketchPx(180, 100)); await page.getByRole("button", { name: "Move vertex", exact: true }).click(); const a = await sketchPx(180, 172), b = await sketchPx(180, 202); await page.mouse.move(a[0], a[1], { steps: 3 }); await page.mouse.down(); await page.mouse.move(b[0], b[1], { steps: 15 }); await page.mouse.up(); await page.waitForTimeout(1000);
    const run = await runText(); await nav("Estimate"); await page.waitForTimeout(1500); const s = page.locator('section[aria-label="Project price books"]'); await s.getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(500); return { run, fenceLine: await s.evaluate((e) => (e.innerText.match(/[\d.]+ m \u00d7 [\d.]+ = AUD [\d.]+/) || [null])[0]) }; });
} finally {
  writeFileSync(join(outDir, `replay-${tag}.json`), JSON.stringify({ baseUrl, viewport: { width: +w, height: +h }, steps, browserLog: log }, null, 2) + "\n");
  await browser.close();
}
