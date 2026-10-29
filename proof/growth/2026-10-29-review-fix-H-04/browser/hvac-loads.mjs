// H-04 re-run copy (w-services, 2026-10-29) of proof/growth/2026-10-28-hvac-loads/browser/hvac-loads.mjs, after Codex A's
// review finding 2 (the cooling benchmark row printed the heating benchmark's source). Changes: the heating benchmark, the
// cooling benchmark and the tolerance are cited to three different sources, and each comparison row must print its own
// benchmark's source and the tolerance's source; the cooling row must not carry the heating source. Everything else is unchanged.
//
// H-04 browser journey (w-services, 2026-10-28). Headless installed Chrome, a fresh on-disk
// profile per viewport, desktop 1280x800 and tablet 834x1112, real pointer clicks (Playwright
// locator clicks) and real keyboard input (fill). Each capture is taken before its assertion.
//
// On the HVAC worksheet's Heating and cooling loads: weather 1 C winter and 34 C summer, air
// heat capacity 1.2 J/(L.K); zone Z1 at 21 C winter and 24 C summer indoors with a 50 m2 wall at
// U 0.5, a 10 m2 window at U 3 and a 60 m2 roof at U 0.25 (UA 70 W/K), 30 L/s ventilation, 500 W
// internal and 400 W solar gains. Heating 1400 + 720 = 2120 W; sensible cooling 700 + 360 + 900
// = 1960 W. Against a cited benchmark of 2100 W and 1800 W within 2 per cent: heating matches,
// cooling differs by 8.89 per cent. A 22 C winter design temperature gives no heating load and
// says so. After a reload the inputs come back and give the same loads.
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
  schema: "xray.hvac.loads/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/hvac"]) },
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
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-hvac-loads-")), {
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
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
  let loads;
  const operand = async (label, value, ref) => { await fill(loads.getByLabel(label, { exact: true }), value); await fill(loads.getByLabel(`${label} source reference`, { exact: true }), ref); };
  const openLoads = async () => {
    await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor();
    if (!(await workbench.evaluate((e) => e.open))) await press(workbench.locator("> summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("hvac");
    loads = workbench.locator('section[aria-label="Heating and cooling loads"]');
    await loads.waitFor();
  };
  const calculate = async () => { await press(loads.getByRole("button", { name: "Calculate loads", exact: true })); };
  const result = () => loads.locator('section[aria-label="Heating and cooling load result"]');
  const zoneRow = async () => (await result().locator("table", { has: page.locator('caption:text-is("Sensible loads per zone (W)")') }).locator("tbody tr").first().locator("th, td").allInnerTexts());

  await page.goto(baseUrl);
  await openLoads();
  await operand("Winter outdoor design temperature (C)", "1", "QA synthetic weather file");
  await operand("Summer outdoor design temperature (C)", "34", "QA synthetic weather file");
  await operand("Air heat capacity (J per litre per K)", "1.2", "QA synthetic air property");
  await press(loads.getByRole("button", { name: "Add load zone", exact: true }));
  await fill(loads.getByLabel("Load zone 1 name", { exact: true }), "Z1");
  await operand("Load zone 1 winter indoor (C)", "21", "QA synthetic design brief");
  await operand("Load zone 1 summer indoor (C)", "24", "QA synthetic design brief");
  for (const [index, name, area, u] of [[1, "Wall", "50", "0.5"], [2, "Window", "10", "3"], [3, "Roof", "60", "0.25"]]) {
    if (index > 1) await press(loads.getByRole("button", { name: "Add element to load zone 1", exact: true }));
    await fill(loads.getByLabel(`Load zone 1 element ${index} name`, { exact: true }), name);
    await operand(`Load zone 1 element ${index} area (m2)`, area, "QA synthetic plan areas");
    await operand(`Load zone 1 element ${index} U-value (W/m2K)`, u, "QA synthetic U-value schedule");
  }
  await operand("Load zone 1 ventilation (L/s, optional)", "30", "QA synthetic design brief");
  await operand("Load zone 1 internal gains (W, optional)", "500", "QA synthetic design brief");
  await operand("Load zone 1 solar gains (W, optional)", "400", "QA synthetic design brief");
  await operand("Load zone 1 benchmark heating (W, optional)", "2100", "QA synthetic winter benchmark A");
  await operand("Load zone 1 benchmark cooling (W, optional)", "1800", "QA synthetic summer benchmark B");
  await operand("Load zone 1 benchmark tolerance (%)", "2", "QA synthetic tolerance note");
  await shotAt("loads-01-inputs.png", "Zone Z1 elements, ventilation, gains and benchmark entered", loads.getByLabel("Load zone 1 element 3 U-value (W/m2K)", { exact: true }));

  // 1. The loads and the benchmark comparison.
  await calculate();
  await result().waitFor();
  const row = await zoneRow();
  await shotAt("loads-02-zone-loads.png", "Expected: UA 70, heating 1400 + 720 = 2120 W, cooling 700 + 360 + 900 = 1960 W", result().locator("table").first());
  assert.deepEqual(row, ["Z1", "70", "20", "1400", "720", "2120", "10", "700", "360", "900", "1960"], `zone row: ${row.join(" | ")}`);
  check("zone-loads", { row });
  const bench = squash(await result().locator("table", { has: page.locator('caption:text-is("Against the benchmark")') }).innerText());
  await shotAt("loads-03-benchmark.png", "Expected: heating matches 2100 W (0.95%), cooling differs from 1800 W by 8.89%", result().locator("table", { has: page.locator('caption:text-is("Against the benchmark")') }));
  // The source column is at the right of a horizontally scrolling table: scroll it there with a real horizontal wheel over the table.
  const benchRegion = result().locator('[role="region"][aria-label="Benchmark comparison, scroll horizontally"]');
  const regionBox = await benchRegion.boundingBox();
  await page.mouse.move(regionBox.x + regionBox.width / 2, regionBox.y + regionBox.height / 2);
  await page.mouse.wheel(2000, 0);
  await page.waitForTimeout(400);
  run.benchRegionScrollLeft = await benchRegion.evaluate((e) => e.scrollLeft);
  await shotAt("loads-03b-benchmark-sources.png", "Scrolled right: heating row cites QA synthetic winter benchmark A, cooling row QA synthetic summer benchmark B");
  const benchRows = (await result().locator("table", { has: page.locator('caption:text-is("Against the benchmark")') }).locator("tbody tr").allInnerTexts()).map(squash);
  run.benchRows = benchRows;
  assert.equal(benchRows.length, 2, `two comparison rows: ${benchRows.join(" | ")}`);
  assert.equal(benchRows[0], "Z1 Heating 2120 2100 0.95% 2% (QA synthetic tolerance note) Matches QA synthetic winter benchmark A");
  assert.equal(benchRows[1], "Z1 Cooling 1960 1800 8.89% 2% (QA synthetic tolerance note) Differs QA synthetic summer benchmark B");
  assert.ok(!benchRows[1].includes("winter benchmark A"), "the cooling row does not carry the heating benchmark's source");
  assert.match(squash(await result().innerText()), /Zone Z1: the computed cooling load of 1960 W differs from the benchmark 1800 W by 8\.89%, outside the 2% tolerance\./);
  check("benchmark-compared", { bench });

  // 2. A winter design temperature above indoor: no heating load, said in words.
  await fill(loads.getByLabel("Winter outdoor design temperature (C)", { exact: true }), "22");
  await calculate();
  const noHeat = squash(await result().innerText());
  await shotAt("loads-04-no-heating.png", "Winter design 22 C above indoor 21 C: no heating load", result());
  assert.match(noHeat, /Zone Z1: the winter design temperature \(22 C\) is not below the indoor temperature \(21 C\), so there is no heating load to work out\./);
  assert.equal((await zoneRow())[5], "None");
  check("no-heating-said", {});

  // 3. Back to 1 C, reload: the inputs come back and give the same loads.
  await fill(loads.getByLabel("Winter outdoor design temperature (C)", { exact: true }), "1");
  await page.reload();
  await openLoads();
  assert.equal(await loads.getByLabel("Load zone 1 element 2 name", { exact: true }).inputValue(), "Window");
  await calculate();
  await result().waitFor();
  const again = await zoneRow();
  assert.deepEqual(again, row);
  check("survives-reload", { row: again });
  await shotAt("loads-05-after-reload.png", "After a reload: the same zone loads", result().locator("table").first());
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
writeFileSync(join(browserDir, expectRed ? "hvac-loads-red.json" : "hvac-loads.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
