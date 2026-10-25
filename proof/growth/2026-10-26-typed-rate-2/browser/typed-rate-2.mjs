// Walk 40 follow-up (the independent check of the typed-rate path, proof/growth/2026-10-24-chrome-checklist "Walk 40").
// Synthetic plan only, fresh browser profile per viewport, desktop 1280x800 and tablet 834x1112, headless, real pointer clicks.
// Covers: the worksheet opens first, zero and over-long entries are refused in words, the unit and tax stay between lines, a half-typed line survives a reload,
// the same description with another unit is another book, a long unbroken description does not widen the page, and a downloaded draft quote prints right
// (no bare Total over mixed tax, the quantity sentence, the reader's day, nothing meant for the estimator alone).
// --expect-red runs the same journey against a build WITHOUT the change; it is expected to fail at the first check that the change fixes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find(a => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const outName = (red ? "typed-rate-2-red" : "typed-rate-2") + ".json";
const PLAN = join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf");
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const pad = n => String(n).padStart(2, "0");
const today = (d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`)(new Date());
const evidence = { schema: "xray.pricing.typed-rate-2/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version, localDay: today,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/pricing"]) ?? "" }, runs: [], screenshots: [] };

async function pdfText(path) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(readFileSync(path)) }), doc = await task.promise, parts = [];
  for (let n = 1; n <= doc.numPages; n++) parts.push((await (await doc.getPage(n)).getTextContent()).items.map(i => "str" in i ? i.str : "").join(" "));
  await task.destroy(); return parts.join(" ").replace(/\s+/g, " ");
}

const browser = await chromium.launch({ headless: true });
let redFailure = null;
try {
  for (const vp of viewports) {
    const dir = join(packageDir, red ? "runs-red" : "runs", vp.name); mkdirSync(dir, { recursive: true });
    const run = { name: vp.name, checks: [] }; evidence.runs.push(run);
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const page = await context.newPage(); page.setDefaultTimeout(60_000);
    const errors = [], consoleErrors = []; page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });
    const shot = async (id, label) => { const bytes = await page.screenshot({ path: join(dir, `${id}.png`) }); evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/${id}.png`, label, bytes: bytes.length, sha256: sha(bytes) }); };
    const check = (id, pass, detail) => { run.checks.push({ id, pass, detail }); assert.ok(pass, `${vp.name} ${id}: ${JSON.stringify(detail)}`); };
    const overflow = () => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
    let openedOnWorksheet = null;
    const openWorksheet = async () => {
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1800);
      const s = page.locator('section[aria-label="Project price books"]');
      openedOnWorksheet = await s.getByRole("button", { name: /^Priced worksheet/ }).getAttribute("aria-pressed");
      await s.getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(500); return s;
    };
    try {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(1500);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles({ name: "Synthetic-Printed-Scale-Plan.pdf", mimeType: "application/pdf", buffer: readFileSync(PLAN) }); await page.waitForTimeout(3500);
      let s = await openWorksheet();
      const form = s.locator("form[data-typed-rate]");
      const add = () => form.getByRole("button", { name: "Add priced line" });
      const what = () => form.getByLabel("What is it", { exact: true }), qty = () => form.getByLabel("Quantity", { exact: true }), unit = () => form.getByLabel("Unit", { exact: true }), rate = () => form.getByLabel(/^Your rate for one unit/), tax = () => form.locator("select"); // the label text includes the option words, so the one select in the form is addressed directly
      const problem = async () => (await form.locator("[data-typed-rate-problem]").innerText().catch(() => "")).replace(/\s+/g, " ");
      const count = async () => Number(((await s.getByRole("button", { name: /^Priced worksheet/ }).innerText()).match(/\((\d+)\)/) ?? [])[1]);
      const strip = async () => (await s.locator("[data-testid=price-lines-summary]").innerText().catch(() => "")).replace(/\s+/g, " ");
      const waitLines = n => page.waitForFunction(k => new RegExp(`${k} priced line`).test(document.querySelector("[data-testid=price-lines-summary]")?.textContent ?? ""), n, { timeout: 15_000 });
      const typeLine = async (w, q, u, r, taxBasis = null, taxPercent = "") => {
        const details = s.locator("details.price-typed-details"); if ((await details.getAttribute("open")) === null) await details.locator("summary").click();
        await what().fill(w); await qty().fill(q); await unit().fill(u); await rate().fill(r);
        if (taxBasis) { await tax().selectOption(taxBasis); if (taxPercent) await form.getByLabel("Tax percent (optional)", { exact: true }).fill(taxPercent); }
        await add().click();
      };

      // 1. The worksheet is where the form is, so a project with no price book opens on it.
      check("opens-on-the-worksheet", openedOnWorksheet === "true", { ariaPressedBeforeClick: openedOnWorksheet });
      check("form-on-worksheet-first-visit", (await form.count()) === 1, {});
      await form.scrollIntoViewIfNeeded(); await shot("01-opens-on-the-worksheet", "A project with no price book opens on the Priced worksheet, with the form at the top");

      // 2. Refusals in words, nothing added: zero, over-long, wrong shape.
      await what().fill("Walls"); await unit().fill("m"); await rate().fill("85"); await qty().fill("0"); await add().click(); await page.waitForTimeout(200);
      check("zero-quantity-refused", /quantity is 0, which would price nothing/.test(await problem()) && (await count()) === 0, { text: await problem() });
      await qty().fill("22.13"); await rate().fill("0"); await add().click(); await page.waitForTimeout(200);
      check("zero-rate-refused", /rate is 0, which would price this line at nothing/.test(await problem()) && (await count()) === 0, { text: await problem() });
      await rate().fill("85"); await what().fill("x".repeat(301)); await add().click(); await page.waitForTimeout(200);
      check("long-description-refused-not-cut", /301 characters; the most is 300/.test(await problem()) && (await what().inputValue()).length === 301, { text: await problem(), keptLength: (await what().inputValue()).length });
      await what().fill("Walls"); await unit().fill("u".repeat(41)); await add().click(); await page.waitForTimeout(200);
      check("long-unit-refused-not-cut", /41 characters; the most is 40/.test(await problem()) && (await unit().inputValue()).length === 41, { text: await problem() });
      await unit().fill("m"); await rate().fill("1,250"); await add().click(); await page.waitForTimeout(200);
      check("comma-rate-refused", /plain number such as 85\.50/.test(await problem()) && (await count()) === 0, { text: await problem() });
      await shot("02-refusals-in-words", "A zero, an over-long or a comma entry is refused with a sentence beside the button, nothing is cut or added");

      // 3. A valid line; the unit and the tax choice stay for the next line, the rest is cleared.
      await rate().fill("85"); await tax().selectOption("exclusive"); await form.getByLabel("Tax percent (optional)", { exact: true }).fill("10"); await add().click();
      await waitLines(1);
      const cards1 = (await s.locator("article.price-book-card").allInnerTexts()).map(t => t.replace(/\s+/g, " "));
      check("first-line-priced", /AUD 1881\.05/.test(await strip()) && /Typed rate: Walls \(m\)/.test(cards1[0]) && /Entered by the estimator/.test(cards1[0]) && !/Typed by you/.test(cards1[0]), { strip: await strip(), card: cards1[0] });
      const subtotalText = (await s.innerText()).replace(/\s+/g, " ");
      check("one-line-is-not-one-lines", /\u00b7 1 line(?!s)/.test(subtotalText) && !/ 1 lines/.test(subtotalText), { found: (subtotalText.match(/\d+ lines?/g) ?? []).join(", ") });
      const notice = (await s.locator("[data-testid=price-notice-below-lines]").innerText().catch(() => "")).replace(/\s+/g, " ");
      check("success-message-says-own-rate", /The rate is saved as your own rate, not a supplier price\./.test(notice), { notice });
      check("unit-and-tax-stay-description-clears", (await unit().inputValue()) === "m" && (await tax().inputValue()) === "exclusive" && (await what().inputValue()) === "" && (await rate().inputValue()) === "", { unit: await unit().inputValue(), tax: await tax().inputValue() });

      // 4. Same description, another unit: another book, and the earlier line is NOT called out of date.
      await typeLine("Walls", "5", "m2", "120", "exclusive", "10");
      await waitLines(2);
      const lib2 = await s.getByRole("button", { name: /^Library/ }).innerText();
      const cards2 = (await s.locator("article.price-book-card").allInnerTexts()).map(t => t.replace(/\s+/g, " "));
      check("another-unit-is-another-book", /Library \(2\)/.test(lib2) && cards2.filter(t => /Newer pricing is available/.test(t)).length === 0 && /AUD 2481\.05/.test(await strip()), { lib2, strip: await strip() });
      // Case and spacing do not make a new rate.
      await typeLine("  walls ", "1", "M", "85", "exclusive", "10");
      await waitLines(3);
      check("case-and-spacing-reuse-the-rate", /Library \(2\)/.test(await s.getByRole("button", { name: /^Library/ }).innerText()) && /AUD 2566\.05/.test(await strip()), { strip: await strip() });

      // 5. A long unbroken description wraps inside the column.
      await typeLine("L".repeat(300), "1", "each", "1");
      await waitLines(4);
      const wide = await page.evaluate(() => { const sec = document.querySelector('section[aria-label="Project price books"]'); const card = [...sec.querySelectorAll("article.price-book-card")].at(-1); return { docOverflow: document.documentElement.scrollWidth - window.innerWidth, sectionRight: Math.round(sec.getBoundingClientRect().right), cardRight: Math.round(card.getBoundingClientRect().right), h3Right: Math.round(card.querySelector("h3").getBoundingClientRect().right) }; });
      check("long-description-stays-in-the-column", wide.docOverflow <= 0 && wide.h3Right <= wide.sectionRight + 1 && wide.cardRight <= wide.sectionRight + 1, wide);
      await shot("03-long-description-wraps", "A 300 character description with no spaces wraps inside its card");

      // 6. A half-typed line survives a reload (it is kept with the project on this device).
      let details = s.locator("details.price-typed-details"); if ((await details.getAttribute("open")) === null) await details.locator("summary").click();
      await what().fill("Half typed line"); await qty().fill("7"); await unit().fill("hour"); await tax().selectOption("inclusive");
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2000);
      s = await openWorksheet();
      details = s.locator("details.price-typed-details"); if ((await details.getAttribute("open")) === null) await details.locator("summary").click();
      check("half-typed-line-survives-reload", (await what().inputValue()) === "Half typed line" && (await qty().inputValue()) === "7" && (await unit().inputValue()) === "hour" && (await tax().inputValue()) === "inclusive" && (await count()) === 4, { what: await what().inputValue(), qty: await qty().inputValue(), unit: await unit().inputValue(), tax: await tax().inputValue(), lines: await count() });
      await what().fill(""); await qty().fill(""); await unit().fill("m"); await tax().selectOption("unspecified");

      // 7. A line with no tax basis next to taxed lines: the quote must not print a bare Total over part of the lines.
      await typeLine("Lining", "4", "m2", "50", "unspecified");
      await waitLines(5);
      const wordsText = (await s.innerText()).replace(/\s+/g, " ");
      check("plain-words-on-the-worksheet", /tax not stated/.test(wordsText) && !/tax unspecified/.test(wordsText) && !/source line \d/.test(wordsText), { hasNotStated: /tax not stated/.test(wordsText), hasUnspecified: /tax unspecified/.test(wordsText), hasSourceLine: /source line \d/.test(wordsText) });
      await page.getByRole("button", { name: "Go to sections", exact: true }).first().click(); await page.waitForTimeout(600);
      await page.getByRole("button", { name: "Draft quote", exact: true }).first().click(); await page.waitForTimeout(800);
      await page.locator("summary", { hasText: "Prepare a draft quote PDF" }).first().click(); await page.waitForTimeout(800);
      const ref = await page.getByLabel("Quote reference", { exact: true }).inputValue();
      check("default-quote-reference-uses-the-local-day", ref === `Q-${today.replaceAll("-", "")}`, { ref, expected: `Q-${today.replaceAll("-", "")}` });
      for (const [l, v] of [["Quote from", "Synthetic Builder"], ["Quote customer", "Synthetic Client"], ["Quote validity days", "30"], ["Quote site address", "Synthetic site"]]) await page.getByLabel(l, { exact: true }).fill(v);
      const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.getByRole("button", { name: "Download draft quote PDF", exact: true }).first().click()]);
      const pdfPath = join(dir, "draft-quote-mixed-tax.pdf"); await download.saveAs(pdfPath);
      const text = await pdfText(pdfPath);
      check("quote-groups-not-called-total", /Totals by tax treatment\. These groups are not added together because the lines are taxed differently\./.test(text) && /Total with tax \(these lines\)/.test(text) && !/ Total AUD \d/.test(text), { excerpt: text.slice(text.indexOf("Totals by tax"), text.indexOf("Totals by tax") + 420) });
      check("quote-says-who-set-the-quantities", /All quantities entered by the estimator\./.test(text) && /Quantities require site verification\./.test(text) && !/Quantities come from drawing takeoff/.test(text), {});
      check("quote-dated-by-the-local-day", new RegExp(`Prepared: ${today}`).test(text), { today });
      check("quote-has-nothing-meant-for-the-estimator-alone", !/Typed by you|Typed in X-Ray|SHA-256/.test(text) && /rate entered by the estimator, effective/.test(text), {});
      await shot("04-quote-section", "The draft quote section after the lines are priced");

      // 8. Issuing the quote leaves the person looking at the issued quote, not at an unrelated section further down the page.
      await page.getByRole("button", { name: "Review quote for issue", exact: true }).first().click(); await page.waitForTimeout(800);
      const reviewBox = page.locator('[aria-label="Quote issue review"]');
      await reviewBox.getByLabel("Approved by", { exact: true }).fill("Synthetic Approver"); await reviewBox.getByLabel("Revision label", { exact: true }).fill("Rev A");
      await reviewBox.getByLabel("Quote exclusions").fill("Site clearing\nCouncil fees");
      await reviewBox.getByRole("button", { name: "Mark quote as issued", exact: true }).click(); await page.waitForTimeout(1500);
      const issuedBox = page.locator('details[aria-label="Issued quotes"]');
      const where = await issuedBox.evaluate(el => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), innerHeight: innerHeight, summaryTop: Math.round(el.querySelector("summary").getBoundingClientRect().top) }; });
      check("issued-quote-is-in-view-after-issuing", where.summaryTop >= 0 && where.summaryTop < where.innerHeight - 80, where);
      // The text's own box is measured, not the cell, which stretches to the height of its row.
      const summary = await page.locator('[aria-label="Frozen issued quote"]').evaluate(el => { const cells = [...el.querySelectorAll("td.price-scalar")]; return { broken: cells.filter(c => { const cs = getComputedStyle(c), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4, range = document.createRange(); range.selectNodeContents(c); return range.getBoundingClientRect().height > lh * 1.5; }).length, cells: cells.length, issuedLine: (el.querySelector("time")?.textContent ?? ""), iso: /T\d\d:\d\d:\d\d\.\d{3}Z/.test(el.querySelector("time")?.textContent ?? "") }; });
      check("issued-summary-numbers-whole-and-time-in-reader-terms", summary.cells > 0 && summary.broken === 0 && !summary.iso, summary);
      const [issuedDownload] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), page.getByRole("button", { name: "Download issued quote PDF", exact: true }).first().click()]);
      const issuedPath = join(dir, "issued-quote-mixed-tax.pdf"); await issuedDownload.saveAs(issuedPath);
      const issuedText = await pdfText(issuedPath);
      check("issued-quote-has-record-details-last-and-local-day", new RegExp(`Issued: ${today}`).test(issuedText) && issuedText.indexOf("Record details (for your files; not needed to read the quote)") > issuedText.indexOf("Basis of this issued quote") && /Issue ID: [0-9a-f-]{36}/.test(issuedText) && /Issued at \(UTC\): \d{4}-\d{2}-\d{2}T/.test(issuedText), { today, hasRecord: issuedText.includes("Record details") });
      await shot("05-after-issuing", "Right after Mark quote as issued: the issued quote is on screen");

      check("no-horizontal-overflow", (o => o.scrollWidth <= o.innerWidth)(await overflow()), await overflow());
      const section = await page.locator('section[aria-label="Project price books"]').evaluate(el => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
      check("worksheet-section-does-not-scroll-sideways-with-a-long-description", section.scrollWidth <= section.clientWidth + 1, section);
      check("no-react-key-warnings-after-issuing-a-mixed-tax-quote", !consoleErrors.some(m => /same key/.test(m)), { consoleErrors: consoleErrors.slice(0, 3) });

      // 9. The 51st change of one typed rate is refused, in words, beside the Add button (it used to appear far below in the status line).
      s = page.locator('section[aria-label="Project price books"]');
      const before = Number(((await s.getByRole("button", { name: /^Priced worksheet/ }).innerText()).match(/\((\d+)\)/) ?? [])[1]);
      for (let n = 1; n <= 51; n += 1) { await typeLine("Churn", "1", "m", String(n), "unspecified"); if (n < 51) await waitLines(before + n); }
      await page.waitForTimeout(500);
      const churn = (await form.locator("[data-typed-rate-problem]").innerText().catch(() => "")).replace(/\s+/g, " ");
      const churnBox = await form.locator("[data-typed-rate-problem]").boundingBox(), addBox = await add().boundingBox();
      check("51st-revision-refused-beside-the-button", /This typed rate has been changed 50 times\. Use a differently worded description for the new rate\./.test(churn) && !!churnBox && !!addBox && Math.abs(churnBox.y - addBox.y) < 120, { churn, distance: churnBox && addBox ? Math.round(addBox.y - churnBox.y) : null });
      await shot("06-51st-revision-refused", "The 51st change of one typed rate is refused in words right above the Add button");
      assert.deepEqual(errors, [], "no page errors");
      run.pageErrors = errors;
    } catch (error) {
      // A red run is meant to fail, and only at a check the change fixes (against the first version of the typed-rate work, the first four; against the integration tip that already has it, the walk 43 ones).
      if (!red || !/opens-on-the-worksheet|zero-quantity-refused|form-on-worksheet-first-visit|quote-says-who-set-the-quantities|worksheet-section-does-not-scroll-sideways|no-react-key-warnings|51st-revision-refused/.test(String(error?.message))) throw error;
      redFailure = { viewport: vp.name, message: String(error.message).slice(0, 300) }; run.expectedRed = redFailure;
    } finally { await context.close(); }
  }
  if (red && !redFailure) throw Error("The red run passed, so it does not show the change is needed.");
} finally {
  evidence.finishedAt = new Date().toISOString();
  // Public proof text stays ASCII: page text with a multiplication sign or a middle dot is written as unicode escapes.
  const BS = String.fromCharCode(92);
  const asAscii = text => text.split("").map(ch => ch.charCodeAt(0) < 128 ? ch : BS + "u" + ch.charCodeAt(0).toString(16).padStart(4, "0")).join("");
  writeFileSync(join(browserDir, outName), asAscii(JSON.stringify(evidence, null, 2)) + "\n");
  await browser.close();
}
console.log(red ? `Typed rate 2 red run failed as expected: ${redFailure.message}` : `Typed rate 2 ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
