import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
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
const syntheticSource = "Synthetic N-03 QA values; not a standard; revision A";
const evidence = {
  schemaVersion: 1,
  host: hostname(),
  startedAt: new Date().toISOString(),
  baseUrl,
  sourceCommit,
  sourceTreeClean,
  expectedRed: expectRed,
  redMutation: expectRed ? "Add a temporary desktop-only 1120px circuit-table width and hide its wrapper overflow to prove the desktop fit assertion catches regression." : null,
  mvaInjectionSha256: mvaSha256,
  viewports: [],
  expectedFailures: [],
  browserErrors: [],
};
const browser = await chromium.launch({ headless: true });

function recordFailure(name, actual, expected) {
  evidence.expectedFailures.push({ name, actual, expected });
}

async function capture(page, run, name) {
  const path = join(output, run.name, name);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false, animations: "disabled" });
  run.screenshots.push({ path: path.replace(output + "\\", "").replaceAll("\\", "/"), bytes: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex") });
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
  return { workbench, form };
}

async function addMultiView(page, run) {
  await page.evaluate((source) => { (0, eval)(source); }, mvaSource);
  await page.evaluate(() => window.__mva.tablet());
  await page.waitForFunction(() => {
    const frame = document.querySelector("#__multi_view_audit iframe");
    try {
      const doc = frame?.contentDocument;
      return !!doc && doc.readyState === "complete" && !!doc.body
        && (doc.querySelector('[data-hydration-status="ready"]') || doc.body.innerText.includes("Read-Only Mode"));
    }
    catch { return false; }
  }, undefined, { timeout: 60_000 });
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
    const { form } = await openElectrical(page);
    if (spec.width === 1280) await addMultiView(page, run);
    if (expectRed && spec.width >= 1200) {
      await page.addStyleTag({ content: "@media (min-width:1200px){.electrical-circuit-entry-wrap{overflow-x:hidden!important}.industry-workbench table.electrical-circuit-entry-table{display:table!important;width:1120px!important;min-width:1120px!important;table-layout:fixed!important}}" });
    }

    const circuitWrap = form.locator("[data-electrical-circuit-entry-wrap]");
    const circuitTable = form.locator("[data-electrical-circuit-entry-table]");
    await circuitWrap.scrollIntoViewIfNeeded();
    const circuitLayout = await circuitWrap.evaluate((wrap) => ({
      clientWidth: wrap.clientWidth,
      scrollWidth: wrap.scrollWidth,
      tableWidth: wrap.querySelector("table")?.getBoundingClientRect().width ?? 0,
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
      noteDisplay: getComputedStyle(document.querySelector("[data-electrical-circuit-entry-scroll-note]")).display,
    }));
    run.circuitLayout = circuitLayout;
    await capture(page, run, "02-circuit-entry-layout.png");
    if (spec.width >= 1200) {
      const fits = circuitLayout.scrollWidth <= circuitLayout.clientWidth + 1;
      run.checks.push({ name: "desktop empty circuit table fits its region", pass: fits, actual: circuitLayout });
      if (!fits) recordFailure(`${spec.name}: desktop circuit table fit`, circuitLayout.scrollWidth - circuitLayout.clientWidth, "0 px horizontal overflow");
    } else {
      const scrolls = circuitLayout.scrollWidth > circuitLayout.clientWidth && circuitLayout.documentWidth <= circuitLayout.viewportWidth;
      run.checks.push({ name: "tablet circuit table scrolls inside its region without page overflow", pass: scrolls, actual: circuitLayout });
      if (!scrolls) recordFailure(`${spec.name}: tablet circuit table scrolling`, circuitLayout, "horizontal region scrolls and document fits viewport");
      const wrapBox = await circuitWrap.boundingBox();
      await page.mouse.move(wrapBox.x + Math.min(wrapBox.width / 2, 250), wrapBox.y + Math.min(wrapBox.height / 2, 80));
      await page.mouse.wheel(420, 0);
      await page.waitForFunction(() => document.querySelector("[data-electrical-circuit-entry-wrap]")?.scrollLeft > 0, undefined, { timeout: 5_000 }).catch(() => {});
      const scrollLeft = await circuitWrap.evaluate((wrap) => wrap.scrollLeft);
      const reached = scrollLeft > 0;
      run.checks.push({ name: "tablet circuit table responds to a real horizontal wheel event", pass: reached, actual: { scrollLeft } });
      if (!reached) recordFailure(`${spec.name}: circuit table wheel scrolling`, scrollLeft, "scrollLeft greater than 0");
    }

    await form.locator('input[id$="-vd-0-shared-source"]').fill(syntheticSource);
    await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", undefined, { timeout: 60_000 });
    await page.evaluate((sourceReference) => {
      const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") || "null");
      if (!job?.id) throw Error("Synthetic electrical fixture needs the active local project id.");
      const key = "xray.industry-drafts.v1:" + job.id;
      const library = JSON.parse(localStorage.getItem(key) || "null");
      const form = library?.drafts?.electrical?.form;
      if (!form) throw Error("The active synthetic electrical draft was not saved before fixture setup.");
      const blankOperand = { value: "", sourceReference: "" };
      form.loads = [{ circuitId: "SYN-LOOP-01", boardId: "DB-SYN", phase: "L1", connectedKw: { value: "1", sourceReference }, diversityFactor: blankOperand }];
      form.boards = [{
        boardId: "DB-SYN", totalWays: "6", sourceReference, phaseBalanceThreshold: blankOperand,
        feedType: "supply", feedFromBoardId: "", feedDiversityFactor: blankOperand, incomingSubmainDropV: blankOperand,
      }];
      library.drafts.electrical.form = form;
      localStorage.setItem(key, JSON.stringify(library));
      return { projectId: job.id, key, loadCount: form.loads.length, boardCount: form.boards.length };
    }, syntheticSource);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60_000 });
    const reloaded = await openElectrical(page);

    const sourceField = reloaded.form.locator('input[id$="-vd-0-shared-source"]');
    const fill = async (suffix, value) => reloaded.form.locator(`input[id$="-vd-0-${suffix}"]`).fill(value);
    await sourceField.fill(syntheticSource);
    await fill("circuit", "SYN-LOOP-01");
    await fill("voltage-value", "230");
    await fill("current-value", "10");
    await fill("power-factor-value", "1");
    await fill("length-value", "10");
    await fill("mv-value", "10");
    await fill("max-value", "2");
    await reloaded.form.getByRole("button", { name: "Calculate voltage drop", exact: true }).click();
    const resultRegion = page.locator("[data-electrical-result-table]");
    await resultRegion.waitFor();
    await resultRegion.scrollIntoViewIfNeeded();
    const resultRow = resultRegion.locator("tbody tr").first();
    await resultRow.waitFor();
    const cells = await resultRow.locator("td").allTextContents();
    const arithmetic = {
      circuit: cells[0]?.trim(),
      runDropV: cells[1]?.trim(),
      totalDrop: cells[3]?.trim(),
      totalPercent: cells[4]?.trim(),
      enteredLimit: cells[5]?.trim(),
    };
    const withinLimit = cells[6]?.trim();
    const figuresCorrect = arithmetic.circuit === "SYN-LOOP-01" && arithmetic.runDropV === "1" && arithmetic.totalDrop === "1 V" && arithmetic.totalPercent === "0.4348%" && arithmetic.enteredLimit === "2" && withinLimit === "Yes";
    arithmetic.withinEnteredLimit = withinLimit;
    run.arithmetic = { inputs: { nominalVoltageV: 230, currentA: 10, powerFactor: 1, routeLengthM: 10, cableMvPerAmpM: 10, allowedPercent: 2 }, displayed: arithmetic, handCheck: "10 mV/A/m * 10 A * 10 m / 1000 = 1 V; 1 / 230 * 100 = 0.4347826...%, rounded to 0.4348%." };
    run.checks.push({ name: "voltage drop table matches hand-checked synthetic arithmetic", pass: figuresCorrect, actual: arithmetic });
    if (!figuresCorrect) recordFailure(`${spec.name}: voltage drop arithmetic`, arithmetic, "1 V and 0.4348% of 230 V");

    const scrollMetrics = await resultRegion.evaluate((region) => ({
      clientWidth: region.clientWidth,
      scrollWidth: region.scrollWidth,
      scrollLeft: region.scrollLeft,
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
    }));
    run.voltageScrollBefore = scrollMetrics;
    const scrollable = scrollMetrics.scrollWidth > scrollMetrics.clientWidth && scrollMetrics.documentWidth <= scrollMetrics.viewportWidth;
    if (spec.width >= 1200) {
      run.checks.push({ name: "desktop voltage drop columns use an in-page horizontal scroller", pass: scrollable, actual: scrollMetrics });
      if (!scrollable) recordFailure(`${spec.name}: voltage result horizontal scroller`, scrollMetrics, "table wider than labelled region and no page overflow");
    } else {
      const fits = scrollMetrics.scrollWidth <= scrollMetrics.clientWidth + 1 && scrollMetrics.documentWidth <= scrollMetrics.viewportWidth;
      run.checks.push({ name: "tablet voltage drop columns fit their result region without page overflow", pass: fits, actual: scrollMetrics });
      if (!fits) recordFailure(`${spec.name}: voltage result tablet fit`, scrollMetrics, "table and page fit their viewport");
    }
    await capture(page, run, "03-voltage-drop-left-columns.png");

    const regionBox = await resultRegion.boundingBox();
    const horizontalMetrics = await resultRegion.evaluate((region) => ({ clientWidth: region.clientWidth, scrollWidth: region.scrollWidth, scrollLeft: region.scrollLeft }));
    if (horizontalMetrics.scrollWidth > horizontalMetrics.clientWidth) {
      await page.mouse.move(regionBox.x + Math.min(regionBox.width / 2, 240), regionBox.y + Math.min(regionBox.height / 2, 70));
      await page.mouse.wheel(900, 0);
      await page.waitForFunction(() => {
        const region = document.querySelector("[data-electrical-result-table]");
        return !!region && region.scrollLeft > 0;
      }, undefined, { timeout: 5_000 }).catch(() => {});
      const movedAfterWheel = await resultRegion.evaluate((region) => region.scrollLeft > 0);
      run.checks.push({ name: "real horizontal pointer wheel moves the voltage drop result region", pass: movedAfterWheel, actual: await resultRegion.evaluate((region) => ({ scrollLeft: region.scrollLeft, maxScrollLeft: region.scrollWidth - region.clientWidth })) });
      if (!movedAfterWheel) recordFailure(`${spec.name}: voltage result wheel scrolling`, false, "scrollLeft greater than 0 after wheel input");

      const beforeEnd = await resultRegion.evaluate((region) => ({ left: region.scrollLeft, max: region.scrollWidth - region.clientWidth }));
      await resultRegion.click({ position: { x: Math.min(20, Math.max(2, regionBox.width - 1)), y: Math.min(12, Math.max(2, regionBox.height - 1)) } });
      const focusableRegionFocused = await resultRegion.evaluate((region) => document.activeElement === region);
      run.checks.push({ name: "voltage result region can receive pointer focus for keyboard scrolling", pass: focusableRegionFocused, actual: { focused: focusableRegionFocused } });
      if (!focusableRegionFocused) recordFailure(`${spec.name}: voltage result region pointer focus`, false, "activeElement is the labelled scroll region");
      await page.keyboard.press("End");
      await page.waitForFunction(() => {
        const region = document.querySelector("[data-electrical-result-table]");
        return !!region && region.scrollLeft >= region.scrollWidth - region.clientWidth - 1;
      }, undefined, { timeout: 5_000 }).catch(() => {});
      const atRightEnd = await resultRegion.evaluate((region) => {
        const lastHeader = region.querySelector("thead th:last-child").getBoundingClientRect();
        const box = region.getBoundingClientRect();
        return { scrollLeft: region.scrollLeft, maxScrollLeft: region.scrollWidth - region.clientWidth, lastColumnVisible: lastHeader.right <= box.right + 1 && lastHeader.left >= box.left - 1 };
      });
      const rightReachable = atRightEnd.scrollLeft >= atRightEnd.maxScrollLeft - 1 && atRightEnd.lastColumnVisible;
      run.checks.push({ name: "keyboard reaches the final voltage drop column", pass: rightReachable, actual: { beforeEnd, ...atRightEnd } });
      if (!rightReachable) recordFailure(`${spec.name}: voltage result keyboard scrolling`, atRightEnd, "horizontal scroll reaches the right end and final column is visible");
    } else {
      const lastHeaderVisible = await resultRegion.evaluate((region) => {
        const lastHeader = region.querySelector("thead th:last-child").getBoundingClientRect();
        const box = region.getBoundingClientRect();
        return lastHeader.right <= box.right + 1 && lastHeader.left >= box.left - 1;
      });
      run.checks.push({ name: "all voltage-drop columns fit in the tablet result region", pass: lastHeaderVisible, actual: { ...horizontalMetrics, lastHeaderVisible } });
      if (!lastHeaderVisible) recordFailure(`${spec.name}: voltage result column visibility`, lastHeaderVisible, "last column is visible without horizontal scrolling");
    }
    await capture(page, run, "04-voltage-drop-final-columns.png");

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
evidence.verdict = expectRed ? "EXPECTED_RED" : "PASS";
const unexpectedRuns = evidence.viewports.filter((run) => run.error);
if (unexpectedRuns.length) {
  evidence.verdict = "FAIL";
  evidence.failure = unexpectedRuns.map((run) => ({ viewport: run.name, error: run.error }));
}
if (expectRed) {
  const expectedFitFailure = evidence.expectedFailures.some((failure) => failure.name === "desktop-1280x800: desktop circuit table fit");
  const otherFailures = evidence.expectedFailures.filter((failure) => failure.name !== "desktop-1280x800: desktop circuit table fit");
  if (!expectedFitFailure || otherFailures.length) {
    evidence.verdict = "FAIL";
    evidence.failure = { expectedFitFailure, otherFailures };
  }
} else if (evidence.expectedFailures.length) {
  evidence.verdict = "FAIL";
  evidence.failure = evidence.expectedFailures;
}
mkdirSync(output, { recursive: true });
writeFileSync(join(output, "results.json"), `${JSON.stringify(evidence, null, 2)}\n`, "ascii");
if (evidence.verdict === "FAIL") {
  process.stderr.write(`${JSON.stringify({ verdict: evidence.verdict, output, failures: evidence.failure }, null, 2)}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`${JSON.stringify({ verdict: evidence.verdict, output, viewportCount: evidence.viewports.length, screenshotCount: evidence.viewports.reduce((sum, run) => sum + run.screenshots.length, 0) }, null, 2)}\n`);
}
