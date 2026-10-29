// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-hvac-topology/browser/hvac-topology.mjs. Outputs go to this package. Nothing else changed.
// H-01 and H-02 browser journey (w-services, 2026-10-28). Headless installed Chrome, a fresh
// on-disk profile per viewport, desktop 1280x800 and tablet 834x1112, real pointer clicks
// (Playwright locator clicks and select choices) and real keyboard input (fill, then Tab).
//
// Sample network: AHU-1 (0, 2.8, 0) -> S-1 400x300 -> J-1 (4, 2.8, 0) -> S-2 200x200 -> GR-1,
// beam B-1 across S-1. The journey:
//  0. Review: the sample's own faults are reported: S-1 beam, S-1 ceiling void, J-1 size change.
//  1. H-01: add a terminal; it is reported disconnected. Add a run from AHU-1 to it; it is
//     connected. Make that run a pipe; the run is reported as the wrong service.
//  2. H-02: make S-2 400x300 (the size change at J-1 clears); give S-1 a 0.5 m ceiling void (the
//     void fault clears); raise AHU-1 and J-1 to 3.4 m (the beam clash clears). No issue is left.
// 2b. Fitting rules: J-1 a cited 0.4 m elbow (its conservative 0.57 m box exceeds a 0.5 m void:
//     fitting-plenum; with 0.6 m voids it is clean), a 10 m radius (fitting fault), back to 0.4 m.
//  3. Persistence: reload; the same inputs and the same review come back. Prepare and save a
//     sealed record; after another reload the saved record is listed.
//
// --expect-red: the run passes only if every viewport fails (used with a rule broken). Each
// capture is taken before its assertion, so a red run pictures what it failed on.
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
  schema: "xray.hvac.topology/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/hvac"]) },
  input: "Playwright locator clicks and select choices (trusted mouse events at the control) and keyboard fill followed by Tab; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
let currentContext = null;

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-hvac-topology-")), {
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
  const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.selectOption(value); await page.waitForTimeout(200); };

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
  const issuesOf = async (panel) => {
    await press(panel.getByRole("button", { name: "Review network and schedules" }));
    const result = panel.locator('section[aria-label="HVAC coordination result"]');
    await result.waitFor();
    return (await result.locator("ul.hvac-issues > li > strong").allInnerTexts()).map((t) => t.trim());
  };
  const openDetails = async (panel, prefix) => {
    const details = panel.locator("details", { has: page.locator(`summary:text-matches("^${prefix}")`) }).first();
    if (!(await details.evaluate((e) => e.open))) await press(details.locator("> summary"));
    return details;
  };

  await page.goto(baseUrl);
  let panel = await openHvac();
  await press(panel.getByRole("button", { name: "Start with labelled sample network" }));

  // 0. The sample's own faults.
  const start = await issuesOf(panel);
  await shotAt("topology-00-sample-review.png", "Sample review: S-1 beam, S-1 plenum, J-1 transition", panel.locator("ul.hvac-issues"));
  assert.deepEqual(start, ["S-1: beam", "S-1: plenum", "J-1: transition"], "the sample network must report its beam clash, its ceiling void and its unreduced size change");
  check("sample-faults", { issues: start });

  // 1. H-01: a terminal with no run is disconnected; a run connects it; a pipe run is the wrong service.
  const nodes = await openDetails(panel, "Equipment and terminals");
  await press(nodes.getByRole("button", { name: "Add terminal" }));
  const newId = await nodes.getByLabel("nodes 4 id").inputValue();
  assert.match(newId, /^node-/);
  const island = await issuesOf(panel);
  await shotAt("topology-01-disconnected.png", `Terminal ${newId} added with no run: disconnected`, panel.locator("ul.hvac-issues"));
  assert.ok(island.includes(`${newId}: disconnected`), `the new terminal must be reported disconnected: ${island.join(" | ")}`);
  check("terminal-disconnected", { node: newId, issues: island });

  const runs = await openDetails(panel, "Duct and pipe runs");
  await press(runs.getByRole("button", { name: "Add sample run" }));
  await choose(runs.getByLabel("Run 3 to"), newId);
  const connected = await issuesOf(panel);
  assert.ok(!connected.includes(`${newId}: disconnected`), `a run from AHU-1 must connect the terminal: ${connected.join(" | ")}`);
  check("terminal-connected", { issues: connected });

  await choose(runs.getByLabel("Run 3 service"), "pipe");
  const wrongService = await issuesOf(panel);
  const pipeRunId = (await runs.locator("fieldset > legend").nth(2).innerText()).trim();
  assert.ok(wrongService.includes(`${pipeRunId}: service`), `a pipe between air equipment and a diffuser must be the wrong service: ${wrongService.join(" | ")}`);
  check("pipe-run-wrong-service", { run: pipeRunId, issues: wrongService });
  await shotAt("topology-02-wrong-service.png", `Run ${pipeRunId} set to pipe: service fault`, panel.locator("ul.hvac-issues > li", { hasText: `${pipeRunId}: service` }).first());
  await choose(runs.getByLabel("Run 3 service"), "duct");
  // A pipe is round; back on duct service the run stays round until it is set rectangular again.
  await choose(runs.getByLabel("Run 3 shape"), "rectangular");
  await type(runs.getByLabel("edges 3 Ceiling void (m)"), "0.5");

  // 2. H-02: size, ceiling void and elevation rules.
  await type(runs.getByLabel("edges 2 Width or diameter (m)"), "0.4");
  await type(runs.getByLabel("edges 2 Height (m)"), "0.3");
  await type(runs.getByLabel("edges 1 Ceiling void (m)"), "0.5");
  await type(nodes.getByLabel("nodes 1 Elevation (m)"), "3.4");
  await type(nodes.getByLabel("nodes 2 Elevation (m)"), "3.4");
  const fixed = await issuesOf(panel);
  assert.deepEqual(fixed, [], `every fault must clear once its cause is fixed: ${fixed.join(" | ")}`);
  assert.match(await panel.locator('section[aria-label="HVAC coordination result"]').innerText(), /No issues detected by the bounded network checks/);
  check("rules-clear-when-fixed", { issues: fixed });
  await shotAt("topology-03-rules-cleared.png", "S-2 400x300, S-1 void 0.5 m, AHU-1 and J-1 at 3.4 m: beam, plenum and transition cleared", panel.locator('section[aria-label="HVAC coordination result"] h4'));

  // 2b. Fitting rules: J-1 becomes a declared elbow with a cited 0.4 m radius (GR-1 raised to
  // 3.4 m so the turn is level); then a 10 m radius that would swallow its runs is refused as a
  // fitting fault; then back to 0.4 m.
  await type(nodes.getByLabel("nodes 3 Elevation (m)"), "3.4");
  await choose(nodes.getByLabel("Node 2 type"), "elbow");
  await type(nodes.getByLabel("Node 2 fitting reference"), "QA synthetic fitting sheet, revision A");
  await type(nodes.getByLabel("Node 2 fitting dimension"), "0.4");
  // The elbow's conservative bounding box (0.57 m tall for this 0.3 m duct, by design) exceeds
  // the smaller ceiling void of its runs: a fitting fault until both voids are 0.6 m.
  const tooLow = await issuesOf(panel);
  assert.deepEqual(tooLow, ["J-1: fitting-plenum"], `the elbow must be checked against the ceiling void: ${tooLow.join(" | ")}`);
  check("elbow-against-ceiling-void", { issues: tooLow });
  await type(runs.getByLabel("edges 1 Ceiling void (m)"), "0.6");
  await type(runs.getByLabel("edges 2 Ceiling void (m)"), "0.6");
  const elbow = await issuesOf(panel);
  const fittingRow = async () => panel.locator('section[aria-label="HVAC coordination result"] table', { has: page.locator('caption:text-is("Declared coordination fittings")') }).locator("tbody tr").first().locator("th, td").allInnerTexts();
  assert.deepEqual(elbow, [], `a cited 0.4 m elbow must coordinate cleanly: ${elbow.join(" | ")}`);
  const elbowCells = await fittingRow();
  assert.equal(elbowCells[0], "J-1");
  check("elbow-coordinated", { issues: elbow, fitting: elbowCells });
  await type(nodes.getByLabel("Node 2 fitting dimension"), "10");
  const tooBig = await issuesOf(panel);
  await shotAt("topology-03b-fitting-refused.png", "J-1 elbow radius 10 m: fitting fault", panel.locator("ul.hvac-issues"));
  assert.ok(tooBig.includes("J-1: fitting"), `an elbow radius that consumes its runs must be a fitting fault: ${tooBig.join(" | ")}`);
  check("oversized-elbow-refused", { issues: tooBig });
  await type(nodes.getByLabel("Node 2 fitting dimension"), "0.4");
  const settled = await issuesOf(panel);
  assert.deepEqual(settled, []);
  await shotAt("topology-03c-elbow.png", "J-1 elbow 0.4 m from a cited sheet: in the fitting schedule, no issues", panel.locator('section[aria-label="HVAC coordination result"] table', { has: page.locator('caption:text-is("Declared coordination fittings")') }));

  // 3. Persistence across a reload, and in a saved sealed record.
  await page.reload();
  panel = await openHvac();
  const nodesAgain = await openDetails(panel, "Equipment and terminals");
  assert.equal(await nodesAgain.getByLabel("nodes 1 Elevation (m)").inputValue(), "3.4");
  assert.equal(await nodesAgain.getByLabel("nodes 4 id").inputValue(), newId);
  assert.equal(await nodesAgain.getByLabel("Node 2 type").inputValue(), "elbow");
  assert.equal(await nodesAgain.getByLabel("Node 2 fitting dimension").inputValue(), "0.4");
  const reloaded = await issuesOf(panel);
  assert.deepEqual(reloaded, settled, "the review after a reload must equal the review before it");
  const elbowAfter = await fittingRow();
  assert.deepEqual(elbowAfter, elbowCells, "the fitting schedule after a reload must equal the one before it");
  check("review-survives-reload", { issues: reloaded, fitting: elbowAfter });
  await press(panel.getByRole("button", { name: "Prepare sealed draft package" }));
  const sealed = panel.locator('section[aria-label="Sealed HVAC draft package"]');
  await sealed.waitFor();
  await press(sealed.getByRole("button", { name: "Save draft record" }));
  await panel.locator('details[aria-label="Saved HVAC records"]').waitFor();
  await page.reload();
  panel = await openHvac();
  const saved = panel.locator('details[aria-label="Saved HVAC records"]');
  await saved.waitFor();
  assert.match(await saved.locator("summary").innerText(), /Saved HVAC records \(1\)/);
  if (!(await saved.evaluate((e) => e.open))) await press(saved.locator("> summary"));
  check("saved-record-survives-reload", { summary: await saved.locator("summary").innerText() });
  await shotAt("topology-04-saved-record.png", "After a second reload: Saved HVAC records (1)", saved);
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
writeFileSync(join(browserDir, expectRed ? "hvac-topology-red.json" : "hvac-topology.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
