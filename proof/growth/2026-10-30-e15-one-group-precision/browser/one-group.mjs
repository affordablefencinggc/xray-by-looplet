// Codex A finding 12 (E-15): one currency and tax group must not split because its sources keep different decimal places.
// Headless Chromium at desktop 1280x800 and tablet 834x1112, a fresh profile per viewport, real clicks and key presses (the price file is chosen
// through the file input, as a person picks it). The finding's own input, entered the way a person does:
//   - Import price sheet: fixtures/aud-three-decimals.csv (one rate, Synthetic site sign, AUD 0.005 each), amount decimal places 3, tax excluded 10%;
//   - Library > Browse > Use rate, quantity 1, Add reviewed priced line (AUD 0.005);
//   - Preliminaries: a fixed AUD 0.01 item, tax excluded 10%.
// Checks: Review quote for issue shows ONE "Estimate breakdown AUD" table: Subtotal 0.005, Preliminaries 0.010 (of which 0.01), Tax +0.002 once, Total 0.017
// (before the fix: two AUD tables, 0.006 and 0.01). The draft PDF and the issued (sealed) PDF, read back with pdfjs-dist in node, print the same single
// breakdown and Total AUD 0.017 and never "These groups are not added together"; the seal verifies, and again after a reload.
//   node one-group.mjs [http://127.0.0.1:8125/] [--expect-red]   (red: run with estimateComposition.ts from before a72f30941 in the working tree)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const FIXTURE = "proof/growth/2026-10-30-e15-one-group-precision/fixtures/aud-three-decimals.csv";
const resultPath = join(import.meta.dirname, red ? "one-group.red.json" : "one-group.json");
const evidence = makeEvidence({ schema: "xray.e15-one-group-precision/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, fixtures: { priceSheet: FIXTURE },
  sourcePaths: ["src/studio/pricing/estimateComposition.ts", "src/studio/pricing/preliminaries.ts", "src/studio/pricing/PriceBookPanel.tsx", "src/studio/pricing/quotePdf.ts"] });
const shot = shotWriter({ packageDir, evidence, red });

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function typeDate(locator, digits) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.pressSequentially(digits, { delay: 5 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
}
/** The PDF's text, read back with pdfjs-dist in node, white space made single. */
async function pdfText(bytes) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs"), task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 }), doc = await task.promise, parts = [];
  for (let p = 1; p <= doc.numPages; p++) parts.push((await (await doc.getPage(p)).getTextContent()).items.map((i) => ("str" in i ? i.str : "")).join(" "));
  await task.destroy();
  return parts.join(" ").split(/\s+/).filter(Boolean).join(" ");
}
/** pdf.js draws page 1 in a page of the app's own origin, and it is captured. */
async function capturePdf(context, bytes, vpName, file, kind) {
  const view = await context.newPage();
  await view.goto(baseUrl + "node_modules/pdfjs-dist/package.json", { waitUntil: "domcontentloaded" });
  await view.evaluate(async (b64) => {
    document.body.replaceChildren(); document.body.style.margin = "0"; document.body.style.background = "#7a7a7a";
    const lib = await import("/node_modules/pdfjs-dist/legacy/build/pdf.mjs");
    lib.GlobalWorkerOptions.workerSrc = "/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs";
    const doc = await lib.getDocument({ data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), standardFontDataUrl: "/pdfjs/standard_fonts/" }).promise, page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: (window.innerWidth - 24) / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement("canvas"); canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height); canvas.style.margin = "12px"; canvas.style.display = "block";
    const cx = canvas.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, canvas.width, canvas.height); document.body.append(canvas);
    await page.render({ canvasContext: cx, viewport }).promise;
  }, Buffer.from(bytes).toString("base64"));
  await shot(view, vpName, file, kind, view.locator("canvas"));
  await view.close();
}
/** Every "Estimate breakdown AUD" table in a container, as rows of [label, amount]. */
const breakdowns = (container) => container.locator('[aria-label="Estimate breakdown AUD"]').evaluateAll((tables) => tables.map((t) => [...t.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent.replace(/\s+/g, " ").trim()))));
const WANTED_ROWS = [["Subtotal AUD", "0.005"], ["Preliminaries and site allowances", "0.010"], ["of which: Site sign allowance (fixed)", "0.01"], ["Tax 10% (once, on the final net)", "+0.002"], ["Total AUD", "0.017"]];
const rowsMatch = (tables) => tables.length === 1 && WANTED_ROWS.every(([l, a]) => tables[0].some(([x, y]) => x === l && y === a));

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
    const runDir = join(packageDir, red ? "runs-red" : "runs", vp.name);
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      const section = page.locator('section[aria-label="Project price books"]'); await section.waitFor();
      // 1. Import the three-decimal price sheet.
      await section.getByRole("button", { name: "Import price sheet" }).click();
      await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, FIXTURE)); await page.waitForTimeout(700);
      await typeText(section.getByLabel("Price book name", { exact: true }), "QA three-decimal rates");
      await typeText(section.getByLabel("Supplier", { exact: true }), "QA synthetic supplier");
      await typeText(section.getByLabel("Currency code", { exact: true }), "AUD");
      await chooseByKeyboard(section.locator("label").filter({ hasText: "Amount decimal places" }).locator("select"), "3");
      await chooseByKeyboard(section.locator("label").filter({ hasText: "Tax basis" }).locator("select"), "exclusive");
      await typeText(section.getByLabel("Tax percent (optional)", { exact: true }), "10");
      await typeDate(section.getByLabel("Effective date", { exact: true }), "10102026");
      await typeText(section.getByLabel("Source reference", { exact: true }), "Synthetic finding 12 walk");
      await section.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(600);
      await section.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(1000);
      await section.getByRole("button", { name: /^Library/ }).click(); await page.waitForTimeout(400);
      const card = section.locator("article", { hasText: "QA three-decimal rates" });
      await card.getByText(/^Browse 1 rates/).click();
      await card.getByRole("button", { name: "Use rate" }).first().click(); await page.waitForTimeout(400);
      await typeText(section.getByLabel("Quantity (ea)", { exact: true }), "1");
      await section.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(900);
      // 2. A fixed AUD 0.01 preliminary, tax excluded 10%.
      const prel = page.locator('[aria-label="Preliminaries and site allowances"]');
      await typeText(prel.getByLabel("Preliminary label", { exact: true }), "Site sign allowance");
      await chooseByKeyboard(prel.getByLabel("Preliminary kind", { exact: true }), "fixed");
      await typeText(prel.getByLabel("Preliminary currency", { exact: true }), "AUD");
      await chooseByKeyboard(prel.getByLabel("Preliminary tax basis", { exact: true }), "exclusive");
      await typeText(prel.getByLabel("Preliminary tax percent", { exact: true }), "10");
      await typeText(prel.getByLabel("Preliminary amount", { exact: true }), "0.01");
      await typeText(prel.getByLabel("Preliminary source", { exact: true }), "Synthetic allowance sheet");
      await prel.getByLabel("Not already in measured rates", { exact: true }).check();
      await prel.getByRole("button", { name: "Add preliminary", exact: true }).click(); await page.waitForTimeout(900);
      // 3. Review quote for issue.
      const draft = page.locator('details[aria-label="Draft quote"]');
      await draft.locator("summary").first().scrollIntoViewIfNeeded(); await draft.locator("summary").first().click(); await page.waitForTimeout(300);
      await typeText(draft.getByLabel("Quote from", { exact: true }), "QA Fencing Co");
      await typeText(draft.getByLabel("Quote customer", { exact: true }), "QA customer");
      await typeText(draft.getByLabel("Quote reference", { exact: true }), "Q-F12");
      await draft.getByRole("button", { name: "Review quote for issue", exact: true }).click(); await page.waitForTimeout(900);
      await draft.locator('[aria-label="Estimate breakdown AUD"]').first().scrollIntoViewIfNeeded();
      await shot(page, vp.name, "01-review-one-group.png", "Review quote for issue: the estimate breakdown for the AUD 0.005 line kept to three decimals and the AUD 0.01 preliminary");
      const review = await breakdowns(draft);
      note("the-review-shows-one-aud-group", JSON.stringify(review), rowsMatch(review));
      // 4. The draft PDF.
      mkdirSync(runDir, { recursive: true });
      const [draftDownload] = await Promise.all([page.waitForEvent("download"), draft.getByRole("button", { name: "Download draft quote PDF" }).click()]);
      const draftBytes = readFileSync(await draftDownload.path()); writeFileSync(join(runDir, draftDownload.suggestedFilename()), draftBytes);
      evidence.exports.push({ viewport: vp.name, name: draftDownload.suggestedFilename(), bytes: draftBytes.length, sha256: sha(draftBytes), saved: `${red ? "runs-red" : "runs"}/${vp.name}/${draftDownload.suggestedFilename()}` });
      await capturePdf(context, draftBytes, vp.name, "02-draft-pdf-page-1.png", "the draft quote PDF, page 1, drawn with pdf.js: the estimate breakdown");
      const draftText = await pdfText(draftBytes);
      const pdfOk = (t) => t.includes("Subtotal AUD 0.005") && t.includes("Preliminaries and site allowances AUD 0.010") && t.includes("of which: Site sign allowance (fixed) AUD 0.01")
        && t.includes("Tax 10% (once, on the final net) AUD +0.002") && t.includes("Total AUD 0.017") && !t.includes("not added together") && !t.includes("AUD 0.006") && (t.match(/Tax 10% \(once/g) ?? []).length === 1;
      const between = (t, a, b) => t.slice(Math.max(0, t.indexOf(a)), t.indexOf(b) > 0 ? t.indexOf(b) : undefined);
      note("the-draft-pdf-prints-one-group-and-total-0.017", between(draftText, "Estimate - draft", "Basis of"), pdfOk(draftText));
      // 5. Issue with approval: the sealed quote.
      await typeText(draft.getByLabel("Approved by", { exact: true }), "QA approver");
      await typeText(draft.getByLabel("Quote exclusions", { exact: true }), "None");
      await draft.getByRole("button", { name: "Mark quote as issued", exact: true }).click(); await page.waitForTimeout(1200);
      const sealed = page.locator('[aria-label="Sealed approval"]'); await sealed.waitFor({ timeout: 30000 });
      const sealedTables = await breakdowns(sealed), sealStatus = clean(await sealed.locator('[role="status"]').innerText());
      await sealed.scrollIntoViewIfNeeded(); await shot(page, vp.name, "03-sealed-one-group.png", "the sealed approval: one AUD breakdown, Total 0.017, Seal verified");
      note("the-sealed-quote-holds-one-group-and-verifies", `${JSON.stringify(sealedTables)} | ${sealStatus}`, rowsMatch(sealedTables) && sealStatus.startsWith("Seal verified"));
      const [issuedDownload] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download issued quote PDF", exact: true }).click()]);
      const issuedBytes = readFileSync(await issuedDownload.path()); writeFileSync(join(runDir, issuedDownload.suggestedFilename()), issuedBytes);
      evidence.exports.push({ viewport: vp.name, name: issuedDownload.suggestedFilename(), bytes: issuedBytes.length, sha256: sha(issuedBytes), saved: `${red ? "runs-red" : "runs"}/${vp.name}/${issuedDownload.suggestedFilename()}` });
      await capturePdf(context, issuedBytes, vp.name, "04-issued-pdf-page-1.png", "the issued quote PDF, page 1, drawn with pdf.js: Approved estimate - Rev A with the one AUD group");
      const issuedText = await pdfText(issuedBytes);
      note("the-issued-pdf-prints-one-group-and-total-0.017", between(issuedText, "Approved estimate", "Exclusions"), pdfOk(issuedText) && issuedText.includes("Approved estimate - Rev A"));
      // 6. After a reload the seal still verifies and shows the same single group.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1500);
      const again = page.locator('[aria-label="Sealed approval"]'); await again.waitFor({ timeout: 30000 });
      const againTables = await breakdowns(again), againStatus = clean(await again.locator('[role="status"]').innerText());
      note("after-a-reload-the-seal-verifies", `${JSON.stringify(againTables)} | ${againStatus}`, rowsMatch(againTables) && againStatus.startsWith("Seal verified"));
      await context.close(); context = null;
      const real = errors.filter((e) => !/pricing-research|Failed to load resource|get-session/.test(e));
      note("no-browser-errors", real.slice(0, 3).join(" | ") || "none", real.length === 0);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page && context) await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 900)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) {
  const everyViewportRed = evidence.runs.length === viewports.length && evidence.walks.every((w) => w.failure);
  console.log(everyViewportRed ? `One-group red run failed as expected at both sizes: ${evidence.failure.slice(0, 700)}` : "One-group red run did NOT fail at every viewport");
  process.exitCode = everyViewportRed ? 0 : 1;
} else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`One-group PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
