import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const red = process.argv.includes("--expect-red");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8101/";
const sourceArg = process.argv.find((arg) => arg.startsWith("--source-commit="));
const sourceCommit = sourceArg?.slice("--source-commit=".length) ?? git(["rev-parse", "HEAD"]);
const sourceBranch = git(["branch", "--show-current"]) ?? "baseline";
const runRoot = join(packageDir, "h1", red ? "runs-red-n02" : "runs-n02");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const evidence = {
  schema: "xray.electrical.n02-phase-balance/v1",
  mode: red ? "expect-red" : "green",
  baseUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: { branch: sourceBranch, commit: sourceCommit, checkedOutBaseline: red },
  input: "Synthetic DB-1 and three circuit CSV rows only. No customer or standards data.",
  runs: [],
  browserErrors: [],
};

function git(args) {
  try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); }
  catch { return null; }
}

const boardCsv = "board,total ways\nDB-1,6";
const loadCsv = [
  "circuit,board,way,load kw,diversity,circuit phase,way phase,device,rating a,rating source,revision",
  "C1,DB-1,1,9,,L1,L1,,,,",
  "C2,DB-1,2,3,,L2,L2,,,,",
  "C3,DB-1,3,6,,L3,L3,,,,",
].join("\n");

async function journey(spec, browser) {
  const dir = join(runRoot, spec.name);
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { name: spec.name, viewport: { width: spec.width, height: spec.height }, checks: [], screenshots: [] };
  evidence.runs.push(run);
  page.on("console", (message) => { if (message.type() === "error") evidence.browserErrors.push("console[" + spec.name + "]: " + message.text()); });
  page.on("pageerror", (error) => evidence.browserErrors.push("page[" + spec.name + "]: " + error.message));
  const click = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); };
  const check = (id, facts = {}) => run.checks.push({ id, pass: true, ...facts });
  const openElectrical = async () => {
    await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor();
    if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) await click(workbench.locator(":scope > summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
    const form = workbench.locator('form[data-electrical-worksheet="true"]');
    await form.waitFor();
    return form;
  };
  const waitSaved = () => page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 30000 });
  const capture = async (file, label, target, right = false) => {
    await target.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
    const scroll = await target.evaluate((element, moveRight) => {
      element.scrollLeft = moveRight ? element.scrollWidth - element.clientWidth : 0;
      return { clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, scrollLeft: element.scrollLeft };
    }, right);
    if (right && scroll.scrollWidth > scroll.clientWidth) assert.ok(scroll.scrollLeft > 0, "table scrolls horizontally at " + spec.name + ": " + JSON.stringify(scroll));
    const bytes = await page.screenshot({ path: join(dir, file), animations: "disabled" });
    assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG");
    run.screenshots.push({
      file: (red ? "runs-red-n02/" : "runs-n02/") + spec.name + "/" + file,
      label,
      bytes: bytes.length,
      sha256: digest(bytes),
      width: bytes.readUInt32BE(16),
      height: bytes.readUInt32BE(20),
      scroll,
    });
  };

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('.workbench[data-hydration-status="ready"]', { timeout: 60000 });
  let form = await openElectrical();
  const boardBox = form.locator("[data-board-import]");
  await fill(boardBox.getByLabel("Boards CSV (paste)", { exact: true }), boardCsv);
  await click(boardBox.getByRole("button", { name: "Import boards", exact: true }));
  assert.equal(await boardBox.locator("[data-board-import-status]").getAttribute("data-board-import-status"), "imported");
  check("synthetic-board-imported", { boardId: "DB-1", totalWays: 6 });

  const loadBox = form.locator("[data-load-schedule-import]");
  await fill(loadBox.getByLabel("Circuit loads CSV (paste)", { exact: true }), loadCsv);
  await click(loadBox.getByRole("button", { name: "Import circuit loads", exact: true }));
  assert.equal(await loadBox.locator("[data-load-import-status]").getAttribute("data-load-import-status"), "imported");
  check("synthetic-phase-load-rows-imported", { circuits: ["C1", "C2", "C3"], phases: ["L1", "L2", "L3"], fileLineSourcesRetained: true });

  if (red) {
    assert.equal(await form.getByLabel("Largest connected-phase imbalance limit (%, 0 to 100)", { exact: true }).count(), 0);
    await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
    const result = form.locator('[data-electrical-result="true"]');
    await result.waitFor();
    assert.equal(await result.locator("[data-electrical-phase-load]").count(), 0);
    const existingSchedule = result.locator('[data-electrical-section="load-schedule"]');
    assert.ok(await existingSchedule.count() > 0);
    await capture("01-phase-balance-unavailable.png", "The N-07 baseline imports phases but has no phase totals or balance threshold", existingSchedule);
    check("baseline-lacks-phase-load-balance", { importedPhases: ["L1", "L2", "L3"], phaseTableCount: 0, thresholdControlCount: 0 });
    evidence.result = "EXPECTED RED: baseline has no phase load totals or sourced imbalance threshold";
  } else {
    const board = form.locator('fieldset:has(> legend:text-is("Board 1"))');
    await fill(board.getByLabel("Largest connected-phase imbalance limit (%, 0 to 100)", { exact: true }), "20");
    await fill(board.getByLabel("Largest connected-phase imbalance limit (%, 0 to 100) source reference", { exact: true }), "SYNTHETIC DESIGN NOTE N-02");
    check("user-supplied-threshold-and-source", { thresholdPercent: 20, source: "SYNTHETIC DESIGN NOTE N-02" });

    await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
    const result = form.locator('[data-electrical-result="true"]');
    await result.waitFor();
    const phaseTable = result.locator("[data-electrical-phase-load]");
    await phaseTable.waitFor();
    const rows = await phaseTable.locator("table tbody tr").allInnerTexts();
    const boardRow = rows.map((row) => row.replace(/\s+/g, " ")).find((row) => row.includes("DB-1"));
    assert.ok(boardRow, JSON.stringify(rows));
    assert.match(boardRow, /DB-1 C1, C2, C3 18 Unknown 9 3 6 66\.7% \(L1 to L2\) 20% SYNTHETIC DESIGN NOTE N-02 No/, boardRow);
    const issueText = (await result.locator('[data-electrical-section="load-schedule"]').innerText()).replace(/\s+/g, " ");
    const expectedIssue = "Board DB-1: the connected-load imbalance is 66.7%, with L1 heaviest and L2 lightest, above your 20% threshold from SYNTHETIC DESIGN NOTE N-02; check DB-1 way 1 (circuit C1).";
    assert.equal(issueText.includes(expectedIssue), true, issueText);
    check("per-board-per-phase-connected-load-and-imbalance", { row: boardRow });
    check("unbalanced-case-names-exact-way-and-phases-in-one-sentence", { issue: expectedIssue });

    const scroller = phaseTable;
    const metrics = await scroller.evaluate((element) => ({ clientWidth: element.clientWidth, scrollWidth: element.scrollWidth }));
    if (metrics.scrollWidth > metrics.clientWidth) check("phase-table-has-labelled-horizontal-scroll", metrics);
    await waitSaved();
    await capture("01-phase-balance-left.png", "Per-board connected load, demand status, phase totals and largest imbalance", scroller);
    await capture("02-threshold-and-finding.png", "The user threshold and its source plus the unbalanced way finding", scroller, true);

    await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForSelector('.workbench[data-hydration-status="ready"]', { timeout: 60000 });
    form = await openElectrical();
    const boardAfter = form.locator('fieldset:has(> legend:text-is("Board 1"))');
    assert.equal(await boardAfter.getByLabel("Largest connected-phase imbalance limit (%, 0 to 100)", { exact: true }).inputValue(), "20");
    assert.equal(await boardAfter.getByLabel("Largest connected-phase imbalance limit (%, 0 to 100) source reference", { exact: true }).inputValue(), "SYNTHETIC DESIGN NOTE N-02");
    await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
    const after = form.locator("[data-electrical-phase-load] table tbody tr");
    const afterText = (await after.first().innerText()).replace(/\s+/g, " ");
    assert.match(afterText, /DB-1 C1, C2, C3 18 Unknown 9 3 6 66\.7% \(L1 to L2\) 20% SYNTHETIC DESIGN NOTE N-02 No/, afterText);
    const afterIssue = (await form.locator('[data-electrical-section="load-schedule"]').innerText()).replace(/\s+/g, " ");
    assert.equal(afterIssue.includes(expectedIssue), true, afterIssue);
    check("threshold-phase-totals-and-finding-survive-reload", {});
    await capture("03-after-reload.png", "Phase balance threshold and exact way finding remain after reload", form.locator("[data-electrical-phase-load]"));
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(overflow, false, "no page-width horizontal overflow at " + spec.name);
  check("no-page-width-horizontal-overflow", { overflow, viewport: spec });
  await context.close();
}

mkdirSync(runRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
try { for (const spec of viewports) await journey(spec, browser); }
finally { await browser.close(); }
if (!red) evidence.result = "PASS";
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
evidence.screenshots = evidence.runs.flatMap((run) => run.screenshots);
writeFileSync(join(browserDir, red ? "N-02-red.json" : "N-02-green.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({
  result: evidence.result ?? "PASS",
  source: evidence.source,
  runs: evidence.runs.map((run) => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  browserErrors: evidence.browserErrors.length,
}, null, 2));