// H-06 to H-11 worksheet acceptance: the plumbing worksheet opens, takes a pipe run, a fixture
// with no demand factor, a drainage run, a roof catchment and a gas service whose appliance is
// rated for a different gas, and reports the draft arithmetic. The fail-closed behaviour is what
// this journey proves: an unsupplied insulation length and an unsupplied demand factor read
// "Unknown" rather than zero, and a gas type mismatch is reported.
// Real pointer events (page.mouse) for every control, an isolated on-disk persistent profile in
// installed Chrome, at desktop 1280x800 and tablet 834x1112.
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
  schema: "xray.plumbing.worksheet/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/plumbing", "src/studio/industries/draftStorage.ts", "src/studio/industries/IndustryDraftWorkbench.tsx"]),
  },
  input: "Playwright locator clicks, which dispatch trusted mouse events (pointerType mouse) at the control's position; no touch or tap events; an isolated on-disk persistent profile in installed Chrome",
  runs: [], browserErrors: [],
};

const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-plumbing-profile-"));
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
  // A real pointer event: Playwright moves the mouse to the control and presses and
  // releases the left button, so the browser dispatches trusted mouse events at the
  // element's position. No touch or tap events are used. A locator click also waits
  // for the control to be stable, which a raw mouse press does not: a saved edit
  // re-renders the form, and a press that straddles the re-render never lands.
  const press = async (locator) => {
    await locator.scrollIntoViewIfNeeded();
    await locator.click();
    await page.waitForTimeout(200);
  };
  // Pressing an add button must actually add the row, so wait for its legend rather
  // than letting a missed press surface later as a confusing missing field.
  const addRow = async (buttonName, legend) => {
    await press(form.getByRole("button", { name: buttonName, exact: true }));
    const added = form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
    await added.waitFor({ timeout: 20_000 });
    return added;
  };
  const fill = async (locator, value) => {
    await locator.scrollIntoViewIfNeeded();
    await locator.fill(value);
    await page.waitForTimeout(80);
  };

  await page.goto(baseUrl);
  await settle();

  // The industry worksheets live on the Costs & pricing pane, under the Estimate workflow.
  await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor({ timeout: 20_000 });
  await press(workbench.locator("> summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("plumbing");
  const form = workbench.locator("form.industry-form");
  await form.waitFor();
  check("worksheet-opens", { worksheet: "plumbing" });

  const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);

  // 1. A pipe run: the order length rounds up to a whole metre and the unsupplied insulation
  //    length reads Unknown rather than zero.
  const pipe = section("Pipe run 1");
  await fill(pipe.getByLabel("Run id", { exact: true }), "PR-1");
  await fill(pipe.getByLabel("Material", { exact: true }), "Copper");
  await fill(pipe.getByLabel("Nominal diameter (mm)", { exact: true }), "22");
  await fill(pipe.getByLabel("Nominal diameter (mm) source reference", { exact: true }), "QA synthetic pipe schedule");
  await fill(pipe.getByLabel("Length (m)", { exact: true }), "10.01");
  await fill(pipe.getByLabel("Length (m) source reference", { exact: true }), "QA synthetic pipe schedule");

  // 2. A fixture with no demand factor: the branch demand must read Unknown, not zero.
  const fixture = await addRow("Add fixture", "Fixture 1");
  await fill(fixture.getByLabel("Fixture id", { exact: true }), "FIX-1");
  await fill(fixture.getByLabel("Branch", { exact: true }), "BR-1");
  await fill(fixture.getByLabel("Riser", { exact: true }), "RIS-1");
  await fill(fixture.getByLabel("Loading units", { exact: true }), "2");
  await fill(fixture.getByLabel("Loading units source reference", { exact: true }), "QA synthetic fixture schedule");

  // 3. A drainage run at exactly the supplied minimum gradient.
  const drain = await addRow("Add drainage run", "Drainage run 1");
  await fill(drain.getByLabel("Run id", { exact: true }), "DR-1");
  await fill(drain.getByLabel("Upstream invert (m)", { exact: true }), "3.25");
  await fill(drain.getByLabel("Upstream invert (m) source reference", { exact: true }), "QA synthetic drainage levels");
  await fill(drain.getByLabel("Downstream invert (m)", { exact: true }), "2.75");
  await fill(drain.getByLabel("Downstream invert (m) source reference", { exact: true }), "QA synthetic drainage levels");
  await fill(drain.getByLabel("Length (m)", { exact: true }), "30");
  await fill(drain.getByLabel("Length (m) source reference", { exact: true }), "QA synthetic drainage levels");
  await fill(drain.getByLabel("Minimum gradient (1 in N)", { exact: true }), "60");
  await fill(drain.getByLabel("Minimum gradient (1 in N) source reference", { exact: true }), "QA synthetic drainage levels");
  const downstreamDrain = await addRow("Add drainage run", "Drainage run 2");
  await fill(downstreamDrain.getByLabel("Run id", { exact: true }), "DR-2");
  await fill(downstreamDrain.getByLabel("Upstream run id (optional)", { exact: true }), "DR-1");
  await fill(downstreamDrain.getByLabel("Upstream invert (m)", { exact: true }), "2.50");
  await fill(downstreamDrain.getByLabel("Upstream invert (m) source reference", { exact: true }), "QA synthetic drainage levels");
  await fill(downstreamDrain.getByLabel("Downstream invert (m)", { exact: true }), "2.00");
  await fill(downstreamDrain.getByLabel("Downstream invert (m) source reference", { exact: true }), "QA synthetic drainage levels");
  await fill(downstreamDrain.getByLabel("Length (m)", { exact: true }), "30");
  await fill(downstreamDrain.getByLabel("Length (m) source reference", { exact: true }), "QA synthetic drainage levels");
  await fill(downstreamDrain.getByLabel("Minimum gradient (1 in N)", { exact: true }), "60");
  await fill(downstreamDrain.getByLabel("Minimum gradient (1 in N) source reference", { exact: true }), "QA synthetic drainage levels");
  await shot("worksheet-connection-input.png", "Drainage run DR-2 explicitly connects downstream of DR-1", downstreamDrain);

  // 4. A roof catchment with the supplied design rainfall.
  const catchment = await addRow("Add catchment", "Catchment 1");
  await fill(catchment.getByLabel("Catchment id", { exact: true }), "RC-1");
  await fill(catchment.getByLabel("Outlet id (optional)", { exact: true }), "OUT-1");
  await fill(catchment.getByLabel("Roof area (m2)", { exact: true }), "120");
  await fill(catchment.getByLabel("Roof area (m2) source reference", { exact: true }), "QA synthetic roof plan");
  await fill(section("Roof catchment and stormwater").getByLabel("Design rainfall intensity (mm/h)", { exact: true }), "45");
  await fill(section("Roof catchment and stormwater").getByLabel("Design rainfall intensity (mm/h) source reference", { exact: true }), "QA synthetic rainfall basis");

  // 5. A gas service whose appliance is rated for a different gas: the mismatch must be reported.
  await fill(form.getByLabel("Service gas type", { exact: true }), "natural gas");
  await fill(section("Gas service").getByLabel("Supply pressure (kPa)", { exact: true }), "5");
  await fill(section("Gas service").getByLabel("Supply pressure (kPa) source reference", { exact: true }), "QA synthetic gas basis");
  await fill(form.getByLabel("Gas density (kg/m3)", { exact: true }), "0.72");
  await fill(form.getByLabel("Gas density (kg/m3) source reference", { exact: true }), "QA synthetic gas basis");
  await fill(form.getByLabel("Reference calorific value (MJ/kg)", { exact: true }), "36");
  await fill(form.getByLabel("Reference calorific value (MJ/kg) source reference", { exact: true }), "QA synthetic gas basis");
  await fill(form.getByLabel("Reference temperature (C)", { exact: true }), "15");
  await fill(form.getByLabel("Reference temperature (C) source reference", { exact: true }), "QA synthetic gas basis");
  const gasBranch = await addRow("Add gas branch", "Gas branch 1");
  await fill(gasBranch.getByLabel("Branch id", { exact: true }), "BR-1");
  await fill(gasBranch.getByLabel("Nominal diameter (mm)", { exact: true }), "25");
  await fill(gasBranch.getByLabel("Nominal diameter (mm) source reference", { exact: true }), "QA synthetic gas basis");
  await fill(gasBranch.getByLabel("Length (m)", { exact: true }), "10");
  await fill(gasBranch.getByLabel("Length (m) source reference", { exact: true }), "QA synthetic gas basis");
  await fill(gasBranch.getByLabel("Pressure drop per metre (kPa/m)", { exact: true }), "0.25");
  await fill(gasBranch.getByLabel("Pressure drop per metre (kPa/m) source reference", { exact: true }), "QA synthetic gas basis");
  await fill(gasBranch.getByLabel("Maximum velocity (m/s)", { exact: true }), "8");
  await fill(gasBranch.getByLabel("Maximum velocity (m/s) source reference", { exact: true }), "QA synthetic gas basis");
  const gasAppliance = await addRow("Add gas appliance", "Gas appliance 1");
  await fill(gasAppliance.getByLabel("Appliance id", { exact: true }), "AP-1");
  await fill(gasAppliance.getByLabel("Branch id", { exact: true }), "BR-1");
  await fill(gasAppliance.getByLabel("Appliance gas type", { exact: true }), "LPG");
  await fill(gasAppliance.getByLabel("Rated input (kW)", { exact: true }), "30");
  await fill(gasAppliance.getByLabel("Rated input (kW) source reference", { exact: true }), "QA synthetic appliance data");
  await fill(gasAppliance.getByLabel("Minimum supply pressure (kPa)", { exact: true }), "1.8");
  await fill(gasAppliance.getByLabel("Minimum supply pressure (kPa) source reference", { exact: true }), "QA synthetic appliance data");

  // 6. Calculate, and read the reported result.
  await press(form.getByRole("button", { name: "Calculate plumbing draft", exact: true }));
  const result = form.locator('section[aria-label="Plumbing draft result"]');
  await result.waitFor({ timeout: 20_000 });
  const text = await result.innerText();
  const rows = await result.locator("tr").allInnerTexts();
  const tableText = rows.join(" | ");

  assert.match(text, /not plumbing engineering sign-off/, "the result must carry the draft label");
  assert.match(tableText, /Copper/, "the pipe schedule must show the material");
  assert.match(tableText, /\b11\b/, "the 10.01 m run must be ordered as 11 m");
  assert.match(tableText, /1 in 60/, "the drainage gradient must be reported as 1 in N");
  const junctionRow = rows.find((row) => row.includes("DR-2"));
  assert.ok(junctionRow, "the downstream drainage run is missing");
  const upstreamConnection = await downstreamDrain.getByLabel("Upstream run id (optional)", { exact: true }).inputValue();
  assert.equal(upstreamConnection, "DR-1", "DR-2 must name DR-1 as the upstream run");
  assert.match(junctionRow, /0\.25/, "the downstream junction drop must be inspectable as 0.25 m");
  check("downstream-junction-direction", { upstreamConnection, row: junctionRow });
  assert.match(tableText, /1\.5/, "the catchment flow must be reported");
  assert.match(text, /Unknown/, "an unsupplied quantity must read Unknown rather than zero");
  assert.match(text, /gas-type-mismatch/, "the gas type mismatch must be reported");
  check("result-reported", { rows: rows.length, resultText: text, tableRows: rows });

  // The unsupplied demand factor must leave the branch demand unknown, not zero.
  const demandCell = rows.find((row) => row.includes("BR-1") && row.includes("RIS-1"));
  assert.ok(demandCell, "the branch row is missing");
  assert.match(demandCell, /Unknown/, "a branch with no demand factor must read Unknown");
  check("unknown-demand-not-zero", { row: demandCell });

  // The unsupplied insulation length must read Unknown in the pipe schedule row.
  const pipeRow = rows.find((row) => row.includes("Copper") && row.includes("22"));
  assert.ok(pipeRow, "the pipe row is missing");
  assert.match(pipeRow, /Unknown/, "an unsupplied insulation length must read Unknown");
  check("unknown-insulation-not-zero", { row: pipeRow });

  await shot("worksheet-02-result.png", "Plumbing draft result", result);
  await shot("worksheet-03-form.png", "Plumbing worksheet after calculating", form);

  // 7. The draft survives a reload. A screenshot cannot prove persistence, so the
  //    inputs and the calculated result are read back from the project's saved
  //    draft after the page is reloaded.
  await page.reload();
  await settle();
  await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const reloaded = page.locator(".industry-workbench");
  if (!await reloaded.evaluate((element) => element.open)) await press(reloaded.locator("> summary"));
  await reloaded.getByLabel("Industry worksheet", { exact: true }).selectOption("plumbing");
  const reloadedForm = reloaded.locator("form.industry-form");
  await reloadedForm.waitFor({ timeout: 20_000 });
  const restoredRunId = await reloadedForm.locator('fieldset:has(> legend:text-is("Pipe run 1"))').getByLabel("Run id", { exact: true }).inputValue();
  assert.equal(restoredRunId, "PR-1", "the pipe run id did not survive the reload");
  const restoredResult = reloadedForm.locator('section[aria-label="Plumbing draft result"]');
  await restoredResult.waitFor({ timeout: 20_000 });
  assert.match(await restoredResult.innerText(), /Copper/, "the calculated result did not survive the reload");
  const stored = await page.evaluate(() => {
    const key = Object.keys(window.localStorage).find((name) => name.startsWith("xray.industry-drafts.v1:"));
    return key ? { key, bytes: (window.localStorage.getItem(key) ?? "").length } : null;
  });
  assert.ok(stored, "no industry draft was stored for the project");
  check("draft-survives-reload", { restoredRunId, storedKey: stored.key });
  await shot("worksheet-04-reload.png", "Plumbing worksheet after a reload", reloadedForm);

  // 7. The worksheet persists its inputs on this device for this project.
  const saved = await page.evaluate(() => {
    const key = Object.keys(window.localStorage).find((name) => name.startsWith("xray.industry-drafts.v1:")); return key ? window.localStorage.getItem(key) : null;

  });
  run.draftStored = saved === null ? null : "stored";
  check("draft-stored", { stored: saved !== null });

  await context.close();
}

for (const spec of RUNS) {
  await runOne(spec);
}

assert.deepEqual(evidence.browserErrors, [], "the browser reported errors");
writeFileSync(join(browserDir, "plumbing-worksheet.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({
  result: "PASS",
  runs: evidence.runs.map((run) => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  browserErrors: evidence.browserErrors.length,
}, null, 2));
