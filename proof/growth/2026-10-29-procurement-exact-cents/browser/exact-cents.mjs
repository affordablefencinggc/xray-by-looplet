// Procurement amounts exact to the cent past Number's safe range (independent review 2026-10-29, finding 1).
// Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile, real clicks and key presses throughout.
// Estimate > Priced worksheet: requested items "Bulk item" 90073 ea and "Sundry" 1 ea; RFQ-BIG to Supplier B and Supplier A.
// Offers (the review's input on the first line): B prices Bulk item at 999999999.99 and Sundry at 0.05; A the same Bulk rate and Sundry
// at 0.03. Exact totals: B 90,072,999,999,099.32 and A 90,072,999,999,099.30, so A is lowest by two cents. (Through a Number both were
// ...099.32 and B, entered first, was named lowest.) Then a draft order PO-BIG from A's offer: Bulk item 90,072,999,999,099.27 exactly
// (a Number made it .28) and a total of 90,072,999,999,099.30. A reload keeps it.
//   node exact-cents.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `exact-cents-red${tag ? "-" + tag : ""}.json` : "exact-cents.json");
const evidence = makeEvidence({ schema: "xray.procurement.exact-cents/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/procurement.ts", "src/studio/pricing/procurementActions.ts", "src/studio/pricing/RfqSection.tsx", "src/studio/pricing/PurchaseOrderSection.tsx"] });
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
async function addItem(section, name, quantity) {
  await typeText(section.getByLabel("Requested item", { exact: true }), name);
  await typeText(section.getByLabel("Requested quantity", { exact: true }), quantity);
  await typeText(section.getByLabel("Requested unit", { exact: true }), "ea");
  for (const a of ["grade", "size", "finish"]) await typeText(section.getByLabel(`Required ${a}`, { exact: true }), "");
  await section.getByRole("button", { name: "Add requested item" }).click(); await section.page().waitForTimeout(700);
}
async function enterOffer(card, supplier, quoteRef, bulkRate, sundryRate) {
  const form = card.locator('fieldset[aria-label^="Enter an offer"]');
  await chooseByKeyboard(form.getByLabel("Offer from", { exact: true }), supplier);
  await typeText(form.getByLabel("Supplier quote reference", { exact: true }), quoteRef);
  await typeText(form.getByLabel("Bulk item rate", { exact: true }), bulkRate);
  await typeText(form.getByLabel("Sundry rate", { exact: true }), sundryRate);
  await typeText(form.getByLabel("Offer exclusions", { exact: true }), "");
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
      await addItem(section, "Bulk item", "90073");
      await addItem(section, "Sundry", "1");
      const rfqs = page.locator('section[aria-label="Requests for quotation"]');
      await typeText(rfqs.getByLabel("RFQ reference", { exact: true }), "RFQ-BIG");
      await typeText(rfqs.getByLabel("RFQ currency", { exact: true }), "AUD");
      const date = rfqs.getByLabel("Reply by", { exact: true }); await date.scrollIntoViewIfNeeded(); await date.focus(); await date.pressSequentially("05112026", { delay: 5 });
      await typeText(rfqs.getByLabel("RFQ prepared by", { exact: true }), "QA estimator");
      await typeText(rfqs.getByLabel("Suppliers to ask", { exact: true }), ["Supplier B", "Supplier A"].join(NL));
      await rfqs.getByLabel("Ask for Bulk item", { exact: true }).check();
      await rfqs.getByLabel("Ask for Sundry", { exact: true }).check();
      await rfqs.getByRole("button", { name: "Prepare RFQ" }).click(); await page.waitForTimeout(800);
      const card = rfqs.locator("article[data-rfq='RFQ-BIG']"); await card.waitFor({ timeout: 30000 });
      note("setup-rfq-prepared", "RFQ-BIG: Bulk item 90073 ea, Sundry 1 ea; Supplier B, Supplier A", true);

      // 1. P-11: the comparison to the cent.
      await enterOffer(card, "Supplier B", "B-1", "999999999.99", "0.05");
      await enterOffer(card, "Supplier A", "A-1", "999999999.99", "0.03");
      const rows = await card.locator("tr[data-offer]").evaluateAll((els) => els.map((e) => { const t = e.querySelector("[data-matched-total]"); return [e.getAttribute("data-offer"), t.getAttribute("data-matched-total"), t.textContent.trim()]; }));
      note("each-offer-total-is-exact", JSON.stringify(rows), JSON.stringify(rows) === JSON.stringify([["Supplier B", "9007299999909932", "90,072,999,999,099.32"], ["Supplier A", "9007299999909930", "90,072,999,999,099.30"]]));
      const lineCell = clean(await card.locator("tr[data-offer='Supplier A'] [data-line-status]").first().innerText());
      note("the-bulk-line-is-exact", lineCell, lineCell === "Matched | 90,072,999,999,099.27");
      const verdict = clean(await card.locator("[data-rfq-verdict]").innerText());
      note("the-cheaper-offer-by-two-cents-is-lowest", verdict, verdict === "Lowest like-for-like offer: Supplier A, AUD 90,072,999,999,099.30 (compared: Supplier B, Supplier A).");
      await card.locator("table").evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" })); await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, vp.name, "01-offers-to-the-cent.png", "RFQ-BIG: B 90,072,999,999,099.32 and A 90,072,999,999,099.30; A lowest by two cents");

      // 2. P-12: a draft order from A's offer, to the cent.
      const orders = page.locator('section[aria-label="Purchase orders"]');
      await typeText(orders.getByLabel("Order number", { exact: true }), "PO-BIG");
      const from = orders.getByLabel("Order from offer", { exact: true });
      await chooseByKeyboard(from, await from.evaluate((el) => [...el.options].find((o) => o.text.includes("Supplier A"))?.value ?? ""));
      await typeText(orders.getByLabel("Order created by", { exact: true }), "QA estimator");
      await typeText(orders.getByLabel("Order quantity for Bulk item", { exact: true }), "90073");
      await typeText(orders.getByLabel("Order quantity for Sundry", { exact: true }), "1");
      await orders.getByRole("button", { name: "Create draft order" }).click(); await page.waitForTimeout(800);
      const po = orders.locator("article[data-order='PO-BIG']"); await po.waitFor({ timeout: 30000 });
      const amounts = await po.locator("tr[data-order-line]").evaluateAll((els) => els.map((e) => [e.getAttribute("data-order-line"), e.lastElementChild.textContent.trim()]));
      const total = { minor: await po.locator("[data-order-total]").getAttribute("data-order-total"), text: clean(await po.locator("[data-order-total]").innerText()) };
      note("the-order-lines-and-total-are-exact", `${JSON.stringify(amounts)} | ${JSON.stringify(total)}`,
        JSON.stringify(amounts) === JSON.stringify([["Bulk item", "90,072,999,999,099.27"], ["Sundry", "0.03"]]) && total.minor === "9007299999909930" && total.text === "90,072,999,999,099.30");
      await po.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, vp.name, "02-order-to-the-cent.png", "PO-BIG from A's offer: Bulk item 90,072,999,999,099.27, total 90,072,999,999,099.30");

      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      await page.locator('section[aria-label="Project price books"]').getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(400);
      const kept = { verdict: clean(await page.locator("article[data-rfq='RFQ-BIG'] [data-rfq-verdict]").innerText()), total: await page.locator("article[data-order='PO-BIG'] [data-order-total]").getAttribute("data-order-total") };
      note("after-a-reload-the-same", JSON.stringify(kept), kept.verdict === verdict && kept.total === "9007299999909930");
      await context.close();
      const real = errors.filter((e) => !/pricing-research|Failed to load resource|get-session/.test(e));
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
if (red) { console.log(failure ? `Exact cents red run failed as expected: ${evidence.failure}` : "Exact cents red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`Exact cents PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
