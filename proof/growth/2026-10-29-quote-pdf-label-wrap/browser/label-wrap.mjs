// Quote PDF long labels (w-editor finding, 2026-10-29): a breakdown label that does not fit left of the amount column wraps there, 13 pt a line,
// with the amount on its first line. Headless Chromium at desktop 1280x800 and tablet 834x1112, a fresh profile per viewport, real clicks and key presses.
// Synthetic estimate, typed in the Estimate page the way a person does:
//   - a measured line with a 155-character description, 7 each at AUD 148.57, tax excluded 10% (the long item label in the line table);
//   - a fixed preliminary of AUD 500.00 whose label is exactly 150 characters;
//   - a percentage preliminary (3.33% of measured cost) whose label is 200 characters, the most the form takes (its printed row adds the basis).
// Then: Review quote for issue; Download draft quote PDF; Mark quote as issued; Download issued quote PDF. Each PDF is read back in node with pdfjs-dist
// (text and positions): every line of each long label ends 8 pt or more left of the amount column; the amount sits on the label's first line; the lines
// are 13 pt apart (12 pt in the line table) and hold every word in order; no two text runs on a page overprint; nothing passes the right margin.
// pdf.js draws page 1 and the breakdown (zoomed) in the app's own origin and both are captured; captures are made before the checks.
//   node label-wrap.mjs [http://127.0.0.1:8125/] [--expect-red]   (red: run with the quotePdf.ts from before 9141ea63f in the working tree)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const resultPath = join(import.meta.dirname, red ? "label-wrap.red.json" : "label-wrap.json");
const evidence = makeEvidence({ schema: "xray.quote-pdf-label-wrap/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/quotePdf.ts", "src/studio/pricing/PriceBookPanel.tsx", "src/studio/pricing/estimateComposition.ts"] });
const shot = shotWriter({ packageDir, evidence, red });

export const LINE_DESCRIPTION = "Synthetic fence panel 2400 wide x 1800 high, galvanised steel frame with timber infill, including posts, rails, brackets, concrete footings and all fixings";
export const FIXED_LABEL = "Temporary site fencing, hoarding and gates around the whole works area including hire, delivery, erection, weekly inspection and removal at completion";
export const PERCENT_LABEL = "Scaffolding allowance for the full perimeter of the two storey building including erection, scaffold tags, weekly inspections, edge protection, a loading bay, adjustments as work proceeds, dismantling";
if (FIXED_LABEL.length !== 150 || PERCENT_LABEL.length !== 200) throw Error(`fixture lengths ${FIXED_LABEL.length} ${PERCENT_LABEL.length}`);
// Page geometry of quotePdf.ts: A4, 48 pt margins, the Qty column at 303 and the amount column at 468.
const PAGE_W = 595.28, MARGIN = 48, QTY_X = 303, AMOUNT_X = 468;

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
}
async function addTypedRate(page, description, quantity, rate) {
  const details = page.locator("details.price-typed-details");
  if (!(await details.evaluate((el) => el.open))) { await details.locator("summary").click(); await page.waitForFunction(() => document.querySelector("details.price-typed-details")?.open === true); }
  await typeText(page.getByLabel("What is it", { exact: true }), description);
  await typeText(page.getByLabel("Quantity", { exact: true }), quantity);
  await typeText(page.getByLabel("Unit", { exact: true }), "each");
  await typeText(page.getByLabel("Your rate for one unit (AUD)", { exact: true }), rate);
  await chooseByKeyboard(page.locator("label").filter({ hasText: "Is tax in that rate?" }).locator("select"), "exclusive");
  await typeText(page.getByLabel("Tax percent (optional)", { exact: true }), "10");
  await page.getByRole("button", { name: "Add priced line", exact: true }).click();
  await page.waitForTimeout(900);
}
async function addPreliminary(section, { label, kind, figure }) {
  await typeText(section.getByLabel("Preliminary label", { exact: true }), label);
  await chooseByKeyboard(section.getByLabel("Preliminary kind", { exact: true }), kind);
  await typeText(section.getByLabel("Preliminary currency", { exact: true }), "AUD");
  await chooseByKeyboard(section.getByLabel("Preliminary tax basis", { exact: true }), "exclusive");
  await typeText(section.getByLabel("Preliminary tax percent", { exact: true }), "10");
  await typeText(section.getByLabel(kind === "fixed" ? "Preliminary amount" : "Preliminary percent of measured cost", { exact: true }), figure);
  await typeText(section.getByLabel("Preliminary source", { exact: true }), "Synthetic allowance sheet");
  await section.getByLabel("Not already in measured rates", { exact: true }).check();
  await section.getByRole("button", { name: "Add preliminary", exact: true }).click(); await section.page().waitForTimeout(800);
}

/** Every text run of the PDF with its page, baseline, left and right edge and size, read back with pdfjs-dist in node. */
async function textRuns(bytes) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 }), doc = await task.promise, runs = [];
  for (let p = 1; p <= doc.numPages; p++) for (const item of (await (await doc.getPage(p)).getTextContent()).items)
    if ("str" in item && item.str.trim()) runs.push({ text: item.str, page: p, x: item.transform[4], y: item.transform[5], right: item.transform[4] + item.width, size: Math.hypot(item.transform[2], item.transform[3]) });
  await task.destroy();
  return runs;
}
/** The lines of one wrapped label: its first run, then each run at the same indent one step lower that has no amount of its own (a new row would). */
function labelLines(runs, first, step) {
  const lines = [first];
  for (;;) {
    const prev = lines.at(-1), next = runs.find((r) => r.page === prev.page && Math.abs(r.x - first.x) < 0.3 && Math.abs(prev.y - step - r.y) < 0.3);
    if (!next || runs.some((r) => r.page === next.page && Math.abs(r.y - next.y) < 0.3 && r.x > first.x + 200)) return lines;
    lines.push(next);
  }
}
/** Pairs of runs whose glyph boxes (descender to cap height, left to right) cross: what prints over what. */
function overprints(runs) {
  const out = [];
  for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) {
    const a = runs[i], b = runs[j];
    if (a.page !== b.page) continue;
    const across = Math.min(a.right, b.right) - Math.max(a.x, b.x), down = Math.min(a.y + 0.72 * a.size, b.y + 0.72 * b.size) - Math.max(a.y - 0.22 * a.size, b.y - 0.22 * b.size);
    if (across > 0.5 && down > 0.3) out.push(`p${a.page} "${a.text.slice(0, 40)}" (${a.x.toFixed(1)}-${a.right.toFixed(1)}, y ${a.y.toFixed(1)}) x "${b.text.slice(0, 40)}" (${b.x.toFixed(1)}-${b.right.toFixed(1)}, y ${b.y.toFixed(1)})`);
  }
  return out;
}
/** The checks on one PDF. Returns [id, detail, pass][] and the box of the breakdown for the zoomed capture. */
function pdfChecks(kind, runs) {
  const checks = [];
  const row = (id, prefix, expected, amountText, step, limit) => {
    const first = runs.find((r) => r.text.startsWith(prefix));
    if (!first) { checks.push([`${kind}-${id}-printed`, `no run starts with "${prefix}"`, false]); return; }
    const amount = runs.find((r) => r.page === first.page && Math.abs(r.y - first.y) < 0.3 && r.x >= limit - 0.5 && r.x > first.x + 200 && /\d/.test(r.text));
    const lines = labelLines(runs, first, step), joined = lines.map((l) => l.text.trim()).join(" ");
    checks.push([`${kind}-${id}-amount-on-the-first-line`, `amount run on the first line: ${amount ? `"${amount.text}" at x ${amount.x.toFixed(2)}` : "none"}`, !!amount && amount.text === amountText]);
    checks.push([`${kind}-${id}-wraps`, `${lines.length} lines: ${lines.map((l) => `"${l.text}" ${l.x.toFixed(1)}-${l.right.toFixed(1)} y ${l.y.toFixed(1)}`).join(" | ")}`, lines.length >= 2]);
    const worst = Math.max(...lines.map((l) => l.right));
    checks.push([`${kind}-${id}-every-line-ends-left-of-the-column`, `rightmost line end ${worst.toFixed(2)} pt; the column starts at ${limit} (8 pt gap wanted for the breakdown, 5 pt in the line table)`, worst <= limit - (step === 13 ? 8 : 5) + 0.01]);
    checks.push([`${kind}-${id}-every-word-in-order`, `printed "${joined}"`, expected.includes(joined) && joined.length >= expected[0].length]);
    checks.push([`${kind}-${id}-line-spacing`, `gaps ${lines.slice(1).map((l, i) => (lines[i].y - l.y).toFixed(2)).join(", ")} pt`, lines.slice(1).every((l, i) => Math.abs(lines[i].y - l.y - step) < 0.05)]);
  };
  row("line-description", LINE_DESCRIPTION.slice(0, 30), [LINE_DESCRIPTION], "7", 12, QTY_X);
  row("fixed-item-150", `of which: ${FIXED_LABEL.slice(0, 20)}`, [`of which: ${FIXED_LABEL} (fixed)`], "AUD 500.00", 13, AMOUNT_X);
  row("percent-item-200", `of which: ${PERCENT_LABEL.slice(0, 20)}`, [`of which: ${PERCENT_LABEL} (3.33% of measured AUD 1039.99)`], "AUD 34.64", 13, AMOUNT_X);
  const over = overprints(runs);
  checks.push([`${kind}-nothing-overprints`, over.length ? over.slice(0, 4).join(" || ") : `${runs.length} runs, no two cross`, over.length === 0]);
  const past = runs.filter((r) => r.right > PAGE_W - MARGIN + 0.5);
  checks.push([`${kind}-nothing-past-the-right-margin`, past.length ? past.slice(0, 3).map((r) => `"${r.text.slice(0, 40)}" ends at ${r.right.toFixed(1)}`).join(" | ") : `rightmost run ends at ${Math.max(...runs.map((r) => r.right)).toFixed(2)} (margin ${PAGE_W - MARGIN})`, past.length === 0]);
  const total = runs.find((r) => r.text === "AUD 1732.09" && r.size > 10.5);
  checks.push([`${kind}-the-total-is-the-review-total`, total ? `bold Total AUD 1732.09 at y ${total.y.toFixed(1)}` : "no 11 pt AUD 1732.09", !!total]);
  const heading = runs.find((r) => /^(Approved estimate|Estimate - draft)/.test(r.text));
  return { checks, region: heading && total && heading.page === total.page ? { page: heading.page, top: heading.y + 16, bottom: total.y - 8 } : null };
}
/** pdf.js draws one page in a page of the app's own origin; with a region, only that band of the page, zoomed to the viewport width. */
async function capturePdf(context, bytes, vpName, file, kind, { page: pageNo = 1, region = null } = {}) {
  const view = await context.newPage();
  await view.goto(baseUrl + "node_modules/pdfjs-dist/package.json", { waitUntil: "domcontentloaded" });
  await view.evaluate(async ({ b64, pageNo, region }) => {
    document.body.replaceChildren(); document.body.style.margin = "0"; document.body.style.background = "#7a7a7a";
    const lib = await import("/node_modules/pdfjs-dist/legacy/build/pdf.mjs");
    lib.GlobalWorkerOptions.workerSrc = "/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs";
    const doc = await lib.getDocument({ data: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), standardFontDataUrl: "/pdfjs/standard_fonts/" }).promise, page = await doc.getPage(pageNo);
    const unit = page.getViewport({ scale: 1 }), left = region ? 40 : 0, width = region ? unit.width - 80 : unit.width, scale = (window.innerWidth - 24) / width;
    const viewport = page.getViewport({ scale }), full = document.createElement("canvas"); full.width = Math.round(viewport.width); full.height = Math.round(viewport.height);
    const fx = full.getContext("2d"); fx.fillStyle = "#fff"; fx.fillRect(0, 0, full.width, full.height);
    await page.render({ canvasContext: fx, viewport }).promise;
    let out = full;
    if (region) {
      out = document.createElement("canvas"); const top = (unit.height - region.top) * scale, h = (region.top - region.bottom) * scale;
      out.width = Math.round(width * scale); out.height = Math.round(h); out.getContext("2d").drawImage(full, left * scale, top, width * scale, h, 0, 0, out.width, out.height);
    }
    out.style.margin = "12px"; out.style.display = "block"; document.body.append(out);
  }, { b64: Buffer.from(bytes).toString("base64"), pageNo, region });
  await shot(view, vpName, file, kind, view.locator("canvas"));
  await view.close();
}

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); };
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      await page.locator('form[aria-label="Price a line with your own rate"]').waitFor({ state: "visible" });
      await addTypedRate(page, LINE_DESCRIPTION, "7", "148.57");
      const section = page.locator('[aria-label="Preliminaries and site allowances"]');
      await addPreliminary(section, { label: FIXED_LABEL, kind: "fixed", figure: "500" });
      await addPreliminary(section, { label: PERCENT_LABEL, kind: "percent-of-measured", figure: "3.33" });
      const draft = page.locator('details[aria-label="Draft quote"]');
      await draft.locator("summary").first().scrollIntoViewIfNeeded(); await draft.locator("summary").first().click(); await page.waitForTimeout(300);
      await typeText(draft.getByLabel("Quote from", { exact: true }), "QA Fencing Co");
      await typeText(draft.getByLabel("Quote customer", { exact: true }), "QA customer");
      await typeText(draft.getByLabel("Quote reference", { exact: true }), "Q-WRAP");
      await draft.getByRole("button", { name: "Review quote for issue", exact: true }).click(); await page.waitForTimeout(800);
      const breakdown = draft.locator('[aria-label="Estimate breakdown AUD"]');
      await breakdown.scrollIntoViewIfNeeded();
      await shot(page, vp.name, "01-review-breakdown.png", "the Estimate page, Review quote for issue: the breakdown table with both long preliminary labels and the total AUD 1732.09");
      const reviewTotal = (await breakdown.locator('tr[data-row-kind="total"] td').last().innerText()).trim();
      note("the-review-total", reviewTotal, reviewTotal === "1732.09");

      const pdfs = [];
      const [draftDownload] = await Promise.all([page.waitForEvent("download"), draft.getByRole("button", { name: "Download draft quote PDF" }).click()]);
      pdfs.push(["draft", draftDownload, readFileSync(await draftDownload.path())]);
      await typeText(draft.getByLabel("Approved by", { exact: true }), "QA approver");
      await typeText(draft.getByLabel("Quote exclusions", { exact: true }), "None");
      await draft.getByRole("button", { name: "Mark quote as issued", exact: true }).click(); await page.waitForTimeout(1200);
      await page.locator('[aria-label="Sealed approval"]').waitFor({ timeout: 30000 });
      const [issuedDownload] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download issued quote PDF", exact: true }).click()]);
      pdfs.push(["issued", issuedDownload, readFileSync(await issuedDownload.path())]);

      let n = 2;
      for (const [kind, download, bytes] of pdfs) {
        const runs = await textRuns(bytes), { checks, region } = pdfChecks(kind, runs);
        // The PDF as downloaded is kept beside the captures, so its text and positions can be read back again later.
        const saved = `${red ? "runs-red" : "runs"}/${vp.name}/${download.suggestedFilename()}`;
        mkdirSync(join(packageDir, red ? "runs-red" : "runs", vp.name), { recursive: true }); writeFileSync(join(packageDir, saved), bytes);
        evidence.exports.push({ viewport: vp.name, name: download.suggestedFilename(), bytes: bytes.length, sha256: sha(bytes), saved, pages: Math.max(...runs.map((r) => r.page)), check: "text runs and positions read back with pdfjs-dist in node; page and breakdown drawn with pdf.js and captured" });
        await capturePdf(context, bytes, vp.name, `${String(n++).padStart(2, "0")}-${kind}-pdf-page-1.png`, `the ${kind} quote PDF, page 1, drawn with pdf.js`);
        if (region) await capturePdf(context, bytes, vp.name, `${String(n++).padStart(2, "0")}-${kind}-pdf-breakdown.png`, `the ${kind} quote PDF, the estimate breakdown band (heading to Total) zoomed to the viewport width: both long item labels and their amounts`, { page: region.page, region });
        for (const [id, text, pass] of checks) note(id, text, pass);
      }
      await context.close(); context = null;
      const real = errors.filter((e) => !/pricing-research|Failed to load resource|get-session/.test(e));
      note("no-browser-errors", real.slice(0, 3).join(" | ") || "none", real.length === 0);
      const failed = run.steps.filter((s) => !s.pass);
      if (failed.length) throw Error(`${vp.name}: ${failed.length} check(s) failed: ${failed.map((s) => `${s.id}: ${s.text}`).join(" || ")}`);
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
  console.log(everyViewportRed ? `Label wrap red run failed as expected at both sizes: ${evidence.failure.slice(0, 600)}` : "Label wrap red run did NOT fail at every viewport: the build under test is not the broken one");
  process.exitCode = everyViewportRed ? 0 : 1;
} else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Label wrap PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
