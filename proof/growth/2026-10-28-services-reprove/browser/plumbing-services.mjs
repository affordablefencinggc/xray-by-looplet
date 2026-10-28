// RE-PROOF (w-services, 2026-10-28): copied from
// Also added in the re-proof: focused captures centred on the cell each row claims (shotAt).
// proof/growth/2026-10-22-h06-plumbing-worksheet/browser/plumbing-services.mjs and re-run on the current
// code. Changes from the original: the pointer-lock guard from walk-lib.mjs, a
// --expect-red mode (captures go to runs-red/ and the run passes only if every viewport
// fails), the base URL default on this worker's port, and two inputs and their assertions: the reference case
// pressure drop is 9.81 kPa and its computed head loss must read 1 m (it read 0.001 m), and
// the outlet capacity is 0.001 m3/s and the outlet row must read 0.0015 m3/s at 150 per cent.
// H-07, H-08, H-10 and H-11 acceptance: the process service, the reference case, the
// outlet capacity and the support spacing are entered in the plumbing worksheet and their
// results read. The fail-closed behaviour is what this journey proves: a consumer that
// needs a different fluid is reported, a reference case that does not match is reported, an
// outlet over its stated capacity is reported, and the bare pipe, the insulation and the
// support count are reported as three separate quantities.
// Real pointer events, an isolated on-disk persistent profile in installed Chrome, at
// desktop 1280x800 and tablet 834x1112.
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
let currentContext = null;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.plumbing.services-worksheet/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    subject: git(["log", "-1", "--format=%s"]), expectRed: process.argv.includes("--expect-red"), srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/plumbing"]),
  },
  input: "Playwright locator clicks, which dispatch trusted mouse events (pointerType mouse) at the control's position; no touch or tap events; an isolated on-disk persistent profile in installed Chrome",
  runs: [], browserErrors: [],
};

const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-plumbing-services-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, {
    headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true,
    args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  // Pointer lock confines the owner's real mouse (Chrome on Windows, even headless): refuse it.
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const shot = async (file, label, target) => {
    if (target) { await target.evaluate((e) => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(250); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  // A capture centred on one cell, scrolled sideways inside its scrolling table if it has
  // to be, so the figure the row is about is in the picture and not only in the DOM.
  const shotAt = async (file, label, cell) => {
    await cell.evaluate((e) => e.scrollIntoView({ block: "center", inline: "center" }));
    await page.waitForTimeout(300);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  const addRow = async (buttonName, legend) => {
    await press(form.getByRole("button", { name: buttonName, exact: true }));
    const added = form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
    await added.waitFor({ timeout: 20_000 });
    return added;
  };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); await page.waitForTimeout(80); };
  const operand = async (scope, label, value) => {
    await fill(scope.getByLabel(label, { exact: true }), value);
    await fill(scope.getByLabel(`${label} source reference`, { exact: true }), "QA synthetic plumbing basis");
  };

  await page.goto(baseUrl);
  await settle();
  await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor({ timeout: 20_000 });
  await press(workbench.locator("> summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("plumbing");
  const form = workbench.locator("form.industry-form");
  await form.waitFor();
  const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);

  // 1. A process service whose consumer needs a different fluid.
  const service = section("Process service");
  await fill(service.getByLabel("Service fluid", { exact: true }), "heating water");
  await operand(service, "Supply pressure (kPa)", "6");
  await operand(service, "Supply temperature (C)", "80");
  await operand(service, "Fluid density (kg/m3)", "950");
  const processBranch = await addRow("Add process branch", "Process branch 1");
  await fill(processBranch.getByLabel("Branch id", { exact: true }), "PB-1");
  await fill(processBranch.getByLabel("Material", { exact: true }), "steel");
  await operand(processBranch, "Nominal diameter (mm)", "50");
  await operand(processBranch, "Length (m)", "20");
  await operand(processBranch, "Pressure drop per metre (kPa/m)", "0.1");
  await operand(processBranch, "Maximum velocity (m/s)", "3");
  await operand(processBranch, "Allowable pressure (kPa)", "10");
  await operand(processBranch, "Allowable temperature (C)", "90");
  const processConsumer = await addRow("Add process consumer", "Process consumer 1");
  await fill(processConsumer.getByLabel("Consumer id", { exact: true }), "CN-1");
  await fill(processConsumer.getByLabel("Branch id", { exact: true }), "PB-1");
  await fill(processConsumer.getByLabel("Fluid", { exact: true }), "chilled water");
  await operand(processConsumer, "Demand (m3/h)", "12");
  await operand(processConsumer, "Minimum supply pressure (kPa)", "2");
  await operand(processConsumer, "Allowable pressure (kPa)", "10");
  await operand(processConsumer, "Allowable temperature (C)", "90");

  // 2. A reference case the engine does not match.
  const reference = await addRow("Add reference case", "Reference case 1");
  await fill(reference.getByLabel("Case id", { exact: true }), "RC-1");
  await fill(reference.getByLabel("Description", { exact: true }), "QA synthetic published case");
  await operand(reference, "Fluid density (kg/m3)", "1000");
  await operand(reference, "Gravity (m/s2)", "9.81");
  await operand(reference, "Computed flow (L/s)", "5");
  // 9.81 kPa of water at 1000 kg/m3 and 9.81 m/s2 is exactly 1 m of head (the old code
  // showed 0.001 m).
  await operand(reference, "Computed pressure drop (kPa)", "9.81");
  await operand(reference, "Reference flow (L/s)", "5.4");
  await operand(reference, "Reference head loss (m)", "1");
  await operand(reference, "Reference operating point (L/s)", "6");
  await operand(reference, "Flow tolerance (%)", "1");
  await operand(reference, "Head loss tolerance (%)", "1");

  // 3. An outlet over its stated capacity.
  const outletSection = section("Outlet capacity");
  await operand(outletSection, "Design rainfall intensity (mm/h)", "45");
  const outlet = await addRow("Add outlet", "Outlet 1");
  await fill(outlet.getByLabel("Outlet id", { exact: true }), "OUT-2");
  // 0.001 m3/s is 1 L/s; 120 m2 under 45 mm/h is 1.5 L/s, so the outlet runs at 150 per cent.
  await operand(outlet, "Outlet capacity (m3/s)", "0.001");
  const catchment = outlet.locator('fieldset:has(> legend:text-is("Outlet 1 catchment 1"))');
  await fill(catchment.getByLabel("Catchment id", { exact: true }), "RC-2");
  await operand(catchment, "Catchment area (m2)", "120");

  // 4. A support run whose design count disagrees with the spacing.
  const support = await addRow("Add support run", "Support run 1");
  await fill(support.getByLabel("Run id", { exact: true }), "PR-2");
  await fill(support.getByLabel("Material", { exact: true }), "Copper");
  await operand(support, "Nominal diameter (mm)", "22");
  await operand(support, "Run length (m)", "30");
  await operand(support, "Maximum support spacing (m)", "3");
  await operand(support, "Bare pipe length (m)", "30");
  await operand(support, "Insulation length (m)", "12");
  await operand(support, "Designed support count", "11");

  await shot("services-01-inputs.png", "Plumbing services worksheet inputs", form);

  await press(form.getByRole("button", { name: "Calculate plumbing draft", exact: true }));
  const result = form.locator('section[aria-label="Plumbing draft result"]');
  await result.waitFor({ timeout: 20_000 });
  const text = await result.innerText();
  const rows = await result.locator("tr").allInnerTexts();
  const tableText = rows.join(" | ");
  // Captured before the assertions, so an expected-red run pictures the figures it fails on.
  const cellOf = (rowText, index) => result.locator("tr", { hasText: rowText }).first().locator("td").nth(index);
  await shotAt("services-03-reference-head.png", "Reference case RC-1: 9.81 kPa of water against a published 1 m (expected computed head loss 1 m)", cellOf("QA synthetic published case", 7));
  await shotAt("services-04-outlet.png", "Outlet OUT-2 into a stated 0.001 m3/s (expected 0.0015 m3/s, 150 per cent, not within capacity)", cellOf("OUT-2", 4));
  await shotAt("services-05-supports.png", "Support run PR-2: 30 m bare pipe, 12 m insulation, 10 supports against a designed 11", cellOf("PR-2", 10));

  assert.match(text, /fluid-mismatch/, "the fluid mismatch must be reported");
  assert.match(text, /flow-differs-from-reference/, "the reference case difference must be reported");
  assert.match(text, /outlet-over-capacity/, "the outlet over its capacity must be reported");
  assert.match(text, /support-count-disagrees/, "the support count disagreement must be reported");
  check("issues-reported", { rows: rows.length });

  const processRow = rows.find((row) => row.includes("PB-1"));
  assert.ok(processRow, "the process branch row is missing");
  assert.match(processRow, /12/, "the process branch demand must be reported");
  check("process-service-reported", { row: processRow });

  const outletRow = rows.find((row) => row.includes("OUT-2"));
  assert.ok(outletRow, "the outlet row is missing");
  const outletCells = await result.locator("tr", { hasText: "OUT-2" }).first().locator("td").allInnerTexts();
  assert.deepEqual(outletCells.slice(0, 5), ["OUT-2", "RC-2", "0.0015", "0.001", "150"], "the outlet row must read 0.0015 m3/s into 0.001 m3/s at 150 per cent");
  check("outlet-flow-reported", { row: outletRow, cells: outletCells });

  const referenceCells = await result.locator("tr", { hasText: "QA synthetic published case" }).first().locator("td").allInnerTexts();
  assert.equal(referenceCells[7], "1", "the computed head loss for 9.81 kPa of water must read 1 m");
  assert.equal(referenceCells[8], "1", "the published head loss must read 1 m");
  assert.equal(referenceCells[10], "Yes", "the head loss must be within its tolerance");
  assert.doesNotMatch(text, /head-differs-from-reference/, "the head loss must not be reported as differing");
  check("reference-head-loss-one-metre", { cells: referenceCells });

  const supportRow = rows.find((row) => row.includes("PR-2"));
  assert.ok(supportRow, "the support run row is missing");
  assert.match(supportRow, /\b30\b/, "the bare pipe length must be reported");
  assert.match(supportRow, /\b12\b/, "the insulation length must be reported");
  assert.match(supportRow, /\b10\b/, "the computed support count must be reported");
  check("three-separate-quantities", { row: supportRow });

  await shot("services-02-result.png", "Plumbing services draft result", result);

  await context.close();
}

evidence.failures = [];
for (const spec of RUNS) {
  try {
    await runOne(spec);
  } catch (error) {
    evidence.failures.push({ run: spec.name, error: String(error?.message ?? error).split("\n").slice(0, 6).join(" ") });
    try { const page = currentContext?.pages()[0]; if (page) { mkdirSync(join(packageDir, runsName, spec.name), { recursive: true }); await page.screenshot({ path: join(packageDir, runsName, spec.name, "services-failure.png") }); } } catch {}
    await currentContext?.close().catch(() => {});
  }
}

evidence.result = expectRed
  ? (evidence.failures.length === RUNS.length ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(browserDir, expectRed ? "plumbing-services-red.json" : "plumbing-services.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
if (!expectRed) assert.deepEqual(evidence.failures, [], "a viewport failed");
if (!expectRed) assert.deepEqual(evidence.browserErrors, [], "the browser reported errors");
if (expectRed) assert.equal(evidence.failures.length, RUNS.length, "expected every viewport to go red");
console.log(JSON.stringify({
  result: evidence.result,
  failures: evidence.failures,
  runs: evidence.runs.map((run) => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  browserErrors: evidence.browserErrors.length,
}, null, 2));
