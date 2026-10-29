// Quote PDF, the rule over the totals: the issued (sealed) quote and the draft quote are written by the app's own writer, the rule and the lines around it are measured from the PDF against the font's own capital height
// and descender, and pdf.js DRAWS the part of the page that holds them into a capture, which is inspected by eye. Headless Chromium at desktop 1280x800 and tablet 834x1112 (the viewport only frames the capture).
//
//   node --experimental-strip-types total-rule.mjs [http://127.0.0.1:8127/]               green run: the rule clears the capitals under it and the descenders over it by 2.5 pt or more
//   node --experimental-strip-types total-rule.mjs [http://127.0.0.1:8127/] --expect-red  with the previous quotePdf.ts put back: the check on the Total line must fail
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const red = process.argv.includes("--expect-red");
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "total-rule.red.json" : "total-rule.json");
const runsDir = red ? "runs-red" : "runs";
const SOURCE_PATHS = ["src/studio/pricing/quotePdf.ts"];
const url = (path) => pathToFileURL(join(repoRoot, path)).href;
const quotePdf = await import(url("src/studio/pricing/quotePdf.ts"));
const priceBooks = await import(url("src/studio/pricing/priceBooks.ts"));
const reader = await import(url("src/studio/architect/pdfTestReader.ts"));
const fontkit = (await import("@pdf-lib/fontkit")).default;

// A synthetic quote: three posts at AUD 18.50 with 10 percent exclusive tax, which makes AUD 55.50, tax 5.55 and AUD 61.05.
const bookId = "00000000-0000-4000-8000-000000000001", now = "2026-09-23T10:00:00.000Z";
let counter = 50;
const makeId = () => `00000000-0000-4000-8000-${String(counter++).padStart(12, "0")}`;
const rates = {
  metadata: { supplier: "AFGC training", currency: "AUD", amountDecimals: 2, taxBasis: "exclusive", taxPercent: 10, effectiveDate: "2026-09-23", sourceReference: "Fixture" },
  source: { fileName: "rates.csv", sizeBytes: 100, sha256: "c".repeat(64), delimiter: ",", headers: ["Code", "Description", "Unit", "Rate"], mapping: { stockCode: 0, description: 1, unit: 2, rate: 3 } },
  rows: [{ sourceLine: 2, stockCode: "FEN-M002", description: "Treated pine post", unit: "ea", rate: 18.5 }],
};
let library = priceBooks.appendPriceBookRevision(priceBooks.emptyPriceBookLibrary("job-rule"), rates, "AFGC", null, () => bookId, now);
library = priceBooks.addPricedLine(library, bookId, 1, 2, "3", makeId, now);
const details = { from: "QA Fencing Co", customer: "QA customer", siteAddress: "12 Synthetic Rd", reference: "Q-RULE-1", validDays: 30, notes: "Training fixture." };
const approval = { approvedBy: "QA approver", basis: "Reviewed against the supplier notice", exclusions: ["Site clearing"], revisionLabel: "Rev A", targetCurrency: "AUD" };
const draft = quotePdf.buildQuoteDraft(library, details, null, new Date(now));
const sealed = quotePdf.issueQuote(library, { ...details, reference: "Q-RULE-SEALED" }, null, new Date(now), makeId, approval).issuedQuotes[0];

// The font's own figures.
const face = fontkit.create(readFileSync(join(repoRoot, "public/pdfjs/standard_fonts/LiberationSans-Bold.ttf")));
const CAP = face.capHeight / face.unitsPerEm, DESCENT = -face.descent / face.unitsPerEm;

/** The horizontal rules of a page, from its drawing operators. */
const rulesOf = (operators) => [...operators.matchAll(/([\d.]+) w\s+\[\] 0 d\s+(-?[\d.]+) (-?[\d.]+) m\s+(?:-?[\d.]+ -?[\d.]+ m\s+)?(-?[\d.]+) (-?[\d.]+) l\s+S/g)]
  .map((m) => ({ thickness: Number(m[1]), y: Number(m[3]), y2: Number(m[5]), length: Math.abs(Number(m[4]) - Number(m[2])) })).filter((r) => r.y === r.y2 && r.length > 400);

const evidence = makeEvidence({ schema: "xray.quote-total-rule/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shotFn = shotWriter({ packageDir, evidence, red, redDir: runsDir });

/** Where the rule over the totals is, what is under it and over it, and the clear paper either side, from the PDF as written. */
async function measure(quote) {
  const bytes = await quotePdf.quoteDraftPdf(quote), runs = await reader.pdfTextRuns(bytes, 0);
  const rules = rulesOf((await reader.pdfPageOperators(bytes))[0]), rule = rules.at(-1);
  const below = runs.filter((r) => r.y < rule.y - 0.01).sort((a, b) => b.y - a.y)[0], above = runs.filter((r) => r.y > rule.y + 0.01).sort((a, b) => a.y - b.y)[0];
  const underClear = rule.y - rule.thickness / 2 - (below.y + CAP * below.size), overClear = above.y - DESCENT * above.size - (rule.y + rule.thickness / 2);
  return { bytes, rule, below, above, underClear, overClear, rules: rules.length };
}

async function run(vp) {
  const errors = [], checks = [];
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(String(e.message ?? e)));
  const ok = (what, condition, detail = "") => { checks.push({ name: what, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, what + (detail ? ": " + clean(detail) : "")); };
  try {
    // A plain page of the app's own server: it serves pdf.js and the standard fonts, which is all the drawing needs.
    await page.goto(new URL("/pdfjs/standard_fonts/LICENSE_LIBERATION", baseUrl).href);
    const draw = async (bytes, regions, scale, file, kind) => {
      await page.evaluate(async ({ base64, regions, scale }) => {
        const pdfjs = await import("/node_modules/pdfjs-dist/legacy/build/pdf.mjs");
        pdfjs.GlobalWorkerOptions.workerSrc = "/node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs";
        const doc = await pdfjs.getDocument({ data: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), standardFontDataUrl: "/pdfjs/standard_fonts/" }).promise;
        const pdfPage = await doc.getPage(1), viewport = pdfPage.getViewport({ scale });
        const full = document.createElement("canvas"); full.width = Math.ceil(viewport.width); full.height = Math.ceil(viewport.height);
        const context = full.getContext("2d"); context.fillStyle = "#fff"; context.fillRect(0, 0, full.width, full.height);
        await pdfPage.render({ canvasContext: context, viewport }).promise;
        const gap = 6, out = document.createElement("canvas");
        out.width = Math.ceil(Math.max(...regions.map((r) => r.w)) * scale); out.height = Math.ceil(regions.reduce((h, r) => h + r.h * scale + gap, 0));
        const o = out.getContext("2d"); o.fillStyle = "#c9d1d9"; o.fillRect(0, 0, out.width, out.height);
        let y = 0;
        for (const r of regions) { o.fillStyle = "#fff"; o.fillRect(0, y, r.w * scale, r.h * scale); o.drawImage(full, r.x * scale, r.y * scale, r.w * scale, r.h * scale, 0, y, r.w * scale, r.h * scale); y += r.h * scale + gap; }
        document.body.style.margin = "0"; document.body.replaceChildren(out);
      }, { base64: Buffer.from(bytes).toString("base64"), regions, scale });
      await shotFn(page, vp.name, file, kind, page.locator("canvas").first());
    };
    const pageHeight = 841.89, measured = [];
    for (const [label, quote, file, kind] of [
      ["sealed", sealed, "01-issued-quote-total-rule.png", "the issued (sealed) quote drawn by pdf.js, two regions stacked: left, the Tax row, the rule and the bold Total line; right, the amounts on the same three lines"],
      ["draft", draft, "02-draft-quote-subtotal-rule.png", "the draft quote drawn by pdf.js, two regions stacked: left, the last line item, the rule over the totals and the bold Subtotal line; right, the amounts on the same lines"],
    ]) {
      const m = await measure(quote);
      const top = pageHeight - (m.rule.y + 26), height = 54;
      await draw(m.bytes, [{ x: 44, y: top, w: 320, h: height }, { x: 380, y: top, w: 175, h: height }], 2.4, file, kind);
      measured.push([label, m]);
      (evidence.measurements ??= []).push({ viewport: vp.name, what: `${label}: rule at ${m.rule.y.toFixed(2)}, ${m.underClear.toFixed(2)} pt clear of the capitals of "${m.below.text.slice(0, 40)}" (${m.below.size} pt, baseline ${m.below.y.toFixed(2)}), ${m.overClear.toFixed(2)} pt clear of the descenders of "${m.above.text.slice(0, 40)}" (${m.above.size} pt, baseline ${m.above.y.toFixed(2)})`, pdfBytes: m.bytes.length });
    }
    // The captures are made first, so a run that fails still leaves both for the eye; then the checks.
    for (const [label, m] of measured) {
      ok(`${label}: the rule over the totals is at least 2.5 pt clear of the capitals under it`, m.underClear >= 2.5, `${m.underClear.toFixed(2)} pt over "${m.below.text}" (${m.below.size} pt, baseline ${m.below.y.toFixed(2)}), rule at ${m.rule.y.toFixed(2)}`);
      ok(`${label}: and at least 2.5 pt clear of the descenders over it`, m.overClear >= 2.5, `${m.overClear.toFixed(2)} pt under "${m.above.text}" (${m.above.size} pt, baseline ${m.above.y.toFixed(2)})`);
    }
    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, scenario: "rules", viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] rules: ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    evidence.runs.push({ name: vp.name, scenario: "rules", viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) });
    if (red) { console.log(`[${vp.name}] rules: RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

let failure = null;
try {
  const reds = [];
  for (const vp of viewports) reds.push({ vp: vp.name, failedAt: await run(vp) });
  if (red) {
    const green = reds.filter((r) => !r.failedAt);
    assert.ok(!green.length, "the red run must fail a check at every viewport; it did not at: " + green.map((r) => r.vp).join(", "));
    evidence.redFailures = reds;
  }
} catch (error) {
  failure = error;
  console.error(clean(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  finish(evidence, resultPath, failure);
  console.log((red ? "QUOTE TOTAL RULE RED RUN " : "QUOTE TOTAL RULE GREEN RUN ") + evidence.result);
}
