// E-06 "Apply and remove a price book": "Impact preview preserves manual overrides and supports undo." Analysis journey, real clicks, one project, five revisions of ONE price book (synthetic CSVs in ../fixture, imported through the real
// import form: r1 AUD tax excluded; r2 changes three rates, changes one unit, drops one code and adds one; r3 the same content in NZD; r4 the same content tax inclusive; r5 changes every rate again). Six priced lines on r1 (quantities 2 to 7,
// one of them from a rate with no stock code). Every number below is arithmetic on the fixtures, written here.
//   S1 setup; S2 the preview of r2 (three change, three cannot, each with its reason and its rate arrow); S3 the previews of r3 (currency) and r4 (tax basis): nothing can be applied and the Apply button is disabled; S4 a preview changes nothing stored;
//   S5 apply r2: the pins and the worksheet subtotal equal the arithmetic; S6 reload, then undo: the pins and the subtotal are back exactly; S7 TWO WINDOWS: a second tab opens read-only and takes the session over; tab A, with a preview made before, then applies it;
//   S8 the undo is ONE level: apply r5 on top of r2, undo, and the first apply can no longer be undone; S9 undo after the whole book was removed is refused and changes nothing, and works once the removal is undone.
//   node e06-apply-analysis-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet|phone]
// phone 390x844 is a look only (checks recorded as observations).
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, clean, makeEvidence, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const mutateName = args.find((a) => a.startsWith("--mutate="))?.slice(9) ?? null; // an expected-red run: ONE served module is changed in flight by a browser route; no source file is edited
const MUTATION = mutateName ? JSON.parse(readFileSync(join(import.meta.dirname, "predictions-breaks.json"), "utf8")).breaks[mutateName] : null;
if (mutateName && !MUTATION) throw new Error(`no such mutation ${mutateName}`);
const PHONE = { name: "phone-390x844", width: 390, height: 844, lookOnly: true };
const sizes = [...viewports, PHONE].filter((v) => (only ? v.name.startsWith(only) : !v.lookOnly));
const shotDir = join(packageDir, "runs", tag);
mkdirSync(shotDir, { recursive: true });
const FIX = (name) => join(packageDir, "fixture", name);
const csv = (name) => readFileSync(FIX(name), "utf8").trim().split(/\r?\n/).slice(1).map((l) => { const [code, description, unit, rate] = l.split(","); return { code, description, unit, rate: Number(rate) }; });
const R = { r1: csv("a-r1.csv"), r2: csv("a-r2.csv"), r5: csv("a-r5.csv") };
const BOOK = "E06 analysis rates", QTY = [2, 3, 4, 5, 6, 7];
const money = (n) => n.toFixed(2);
const flat = (t) => String(t ?? "").replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------- the arithmetic (plain numbers from the fixtures)
const lines = R.r1.map((row, i) => ({ code: row.code, qty: QTY[i], rate1: row.rate }));
const row = (rev, code) => R[rev].find((r) => r.code === code);
const subtotal = (pin) => lines.reduce((s, l) => s + l.qty * (pin[l.code || "(none)"] ?? l.rate1), 0);
const afterR2 = Object.fromEntries(lines.filter((l) => l.code && row("r2", l.code) && row("r2", l.code).unit === "ea").map((l) => [l.code, row("r2", l.code).rate]));
const WANT = {
  before: subtotal({}), afterR2: subtotal(afterR2),
  r2: { change: ["A-POST", "A-PAL", "A-GATE"], unit: "A-RAIL", missing: "A-CAP", noCode: "(none)" },
  arrow: { "A-POST": ["10.00", "11.50", "+1.5"], "A-PAL": ["3.00", "3.00", "+0"], "A-GATE": ["100.00", "120.00", "+20"] },
};

// ---------------------------------------------------------------- driving the page
const section = (page) => page.locator('section[aria-label="Project price books"]');
const applyBox = (page) => section(page).locator('[aria-label="Apply a price book revision"]');
const stored = (page) => page.evaluate(() => { for (const [k, v] of Object.entries(localStorage)) if (k.startsWith("xray:price-books:v1:")) { const l = JSON.parse(v); return { key: k, raw: v, revision: l.revision, worksheet: l.worksheet.map((w) => ({ id: w.id, bookRevision: w.bookRevision, sourceLine: w.sourceLine, quantity: w.quantity })), lastApply: l.lastApply ? { revision: l.lastApply.appliedRevision, lines: l.lastApply.lines.length } : null, removals: (l.removals ?? []).length, books: l.books.map((b) => ({ name: b.name, archived: !!b.archived, revisions: b.revisions.length })) }; } return null; });
async function openEstimate(page) {
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60000 });
  await page.waitForTimeout(800);
  return section(page);
}
async function importRevision(page, file, { target, name, reference, date, currency = "AUD", tax = "exclusive" }) {
  const s = section(page);
  await s.getByRole("button", { name: "Import price sheet" }).click();
  await s.locator('input[aria-label="Supplier price file"]').setInputFiles(FIX(file)); await page.waitForTimeout(600);
  if (target) await s.locator("label:has-text('Save as') select").selectOption({ label: target });
  if (name) await s.getByLabel("Price book name", { exact: true }).fill(name);
  await s.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
  await s.getByLabel("Currency code", { exact: true }).fill(currency);
  await s.locator("label:has-text('Tax basis') select").selectOption(tax);
  await s.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await s.getByLabel("Effective date", { exact: true }).fill(date);
  await s.getByLabel("Source reference", { exact: true }).fill(reference);
  await s.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500);
  await s.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900);
}
const preview = async (page, revision) => {
  const a = applyBox(page); await a.scrollIntoViewIfNeeded();
  await a.locator("label:has-text('Price book') select").selectOption({ label: BOOK });
  await a.locator("label:has-text('Apply revision') select").selectOption(String(revision));
  await a.getByRole("button", { name: "Preview changes" }).click(); await page.waitForTimeout(500);
  return a;
};
const cards = (a) => a.locator("article[data-status]").evaluateAll((els) => els.map((e) => ({ status: e.getAttribute("data-status"), text: e.innerText.replace(/\s+/g, " ").trim() })));
const subtotalText = async (page) => flat(await section(page).locator("div.price-review", { hasText: "Worksheet subtotals" }).first().innerText());
function makeRecorder(evidence, walk, lookOnly) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    const r = { viewport: walk.name, stage, id, pass: !!pass, detail: clean(detail) };
    if (lookOnly) { evidence.observations.push(r); console.log(`  look ${pass ? "ok  " : "NOTE"} ${walk.name} ${stage} ${id}: ${r.detail}`); }
    else { evidence.checks.push(r); console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name} ${stage} ${id}: ${r.detail}`); }
    return !!pass;
  };
}
const observe = (evidence, walk, stage, id, data, says) => { evidence.observations.push({ viewport: walk.name, stage, id, data, says: clean(says) }); console.log(`  obs  ${walk.name} ${stage} ${id}: ${clean(says)}`); };
async function shot(page, evidence, walk, name, locator) {
  if (locator) { await locator.evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(350); }
  const file = `${walk.name}-${name}.png`, path = join(shotDir, file), bytes = await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: `runs/${tag}/${file}`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}
const pinsOf = (s, codeOf) => s.worksheet.map((w) => `${codeOf[w.id] ?? w.id.slice(0, 4)}@r${w.bookRevision}`).join(",");

async function walkOne(browser, vp, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk, !!vp.lookOnly);
  let served = 0;
  if (MUTATION) {
    await context.route((url) => url.pathname.endsWith(MUTATION.module), async (route) => {
      const resp = await route.fetch(); const body = await resp.text(); const n = body.split(MUTATION.from).length - 1;
      if (n !== 1) { console.error(`mutation ${mutateName}: the served ${MUTATION.module} contains the old text ${n} times`); await route.fulfill({ response: resp, body }); return; }
      served += 1; await route.fulfill({ response: resp, body: body.replace(MUTATION.from, () => MUTATION.to) });
    });
    await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
  }
  try {
    // ---------------------------------------------------------------- S1 setup: r1, six lines, then r2 to r5 as new revisions of the same book
    await openEstimate(page);
    await importRevision(page, "a-r1.csv", { name: BOOK, reference: "Synthetic E-06 analysis r1", date: "2026-11-01" });
    for (let i = 0; i < R.r1.length; i++) {
      const s = section(page);
      await s.getByText(/^Browse \d+ rates and source details/).click(); await page.waitForTimeout(250);
      await s.getByRole("button", { name: "Use rate" }).nth(i).click(); await page.waitForTimeout(400);
      await s.getByLabel("Quantity (ea)", { exact: true }).fill(String(QTY[i])); await page.waitForTimeout(250);
      await s.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(800);
      await s.getByRole("button", { name: /^Library/ }).click(); await page.waitForTimeout(300);
    }
    const target = `New revision of ${BOOK}`;
    await importRevision(page, "a-r2.csv", { target, reference: "Synthetic E-06 analysis r2", date: "2026-11-02" });
    await importRevision(page, "a-r3-nzd.csv", { target, reference: "Synthetic E-06 analysis r3 NZD", date: "2026-11-03", currency: "NZD" });
    await importRevision(page, "a-r4-tax-inclusive.csv", { target, reference: "Synthetic E-06 analysis r4 tax inclusive", date: "2026-11-04", tax: "inclusive" });
    await importRevision(page, "a-r5.csv", { target, reference: "Synthetic E-06 analysis r5", date: "2026-11-05" });
    await section(page).getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(600);
    const s1 = await stored(page);
    // the code of each stored line, by position, from the order the lines were added
    const codeOf = Object.fromEntries(s1.worksheet.map((w, i) => [w.id, R.r1[i].code || "(none)"]));
    record("S1", "six-priced-lines-on-revision-1-and-five-revisions-of-one-book", s1.worksheet.length === 6 && s1.worksheet.every((w) => w.bookRevision === 1) && s1.books.length === 1 && s1.books[0].revisions === 5 && s1.worksheet.every((w, i) => String(w.quantity) === String(QTY[i])), `${pinsOf(s1, codeOf)}; ${s1.books[0]?.name} has ${s1.books[0]?.revisions} revisions`);
    const sub0 = await subtotalText(page);
    record("S1", "the-worksheet-subtotal-is-the-arithmetic-of-the-fixture", sub0.includes(`AUD ${money(WANT.before)}`), `subtotal says "${sub0.slice(0, 80)}"; arithmetic ${money(WANT.before)} (qty x rate: ${lines.map((l) => `${l.qty}x${l.rate1}`).join(" + ")})`);

    // ---------------------------------------------------------------- S2 the preview of r2
    let a = await preview(page, 2);
    const head = flat(await a.locator("p:has(strong)").first().innerText());
    const c2 = await cards(a);
    const byCode = (cs, code) => cs.find((c) => c.text.startsWith(code === "(none)" ? "No stock code" : code));
    record("S2", "the-preview-counts-are-three-change-and-three-cannot-be-applied", /^3 will change . 3 cannot be applied . 0 manual . 0 already on revision 2/.test(head.replace(/[·•]/g, ".")), head);
    record("S2", "each-changing-line-shows-its-rate-arrow-from-the-fixture", WANT.r2.change.every((code) => { const [from, to, delta] = WANT.arrow[code]; const t = clean(byCode(c2, code)?.text ?? ""); return byCode(c2, code)?.status === "change" && t.includes(`Rate ${from} -> ${to} (${delta})`); }), WANT.r2.change.map((code) => clean(byCode(c2, code)?.text ?? "").slice(0, 70)).join(" | "));
    record("S2", "each-line-that-cannot-change-says-why-in-its-own-words", /Unit differs \(ea to m\); no unit conversion is applied\./.test(byCode(c2, "A-RAIL")?.text ?? "") && /Stock code is not in the new revision\./.test(byCode(c2, "A-CAP")?.text ?? "") && /No stock code to match against the new revision\./.test(byCode(c2, "(none)")?.text ?? "") && ["A-RAIL", "A-CAP", "(none)"].every((c) => byCode(c2, c)?.status === "skipped"), ["A-RAIL", "A-CAP", "(none)"].map((c) => clean(byCode(c2, c)?.text ?? "").slice(0, 100)).join(" | "));
    const previewText = flat(await a.innerText());
    observe(evidence, walk, "S2", "what-the-impact-preview-shows-and-does-not", { showsAMoneyTotal: /\b(?:total|impact)\b|AUD ?\d|123\.00/i.test(previewText.replace(/Rate \d+\.\d+ -> \d+\.\d+/g, "")), changeCountIncludesALineWhoseRateStays: /Rate 3\.00 .{1,3} 3\.00/.test(previewText) },
      `the preview lists rates per unit and counts lines; it shows ${/AUD ?\d|123\.00/.test(previewText) ? "a money amount" : "no amount or total (the +123.00 of the apply appears only in the worksheet subtotals afterwards)"}; the A-PAL line is counted under "will change" although its rate stays 3.00 (only its revision pin moves)`);
    await shot(page, evidence, walk, "S2-preview-of-revision-2", a);

    // ---------------------------------------------------------------- S3 r3 (currency) and r4 (tax basis)
    a = await preview(page, 3);
    const c3 = await cards(a), applyBtn3 = a.getByRole("button", { name: /^Apply to/ });
    record("S3", "revision-3-NZD-nothing-can-be-applied-and-the-reason-is-currency", c3.filter((c) => c.status === "skipped").length === 6 && c3.filter((c) => /Currency differs \(AUD to NZD\); no conversion is applied\./.test(c.text)).length === 5 && /No stock code to match/.test(byCode(c3, "(none)")?.text ?? "") && (await applyBtn3.count() ? await applyBtn3.isDisabled() : true), `skipped ${c3.filter((c) => c.status === "skipped").length}; currency reasons ${c3.filter((c) => /Currency differs/.test(c.text)).length}; apply button ${await applyBtn3.count() ? (await applyBtn3.isDisabled() ? "disabled" : "ENABLED") : "absent"}`);
    a = await preview(page, 4);
    const c4 = await cards(a), applyBtn4 = a.getByRole("button", { name: /^Apply to/ });
    record("S3", "revision-4-tax-inclusive-nothing-can-be-applied-and-the-reason-is-tax-basis", c4.filter((c) => c.status === "skipped").length === 6 && c4.filter((c) => /Tax basis differs between revisions\./.test(c.text)).length === 5 && (await applyBtn4.count() ? await applyBtn4.isDisabled() : true), `skipped ${c4.filter((c) => c.status === "skipped").length}; tax reasons ${c4.filter((c) => /Tax basis differs/.test(c.text)).length}; apply button ${await applyBtn4.count() ? (await applyBtn4.isDisabled() ? "disabled" : "ENABLED") : "absent"}`);

    // ---------------------------------------------------------------- S4 a preview, a kept line and a revision change leave the stored record byte for byte as it was
    const raw0 = (await stored(page)).raw;
    a = await preview(page, 2);
    await a.locator("article", { hasText: "A-GATE" }).getByLabel("Keep this line at its current rate").check(); await page.waitForTimeout(300);
    const headKept = flat(await a.locator("p:has(strong)").first().innerText());
    record("S4", "keeping-a-line-moves-it-to-manual-and-the-counts-follow", /^2 will change . 3 cannot be applied . 1 manual/.test(headKept.replace(/[·•]/g, ".")), headKept);
    await a.locator("article", { hasText: "A-GATE" }).getByLabel("Keep this line at its current rate").uncheck(); await page.waitForTimeout(300);
    record("S4", "previews-and-kept-lines-change-nothing-stored", (await stored(page)).raw === raw0, `stored record ${raw0.length} characters before and after: identical ${(await stored(page)).raw === raw0}`);

    // ---------------------------------------------------------------- S5 apply r2: pins and subtotal equal the arithmetic
    await a.getByRole("button", { name: /^Apply to \d+ lines?/ }).click(); await page.waitForTimeout(1000);
    const s5 = await stored(page);
    const wantPins5 = s1.worksheet.map((w) => (afterR2[codeOf[w.id]] !== undefined ? 2 : 1));
    record("S5", "the-three-lines-moved-to-revision-2-and-the-others-stayed", JSON.stringify(s5.worksheet.map((w) => w.bookRevision)) === JSON.stringify(wantPins5) && s5.lastApply?.revision === 2 && s5.lastApply?.lines === 3, `${pinsOf(s5, codeOf)}; lastApply ${JSON.stringify(s5.lastApply)}`);
    const sub5 = await subtotalText(page);
    record("S5", "the-worksheet-subtotal-moved-by-exactly-the-rate-changes", sub5.includes(`AUD ${money(WANT.afterR2)}`), `subtotal says "${sub5.slice(0, 80)}"; arithmetic ${money(WANT.afterR2)} (was ${money(WANT.before)}: +${money(2 * 1.5 + 4 * 0 + 6 * 20)})`);
    await shot(page, evidence, walk, "S5-after-apply", applyBox(page));

    // ---------------------------------------------------------------- S6 reload, then undo: exactly back
    await page.reload({ waitUntil: "domcontentloaded" }); await openEstimate(page); await section(page).getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(600);
    const s6a = await stored(page);
    record("S6", "after-a-reload-the-pins-and-the-undo-record-are-the-same", JSON.stringify(s6a.worksheet) === JSON.stringify(s5.worksheet) && JSON.stringify(s6a.lastApply) === JSON.stringify(s5.lastApply), `${pinsOf(s6a, codeOf)}; lastApply ${JSON.stringify(s6a.lastApply)}`);
    await applyBox(page).getByRole("button", { name: "Undo last apply" }).click(); await page.waitForTimeout(1000);
    const s6 = await stored(page);
    record("S6", "undo-puts-every-pin-back-exactly-and-clears-the-undo-record", JSON.stringify(s6.worksheet) === JSON.stringify(s1.worksheet) && s6.lastApply === null, `${pinsOf(s6, codeOf)}; lastApply ${JSON.stringify(s6.lastApply)}`);
    record("S6", "the-subtotal-is-back-to-the-arithmetic-of-revision-1", (await subtotalText(page)).includes(`AUD ${money(WANT.before)}`), (await subtotalText(page)).slice(0, 80));

    // ---------------------------------------------------------------- S7 two windows: tab A previews r2; a second tab takes the session over and applies r2; tab A then applies its stale preview
    const aA = await preview(page, 2);
    const headA = flat(await aA.locator("p:has(strong)").first().innerText());
    const pageB = await context.newPage(); pageB.setDefaultTimeout(60000);
    await pageB.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 }); await pageB.waitForTimeout(5000);
    const bannerB = flat(await pageB.evaluate(() => document.body.innerText)).slice(0, 300);
    record("S7", "a-second-tab-opens-read-only-and-offers-take-over", /currently open in another window \(Read-Only Mode\)/.test(bannerB) && (await pageB.getByRole("button", { name: "Take Over Session" }).count()) === 1, `tab B says "${bannerB.slice(0, 150)}"`);
    // a person whose first click on Take Over Session changes nothing clicks again: up to four clicks, 15 s each (the first attempt at the journey needed one click at desktop, and at tablet and phone twice timed out after one click)
    let clicks = 0, tookOver = false;
    while (clicks < 4 && !tookOver) {
      const takeOver = pageB.getByRole("button", { name: "Take Over Session" });
      if (!(await takeOver.count())) break;
      await takeOver.click(); clicks += 1;
      tookOver = await pageB.waitForSelector('[data-hydration-status="ready"]', { timeout: 15000 }).then(() => true, () => false);
    }
    const visA = await page.evaluate(() => ({ visibility: document.visibilityState, hasFocus: document.hasFocus() })).catch(() => null);
    observe(evidence, walk, "S7", "how-many-clicks-on-Take-Over-Session-were-needed", { clicks, tookOver, tabA: visA }, `tab B needed ${clicks} click(s) on Take Over Session before it became the editing window${tookOver ? "" : " (it never did)"}; tab A is ${visA?.visibility ?? "unknown"}, focus ${visA?.hasFocus ?? "unknown"}`);
    if (!tookOver) { const stuckB = flat(await pageB.evaluate(() => document.body.innerText)).slice(0, 240), stuckA = flat(await page.evaluate(() => document.body.innerText)).slice(0, 240); await shot(pageB, evidence, walk, "S7-tab-B-take-over-stuck", null); await shot(page, evidence, walk, "S7-tab-A-while-tab-B-is-stuck", null); record("S7", "tab-B-is-ready-within-a-minute-of-taking-the-session-over", false, `tab B says "${stuckB}"; tab A says "${stuckA}"`); throw new Error("tab B never became ready after Take Over Session (see the two S7 captures)"); }
    await pageB.waitForTimeout(1500);
    await openEstimate(pageB); await section(pageB).getByRole("button", { name: /Priced worksheet/ }).click(); await pageB.waitForTimeout(600);
    const aB = await preview(pageB, 2);
    await aB.getByRole("button", { name: /^Apply to \d+ lines?/ }).click(); await pageB.waitForTimeout(1200);
    const s7b = await stored(pageB);
    record("S7", "tab-B-applied-r2-after-taking-over", JSON.stringify(s7b.worksheet.map((w) => w.bookRevision)) === JSON.stringify(wantPins5) && s7b.lastApply?.lines === 3, `${pinsOf(s7b, codeOf)}; library revision ${s7b.revision}; lastApply ${JSON.stringify(s7b.lastApply)}`);
    // tab A still shows the preview it made BEFORE tab B applied
    const btnA = aA.getByRole("button", { name: /^Apply to \d+ lines?/ });
    const bannerA = flat(await page.evaluate(() => document.body.innerText)).slice(0, 200);
    await shot(page, evidence, walk, "S7-tab-A-after-tab-B-took-over", null);
    const btnState = (await btnA.count()) ? (await btnA.isDisabled() ? "disabled" : "enabled") : "absent";
    let clicked = false; if (btnState === "enabled") { await btnA.click(); clicked = true; await page.waitForTimeout(1200); }
    const s7 = await stored(page);
    const alertA = flat(await aA.locator('[role="alert"], [role="status"]').allInnerTexts().then((t) => t.join(" | ")).catch(() => ""));
    observe(evidence, walk, "S7", "a-stale-preview-in-the-window-that-lost-the-session", { previewInA: headA, tabAAfterTakeOver: bannerA, applyButtonInA: btnState, aClicked: clicked, storedAfterB: { pins: pinsOf(s7b, codeOf), revision: s7b.revision, lastApply: s7b.lastApply }, storedAfterA: { pins: pinsOf(s7, codeOf), revision: s7.revision, lastApply: s7.lastApply }, messageInA: alertA.slice(0, 300) },
      `tab A previewed "${headA.slice(0, 60)}", tab B took the session over and applied r2 (library revision ${s7b.revision}); tab A now says "${bannerA.slice(0, 100)}", its Apply button is ${btnState}${clicked ? ` and was clicked: stored library revision ${s7.revision}, pins ${pinsOf(s7, codeOf)}, lastApply ${JSON.stringify(s7.lastApply)}; message in A "${alertA.slice(0, 120)}"` : ""}`);
    record("S7", "whatever-tab-A-did-the-stored-pins-are-the-r2-pins-once-and-no-line-is-lost-or-doubled", JSON.stringify(s7.worksheet.map((w) => w.bookRevision)) === JSON.stringify(wantPins5) && s7.worksheet.length === 6 && (s7.lastApply?.lines ?? 0) === 3, `${pinsOf(s7, codeOf)}; lines ${s7.worksheet.length}; lastApply ${JSON.stringify(s7.lastApply)}`);
    await shot(pageB, evidence, walk, "S7-tab-B-after-apply", applyBox(pageB));
    await pageB.close();
    await page.reload({ waitUntil: "domcontentloaded" });
    if (!(await page.locator('[data-hydration-status="ready"]').count())) { await page.getByRole("button", { name: "Take Over Session" }).click().catch(() => {}); }
    await openEstimate(page); await section(page).getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(600);

    // ---------------------------------------------------------------- S8 the undo is one level: apply r5 on top of r2, undo, and the first apply can no longer be undone
    const beforeR5 = await stored(page);
    a = await preview(page, 5);
    const c5 = await cards(a), head5 = flat(await a.locator("p:has(strong)").first().innerText());
    await a.getByRole("button", { name: /^Apply to \d+ lines?/ }).click(); await page.waitForTimeout(1000);
    const s8a = await stored(page);
    record("S8", "applying-r5-on-top-of-r2-moves-the-five-lines-with-a-stock-code-and-replaces-the-undo-record", s8a.worksheet.filter((w) => w.bookRevision === 5).length === 5 && s8a.lastApply?.revision === 5 && s8a.lastApply?.lines === 5, `${head5}; ${pinsOf(s8a, codeOf)}; lastApply ${JSON.stringify(s8a.lastApply)}`);
    await applyBox(page).getByRole("button", { name: "Undo last apply" }).click(); await page.waitForTimeout(1000);
    const s8 = await stored(page);
    record("S8", "undo-goes-back-to-the-state-before-r5-not-before-r2", JSON.stringify(s8.worksheet) === JSON.stringify(beforeR5.worksheet), `${pinsOf(s8, codeOf)} (before r5: ${pinsOf(beforeR5, codeOf)})`);
    const undoBtn = applyBox(page).getByRole("button", { name: "Undo last apply" });
    const noMoreUndo = (await undoBtn.count()) === 0 && s8.lastApply === null;
    observe(evidence, walk, "S8", "the-apply-undo-is-one-level", { undoButtonPresent: (await undoBtn.count()) > 0, lastApply: s8.lastApply, pinsNow: pinsOf(s8, codeOf) },
      `after undoing r5 the lines are on ${pinsOf(s8, codeOf)}; there is ${noMoreUndo ? "NO" : "an"} 'Undo last apply' button: the r2 apply (made earlier) cannot be undone from the app; removals keep 10 undo steps, applies keep 1`);
    record("S8", "no-second-undo-exists-for-the-earlier-apply", noMoreUndo, `undo button count ${await undoBtn.count()}, lastApply ${JSON.stringify(s8.lastApply)}`);

    // ---------------------------------------------------------------- S9 undo after the whole book was removed is refused and changes nothing; it works once the removal is undone
    a = await preview(page, 5);
    await a.getByRole("button", { name: /^Apply to \d+ lines?/ }).click(); await page.waitForTimeout(900);
    const s9a = await stored(page);
    const removeBox = section(page).locator('[aria-label="Remove a price book from the priced lines"]');
    await removeBox.scrollIntoViewIfNeeded();
    await removeBox.getByLabel("Price book to remove", { exact: true }).selectOption({ label: BOOK });
    await removeBox.getByRole("button", { name: "Preview removal" }).click(); await page.waitForTimeout(500);
    await removeBox.getByRole("button", { name: /^Remove \d+ lines?$/ }).click(); await page.waitForTimeout(1000);
    const s9b = await stored(page);
    const undoApplyBtn = applyBox(page).getByRole("button", { name: "Undo last apply" });
    const hasUndoApply = (await undoApplyBtn.count()) > 0;
    let refusal = "", unchanged = false;
    if (hasUndoApply) { const rawBefore = (await stored(page)).raw; await undoApplyBtn.click(); await page.waitForTimeout(800); refusal = flat((await applyBox(page).locator('[role="alert"]').allInnerTexts()).join(" ")); unchanged = (await stored(page)).raw === rawBefore; }
    record("S9", "with-every-line-removed-undo-apply-is-refused-in-words-and-changes-nothing", s9b.worksheet.length === 0 && hasUndoApply && /A line changed after the price book was applied \(it was removed\)\. Nothing was restored\./.test(refusal) && unchanged, `lines left ${s9b.worksheet.length}; the Undo-apply button is ${hasUndoApply ? "still offered" : "gone"}; refusal "${refusal.slice(0, 130)}"; stored record unchanged ${unchanged}`);
    await removeBox.getByRole("button", { name: /Undo last removal/ }).click(); await page.waitForTimeout(1000);
    const s9c = await stored(page);
    record("S9", "undoing-the-removal-brings-the-six-lines-back-in-their-places-with-the-r5-pins", s9c.worksheet.length === 6 && JSON.stringify(s9c.worksheet) === JSON.stringify(s9a.worksheet), `${pinsOf(s9c, codeOf)} (before the removal: ${pinsOf(s9a, codeOf)})`);
    await undoApplyBtn.click().catch(() => {}); await page.waitForTimeout(1000);
    const s9 = await stored(page);
    record("S9", "and-then-undo-apply-works-and-the-lines-are-back-where-they-were-before-r5", JSON.stringify(s9.worksheet) === JSON.stringify(beforeR5.worksheet) && s9.lastApply === null, `${pinsOf(s9, codeOf)}; lastApply ${JSON.stringify(s9.lastApply)}`);
    await shot(page, evidence, walk, "S9-end-state", applyBox(page));
    if (MUTATION) record("end", "the-changed-module-was-served", served >= 1, `${mutateName}: ${MUTATION.module} was served changed ${served} time(s)`);
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } catch (error) {
    record("run", "journey-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 300));
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.e06-analysis/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/pricing/priceBookApply.ts", "src/studio/pricing/ApplyRevisionSection.tsx", "src/studio/pricing/RemovePriceBookSection.tsx", "src/studio/pricing/priceBooks.ts", "src/studio/pricing/PriceBookPanel.tsx"] });
evidence.observations = []; evidence.arithmetic = { before: WANT.before, afterR2: WANT.afterR2 };
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) { console.log(`--- ${vp.name}`); await walkOne(browser, vp, evidence); } } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.filter((w) => !w.name.startsWith("phone")).map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length, observations: evidence.observations.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser-new", `e06-apply-analysis-${tag}${only ? "-" + only : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`e06-apply-analysis ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass (observations: ${evidence.observations.length})`);
for (const [name, ids] of Object.entries(evidence.failedIds)) for (const id of ids) console.log(`  FAIL ${name} ${id}`);
process.exit(failure ? 2 : failed.length ? 1 : 0);
