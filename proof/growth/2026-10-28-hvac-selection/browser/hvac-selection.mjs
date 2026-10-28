// H-05 browser journey (w-services, 2026-10-28). Headless installed Chrome, a fresh on-disk
// profile per viewport, desktop 1280x800 and tablet 834x1112, real pointer clicks (Playwright
// locator clicks) and real keyboard input (fill, then Tab to commit on blur).
//
// The journey: open the HVAC worksheet, start the labelled sample network (AHU-1, design
// airflow 900 L/s); review it (no unit selected); specify 10 kW cooling and select a unit from a
// cited synthetic sheet rated 950 L/s and 8 kW (cooling short by 20 per cent, reported); change
// the rated cooling to 12 kW (reconciled, +5.6 and +20 per cent margins); clear the source
// reference (the ratings are not used, the selection is incomplete and the issue says why).
//
// --expect-red: the run passes only if every viewport fails (used with the fix broken).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8131/";
const expectRed = process.argv.includes("--expect-red");
const runsName = expectRed ? "runs-red" : "runs";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.hvac.selection/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/hvac"]) },
  input: "Playwright locator clicks (trusted mouse events at the control) and keyboard fill followed by Tab; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
let currentContext = null;

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-hvac-selection-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
  const shotAt = async (file, label, target) => {
    if (target) { await target.evaluate((e) => e.scrollIntoView({ block: "center", inline: "center" })); await page.waitForTimeout(300); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  const type = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await locator.press("Tab"); await page.waitForTimeout(150); };

  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
  await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((e) => e.open))) await press(workbench.locator("> summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("hvac");
  const panel = workbench.locator('section[aria-label="HVAC network coordination"]');
  await panel.waitFor();
  await press(panel.getByRole("button", { name: "Start with labelled sample network" }));
  const result = panel.locator('section[aria-label="HVAC coordination result"]');
  const review = async () => { await press(panel.getByRole("button", { name: "Review network and schedules" })); await result.waitFor(); };
  const table = () => result.locator("table", { has: page.locator('caption:text-matches("^Equipment selection against")') });
  const row = (duty) => table().locator("tr", { has: page.locator(`td:text-is("${duty}")`) }).first();
  const cells = async (duty) => row(duty).locator("th, td").allInnerTexts();

  // 1. No unit selected yet.
  await review();
  const none = await table().locator("tr", { has: page.locator('th:text-is("AHU-1")') }).first().locator("th, td").allInnerTexts();
  assert.equal(none[1], "No unit selected");
  assert.equal(none[6], "No selection");
  check("no-selection", { cells: none });

  // 2. Specify 10 kW cooling, select a unit rated 950 L/s and 8 kW from a cited sheet.
  const equipment = panel.locator("details", { has: page.locator('summary:text-matches("^Equipment and terminals")') }).first();
  if (!(await equipment.evaluate((e) => e.open))) await press(equipment.locator("> summary"));
  await type(equipment.getByLabel("nodes 1 Specified cooling (kW)"), "10");
  await type(equipment.getByLabel("nodes 1 Selected manufacturer"), "QA Synthetic Air");
  await type(equipment.getByLabel("nodes 1 Selected model"), "AHU-100");
  await type(equipment.getByLabel("nodes 1 Selection source reference"), "QA synthetic selection sheet, revision A");
  await type(equipment.getByLabel("nodes 1 Rated flow (L/s)"), "950");
  await type(equipment.getByLabel("nodes 1 Rated cooling (kW)"), "8");
  await shotAt("selection-01-inputs.png", "AHU-1 specified 10 kW cooling; selected QA Synthetic Air AHU-100 rated 950 L/s and 8 kW", equipment.getByLabel("nodes 1 Selected model"));
  await review();
  const coolingShort = await cells("Cooling (kW)");
  const flowMeets = await cells("Flow (L/s)");
  await shotAt("selection-02-short.png", "Cooling 8 kW rated against 10 kW specified (expected: Short, -20%)", row("Cooling (kW)"));
  assert.deepEqual(coolingShort.slice(0, 7), ["AHU-1", "QA Synthetic Air AHU-100", "Cooling (kW)", "10", "8", "-20%", "Short"], "a unit rated below the specified cooling must read Short");
  assert.deepEqual(flowMeets.slice(2, 7), ["Flow (L/s)", "900", "950", "+5.6%", "Meets"]);
  assert.match(await result.locator("ul.hvac-issues").innerText(), /AHU-1: selection-short/);
  check("cooling-short", { cooling: coolingShort, flow: flowMeets });

  // 3. A unit rated 12 kW: reconciled.
  await type(equipment.getByLabel("nodes 1 Rated cooling (kW)"), "12");
  await review();
  const meets = await cells("Cooling (kW)");
  assert.deepEqual(meets.slice(3, 7), ["10", "12", "+20%", "Meets"]);
  assert.match(await table().locator("xpath=following-sibling::p").first().innerText(), /AHU-1: reconciled/);
  check("reconciled", { cells: meets });
  await shotAt("selection-03-reconciled.png", "Cooling 12 kW rated against 10 kW: Meets, +20%; AHU-1 reconciled", row("Cooling (kW)"));

  // 4. No source: the ratings are not used.
  await type(equipment.getByLabel("nodes 1 Selection source reference"), "");
  await review();
  const unsourced = await cells("Cooling (kW)");
  assert.deepEqual(unsourced.slice(3, 8), ["10", "Not stated", "", "Rating not stated", "No source"]);
  assert.match(await result.locator("ul.hvac-issues").innerText(), /AHU-1: selection-unsourced/);
  check("unsourced-not-used", { cells: unsourced });
  await shotAt("selection-04-unsourced.png", "Source reference cleared: ratings not used, Rating not stated, selection-unsourced", row("Cooling (kW)"));
  await context.close();
}

for (const spec of RUNS) {
  try { await runOne(spec); }
  catch (error) {
    evidence.failures.push({ run: spec.name, error: String(error?.message ?? error).split("\n").slice(0, 6).join(" ") });
    await currentContext?.close().catch(() => {});
  }
}
evidence.result = expectRed ? (evidence.failures.length === RUNS.length ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(browserDir, expectRed ? "hvac-selection-red.json" : "hvac-selection.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
