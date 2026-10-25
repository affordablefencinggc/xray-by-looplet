// Walk 39: the electrician's route found on desktop, replayed at a given size with a fresh profile, recording what is on screen at each step (controls on
// screen, headings, messages, a capture). The tablet run uses what was learned on desktop, so it measures the layout and the number of steps, not how long
// a stranger looks. Synthetic job: boards MB-1 and SB-2 (12 ways each), circuits LT1, LT2, PW1 on MB-1 and PW2, RG1 (3-phase range on ways 2 to 4), HW1 on
// SB-2; voltage drop on RG1 (400 V, 10.4 A, 32 m, 5.0 mV/A/m, 5% allowed). Usage: node replay.mjs <baseUrl> <outDir> <width> <height>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const [baseUrl, outDir, w, h] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const tag = +w > 1000 ? "desktop" : "tablet";
const browser = await chromium.launch({ headless: true });
let context = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, acceptDownloads: true });
let page = await context.newPage();
const log = [], steps = [];
const watch = (p) => { p.setDefaultTimeout(45000); p.on("pageerror", (e) => log.push(e.message.slice(0, 200))); p.on("console", (m) => { if (m.type() === "error") log.push("console: " + m.text().slice(0, 200)); }); };
watch(page);
const screen = () => page.evaluate(() => {
  const onScreen = (e) => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false; const t = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))); return !!t && (t === e || e.contains(t) || t.contains(e)); };
  const controls = [...document.querySelectorAll("button, [role=tab], a[href], select, summary")].filter(onScreen);
  return { controlsOnScreen: controls.length, headings: [...document.querySelectorAll("h1,h2,h3")].filter(onScreen).map((e) => e.textContent.trim().slice(0, 60)), messages: [...document.querySelectorAll("[role=alert],[role=status]")].filter(onScreen).map((e) => e.textContent.replace(/\s+/g, " ").trim().slice(0, 160)).filter(Boolean) };
});
let i = 0;
async function step(name, clicks, fields, fn) {
  i++; const t0 = Date.now(); let error = null, data = null;
  try { data = (await fn()) ?? null; await page.waitForTimeout(800); } catch (e) { error = e.message.slice(0, 300); }
  const s = await screen().catch(() => null); const shot = `w39-${String(i).padStart(2, "0")}-${name}-${tag}.png`; await page.screenshot({ path: join(outDir, shot) }).catch(() => {});
  steps.push({ step: i, name, clicks, typedFields: fields, ms: Date.now() - t0, error, data, ...s, shot }); console.log(tag, i, name, error ? "ERROR " + error.slice(0, 120) : "ok");
}
const form = () => page.locator("form[data-electrical-worksheet]");
const sec = (n) => form().locator(`fieldset:has(> legend:text-is("${n}"))`).first();
const openWorksheet = async () => {
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click(); await page.waitForTimeout(1200);
  const wb = page.locator(".industry-workbench"); await wb.waitFor(); if (!(await wb.evaluate((el) => el.hasAttribute("open")))) await wb.locator("> summary").click();
  await wb.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical"); await form().waitFor(); await page.waitForTimeout(800);
};
const rows = () => form().locator("fieldset > legend").evaluateAll((ls) => { const k = {}; for (const l of ls.map((x) => x.textContent.trim())) if (/ \d+$/.test(l)) { const n = l.replace(/ \d+$/, " N"); k[n] = (k[n] || 0) + 1; } return k; });
const resultText = async () => (await form().locator('[data-electrical-result="true"]').innerText()).replace(/\n+/g, " | ");
const calculate = async () => { await page.keyboard.press("Tab"); const b = form().getByRole("button", { name: "Calculate electrical draft", exact: true }); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(1200); };
const diagramBox = () => form().locator("[data-electrical-single-line]").first().evaluate((host) => { const svg = host.querySelector("svg"); let s = svg.parentElement; while (s && s.scrollWidth <= s.clientWidth) s = s.parentElement; return { svgWidth: Math.round(svg.getBoundingClientRect().width), visibleWidth: s ? s.clientWidth : null, formWidth: Math.round(host.closest("form").getBoundingClientRect().width) }; });
try {
  await step("open-app", 0, 0, async () => { await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(1500); return { mentionsElectrical: await page.evaluate(() => /electric/i.test(document.body.innerText)) }; });
  await step("estimate-industry-worksheets-electrical", 3, 0, async () => { await openWorksheet(); return { formHeightPx: await form().evaluate((e) => Math.round(e.getBoundingClientRect().height)), formWidthPx: await form().evaluate((e) => Math.round(e.getBoundingClientRect().width)) }; });
  await step("add-boards", 2, 6, async () => { for (const [k, b] of ["MB-1", "SB-2"].entries()) { const p = sec("Board ways and spares"); const add = p.getByRole("button", { name: "Add board", exact: true }); await add.scrollIntoViewIfNeeded(); await add.click(); const row = p.locator(`fieldset:has(> legend:text-is("Board ${k + 1}"))`); await row.waitFor();
    await row.getByLabel("Board", { exact: true }).fill(b); await row.getByLabel("Total ways", { exact: true }).fill("12"); await row.getByLabel("Source reference for the number of ways", { exact: true }).fill("my site notes"); } });
  await step("add-listed-circuits", 6, 24, async () => { const C = [["LT1", "MB-1", "Lighting 1"], ["LT2", "MB-1", "Lighting 2"], ["PW1", "MB-1", "Power 1"], ["PW2", "SB-2", "Power 2"], ["RG1", "SB-2", "Range"], ["HW1", "SB-2", "Hot water unit"]];
    for (const [k, [id, b, d]] of C.entries()) { const p = sec("Circuit identity"); const add = p.getByRole("button", { name: "Add listed circuit", exact: true }); await add.scrollIntoViewIfNeeded(); await add.click(); const row = p.locator(`fieldset:has(> legend:text-is("Listed circuit ${k + 1}"))`); await row.waitFor();
      const t = async (l, v) => { const x = row.getByLabel(l, { exact: true }); await x.click(); await x.pressSequentially(v, { delay: 3 }); }; await t("Listed circuit", id); await t("Listed circuit board", b); await t("Listed circuit description", d); await t("Listed circuit source reference", "my board schedule"); } });
  await step("add-loads", 6, 30, async () => { const L = [["LT1", "MB-1", "L1", "0.8"], ["LT2", "MB-1", "L2", "0.6"], ["PW1", "MB-1", "L3", "2.4"], ["PW2", "SB-2", "L1", "2.4"], ["RG1", "SB-2", "3-phase", "7.2"], ["HW1", "SB-2", "L2", "3.6"]];
    for (const [k, [c, b, ph, kw]] of L.entries()) { const p = sec("Load schedule"); const add = p.getByRole("button", { name: "Add circuit load", exact: true }); await add.scrollIntoViewIfNeeded(); await add.click(); const row = p.locator(`fieldset:has(> legend:text-is("Circuit load ${k + 1}"))`); await row.waitFor();
      await row.getByLabel("Circuit", { exact: true }).fill(c); await row.getByLabel("Board", { exact: true }).fill(b); await row.locator("select").first().selectOption(ph); await row.getByLabel("Connected load (kW)", { exact: true }).fill(kw); await row.getByLabel("Connected load (kW) source reference", { exact: true }).fill("nameplate"); } });
  await step("add-ways", 8, 32, async () => { const W = [["MB-1", "LT1", "1", "L1"], ["MB-1", "LT2", "2", "L2"], ["MB-1", "PW1", "3", "L3"], ["SB-2", "PW2", "1", "L1"], ["SB-2", "RG1", "2", "L1"], ["SB-2", "RG1", "3", "L2"], ["SB-2", "RG1", "4", "L3"], ["SB-2", "HW1", "5", "L2"]];
    for (const [k, [b, c, n, ph]] of W.entries()) { const p = sec("Board ways and spares"); const add = p.getByRole("button", { name: "Add circuit way", exact: true }); await add.scrollIntoViewIfNeeded(); await add.click(); const row = p.locator(`fieldset:has(> legend:text-is("Circuit way ${k + 1}"))`); await row.waitFor();
      await row.getByLabel("Board", { exact: true }).fill(b); await row.getByLabel("Circuit", { exact: true }).fill(c); await row.getByLabel("Way number", { exact: true }).fill(n); await row.locator("select").first().selectOption(ph); } });
  await step("calculate-totals", 1, 0, async () => { await calculate(); const t = await resultText(); const at = (k) => { const j = t.indexOf(k); return t.slice(j, j + 260); };
    await form().locator('[data-electrical-result="true"]').evaluate((e) => e.scrollIntoView({ block: "start" })); return { mb1: at("Board MB-1 | Circuits"), sb2: at("Board SB-2 | Circuits"), all: at("All boards total"), identity: at("Circuit identity across") }; });
  await step("single-line-diagram", 0, 0, async () => { const host = form().locator("[data-electrical-single-line]").first(); await host.evaluate((e) => e.scrollIntoView({ block: "start" })); return { ...(await diagramBox()), nodes: await host.locator("svg g[data-node-kind]").count() }; });
  await step("voltage-drop-refused-without-sources", 1, 6, async () => { const inputs = sec("Voltage drop").locator('fieldset:has(> legend:text-is("Run 1")) input'); for (const [k, v] of [[0, "RG1"], [1, "400"], [3, "10.4"], [5, "32"], [7, "5.0"], [9, "5"]]) await inputs.nth(k).fill(v);
    await calculate(); const alerts = await form().locator("[role=alert]").allInnerTexts(); const shown = await form().locator('[data-electrical-result="true"]').count(); const a = form().locator("[role=alert]").first(); if (await a.count()) await a.evaluate((e) => e.scrollIntoView({ block: "center" })); return { alerts, resultStillShown: shown }; });
  await step("voltage-drop-with-sources", 1, 5, async () => { const inputs = sec("Voltage drop").locator('fieldset:has(> legend:text-is("Run 1")) input'); for (const [k, v] of [[2, "supply authority"], [4, "my calc 7.2 kW / (1.732 x 400 V)"], [6, "paced on site"], [8, "my cable data sheet"], [10, "my allowance"]]) await inputs.nth(k).fill(v);
    await calculate(); const t = await resultText(); const j = t.indexOf("Drop for each circuit"); await form().locator('[data-electrical-result="true"]').evaluate((e) => e.scrollIntoView({ block: "start" })); return { vd: t.slice(j, j + 200) }; });
  await step("export-diagram-svg", 1, 0, async () => { const b = form().getByRole("button", { name: "Export diagram SVG", exact: true }); await b.scrollIntoViewIfNeeded(); const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), b.click()]); const p = join(outDir, `diagram-${tag}.svg`); await dl.saveAs(p); const s = readFileSync(p, "utf8");
    return { file: dl.suggestedFilename(), bytes: s.length, drawnTexts: (s.match(/<text/g) || []).length, hasProjectName: /New project/.test(s), hasDate: /20\d\d-\d\d-\d\d/.test(s), hasVoltageDrop: /1\.664/.test(s), hasPhaseTotals: /L1 connected|5\.6 kW/.test(s) }; });
  await step("print-to-pdf", 1, 0, async () => { const p = join(outDir, `print-${tag}.pdf`); await page.emulateMedia({ media: "print" }); await page.pdf({ path: p, format: "A4", printBackground: true }); await page.emulateMedia({ media: "screen" }); const b = readFileSync(p).toString("latin1"); return { pages: (b.match(/\/Type\s*\/Page[^s]/g) || []).length, bytes: b.length }; });
  await step("next-day-reload", 3, 0, async () => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(2000);
    const first = await page.evaluate(() => ({ heading: document.querySelector("h1,h2")?.textContent?.trim(), empty: /This project starts empty/.test(document.body.innerText) })); await openWorksheet(); return { firstScreen: first, rows: await rows(), resultShown: await form().locator('[data-electrical-result="true"]').count() }; });
  await step("next-day-new-context", 3, 0, async () => { const st = await context.storageState({ indexedDB: true }); const c2 = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, acceptDownloads: true, storageState: st }); const p2 = await c2.newPage(); watch(p2); await context.close(); context = c2; page = p2;
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(2000); await openWorksheet(); const t = await resultText(); const j = t.indexOf("All boards total"); return { rows: await rows(), totals: t.slice(j, j + 120) }; });
} finally {
  writeFileSync(join(outDir, `replay-${tag}.json`), JSON.stringify({ baseUrl, viewport: { width: +w, height: +h }, steps, browserLog: log }, null, 2) + "\n");
  await browser.close();
}
