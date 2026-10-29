// S-14 re-run copy (w-services, 2026-10-29) of proof/growth/2026-10-28-structural-report/browser/structural-report.mjs, after
// Codex A's review finding 4 (the record said a mass case is mass x gravity "in N" while it reports kN). Added: a mass load case
// M1 (1000 kg at a supplied 9.81 m/s2, kN) in combination C1 at factor 1. The record on screen must state the division by 1000
// into kN, and the downloaded report must show the case as 9810 N = 9.81 kN and C1 as 9.81 kN. Everything else is unchanged.
//
// S-14 browser journey (w-services, 2026-10-28). Headless installed Chrome, a fresh on-disk
// profile per viewport, desktop 1280x800 and tablet 834x1112, real pointer clicks (Playwright
// locator clicks) and real keyboard input (fill). Each capture is taken before its assertion.
//
// On the structural worksheet: section UC (23.4 kg/m), members M1 3.2 m and M2 4.8 m. Calculate:
// the calculation record names the worksheet version, the member schedule ruleset, its equations
// and units, and reads Not checked. A typed check is recorded: Checked by. M2 changed to 4.9 m and
// recalculated: Check out of date. Back to 4.8 m: Checked by again. The downloaded report holds
// the inputs with sources, the equations, units, versions, results and the checker. After a
// reload the check record is still there.
//
// --expect-red: the run passes only if every viewport fails (used with the fix broken).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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
  schema: "xray.structural.report/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/structural"]) },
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
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-structural-report-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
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
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
  let form;
  const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
  const operand = async (scope, label, value, ref) => { await fill(scope.getByLabel(label, { exact: true }), value); await fill(scope.getByLabel(`${label} source reference`, { exact: true }), ref); };
  const openWorksheet = async () => {
    await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor();
    if (!(await workbench.evaluate((e) => e.open))) await press(workbench.locator("> summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("structural");
    form = workbench.locator("form[data-structural-worksheet]");
    await form.waitFor();
  };
  const calculate = async () => { await press(form.getByRole("button", { name: "Calculate structural draft", exact: true })); await form.locator("[data-structural-record]").waitFor(); };
  const status = async () => squash(await form.locator("[data-structural-check-status]").innerText());

  await page.goto(baseUrl);
  await openWorksheet();
  const uc = section("Section 1");
  await fill(uc.getByLabel("Section", { exact: true }), "UC");
  await fill(uc.getByLabel("Description", { exact: true }), "Universal column");
  await operand(uc, "Mass per metre (kg/m, optional)", "23.4", "QA synthetic section table, revision A");
  for (const [index, id, length] of [[1, "M1", "3.2"], [2, "M2", "4.8"]]) {
    await press(form.getByRole("button", { name: "Add member", exact: true }));
    const row = section(`Member ${index}`);
    await fill(row.getByLabel("Member", { exact: true }), id);
    await fill(row.getByLabel("Section used", { exact: true }), "UC");
    await operand(row, "Length (m)", length, "QA synthetic frame drawing");
  }
  // (Codex A review finding 4) A mass load case: 1000 kg at a supplied gravity of 9.81 m/s2, in combination C1 at factor 1.
  await press(form.getByRole("button", { name: "Add load case", exact: true }));
  const m1 = section("Load case 1");
  await fill(m1.getByLabel("Load case", { exact: true }), "M1");
  await fill(m1.getByLabel("Load case description", { exact: true }), "Plant mass");
  await fill(m1.getByLabel("Load case unit", { exact: true }), "kN");
  await fill(m1.getByLabel("Load case mass (kg)", { exact: true }), "1000");
  await fill(m1.getByLabel("Load case gravity (m/s2)", { exact: true }), "9.81");
  await fill(m1.getByLabel("Load case source reference", { exact: true }), "QA synthetic plant schedule");
  await press(form.getByRole("button", { name: "Add combination", exact: true }));
  await fill(section("Combination 1").getByLabel("Combination", { exact: true }), "C1");
  await fill(section("Combination 1").getByLabel("Combination description", { exact: true }), "Plant only");
  await press(form.getByRole("button", { name: "Add factor", exact: true }));
  const f1 = section("Factor 1");
  await fill(f1.getByLabel("Factor combination", { exact: true }), "C1");
  await fill(f1.getByLabel("Factor load case", { exact: true }), "M1");
  await operand(f1, "Factor value", "1", "QA synthetic basis");

  // 1. The record after calculating: version, ruleset, equations, units; not checked.
  await calculate();
  const record = squash(await form.locator("[data-structural-record]").innerText());
  await shotAt("report-01-record.png", "Calculation record: worksheet version, member schedule ruleset, equations, units, Not checked", form.locator("[data-structural-record]"));
  assert.match(record, /Worksheet version x-ray-structural-worksheet-1 \(2026-10-28\)\./);
  assert.match(record, /Member schedule \(ruleset structural-member-schedule-v1\)/);
  assert.match(record, /mass \(kg\) = total length \(m\) x mass per metre \(kg\/m\)/);
  assert.match(record, /Units: length: m; mass per metre: kg\/m; mass: kg\./);
  assert.match(record, /Not checked\./);
  check("record-shown", { record });
  // The load combinations record states how a mass case becomes the kN it reports.
  const loadRecord = form.locator("[data-structural-record]").getByText("Load combinations (ruleset structural-load-combinations-v1)", { exact: false }).first();
  await shotAt("report-01b-mass-case-in-kn.png", "Expected: a mass case's value (kN) = mass (kg) x gravity (m/s2) / 1000; units: a mass case: kN", loadRecord);
  for (const part of ["Load combinations (ruleset structural-load-combinations-v1)", "a mass case's value (kN) = mass (kg) x gravity (m/s2) / 1000 (mass x gravity is in N; 1 kN = 1000 N)", "a mass case: kN (mass x gravity in N, divided by 1000)"])
    assert.ok(record.includes(part), `the record shows: ${part}`);
  assert.ok(!record.includes("gravity (m/s2), in N"), "no equation leaves a mass case in N");
  check("mass-case-conversion-shown", {});

  // 2. A typed check of these inputs.
  const box = section("Check record");
  await fill(box.getByLabel("Checked by (typed, not verified)", { exact: true }), "QA Checker (typed, not verified)");
  await fill(box.getByLabel("Check date", { exact: true }), "2026-10-28");
  await press(box.getByRole("button", { name: "Record check of these inputs", exact: true }));
  const checked = await status();
  await shotAt("report-02-checked.png", "Expected: Checked by QA Checker on 2026-10-28, against these exact inputs", form.locator("[data-structural-record]"));
  assert.match(checked, /Checked by QA Checker \(typed, not verified\) on 2026-10-28, against these exact inputs\./);
  check("checked", { status: checked });

  // 3. A changed input puts the check out of date; undoing the change restores it.
  await fill(section("Member 2").getByLabel("Length (m)", { exact: true }), "4.9");
  await calculate();
  const stale = await status();
  await shotAt("report-03-out-of-date.png", "Expected: M2 changed to 4.9 m, check out of date", form.locator("[data-structural-record]"));
  assert.match(stale, /Check out of date: QA Checker \(typed, not verified\) on 2026-10-28 checked different inputs\. Check again\./);
  check("change-puts-check-out-of-date", { status: stale });
  await fill(section("Member 2").getByLabel("Length (m)", { exact: true }), "4.8");
  await calculate();
  assert.match(await status(), /Checked by QA Checker/);

  // 4. The downloaded report.
  const [download] = await Promise.all([page.waitForEvent("download"), press(form.getByRole("button", { name: "Download calculation report", exact: true }))]);
  const reportPath = join(runDir, "structural-calculation-record.txt");
  await download.saveAs(reportPath);
  const report = readFileSync(reportPath, "utf8");
  for (const part of ["Worksheet version: x-ray-structural-worksheet-1 (2026-10-28)", "Ruleset: structural-member-schedule-v1", "Section UC (Universal column): mass per metre 23.4 kg/m [QA synthetic section table, revision A]",
    "Member M2: section UC, length 4.8 m [QA synthetic frame drawing]", "mass (kg) = total length (m) x mass per metre (kg/m)", "UC: 2 members, total 8 m, order 8 m, mass 187.2 kg",
    "Reviewed by QA Checker (typed, not verified) on 2026-10-28 (typed name, not a verified sign-in), against these exact inputs.",
    "Ruleset: structural-load-combinations-v1", "Case M1 (Plant mass): mass 1000 kg x gravity 9.81 m/s2 = 9810 N = 9.81 kN [QA synthetic plant schedule]",
    "Combination C1: case M1 x factor 1 [QA synthetic basis]", "C1: 9.81 kN",
    "a mass case's value (kN) = mass (kg) x gravity (m/s2) / 1000 (mass x gravity is in N; 1 kN = 1000 N)"]) assert.ok(report.includes(part), `report is missing: ${part}`);
  run.report = { file: `${runsName}/${spec.name}/structural-calculation-record.txt`, bytes: report.length, sha256: sha(report) };
  check("report-downloaded", { lines: report.split("\n").length });

  // 5. Reload: the check record is kept.
  await page.reload();
  await openWorksheet();
  assert.match(await form.locator("[data-structural-check-record]").innerText(), /Last check recorded: QA Checker \(typed, not verified\) on 2026-10-28\./);
  await calculate();
  assert.match(await status(), /Checked by QA Checker/);
  check("check-survives-reload", {});
  await shotAt("report-04-after-reload.png", "After a reload: still checked by QA Checker", form.locator("[data-structural-record]"));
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
writeFileSync(join(browserDir, expectRed ? "structural-report-red.json" : "structural-report.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
