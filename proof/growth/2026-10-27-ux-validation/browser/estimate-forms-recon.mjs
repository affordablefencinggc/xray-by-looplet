// Estimate > priced worksheet: type a wrong entry into the preliminaries, scenarios and cost-control forms and print what the screen says.
// Run against the dev server named in `base`. Scenarios are NOT changed by U-09 (ScenariosSection.tsx is a file the verified row E-11 depends on); this shows what they still say.
//   node estimate-forms-recon.mjs [tablet]
import { chromium } from "playwright";
import { join } from "node:path";
const repoRoot = new URL("../../../../", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1").replace(/\/$/, "");
const base = "http://127.0.0.1:8124/";
const vp = process.argv[2] === "tablet" ? { width: 834, height: 1112 } : { width: 1280, height: 800 };
const aud = join(repoRoot, "proof/growth/2026-10-22-e14-cost-control/fixtures/e14-aud.csv");
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: vp });
const page = await ctx.newPage();
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(base, { waitUntil: "domcontentloaded" });
await page.waitForSelector('[data-hydration-status="ready"]');
await page.waitForTimeout(2000);
await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
const section = page.locator('section[aria-label="Project price books"]');
await section.waitFor();
await section.getByRole("button", { name: "Import price sheet" }).click();
await section.locator('input[aria-label="Supplier price file"]').setInputFiles(aud);
await page.waitForTimeout(600);
await section.getByLabel("Price book name", { exact: true }).fill("QA AUD rates");
await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
await section.getByLabel("Currency code", { exact: true }).fill("AUD");
await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
await section.getByLabel("Source reference", { exact: true }).fill("Synthetic");
await section.getByRole("button", { name: "Review import" }).click();
await page.waitForTimeout(500);
await section.getByRole("button", { name: "Save reviewed price book" }).click();
await page.waitForTimeout(900);
await section.getByRole("button", { name: /^Library/ }).click();
await page.waitForTimeout(300);
const card = section.locator("article", { hasText: "QA AUD rates" });
await card.getByText(/^Browse 1 rates/).click();
await card.getByRole("button", { name: "Use rate" }).first().click();
await page.waitForTimeout(400);
await section.getByLabel("Quantity (ea)", { exact: true }).fill("10");
await section.getByRole("button", { name: "Add reviewed priced line" }).click();
await page.waitForTimeout(800);
await section.getByRole("button", { name: /Priced worksheet/ }).click();
await page.waitForTimeout(500);

const tag = vp.width;
async function snap(name, loc) { await loc.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);  }
const alertsNow = () => page.locator('[role="alert"]:visible').allInnerTexts();

// Preliminaries
const prel = section.locator('[aria-label="Preliminaries and site allowances"]');
await prel.scrollIntoViewIfNeeded();
await prel.getByLabel("Preliminary label").fill("Site shed");
await prel.getByLabel("Preliminary currency").fill("AUD");
await prel.getByLabel("Preliminary tax percent").fill("abc");
await prel.getByLabel("Preliminary amount").fill("12x");
await prel.getByLabel("Preliminary source").fill("Quote 1");
await prel.getByLabel("Not already in measured rates").check();
const addBtn = prel.getByRole("button", { name: "Add preliminary" });
console.log("prelim add enabled:", await addBtn.isEnabled());
await addBtn.click(); await page.waitForTimeout(500);
console.log("prelim alerts:", JSON.stringify(await alertsNow()));
console.log("prelim kept:", await prel.getByLabel("Preliminary amount").inputValue(), await prel.getByLabel("Preliminary label").inputValue());
await snap("prelim", addBtn);

// Scenarios
const scen = section.locator('[aria-label="Tender alternates and scenarios"]');
await scen.scrollIntoViewIfNeeded();
await scen.getByLabel("Scenario name").fill("Option A");
await scen.getByLabel("Scenario reason").fill("Client wants more");
await scen.getByLabel("Scenario source").fill("Email");
const sel = scen.getByLabel("Scenario rate");
const opts = await sel.locator("option").allInnerTexts();
console.log("scenario rate options:", opts.length);
await sel.selectOption({ index: 1 });
await scen.getByLabel("Scenario quantity").fill("abc");
await scen.getByRole("button", { name: "Add line to scenario" }).click(); await page.waitForTimeout(300);
console.log("scenario draft lines after abc:", await scen.locator("[data-draft-add]").allInnerTexts());
await scen.getByRole("button", { name: "Add scenario" }).click(); await page.waitForTimeout(500);
console.log("scenario alerts:", JSON.stringify(await alertsNow()));
await snap("scenario", scen.getByRole("button", { name: "Add scenario" }));

// Cost control: needs a sealed quote
await section.getByText("Prepare a draft quote PDF").click();
await page.waitForTimeout(250);
await section.getByLabel("Quote from", { exact: true }).fill("QA Fencing Co");
await section.getByLabel("Quote customer", { exact: true }).fill("QA synthetic customer");
await section.getByLabel("Quote reference", { exact: true }).fill("Q-1");
await section.getByLabel("Quote site address", { exact: true }).fill("Synthetic site, QA");
await section.getByRole("button", { name: "Review quote for issue" }).click();
await page.waitForTimeout(700);
const reviewBox = section.locator('[aria-label="Quote issue review"]');
await reviewBox.getByLabel("Approved by", { exact: true }).fill("QA approver");
await reviewBox.getByLabel("Quote exclusions").fill("Site clearing");
await reviewBox.getByRole("button", { name: "Mark quote as issued" }).click();
await page.waitForTimeout(1200);
const box = section.locator('[aria-label="Variations and cost to complete"]');
await box.scrollIntoViewIfNeeded();
await box.getByLabel("Variation label", { exact: true }).fill("Extra gate");
await box.getByLabel("Variation amount", { exact: true }).fill("two hundred");
await box.getByLabel("Variation reason", { exact: true }).fill("Client");
await box.getByLabel("Variation source", { exact: true }).fill("R-1");
const propose = box.getByRole("button", { name: "Propose variation" });
await propose.click(); await page.waitForTimeout(600);
const al = box.locator('[role="alert"]');
console.log("cost alerts:", JSON.stringify(await al.allInnerTexts()));
const pb = await propose.boundingBox(); const ab = await al.first().boundingBox().catch(() => null);
console.log("propose button y:", pb && Math.round(pb.y), "alert y:", ab && Math.round(ab.y), "viewport h:", vp.height);
console.log("kept amount:", await box.getByLabel("Variation amount", { exact: true }).inputValue());
await snap("cost", propose);
await browser.close();
