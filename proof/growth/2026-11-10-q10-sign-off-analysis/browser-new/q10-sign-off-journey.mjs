// Q-10 "Review and professional sign-off": "Checker identity and limitations remain attached to issued result."
// A typical sign-off (a 38 character name, 150 characters of limitations, accented letters, brackets and semicolons) is typed through real clicks and followed to every place it should stay attached:
//   S1 the drawing-issue review and the downloaded issue PDF (register page), read with pdfjs-dist (the older harness's own reader cannot read the embedded Type0 fonts);
//   S2 the issue history card on screen (the whole text, no sideways scrolling);
//   S3 the issued sheet PDF recreated from the saved issue;
//   S4 a RELOAD, then the card and a sheet recreated after the reload (the sign-off comes from storage);
//   S5 Checks > Evidence & exports: the project sign-off form, a DXF, an IFC and the evidence manifest are downloaded; the export list carries the sign-off in full; the bytes of each FILE are searched for the name and the limitations
//      (observation: which files carry them) and compared with what the page says about it;
//   S6 the length limits through the real form: a sign-off exactly AT the limits (120 + 500 characters) is accepted, one character over either is refused in words, and a reload keeps the one at the limits;
//   S7 an issue made with that sign-off AT the limits: on screen it is whole (review, card); what the two PDFs print of it is MEASURED (observation, with the page geometry), because the form allows more than a PDF line or page can hold.
//   node q10-sign-off-journey.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet|phone]
// phone 390x844 is a look only (checks recorded as observations).
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, makeEvidence, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const PHONE = { name: "phone-390x844", width: 390, height: 844, lookOnly: true };
const sizes = [...viewports, PHONE].filter((v) => (only ? v.name.startsWith(only) : !v.lookOnly));
const shotDir = join(packageDir, "runs", tag), fileDir = join(packageDir, "downloads", tag);
mkdirSync(shotDir, { recursive: true }); mkdirSync(fileDir, { recursive: true });

// ------------------------------------------------------------------ the sign-off texts, built here (plain strings, exact lengths)
const fit = (start, token, n) => {
  let t = start;
  for (let k = 1; ; k++) { const piece = ` ${token}${String(k).padStart(4, "0")}`; if (t.length + piece.length > n) break; t += piece; }
  const r = n - t.length;
  return r >= 2 ? `${t} ${"x".repeat(r - 1)}` : `${t}${".".repeat(r)}`;
};
const T_NAME = "Dr Renée Ö'Brien, MEng CEng (synthetic)";
const T_LIMITS = fit("Geometry and quantities only; not structural, not code compliance; dimensions as drawn on the synthetic plan, not surveyed;", "R", 150);
const NAME = fit("Dr Renée Ö'Brien-Synthétique, MEng CEng MIStructE (synthetic checker)", "S", 120);
const LIMITS = fit("Geometry and quantities only; not structural (no load paths or member sizes checked), not code compliance (no clause of any code was applied), not fire, acoustic or energy; dimensions are as drawn on the synthetic plan, not surveyed; openings and services were not coordinated; über-all review of finishes not made;", "R", 500);
const FACTS = { typicalNameLength: T_NAME.length, typicalLimitsLength: T_LIMITS.length, nameLength: NAME.length, limitsLength: LIMITS.length };
mkdirSync(join(packageDir, "fixture"), { recursive: true });
for (const [file, text] of [["typical-name.txt", T_NAME], ["typical-limitations.txt", T_LIMITS], ["sign-off-name.txt", NAME], ["sign-off-limitations.txt", LIMITS]]) writeFileSync(join(packageDir, "fixture", file), text); // the exact strings typed, for the independent reader

// ------------------------------------------------------------------ reading files
const flat = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
async function pdfPages(bytes) {
  const doc = await getDocument({ data: new Uint8Array(bytes), standardFontDataUrl: new URL("../../../../node_modules/pdfjs-dist/standard_fonts/", import.meta.url).href, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) pages.push(flat((await (await doc.getPage(n)).getTextContent()).items.map((i) => i.str).join(" ")));
  return pages;
}
/** The longest prefix of `want` that appears in `text` (how much of a typed text a file prints before it stops). */
const printedPrefix = (text, want) => { let lo = 0, hi = want.length; while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (text.includes(want.slice(0, mid))) lo = mid; else hi = mid - 1; } return lo; };

// ------------------------------------------------------------------ driving the page
const exportsLog = (page) => page.locator('section[aria-label="Exports from this project"]');
const rows = (page) => exportsLog(page).locator("li").evaluateAll((els) => els.map((e) => ({ kind: e.querySelector("strong")?.innerText ?? "", sha: e.querySelector("code:nth-of-type(2)")?.innerText ?? "",
  sign: e.querySelector("[data-signoff-state]")?.getAttribute("data-signoff-state") ?? "", text: e.innerText.replace(/\s+/g, " ") })));
const openDesign = async (page) => {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(1200);
};
const openSheets = async (page) => { await openDesign(page); await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1200); };
const openEvidence = async (page) => {
  await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click(); await exportsLog(page).waitFor({ timeout: 20000 }); await page.waitForTimeout(700);
};
const download = async (page, button, label) => {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 90000 }), button.click()]);
  const path = join(fileDir, `${label}-${dl.suggestedFilename()}`); await dl.saveAs(path); await page.waitForTimeout(1200);
  return { bytes: readFileSync(path), filename: dl.suggestedFilename(), path };
};
const reloadApp = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200); };
/** Opens the issue form (the demonstration design, Drawing sheets), types a sign-off, reviews and exports the issue PDF. */
async function issueWith(page, name, limits, label, onReview = null) {
  await openSheets(page);
  const opener = page.getByText(/^Issue a drawing set/).first();
  if (!(await page.locator("details", { hasText: "Issue purpose" }).last().locator('input[type="checkbox"]').first().isVisible().catch(() => false))) { await opener.click(); await page.waitForTimeout(600); }
  const issue = page.locator("details", { hasText: "Issue purpose" }).last();
  await issue.locator('input[type="checkbox"]').first().check().catch(() => {});
  await page.getByLabel("Checked by", { exact: true }).fill(name);
  await page.getByLabel("Declared limitations", { exact: true }).fill(limits);
  await page.getByRole("button", { name: "Review issue" }).click();
  const review = page.locator('[aria-label="Review drawing issue"]'); await review.waitFor();
  const reviewText = flat(await review.locator("[data-sign-off]").innerText());
  if (onReview) await onReview(review); // the review closes when the issue PDF is exported
  const pdf = await download(page, review.getByRole("button", { name: "Export issue PDF" }), label);
  return { review, reviewText, pdf, pages: await pdfPages(pdf.bytes) };
}
function makeRecorder(evidence, walk, lookOnly) {
  return (stage, id, pass, detail) => {
    walk.checks.push({ stage, id, pass: !!pass, detail });
    const row = { viewport: walk.name, stage, id, pass: !!pass, detail };
    if (lookOnly) { evidence.observations.push(row); console.log(`  look ${pass ? "ok  " : "NOTE"} ${walk.name} ${stage} ${id}: ${detail}`); }
    else { evidence.checks.push(row); console.log(`  ${pass ? "ok  " : "FAIL"} ${walk.name} ${stage} ${id}: ${detail}`); }
    return !!pass;
  };
}
const observe = (evidence, walk, stage, id, data, says) => { evidence.observations.push({ viewport: walk.name, stage, id, data, says }); console.log(`  obs  ${walk.name} ${stage} ${id}: ${says}`); };
async function shot(page, evidence, walk, name, locator, block = "start") {
  if (locator) { await locator.evaluate((el, b) => el.scrollIntoView({ block: b }), block); await page.waitForTimeout(400); }
  const file = `${walk.name}-${name}.png`, path = join(shotDir, file);
  const bytes = await page.screenshot({ path, fullPage: false });
  evidence.screenshots.push({ file: `runs/${tag}/${file}`, viewport: walk.name, bytes: bytes.length, sha256: sha(bytes) });
}
const cardFit = (card) => card.evaluate((el) => { const s = el.querySelector("[data-sign-off]"); const r = s.getBoundingClientRect(); return { overflowX: s.scrollWidth - s.clientWidth, pageOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: Math.round(r.right), viewport: window.innerWidth, cardOverflowX: el.scrollWidth - el.clientWidth }; });
const fits = (f) => f.overflowX <= 1 && f.pageOverflowX <= 1 && f.cardOverflowX <= 1 && f.right <= f.viewport;

async function walkOne(browser, vp, evidence) {
  const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
  const walk = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [] };
  evidence.runs.push(walk);
  const record = makeRecorder(evidence, walk, !!vp.lookOnly);
  try {
    await openDesign(page);
    await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2500);

    // ---------------------------------------------------------------- S1 the drawing issue: review, then the downloaded issue PDF
    const s1 = await issueWith(page, T_NAME, T_LIMITS, "S1", (review) => shot(page, evidence, walk, "S1-review-states-the-sign-off", review));
    record("S1", "the-review-states-the-whole-sign-off", s1.reviewText.includes(`Checked by ${T_NAME} (typed, not verified). Declared limitations: ${T_LIMITS}`), `${s1.reviewText.length} characters on screen; typed ${T_NAME.length} + ${T_LIMITS.length}`);
    const issueText = s1.pages.join(" ");
    record("S1", "the-issue-pdf-prints-the-whole-sign-off", issueText.includes(`CHECKED BY: ${T_NAME} (name typed by the issuer; not an authenticated identity). DECLARED LIMITATIONS: ${T_LIMITS}`), `register page of ${s1.pages.length}; printed prefix of the name ${printedPrefix(issueText, T_NAME)} of ${T_NAME.length}, of the limitations ${printedPrefix(issueText, T_LIMITS)} of ${T_LIMITS.length}`);
    record("S1", "the-issue-pdf-says-the-name-is-not-an-authenticated-identity", /name typed by the issuer; not an authenticated identity/.test(issueText), "the register page says so next to the name");

    // ---------------------------------------------------------------- S2 the history card
    const card = page.locator(".arch-issue-history-card").first();
    await card.scrollIntoViewIfNeeded();
    const cardText = flat(await card.locator("[data-sign-off]").innerText());
    record("S2", "the-history-card-keeps-the-whole-sign-off", cardText.includes(`Checked by ${T_NAME} (typed, not verified) on `) && cardText.includes(`Declared limitations: ${T_LIMITS}`), `${cardText.length} characters on the card`);
    const fit1 = await cardFit(card);
    record("S2", "the-card-text-fits-the-screen-without-sideways-scrolling", fits(fit1), JSON.stringify(fit1));
    await shot(page, evidence, walk, "S2-history-card", card, "center");

    // ---------------------------------------------------------------- S3 the issued sheet recreated from the saved issue
    await card.getByRole("button", { name: "Inspect layout" }).click(); await page.waitForTimeout(1500);
    const sheetPdf = await download(page, page.getByRole("button", { name: "Export issued PDF" }), "S3");
    const sheetText = (await pdfPages(sheetPdf.bytes)).join(" ");
    const wantSheet = `Checked by ${T_NAME} (typed, not verified) | Limits: ${T_LIMITS}`;
    record("S3", "the-recreated-sheet-prints-the-whole-sign-off", sheetText.includes(wantSheet), `printed prefix of the name ${printedPrefix(sheetText, T_NAME)} of ${T_NAME.length}, of the limitations ${printedPrefix(sheetText, T_LIMITS)} of ${T_LIMITS.length}`);
    await page.getByRole("button", { name: "Close inspection" }).click().catch(() => {});

    // ---------------------------------------------------------------- S4 a reload: the sign-off comes back from storage, on the card and in a sheet recreated after the reload
    await reloadApp(page); await openSheets(page);
    const card4 = page.locator(".arch-issue-history-card").first(); await card4.waitFor();
    const cardText4 = flat(await card4.locator("[data-sign-off]").innerText());
    record("S4", "after-a-reload-the-card-still-keeps-the-whole-sign-off", cardText4 === cardText, `${cardText4.length} characters, equal to before the reload: ${cardText4 === cardText}`);
    await card4.getByRole("button", { name: "Inspect layout" }).click(); await page.waitForTimeout(1500);
    const sheetPdf4 = await download(page, page.getByRole("button", { name: "Export issued PDF" }), "S4");
    const sheetText4 = (await pdfPages(sheetPdf4.bytes)).join(" ");
    record("S4", "a-sheet-recreated-after-the-reload-prints-the-whole-sign-off", sheetText4.includes(wantSheet), `printed prefix of the limitations ${printedPrefix(sheetText4, T_LIMITS)} of ${T_LIMITS.length}`);
    await page.getByRole("button", { name: "Close inspection" }).click().catch(() => {});

    // ---------------------------------------------------------------- S5 Evidence & exports: the project sign-off, three downloads, and what each FILE carries
    await openEvidence(page);
    const form = exportsLog(page).locator('[aria-label="Sign-off for exports"]');
    await form.getByLabel("Checked by").fill(T_NAME); await form.getByLabel("Declared limitations").fill(T_LIMITS);
    await form.getByRole("button", { name: "Save sign-off" }).click(); await page.waitForTimeout(600);
    record("S5", "the-export-sign-off-is-saved", (await form.locator("[data-signoff-saved]").count()) === 1 && (await form.locator("[data-signoff-error]").count()) === 0, flat(await form.locator("[data-signoff-saved]").innerText().catch(() => "(no saved message)")).slice(0, 90));
    const dxf = await (async () => { await openDesign(page); return download(page, page.getByRole("button", { name: "Export DXF", exact: true }), "S5-dxf"); })();
    const ifc = await (async () => { await openDesign(page); return download(page, page.getByRole("button", { name: "Export IFC", exact: true }), "S5-ifc"); })();
    await openEvidence(page);
    const manifest = await download(page, page.getByRole("button", { name: /Export current manifest/ }), "S5-manifest");
    await openEvidence(page); await page.waitForTimeout(500);
    const list = await rows(page);
    const entry = (re) => list.find((r) => re.test(r.kind));
    const entries = { dxf: entry(/DXF/), ifc: entry(/IFC/), manifest: entry(/Evidence manifest/) };
    record("S5", "each-export-entry-carries-the-whole-sign-off", Object.values(entries).every((e) => e && e.sign === "signed" && e.text.includes(`Checked by ${T_NAME} (typed, not verified), signed `) && e.text.includes(`Declared limitations: ${T_LIMITS}`)), Object.entries(entries).map(([k, e]) => `${k}: ${e ? (e.sign + ", " + e.text.length + " characters") : "no entry"}`).join("; "));
    record("S5", "each-listed-hash-is-the-hash-of-the-downloaded-bytes", entries.dxf?.sha === sha(dxf.bytes).slice(0, 12) && entries.ifc?.sha === sha(ifc.bytes).slice(0, 12) && entries.manifest?.sha === sha(manifest.bytes).slice(0, 12), `dxf ${entries.dxf?.sha}/${sha(dxf.bytes).slice(0, 12)}, ifc ${entries.ifc?.sha}/${sha(ifc.bytes).slice(0, 12)}, manifest ${entries.manifest?.sha}/${sha(manifest.bytes).slice(0, 12)}`);
    const note = flat(await exportsLog(page).locator("[data-signoff-note]").innerText());
    const matrix = [["DXF", dxf], ["IFC", ifc], ["evidence manifest", manifest]].map(([kind, f]) => { const t = flat(f.bytes.toString("utf8")); return { kind, file: f.filename, bytes: f.bytes.length, containsChecker: t.includes(T_NAME), containsLimitations: t.includes(T_LIMITS), containsAnyOfTheName: t.includes(T_NAME.slice(0, 12)) }; });
    observe(evidence, walk, "S5", "what-each-exported-file-carries-of-the-sign-off", { matrix, pageSays: note }, matrix.map((m) => `${m.kind} (${m.bytes} bytes): name ${m.containsChecker ? "INSIDE" : "not inside"}, limitations ${m.containsLimitations ? "INSIDE" : "not inside"}`).join("; ") + `; the page says: "${note.slice(-90)}"`);
    record("S5", "the-page-says-the-name-is-not-written-inside-the-file-and-that-is-true-of-these-three", /not written inside the exported file/.test(note) && matrix.every((m) => !m.containsChecker && !m.containsLimitations && !m.containsAnyOfTheName), `files carrying any of it: ${matrix.filter((m) => m.containsChecker || m.containsLimitations || m.containsAnyOfTheName).map((m) => m.kind).join(", ") || "none"}`);
    await shot(page, evidence, walk, "S5-export-list", exportsLog(page).locator("li").last(), "end");

    // ---------------------------------------------------------------- S6 the length limits: exactly at them is accepted, one over is refused in words
    await form.getByLabel("Checked by").fill(NAME); await form.getByLabel("Declared limitations").fill(LIMITS);
    await form.getByRole("button", { name: "Save sign-off" }).click(); await page.waitForTimeout(500);
    record("S6", "a-sign-off-exactly-at-the-limits-is-accepted", (await form.locator("[data-signoff-saved]").count()) === 1 && (await form.locator("[data-signoff-error]").count()) === 0, `${NAME.length} + ${LIMITS.length} characters: ${flat(await form.locator("[data-signoff-saved]").innerText().catch(() => "(no saved message)")).slice(0, 60)}`);
    await form.getByLabel("Checked by").fill(NAME + "z"); await form.getByLabel("Declared limitations").fill(LIMITS);
    await form.getByRole("button", { name: "Save sign-off" }).click(); await page.waitForTimeout(500);
    const errName = flat(await form.locator("[data-signoff-error]").first().innerText().catch(() => "(no message)"));
    record("S6", "a-name-one-character-too-long-is-refused-in-words", errName === "Keep the checker name within 120 characters.", `the form says: "${errName}"`);
    await form.getByLabel("Checked by").fill(NAME); await form.getByLabel("Declared limitations").fill(LIMITS + "z");
    await form.getByRole("button", { name: "Save sign-off" }).click(); await page.waitForTimeout(500);
    const errLimits = flat(await form.locator("[data-signoff-error]").first().innerText().catch(() => "(no message)"));
    record("S6", "limitations-one-character-too-long-are-refused-in-words", errLimits === "Keep the declared limitations within 500 characters.", `the form says: "${errLimits}"`);
    await reloadApp(page); await openEvidence(page);
    const kept = flat(await exportsLog(page).locator('[aria-label="Sign-off for exports"] [data-signoff-current]').innerText());
    record("S6", "after-the-refusals-and-a-reload-the-saved-sign-off-is-the-one-at-the-limits", kept.includes(NAME) && kept.includes(LIMITS), `the form shows ${kept.length} characters: name ${kept.includes(NAME)}, limitations ${kept.includes(LIMITS)}`);

    // ---------------------------------------------------------------- S6b (observation only, added after the predictions: no check was added or changed) which sign-off does the export list attach to an issued sheet PDF?
    // The issue carries the checker typed in the ISSUE form; the export list carries the project sign-off typed in Evidence & exports. They are two records.
    await openSheets(page);
    const cardT = page.locator(".arch-issue-history-card").filter({ hasText: T_NAME.slice(-26) }).first(); await cardT.waitFor(); await cardT.scrollIntoViewIfNeeded();
    await cardT.getByRole("button", { name: "Inspect layout" }).click(); await page.waitForTimeout(1500);
    const sheet6 = await download(page, page.getByRole("button", { name: "Export issued PDF" }), "S6b");
    const sheet6Text = (await pdfPages(sheet6.bytes)).join(" ");
    await page.getByRole("button", { name: "Close inspection" }).click().catch(() => {});
    await openEvidence(page);
    const sheetEntries = (await rows(page)).filter((r) => /Drawing sheet/.test(r.kind));
    observe(evidence, walk, "S6b", "an-issued-sheet-pdf-prints-one-checker-and-its-list-entry-says-another-or-none",
      { filePrintsTheIssuesChecker: sheet6Text.includes(`Checked by ${T_NAME}`), newestEntry: sheetEntries[0]?.text ?? null, newestEntryState: sheetEntries[0]?.sign ?? null, olderSheetEntries: sheetEntries.slice(1).map((e) => ({ state: e.sign, text: e.text.slice(0, 160) })) },
      `the issued sheet PDF prints "Checked by ${T_NAME.slice(0, 18)}..." (typed in the issue form); the list entry made for that download says ${sheetEntries[0]?.sign === "signed" ? `"Checked by ${(/Checked by (.{0,24})/.exec(sheetEntries[0].text) ?? [])[1] ?? "?"}..." (the project sign-off)` : `"${(sheetEntries[0]?.text ?? "no entry").slice(-60)}"`}; ${sheetEntries.length - 1} earlier sheet entries: ${sheetEntries.slice(1).map((e) => e.sign).join(", ") || "none"}`);

    // ---------------------------------------------------------------- S7 an issue made with the sign-off AT the limits: whole on screen; what the PDFs print is measured
    let issueReportText = "", sheetReportText = "";
    const s7 = await issueWith(page, NAME, LIMITS, "S7", async (review) => { // the app's own list of what the issue PDF keeps and does not carry (expanded before the export closes the review)
      const d = review.locator("details", { hasText: "What the issue PDF keeps and does not carry" }).first();
      if (await d.count()) { await d.locator("summary").first().click().catch(() => {}); await page.waitForTimeout(400); issueReportText = flat(await d.innerText()); }
    });
    record("S7", "the-review-of-an-issue-at-the-limits-states-the-whole-sign-off", s7.reviewText.includes(`Checked by ${NAME} (typed, not verified). Declared limitations: ${LIMITS}`), `${s7.reviewText.length} characters on screen`);
    const card7 = page.locator(".arch-issue-history-card", { hasText: NAME.slice(0, 30) }).first(); await card7.waitFor(); await card7.scrollIntoViewIfNeeded();
    const cardText7 = flat(await card7.locator("[data-sign-off]").innerText());
    record("S7", "the-card-of-an-issue-at-the-limits-keeps-the-whole-sign-off-and-fits-the-screen", cardText7.includes(`Declared limitations: ${LIMITS}`) && cardText7.includes(NAME) && fits(await cardFit(card7)), `${cardText7.length} characters on the card; ${JSON.stringify(await cardFit(card7))}`);
    await shot(page, evidence, walk, "S7-history-card-at-the-limits", card7, "center");
    const regText7 = s7.pages.join(" ");
    const reg = { typedName: NAME.length, namePrinted: printedPrefix(regText7, NAME), typedLimitations: LIMITS.length, limitationsPrinted: printedPrefix(regText7, LIMITS), pages: s7.pages.length, endsWithEllipsis: /\.\.\.\s*$/.test(s7.pages[0] ?? "") };
    await card7.getByRole("button", { name: "Inspect layout" }).click(); await page.waitForTimeout(1500);
    const dSheet = page.locator("details", { hasText: "What the recreated issued PDF keeps and does not carry" }).first();
    if (await dSheet.count()) { await dSheet.locator("summary").first().click().catch(() => {}); await page.waitForTimeout(400); sheetReportText = flat(await dSheet.innerText()); }
    const sheet7 = await download(page, page.getByRole("button", { name: "Export issued PDF" }), "S7");
    const shText7 = (await pdfPages(sheet7.bytes)).join(" ");
    const sh = { typedName: NAME.length, namePrinted: printedPrefix(shText7, NAME), typedLimitations: LIMITS.length, limitationsPrinted: printedPrefix(shText7, LIMITS), ellipsisAfterLimits: /Limits: .*\.\.\./.test(shText7) };
    await page.getByRole("button", { name: "Close inspection" }).click().catch(() => {});
    const warned = /(cut|truncat|not all|too long|will not fit|not fit|shortened)/i.test(s7.reviewText);
    observe(evidence, walk, "S7", "what-the-two-pdfs-print-of-a-sign-off-at-the-limits", { registerPage: reg, issuedSheet: sh, reviewWarnsOfCutting: warned },
      `register page: name ${reg.namePrinted} of ${reg.typedName} characters, limitations ${reg.limitationsPrinted} of ${reg.typedLimitations} (ends with an ellipsis: ${reg.endsWithEllipsis}); recreated sheet: name ${sh.namePrinted} of ${sh.typedName}, limitations ${sh.limitationsPrinted} of ${sh.typedLimitations} (ellipsis after the limits: ${sh.ellipsisAfterLimits}); the review ${warned ? "mentions" : "does not mention"} that anything will be cut`);
    const mentions = (t) => ({ chars: t.length, mentionsSignOffOrChecker: /(sign-off|checker|limitation)/i.test(t), mentionsCuttingOrClipping: /(cut off|clipp|truncat|does not fit|do not fit|off the page|shortened|ellipsis)/i.test(t) });
    observe(evidence, walk, "S7", "the-apps-own-keeps-and-does-not-carry-lists-and-a-sign-off-that-does-not-print-in-full", { issuePdfList: { ...mentions(issueReportText), text: issueReportText.slice(0, 700) }, recreatedSheetList: { ...mentions(sheetReportText), text: sheetReportText.slice(0, 700) } },
      `"What the issue PDF keeps and does not carry" (${issueReportText.length} characters): sign-off or limitations mentioned ${mentions(issueReportText).mentionsSignOffOrChecker}, cutting mentioned ${mentions(issueReportText).mentionsCuttingOrClipping}; the recreated sheet's list (${sheetReportText.length} characters): sign-off mentioned ${mentions(sheetReportText).mentionsSignOffOrChecker}, cutting mentioned ${mentions(sheetReportText).mentionsCuttingOrClipping}`);
    record("end", "no-browser-errors", errors.length === 0, errors.length ? errors.join(" | ").slice(0, 300) : "no page errors or console errors");
  } catch (error) {
    record("run", "journey-completed", false, String(error.message ?? error).split("\n")[0].slice(0, 300));
  } finally { await context.close(); }
}

const evidence = makeEvidence({ schema: "xray.q10-sign-off/v1", baseUrl, mode: tag, repoRoot, sourcePaths: ["src/studio/architect/issueSet.ts", "src/studio/architect/issuedDrawingPdf.ts", "src/studio/architect/sheets.ts", "src/studio/exportSignOff.ts", "src/studio/exportLog.ts", "src/studio/ExportLogPanel.tsx"] });
evidence.observations = []; evidence.facts = FACTS;
const browser = await chromium.launch({ headless: true });
let failure = null;
try { for (const vp of sizes) { console.log(`--- ${vp.name}`); await walkOne(browser, vp, evidence); } } catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
const failed = evidence.checks.filter((c) => !c.pass);
evidence.result = failure ? "ERROR" : failed.length ? "CHECKS-FAILED" : "PASS";
evidence.failedIds = Object.fromEntries(evidence.runs.filter((w) => !w.name.startsWith("phone")).map((w) => [w.name, w.checks.filter((c) => !c.pass).map((c) => `${c.stage}:${c.id}`)]));
evidence.summary = { total: evidence.checks.length, failed: failed.length, observations: evidence.observations.length };
if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser-new", `q10-sign-off-${tag}${only ? "-" + only : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`q10-sign-off ${tag}: ${evidence.result}; ${evidence.checks.length - failed.length}/${evidence.checks.length} checks pass (observations: ${evidence.observations.length})`);
for (const [name, ids] of Object.entries(evidence.failedIds)) for (const id of ids) console.log(`  FAIL ${name} ${id}`);
process.exit(failure ? 2 : failed.length ? 1 : 0);
