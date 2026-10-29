// P-12: purchase orders and approvals. Headless Chromium, both sizes, fresh profile, real clicks and key presses throughout.
// Setup as in the P-11 journey: "Fence post" 24 ea and "Fence rail" 40 ea; RFQ-001 with offers from Supplier A and Supplier B.
// Purchase orders: PO-001 from B's offer with 50 rails is refused (only 40 asked); with 24 posts and 40 rails it is a draft that cannot be
// issued. It is approved, then 30 rails withdraws the approval; approved again, it is issued for 24 x 45.00 + 30 x 13.00 = 1,470.00 and
// can no longer be changed. A reload keeps it issued.
//   node p12-orders.mjs <base url> [--expect-red] [--tag=name]
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `p12-red${tag ? "-" + tag : ""}.json` : "p12.json");
const evidence = makeEvidence({ schema: "xray.p12.purchase-orders/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/pricing/procurement.ts", "src/studio/pricing/procurementActions.ts", "src/studio/pricing/ProcurementSection.tsx", "src/studio/pricing/RfqSection.tsx", "src/studio/pricing/PurchaseOrderSection.tsx", "src/studio/pricing/priceBooks.ts"] });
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
      await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, vp.name, "00-setup-rfq-request-text.png", "setup: RFQ-001 prepared for the two items");

      await enterOffer(card, "Supplier A", "A-17", { rate: "48", lead: "5 days" }, "12.5", "Delivery");
      await enterOffer(card, "Supplier B", "B-03", { rate: "45", lead: "In stock" }, "13", "delivery");
      const orders = page.locator('section[aria-label="Purchase orders"]');
      await typeText(orders.getByLabel("Order number", { exact: true }), "PO-001");
      const from = orders.getByLabel("Order from offer", { exact: true });
      await chooseByKeyboard(from, await from.evaluate((el) => [...el.options].find((o) => o.text.includes("Supplier B"))?.value ?? ""));
      await typeText(orders.getByLabel("Order created by", { exact: true }), "QA estimator");
      await typeText(orders.getByLabel("Order quantity for Fence post", { exact: true }), "24");
      await typeText(orders.getByLabel("Order quantity for Fence rail", { exact: true }), "50");
      await orders.getByRole("button", { name: "Create draft order" }).click(); await page.waitForTimeout(500);
      const refused = clean(await orders.locator(':scope > [role="alert"]').innerText().catch(() => ""));
      note("more-than-was-asked-is-refused", refused, refused.includes("Fence rail: 50 ea is more than the 40 ea still to order of the 40 asked.") && (await orders.locator("article[data-order]").count()) === 0);
      await orders.locator(':scope > [role="alert"]').evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, vp.name, "01-over-quantity-refused.png", "PO-001 with 50 rails against 40 asked: refused with the reason");
      await typeText(orders.getByLabel("Order quantity for Fence rail", { exact: true }), "40");
      await orders.getByRole("button", { name: "Create draft order" }).click(); await page.waitForTimeout(800);
      const po = orders.locator("article[data-order='PO-001']");
      const issue = po.getByRole("button", { name: "Issue order" });
      await typeText(po.getByLabel("PO-001 issued by", { exact: true }), "Buyer");
      note("a-draft-cannot-be-issued", `status ${await po.getAttribute("data-order-status")} | issue enabled ${await issue.isEnabled()} | ${clean(await po.locator("[data-order-needs-approval]").innerText())}`,
        (await po.getAttribute("data-order-status")) === "draft" && !(await issue.isEnabled()) && (await po.locator("[data-order-total]").getAttribute("data-order-total")) === "160000");
      await po.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, vp.name, "02-draft-cannot-issue.png", "PO-001 draft at the offered rates, 1,600.00: Issue order disabled until approved");
      await typeText(po.getByLabel("PO-001 approved by", { exact: true }), "Project manager");
      await po.getByRole("button", { name: "Approve order" }).click(); await page.waitForTimeout(800);
      note("approval-records-who-and-the-lines", `${await po.getAttribute("data-order-status")} | ${clean(await po.locator("[data-order-approval]").innerText())}`, (await po.getAttribute("data-order-status")) === "approved");
      await typeText(po.getByLabel("New quantity for Fence rail", { exact: true }), "30");
      await po.getByRole("button", { name: "Save quantities" }).click(); await page.waitForTimeout(800);
      note("a-changed-quantity-withdraws-the-approval", `${await po.getAttribute("data-order-status")} | total ${await po.locator("[data-order-total]").getAttribute("data-order-total")} | approval shown ${await po.locator("[data-order-approval]").count()}`,
        (await po.getAttribute("data-order-status")) === "draft" && (await po.locator("[data-order-approval]").count()) === 0 && (await po.locator("[data-order-total]").getAttribute("data-order-total")) === "147000");
      await typeText(po.getByLabel("PO-001 approved by", { exact: true }), "Project manager");
      await po.getByRole("button", { name: "Approve order" }).click(); await page.waitForTimeout(800);
      await typeText(po.getByLabel("PO-001 issued by", { exact: true }), "Buyer");
      await po.getByRole("button", { name: "Issue order" }).click(); await page.waitForTimeout(800);
      note("the-approved-order-is-issued-and-locked", `${await po.getAttribute("data-order-status")} | ${clean(await po.locator("[data-order-issued]").innerText())} | edit controls ${await po.locator('fieldset[aria-label^="Change quantities"]').count()}`,
        (await po.getAttribute("data-order-status")) === "issued" && (await po.locator('fieldset[aria-label^="Change quantities"]').count()) === 0 && (await po.getByRole("button", { name: "Remove order" }).count()) === 0);
      await po.locator("summary", { hasText: "Order text" }).click();
      const orderText = await po.locator("pre").innerText();
      note("the-order-text-carries-the-approved-lines", orderText, orderText.includes("1. Fence post: 24 ea at 45 = AUD 1080.00") && orderText.includes("2. Fence rail: 30 ea at 13 = AUD 390.00") && orderText.includes("Total AUD 1470.00") && orderText.includes("approved by Project manager"));
      await po.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 0)); await shot(page, vp.name, "03-issued-order.png", "PO-001 issued by Buyer after approval: 24 posts and 30 rails, 1,470.00, no edit controls");

      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(1500);
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
      await page.locator('section[aria-label="Project price books"]').getByRole("button", { name: /Priced worksheet/ }).click(); await page.waitForTimeout(400);
      const after = page.locator("article[data-order='PO-001']");
      note("after-a-reload-the-order-is-still-issued", `${await after.getAttribute("data-order-status")} | ${await after.locator("[data-order-total]").getAttribute("data-order-total")}`,
        (await after.getAttribute("data-order-status")) === "issued" && (await after.locator("[data-order-total]").getAttribute("data-order-total")) === "147000");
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
if (red) { console.log(failure ? `P-12 red run failed as expected: ${evidence.failure}` : "P-12 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`P-12 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
