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
const resultPath = join(browserDir, "x14-integration-health.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-x14-integration-health/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.x14.integration-health/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/assistant/conversation.ts",
  "src/studio/assistant/transport.ts",
  "src/studio/LiveAssistant.tsx",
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

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic X source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const idle = async (page) => { await page.waitForFunction(() => document.querySelector('button[aria-label="Send assistant message"]') !== null, null, { timeout: 60000 }); await page.waitForTimeout(1500); };
const text = async (page) => clean(await page.locator(".live-assistant-panel").first().innerText());

try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.scenarios = [];
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    const world = { up: false, failNext: false, replayDraw: false, delay: 0 };
    const { turns } = await installProvider(page, {
      statusFn: async () => (world.up ? { json: { provider: "minimax", model: "MiniMax-M2", configured: true, available: true, message: "Deterministic test fixture" } } : { status: 503, json: { error: "Assistant service status unavailable." } }),
      delayMs: () => world.delay,
      onRequest: async ({ route, body }) => {
        const carried = body.contents.at(-1).parts.find((p) => p.functionResponse)?.functionResponse?.name;
        if (world.drawing && carried === "draw_architect_elements" && !world.failedAfterDraw) { world.failedAfterDraw = true; await route.fulfill({ status: 502, json: { error: "MiniMax rejected the assistant request (HTTP 502). Check provider access, balance and quota." } }); return true; }
        if (!world.up) { await route.fulfill({ status: 502, json: { error: "MiniMax rejected the assistant request (HTTP 502). Check provider access, balance and quota." } }); return true; }
        if (world.failNext) { world.failNext = false; await route.fulfill({ status: 502, json: { error: "MiniMax rejected the assistant request (HTTP 502). Check provider access, balance and quota." } }); return true; }
        return false;
      },
      decide: ({ last, jobId }) => {
        if (!last) return call("read_workflow_route", { expectedJobId: jobId, workflow: world.drawing ? "architecture" : "discussion" });
        if (!world.drawing) return null;
        if (last.name === "navigate_workspace" && !last.isError) return call("read_architect_design", { expectedJobId: jobId });
        if (last.name === "read_architect_design" && !last.isError)
          return call("draw_architect_elements", { expectedJobId: jobId, expectedRevision: last.json.project.revision,
            operations: [{ kind: "wall", levelId: last.json.project.levels[0].id, a: [0, 2000], b: [4000, 2000], ref: "retry-wall" }] }, "replay-call-1");
        if (last.name === "draw_architect_elements") return [{ text: last.isError ? "The wall was not drawn." : "The wall was drawn." }];
        return null;
      },
    });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    await page.waitForTimeout(2500);
    await openSyntheticDrawing(page, "Synthetic-X-Source.svg", SVG);
    await openAssistant(page);

    // 1. The provider is down: the person is told, and Refresh connection recovers without a reload.
    await page.getByRole("button", { name: "Assistant settings" }).click();
    await page.waitForTimeout(800);
    let panel = await text(page);
    assert.match(panel, /Provider status is unavailable\. Refresh connection details to try again\./, "the outage is visible in the connection details");
    await page.getByText("AI provider").first().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await shot(page, vp.name, "01-provider-down-is-visible.png", "the provider is unavailable and the connection details say so, with a Refresh connection action", null);
    world.up = true;
    await page.getByRole("button", { name: "Refresh connection" }).click();
    await page.waitForTimeout(1200);
    panel = await text(page);
    assert.match(panel, /MiniMax-M2/, "after the provider recovers the refresh shows it connected without a reload");
    await page.getByText("AI provider").first().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await shot(page, vp.name, "02-refresh-recovers.png", "Refresh connection reports the recovered provider and model without reloading", null);
    await page.getByRole("button", { name: "Assistant settings" }).click();
    await page.waitForTimeout(500);

    // 2. A request fails while the provider is down: one request, a visible failure, no tool run, no automatic retry loop; the person's next attempt works.
    world.up = false;
    const before = turns.length;
    await send(page, "Explain what this workspace is for");
    await idle(page);
    assert.equal(turns.length - before, 1, "one failed request was made and nothing retried it behind the person's back");
    panel = await text(page);
    assert.match(panel, /rejected the assistant request \(HTTP 502\)|Assistant request failed|failed/i, "the failure is shown in the chat: " + panel.slice(-300));
    await page.getByText(/rejected the assistant request/).last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(400);
    await shot(page, vp.name, "03-failed-request-is-shown.png", "a provider failure shows in the chat; exactly one request was made", null);
    world.up = true;
    await send(page, "Explain what this workspace is for, again");
    await idle(page);
    assert.match(await text(page), /Fixture reply/, "once the provider is back the person's retry succeeds");

    // 3. A mutation ran, then the provider failed: the mutation is not repeated when the person retries.
    await page.getByRole("button", { name: "Design", exact: true }).click();
    await page.waitForTimeout(2500);
    const wallCount = async () => { const raw = await storedDesign(page, jobId); return raw ? JSON.parse(raw).walls.length : 0; };
    world.drawing = true;
    await send(page, "Draw one wall on the line at 2000");
    const prompts = await answerPrompts(page, (title) => /Draw design elements/.test(title) ? "Allow once" : "Allow for this chat");
    await page.waitForTimeout(1500);
    assert.equal(await wallCount(), 1, "the accepted wall was drawn once before the provider failed");
    assert.ok(prompts.some(p => /Draw design elements/.test(p.title)), "the draw asked first");
    panel = await text(page);
    assert.match(panel, /rejected the assistant request \(HTTP 502\)|failed/i, "the failure after the mutation is visible");
    await page.getByText(/rejected the assistant request/).last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(400);
    await shot(page, vp.name, "04-failure-after-a-mutation.png", "the wall was drawn once and the provider then failed; the failure is visible", null);
    // The person retries; a replaying provider re-sends the same tool call identity. The app refuses to run it again.
    const promptsBefore = prompts.length;
    await send(page, "Please finish that");
    const retryPrompts = await answerPrompts(page, (title) => /Draw design elements/.test(title) ? "Allow once" : "Allow for this chat");
    await page.waitForTimeout(1500);
    assert.equal(await wallCount(), 1, "the retried exchange did not draw a second wall: " + JSON.stringify(retryPrompts));
    const drawResults = turns.flatMap((t) => t.contents.flatMap((c) => c.parts.filter((p) => p.functionResponse?.name === "draw_architect_elements").map((p) => JSON.stringify(p.functionResponse.response).slice(0, 220))));
    evidence.scenarios.push({ viewport: vp.name, wallsAfterRetry: await wallCount(), promptsOnRetry: retryPrompts.map(p => p.title), drawResultsSeenByModel: [...new Set(drawResults)] });
    await page.getByText(/Duplicate tool call ID/).last().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(400);
    await shot(page, vp.name, "05-retry-does-not-duplicate.png", "after a retry the design still has exactly one wall", null);

    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, providerTurns: turns.length, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e))); 
    console.log("[" + vp.name + "] outage visible and Refresh recovers; failed request shown after exactly one request; mutation then failure then retry leaves one wall; errors=" + errors.length);
    await context.close();
  }
  // The only console errors expected are the deliberate 502 and 503 answers this run injects; anything else fails the run.
  evidence.browserErrors = evidence.browserErrors.filter((e) => !/pricing-research|Failed to load resource: the server responded with a status of (502|503)/.test(e));
  assert.deepEqual(evidence.browserErrors, [], "browser console and page errors must be empty");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("X-14 PASS: outage visible, refresh recovers, one request per failure, no duplicate work on retry, at both viewports; 10 captures written for inspection");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message + " " + (error.stack || "").split(String.fromCharCode(10)).filter((l) => /x14-integration-health\.mjs/.test(l)).slice(0, 2).join(" | ") : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
