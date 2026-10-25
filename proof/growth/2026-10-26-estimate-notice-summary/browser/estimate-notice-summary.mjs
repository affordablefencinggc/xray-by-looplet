// Estimate > Priced worksheet follow-up from the independent walk (item 4): with three lines the first line used to sit about 100 px lower right after Add
// reviewed priced line than after a reload (the "Reviewed rate applied" notice sat above it), and the subtotals and the Go to row were off the first screen.
// Now the notice is under the lines, and a one-line summary above the first line shows the count and the subtotals with a Go to sections button.
// Desktop 1280x800 and tablet 834x1112, a synthetic price sheet, real clicks.
//   node estimate-notice-summary.mjs <base url> [--expect-red]
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const resultPath = join(import.meta.dirname, red ? "estimate-notice-summary-red.json" : "estimate-notice-summary.json");
const FIXTURE = "proof/growth/2026-10-25-estimate-first-screen/fixtures/estimate-first-screen.csv";
const evidence = makeEvidence({ schema: "xray.estimate.notice-summary/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { "estimate-first-screen.csv": FIXTURE },
  sourcePaths: ["src/studio/pricing/PriceBookPanel.tsx", "src/studio/pricing/priceBooks.css"] });
const shot = shotWriter({ packageDir, evidence, red });

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text }); if (!pass) throw Error(`${vp.name}: ${id}: ${text}`); };
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      const resetScroll = async () => { await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0; }); await page.waitForTimeout(450); };
      const openWorksheet = async () => {
        await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
        await page.waitForSelector('section[aria-label="Project price books"]'); await page.waitForTimeout(700);
        const section = page.locator('section[aria-label="Project price books"]');
        await section.getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(600);
        return section;
      };
      let section = await openWorksheet();
      await section.getByRole("button", { name: "Import price sheet" }).click();
      await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, FIXTURE)); await page.waitForTimeout(600);
      await section.getByLabel("Price book name", { exact: true }).fill("QA supplier rates");
      await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
      await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
      await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
      await section.getByLabel("Effective date", { exact: true }).fill("2026-10-26");
      await section.getByLabel("Source reference", { exact: true }).fill("Synthetic notice summary sheet");
      await section.getByRole("button", { name: "Review import" }).click(); await page.waitForTimeout(500);
      await section.getByRole("button", { name: "Save reviewed price book" }).click(); await page.waitForTimeout(900);
      const addLine = async (i) => {
        await section.getByRole("button", { name: /^Library/ }).click(); await page.waitForTimeout(300);
        await section.getByText("Browse 3 rates and source details").click(); await page.waitForTimeout(250);
        await section.getByRole("button", { name: "Use rate" }).nth(i).click(); await page.waitForTimeout(400);
        await section.getByLabel("Quantity (ea)", { exact: true }).fill(String(i + 2)); await page.waitForTimeout(300);
        await section.getByRole("button", { name: "Add reviewed priced line" }).click(); await page.waitForTimeout(900);
      };
      const firstLineTop = () => page.evaluate(() => { const a = document.querySelector("section.price-books article.price-book-card"); return a ? Math.round(a.getBoundingClientRect().top) : null; });
      for (let i = 0; i < 3; i++) await addLine(i);
      await resetScroll();

      // The notice is under the lines, so it does not move them.
      const noticeBox = await page.evaluate(() => { const n = document.querySelector('[data-testid="price-notice-below-lines"]'); const cards = [...document.querySelectorAll("section.price-books article.price-book-card")]; const last = cards.at(-1); return { notice: n ? n.textContent.trim() : null, noticeTop: n ? Math.round(n.getBoundingClientRect().top) : null, lastBottom: last ? Math.round(last.getBoundingClientRect().bottom) : null, firstTop: cards[0] ? Math.round(cards[0].getBoundingClientRect().top) : null }; });
      note("a-notice-is-showing-after-adding-a-line", `notice: ${noticeBox.notice}`, !!noticeBox.notice);
      note("the-notice-is-below-the-last-line", `notice top ${noticeBox.noticeTop}, last line bottom ${noticeBox.lastBottom}`, noticeBox.noticeTop >= noticeBox.lastBottom);
      const withNotice = noticeBox.firstTop;
      await shot(page, vp.name, "01-after-adding-three-lines.png", "Priced worksheet right after the third line was added, with the notice showing");
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2200);
      section = await openWorksheet(); await resetScroll();
      const afterReload = await firstLineTop();
      note("the-first-line-is-where-it-is-after-a-reload", `first line top ${withNotice} with the notice, ${afterReload} after a reload`, Math.abs(withNotice - afterReload) <= 6);
      await shot(page, vp.name, "02-after-reload.png", "Priced worksheet after a reload: the first line in the same place");

      // The summary strip and the way to the sections.
      const strip = page.locator('[data-testid="price-lines-summary"]');
      const box = await strip.evaluate((el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), usable: innerHeight - 45, text: el.textContent.replace(/\s+/g, " ").trim() }; });
      note("the-summary-is-on-the-first-screen", `strip ${box.top}-${box.bottom} within ${box.usable}`, box.top >= 0 && box.bottom <= box.usable);
      note("the-summary-names-the-count-and-a-subtotal", box.text, /3 priced lines/.test(box.text) && /\d+\.\d{2}/.test(box.text));
      const subtotalsText = (await section.locator(".price-review", { hasText: "Worksheet subtotals" }).first().innerText()).replace(/\s+/g, " ");
      const amount = /(\d[\d,]*\.\d{2})/.exec(box.text)?.[1];
      note("the-summary-amount-is-the-subtotals-amount", `summary ${amount}; subtotals block: ${subtotalsText.slice(0, 120)}`, !!amount && subtotalsText.includes(amount));
      await shot(page, vp.name, "03-summary-strip.png", "The summary strip above the first line: count, subtotal and Go to sections");
      await strip.getByRole("button", { name: "Go to sections" }).click(); await page.waitForTimeout(700);
      const navTop = await page.evaluate(() => { const n = document.querySelector("nav.section-jump"); const c = document.querySelector(".workspace-central-content"); return { nav: Math.round(n.getBoundingClientRect().top), central: Math.round(c.getBoundingClientRect().top) }; });
      note("go-to-sections-brings-the-jump-row-to-the-top", `jump row ${navTop.nav}, scroll area top ${navTop.central}`, navTop.nav <= navTop.central + 50);
      await section.locator("nav.section-jump").getByRole("button", { name: "Preliminaries", exact: true }).click(); await page.waitForTimeout(600);
      const prelim = await page.evaluate(() => Math.round(document.querySelector('[aria-label="Preliminaries and site allowances"]').getBoundingClientRect().top) - Math.round(document.querySelector(".workspace-central-content").getBoundingClientRect().top));
      note("the-sections-are-still-reachable", `Preliminaries ${prelim} px from the top of the scroll area`, prelim <= 50);
      await shot(page, vp.name, "04-after-go-to-sections.png", "After Go to sections and the Preliminaries jump");
      if (errors.length) throw Error(`${vp.name}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
    } finally { evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`)); await context.close(); }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Estimate notice summary red run failed as expected: ${evidence.failure}` : "red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Estimate notice summary PASS: ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
