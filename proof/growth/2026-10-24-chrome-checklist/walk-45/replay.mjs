// Walk 45: the walk-37 owner route as found on desktop at integration dff2675b, replayed at a given size with a fresh profile: open the plan, see it in
// 3D, Takeoff, apply the printed scale, trace the north wall, type a rate for it, name the project, draft and issue the quote, reload. Records controls
// on screen, headings, messages and a capture per step. Pointer lock is refused in every context before any page script runs (owner's rule, 2026-10-26).
// Usage: node replay.mjs <baseUrl> <outDir> <width> <height>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const [baseUrl, outDir, w, h] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const tag = +w > 1000 ? "desktop" : "tablet";
const repo = resolve(import.meta.dirname, "..", "..", "..", "..");
const PLAN = join(repo, "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf");
const { getDocument } = await import("file:///" + join(repo, "node_modules/pdfjs-dist/legacy/build/pdf.mjs").replace(/\\/g, "/"));
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, acceptDownloads: true });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
const page = await context.newPage(); page.setDefaultTimeout(30000);
const log = [], steps = [];
page.on("pageerror", (e) => log.push(e.message.slice(0, 200))); page.on("console", (m) => { if (m.type() === "error") log.push("console: " + m.text().slice(0, 160)); });
const screen = () => page.evaluate(() => {
  const onScreen = (e) => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false; const t = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))); return !!t && (t === e || e.contains(t) || t.contains(e)); };
  const controls = [...document.querySelectorAll("button, [role=tab], a[href], select, summary")].filter(onScreen);
  return { controlsOnScreen: controls.length, headings: [...document.querySelectorAll("h1,h2,h3")].filter(onScreen).map((e) => e.textContent.trim().slice(0, 60)), messages: [...document.querySelectorAll("[role=alert],[role=status]")].filter(onScreen).map((e) => e.textContent.replace(/\s+/g, " ").trim().slice(0, 160)).filter(Boolean), pageOverflowPx: document.documentElement.scrollWidth - innerWidth, pointerLockGuard: /automated runs/.test(Element.prototype.requestPointerLock.toString()) };
});
let i = 0;
let traced = null;
async function step(name, clicks, fields, fn) {
  i++; const t0 = Date.now(); let error = null, data = null;
  try { data = (await fn()) ?? null; await page.waitForTimeout(600); } catch (e) { error = e.message.slice(0, 300); }
  const s = await screen().catch(() => null); const shot = `w45-route-${String(i).padStart(2, "0")}-${name}-${tag}.png`; await page.screenshot({ path: join(outDir, shot) }).catch(() => {});
  steps.push({ step: i, name, clicks, typedFields: fields, ms: Date.now() - t0, error, data, ...s, shot }); console.log(tag, i, name, error ? "ERROR " + error.slice(0, 160) : "ok");
}
const nav = (n) => page.getByLabel("Main workflow").getByRole("button", { name: n, exact: true }).click();
const pdfText = async (p) => { const doc = await getDocument({ data: new Uint8Array(readFileSync(p)) }).promise; const out = []; for (let k = 1; k <= doc.numPages; k++) out.push((await (await doc.getPage(k)).getTextContent()).items.map((x) => x.str).filter((x) => x.trim()).join(" | ")); return out.join(" || "); };
try {
  await step("open-app", 0, 0, async () => { await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(1500); });
  await step("open-drawing", 1, 0, async () => { const [ch] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]); await ch.setFiles(PLAN); await page.waitForTimeout(4000); return { whatNextCard: await page.evaluate(() => /What next\?/.test(document.body.innerText)) }; });
  await step("see-it-in-3d", 1, 0, async () => { await page.getByRole("button", { name: "See it in 3D", exact: true }).click(); await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && !["running", "idle"].includes(s.getAttribute("data-live-status")); }, null, { timeout: 120000 }).catch(() => {}); await page.waitForTimeout(2500);
    return page.evaluate(() => { const s = document.querySelector("section.live-wireframe"); const c = s?.querySelector("canvas"); const r = c?.getBoundingClientRect(); return { status: s?.querySelector(".live-wireframe-status")?.textContent?.trim().slice(0, 160), canvasTop: r ? Math.round(r.top) : null, canvasVisiblePx: r ? Math.round(Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0))) : 0 }; }); });
  await step("takeoff", 1, 0, async () => { await nav("Takeoff"); await page.waitForTimeout(1500); return { asksForScale: await page.evaluate(() => /Set the scale to start measuring/.test(document.body.innerText)) }; });
  await step("apply-printed-scale", 2, 0, async () => { await page.getByRole("button", { name: "Apply printed scale", exact: true }).first().click(); await page.waitForTimeout(700); const pre = await page.evaluate(() => document.activeElement?.value); const b = page.getByRole("button", { name: "Apply printed scale", exact: true }); await b.nth((await b.count()) - 1).click(); await page.waitForTimeout(1500); return { prefilled: pre }; });
  await step("trace-north-wall", 4, 0, async () => { await page.getByRole("button", { name: "Run L", exact: true }).click(); const img = page.locator("img.document-source-page"); await img.evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(400); const r = await img.boundingBox();
    for (const [fx, fy] of [[96 / 564, 72 / 399], [396 / 564, 72 / 399]]) { const x = Math.round(r.x + fx * r.width), y = Math.round(r.y + fy * r.height); await page.mouse.move(x + 4, y + 4, { steps: 3 }); await page.mouse.move(x, y, { steps: 3 }); await page.mouse.click(x, y); await page.waitForTimeout(400); }
    await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(1200); const run = await page.evaluate(() => { const x = document.body.innerText; const i = x.indexOf("Selected run"); return x.slice(i, i + 110).replace(/\n+/g, " | "); });
    traced = (run.match(/Gross \| ([\d.]+) m/) || [])[1] ?? null; return { run, traced }; });
  await step("type-rate", 2, 5, async () => { await nav("Estimate"); await page.waitForTimeout(1500); const s = page.locator('section[aria-label="Project price books"]'); const offered = await s.evaluate((e) => /\b22\.\d\d\b/.test(e.innerText)); const f = page.locator("form[data-typed-rate]");
    await f.getByLabel("What is it", { exact: true }).fill("Walls"); await f.getByLabel("Quantity", { exact: true }).fill(traced ?? "22.35"); await f.getByLabel("Unit", { exact: true }).fill("m"); await f.getByLabel("Your rate for one unit (AUD)", { exact: true }).fill("85"); await f.locator("select").first().selectOption({ label: "No, tax is extra" }); await f.getByLabel("Tax percent (optional)", { exact: true }).fill("10"); await f.getByRole("button", { name: "Add priced line", exact: true }).click(); await page.waitForTimeout(1200);
    return { traceOfferedToRate: offered, sub: await s.evaluate((e) => { const x = e.innerText; const i = x.indexOf("Worksheet subtotals"); return x.slice(i, i + 90).replace(/\n+/g, " | "); }) }; });
  await step("name-project", 2, 1, async () => { await page.getByRole("button", { name: /^Project name:/ }).click(); await page.waitForTimeout(400); await page.keyboard.press("Control+A"); await page.keyboard.type("Smith job"); await page.keyboard.press("Enter"); await page.waitForTimeout(700); const close = page.getByRole("button", { name: "Close Project", exact: true }); if (await close.count()) await close.click(); await page.waitForTimeout(300); return { name: await page.evaluate(() => document.querySelector('[aria-label^="Project name"]')?.getAttribute("aria-label")) }; });
  await step("draft-quote", 3, 3, async () => { await page.getByRole("button", { name: "Draft quote", exact: true }).first().click(); await page.waitForTimeout(600); const sum = page.locator("summary", { hasText: "Prepare a draft quote PDF" }).first(); if (!(await sum.evaluate((x) => x.parentElement.open))) await sum.click();
    for (const [l, v] of [["Quote from", "Checker Builds (synthetic)"], ["Quote customer", "Synthetic client"], ["Quote site address", "Synthetic site"]]) await page.getByLabel(l, { exact: true }).fill(v);
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download draft quote PDF", exact: true }).click()]); const p = join(outDir, `draft-${tag}.pdf`); await dl.saveAs(p); return { text: (await pdfText(p)).slice(0, 600) }; });
  await step("issue-quote", 3, 3, async () => { await page.getByRole("button", { name: "Review quote for issue", exact: true }).click(); await page.waitForTimeout(700); await page.getByLabel("Approved by", { exact: true }).fill("Synthetic Owner"); await page.getByLabel("Revision label", { exact: true }).fill("A"); await page.getByLabel("Quote exclusions", { exact: true }).fill("None");
    await page.getByRole("button", { name: "Mark quote as issued", exact: true }).click(); await page.waitForTimeout(1500); const view = await page.evaluate(() => { const hh = [...document.querySelectorAll("h2,h3,h4")].find((x) => /^Issued Q-/.test(x.textContent.trim())); const r = hh?.getBoundingClientRect(); return hh ? { top: Math.round(r.top), inView: r.top >= 0 && r.bottom <= innerHeight } : null; });
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download issued quote PDF", exact: true }).first().click()]); const p = join(outDir, `issued-${tag}.pdf`); await dl.saveAs(p); return { view, text: (await pdfText(p)).slice(0, 900) }; });
  await step("reload-next-day", 0, 0, async () => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(2500);
    return page.evaluate(() => ({ reopenedOn: [...document.querySelectorAll("[aria-pressed=true]")].map((e) => e.textContent.trim().slice(0, 30)).slice(0, 2), name: document.querySelector('[aria-label^="Project name"]')?.getAttribute("aria-label"), priced: (document.body.innerText.match(/Priced worksheet \(\d+\)/) || [null])[0] })); });
} finally {
  writeFileSync(join(outDir, `replay-${tag}.json`), JSON.stringify({ baseUrl, viewport: { width: +w, height: +h }, steps, browserLog: log }, null, 2) + "\n");
  await browser.close();
}
