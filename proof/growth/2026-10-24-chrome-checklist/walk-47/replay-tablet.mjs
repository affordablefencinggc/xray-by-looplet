import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const [, , baseUrl = "http://127.0.0.1:8121/"] = process.argv;
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../");
const outputDir = resolve(repoRoot, "proof/growth/2026-10-24-chrome-checklist/walk-47/scratch/tablet-replay");
const viewport = { name: "tablet-834x1112", width: 834, height: 1112 };
mkdirSync(outputDir, { recursive: true });

const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const asciiJson = (value) => JSON.stringify(value, null, 2).replace(/[^\x00-\x7f]/g, (char) => {
  const point = char.codePointAt(0);
  if (point <= 0xffff) return `\\u${point.toString(16).padStart(4, "0")}`;
  const adjusted = point - 0x10000;
  const high = 0xd800 + (adjusted >> 10);
  const low = 0xdc00 + (adjusted & 0x3ff);
  return `\\u${high.toString(16)}\\u${low.toString(16)}`;
});
const slug = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1, acceptDownloads: true });
await context.addInitScript(() => {
  Element.prototype.requestPointerLock = function () {
    return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError"));
  };
});
const page = await context.newPage();
page.setDefaultTimeout(45000);
const browserLog = { pageErrors: [], consoleErrors: [], httpFailures: [], failedRequests: [] };
page.on("pageerror", (error) => browserLog.pageErrors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") browserLog.consoleErrors.push({ text: message.text(), url: message.location().url ?? "" });
});
page.on("response", (response) => {
  if (response.status() >= 400) browserLog.httpFailures.push({ status: response.status(), url: response.url() });
});
page.on("requestfailed", (request) => browserLog.failedRequests.push({ url: request.url(), error: request.failure()?.errorText ?? "unknown" }));

const record = {
  schema: "xray.walk47.tablet-replay/v1",
  branch: git(["branch", "--show-current"]),
  servedCommit: git(["rev-parse", "HEAD"]),
  baseUrl,
  host: "local Windows workstation",
  node: process.version,
  viewport,
  headless: true,
  pointerLockGuardBeforeNavigation: false,
  steps: [],
  screenshots: [],
  browserLog,
};
let stepNumber = 0;
const totals = { clicks: 0, typedFields: 0, choices: 0, planClicks: 0 };

async function screenState() {
  return page.evaluate(() => {
    const visible = (element) => {
      const rect = element.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2 || rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth) return false;
      const style = getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden") return false;
      const x = Math.min(innerWidth - 1, Math.max(0, rect.left + rect.width / 2));
      const y = Math.min(innerHeight - 1, Math.max(0, rect.top + rect.height / 2));
      const atPoint = document.elementFromPoint(x, y);
      return !!atPoint && (atPoint === element || element.contains(atPoint) || atPoint.contains(element));
    };
    const name = (element) => (element.getAttribute("aria-label") || element.textContent || element.getAttribute("title") || "").replace(/\s+/g, " ").trim().slice(0, 80);
    const controls = [...document.querySelectorAll("button,[role=tab],a[href],select,input[type=file],summary")].filter(visible).map((element) => ({
      kind: element.tagName.toLowerCase(),
      name: name(element),
      disabled: !!element.disabled,
      selected: element.getAttribute("aria-pressed") === "true" || element.getAttribute("aria-selected") === "true" || !!element.getAttribute("aria-current"),
    }));
    return {
      url: location.href,
      controlsOnScreen: controls.length,
      controls,
      headings: [...document.querySelectorAll("h1,h2,h3,legend,.kicker")].filter(visible).map((element) => element.textContent.replace(/\s+/g, " ").trim().slice(0, 100)),
      messages: [...document.querySelectorAll("[role=alert],[role=status]")].filter(visible).map((element) => element.textContent.replace(/\s+/g, " ").trim().slice(0, 220)).filter(Boolean),
      pageOverflow: document.documentElement.scrollWidth > innerWidth || document.body.scrollWidth > innerWidth,
      pageWidth: { client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth },
    };
  });
}

async function step(name, action, counts = {}) {
  const started = Date.now();
  const amount = { clicks: counts.clicks ?? 0, typedFields: counts.typedFields ?? 0, choices: counts.choices ?? 0, planClicks: counts.planClicks ?? 0 };
  await action();
  await page.waitForFunction(() => document.querySelector('[data-hydration-status="ready"]') !== null);
  const state = await screenState();
  const id = String(++stepNumber).padStart(2, "0");
  const screenshot = join(outputDir, `${id}-${slug(name)}.png`);
  const bytes = await page.screenshot({ path: screenshot });
  const screenshotRecord = { file: relative(repoRoot, screenshot).replaceAll("\\", "/"), bytes: bytes.length, sha256: sha256(bytes), viewport: viewport.name };
  record.screenshots.push(screenshotRecord);
  record.steps.push({ id, name, counts: amount, elapsedMs: Date.now() - started, screen: state, screenshot: screenshotRecord.file });
  for (const key of Object.keys(totals)) totals[key] += amount[key];
}

try {
  record.pointerLockGuardBeforeNavigation = await page.evaluate(() => /Pointer lock is off in automated runs/.test(Element.prototype.requestPointerLock.toString()));
  assert.equal(record.pointerLockGuardBeforeNavigation, true, "Pointer-lock guard is active before first page navigation");
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
  await step("blank-project", async () => {}, {});

  await step("open-estimate", async () => {
    await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  }, { clicks: 1 });
  await step("expand-industry-worksheets", async () => {
    await page.locator("summary").filter({ hasText: "Industry worksheets" }).click();
  }, { clicks: 1 });
  await step("select-electrical-worksheet", async () => {
    const worksheet = page.getByLabel("Industry worksheet", { exact: true });
    const option = worksheet.locator("option").filter({ hasText: /^Electrical/ });
    const label = (await option.textContent()).trim();
    await worksheet.selectOption({ label });
  }, { choices: 1 });

  await step("add-first-circuit-row", async () => {
    await page.getByRole("button", { name: "Add circuit row", exact: true }).click();
  }, { clicks: 1 });
  await step("enter-first-circuit", async () => {
    await page.getByLabel("Circuit id new row", { exact: true }).fill("C1");
    await page.getByLabel("Board new row", { exact: true }).fill("MB-1");
    await page.getByLabel("Load kW new row", { exact: true }).fill("3.8");
    await page.getByLabel("Load source new row", { exact: true }).fill("SYNTHETIC circuit list, revision A");
  }, { typedFields: 4 });
  await step("scroll-to-way-and-phase", async () => {
    await page.mouse.move(420, 300);
    await page.mouse.wheel(620, 0);
  }, {});
  await step("save-first-circuit", async () => {
    const phase = page.getByLabel("Circuit phase new row", { exact: true });
    const labels = await phase.locator("option").allTextContents();
    await phase.selectOption({ label: labels.find((label) => label.trim() === "L1") });
    await page.getByLabel("Way number new row", { exact: true }).fill("1");
    await page.getByRole("button", { name: "Save circuit row", exact: true }).click();
  }, { typedFields: 1, choices: 1, clicks: 1 });

  await step("add-second-circuit-row", async () => {
    await page.getByRole("button", { name: "Add circuit row", exact: true }).click();
  }, { clicks: 1 });
  await step("scroll-to-circuit-identity", async () => {
    await page.mouse.move(420, 300);
    await page.mouse.wheel(-620, 0);
  }, {});
  await step("enter-second-circuit", async () => {
    await page.getByLabel("Circuit id new row", { exact: true }).fill("RG1");
    await page.getByLabel("Board new row", { exact: true }).fill("SB-2");
    await page.getByLabel("Load kW new row", { exact: true }).fill("13.2");
    await page.getByLabel("Load source new row", { exact: true }).fill("SYNTHETIC circuit list, revision A");
  }, { typedFields: 4 });
  await step("scroll-to-second-way-and-phase", async () => {
    await page.mouse.move(420, 300);
    await page.mouse.wheel(620, 0);
  }, {});
  await step("save-second-circuit", async () => {
    const phase = page.getByLabel("Circuit phase new row", { exact: true });
    const labels = await phase.locator("option").allTextContents();
    await phase.selectOption({ label: labels.find((label) => label.trim() === "3-phase") });
    await page.getByLabel("Way number new row", { exact: true }).fill("3");
    await page.getByRole("button", { name: "Save circuit row", exact: true }).click();
  }, { typedFields: 1, choices: 1, clicks: 1 });

  await step("set-c1-diversity", async () => {
    const row = page.getByRole("group", { name: "Circuit load 1" });
    await row.getByLabel("Diversity factor (0 to 1, optional)", { exact: true }).fill("0.5");
    await row.getByLabel("Diversity factor (0 to 1, optional) source reference", { exact: true }).fill("SYNTHETIC circuit diversity note, revision A");
  }, { typedFields: 2 });
  await step("set-rg1-diversity", async () => {
    const row = page.getByRole("group", { name: "Circuit load 2" });
    await row.getByLabel("Diversity factor (0 to 1, optional)", { exact: true }).fill("0.8");
    await row.getByLabel("Diversity factor (0 to 1, optional) source reference", { exact: true }).fill("SYNTHETIC circuit diversity note, revision A");
  }, { typedFields: 2 });

  await step("add-main-board", async () => {
    await page.getByRole("button", { name: "Add board", exact: true }).click();
  }, { clicks: 1 });
  await step("enter-main-board", async () => {
    const board = page.getByRole("group", { name: "Board 1" });
    await board.getByLabel("Board", { exact: true }).fill("MB-1");
    await board.getByLabel("Total ways", { exact: true }).fill("12");
    await board.getByLabel("Source reference for the number of ways", { exact: true }).fill("SYNTHETIC board schedule, revision A");
  }, { typedFields: 3 });
  await step("feed-main-board-from-supply", async () => {
    const board = page.getByRole("group", { name: "Board 1" });
    const source = board.locator("select").first();
    const options = await source.locator("option").allTextContents();
    await source.selectOption({ label: options.find((option) => option.trim() === "supply") });
  }, { choices: 1 });
  await step("add-sub-board", async () => {
    await page.getByRole("button", { name: "Add board", exact: true }).click();
  }, { clicks: 1 });
  await step("enter-sub-board", async () => {
    const board = page.getByRole("group", { name: "Board 2" });
    await board.getByLabel("Board", { exact: true }).fill("SB-2");
    await board.getByLabel("Total ways", { exact: true }).fill("6");
    await board.getByLabel("Source reference for the number of ways", { exact: true }).fill("SYNTHETIC board schedule, revision A");
  }, { typedFields: 3 });
  await step("select-sub-board-feed-source", async () => {
    const board = page.getByRole("group", { name: "Board 2" });
    const source = board.locator("select").first();
    const options = await source.locator("option").allTextContents();
    await source.selectOption({ label: options.find((option) => option.trim() === "board") });
    const parent = board.locator("select").nth(1);
    const parents = await parent.locator("option").allTextContents();
    await parent.selectOption({ label: parents.find((option) => option.trim() === "MB-1") });
  }, { choices: 2 });
  await step("enter-sourced-submain", async () => {
    const board = page.getByRole("group", { name: "Board 2" });
    await board.getByLabel("Feed diversity factor (0 to 1, optional)", { exact: true }).fill("0.5");
    await board.getByLabel("Feed diversity factor (0 to 1, optional) source reference", { exact: true }).fill("SYNTHETIC feeder diversity note, revision A");
    await board.getByLabel("Incoming submain drop (V, optional)", { exact: true }).fill("1.25");
    await board.getByLabel("Incoming submain drop (V, optional) source reference", { exact: true }).fill("SYNTHETIC submain calculation, revision A");
  }, { typedFields: 4 });

  await step("set-voltage-run-source-and-circuit", async () => {
    const run = page.getByRole("group", { name: "Run 1" });
    await run.getByLabel("Source for the figures on this run", { exact: true }).fill("SYNTHETIC voltage-drop inputs, revision A");
    await run.getByLabel("Circuit", { exact: true }).fill("RG1");
    await run.getByLabel("Power factor (typed, 0 to 1)", { exact: true }).fill("0.9");
    await run.getByLabel("Power factor (typed, 0 to 1) source reference", { exact: true }).fill("SYNTHETIC power-factor assumption, revision A");
    await run.getByLabel("Supply nominal voltage (V)", { exact: true }).fill("400");
    await run.getByLabel("Supply nominal voltage (V) source reference", { exact: true }).fill("SYNTHETIC voltage-drop inputs, revision A");
  }, { typedFields: 6 });
  await step("use-schedule-current", async () => {
    const run = page.getByRole("group", { name: "Run 1" });
    const estimate = (await run.locator("[data-electrical-current-estimate]").innerText()).replace(/\s+/g, " ").trim();
    assert.match(estimate, /Calculated starting value: 21\.17 A/);
    assert.match(estimate, /calculated, not measured/i);
    await page.getByRole("button", { name: "Use calculated starting current", exact: true }).click();
    const copied = await run.getByLabel("Load current (A)", { exact: true }).inputValue();
    assert.equal(copied, "21.17");
  }, { clicks: 1 });
  await step("edit-current-and-finish-run", async () => {
    const run = page.getByRole("group", { name: "Run 1" });
    await run.getByLabel("Load current (A)", { exact: true }).fill("10.4");
    await run.getByLabel("Load current (A) source reference", { exact: true }).fill("SYNTHETIC hand-checked current, revision A");
    await run.getByLabel("Route length (m)", { exact: true }).fill("32");
    await run.getByLabel("Cable drop (mV per amp per metre)", { exact: true }).fill("5");
    await run.getByLabel("Allowed drop (% of nominal)", { exact: true }).fill("5");
  }, { typedFields: 5 });
  await step("calculate-electrical-draft", async () => {
    const button = page.getByRole("button", { name: "Calculate electrical draft", exact: true });
    await button.scrollIntoViewIfNeeded();
    await button.click();
    const result = page.locator('[data-electrical-result="true"]');
    await result.waitFor();
    const text = (await result.innerText()).replace(/\s+/g, " ").trim();
    assert.match(text, /Connected load including fed boards 17 kW/);
    assert.match(text, /Demand 8\.5 kW/);
    assert.match(text, /1\.664 V \+ 1\.25 V = 2\.914 V/);
    assert.match(text, /0\.7285%/);
    const estimate = await page.getByRole("group", { name: "Run 1" }).locator('[data-electrical-current-estimate]').innerText();
    assert.match(estimate, /21\.17 A/);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.body.scrollWidth > innerWidth);
    assert.equal(overflow, false, "No horizontal page overflow at 834x1112");
    record.finalResult = { text, estimate: estimate.replace(/\s+/g, " ").trim(), pageOverflow: overflow };
  }, { clicks: 1 });
  await step("show-load-schedule-result", async () => {
    await page.locator('[data-electrical-result="true"]').scrollIntoViewIfNeeded();
  }, {});

  const storage = await context.storageState({ indexedDB: true });
  await step("reload-persisted-worksheet", async () => {
    await page.reload({ waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    assert.equal(await page.getByLabel("Industry worksheet", { exact: true }).inputValue(), "electrical");
    assert.equal(await page.getByLabel("Circuit id C1", { exact: true }).inputValue(), "C1");
    assert.equal(await page.getByLabel("Circuit id RG1", { exact: true }).inputValue(), "RG1");
    assert.equal(await page.getByLabel("Load current (A)", { exact: true }).inputValue(), "10.4");
  }, {});
  record.storageOrigins = storage.origins.length;
  record.totals = totals;
  record.finish = { guardStillActive: await page.evaluate(() => /Pointer lock is off in automated runs/.test(Element.prototype.requestPointerLock.toString())), pageOverflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.body.scrollWidth > innerWidth) };
  assert.equal(record.finish.guardStillActive, true);
  record.result = "PASS";
} catch (error) {
  record.result = "FAIL";
  record.error = error?.stack ?? String(error);
} finally {
  writeFileSync(join(outputDir, "replay-tablet.json"), asciiJson(record) + "\n");
  await browser.close();
}

if (record.result !== "PASS") process.exitCode = 1;
console.log(asciiJson({ result: record.result, steps: record.steps.length, totals, finalResult: record.finalResult, browserLog, error: record.error ?? null }));
