// H-08 physical rainfall check, with companion H-10 and H-11 mismatch results: the
// outlet flow is checked against a dimensionally consistent capacity and the support spacing is entered in the worksheet;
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
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8135/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.plumbing.services-worksheet/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/plumbing"]),
  },
  input: "Playwright locator clicks, which dispatch trusted mouse events (pointerType mouse) at the control's position; no touch or tap events; an isolated on-disk persistent profile in installed Chrome",
  runs: [], browserErrors: [],
};

const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-plumbing-services-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, {
    headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true,
    args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const shot = async (file, label, target) => {
    if (target) { await target.evaluate((e) => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(250); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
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
  await operand(reference, "Computed pressure drop (kPa)", "10");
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
  const outletFields = outletRow.split("\t");
  const actualFlowM3S = Number(outletFields[2]);
  const capacityM3S = Number(outletFields[3]);
  const reportedUtilisationPct = Number(outletFields[4]);
  const suppliedRainfallMmH = 45;
  const suppliedCatchmentAreaM2 = 120;
  const expectedFlowM3S = suppliedRainfallMmH * suppliedCatchmentAreaM2 / 3600 / 1000;
  const expectedUtilisationPct = expectedFlowM3S / 0.001 * 100;
  const h08Pass = Math.abs(actualFlowM3S - expectedFlowM3S) < 1e-9 && Math.abs(capacityM3S - 0.001) < 1e-12 && Math.abs(reportedUtilisationPct - expectedUtilisationPct) < 1e-6;
  run.checks.push({ id: "h08-dimensional-flow-and-utilisation", pass: h08Pass, suppliedRainfallMmH, suppliedCatchmentAreaM2, expectedFlowM3S, actualFlowM3S, capacityM3S, expectedUtilisationPct, reportedUtilisationPct, row: outletRow });

  const supportRow = rows.find((row) => row.includes("PR-2"));
  assert.ok(supportRow, "the support run row is missing");
  assert.match(supportRow, /\b30\b/, "the bare pipe length must be reported");
  assert.match(supportRow, /\b12\b/, "the insulation length must be reported");
  assert.match(supportRow, /\b10\b/, "the computed support count must be reported");
  check("three-separate-quantities", { row: supportRow });

  await shot("h08-01-result.png", "Plumbing services draft result with rainfall outlet", result);
  const rowLocator = result.locator("tr").filter({ hasText: "OUT-2" });
  const rowBytes = await rowLocator.screenshot({ path: join(runDir, "h08-02-outlet-result-row.png") });
  run.screenshots.push({ file: `runs/${spec.name}/h08-02-outlet-result-row.png`, label: "Outlet flow, capacity and utilisation", viewport: page.viewportSize(), bytes: rowBytes.length, sha256: sha(rowBytes), ...pngInfo(rowBytes) });

  await context.close();
}

for (const spec of RUNS) {
  await runOne(spec);
}

assert.deepEqual(evidence.browserErrors, [], "the browser reported errors");
evidence.result = evidence.runs.some((run) => run.checks.some((item) => item.id === "h08-dimensional-flow-and-utilisation" && !item.pass)) ? "FAIL" : "PASS";
writeFileSync(join(browserDir, "h08-physical-rainfall.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({
  result: evidence.result,
  runs: evidence.runs.map((run) => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  browserErrors: evidence.browserErrors.length,
}, null, 2));
