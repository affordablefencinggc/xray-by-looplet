import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../../..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8127/";
const outputRoot = join(scriptDir, "runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => {
  try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); }
  catch { return null; }
};

const evidence = {
  schema: "xray.wave182.pricing-p02-p07-p08-p09-p10/v1",
  rows: ["P-02", "P-07", "P-08", "P-09", "P-10"],
  baseUrl,
  host: hostname(),
  node: process.version,
  startedAt: new Date().toISOString(),
  commit: git(["rev-parse", "HEAD"]),
  branch: git(["branch", "--show-current"]),
  runs: [],
  browserErrors: [],
  result: "RUNNING",
};

async function capture(page, run, spec, file, caption) {
  const relPath = join(spec.name, file).replace(/\\/g, "/");
  const fullPath = join(outputRoot, relPath);
  mkdirSync(dirname(fullPath), { recursive: true });
  await page.waitForTimeout(200);
  const bytes = await page.screenshot({ path: fullPath, fullPage: false });
  assert.equal(bytes.readUInt32BE(16), spec.width);
  assert.equal(bytes.readUInt32BE(20), spec.height);
  run.screenshots.push({ file: `runs/${relPath}`, width: spec.width, height: spec.height, bytes: bytes.length, sha256: sha256(bytes), caption });
}

async function runViewport(spec, browser) {
  const run = { viewport: spec, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("pageerror", (err) => evidence.browserErrors.push(`${spec.name} pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error" && !/Failed to load resource/.test(msg.text())) {
      evidence.browserErrors.push(`${spec.name} console: ${msg.text()}`);
    }
  });

  let mode = "scoped-result";
  let lastPostBody = null;
  await page.route("**/api/pricing-research", async (route) => {
    const req = route.request();
    if (req.method() === "GET") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          provider: "Firecrawl",
          configured: true,
          available: true,
          message: "Operator-enabled with persistent credit allowance.",
        }),
      });
    }
    const body = JSON.parse(req.postData() || "{}");
    lastPostBody = body;
    const now = new Date().toISOString();
    if (mode === "scoped-result") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          result: {
            schema: "xray.pricing-research/v1",
            requestId: body.requestId,
            provider: "firecrawl",
            endpoint: "search",
            query: body.query,
            country: body.country,
            location: body.location,
            includeDomains: body.includeDomains,
            startedAt: now,
            finishedAt: now,
            nominalCreditEstimate: 2,
            creditsUsed: 2,
            candidates: [
              {
                title: "90x45 MGP10 Treated Pine 2.4m - AUD 14.90",
                url: "https://www.bunnings.com.au/90x45-mgp10-treated-pine-2-4m",
                description: "Synthetic in-scope supplier product page.",
              },
              {
                title: "Off-domain competitor link (must be hidden by P-02 filter)",
                url: "https://other-supplier.example.com/pine",
                description: "Outside selected supplier domain.",
              },
            ],
          },
        }),
      });
    }
    if (mode === "budget-exhausted") {
      return route.fulfill({
        status: 402,
        contentType: "application/json",
        body: JSON.stringify({
          failure: {
            schema: "xray.pricing-research/v1",
            requestId: body.requestId,
            code: "payment-required",
            message: "Operator credit allowance exhausted (0 remaining). No upstream search was dispatched.",
            retryable: false,
            startedAt: now,
            finishedAt: now,
          },
        }),
      });
    }
    if (mode === "stall-for-cancel") {
      // Hold open so the user clicks Cancel search while in flight (P-10)
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 8000));
      return route.abort("aborted").catch(() => {});
    }
  });

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
  await page.getByRole("button", { name: "Estimate", exact: true }).first().click();
  const panel = page.locator('section.pricing-research[aria-label="Supplier product research"]');
  await panel.waitFor({ timeout: 30000 });
  await panel.locator('[data-research-status="available"]').waitFor({ timeout: 15000 }).catch(async () => {
    await page.locator('section.pricing-research[data-research-status="available"]').waitFor({ timeout: 15000 });
  });

  const beforeStorage = await page.evaluate(() =>
    Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith("xray:price-books")).map((k) => [k, localStorage.getItem(k)]))
  );

  // 1. P-02 (Supplier & region scoping) + P-07/P-08 (Provenance & review-before-apply)
  await panel.locator('input[name="query"]').fill("90x45 MGP10 treated pine");
  await panel.locator('select[name="country"]').selectOption("AU");
  await panel.locator('input[name="location"]').fill("Gold Coast, QLD");
  await panel.locator('input[name="domain"]').fill("www.bunnings.com.au");
  await panel.getByRole("button", { name: "Search supplier products" }).click();

  const resultBox = panel.locator(".pricing-research-result");
  await resultBox.waitFor({ timeout: 15000 });
  assert.equal(lastPostBody.country, "AU");
  assert.equal(lastPostBody.location, "Gold Coast, QLD");
  assert.deepEqual(lastPostBody.includeDomains, ["www.bunnings.com.au"]);
  assert.equal(await resultBox.getAttribute("data-candidate-count"), "1");
  assert.equal(await resultBox.locator("[data-research-outside-supplier]").getAttribute("data-research-outside-supplier"), "1");
  const resultText = await resultBox.innerText();
  assert.match(resultText, /www\.bunnings\.com\.au/);
  assert.match(resultText, /Gold Coast, QLD/);
  assert.match(resultText, /No rate has changed/);
  assert.doesNotMatch(resultText, /other-supplier\.example\.com/);

  const afterStorage = await page.evaluate(() =>
    Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith("xray:price-books")).map((k) => [k, localStorage.getItem(k)]))
  );
  assert.deepEqual(afterStorage, beforeStorage, "P-08: unreviewed research must never mutate project price books");
  await resultBox.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "01-p02-p07-p08-scoped-provenance.png", "P-02/P-07/P-08: AU + Gold Coast + www.bunnings.com.au scoped, 1 off-domain link hidden, price books unchanged");
  run.checks.push({ id: "P-02-supplier-region-scoping", pass: true });
  run.checks.push({ id: "P-07-p08-provenance-and-review-boundary", pass: true });

  // 2. P-09 (Budget allowance refusal & non-retryable stop)
  mode = "budget-exhausted";
  await panel.locator('input[name="query"]').fill("Fence post 65x65x2.5");
  await panel.getByRole("button", { name: "Search supplier products" }).click();
  const failureBox = panel.locator('.pricing-research-failure[data-failure-code="payment-required"]');
  await failureBox.waitFor({ timeout: 15000 });
  const failText = await failureBox.innerText();
  assert.match(failText, /No provider credit/i);
  assert.match(failText, /Existing price books are unchanged/i);
  assert.equal(await panel.getByRole("button", { name: "Search supplier products" }).isDisabled(), true);
  await failureBox.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "02-p09-budget-refusal.png", "P-09: Budget exhausted (HTTP 402 payment-required) cleanly stops without retrying");
  run.checks.push({ id: "P-09-budget-cap-ui-refusal", pass: true });

  // 3. P-10 (Cancel / abort while response is in flight)
  mode = "stall-for-cancel";
  await panel.locator('input[name="query"]').fill("Concrete sleeper 200x75");
  await panel.getByRole("button", { name: "Search supplier products" }).click();
  const cancelBtn = panel.getByRole("button", { name: "Cancel search" });
  await cancelBtn.waitFor({ timeout: 10000 });
  await cancelBtn.click();
  const cancelledBox = panel.locator('.pricing-research-failure[data-failure-code="cancelled"]');
  await cancelledBox.waitFor({ timeout: 10000 });
  assert.match(await cancelledBox.innerText(), /Search cancelled\. Any late response is discarded/i);
  await cancelledBox.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" }));
  await capture(page, run, spec, "03-p10-cancel-in-flight.png", "P-10: Cancelling an in-flight search immediately aborts and discards late responses");
  run.checks.push({ id: "P-10-cancel-in-flight", pass: true });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(overflow <= 1, `${spec.name} horizontal overflow: ${overflow}px`);
  run.checks.push({ id: "no-horizontal-overflow", pass: true, overflowPx: overflow });

  await context.close();
}

mkdirSync(outputRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const spec of viewports) await runViewport(spec, browser);
  assert.deepEqual(evidence.browserErrors, [], `Browser errors: ${evidence.browserErrors.join(" | ")}`);
  evidence.result = "PASS";
} catch (err) {
  evidence.result = "FAIL";
  evidence.failure = String(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await browser.close();
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(scriptDir, "wave182-pricing-results.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(JSON.stringify({
    result: evidence.result,
    failure: evidence.failure,
    runs: evidence.runs.map((r) => ({ viewport: r.viewport.name, checks: r.checks.length, screenshots: r.screenshots.length })),
    browserErrors: evidence.browserErrors.length,
  }, null, 2));
}
