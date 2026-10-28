// D-11 with the bundled OCR: Drawings > Sheets & files > Sheet register > "Suggest names from page text" on a synthetic three-page set whose page 1 prints its
// title as PDF text, page 2 is a scan (one image, no text layer) lettered "SCANNED SITE PLAN", and page 3 is a scan with linework only. Page 1 gets a page-text
// suggestion, page 2 an OCR suggestion labelled as OCR with its confidence, page 3 says OCR found nothing. Accept renames page 2; the name survives a reload.
// Every request the page makes is recorded: the OCR must load only from this app (no other host). Desktop 1280x800 and tablet 834x1112, headless.
//   node d11-ocr.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8139/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `d11-ocr-red${tag ? "-" + tag : ""}.json` : "d11-ocr.json");
const fixtures = { pdf: "proof/growth/2026-10-29-d11-ocr-scanned-sheets/fixtures/synthetic-scanned-3-page.pdf" };
const evidence = makeEvidence({ schema: "xray.d11.ocr-scanned-sheets/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/sheetSuggestions.ts", "src/studio/sheetSuggestionsPdf.ts", "src/studio/sheetOcr.ts", "src/studio/SheetManager.tsx"], fixtures });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const register = (page) => page.locator('section[aria-label="Manage source sheets"]');
const row = (page, n) => register(page).locator(`li[data-original-page="${n}"]`);

let browser = null, failure = null;
const failedChecks = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, model: "synthetic scanned three-page set", steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) { failedChecks.push(`${vp.name}: ${id}`); if (!red) throw Error(`${vp.name}: ${id}: ${text}`); } };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    // The app's own fonts and extension scripts come from other hosts at start-up; what matters is where the OCR engine and its language data come from.
    const origin = new URL(baseUrl).origin, foreign = [], local = [];
    const isOcr = (url) => /tesseract|traineddata|tessdata|worker\.min\.js|\/ocr\//i.test(url);
    page.on("request", (request) => { const url = request.url(); if (!isOcr(url)) return; (url.startsWith(origin) ? local : foreign).push(url.replace(origin, "")); });
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles(join(repoRoot, fixtures.pdf));
    await page.waitForFunction(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState(); return s.activePlanBinary !== null && s.lastSavedJobRevision === s.job.revision; }, null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await register(page).waitFor({ timeout: 20000 });
    note("three-generic-sheets-before", "Sheet 1, Sheet 2, Sheet 3", JSON.stringify(await register(page).locator(".sheet-manager-title strong").allInnerTexts()) === JSON.stringify(["Sheet 1", "Sheet 2", "Sheet 3"]));
    const started = Date.now();
    await register(page).getByRole("button", { name: "Suggest names from page text" }).click();
    await register(page).locator('[role="status"]', { hasText: "Nothing was renamed." }).waitFor({ timeout: 170000 });
    const seconds = Math.round((Date.now() - started) / 100) / 10;
    const text = async (n) => clean(await row(page, n).locator(".sheet-suggestion").innerText().catch(() => "")).replace(/\s+/g, " ");
    const [p1, p2, p3] = [await text(1), await text(2), await text(3)];
    const status = clean(await register(page).locator('[role="status"]').innerText()).replace(/\s+/g, " ");
    note("page-1-suggestion-is-from-the-page-text", `page 1 reads: ${p1}`, p1.startsWith("Suggested name from the page text (not confirmed): GROUND FLOOR PLAN"));
    const ocr = /^Suggested name read by OCR from the page image \(not confirmed, OCR confidence (\d+)%\): SCANNED SITE PLAN/.exec(p2);
    note("page-2-scan-is-read-by-ocr-and-labelled-with-its-confidence", `page 2 reads: ${p2}`, Boolean(ocr) && Number(ocr[1]) >= 60 && Number(ocr[1]) <= 100);
    note("page-3-scan-without-lettering-offers-nothing", `page 3 reads: ${p3}`, /^No suggested name: OCR found no text (on the page image|it is sure of)\.$/.test(p3));
    note("the-summary-counts-the-ocr-suggestion-and-renames-nothing", `status: ${status} (${seconds} s)`, status.includes("2 of 3 pages have a suggested name: 1 from their printed text, 1 read by OCR from a scanned page image. Nothing was renamed."));
    note("names-are-unchanged-after-suggesting", "Sheet 1, Sheet 2, Sheet 3", JSON.stringify(await register(page).locator(".sheet-manager-title strong").allInnerTexts()) === JSON.stringify(["Sheet 1", "Sheet 2", "Sheet 3"]));
    await row(page, 2).scrollIntoViewIfNeeded();
    await shot(page, vp.name, "01-suggestions.png", "Page 1 from its text, page 2 read by OCR with its confidence, page 3 nothing");
    if (await row(page, 2).getByRole("button", { name: "Accept", exact: true }).count()) {
      await row(page, 2).getByRole("button", { name: "Accept", exact: true }).click();
      await register(page).locator('[role="status"]', { hasText: "Sheet organisation saved." }).waitFor({ timeout: 20000 });
      note("accept-renames-page-2-to-the-ocr-text", "page 2 is named SCANNED SITE PLAN", (await row(page, 2).locator(".sheet-manager-title strong").innerText()) === "SCANNED SITE PLAN");
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
      await page.waitForTimeout(2500);
      await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
      await register(page).waitFor({ timeout: 20000 });
      const after = await register(page).locator(".sheet-manager-title strong").allInnerTexts();
      note("the-accepted-name-survives-a-reload-and-suggestions-are-gone", `after reload: ${JSON.stringify(after)}`, JSON.stringify(after) === JSON.stringify(["Sheet 1", "SCANNED SITE PLAN", "Sheet 3"]) && (await register(page).locator(".sheet-suggestion").count()) === 0);
      await row(page, 2).scrollIntoViewIfNeeded();
      await shot(page, vp.name, "02-after-reload.png", "After a reload: page 2 keeps the accepted OCR name");
    } else note("accept-renames-page-2-to-the-ocr-text", "page 2 offers no Accept: there is no suggestion to accept", false);
    note("the-ocr-loads-only-from-this-app", `OCR requests to this app: ${JSON.stringify([...new Set(local)])}; to other hosts: ${JSON.stringify(foreign.slice(0, 5))}`, foreign.length === 0 && local.some((url) => url.endsWith("/ocr/eng.traineddata")));
    await context.close();
    if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
  }
  if (red && failedChecks.length) failure = Error(`${failedChecks.length} checks failed, e.g. ${failedChecks.slice(0, 3).join(" | ")}`);
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `D-11 OCR red run failed as expected: ${evidence.failure}` : "D-11 OCR red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`D-11 OCR PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
