// Walk 41: the designer's route found on desktop, replayed at a given size with a fresh profile (no plan file): Design > Architectural workspace, four
// walls of 6000 x 4000 typed in Exact entry, a door, two windows, a gable roof, an orbit, the schedules, the quantities, the sheet PDF and a reload.
// Records controls on screen, headings, messages, the plan and 3D view sizes and a capture at each step. Wall thickness edits are not repeated here.
// Usage: node replay.mjs <baseUrl> <outDir> <width> <height>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const [baseUrl, outDir, w, h] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const tag = +w > 1000 ? "desktop" : "tablet";
const repo = resolve(import.meta.dirname, "..", "..", "..", "..");
const { getDocument } = await import("file:///" + join(repo, "node_modules/pdfjs-dist/legacy/build/pdf.mjs").replace(/\\/g, "/"));
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, acceptDownloads: true })).newPage(); page.setDefaultTimeout(30000);
const log = [], steps = [];
page.on("pageerror", (e) => log.push(e.message.slice(0, 200))); page.on("console", (m) => { if (m.type() === "error") log.push("console: " + m.text().slice(0, 200)); });
const screen = () => page.evaluate(() => {
  const onScreen = (e) => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false; const t = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))); return !!t && (t === e || e.contains(t) || t.contains(e)); };
  const controls = [...document.querySelectorAll("button, [role=tab], a[href], select, summary")].filter(onScreen);
  const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; };
  return { controlsOnScreen: controls.length, headings: [...document.querySelectorAll("h1,h2,h3")].filter(onScreen).map((e) => e.textContent.trim().slice(0, 60)), messages: [...document.querySelectorAll("[role=alert],[role=status]")].filter(onScreen).map((e) => e.textContent.replace(/\s+/g, " ").trim().slice(0, 160)).filter(Boolean),
    designHeader: (document.body.innerText.match(/\d+ walls? \u00b7 \d+ openings?[^\n]*/) || [null])[0], plan: box("svg.architect-plan"), view3d: box('canvas[aria-label="Live architectural 3D model"]'), pageOverflowPx: document.documentElement.scrollWidth - innerWidth };
});
let i = 0;
async function step(name, clicks, fields, fn) {
  i++; const t0 = Date.now(); let error = null, data = null;
  try { data = (await fn()) ?? null; await page.waitForTimeout(600); } catch (e) { error = e.message.slice(0, 300); }
  const s = await screen().catch(() => null); const shot = `w41-route-${String(i).padStart(2, "0")}-${name}-${tag}.png`; await page.screenshot({ path: join(outDir, shot) }).catch(() => {});
  steps.push({ step: i, name, clicks, typedFields: fields, ms: Date.now() - t0, error, data, ...s, shot }); console.log(tag, i, name, error ? "ERROR " + error.slice(0, 160) : "ok");
}
const plan = () => page.locator("svg.architect-plan");
const px = async (x, y) => { await plan().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(200); return plan().evaluate((svg, [x, y]) => { const pt = svg.createSVGPoint(); pt.x = x; pt.y = y; const s = pt.matrixTransform(svg.getScreenCTM()); return [Math.round(s.x), Math.round(s.y)]; }, [x, y]); };
const tool = async (n) => { const b = page.getByRole("button", { name: n, exact: true }); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(300); };
const room = () => page.evaluate(() => (document.body.innerText.match(/ROOM 1\n[^\n]*/) || [null])[0]?.replace(/\n/g, " "));
try {
  await step("open-app", 0, 0, async () => { await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(1500);
    return { firstScreenMentionsDrawingFromScratch: await page.evaluate(() => /draw (your|a) (building|plan)|from scratch|Architectural workspace/i.test(document.body.innerText)) }; });
  await step("design", 1, 0, async () => { await page.getByLabel("Main workflow").getByRole("button", { name: "Design", exact: true }).click(); await page.waitForTimeout(1500); });
  await step("architectural-workspace", 1, 0, async () => { await page.getByRole("button", { name: "Architectural workspace", exact: true }).click(); await page.waitForTimeout(2500); });
  await step("four-walls-6000-by-4000", 2, 4, async () => {
    await tool("Wall"); let p = await px(66.5, 30.6); await page.mouse.move(p[0], p[1], { steps: 4 }); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(300);
    const inp = page.locator('input[placeholder*="@4000"]').first();
    for (const [ax, ay, len] of [[8000, 30.6, "6000"], [6066.5, 6000, "4000"], [-1000, 4030.6, "6000"], [66.5, -1000, "4000"]]) { p = await px(ax, ay); await page.mouse.move(p[0], p[1], { steps: 6 }); await page.waitForTimeout(150); await inp.fill(len); await inp.press("Enter"); await page.waitForTimeout(500); }
    await page.keyboard.press("Escape"); await tool("Select"); return { room: await room() }; });
  await step("door", 2, 0, async () => { await tool("Door"); const p = await px(3066, 4030.6); await page.mouse.move(p[0], p[1], { steps: 3 }); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(500); });
  await step("two-windows", 3, 0, async () => { await tool("Window"); for (const x of [1500, 4500]) { const p = await px(x, 30.6); await page.mouse.move(p[0], p[1], { steps: 3 }); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(500); } });
  await step("gable-roof", 7, 0, async () => { await tool("Roof"); for (const [x, y] of [[66.5, 30.6], [6066.5, 30.6], [6066.5, 4030.6], [66.5, 4030.6]]) { const p = await px(x, y); await page.mouse.move(p[0], p[1], { steps: 3 }); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(250); }
    const fin = page.getByRole("button", { name: /^Finish boundary/ }); await fin.scrollIntoViewIfNeeded(); await fin.click(); await page.waitForTimeout(800); await page.getByRole("button", { name: "Gable", exact: true }).click(); await page.waitForTimeout(800); });
  await step("orbit-3d", 0, 0, async () => { const c = page.locator('canvas[aria-label="Live architectural 3D model"]'); await c.scrollIntoViewIfNeeded(); const r = await c.boundingBox(); const hash = (b) => createHash("sha256").update(b).digest("hex").slice(0, 12); const before = hash(await c.screenshot());
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down(); await page.mouse.move(r.x + r.width / 2 - 150, r.y + r.height / 2 + 30, { steps: 20 }); await page.mouse.up(); await page.waitForTimeout(700); return { viewChanged: before !== hash(await c.screenshot()) }; });
  await step("schedules", 1, 0, async () => { await tool("Door & window schedule"); await page.waitForTimeout(800); return { rows: await page.evaluate(() => [...document.querySelectorAll("tr")].map((r) => r.innerText.replace(/\t/g, " | ")).filter((t) => /^(D0|W0|Ground)/.test(t))) }; });
  await step("quantities", 1, 0, async () => { await tool("Materials & cost"); await page.waitForTimeout(800); return { rows: await page.evaluate(() => [...document.querySelectorAll("tr")].map((r) => r.innerText.replace(/\t/g, " | ")).filter((t) => /^(Wall|Roof)/.test(t)).length) }; });
  await step("sheet-pdf", 2, 0, async () => { await tool("Drawing sheets"); await page.waitForTimeout(800); const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.getByRole("button", { name: "Export sheet as PDF", exact: true }).click()]); const p = join(outDir, `sheet-${tag}.pdf`); await dl.saveAs(p);
    const doc = await getDocument({ data: new Uint8Array(readFileSync(p)) }).promise; const pg = await doc.getPage(1); const vp = pg.getViewport({ scale: 1 }); const text = (await pg.getTextContent()).items.map((x) => x.str).filter((x) => x.trim()).join(" | "); return { file: dl.suggestedFilename(), pages: doc.numPages, pagePt: [Math.round(vp.width), Math.round(vp.height)], text }; });
  await step("reload-next-day", 1, 0, async () => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(2500);
    const reopenedOn = await page.evaluate(() => [...document.querySelectorAll("[aria-pressed=true]")].map((e) => e.textContent.trim().slice(0, 30)).slice(0, 4)); const aw = page.getByRole("button", { name: "Architectural workspace", exact: true }); if (await aw.count()) { await aw.click(); await page.waitForTimeout(2000); } return { reopenedOn, room: await room() }; });
} finally {
  writeFileSync(join(outDir, `replay-${tag}.json`), JSON.stringify({ baseUrl, viewport: { width: +w, height: +h }, steps, browserLog: log }, null, 2) + "\n");
  await browser.close();
}
