// P-11: RFQ preparation and comparisons. Headless Chromium, both sizes, fresh profile, real clicks and key presses throughout.
// Estimate > Priced worksheet > Requested items: "Fence post" 24 ea (C450, 65x65x2.5, Galvanised) and "Fence rail" 40 ea (2.4 m, Galvanised).
// Requests for quotation: RFQ-001 to Supplier A, B and C for both items. Offers: A prices both (48.00, 12.50; excludes Delivery);
// B prices both (45.00, 13.00; excludes delivery); C prices only the post, cheaper (40.00). The comparison shows scope per offer, ranks only
// A and B (full scope, same exclusions), names B lowest at 1,600.00, and says C covers 1 of 2 lines. A reload keeps it.
//   node p11-rfq.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `p11-red${tag ? "-" + tag : ""}.json` : "p11.json");
const evidence = makeEvidence({ schema: "xray.p11.rfq/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/procurement.ts", "src/studio/pricing/procurementActions.ts", "src/studio/pricing/ProcurementSection.tsx", "src/studio/pricing/RfqSection.tsx", "src/studio/pricing/priceBooks.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const NL = String.fromCharCode(10);

async function typeText(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.press("Control+A"); if (value === "") await locator.press("Delete"); else await locator.pressSequentially(String(value), { delay: 1 }); }
async function chooseByKeyboard(locator, wanted) {
  const values = await locator.evaluate((el) => [...el.options].filter((o) => !o.disabled).map((o) => o.value));
  if (!values.includes(wanted)) throw Error(`option ${wanted} not offered`);
  await locator.scrollIntoViewIfNeeded(); await locator.focus();
  for (let i = 0; i < values.length + 1 && (await locator.inputValue()) !== wanted; i++) await locator.press(values.indexOf(wanted) > values.indexOf(await locator.inputValue()) ? "ArrowDown" : "ArrowUp");
  await locator.press("Enter");
}
async function addItem(section, name, quantity, required) {
  await typeText(section.getByLabel("Requested item", { exact: true }), name);
  await typeText(section.getByLabel("Requested quantity", { exact: true }), quantity);
  await typeText(section.getByLabel("Requested unit", { exact: true }), "ea");
  for (const a of ["grade", "size", "finish"]) await typeText(section.getByLabel(`Required ${a}`, { exact: true }), required[a] ?? "");
  await section.getByRole("button", { name: "Add requested item" }).click(); await section.page().waitForTimeout(700);
}
async function enterOffer(card, supplier, quoteRef, post, rail, exclusions) {
  const form = card.locator('fieldset[aria-label^="Enter an offer"]');
  await chooseByKeyboard(form.getByLabel("Offer from", { exact: true }), supplier);
  await typeText(form.getByLabel("Supplier quote reference", { exact: true }), quoteRef);
  await typeText(form.getByLabel("Fence post rate", { exact: true }), post?.rate ?? "");
  if (post) {
    await typeText(form.getByLabel("Fence post supplier states grade", { exact: true }), "C450");
    await typeText(form.getByLabel("Fence post supplier states size", { exact: true }), "65x65x2.5");
    await typeText(form.getByLabel("Fence post supplier states finish", { exact: true }), "Galvanised");
    await typeText(form.getByLabel("Fence post lead time", { exact: true }), post.lead);
  }
  await typeText(form.getByLabel("Fence rail rate", { exact: true }), rail ?? "");
  if (rail) {
    await typeText(form.getByLabel("Fence rail supplier states size", { exact: true }), "2.4 m");
    await typeText(form.getByLabel("Fence rail supplier states finish", { exact: true }), "Galvanised");
  }
  await typeText(form.getByLabel("Offer exclusions", { exact: true }), exclusions);
  await form.getByRole("button", { name: "Add offer" }).click(); await card.page().waitForTimeout(800);
}

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      const books = page.locator('section[aria-label="Project price books"]'); await books.waitFor({ timeout: 60000 });
      await books.getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(400);
      const section = page.locator('[aria-label="Requested items and product matching"]'); await section.waitFor({ timeout: 60000 });
      await addItem(section, "Fence post", "24", { grade: "C450", size: "65x65x2.5", finish: "Galvanised" });
      await addItem(section, "Fence rail", "40", { size: "2.4 m", finish: "Galvanised" });
      const rfqs = page.locator('section[aria-label="Requests for quotation"]');
      await typeText(rfqs.getByLabel("RFQ reference", { exact: true }), "RFQ-001");
      await typeText(rfqs.getByLabel("RFQ currency", { exact: true }), "AUD");
      const date = rfqs.getByLabel("Reply by", { exact: true }); await date.scrollIntoViewIfNeeded(); await date.focus(); await date.pressSequentially("05112026", { delay: 5 });
      note("reply-date-typed", await date.inputValue(), (await date.inputValue()) === "2026-11-05");
      await typeText(rfqs.getByLabel("RFQ prepared by", { exact: true }), "QA estimator");
      await typeText(rfqs.getByLabel("Suppliers to ask", { exact: true }), ["Supplier A", "Supplier B", "Supplier C"].join(NL));
      await rfqs.getByLabel("Ask for Fence post", { exact: true }).check();
      await rfqs.getByLabel("Ask for Fence rail", { exact: true }).check();
      await rfqs.getByRole("button", { name: "Prepare RFQ" }).click(); await page.waitForTimeout(800);
      const card = rfqs.locator("article[data-rfq='RFQ-001']");
      await card.locator("summary", { hasText: "Request text to send" }).click();
      const text = await card.locator("[data-rfq-text]").innerText();
      note("the-request-text-lists-each-item-with-its-requirements", text, text.includes("1. Fence post: 24 ea. Grade C450, Size 65x65x2.5, Finish Galvanised.") && text.includes("2. Fence rail: 40 ea. Size 2.4 m, Finish Galvanised.") && text.includes("Reply by 2026-11-05."));
      await card.locator("[data-rfq-text]").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, vp.name, "01-rfq-request-text.png", "RFQ-001 prepared: the request text lists both items with grade, size and finish");

      await enterOffer(card, "Supplier A", "A-17", { rate: "48", lead: "5 days" }, "12.5", "Delivery");
      await enterOffer(card, "Supplier B", "B-03", { rate: "45", lead: "In stock" }, "13", "delivery");
      await enterOffer(card, "Supplier C", "C-9", { rate: "40", lead: "2 weeks" }, null, "");
      const rows = await card.locator("tr[data-offer]").evaluateAll((els) => els.map((e) => [e.getAttribute("data-offer"), e.getAttribute("data-full-scope"), e.querySelector("[data-matched-total]").getAttribute("data-matched-total")]));
      note("each-offer-shows-its-matched-scope-and-total", JSON.stringify(rows), JSON.stringify(rows) === JSON.stringify([["Supplier A", "yes", "165200"], ["Supplier B", "yes", "160000"], ["Supplier C", "no", "96000"]]));
      const verdict = clean(await card.locator("[data-rfq-verdict]").innerText());
      note("only-like-for-like-offers-are-ranked", verdict, verdict === "Lowest like-for-like offer: Supplier B, AUD 1,600.00 (compared: Supplier A, Supplier B).");
      const warning = clean(await card.locator("[data-rfq-warning]").first().innerText());
      note("the-partial-offer-is-named-not-ranked", warning, warning === "Supplier C covers 1 of 2 lines as asked, so it is not compared on price.");
      const overflow = await page.evaluate(() => ({ page: document.documentElement.scrollWidth - window.innerWidth, card: (() => { const c = document.querySelector("article[data-rfq='RFQ-001']"); const p = c.parentElement.getBoundingClientRect(), r = c.getBoundingClientRect(); return Math.round(r.right - p.right); })() }));
      note("the-rfq-card-fits-its-column", JSON.stringify(overflow), overflow.page <= 0 && overflow.card <= 0);
      await card.locator("table").evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" })); await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, vp.name, "02-offer-comparison.png", "offer comparison: A and B full scope with the same exclusions, B lowest; C covers 1 of 2 lines");

      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      await page.locator('section[aria-label="Project price books"]').getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(400);
      const kept = clean(await page.locator("article[data-rfq='RFQ-001'] [data-rfq-verdict]").innerText());
      note("after-a-reload-the-comparison-is-the-same", kept, kept === verdict);
      await page.locator("article[data-rfq='RFQ-001'] [data-rfq-verdict]").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, vp.name, "03-after-reload.png", "after a reload: the same offers and verdict");
      await context.close();
      const real = errors.filter((e) => !/pricing-research|Failed to load resource/.test(e));
      if (real.length) throw Error(`${vp.name}: browser errors: ${real.slice(0, 3).join(" | ")}`);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 600)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `P-11 red run failed as expected: ${evidence.failure}` : "P-11 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`P-11 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
