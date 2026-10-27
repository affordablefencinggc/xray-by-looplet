// RE-PROOF (w-services, 2026-10-28): copied from
// proof/growth/2026-10-22-h06-plumbing-worksheet/browser/plumbing-consistency.mjs and re-run on the current
// code. Changes from the original: the pointer-lock guard from walk-lib.mjs, a
// --expect-red mode (captures go to runs-red/ and the run passes only if every viewport
// fails), the base URL default on this worker's port, and nothing else: the journey and its assertions are unchanged.
// H-13 acceptance: a change to the riser schedule has to show up in every plumbing
// representation. A takeoff run whose diameter has drifted from its riser's, a fixture on
// a riser the schedule does not declare and a riser that never reaches the schematic are
// all reported, and the riser carries its consolidated quantities.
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
  schema: "xray.plumbing.schedule-consistency/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), expectRed: process.argv.includes("--expect-red"), srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/plumbing"]) },
  input: "Playwright locator clicks, which dispatch trusted mouse events (pointerType mouse) at the control's position; no touch or tap events; an isolated on-disk persistent profile in installed Chrome",
  runs: [], browserErrors: [],
};

const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-plumbing-consistency-"));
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
  const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); await page.waitForTimeout(80); };
  const operand = async (scope, label, value) => {
    await fill(scope.getByLabel(label, { exact: true }), value);
    await fill(scope.getByLabel(`${label} source reference`, { exact: true }), "QA synthetic plumbing basis");
  };
  const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);

  await page.goto(baseUrl);
  await settle();
  await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor({ timeout: 20_000 });
  await press(workbench.locator("> summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("plumbing");
  const form = workbench.locator("form.industry-form");
  await form.waitFor();
  const addRow = async (buttonName, legend) => {
    await press(form.getByRole("button", { name: buttonName, exact: true }));
    const added = section(legend);
    await added.waitFor({ timeout: 20_000 });
    return added;
  };

  // 1. The riser schedule.
  const riser = await addRow("Add schedule riser", "Schedule riser 1");
  await fill(riser.getByLabel("Riser id", { exact: true }), "R1");
  await fill(riser.getByLabel("Service", { exact: true }), "cold water");
  await fill(riser.getByLabel("Branch id", { exact: true }), "BR-1");
  await fill(riser.getByLabel("Schematic node id", { exact: true }), "N-R1");
  await operand(riser, "Nominal diameter (mm)", "22");
  await operand(riser, "Insulation length (m)", "12");

  // 2. The fixture schedule, on the same riser and branch.
  const fixture = await addRow("Add schedule fixture", "Schedule fixture 1");
  await fill(fixture.getByLabel("Fixture id", { exact: true }), "F1");
  await fill(fixture.getByLabel("Riser id", { exact: true }), "R1");
  await fill(fixture.getByLabel("Branch id", { exact: true }), "BR-1");
  await operand(fixture, "Loading units", "2");

  // 3. The takeoff, whose diameter has drifted from the riser's 22 mm.
  const takeoff = await addRow("Add schedule run", "Schedule run 1");
  await fill(takeoff.getByLabel("Run id", { exact: true }), "PR-1");
  await fill(takeoff.getByLabel("Riser id", { exact: true }), "R1");
  await fill(takeoff.getByLabel("Material", { exact: true }), "Copper");
  await operand(takeoff, "Nominal diameter (mm)", "15");
  await operand(takeoff, "Length (m)", "12");

  // 4. The schematic, which knows the riser's node.
  const node = await addRow("Add schematic node", "Schematic node 1");
  await fill(node.getByLabel("Node id", { exact: true }), "N-R1");
  const pipe = await addRow("Add schematic pipe", "Schematic pipe 1");
  await fill(pipe.getByLabel("Pipe id", { exact: true }), "P1");
  await fill(pipe.getByLabel("From node id", { exact: true }), "N-R1");
  await fill(pipe.getByLabel("To node id", { exact: true }), "N-R1");

  await shot("consistency-01-inputs.png", "Plumbing schedule consistency inputs", form);

  await press(form.getByRole("button", { name: "Calculate plumbing draft", exact: true }));
  const result = form.locator('section[aria-label="Plumbing draft result"]');
  await result.waitFor({ timeout: 20_000 });
  const text = await result.innerText();
  const rows = await result.locator("tr").allInnerTexts();
  const tableText = rows.join(" | ");

  assert.match(text, /run-diameter-disagrees/, "the diameter disagreement must be reported");
  assert.match(tableText, /R1/, "the riser must be reported");
  assert.match(tableText, /cold water/, "the riser's service must be reported");
  assert.match(tableText, /12/, "the riser's pipe length and insulation must be reported");
  check("disagreement-reported", { rows: rows.length });

  await shot("consistency-02-result.png", "Plumbing schedule consistency result", result);
  await context.close();
}

evidence.failures = [];
for (const spec of RUNS) {
  try {
    await runOne(spec);
  } catch (error) {
    evidence.failures.push({ run: spec.name, error: String(error?.message ?? error).split("\n").slice(0, 6).join(" ") });
    try { const page = currentContext?.pages()[0]; if (page) { mkdirSync(join(packageDir, runsName, spec.name), { recursive: true }); await page.screenshot({ path: join(packageDir, runsName, spec.name, "consistency-failure.png") }); } } catch {}
    await currentContext?.close().catch(() => {});
  }
}

evidence.result = expectRed
  ? (evidence.failures.length === RUNS.length ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(browserDir, expectRed ? "plumbing-consistency-red.json" : "plumbing-consistency.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
if (!expectRed) assert.deepEqual(evidence.failures, [], "a viewport failed");
if (!expectRed) assert.deepEqual(evidence.browserErrors, [], "the browser reported errors");
if (expectRed) assert.equal(evidence.failures.length, RUNS.length, "expected every viewport to go red");
console.log(JSON.stringify({
  result: evidence.result,
  failures: evidence.failures,
  runs: evidence.runs.map((run) => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  browserErrors: evidence.browserErrors.length,
}, null, 2));
