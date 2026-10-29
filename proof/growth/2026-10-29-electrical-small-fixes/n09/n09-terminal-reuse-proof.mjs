import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../../..");
const expectRed = process.argv.includes("--expect-red");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8112/";
const outputArg = process.argv.findIndex((arg) => arg === "--output");
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(baseUrl)) throw Error("Use a loopback URL ending in /.");
if (outputArg < 0 || !process.argv[outputArg + 1]) throw Error("Pass --output <directory>.");
const output = resolve(process.argv[outputArg + 1]);
const mvaPath = "C:/Users/danie/.codex/skills/multi-view-audit/inject.js";
const mvaSource = readFileSync(mvaPath, "utf8");
const mvaSha256 = createHash("sha256").update(mvaSource).digest("hex");
const sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();
const sourceTreeClean = execFileSync("git", ["status", "--porcelain=v1", "--untracked-files=all"], { cwd: repo, encoding: "utf8" }).trim().length === 0;
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sourcePrefix = "Synthetic N-09 QA table, revision A";
const expectedFindingPrefix = "Device PLC-SYN-1 terminal TB-SYN-1 is mapped more than once";
const evidence = {
  schemaVersion: 1,
  host: hostname(),
  startedAt: new Date().toISOString(),
  baseUrl,
  sourceCommit,
  sourceTreeClean,
  expectedRed: expectRed,
  redMutation: null,
  mvaInjectionSha256: mvaSha256,
  viewports: [],
  expectedFailures: [],
  browserErrors: [],
};
const browser = await chromium.launch({ headless: true });

function captureFailure(run, name, actual, expected) {
  run.checks.push({ name, pass: false, actual, expected });
  evidence.expectedFailures.push({ name: `${run.name}: ${name}`, actual, expected });
}

async function capture(page, run, name) {
  const path = join(output, run.name, name);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false, animations: "disabled" });
  run.screenshots.push({
    path: relative(output, path).replaceAll("\\", "/"),
    bytes: bytes.byteLength,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  });
}

async function openElectrical(page) {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60_000 });
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) await workbench.locator(":scope > summary").click();
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = page.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
}

async function addMultiView(page, run) {
  await page.evaluate((source) => { (0, eval)(source); }, mvaSource);
  await page.evaluate(() => window.__mva.tablet());
  const auditFrame = await page.waitForFunction(() => {
    const frame = document.querySelector("#__multi_view_audit iframe");
    try {
      const doc = frame?.contentDocument;
      if (!doc || doc.readyState !== "complete" || !doc.body) return null;
      const text = doc.body.innerText ?? "";
      if (!doc.querySelector('[data-hydration-status="ready"]') && !text.includes("Read-Only Mode")) return null;
      return { loaded: true, text: text.slice(0, 500), readOnlyGuardVisible: text.includes("Read-Only Mode") };
    } catch { return null; }
  }, undefined, { timeout: 60_000 });
  run.multiViewAudit = auditFrame.jsonValue ? await auditFrame.jsonValue() : null;
  if (!run.multiViewAudit?.loaded) throw new Error("Multi-view audit tablet frame did not load.");
  await capture(page, run, "01-desktop-with-tablet-frame.png");
  await page.evaluate(() => window.__mva.close());
}

async function runViewport(spec) {
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("console", (message) => { if (message.type() === "error") evidence.browserErrors.push(`${spec.name}: console: ${message.text()}`); });
  page.on("pageerror", (error) => evidence.browserErrors.push(`${spec.name}: page: ${error.message}`));
  const run = { ...spec, checks: [], screenshots: [] };
  evidence.viewports.push(run);
  try {
    const form = await openElectrical(page);
    if (spec.width === 1280) await addMultiView(page, run);

    const controls = form.locator("[data-electrical-controls-io]");
    await controls.scrollIntoViewIfNeeded();
    const addRow = controls.getByRole("button", { name: "Add controls I/O mapping", exact: true });
    await addRow.click();
    await addRow.click();
    const mappings = [
      { tag: "AI-101", device: "PLC-SYN-1", terminal: "TB-SYN-1", channel: "AI-SYN-01", source: `${sourcePrefix}, row 2` },
      { tag: "AI-102", device: "PLC-SYN-1", terminal: "TB-SYN-1", channel: "AI-SYN-02", source: `${sourcePrefix}, row 3` },
    ];
    for (const [index, mapping] of mappings.entries()) {
      for (const [field, value] of Object.entries(mapping)) {
        await controls.locator(`input[id$="-cio-${index}-${field}"]`).fill(value);
      }
    }

    const note = (await controls.locator(":scope > .industry-note").first().innerText()).trim();
    const inputLayout = await controls.evaluate((element) => ({
      rowCount: element.querySelectorAll("[data-electrical-controls-io-row]").length,
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
      note: element.querySelector(":scope > .industry-note")?.innerText ?? "",
    }));
    run.inputLayout = inputLayout;
    run.checks.push({
      name: "two distinct sourced mappings share only the device/terminal pair",
      pass: inputLayout.rowCount === 2 && inputLayout.documentWidth <= inputLayout.viewportWidth,
      actual: inputLayout,
      expected: { rowCount: 2, documentWidthAtMost: spec.width },
    });
    if (inputLayout.rowCount !== 2 || inputLayout.documentWidth > inputLayout.viewportWidth) {
      captureFailure(run, "controls inputs fit without page overflow", inputLayout, "two mapping rows and document width at most the viewport");
    }
    await capture(page, run, spec.width === 1280 ? "02-controls-io-inputs.png" : "01-controls-io-inputs.png");

    await form.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
    const result = page.locator('[data-electrical-section="controls-io"]');
    await result.waitFor();
    const resultRows = await result.locator("tbody tr").evaluateAll((rows) => rows.map((row) => [...row.querySelectorAll("td")].map((cell) => cell.innerText.trim())));
    const issueText = await result.locator("ul li").allTextContents();
    const resultStatus = (await result.innerText()).includes("Status: draft, unverified.");
    const rowsPreserved = resultRows.length === 2
      && resultRows[0].join("|") === `AI-101|PLC-SYN-1|TB-SYN-1|AI-SYN-01|${sourcePrefix}, row 2`
      && resultRows[1].join("|") === `AI-102|PLC-SYN-1|TB-SYN-1|AI-SYN-02|${sourcePrefix}, row 3`;
    run.result = { resultRows, issueText, statusDraftUnverified: resultStatus };
    run.checks.push({ name: "both supplied mappings and their sources remain visible", pass: rowsPreserved, actual: resultRows });
    if (!rowsPreserved) captureFailure(run, "both supplied mappings and their sources remain visible", resultRows, "both entered mappings and source references appear unchanged");
    run.checks.push({ name: "result remains explicitly draft and unverified", pass: resultStatus, actual: resultStatus });
    if (!resultStatus) captureFailure(run, "result remains explicitly draft and unverified", resultStatus, true);

    const finding = issueText.find((line) => line.startsWith(expectedFindingPrefix));
    const findingPresent = typeof finding === "string"
      && finding.includes("AI-101, AI-102")
      && finding.includes("AI-SYN-01, AI-SYN-02")
      && finding.includes(`${sourcePrefix}, row 2; ${sourcePrefix}, row 3`)
      && finding.includes("Check the supplied mapping.");
    if (findingPresent) run.checks.push({ name: "reused device terminal has an actionable sourced finding", pass: true, actual: finding });
    else captureFailure(run, "reused device terminal has an actionable sourced finding", issueText, "names PLC-SYN-1/TB-SYN-1, both tags/channels/sources and a next step");

    const noteCorrect = /duplicate device\/terminal assignments/i.test(note);
    if (noteCorrect) run.checks.push({ name: "controls schedule note explains device/terminal duplicate checks", pass: true, actual: note });
    else captureFailure(run, "controls schedule note explains device/terminal duplicate checks", note, "mentions duplicate device/terminal assignments");

    const resultWidth = await page.evaluate(() => ({ documentWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth }));
    run.resultLayout = resultWidth;
    const noPageOverflow = resultWidth.documentWidth <= resultWidth.viewportWidth;
    run.checks.push({ name: "result fits the viewport without page overflow", pass: noPageOverflow, actual: resultWidth });
    if (!noPageOverflow) captureFailure(run, "result fits the viewport without page overflow", resultWidth, `document width at most ${spec.width}`);
    await result.scrollIntoViewIfNeeded();
    await capture(page, run, spec.width === 1280 ? "03-terminal-reuse-result.png" : "02-terminal-reuse-result.png");
    run.browserErrorCount = evidence.browserErrors.filter((entry) => entry.startsWith(spec.name + ":")).length;
  } catch (error) {
    run.error = error instanceof Error ? error.stack ?? error.message : String(error);
    try { await capture(page, run, "failure.png"); } catch {}
  } finally {
    await context.close();
  }
  return run;
}

try {
  for (const viewport of viewports) await runViewport(viewport);
} finally {
  await browser.close();
}

evidence.completedAt = new Date().toISOString();
const expectedFindingFailures = evidence.viewports.flatMap((run) => [
  `${run.name}: reused device terminal has an actionable sourced finding`,
  `${run.name}: controls schedule note explains device/terminal duplicate checks`,
]);
const failuresOnlyExpected = evidence.expectedFailures.length === expectedFindingFailures.length
  && expectedFindingFailures.every((name) => evidence.expectedFailures.some((failure) => failure.name === name));
const runErrors = evidence.viewports.filter((run) => run.error);
if (runErrors.length || evidence.browserErrors.length) {
  evidence.verdict = "FAIL";
  evidence.failure = { runErrors: runErrors.map((run) => ({ viewport: run.name, error: run.error })), browserErrors: evidence.browserErrors };
} else if (expectRed) {
  evidence.verdict = failuresOnlyExpected ? "EXPECTED_RED" : "FAIL";
  if (!failuresOnlyExpected) evidence.failure = { expectedFindingFailures, actualFailures: evidence.expectedFailures };
} else {
  evidence.verdict = evidence.expectedFailures.length === 0 ? "PASS" : "FAIL";
  if (evidence.verdict === "FAIL") evidence.failure = evidence.expectedFailures;
}
mkdirSync(output, { recursive: true });
writeFileSync(join(output, "results.json"), `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
if (evidence.verdict === "FAIL") {
  process.stderr.write(`${JSON.stringify({ verdict: evidence.verdict, output, failure: evidence.failure }, null, 2)}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`${JSON.stringify({ verdict: evidence.verdict, output, viewportCount: evidence.viewports.length, screenshotCount: evidence.viewports.reduce((sum, run) => sum + run.screenshots.length, 0), expectedFailures: evidence.expectedFailures.map((failure) => failure.name) }, null, 2)}\n`);
}
