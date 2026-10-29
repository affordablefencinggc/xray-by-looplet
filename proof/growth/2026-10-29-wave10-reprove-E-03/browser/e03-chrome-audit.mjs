// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-chrome-audit-E-03/browser/e03-chrome-audit.mjs. Outputs go to this package. Nothing else changed.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "e03-price-book-revisions.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const codeCommit = process.argv[3] ?? git(["rev-parse", "HEAD"]);
const sourcePaths = [
  "src/studio/pricing/priceBookRevision.test.ts",
  "scripts/src-test-files.json",
];
const fixturePaths = {
  revisionOne: "proof/growth/2026-10-21-e03-price-book-revisions/fixtures/e03-r1.csv",
  revisionTwo: "proof/growth/2026-10-21-e03-price-book-revisions/fixtures/e03-r2.csv",
};
const testPath = "src/studio/pricing/priceBookRevision.test.ts";
const sourceChanges = git(["status", "--porcelain", "--", ...sourcePaths]) ?? "";
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const bookName = "QA supplier rates";
const quoteReference = "Q-E03-R1";
const evidence = {
  schema: "xray.e03.price-book-revisions/v1",
  baseUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    codeCommit,
    subject: git(["log", "-1", "--format=%s"]),
    changes: sourceChanges,
  },
  fixtures: {
    revisionOne: describeFixture(fixturePaths.revisionOne),
    revisionTwo: describeFixture(fixturePaths.revisionTwo),
  },
  test: describeFile(testPath),
  viewports,
  runs: [],
  screenshots: [],
  browserErrors: [],
  result: "RUNNING",
};
let browser = null;

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function git(args) {
  try {
    return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim();
  } catch {
    return null;
  }
}

function describeFile(path) {
  const bytes = readFileSync(join(repoRoot, path));
  return { path, bytes: bytes.length, sha256: sha256(bytes) };
}

function describeFixture(path) {
  return describeFile(path);
}

function pngDimensions(bytes) {
  if (bytes.length < 24 || bytes[0] !== 0x89 || bytes.toString("ascii", 1, 4) !== "PNG") {
    throw new Error("screenshot is not a PNG");
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

function cleanText(text) {
  return String(text ?? "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00b7/g, "|")
    .replace(/\u00d7/g, "x")
    .replace(/\u2192/g, "->")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
}

async function screenshot(page, runName, file, kind) {
  const relative = "runs/" + runName + "/" + file;
  const path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const buffer = await page.screenshot({ path, fullPage: false });
  const bytes = buffer ?? readFileSync(path);
  const dimensions = pngDimensions(bytes);
  const viewport = page.viewportSize();
  assert.equal(dimensions.width, viewport.width, `${relative}: screenshot width must match the viewport`);
  assert.equal(dimensions.height, viewport.height, `${relative}: screenshot height must match the viewport`);
  const record = {
    kind,
    file: relative,
    viewport,
    bytes: bytes.length,
    sha256: sha256(bytes),
    width: dimensions.width,
    height: dimensions.height,
  };
  evidence.screenshots.push(record);
  return record;
}

async function importRevision(page, section, file, { target, name, reference, date }) {
  await section.getByRole("button", { name: "Import price sheet" }).click();
  await section.locator('input[aria-label="Supplier price file"]').setInputFiles(join(repoRoot, file));
  await page.waitForTimeout(600);
  if (target) {
    const saveAs = section.locator("label:has-text('Save as') select");
    await saveAs.selectOption({ label: target });
    await page.waitForTimeout(200);
  }
  if (name) await section.getByLabel("Price book name", { exact: true }).fill(name);
  await section.getByLabel("Supplier", { exact: true }).fill("QA synthetic supplier");
  await section.locator("label:has-text('Tax basis') select").selectOption("exclusive");
  await page.waitForTimeout(200);
  await section.getByLabel("Tax percent (optional)", { exact: true }).fill("10");
  await section.getByLabel("Effective date", { exact: true }).fill(date);
  await section.getByLabel("Source reference", { exact: true }).fill(reference);
  await section.getByRole("button", { name: "Review import" }).click();
  await page.waitForTimeout(500);
  const review = cleanText(
    await section.locator(".price-review", { hasText: "Review before saving" }).innerText(),
  );
  await section.getByRole("button", { name: "Save reviewed price book" }).click();
  await page.waitForTimeout(900);
  return review;
}

async function readStoredLibrary(page, jobId) {
  return page.evaluate(async (projectId) => {
    const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
    const session = readBrowserPriceBooks(projectId);
    const library = session.value;
    const quote = library.issuedQuotes?.[0] ?? null;
    const line = library.worksheet[0] ?? null;
    return {
      blocked: session.blocked,
      error: session.error,
      revision: library.revision,
      books: library.books.map((book) => ({
        name: book.name,
        revisions: book.revisions.map((revision) => ({
          revision: revision.revision,
          effectiveDate: revision.metadata.effectiveDate,
          sourceReference: revision.metadata.sourceReference,
          fileName: revision.source.fileName,
          sha256: revision.source.sha256,
          rates: revision.rows.map((row) => ({ sourceLine: row.sourceLine, rate: row.rate })),
        })),
      })),
      worksheet: line
        ? [{ bookRevision: line.bookRevision, sourceLine: line.sourceLine, quantity: line.quantity }]
        : [],
      issuedQuote: quote
        ? {
            reference: quote.reference,
            issueId: quote.issue.id,
            issuedAt: quote.issue.issuedAt,
            lines: quote.lines.map((entry) => ({ description: entry.description, rate: entry.rate, amount: entry.amount })),
            totals: quote.totals,
            pricingBasis: quote.pricingBasis,
          }
        : null,
    };
  }, jobId);
}

try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  evidence.browser = { channel: "chrome", headless: true, version: browser.version() };

  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const runErrors = [];
    page.on("pageerror", (error) => runErrors.push("pageerror: " + error.message));
    page.on("console", (message) => {
      if (message.type() === "error") runErrors.push("console: " + message.text());
    });

    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    const jobId = await page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      return useStudio.getState().job.id;
    });
    await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
    await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60_000 });
    const section = page.locator('section[aria-label="Project price books"]');

    // 1. Supplier revision 1 as a named price book.
    const reviewOne = await importRevision(page, section, fixturePaths.revisionOne, {
      name: bookName,
      reference: "Synthetic E-03 fixture revision 1",
      date: "2026-10-21",
    });
    assert.match(reviewOne, /Create QA supplier rates \| 2 rates/);
    assert.match(reviewOne, /QA synthetic supplier \| AUD \| tax excluded \(10%\)/);
    const libraryOne = cleanText(await section.innerText());
    assert.match(libraryOne, /Price book revision saved/);
    assert.match(libraryOne, /Library \(1\)/);

    // 2. Apply the revision 1 rate to a worksheet line.
    await section.getByText("Browse 2 rates and source details").click();
    await page.waitForTimeout(250);
    await section.getByRole("button", { name: "Use rate" }).first().click();
    await page.waitForTimeout(500);
    const rateReview = cleanText(
      await section.locator(".price-review", { hasText: "Review priced line" }).innerText(),
    );
    assert.match(rateReview, /18\.50 AUD \/ ea/);
    assert.match(rateReview, /QA supplier rates revision 1/);
    await section.getByLabel("Quantity (ea)", { exact: true }).fill("3");
    await page.waitForTimeout(350);
    const amountReview = cleanText(
      await section.locator(".price-review", { hasText: "Line amount:" }).innerText(),
    );
    assert.match(amountReview, /Line amount: AUD 55\.50/);
    await section.getByRole("button", { name: "Add reviewed priced line" }).click();
    await page.waitForTimeout(900);
    const worksheetOne = cleanText(await section.innerText());
    assert.match(worksheetOne, /Priced worksheet \(1\)/);
    assert.match(worksheetOne, /3 ea x 18\.50 = AUD 55\.50/);
    assert.match(worksheetOne, /QA supplier rates \| revision 1 \| source line 2/);

    // 3. Issue the estimate against revision 1.
    await section.getByText("Prepare a draft quote PDF").click();
    await page.waitForTimeout(250);
    await section.getByLabel("Quote from", { exact: true }).fill("X-Ray QA synthetic");
    await section.getByLabel("Quote customer", { exact: true }).fill("QA synthetic customer");
    await section.getByLabel("Quote reference", { exact: true }).fill(quoteReference);
    await section.getByLabel("Quote site address", { exact: true }).fill("Synthetic site, QA");
    await page.waitForTimeout(250);
    await section.getByRole("button", { name: "Review quote for issue" }).click();
    await page.waitForTimeout(600);
    const quoteReview = cleanText(await section.innerText());
    assert.match(quoteReview, /Review Q-E03-R1/);
    assert.match(quoteReview, /Price library revision \d+\. QA supplier rates revision 1/);
    assert.match(quoteReview, /3 ea\t18\.50\tAUD 55\.50/);
    assert.match(quoteReview, /Total AUD\s+61\.05/);
    await section.getByLabel("Approved by", { exact: true }).fill("QA synthetic reviewer");
    await section.getByLabel("Revision label", { exact: true }).fill("R1");
    await section.getByLabel("Quote exclusions", { exact: true }).fill("None");
    await section.getByRole("button", { name: "Mark quote as issued" }).click();
    await page.waitForTimeout(1000);
    const issuedText = cleanText(await section.innerText());
    assert.match(issuedText, /marked as issued/);
    assert.match(issuedText, /Issued quotes \(1\)/);
    assert.match(issuedText, /Issued Q-E03-R1/);
    assert.match(issuedText, /Frozen on issue\./);

    // 4. Supplier revision 2 appended to the same book.
    const reviewTwo = await importRevision(page, section, fixturePaths.revisionTwo, {
      target: "New revision of " + bookName,
      reference: "Synthetic E-03 fixture revision 2",
      date: "2026-10-22",
    });
    assert.match(reviewTwo, /Append revision to QA supplier rates \| 2 rates/);
    const libraryTwo = cleanText(await section.innerText());
    assert.match(libraryTwo, /Library \(1\)/);
    const revisionOptions = await section
      .locator("label:has-text('Price book revision') select")
      .first()
      .locator("option")
      .allTextContents();
    assert.deepEqual(
      revisionOptions.map((option) => cleanText(option)),
      ["Revision 2 | 2026-10-22", "Revision 1 | 2026-10-21"],
    );

    // 5. The applied line and the issued estimate still use revision 1.
    await section.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(600);
    const worksheetTwo = cleanText(await section.innerText());
    assert.match(worksheetTwo, /3 ea x 18\.50 = AUD 55\.50/);
    assert.match(worksheetTwo, /QA supplier rates \| revision 1 \| source line 2/);
    assert.match(worksheetTwo, /Newer pricing is available\. This applied line retains its original rate\./);
    assert.match(worksheetTwo, /Issued quotes \(1\)/);
    assert.match(worksheetTwo, /QA supplier rates revision 1/);
    assert.match(worksheetTwo, /3 ea\t18\.50\tAUD 55\.50/);
    assert.match(worksheetTwo, /Total AUD\s+61\.05/);

    // 6. Reload and confirm the saved state reproduces.
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
    await page.waitForSelector('section[aria-label="Project price books"]', { timeout: 60_000 });
    const reloaded = page.locator('section[aria-label="Project price books"]');
    await reloaded.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(800);
    const afterReload = cleanText(await reloaded.innerText());
    assert.match(afterReload, /3 ea x 18\.50 = AUD 55\.50/);
    assert.match(afterReload, /QA supplier rates \| revision 1 \| source line 2/);
    assert.match(afterReload, /Newer pricing is available\. This applied line retains its original rate\./);
    assert.match(afterReload, /Issued quotes \(1\)/);
    assert.match(afterReload, /Issued Q-E03-R1/);
    assert.match(afterReload, /QA supplier rates revision 1/);
    assert.match(afterReload, /3 ea\t18\.50\tAUD 55\.50/);
    assert.match(afterReload, /Total AUD\s+61\.05/);
    const stored = await readStoredLibrary(page, jobId);
    assert.equal(stored.blocked, false);
    assert.equal(stored.error, null);
    assert.equal(stored.books.length, 1);
    assert.equal(stored.books[0].revisions.length, 2);
    assert.equal(stored.books[0].revisions[0].rates[0].rate, 18.5);
    assert.equal(stored.books[0].revisions[1].rates[0].rate, 24);
    assert.equal(stored.worksheet[0].bookRevision, 1);
    assert.equal(stored.issuedQuote.reference, quoteReference);
    assert.equal(stored.issuedQuote.lines[0].rate, "18.50");
    assert.equal(stored.issuedQuote.lines[0].amount, "55.50");
    assert.equal(stored.issuedQuote.totals[0].totalWithTax, "61.05");
    assert.equal(stored.issuedQuote.pricingBasis.books[0].revision, 1);
    assert.equal(stored.issuedQuote.pricingBasis.books[0].sha256, evidence.fixtures.revisionOne.sha256);

    // 7. Inspected captures.
    await reloaded.getByRole("button", { name: /^Library/ }).click();
    await page.waitForTimeout(500);
    const revisionSelect = reloaded.locator("label:has-text('Price book revision') select").first();
    await revisionSelect.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const libraryShot = await screenshot(
      page,
      viewport.name,
      "01-library-revisions.png",
      "named price book with two supplier revisions",
    );
    await reloaded.getByRole("button", { name: /Priced worksheet/ }).click();
    await page.waitForTimeout(600);
    const outdatedNotice = reloaded.getByText("Newer pricing is available");
    await outdatedNotice.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const lineShot = await screenshot(
      page,
      viewport.name,
      "02-worksheet-line.png",
      "priced line still on revision 1 with the newer revision reported",
    );
    const issuedBlock = reloaded.locator('details[aria-label="Issued quotes"]');
    await issuedBlock.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const quoteShot = await screenshot(
      page,
      viewport.name,
      "03-issued-quote.png",
      "issued estimate frozen against price book revision 1",
    );

    const run = {
      name: viewport.name,
      viewport: { width: viewport.width, height: viewport.height },
      jobId,
      reviewOne,
      reviewTwo,
      revisionOptions: revisionOptions.map((option) => cleanText(option)),
      stored,
      screenshots: [libraryShot.file, lineShot.file, quoteShot.file],
      browserErrors: runErrors.map(cleanText),
    };
    evidence.runs.push(run);
    evidence.browserErrors.push(...runErrors.map((error) => `${viewport.name}: ${cleanText(error)}`));
    console.log(
      `[${viewport.name}] project ${jobId}; revisions=${stored.books[0].revisions.length}; ` +
        `issued=${stored.issuedQuote.reference} basis revision ${stored.issuedQuote.pricingBasis.books[0].revision}; ` +
        `line revision ${stored.worksheet[0].bookRevision}; rate ${stored.issuedQuote.lines[0].rate}; ` +
        `total ${stored.issuedQuote.totals[0].totalWithTax}; errors=${runErrors.length}; 3 screenshots`,
    );
    await context.close();
  }

  assert.equal(evidence.runs.length, 2, "both viewports must run");
  assert.equal(evidence.screenshots.length, 6, "both viewports must capture three screenshots");
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.log(
    "E-03 PASS: an old estimate reproduced against its original price book revision after a newer revision and a reload; 6 captures written for inspection",
  );
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = cleanText(error instanceof Error ? error.message : String(error));
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
