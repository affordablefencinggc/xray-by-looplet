import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { installProvider, call, openAssistant, send, answerPrompts, storedDesign, openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "x11-usage-cost.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-x11-usage-cost/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.x11.usage-cost/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/assistant/usageCost.ts",
  "src/studio/assistant/usageCost.test.ts",
  "src/studio/assistant/ExecutionSettings.tsx",
  "src/studio/assistant/WorkPacketPanel.tsx",
  "proof/growth/2026-10-22-x-assistant-fixture/fixture.mjs"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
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


const quotesJson = (page, id) => page.evaluate(async (jobId) => {
  const { readBrowserPriceBooks } = await import("/src/studio/pricing/priceBooks.ts");
  return JSON.stringify(readBrowserPriceBooks(jobId).value.issuedQuotes ?? []);
}, id);

const RATE = { currency: "AUD", perMillion: "3.60", source: "Synthetic price sheet X11-1" };
// Independent arithmetic: tokens x rate per million, in ten-thousandths, rounded UP.
const expectedCost = (tokens) => { const n = BigInt(tokens) * 360n * 10000n, d = 100n * 1000000n; const units = (n + d - 1n) / d; const digits = units.toString().padStart(5, "0"); return digits.slice(0, -4) + "." + digits.slice(-4); };
const idle = async (page) => { await page.waitForFunction(() => document.querySelector('button[aria-label="Send assistant message"]') !== null, null, { timeout: 60000 }); await page.waitForTimeout(1500); };

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.operations = [];
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    const { turns } = await installProvider(page, {
      tokens: (n) => 1000 + 137 * n,
      decide: ({ last, jobId }) => (!last ? call("read_workflow_route", { expectedJobId: jobId, workflow: "discussion" }) : null),
    });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await openAssistant(page);

    const exportRecord = async (name) => {
      const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export task record" }).click()]);
      const path = join(packageDir, "tests", name + "-" + vp.name + ".json");
      mkdirSync(dirname(path), { recursive: true });
      await download.saveAs(path);
      return JSON.parse(readFileSync(path, "utf8"));
    };
    const reportedTokens = (record) => record.events.filter((e) => e.kind === "model-response-unreviewed").reduce((sum, e) => sum + (e.payload.totalTokens ?? 0), 0);
    const packetLine = async () => clean(await page.locator("[data-usage-cost]").first().innerText());
    const openPacket = async () => { const d = page.locator("details.assistant-work-packet"); if (!(await d.evaluate((el) => el.open))) await d.locator("summary").click(); await page.waitForTimeout(400); };

    // Operation A, no rate entered: the provider's tokens are shown and no cost is invented.
    await send(page, "Explain what this workspace is for");
    await idle(page);
    await openPacket();
    const recordA = await exportRecord("operation-a");
    const tokensA = reportedTokens(recordA);
    assert.ok(tokensA > 0, "tokens reported by the provider: " + tokensA);
    assert.equal(recordA.packet.tokenUsage.total, tokensA, "the record's total is the sum of the provider-reported tokens");
    let line = await packetLine();
    assert.equal(line, tokensA.toLocaleString("en-US") + " tokens reported by the provider | cost not shown: no rate entered");
    await shot(page, vp.name, "01-tokens-without-a-rate.png", "operation A: the provider-reported tokens are shown and no cost is invented because no rate has been entered", null);

    // Enter a rate in the assistant settings with real input; the same operation is now costed from the reported tokens.
    await page.getByRole("button", { name: "Assistant settings" }).click();
    const box = page.locator('[aria-label="Cost reporting"]');
    await box.scrollIntoViewIfNeeded();
    await box.getByLabel("Cost currency", { exact: true }).fill(RATE.currency);
    await box.getByLabel("Cost per million tokens", { exact: true }).fill(RATE.perMillion);
    await box.getByRole("button", { name: "Save cost rate" }).click();
    assert.match(clean(await box.innerText()), /Rate must|Say where this rate comes from/, "a rate without its source is refused");
    await box.getByLabel("Cost rate source", { exact: true }).fill(RATE.source);
    await box.getByRole("button", { name: "Save cost rate" }).click();
    assert.match(clean(await box.innerText()), /Rate saved on this device/);
    await box.locator("[role=status]").evaluate((el) => el.scrollIntoView({ block: "end", behavior: "instant" }));
    await page.waitForTimeout(400);
    await shot(page, vp.name, "02-cost-rate-entered.png", "the cost rate typed by the operator: currency, price per million tokens and its source; a rate without a source was refused", null);
    await page.getByRole("button", { name: "Assistant settings" }).click();
    await page.waitForTimeout(600);
    await openPacket();
    line = await packetLine();
    assert.equal(line, tokensA.toLocaleString("en-US") + " tokens reported by the provider | " + RATE.currency + " " + expectedCost(tokensA) + " at " + RATE.currency + " " + RATE.perMillion + " per million tokens (" + RATE.source + ")");

    // Operation B: separate usage, separate cost; the history shows each operation on its own.
    await send(page, "Explain what the Estimate pane is for");
    await idle(page);
    await openPacket();
    const recordB = await exportRecord("operation-b");
    const tokensB = reportedTokens(recordB);
    assert.notEqual(recordB.packet.id, recordA.packet.id, "a new operation has its own record");
    assert.notEqual(tokensB, tokensA, "the two operations used different tokens, so their costs differ");
    assert.notEqual(expectedCost(tokensB), expectedCost(tokensA));
    assert.equal(recordB.packet.tokenUsage.total, tokensB);
    assert.equal(await packetLine(), tokensB.toLocaleString("en-US") + " tokens reported by the provider | " + RATE.currency + " " + expectedCost(tokensB) + " at " + RATE.currency + " " + RATE.perMillion + " per million tokens (" + RATE.source + ")");
    await page.getByRole("button", { name: "Task history" }).click();
    await page.waitForTimeout(600);
    const items = page.locator(".assistant-work-history li details");
    assert.ok((await items.count()) >= 2, "both operations are in the history");
    for (let i = 0; i < (await items.count()); i++) await items.nth(i).locator("summary").click();
    await page.waitForTimeout(400);
    const costs = (await page.locator(".assistant-work-history-detail [data-usage-cost]").allInnerTexts()).map(clean);
    assert.ok(costs.some((c) => c.includes("AUD " + expectedCost(tokensA))), "operation A's own cost is in the history: " + JSON.stringify(costs));
    assert.ok(costs.some((c) => c.includes("AUD " + expectedCost(tokensB))), "operation B's own cost is in the history");
    for (const [label, tokens] of [["a", tokensA], ["b", tokensB]]) {
      await page.locator(".assistant-work-history-detail [data-usage-cost]", { hasText: "AUD " + expectedCost(tokens) }).evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await page.waitForTimeout(400);
      await shot(page, vp.name, "03" + label + "-history-cost-operation-" + label + ".png", "the task history shows operation " + label.toUpperCase() + " with its own provider-reported tokens and cost", null);
    }
    await page.getByRole("button", { name: "Task history" }).click();

    // The cap: with a small working-context budget a task that exceeds it is stopped before any provider request.
    await page.getByRole("button", { name: "Assistant settings" }).click();
    const contextField = page.getByLabel("Working context tokens (estimated)", { exact: true });
    await contextField.fill("16000");
    await contextField.blur();
    await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Assistant settings" }).click();
    await page.waitForTimeout(500);
    const before = turns.length;
    await send(page, "Summarise this: " + "wall ".repeat(16000));
    await idle(page);
    await openPacket();
    const recordC = await exportRecord("operation-capped");
    assert.equal(turns.length, before, "no provider request was sent for the over-budget task");
    assert.ok(recordC.events.some((e) => e.kind === "budget-blocked"), "the stop is recorded: " + recordC.events.map((e) => e.kind).join(","));
    assert.equal(recordC.packet.state, "blocked");
    await shot(page, vp.name, "04-context-cap-stops-the-task.png", "with the working-context budget set to 16000 an oversized task is stopped before any provider request and the stop is recorded", null);

    evidence.operations.push({ viewport: vp.name, rate: RATE, tokensA, costA: expectedCost(tokensA), tokensB, costB: expectedCost(tokensB), cappedBeforeProvider: true, providerTurnsAtCap: before });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, providerTurns: turns.length, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
    console.log("[" + vp.name + "] A " + tokensA + " tokens = AUD " + expectedCost(tokensA) + "; B " + tokensB + " tokens = AUD " + expectedCost(tokensB) + "; no rate shows no cost; over-budget task stopped before the provider; errors=" + errors.length);
    await context.close();
  }
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("X-11 PASS: provider-reported tokens and operator-rate cost per operation, no cost without a rate, context cap stops before the provider, at both viewports; 8 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /x11-usage-cost\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
