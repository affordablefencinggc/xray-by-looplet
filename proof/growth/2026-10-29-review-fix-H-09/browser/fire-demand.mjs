// H-09 re-run copy (w-services, 2026-10-29) of proof/growth/2026-10-28-fire-demand/browser/fire-demand.mjs, after Codex A's
// review finding 3 (a review could be recorded with a basis and no figures). One step is added first: on the fresh worksheet the
// basis alone is stated and Record review is pressed; it must be refused in words and no review record kept; the basis is then
// cleared and the original journey runs unchanged.
//
// H-09 browser journey (w-services, 2026-10-28). Headless installed Chrome, a fresh on-disk
// profile per viewport, desktop 1280x800 and tablet 834x1112, real pointer clicks (Playwright
// locator clicks) and real keyboard input (fill). Each capture is taken before its assertion, so
// an expected-red run pictures what it failed on.
//
// The journey on the fire worksheet: zone Z1 100 m2 with heads of 60 and 40 m2; demand 5 mm/min
// over 72 m2 (360 L/min, 6 L/s) plus a 2 L/s hose allowance against 7.99 L/s available, with no
// design basis (short of the 8 L/s demand, basis not stated); the basis stated and 10 L/s
// available (covers); a typed review recorded (reviewed); the edition changed (review out of
// date); a reload (the draft, the basis and the review record come back, still out of date); the
// edition put back (reviewed again, because the review is bound to the exact figures and basis).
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
  schema: "xray.fire.demand/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/fire"]) },
  input: "Playwright locator clicks (trusted mouse events at the control) and keyboard fill; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
const squash = (t) => t.replace(/\s+/g, " ").trim();
let currentContext = null;

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-fire-demand-")), {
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
    if (target) { await target.evaluate((e) => e.scrollIntoView({ block: "center", inline: "nearest" })); await page.waitForTimeout(300); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(80); };
  let form;
  const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
  const operand = async (scope, label, value, ref) => { await fill(scope.getByLabel(label, { exact: true }), value); await fill(scope.getByLabel(`${label} source reference`, { exact: true }), ref); };
  const openWorksheet = async () => {
    await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor();
    if (!(await workbench.evaluate((e) => e.open))) await press(workbench.locator("> summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("fire");
    form = workbench.locator("form[data-fire-worksheet]");
    await form.waitFor();
  };
  const calculate = async () => { await press(form.getByRole("button", { name: "Calculate fire draft", exact: true })); await form.locator('[data-fire-section="demand"]').waitFor(); };
  const demandText = async () => squash(await form.locator('[data-fire-section="demand"]').innerText());
  const demandSection = () => form.locator('[data-fire-section="demand"]');

  await page.goto(baseUrl);
  await openWorksheet();

  // 0. (Codex A review finding 3) A basis with no figures cannot be reviewed: the button refuses in words and no review is kept.
  const basis0 = section("Design basis"), review0 = section("Review");
  await fill(basis0.getByLabel("Standard", { exact: true }), "QA synthetic sprinkler standard");
  await fill(basis0.getByLabel("Edition", { exact: true }), "Edition 3 (2025)");
  await fill(basis0.getByLabel("Jurisdiction", { exact: true }), "QA synthetic state");
  await fill(review0.getByLabel("Reviewer (typed, not verified)", { exact: true }), "QA Reviewer (typed, not verified)");
  await fill(review0.getByLabel("Review date", { exact: true }), "2026-10-28");
  await press(review0.getByRole("button", { name: "Record review of these figures", exact: true }));
  const refusal = review0.getByRole("alert");
  await refusal.waitFor({ timeout: 5000 }).catch(() => {});
  await shotAt("fire-00-basis-only-review-refused.png", "Expected: a basis with no figures cannot be reviewed; Enter the figures before recording a review.", review0);
  const refusalText = (await refusal.count()) ? squash(await refusal.innerText()) : "";
  const keptRecords = await form.locator("[data-fire-review-record]").count();
  assert.equal(refusalText, "Enter the figures before recording a review.", `the review of a basis alone is refused: "${refusalText}"`);
  assert.equal(keptRecords, 0, "no review record is kept");
  check("basis-only-review-refused", { text: refusalText, keptRecords });
  for (const label of ["Standard", "Edition", "Jurisdiction"]) await fill(basis0.getByLabel(label, { exact: true }), "");

  // 1. Coverage: Z1 100 m2, heads 60 + 40 m2.
  const z1 = section("Zone 1");
  await fill(z1.getByLabel("Zone", { exact: true }), "Z1");
  await operand(z1, "Zone area (m2)", "100", "QA synthetic floor plan");
  for (const [index, id, coverage] of [[1, "H1", "60"], [2, "H2", "40"]]) {
    await press(form.getByRole("button", { name: "Add head", exact: true }));
    const row = section(`Head ${index}`);
    await fill(row.getByLabel("Head", { exact: true }), id);
    await fill(row.getByLabel("Head zone", { exact: true }), "Z1");
    await operand(row, "Head coverage (m2)", coverage, "QA synthetic head data sheet");
  }

  // 2. Demand with no basis, against too little supply.
  const demand = section("Sprinkler and hose demand");
  await operand(demand, "Design density (mm/min)", "5", "QA synthetic design brief, hazard table");
  await operand(demand, "Area of operation (m2)", "72", "QA synthetic design brief");
  await operand(demand, "Hose allowance (L/s, optional)", "2", "QA synthetic hydrant brief");
  await operand(demand, "Available flow (L/s, optional)", "7.99", "QA synthetic flow test, 2026-10-01");
  await shotAt("fire-01-demand-inputs.png", "Demand inputs: 5 mm/min over 72 m2, 2 L/s hose, 7.99 L/s available; no basis", demand);
  await calculate();
  const short = await demandText();
  await shotAt("fire-02-short-no-basis.png", "Expected: 360 L/min (6 L/s), total 8 L/s, short of the demand, design basis not stated", demandSection());
  assert.match(short, /Design basis: not stated\./);
  assert.match(short, /Sprinkler demand 360 L\/min \(6 L\/s\)/);
  assert.match(short, /Total demand 8 L\/s/);
  assert.match(short, /Supply against demand Short of the demand/);
  assert.match(short, /The available flow of 7\.99 L\/s is less than the demand of 8 L\/s\./);
  assert.match(short, /No standard, edition and jurisdiction is stated, so these figures are not tied to a design basis\./);
  check("short-and-basis-not-stated", { text: short });

  // 3. The basis stated, 10 L/s available.
  const basis = section("Design basis");
  await fill(basis.getByLabel("Standard", { exact: true }), "QA synthetic sprinkler standard");
  await fill(basis.getByLabel("Edition", { exact: true }), "Edition 3 (2025)");
  await fill(basis.getByLabel("Jurisdiction", { exact: true }), "QA synthetic state");
  await fill(demand.getByLabel("Available flow (L/s, optional)", { exact: true }), "10");
  await calculate();
  const covers = await demandText();
  assert.match(covers, /Worked to QA synthetic sprinkler standard, Edition 3 \(2025\), QA synthetic state \(as you state it\)\./);
  assert.match(covers, /Supply against demand Covers the demand/);
  assert.match(covers, /Not reviewed\./);
  check("basis-kept-and-supply-covers", { text: covers });

  // 4. A typed review of exactly these figures.
  const review = section("Review");
  await fill(review.getByLabel("Reviewer (typed, not verified)", { exact: true }), "QA Reviewer (typed, not verified)");
  await fill(review.getByLabel("Review date", { exact: true }), "2026-10-28");
  await press(review.getByRole("button", { name: "Record review of these figures", exact: true }));
  const reviewed = await demandText();
  await shotAt("fire-03-reviewed.png", "Expected: worked to Edition 3, covers, reviewed by QA Reviewer on 2026-10-28", demandSection());
  assert.match(reviewed, /Reviewed by QA Reviewer \(typed, not verified\) on 2026-10-28, against the figures and basis above\./);
  check("reviewed", { text: reviewed });

  // 5. A different edition: the review no longer applies.
  await fill(basis.getByLabel("Edition", { exact: true }), "Edition 4 (2027)");
  await calculate();
  const stale = await demandText();
  await shotAt("fire-04-edition-changed.png", "Expected: edition changed to 4, review out of date", demandSection());
  assert.match(stale, /Worked to QA synthetic sprinkler standard, Edition 4 \(2027\)/);
  assert.match(stale, /Review out of date: QA Reviewer \(typed, not verified\) on 2026-10-28 reviewed different figures or a different basis\./);
  assert.match(stale, /The review by QA Reviewer \(typed, not verified\) on 2026-10-28 was of different figures or a different basis\. Review again\./);
  check("edition-change-puts-review-out-of-date", { text: stale });

  // 6. Reload: the basis, the demand and the review record come back; the edition put back
  // brings the review back, because it is bound to the exact figures and basis.
  await page.reload();
  await openWorksheet();
  assert.equal(await section("Design basis").getByLabel("Edition", { exact: true }).inputValue(), "Edition 4 (2027)");
  assert.equal(await section("Sprinkler and hose demand").getByLabel("Design density (mm/min)", { exact: true }).inputValue(), "5");
  assert.match(await form.locator("[data-fire-review-record]").innerText(), /Last review recorded: QA Reviewer \(typed, not verified\) on 2026-10-28\./);
  await calculate();
  assert.match(await demandText(), /Review out of date/);
  await fill(section("Design basis").getByLabel("Edition", { exact: true }), "Edition 3 (2025)");
  await calculate();
  const back = await demandText();
  await shotAt("fire-05-after-reload-reviewed.png", "After a reload, edition put back to 3: reviewed again", demandSection());
  assert.match(back, /Reviewed by QA Reviewer \(typed, not verified\) on 2026-10-28/);
  check("survives-reload-and-review-follows-the-figures", { text: back });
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
writeFileSync(join(browserDir, expectRed ? "fire-demand-red.json" : "fire-demand.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
