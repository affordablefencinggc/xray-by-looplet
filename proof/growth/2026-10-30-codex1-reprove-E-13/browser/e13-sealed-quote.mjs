import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "e13-sealed-quote.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-e13-sealed-quote/fixtures/";
const fixtures = { aud: rel + "e13-aud.csv", usd: rel + "e13-usd.csv" };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.e13.sealed-quote/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/pricing/estimateComposition.ts",
  "src/studio/pricing/estimateComposition.test.ts",
  "src/studio/pricing/quoteSeal.ts",
  "src/studio/pricing/quoteSeal.test.ts",
  "src/studio/pricing/quoteRecord.ts",
  "src/studio/pricing/quotePdf.ts",
  "src/studio/pricing/quoteHandover.ts",
  "src/studio/pricing/PriceBookPanel.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind) {
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

async function importBook(page, section, file, { name, currency, reference }) {
  await section.getByRole("button", { name: "Import price sheet" }).click();
  await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, file));
  await page.waitForTimeout(600);
  await section.getByLabel("Price book name", { exact: true }).fill(name);
  await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
  await section.getByLabel("Currency code", { exact: true }).fill(currency);
  await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
  await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await section.getByLabel("Effective date", { exact: true }).fill("2026-10-22");
  await section.getByLabel("Source reference", { exact: true }).fill(reference);
  await section.getByRole("button", { name: "Review import" }).click();
  await page.waitForTimeout(500);
  await section.getByRole("button", { name: "Save reviewed price book" }).click();
  await page.waitForTimeout(900);
}

async function priceFirstRate(page, section, bookName, quantity) {
  await section.getByRole("button", { name: /^Library/ }).click();
  await page.waitForTimeout(300);
  const card = section.locator("article", { hasText: bookName });
  await card.getByText(/^Browse 1 rates/).click();
  await page.waitForTimeout(250);
  await card.getByRole("button", { name: "Use rate" }).first().click();
  await page.waitForTimeout(400);
  await section.getByLabel("Quantity (ea)", { exact: true }).fill(quantity);
  await page.waitForTimeout(300);
  await section.getByRole("button", { name: "Add reviewed priced line" }).click();
  await page.waitForTimeout(800);
}

async function stored(page, jobId) {
  return page.evaluate(async (id) => {
    const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
    const s = readBrowserPriceBooks(id), l = s.value;
    return {
      blocked: s.blocked, error: s.error, revision: l.revision, lines: l.worksheet.length,
      conversions: (l.conversions ?? []).map((c) => ({ from: c.from, to: c.to, rate: c.rate, source: c.source, effectiveDate: c.effectiveDate, reviewedBy: c.reviewedBy })),
    };
  }, jobId);
}

async function openEstimate(page) {
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60_000 });
  return page.locator('section[aria-label="Project price books"]');
}

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    let section = await openEstimate(page);

    await importBook(page, section, fixtures.aud, { name: "QA AUD rates", currency: "AUD", reference: "Synthetic E-13 AUD" });
    await importBook(page, section, fixtures.usd, { name: "QA USD rates", currency: "USD", reference: "Synthetic E-13 USD" });
    await priceFirstRate(page, section, "QA AUD rates", "10");
    await priceFirstRate(page, section, "QA USD rates", "10");
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(500);

    // Reviewed conversion USD -> AUD at 1.5.
    const conv = section.locator('[aria-label="Currency conversion"]');
    await conv.scrollIntoViewIfNeeded();
    await conv.locator("label:has-text('Show totals in') select").selectOption("AUD");
    await conv.locator("label:has-text('From currency') select").selectOption("USD");
    await conv.getByLabel(/^Rate \(1/).fill("1.5");
    await conv.getByLabel("Rate source", { exact: true }).fill("Synthetic treasury sheet");
    await conv.getByLabel("Rate effective date", { exact: true }).fill("2026-12-01");
    await conv.getByLabel("Reviewed by", { exact: true }).fill("QA reviewer");
    await conv.getByRole("button", { name: "Save reviewed conversion" }).click();
    await page.waitForTimeout(1000);

    // Escalation 4% on rates dated on or before 2026-12-31.
    const esc = section.locator('[aria-label="Escalation"]');
    await esc.scrollIntoViewIfNeeded();
    await esc.getByLabel("Escalation name", { exact: true }).fill("Supplier increase");
    await esc.getByLabel("Escalation percent", { exact: true }).fill("4");
    await esc.getByLabel("Escalation rates dated on or before", { exact: true }).fill("2026-12-31");
    await esc.getByLabel("Escalation effective date", { exact: true }).fill("2027-01-01");
    await esc.getByLabel("Escalation source", { exact: true }).fill("Synthetic supplier notice");
    await esc.getByLabel("Escalation reviewed by", { exact: true }).fill("QA reviewer");
    await esc.getByRole("button", { name: "Save reviewed escalation" }).click();
    await page.waitForTimeout(1000);

    // Adjustments 10 / 5 / 12.
    const adj = section.locator('[aria-label="Discount, contingency and margin"]');
    await adj.scrollIntoViewIfNeeded();
    await adj.getByLabel("Discount percent", { exact: true }).fill("10");
    await adj.getByLabel("Contingency percent", { exact: true }).fill("5");
    await adj.getByLabel("Margin percent", { exact: true }).fill("12");
    await adj.getByLabel("Adjustment basis", { exact: true }).fill("Synthetic: trade discount, site risk, target margin");
    await adj.getByRole("button", { name: "Save adjustments" }).click();
    await page.waitForTimeout(1000);

    // Quote: review, approve and seal.
    await section.getByText("Prepare a draft quote PDF").click();
    await page.waitForTimeout(250);
    await section.getByLabel("Quote from", { exact: true }).fill("QA Fencing Co");
    await section.getByLabel("Quote customer", { exact: true }).fill("QA synthetic customer");
    await section.getByLabel("Quote reference", { exact: true }).fill("Q-E13-1");
    await section.getByLabel("Quote site address", { exact: true }).fill("Synthetic site, QA");
    await page.waitForTimeout(250);
    await section.getByRole("button", { name: "Review quote for issue" }).click();
    await page.waitForTimeout(700);
    const reviewBox = section.locator('[aria-label="Quote issue review"]');
    assert.match(clean(await reviewBox.innerText()), /Approve and seal/);
    // Without a target currency the two currencies stay separate.
    assert.match(clean(await reviewBox.innerText()), /Total AUD\s+1210\.81/);
    assert.match(clean(await reviewBox.innerText()), /Total USD\s+242\.17/);
    await reviewBox.getByLabel("Sealed total currency").selectOption("AUD");
    await page.waitForTimeout(300);
    const merged = clean(await reviewBox.innerText());
    assert.match(merged, /Total AUD\s+1574\.06/);
    assert.match(merged, /Tax 10% \(once, on the final net\)\s+\+143\.10/);
    assert.match(merged, /Subtotal USD 200\.00 converted at 1\.5\s+300\.00/);
    assert.match(merged, /Escalation USD 8\.00 converted at 1\.5\s+\+12\.00/);
    assert.doesNotMatch(merged, /including AUD 100\.00 tax/, "legacy per-currency lines are not shown once a composition applies");
    const mark = reviewBox.getByRole("button", { name: "Mark quote as issued" });
    assert.equal(await mark.isDisabled(), true, "cannot issue without an approver and exclusions");
    await reviewBox.getByLabel("Approved by", { exact: true }).fill("QA approver");
    await reviewBox.getByLabel("Approval basis", { exact: true }).fill("Reviewed against the supplier notice");
    assert.equal(await mark.isDisabled(), true, "still disabled without exclusions");
    await reviewBox.getByLabel("Quote exclusions").fill("Site clearing" + String.fromCharCode(10) + "Council fees");
    assert.equal(await mark.isDisabled(), false);
    await page.evaluate(() => document.querySelector('[aria-label="Quote issue review"] h3:last-of-type, [aria-label="Quote issue review"]')?.scrollIntoView({ block: "start" }));
    await shot(page, vp.name, "01-approve-and-seal.png", "approval form with the composed 1574.06 AUD total and its formula");
    await mark.click();
    await page.waitForTimeout(1200);
    const sealed = section.locator('[aria-label="Sealed approval"]');
    await sealed.waitFor();
    let text = clean(await sealed.innerText());
    assert.match(text, /Total AUD\s+1574\.06/);
    assert.match(text, /Approved by QA approver/);
    assert.match(text, /Exclusions: Site clearing; Council fees/);
    assert.match(text, /Order applied: escalation, then conversion, then discount, then contingency, then margin, then tax/);
    assert.match(text, /Seal verified/);
    const hash = (text.match(/[a-f0-9]{64}/) || [])[0];
    assert.ok(hash, "the content hash is shown");
    await sealed.scrollIntoViewIfNeeded();
    await shot(page, vp.name, "02-sealed-issued-quote.png", "issued quote showing approval, exclusions, composed total, hash and verified seal");

    // Reload: still verified with the same hash.
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(800);
    const sealed2 = section.locator('[aria-label="Sealed approval"]');
    await sealed2.waitFor();
    text = clean(await sealed2.innerText());
    assert.match(text, /Seal verified/);
    assert.ok(text.includes(hash), "same hash after reload");

    // Tamper one byte of a frozen set directly in storage: the seal must fail.
    await page.evaluate(async (id) => {
      const { priceBookKey } = await import("/src/studio/pricing/priceBooks.ts");
      const key = priceBookKey(id), lib = JSON.parse(localStorage.getItem(key));
      lib.issuedQuotes[0].seal.frozenSets.escalations[0].source = "Synthetic supplier notioe";
      localStorage.setItem(key, JSON.stringify(lib));
    }, jobId);
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    section = await openEstimate(page);
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(800);
    const tampered = section.locator('[aria-label="Sealed approval"]');
    await tampered.waitFor();
    assert.match(clean(await tampered.innerText()), /Seal check failed: The sealed content no longer matches its hash/);
    await page.evaluate(() => document.querySelector('[aria-label="Sealed approval"] [role="status"]')?.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(250);
    await shot(page, vp.name, "03-tampered-seal-fails.png", "one changed byte in the stored frozen set makes the seal check fail");

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, jobId, contentSha256: hash, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] separate 1210.81 AUD + 242.17 USD; sealed AUD 1574.06; hash " + hash.slice(0, 12) + "; reload verified; tamper detected; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("E-13 PASS: composed total, approval and seal, reload verification and tamper detection at both viewports; 6 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /e13-sealed-quote\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
