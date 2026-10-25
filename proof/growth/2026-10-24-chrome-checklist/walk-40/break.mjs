// Walk 40: an independent attempt to break "Price a line with your own rate" (Estimate > Priced worksheet, integration 10a302c4) and to follow a typed
// rate downstream. Headless Chromium, fresh profile per context, the synthetic printed-scale plan only, real pointer clicks.
//   A. Refusals and edge values: empty and half-filled form, rate, quantity, description, unit and tax percent edge cases.
//   B. Repeats and downstream: the same line five times, a changed rate, the same description in m and m2, "Walls" and "walls"; then the line cards, the
//      subtotal strip, the library listing, Settings, Export priced worksheet CSV, the Draft quote PDF and a real CSV import after typed books exist.
//   C. Interaction: Enter in a field, a double-click on Add, a reload with a half-filled form, and two tabs on the same project.
// Usage: node break.mjs <baseUrl> <outDir> <width> <height>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const [baseUrl, outDir, w, h] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const tag = +w > 1000 ? "desktop" : "tablet";
const repo = resolve(import.meta.dirname, "..", "..", "..", "..");
const PLAN = join(repo, "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf");
const RATES = join(repo, "proof/growth/2026-10-24-chrome-checklist/walk-37/my-rates.csv");
const { getDocument } = await import("file:///" + join(repo, "node_modules/pdfjs-dist/legacy/build/pdf.mjs").replace(/\\/g, "/"));
const pdfText = async (p) => { const doc = await getDocument({ data: new Uint8Array(readFileSync(p)), useSystemFonts: true }).promise; const pages = []; for (let i = 1; i <= doc.numPages; i++) pages.push((await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str).join(" ").replace(/\s+/g, " ")); return pages; };
const csvRows = (text) => { const rows = []; let row = [], cell = "", q = false; for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; } else if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; } else cell += c; } if (cell || row.length) { row.push(cell); rows.push(row); } return rows; };
const report = { baseUrl, viewport: { width: +w, height: +h }, startedAt: new Date().toISOString(), A: [], B: {}, C: {}, browserLog: [] };
const browser = await chromium.launch({ headless: true });
let shotN = 0;
const shot = async (page, name) => { const f = `w40-${tag}-${String(++shotN).padStart(2, "0")}-${name}.png`; await page.screenshot({ path: join(outDir, f) }); return f; };

async function newProject() {
  const context = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await context.newPage(); watch(page);
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(1500);
  const [ch] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]); await ch.setFiles(PLAN); await page.waitForTimeout(3500);
  await openWorksheet(page); return { context, page };
}
function watch(page) { page.setDefaultTimeout(30000); page.on("pageerror", (e) => report.browserLog.push(e.message.slice(0, 200))); page.on("console", (m) => { if (m.type() === "error") report.browserLog.push("console: " + m.text().slice(0, 200)); }); }
async function openWorksheet(page) {
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click(); await page.waitForTimeout(1500);
  await page.locator('section[aria-label="Project price books"]').getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(600);
}
const sec = (page) => page.locator('section[aria-label="Project price books"]');
const form = (page) => page.locator("form[data-typed-rate]");
async function ensureOpen(page) { const d = sec(page).locator('details:has(> summary:has-text("Price a line with your own rate"))').first(); if (await d.count() && !(await d.evaluate((x) => x.open))) { await d.locator("> summary").click(); await page.waitForTimeout(250); } }
async function setForm(page, v) {
  await ensureOpen(page); const f = form(page);
  const put = async (label, val) => { const x = f.getByLabel(label, { exact: true }); await x.fill(""); if (val) await x.fill(val); };
  await put("What is it", v.what ?? ""); await put("Quantity", v.qty ?? ""); await put("Unit", v.unit ?? ""); await put("Your rate for one unit (AUD)", v.rate ?? "");
  await f.locator("select").first().selectOption({ label: v.tax ?? "Not stated" }); await page.waitForTimeout(150);
  const pct = f.getByLabel("Tax percent (optional)", { exact: true }); if (await pct.count()) { await pct.fill(""); if (v.pct) await pct.fill(v.pct); }
}
async function state(page) {
  const s = sec(page); const num = async (re) => Number(((await s.getByRole("button", { name: re }).first().innerText().catch(() => "")).match(/\((\d+)\)/) ?? [])[1]);
  const problem = form(page).locator("[data-typed-rate-problem]");
  const p = (await problem.count()) ? await problem.evaluate((e) => { const r = e.getBoundingClientRect(); return { text: e.innerText.replace(/\s+/g, " ").trim(), onScreen: r.bottom > 0 && r.top < innerHeight && r.height > 0, role: e.getAttribute("role") }; }) : null;
  const add = form(page).getByRole("button", { name: "Add priced line", exact: true });
  const gap = p && (await add.count()) ? await page.evaluate(() => { const a = [...document.querySelectorAll("form[data-typed-rate] button")].find((b) => b.textContent.trim() === "Add priced line"), q = document.querySelector("form[data-typed-rate] [data-typed-rate-problem]"); if (!a || !q) return null; const ra = a.getBoundingClientRect(), rq = q.getBoundingClientRect(); return Math.round(Math.min(Math.abs(rq.top - ra.bottom), Math.abs(ra.top - rq.bottom))); }) : null;
  const subtotal = (await s.locator("text=Worksheet subtotals").count()) ? (await s.evaluate((e) => { const t = e.innerText; const i = t.indexOf("Worksheet subtotals"); return t.slice(i + 20, i + 200).split("\n").filter(Boolean).slice(0, 3).join(" | "); })) : null;
  const statusMsgs = await page.evaluate(() => [...document.querySelectorAll("[role=status],[role=alert]")].map((e) => e.textContent.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 4));
  return { worksheet: await num(/^Priced worksheet/), library: await num(/^Library/), problem: p, problemGapToButtonPx: gap, subtotal, statusMsgs };
}
async function clickAdd(page, how = "click") {
  const add = form(page).getByRole("button", { name: "Add priced line", exact: true }); await add.scrollIntoViewIfNeeded();
  if (how === "dblclick") await add.dblclick(); else await add.click(); await page.waitForTimeout(900);
}
const values = async (page) => form(page).locator("input").evaluateAll((es) => es.map((e) => e.value));
async function attempt(page, name, v, how = "click") {
  const before = await state(page); await setForm(page, v); const typed = await values(page);
  await clickAdd(page, how); const after = await state(page);
  const lastCard = after.worksheet > before.worksheet ? await lastLine(page) : null;
  return { name, input: v, valueInFields: typed, added: after.worksheet - before.worksheet, booksAdded: after.library - before.library, problem: after.problem, problemGapToButtonPx: after.problemGapToButtonPx, lastCard, subtotal: after.subtotal };
}
async function lastLine(page) { return (await lineCards(page)).at(-1) ?? null; }
async function lineCards(page) { return sec(page).evaluate((e) => e.innerText.split("Remove this priced line").slice(0, -1).map((b) => b.split("\n").filter(Boolean).slice(-4).join(" | "))); }

try {
  // A. Refusals and edge values (one project).
  {
    const { context, page } = await newProject();
    const ok = { what: "Walls", qty: "10", unit: "m", rate: "85" };
    const cases = [
      ["empty form", {}], ["description only", { what: "Walls" }], ["description and quantity", { what: "Walls", qty: "10" }], ["no rate", { what: "Walls", qty: "10", unit: "m" }], ["no description", { qty: "10", unit: "m", rate: "85" }],
      ["rate with a comma 1,250", { ...ok, rate: "1,250" }], ["rate with a decimal comma 85,5", { ...ok, rate: "85,5" }], ["rate with letters abc", { ...ok, rate: "abc" }], ["rate 85abc", { ...ok, rate: "85abc" }], ["negative rate -85", { ...ok, rate: "-85" }],
      ["rate with 7 decimals 85.1234567", { ...ok, rate: "85.1234567" }], ["rate 85 AUD", { ...ok, rate: "85 AUD" }],
      ["quantity 0", { ...ok, qty: "0" }], ["quantity 1e3", { ...ok, qty: "1e3" }], ["quantity 1000000001", { ...ok, qty: "1000000001" }], ["quantity with a comma 1,000", { ...ok, qty: "1,000" }], ["quantity -5", { ...ok, qty: "-5" }], ["quantity 22.13 m", { ...ok, qty: "22.13 m" }],
      ["description only spaces", { ...ok, what: "     " }], ["unit only spaces", { ...ok, unit: "   " }], ["unit of 41 characters", { ...ok, unit: "u".repeat(41) }],
      ["tax percent 101", { ...ok, tax: "Tax not included", pct: "101" }], ["tax percent abc", { ...ok, tax: "Tax not included", pct: "abc" }], ["tax percent -10", { ...ok, tax: "Tax included", pct: "-10" }],
      // Accepted-or-not boundary values (each would add a line if accepted).
      ["rate with a dollar sign $85", { ...ok, what: "Dollar sign", rate: "$85" }], ["rate 85$", { ...ok, what: "Dollar after", rate: "85$" }], ["rate with 6 decimals 85.123456", { ...ok, what: "Six decimals", qty: "3", rate: "85.123456" }],
      ["rate 0", { ...ok, what: "Zero rate", rate: "0" }], ["rate with spaces around", { ...ok, what: "Spaced rate", rate: "  85  " }],
      ["quantity 1000000000", { ...ok, what: "Billion", qty: "1000000000", rate: "1" }],
      ["description 300+ characters", { ...ok, what: "D".repeat(150) + " " + "E".repeat(170) }],
      ["description with quotes, commas and a line break", { ...ok, what: 'Wall "A", north\nside, 2.7 m high' }],
      ["unit of 40 characters", { ...ok, what: "Long unit", unit: "u".repeat(40) }],
      ["tax percent 10 not included", { ...ok, what: "Taxed", tax: "Tax not included", pct: "10" }], ["tax included no percent", { ...ok, what: "Tax incl", tax: "Tax included" }],
    ];
    for (const [name, v] of cases) { report.A.push(await attempt(page, name, v)); console.log(tag, "A", name, report.A.at(-1).added ? "ADDED" : "refused: " + (report.A.at(-1).problem?.text ?? "").slice(0, 80)); }
    // One capture of a refusal and one of the long description card.
    await setForm(page, { what: "Walls", qty: "10", unit: "m", rate: "1,250" }); await clickAdd(page); report.A_refusalShot = await shot(page, "refusal-comma-rate");
    report.A_cards = await lineCards(page); report.A_final = await state(page);
    await sec(page).locator("h3, h4").filter({ hasText: /^D{20}/ }).first().scrollIntoViewIfNeeded().catch(() => {}); report.A_longShot = await shot(page, "long-description-card");
    await context.close();
  }
  // B. Repeats and downstream (one project).
  {
    const { context, page } = await newProject(); const B = report.B; B.steps = [];
    const walls = { what: "Walls", qty: "22.13", unit: "m", rate: "85" };
    for (let k = 1; k <= 5; k++) B.steps.push(await attempt(page, `same line ${k} of 5`, walls));
    B.steps.push(await attempt(page, "changed rate 90", { what: "Walls", qty: "10", unit: "m", rate: "90" }));
    B.steps.push(await attempt(page, "same description in m2, tax not included 10", { what: "Walls", qty: "5", unit: "m2", rate: "40", tax: "Tax not included", pct: "10" }));
    B.steps.push(await attempt(page, "lower-case walls", { what: "walls", qty: "3", unit: "m", rate: "85" }));
    for (const s of B.steps) console.log(tag, "B", s.name, s.added, s.booksAdded);
    B.cards = await lineCards(page); B.state = await state(page);
    B.newerPricingNotes = await sec(page).evaluate((e) => (e.innerText.match(/Newer pricing[^\n]*/g) || []).slice(0, 10));
    await sec(page).getByRole("heading", { name: "Worksheet subtotals" }).scrollIntoViewIfNeeded(); B.subtotalShot = await shot(page, "subtotals-after-8-lines");
    // Export priced worksheet CSV.
    { const b = sec(page).getByRole("button", { name: "Export priced worksheet CSV", exact: true }); await b.scrollIntoViewIfNeeded(); const [dl] = await Promise.all([page.waitForEvent("download"), b.click()]); const p = join(outDir, `priced-worksheet-${tag}.csv`); await dl.saveAs(p); const text = readFileSync(p, "utf8"); const rows = csvRows(text.trim()); B.csv = { file: dl.suggestedFilename(), rows: rows.length, header: rows[0], first: rows[1], last: rows.at(-1) }; }
    // Library listing.
    await sec(page).getByRole("button", { name: /^Library/ }).click(); await page.waitForTimeout(600); B.library = (await sec(page).innerText()).replace(/\n+/g, " | ").slice(0, 2500); B.libraryShot = await shot(page, "library-after-typed-lines");
    // Settings.
    await page.getByRole("button", { name: "Settings", exact: true }).first().click(); await page.waitForTimeout(1000); B.settings = await page.evaluate(() => { const t = document.body.innerText; const i = t.search(/Price sheets|price sheet/i); return { mentionsTyped: /Typed rate|Typed by you/.test(t), excerpt: t.slice(Math.max(0, i - 100), i + 700).replace(/\n+/g, " | ") }; }); B.settingsShot = await shot(page, "settings");
    await page.keyboard.press("Escape"); await page.waitForTimeout(400); const close = page.getByRole("button", { name: /^Close/ }).first(); if (await close.count() && await close.isVisible()) await close.click(); await page.waitForTimeout(300);
    // Draft quote PDF.
    await sec(page).getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Draft quote", exact: true }).first().click(); await page.waitForTimeout(700);
    const sum = page.locator("summary", { hasText: "Prepare a draft quote PDF" }).first(); if (!(await sum.evaluate((s) => s.parentElement.open))) await sum.click(); await page.waitForTimeout(500);
    for (const [l, v] of [["Quote from", "Checker Builds (synthetic)"], ["Quote customer", "Synthetic client"], ["Quote reference", "Q-040"], ["Quote validity days", "30"], ["Quote site address", "Synthetic site"]]) await page.getByLabel(l, { exact: true }).fill(v);
    { const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download draft quote PDF", exact: true }).click()]); const p = join(outDir, `draft-quote-${tag}.pdf`); await dl.saveAs(p); const pages = await pdfText(p); const all = pages.join(" "); B.quote = { file: dl.suggestedFilename(), pages: pages.length, typedMentions: all.match(/[^.]{0,80}[Tt]yped[^.]{0,120}/g) ?? [], estimatorSentence: all.match(/[^.]{0,60}entered by the estimator[^.]{0,80}/g) ?? [], takeoffSentence: all.match(/[^.]{0,60}Quantities come from[^.]{0,80}/g) ?? [], total: all.match(/[^ ]{0,10} ?Total[^A-Za-z]{0,40}[A-Z]{3} ?[0-9.,]+/g) ?? [], text: all.slice(0, 4000) }; }
    B.quoteShot = await shot(page, "draft-quote-section");
    // Import a real supplier CSV after typed books exist.
    {
      const s = sec(page); await s.getByRole("button", { name: "Import price sheet" }).click(); await s.locator('input[aria-label="Supplier price file"]').setInputFiles(RATES); await page.waitForTimeout(800);
      await s.getByLabel("Price book name", { exact: true }).fill("Real supplier sheet"); await s.getByLabel("Supplier", { exact: true }).fill("Synthetic Supplies"); await s.getByLabel("Currency code", { exact: true }).fill("AUD"); await s.locator("label:has-text('Tax basis') select").selectOption("exclusive");
      await s.getByLabel("Effective date", { exact: true }).fill("2026-10-26"); await s.getByLabel("Source reference", { exact: true }).fill("synthetic sheet"); await s.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500); await s.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(1000);
      B.importAfter = await state(page);
      await s.getByRole("button", { name: /^Library/ }).click(); await page.waitForTimeout(500); B.libraryAfterImport = (await s.innerText()).replace(/\n+/g, " | ").slice(0, 1800);
    }
    // Reload: are all lines back?
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(2000); await openWorksheet(page); B.afterReload = await state(page);
    await context.close();
  }
  // C. Interaction (one project).
  {
    const { context, page } = await newProject(); const C = report.C;
    await setForm(page, { what: "Enter test", qty: "2", unit: "m", rate: "10" }); const before = await state(page); await form(page).getByLabel("Your rate for one unit (AUD)", { exact: true }).press("Enter"); await page.waitForTimeout(900); const after = await state(page);
    C.enterSubmits = { added: after.worksheet - before.worksheet, problem: after.problem };
    C.doubleClick = await attempt(page, "double-click on Add", { what: "Double click", qty: "2", unit: "m", rate: "10" }, "dblclick");
    // Reload with a half-filled form.
    await setForm(page, { what: "Half filled", qty: "7" }); const b2 = await state(page);
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(2000); await openWorksheet(page); await ensureOpen(page);
    C.reloadHalfFilled = { linesBefore: b2.worksheet, linesAfter: (await state(page)).worksheet, fieldsAfter: await values(page), where: await page.evaluate(() => document.querySelector("[aria-current=page], [aria-pressed=true]")?.textContent?.trim()) };
    // Two tabs on the same project: the second tab opens on a lock card, takes over and adds a line; the first tab is then locked; it takes back.
    const lockText = async (p) => p.evaluate(() => { const t = document.body.innerText; return /open in another window/.test(t) ? t.slice(0, 260).replace(/\n+/g, " | ") : null; });
    const p2 = await context.newPage(); watch(p2); await p2.goto(baseUrl, { waitUntil: "domcontentloaded" }); await p2.waitForTimeout(5000);
    C.tabs = { tab2OnOpen: await lockText(p2) }; C.tabs.tab2LockShot = await shot(p2, "second-tab-lock-card");
    await p2.getByRole("button", { name: "Take Over Session", exact: true }).click(); await p2.waitForSelector("[data-hydration-status=ready]", { timeout: 60000 }); await p2.waitForTimeout(1500); await openWorksheet(p2);
    C.tabs.tab2Adds = await attempt(p2, "tab 2 adds a line after taking over", { what: "Tab two", qty: "1", unit: "m", rate: "5" });
    await page.waitForTimeout(2000); C.tabs.tab1AfterTakeover = await lockText(page); C.tabs.tab1FormsLeft = await form(page).count(); C.tabs.tab1LockShot = await shot(page, "first-tab-locked");
    await page.getByRole("button", { name: "Take Over Session", exact: true }).click(); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 60000 }); await page.waitForTimeout(1500); await openWorksheet(page);
    C.tabs.tab1TakesBack = { state: await state(page), cards: await lineCards(page) };
    C.tabs.tab1Adds = await attempt(page, "tab 1 adds a line after taking back", { what: "Tab one", qty: "1", unit: "m", rate: "6" });
    await page.waitForTimeout(1500); C.tabs.tab2AfterTakeBack = await lockText(p2); await p2.close();
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(2000); await openWorksheet(page);
    C.tabs.afterReload = { state: await state(page), cards: await lineCards(page) };
    await context.close();
  }
} catch (e) { report.error = e.message.slice(0, 500); console.log("ERROR", report.error); }
finally {
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(outDir, `break-${tag}.json`), JSON.stringify(report, null, 2) + "\n"); await browser.close();
}
