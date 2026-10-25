// Walk 43: an independent re-check of the typed-rate second pass (integration 244ad7fe) with the walk-40 break list plus the chief's list. Headless Chromium,
// a fresh browser context per part, the synthetic printed-scale plan opened first, real pointer clicks. Parts:
//   A refusals and limits, wording on the cards; B one book per description and unit, case and spaces, a changed rate, 50 revisions and the 51st;
//   C a half-typed line across a reload and a second tab, Enter, a double-click; D a 300-character word: worksheet width, issued summary, PDF;
//   E a quote of only tax-not-stated lines, and a mixed quote (draft and issued); F a 30-line quote, draft and issued (page breaks, totals with labels).
// Usage: node break2.mjs <baseUrl> <outDir> <width> <height>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const [baseUrl, outDir, w, h] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const tag = +w > 1000 ? "desktop" : "tablet";
const repo = resolve(import.meta.dirname, "..", "..", "..", "..");
const PLAN = join(repo, "proof/growth/2026-10-25-plan-trace-always-ask/fixture/Synthetic-Printed-Scale-Plan.pdf");
const { getDocument } = await import("file:///" + join(repo, "node_modules/pdfjs-dist/legacy/build/pdf.mjs").replace(/\\/g, "/"));
const localDay = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
const report = { baseUrl, viewport: { width: +w, height: +h }, localDay, startedAt: new Date().toISOString(), parts: {}, browserLog: [] };
const browser = await chromium.launch({ headless: true });
let shotN = 0;
const shot = async (page, name) => { const f = `w43-${tag}-${String(++shotN).padStart(2, "0")}-${name}.png`; await page.screenshot({ path: join(outDir, f) }); return f; };

// PDF text as lines: items grouped by page and rounded y, left to right; plus each item's right edge against the page width.
async function pdfLines(file) {
  const doc = await getDocument({ data: new Uint8Array(readFileSync(file)) }).promise; const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const pg = await doc.getPage(p); const vp = pg.getViewport({ scale: 1 }); const items = (await pg.getTextContent()).items.filter((x) => x.str.trim());
    const rows = new Map(); let maxRight = 0;
    for (const it of items) { const y = Math.round(it.transform[5]); const x = it.transform[4]; maxRight = Math.max(maxRight, x + it.width); if (!rows.has(y)) rows.set(y, []); rows.get(y).push({ x, s: it.str }); }
    const lines = [...rows.entries()].sort((a, b) => b[0] - a[0]).map(([y, r]) => r.sort((a, b) => a.x - b.x).map((q) => q.s).join(" ").replace(/\s+/g, " ").trim());
    pages.push({ page: p, width: Math.round(vp.width), maxRight: Math.round(maxRight), lines });
  }
  return pages;
}
function quoteChecks(pages, kind) {
  const all = pages.flatMap((p) => p.lines.map((l) => ({ p: p.page, l })));
  const recordAt = all.findIndex((x) => /^Record details/.test(x.l));
  const customer = recordAt >= 0 ? all.slice(0, recordAt) : all;
  const totalLines = all.filter((x) => /^Total\b/.test(x.l)).map((x) => `p${x.p}: ${x.l}`);
  const bareTotal = all.filter((x) => /^Total( AUD)? AUD [\d.]+$/.test(x.l) || /^Total [\d.]+$/.test(x.l)).map((x) => x.l);
  // A total's label and amount on one line and on the same page as the line before it (not orphaned at the top of a page).
  const orphan = []; for (const p of pages) { const i = p.lines.findIndex((l) => /^(Total|Subtotal|Tax)\b/.test(l)); if (i === 0 && p.page > 1) orphan.push(`page ${p.page} starts with "${p.lines[0]}"`); }
  return { kind, pages: pages.length, pageWidth: pages[0]?.width, maxRightPerPage: pages.map((p) => p.maxRight), totalLines, bareTotal, orphanTotalsAtPageTop: orphan,
    prepared: (all.find((x) => /^Prepared:/.test(x.l)) || {}).l ?? null, issued: (all.find((x) => /^Issued:/.test(x.l)) || {}).l ?? null, preparedIsLocalDay: all.some((x) => x.l === `Prepared: ${localDay}`),
    typedByYouOnCustomerPages: customer.some((x) => /Typed by you/i.test(x.l)), hashOnCustomerPages: customer.some((x) => /SHA-256|[0-9a-f]{40,}/.test(x.l)),
    recordDetailsLast: recordAt < 0 ? null : !all.slice(recordAt + 1).some((x) => /^(Description|Basis of this|Exclusions|Approved estimate)/.test(x.l)),
    quantitySentence: all.filter((x) => /[Qq]uantities (were|come|entered)|All quantities/.test(x.l)).map((x) => x.l), groupNote: all.filter((x) => /not added together/.test(x.l)).map((x) => x.l) };
}

function watch(page) { page.setDefaultTimeout(30000); page.on("pageerror", (e) => report.browserLog.push("pageerror: " + e.message.slice(0, 200))); page.on("console", (m) => { if (m.type() === "error") report.browserLog.push("console: " + m.text().slice(0, 160)); }); page.on("dialog", (d) => { report.browserLog.push("dialog: " + d.message().slice(0, 100)); d.accept().catch(() => {}); }); }
async function newProject() {
  const context = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, acceptDownloads: true }); const page = await context.newPage(); watch(page);
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(1500);
  const [ch] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]); await ch.setFiles(PLAN); await page.waitForTimeout(3500);
  await openWorksheet(page); return { context, page };
}
async function openWorksheet(page) { await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click(); await page.waitForTimeout(1500); const t = sec(page).getByRole("button", { name: /^Priced worksheet/ }); if ((await t.getAttribute("aria-pressed")) !== "true") { await t.click(); await page.waitForTimeout(500); } }
const sec = (page) => page.locator('section[aria-label="Project price books"]');
const form = (page) => page.locator("form[data-typed-rate]");
async function ensureOpen(page) { const d = sec(page).locator('details:has(> summary:has-text("Price a line with your own rate"))').first(); if (await d.count() && !(await d.evaluate((x) => x.open))) { await d.locator("> summary").click(); await page.waitForTimeout(250); } }
async function setForm(page, v) {
  await ensureOpen(page); const f = form(page); const put = async (label, val) => { const x = f.getByLabel(label, { exact: true }); await x.fill(""); if (val != null && val !== "") await x.fill(val); };
  await put("What is it", v.what); await put("Quantity", v.qty); if (v.unit !== undefined) await put("Unit", v.unit); await put("Your rate for one unit (AUD)", v.rate);
  if (v.tax) { await f.locator("select").first().selectOption({ label: v.tax }); await page.waitForTimeout(120); } const pct = f.getByLabel("Tax percent (optional)", { exact: true }); if (v.pct !== undefined && await pct.count()) await pct.fill(v.pct);
}
const fieldValues = (page) => form(page).locator("input, select").evaluateAll((es) => es.map((e) => (e.tagName === "SELECT" ? e.options[e.selectedIndex].textContent : e.value)));
async function counts(page) { const s = sec(page); const n = async (re) => Number(((await s.getByRole("button", { name: re }).first().innerText().catch(() => "")).match(/\((\d+)\)/) ?? [])[1]); return { lines: await n(/^Priced worksheet/), books: await n(/^Library/) }; }
async function problem(page) { const p = form(page).locator("[data-typed-rate-problem]"); return (await p.count()) ? (await p.innerText()).replace(/\s+/g, " ").trim() : null; }
async function add(page, v, how = "click") {
  const before = await counts(page); await setForm(page, v); const typedLengths = { what: (v.what ?? "").length, unit: (v.unit ?? "").length }; const inField = await fieldValues(page);
  const b = form(page).getByRole("button", { name: "Add priced line", exact: true }); await b.scrollIntoViewIfNeeded(); if (how === "dblclick") await b.dblclick(); else if (how === "enter") await form(page).getByLabel("Your rate for one unit (AUD)", { exact: true }).press("Enter"); else await b.click(); await page.waitForTimeout(800);
  const after = await counts(page); return { added: after.lines - before.lines, booksAdded: after.books - before.books, problem: await problem(page), fieldLengths: { what: inField[0]?.length, unit: inField[2]?.length }, typedLengths, fieldsAfter: await fieldValues(page) };
}
const cards = (page) => sec(page).evaluate((e) => e.innerText.split("Remove this priced line").slice(0, -1).map((b) => b.split("\n").filter(Boolean).slice(-4).join(" | ")));
async function fillQuote(page) {
  const go = page.getByRole("button", { name: "Draft quote", exact: true }).first(); if (await go.count()) await go.click(); else { await page.getByRole("button", { name: "Go to sections" }).click(); await page.getByRole("button", { name: "Draft quote", exact: true }).first().click(); } await page.waitForTimeout(600);
  const sum = page.locator("summary", { hasText: "Prepare a draft quote PDF" }).first(); if (!(await sum.evaluate((x) => x.parentElement.open))) await sum.click(); await page.waitForTimeout(300);
  for (const [l, v] of [["Quote from", "Checker Builds (synthetic)"], ["Quote customer", "Synthetic client"], ["Quote site address", "Synthetic site"]]) await page.getByLabel(l, { exact: true }).fill(v);
  return page.getByLabel("Quote reference", { exact: true }).inputValue();
}
async function download(page, button, file) { const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.getByRole("button", { name: button, exact: true }).first().click()]); const p = join(outDir, file); await dl.saveAs(p); return p; }
async function issue(page) {
  await page.getByRole("button", { name: "Review quote for issue", exact: true }).click(); await page.waitForTimeout(800);
  await page.getByLabel("Approved by", { exact: true }).fill("Synthetic Checker"); await page.getByLabel("Revision label", { exact: true }).fill("A"); await page.getByLabel("Quote exclusions", { exact: true }).fill("Council fees\nSoil removal");
  await page.getByRole("button", { name: "Mark quote as issued", exact: true }).click(); await page.waitForTimeout(1500);
  return page.evaluate(() => { const hh = [...document.querySelectorAll("h2,h3,h4")].find((x) => /^Issued Q-/.test(x.textContent.trim())); if (!hh) return null; const r = hh.getBoundingClientRect(); return { heading: hh.textContent.trim(), top: Math.round(r.top), inView: r.top >= 0 && r.bottom <= innerHeight }; });
}
async function part(name, fn) { const t0 = Date.now(); try { report.parts[name] = await fn(); } catch (e) { report.parts[name] = { error: e.message.slice(0, 400) }; } report.parts[name].ms = Date.now() - t0; console.log(tag, name, report.parts[name].error ? "ERROR " + report.parts[name].error.slice(0, 160) : "ok"); }

try {
  await part("A_refusals_limits_wording", async () => {
    const { context, page } = await newProject(); const out = { opensOnWorksheet: await sec(page).getByRole("button", { name: /^Priced worksheet/ }).getAttribute("aria-pressed"), cases: [] };
    const ok = { what: "Walls", qty: "10", unit: "m", rate: "85", tax: "Not sure" };
    const cases = [["empty form", { what: "", qty: "", unit: "", rate: "" }], ["quantity 0", { ...ok, qty: "0" }], ["rate 0", { ...ok, rate: "0" }], ["quantity 0.000", { ...ok, qty: "0.000" }],
      ["description 301", { ...ok, what: "D".repeat(301) }], ["unit 41", { ...ok, unit: "u".repeat(41) }], ["rate 1,250", { ...ok, rate: "1,250" }], ["rate -85", { ...ok, rate: "-85" }], ["rate 7 decimals", { ...ok, rate: "85.1234567" }],
      ["quantity 1000000001", { ...ok, qty: "1000000001" }], ["quantity 7 decimals", { ...ok, qty: "1.1234567" }], ["rate 1000000000000", { ...ok, rate: "1000000000000" }], ["tax percent 101", { ...ok, tax: "No, tax is extra", pct: "101" }],
      ["description 300 (accepted?)", { ...ok, what: "E".repeat(300), qty: "1" }], ["unit 40 (accepted?)", { ...ok, what: "Long unit", unit: "u".repeat(40), qty: "1" }], ["rate 6 decimals (accepted?)", { ...ok, what: "Six decimals", qty: "3", rate: "85.123456" }],
      ["quantity 1000000000 (accepted?)", { ...ok, what: "Billion", qty: "1000000000", rate: "1" }], ["quantity 6 decimals (accepted?)", { ...ok, what: "Qty six", qty: "1.123456", rate: "10" }], ["rate 999999999.99 (accepted?)", { ...ok, what: "Big rate", qty: "1", rate: "999999999.99" }],
      ["$85 (accepted?)", { ...ok, what: "Dollar", rate: "$85", qty: "2" }], ["one line for wording", { ...ok, what: "Wording check", qty: "4", rate: "5" }]];
    for (const [n, v] of cases) out.cases.push({ name: n, ...(await add(page, v)) });
    out.cards = await cards(page); out.subtotals = await sec(page).evaluate((e) => { const x = e.innerText; const i = x.indexOf("Worksheet subtotals"); return x.slice(i, i + 260).replace(/\n+/g, " | "); });
    out.wording = await sec(page).evaluate((e) => ({ taxUnspecified: /tax unspecified/.test(e.innerText), taxNotStated: /tax not stated/.test(e.innerText), sourceLine: /source line \d/.test(e.innerText), oneLines: /\b1 lines\b/.test(e.innerText), typedByYou: /Typed by you/.test(e.innerText) }));
    await setForm(page, { what: "Walls", qty: "10", unit: "m", rate: "0" }); await form(page).getByRole("button", { name: "Add priced line", exact: true }).click(); await page.waitForTimeout(500); await form(page).scrollIntoViewIfNeeded(); out.zeroRefusalShot = await shot(page, "zero-rate-refused");
    await setForm(page, { what: "D".repeat(301), qty: "10", unit: "m", rate: "85" }); await form(page).getByRole("button", { name: "Add priced line", exact: true }).click(); await page.waitForTimeout(500); out.longRefusalShot = await shot(page, "301-characters-refused");
    await context.close(); return out;
  });
  await part("B_books_case_revisions", async () => {
    const { context, page } = await newProject(); const steps = [];
    for (const [n, v] of [["Walls per m", { what: "Walls", qty: "22.13", unit: "m", rate: "85", tax: "Not sure" }], ["Walls per m2", { what: "Walls", qty: "5", unit: "m2", rate: "40" }], ["walls per m (lower case)", { what: "walls", qty: "3", unit: "m", rate: "85" }], ["'  walls  ' per m (spaces)", { what: "  walls  ", qty: "2", unit: "m", rate: "85" }], ["WALLS per M", { what: "WALLS", qty: "1", unit: "M", rate: "85" }]]) steps.push({ name: n, ...(await add(page, v)) });
    const c1 = await cards(page); const newerAfterM2 = await sec(page).evaluate((e) => (e.innerText.match(/Newer pricing is available/g) || []).length);
    steps.push({ name: "Walls per m, rate changed to 90", ...(await add(page, { what: "Walls", qty: "10", unit: "m", rate: "90" })) }); const newerAfterChange = await sec(page).evaluate((e) => (e.innerText.match(/Newer pricing is available/g) || []).length);
    await sec(page).getByRole("button", { name: /^Library/ }).click(); await page.waitForTimeout(500); const library = await sec(page).evaluate((e) => (e.innerText.match(/Typed rate: [^\n]+/g) || []).slice(0, 10)); const libraryShot = await shot(page, "library-two-walls-books"); await sec(page).getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(400);
    // 50 revisions of one rate: rates 1..50, then 51.
    const rev = []; for (let k = 1; k <= 51; k++) { const r = await add(page, { what: "Revision test", qty: "1", unit: "ea", rate: String(k) }); if (k <= 2 || k >= 49) rev.push({ rate: k, added: r.added, booksAdded: r.booksAdded, problem: r.problem }); }
    const lastCard = (await cards(page)).filter((c) => /Revision test/.test(c)).slice(-1)[0];
    const revShot = await shot(page, "51st-revision"); await context.close();
    return { steps, cardsAfterFive: c1, newerMarksAfterM2AndCases: newerAfterM2, newerMarksAfterRateChange: newerAfterChange, library, libraryShot, revisions: rev, lastRevisionCard: lastCard, revShot };
  });
  await part("C_draft_reload_tab_enter_double", async () => {
    const { context, page } = await newProject(); const out = {};
    out.enter = await add(page, { what: "Enter test", qty: "2", unit: "m", rate: "10", tax: "Not sure" }, "enter"); out.doubleClick = await add(page, { what: "Double click", qty: "2", unit: "m", rate: "10" }, "dblclick");
    await setForm(page, { what: "Half typed", qty: "7", unit: "m", rate: "" }); await page.waitForTimeout(800); out.halfTyped = await fieldValues(page);
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector("[data-hydration-status=ready]", { timeout: 120000 }); await page.waitForTimeout(2000); await openWorksheet(page); await ensureOpen(page);
    out.afterReload = { fields: await fieldValues(page), where: await page.evaluate(() => [...document.querySelectorAll("[aria-pressed=true]")].map((e) => e.textContent.trim().slice(0, 30)).slice(0, 3)), notice: await sec(page).evaluate((e) => (e.innerText.match(/[^\n]*(restored|draft|kept|half)[^\n]*/i) || [null])[0]) }; out.reloadShot = await shot(page, "half-typed-after-reload");
    const p2 = await context.newPage(); watch(p2); await p2.goto(baseUrl, { waitUntil: "domcontentloaded" }); await p2.waitForTimeout(5000); const take = p2.getByRole("button", { name: "Take Over Session", exact: true }); out.secondTabLock = await take.count();
    if (out.secondTabLock) { await take.click(); await p2.waitForSelector("[data-hydration-status=ready]", { timeout: 60000 }); await p2.waitForTimeout(1500); }
    await openWorksheet(p2); await ensureOpen(p2); out.secondTab = { fields: await fieldValues(p2) }; await context.close(); return out;
  });
  await part("D_long_word_layout", async () => {
    const { context, page } = await newProject(); const word = "W".repeat(300); const out = {};
    out.add = await add(page, { what: word, qty: "1", unit: "m", rate: "85", tax: "No, tax is extra", pct: "10" });
    out.worksheet = await page.evaluate(() => { const c = document.querySelector(".workspace-central-content"); return c ? { clientWidth: c.clientWidth, scrollWidth: c.scrollWidth } : null; });
    out.pageOverflowPx = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); await sec(page).locator("h3, h4").filter({ hasText: /^WWWW/ }).first().evaluate((e) => e.scrollIntoView({ block: "center" })).catch(() => {}); out.worksheetShot = await shot(page, "300-character-word-worksheet");
    await fillQuote(page); out.draft = quoteChecks(await pdfLines(await download(page, "Download draft quote PDF", `long-word-draft-${tag}.pdf`)), "draft");
    out.issuedInView = await issue(page);
    out.issuedSummary = await page.evaluate(() => { const hh = [...document.querySelectorAll("h2,h3,h4")].find((x) => /^Issued Q-/.test(x.textContent.trim())); const box = hh?.parentElement; if (!box) return null; const cells = [...box.querySelectorAll("td")]; const wide = cells.filter((td) => td.scrollWidth > td.clientWidth + 1).length; const tables = [...box.querySelectorAll("table")].map((t) => ({ client: t.parentElement.clientWidth, scroll: t.scrollWidth })); const amounts = cells.filter((td) => /AUD [\d.]+/.test(td.textContent)).map((td) => { const r = td.getBoundingClientRect(); return { text: td.textContent.trim(), lines: Math.round(r.height / parseFloat(getComputedStyle(td).lineHeight || "20")) }; }); return { cellsOverflowing: wide, tables, amounts: amounts.slice(0, 6), boxWidth: box.clientWidth, boxScroll: box.scrollWidth }; });
    out.issuedShot = await shot(page, "issued-with-300-character-word");
    out.issued = quoteChecks(await pdfLines(await download(page, "Download issued quote PDF", `long-word-issued-${tag}.pdf`)), "issued"); await context.close(); return out;
  });
  await part("E_quotes_not_stated_and_mixed", async () => {
    const { context, page } = await newProject(); const out = {};
    await add(page, { what: "Site clean", qty: "1", unit: "item", rate: "250", tax: "Not sure" }); await add(page, { what: "Skip bin", qty: "2", unit: "ea", rate: "380.5" });
    out.reference = await fillQuote(page); out.notStatedDraft = quoteChecks(await pdfLines(await download(page, "Download draft quote PDF", `not-stated-draft-${tag}.pdf`)), "draft only not stated");
    out.issuedInView = await issue(page); out.notStatedIssued = quoteChecks(await pdfLines(await download(page, "Download issued quote PDF", `not-stated-issued-${tag}.pdf`)), "issued only not stated");
    await context.close();
    const p = await newProject(); const page2 = p.page;
    await add(page2, { what: "Walls", qty: "22.13", unit: "m", rate: "85", tax: "No, tax is extra", pct: "10" }); await add(page2, { what: "Site clean", qty: "1", unit: "item", rate: "250", tax: "Not sure" }); await add(page2, { what: "Gate hardware", qty: "2", unit: "set", rate: "44", tax: "Yes, tax is included", pct: "10" });
    await fillQuote(page2); out.mixedDraft = quoteChecks(await pdfLines(await download(page2, "Download draft quote PDF", `mixed-draft-${tag}.pdf`)), "draft mixed (extra, not sure, included)");
    out.mixedIssuedInView = await issue(page2); out.mixedIssued = quoteChecks(await pdfLines(await download(page2, "Download issued quote PDF", `mixed-issued-${tag}.pdf`)), "issued mixed");
    await p.context.close(); return out;
  });
  await part("F_thirty_lines", async () => {
    const { context, page } = await newProject(); for (let k = 1; k <= 30; k++) await add(page, { what: `Item ${String(k).padStart(2, "0")} synthetic line`, qty: String(k), unit: "m", rate: "12.5", tax: k === 1 ? "No, tax is extra" : undefined, pct: k === 1 ? "10" : undefined });
    const c = await counts(page); await fillQuote(page); const draft = quoteChecks(await pdfLines(await download(page, "Download draft quote PDF", `thirty-draft-${tag}.pdf`)), "draft 30 lines");
    const inView = await issue(page); const issued = quoteChecks(await pdfLines(await download(page, "Download issued quote PDF", `thirty-issued-${tag}.pdf`)), "issued 30 lines");
    const draftPages = await pdfLines(join(outDir, `thirty-draft-${tag}.pdf`)); const issuedPages = await pdfLines(join(outDir, `thirty-issued-${tag}.pdf`));
    const tail = (pages) => pages.map((p) => ({ page: p.page, first: p.lines.slice(0, 3), last: p.lines.slice(-4) }));
    await context.close(); return { counts: c, draft, issued, inView, draftPageEdges: tail(draftPages), issuedPageEdges: tail(issuedPages) };
  });
} catch (e) { report.error = e.message.slice(0, 400); console.log("ERROR", report.error); }
finally { report.finishedAt = new Date().toISOString(); writeFileSync(join(outDir, `break2-${tag}.json`), JSON.stringify(report, null, 2) + "\n"); await browser.close(); }
