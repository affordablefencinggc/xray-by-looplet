// H-03 browser journey (w-services, 2026-10-28). Headless installed Chrome, a fresh on-disk
// profile per viewport, desktop 1280x800 and tablet 834x1112, real pointer clicks (Playwright
// locator clicks) and real keyboard input (fill, then Tab). Each capture is taken before its
// assertion, so an expected-red run pictures what it failed on.
//
// Sample network, with S-2 made 400x300 so J-1 has no unreduced size change. S-1: 900 L/s through
// 400x300 over 4 m at 1.2 kg/m3 and Darcy f 0.02 gives 7.5 m/s and 7.875 Pa. The journey enters
// a checked calculation for S-1 of 7.5 m/s and 7.875 Pa within 1 per cent (matches); changes the
// checked loss to 7 Pa (differs by 12.5 per cent, reported); clears the tolerance (not
// comparable); restores it and reloads (the check comes back and matches again).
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
  schema: "xray.hvac.design-check/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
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
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-hvac-check-")), {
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
  const openDetails = async (panel, prefix) => {
    const details = panel.locator("details", { has: page.locator(`summary:text-matches("^${prefix}")`) }).first();
    if (!(await details.evaluate((e) => e.open))) await press(details.locator("> summary"));
    return details;
  };
  const openHvac = async () => {
    await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor();
    if (!(await workbench.evaluate((e) => e.open))) await press(workbench.locator("> summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("hvac");
    const panel = workbench.locator('section[aria-label="HVAC network coordination"]');
    await panel.waitFor();
    return panel;
  };
  const review = async (panel) => {
    await press(panel.getByRole("button", { name: "Review network and schedules" }));
    const result = panel.locator('section[aria-label="HVAC coordination result"]');
    await result.waitFor();
    return result;
  };
  // The pressure results are a sibling section after the coordination result, not inside it.
  const table = () => page.locator('section[aria-label="Pressure loss estimates"] table', { has: page.locator('caption:text-is("Against the checked design calculation")') });
  const rowCells = async (_result, figure) => table().locator("tr", { has: page.locator(`td:text-is("${figure}")`) }).first().locator("th, td").allInnerTexts();

  await page.goto(baseUrl);
  let panel = await openHvac();
  await press(panel.getByRole("button", { name: "Start with labelled sample network" }));
  const runs = await openDetails(panel, "Duct and pipe runs");
  await type(runs.getByLabel("edges 2 Width or diameter (m)"), "0.4");
  await type(runs.getByLabel("edges 2 Height (m)"), "0.3");

  // 1. S-1 pressure basis and the checked calculation's figures.
  const inputs = await openDetails(panel, "Pressure loss inputs");
  await type(inputs.getByLabel(/^S-1 fluid density/), "1.2");
  await type(inputs.getByLabel("S-1 Darcy friction factor"), "0.02");
  await type(inputs.getByLabel("S-1 pressure source reference"), "QA synthetic design basis");
  await type(inputs.getByLabel("S-1 checked velocity (m/s)"), "7.5");
  await type(inputs.getByLabel("S-1 checked straight-run loss (Pa)"), "7.875");
  await type(inputs.getByLabel("S-1 check tolerance (%)"), "1");
  await type(inputs.getByLabel("S-1 checked calculation reference"), "QA synthetic checked calculation, sheet 2");
  await shotAt("check-01-inputs.png", "S-1 pressure basis and checked calculation: 7.5 m/s, 7.875 Pa, 1%", inputs.getByLabel("S-1 checked straight-run loss (Pa)"));
  let result = await review(panel);
  const velocity = await rowCells(result, "Velocity (m/s)");
  const loss = await rowCells(result, "Straight-run loss (Pa)");
  await shotAt("check-02-matches.png", "Expected: S-1 velocity 7.500 and loss 7.875 both match the checked calculation", table());
  assert.deepEqual(velocity.slice(0, 7), ["S-1", "Velocity (m/s)", "7.500", "7.5", "0%", "1%", "Matches"]);
  assert.deepEqual(loss.slice(0, 7), ["S-1", "Straight-run loss (Pa)", "7.875", "7.875", "0%", "1%", "Matches"]);
  check("matches-checked-calculation", { velocity, loss });

  // 2. The checked calculation says 7 Pa: 12.5 per cent out, reported.
  await type(inputs.getByLabel("S-1 checked straight-run loss (Pa)"), "7");
  result = await review(panel);
  const differs = await rowCells(result, "Straight-run loss (Pa)");
  await shotAt("check-03-differs.png", "Expected: checked 7 Pa against computed 7.875 Pa differs by 12.5%", table());
  assert.deepEqual(differs.slice(2, 7), ["7.875", "7", "12.5%", "1%", "Differs"]);
  assert.match(await result.locator("ul.hvac-issues").innerText(), /S-1: differs-from-checked-calculation .*computed straight-run loss 7\.875 Pa differs from the checked 7 Pa by 12\.5%, outside the 1% tolerance/);
  check("differs-reported", { cells: differs });

  // 3. No tolerance: not comparable, never a match.
  await type(inputs.getByLabel("S-1 check tolerance (%)"), "");
  result = await review(panel);
  const noTolerance = await rowCells(result, "Velocity (m/s)");
  assert.deepEqual(noTolerance.slice(5, 8), ["Not stated", "Not comparable", "QA synthetic checked calculation, sheet 2"]);
  check("no-tolerance-not-comparable", { cells: noTolerance });
  await shotAt("check-04-not-comparable.png", "Tolerance cleared: Not comparable", table());

  // 4. Tolerance restored, checked loss back to 7.875; reload: the check persists and matches.
  await type(inputs.getByLabel("S-1 check tolerance (%)"), "1");
  await type(inputs.getByLabel("S-1 checked straight-run loss (Pa)"), "7.875");
  await page.reload();
  panel = await openHvac();
  const after = await rowCells(await review(panel), "Straight-run loss (Pa)");
  assert.deepEqual(after.slice(2, 7), ["7.875", "7.875", "0%", "1%", "Matches"]);
  check("survives-reload", { cells: after });
  await shotAt("check-05-after-reload.png", "After a reload: S-1 still matches the checked calculation", table());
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
writeFileSync(join(browserDir, expectRed ? "hvac-design-check-red.json" : "hvac-design-check.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
