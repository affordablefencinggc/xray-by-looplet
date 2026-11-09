// Q-10: how much of a declared sign-off do the two PDFs print? One real issue per (name length, limitations length): the form accepts up to 120 + 500 characters, but the register page of the issue PDF has room for four lines
// and the recreated issued sheet for one. Each issue is made through the real form, its register PDF is downloaded, the issued sheet is recreated from the saved issue and downloaded, and both are read with pdfjs-dist.
// The PDFs are kept under downloads/sweep-<size>/ so an independent reader (PyMuPDF, tests/sweep-visible-pymupdf.py) can measure the same files.
//   node q10-length-sweep.mjs [<base url>] [--tag=<name>] [--viewport=desktop|tablet]
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, makeEvidence, repoRootOf, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
const repoRoot = repoRootOf(import.meta.url), packageDir = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const tag = args.find((a) => a.startsWith("--tag=")) ?? "--tag=sweep";
const only = args.find((a) => a.startsWith("--viewport="))?.slice(11);
const sizes = viewports.filter((v) => (only ? v.name.startsWith(only) : true));
const fit = (start, token, n) => {
  let t = start;
  for (let k = 1; ; k++) { const piece = ` ${token}${String(k).padStart(4, "0")}`; if (t.length + piece.length > n) break; t += piece; }
  const r = n - t.length;
  return r >= 2 ? `${t} ${"x".repeat(r - 1)}` : `${t}${".".repeat(r)}`;
};
const NAMES = { 39: "Dr Renée Ö'Brien, MEng CEng (synthetic)", 120: fit("Dr Renée Ö'Brien-Synthétique, MEng CEng MIStructE (synthetic checker)", "S", 120) };
const START = "Geometry and quantities only; not structural, not code compliance;";
const PLAN = [[39, 100], [39, 150], [39, 200], [39, 250], [39, 300], [39, 350], [39, 400], [39, 450], [39, 500], [120, 100], [120, 200], [120, 300], [120, 400], [120, 500]];
const flat = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
async function pdfText(bytes) {
  const doc = await getDocument({ data: new Uint8Array(bytes), standardFontDataUrl: new URL("../../../../node_modules/pdfjs-dist/standard_fonts/", import.meta.url).href, verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= doc.numPages; n++) pages.push(flat((await (await doc.getPage(n)).getTextContent()).items.map((i) => i.str).join(" ")));
  return pages.join(" ");
}
const printedPrefix = (text, want) => { let lo = 0, hi = want.length; while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (text.includes(want.slice(0, mid))) lo = mid; else hi = mid - 1; } return lo; };

const evidence = makeEvidence({ schema: "xray.q10-length-sweep/v1", baseUrl, mode: tag.slice(6), repoRoot, sourcePaths: ["src/studio/architect/sheets.ts", "src/studio/architect/issuedDrawingPdf.ts", "src/studio/architect/issueSet.ts"] });
evidence.sweep = [];
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const vp of sizes) {
    const dir = join(packageDir, "downloads", `sweep-${vp.name}`); mkdirSync(dir, { recursive: true });
    const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
    const download = async (button, label) => { const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 90000 }), button.click()]); const path = join(dir, `${label}.pdf`); await dl.saveAs(path); await page.waitForTimeout(1000); return readFileSync(path); };
    try {
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2500);
      for (const [n, l] of PLAN) {
        const name = NAMES[n], limits = fit(START, "R", l), label = `n${n}-l${l}`;
        await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1000);
        const box = page.locator("details", { hasText: "Issue purpose" }).last().locator('input[type="checkbox"]').first();
        if (!(await box.isVisible().catch(() => false))) { await page.getByText(/^Issue a drawing set/).first().click(); await page.waitForTimeout(600); }
        await box.check().catch(() => {});
        await page.getByLabel("Checked by", { exact: true }).fill(name); await page.getByLabel("Declared limitations", { exact: true }).fill(limits);
        await page.getByRole("button", { name: "Review issue" }).click();
        const review = page.locator('[aria-label="Review drawing issue"]'); await review.waitFor();
        const regText = await pdfText(await download(review.getByRole("button", { name: "Export issue PDF" }), `${label}-register`));
        const card = page.locator(".arch-issue-history-card").filter({ hasText: name.slice(-26) }).filter({ hasText: limits.slice(-24) }).first(); await card.waitFor(); await card.scrollIntoViewIfNeeded(); // the card of THIS issue: its name and its limitations (an earlier version matched the limitations alone and recreated an earlier issue's sheet for the 120 character name)
        await card.getByRole("button", { name: "Inspect layout" }).click(); await page.waitForTimeout(1500);
        const shText = await pdfText(await download(page.getByRole("button", { name: "Export issued PDF" }), `${label}-sheet`));
        await page.getByRole("button", { name: "Close inspection" }).click().catch(() => {});
        const row = { viewport: vp.name, nameChars: n, limitationsChars: l, registerNamePrinted: printedPrefix(regText, name), registerLimitationsPrinted: printedPrefix(regText, limits), sheetNamePrinted: printedPrefix(shText, name), sheetLimitationsPrinted: printedPrefix(shText, limits), sheetEllipsis: /Limits: .*\.\.\./.test(shText), sheetIsThisIssue: shText.includes(name.slice(0, 24)) };
        evidence.sweep.push(row);
        console.log(`${vp.name} name ${n} limits ${l}: register prints ${row.registerLimitationsPrinted} of ${l} (name ${row.registerNamePrinted}/${n}); sheet prints ${row.sheetLimitationsPrinted} of ${l} (name ${row.sheetNamePrinted}/${n}), sheet ellipsis ${row.sheetEllipsis}`);
      }
      evidence.runs.push({ name: vp.name, browserErrors: errors });
    } finally { await context.close(); }
  }
} catch (error) { failure = error; console.error(error); } finally { await browser.close(); }
evidence.result = failure ? "ERROR" : "DONE"; if (failure) evidence.failure = String(failure.stack ?? failure).slice(0, 1500);
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser-new", `q10-length-sweep-${tag.slice(6)}${only ? "-" + only : ""}.json`), JSON.stringify(evidence, null, 2) + "\n");
console.log(`q10-length-sweep ${tag.slice(6)}: ${evidence.result}; ${evidence.sweep.length} issues`);
process.exit(failure ? 2 : 0);
