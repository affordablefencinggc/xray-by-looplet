// H-12 and H-14 browser journey (w-services, 2026-10-28). Headless installed Chrome, a fresh
// on-disk profile per viewport, desktop 1280x800 and tablet 834x1112, real pointer clicks
// (Playwright locator clicks) and real keyboard input (fill, then Tab to commit on blur).
//
// The journey: open the HVAC worksheet, start the labelled sample network, review it (the air
// handler has no maintenance clearance, so it is listed as not checked); add a clearance (the
// default box beside the air handler is clear); move the box up and across so supply run S-1
// passes through it (obstructed by run S-1); enter a measured flow on revision A while revision
// B is installed (tested on another revision, not passed); correct the tested revision to B
// (tested on the installed revision, within the range); reload and read it all back.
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
  schema: "xray.hvac.clearance-commissioning/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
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
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-hvac-clearance-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  // Pointer lock confines the owner's real mouse (Chrome on Windows, even headless): refuse it.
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
  const openDetails = async (scope, summaryText) => {
    const details = scope.locator("details", { has: page.locator(`summary:text-matches("^${summaryText}")`) }).first();
    if (!(await details.evaluate((e) => e.open))) await press(details.locator("> summary"));
    return details;
  };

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
  const reviewButton = panel.getByRole("button", { name: "Review network and schedules" });
  const result = panel.locator('section[aria-label="HVAC coordination result"]');
  const review = async () => { await press(reviewButton); await result.waitFor(); };
  const rowCells = async (caption, firstCell) => result.locator("table", { has: page.locator(`caption:text-matches("^${caption}")`) }).locator("tr", { has: page.locator(`th:text-is("${firstCell}")`) }).first().locator("th, td").allInnerTexts();

  // 1. No clearance declared: the air handler is listed as not checked.
  await review();
  const notChecked = await rowCells("Maintenance clearances against the network geometry", "None declared");
  assert.deepEqual(notChecked.slice(0, 4), ["None declared", "AHU-1", "", "Not checked"], "an air handler with no clearance must read Not checked");
  check("undeclared-not-checked", { cells: notChecked });
  await shotAt("hvac-01-not-checked.png", "No clearance declared: AHU-1 Not checked", result.locator("caption", { hasText: "Maintenance clearances" }));

  // 2. Add a clearance beside the air handler: the default box is clear of everything.
  const clearances = await openDetails(panel, "Maintenance clearances");
  await press(clearances.getByRole("button", { name: "Add maintenance clearance" }));
  await clearances.getByLabel("Clearance 1 Purpose").waitFor();
  await type(clearances.getByLabel("Clearance 1 Purpose"), "Filter withdrawal");
  await type(clearances.getByLabel("Clearance 1 Source reference"), "QA synthetic plant layout, revision A");
  await review();
  const clear = await rowCells("Maintenance clearances against the network geometry", "MC-1");
  assert.deepEqual(clear, ["MC-1", "AHU-1", "Filter withdrawal", "Clear", "Nothing", "QA synthetic plant layout, revision A"], "the default box beside the air handler must be clear");
  check("clearance-clear", { cells: clear });
  await shotAt("hvac-02-clearance-inputs.png", "Clearance 1 for AHU-1 with its purpose and source", clearances.locator("fieldset").first());

  // 3. Move the box so supply run S-1 (elevation 2.8 m, along X from 0 to 4 m) passes through it.
  await type(clearances.getByLabel("Clearance 1 To elevation (m)"), "3");
  await type(clearances.getByLabel("Clearance 1 From Z (m)"), "-0.5");
  await review();
  const obstructed = await rowCells("Maintenance clearances against the network geometry", "MC-1");
  await shotAt("hvac-03-clearance-obstructed.png", "MC-1 raised to 3 m and across the duct line (expected: obstructed by run S-1)", result.locator("tr", { has: page.locator('th:text-is("MC-1")') }).first());
  assert.equal(obstructed[3], "Obstructed", "the clearance the duct passes through must read Obstructed");
  assert.match(obstructed[4], /run S-1/, "the obstruction must name run S-1");
  assert.match(await result.locator("ul.hvac-issues").innerText(), /MC-1: clearance-obstructed/, "the obstruction must be in the issue list");
  check("clearance-obstructed", { cells: obstructed });

  // 4. A measured flow on revision A while revision B is installed.
  const equipment = await openDetails(panel, "Equipment and terminals");
  await type(equipment.getByLabel("nodes 1 Measured flow (L/s)"), "900");
  await type(equipment.getByLabel("nodes 1 Installed revision"), "B");
  await type(equipment.getByLabel("nodes 1 Tested revision"), "A");
  await type(equipment.getByLabel("nodes 1 Tested on (date)"), "2026-10-20");
  await type(equipment.getByLabel("nodes 1 Test record reference"), "QA synthetic balancing sheet 3");
  await shotAt("hvac-04-revision-inputs.png", "AHU-1 measured 900 L/s, installed revision B, tested revision A", equipment.getByLabel("nodes 1 Installed revision"));
  await review();
  const caption = "Equipment and commissioning";
  const other = await rowCells(caption, "AHU-1 AHU-1");
  await shotAt("hvac-05-tested-other-revision.png", "AHU-1 tested on revision A, B installed (expected: tested on another revision)", result.locator("tr", { has: page.locator('th:text-is("AHU-1 AHU-1")') }).first().locator("td").last());
  assert.equal(other[6], "tested-other-revision", "a test on another revision must not pass the installed equipment");
  assert.deepEqual(other.slice(7), ["B", "A", "2026-10-20", "QA synthetic balancing sheet 3", "Tested on another revision"]);
  assert.match(await result.locator("ul.hvac-issues").innerText(), /AHU-1: tested-other-revision/);
  check("tested-other-revision", { cells: other });

  // 5. The test is recorded against the installed revision: linked, and judged on its flow.
  await type(equipment.getByLabel("nodes 1 Tested revision"), "B");
  await review();
  const linked = await rowCells(caption, "AHU-1 AHU-1");
  assert.equal(linked[6], "within-tolerance");
  assert.equal(linked[11], "Tested on the installed revision");
  check("tested-installed-revision", { cells: linked });
  await shotAt("hvac-06-linked.png", "AHU-1 tested on the installed revision B: within the range", result.locator("tr", { has: page.locator('th:text-is("AHU-1 AHU-1")') }).first().locator("td").last());

  // 6. Reload: the clearance and the revisions come back and review the same way.
  await page.reload();
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
  await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const again = page.locator(".industry-workbench");
  if (!(await again.evaluate((e) => e.open))) await press(again.locator("> summary"));
  await again.getByLabel("Industry worksheet", { exact: true }).selectOption("hvac");
  const panel2 = again.locator('section[aria-label="HVAC network coordination"]');
  await press(panel2.getByRole("button", { name: "Review network and schedules" }));
  const result2 = panel2.locator('section[aria-label="HVAC coordination result"]');
  await result2.waitFor();
  const afterReload = await result2.locator("tr", { has: page.locator('th:text-is("MC-1")') }).first().locator("th, td").allInnerTexts();
  const linkAfter = await result2.locator("tr", { has: page.locator('th:text-is("AHU-1 AHU-1")') }).first().locator("th, td").allInnerTexts();
  assert.equal(afterReload[3], "Obstructed");
  assert.equal(linkAfter[11], "Tested on the installed revision");
  check("survives-reload", { clearance: afterReload, commissioning: linkAfter });
  await shotAt("hvac-07-after-reload.png", "After a reload: MC-1 obstructed, AHU-1 linked to revision B", result2.locator("tr", { has: page.locator('th:text-is("MC-1")') }).first());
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
writeFileSync(join(browserDir, expectRed ? "hvac-clearance-commissioning-red.json" : "hvac-clearance-commissioning.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
