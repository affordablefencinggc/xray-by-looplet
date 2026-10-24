// N-14 acceptance (bounded test-result import): a CSV of synthetic test results is pasted or uploaded into the electrical test records section.
// A bad file is refused in sentences naming the lines and imports nothing; a good file imports every row with its file and line as the source;
// the handover check judges the imported rows exactly as typed ones. Real pointer events and a real file chooser at desktop 1280x800 and tablet 834x1112.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.n14.test-result-import/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/electrical", "src/studio/industries/draftStorage.ts", "src/studio/industries/IndustryDraftWorkbench.tsx"]),
  },
  input: "Playwright locator clicks, which dispatch trusted mouse events at the control's position; no touch or tap events; an isolated on-disk persistent profile in installed Chrome.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-electrical-profile-"));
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
  const shot = async (file, label, target, block = "start") => {
    if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(250); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); await page.waitForTimeout(80); };
  let form;
  const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
  const addRow = async (buttonName, legend) => {
    await press(form.getByRole("button", { name: buttonName, exact: true }));
    const added = section(legend);
    await added.waitFor({ timeout: 20_000 });
    return added;
  };
  const openWorksheet = async () => {
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor({ timeout: 20_000 });
    const open = await workbench.evaluate((el) => el.hasAttribute("open"));
    if (!open) await press(workbench.locator("> summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
    form = workbench.locator("form[data-electrical-worksheet]");
    await form.waitFor();
    return workbench;
  };
  const calculate = async () => { await press(form.getByRole("button", { name: "Calculate electrical draft", exact: true })); };
  const sectionText = async (name) => (await form.locator(`[data-electrical-section="${name}"]`).innerText()).replace(/\s+/g, " ");

  await page.goto(baseUrl);
  await settle();
  await openWorksheet();
  const operand = async (scope, label, value, ref) => {
    await fill(scope.getByLabel(label, { exact: true }), value);
    await fill(scope.getByLabel(label + " source reference", { exact: true }), ref);
  };
  // The project's required tests and its instrument (typed, as before).
  for (const [n, circuit] of [[1, "C1"], [2, "C2"]]) {
    const req = await addRow("Add required test", "Required test " + n);
    await fill(req.getByLabel("Circuit", { exact: true }), circuit);
    await fill(req.getByLabel("Test", { exact: true }), "insulation");
    await fill(req.getByLabel("Unit", { exact: true }), "MOhm");
    await operand(req, "Limit", "1", "QA synthetic project test schedule");
  }
  const inst = await addRow("Add instrument", "Instrument 1");
  await fill(inst.getByLabel("Instrument", { exact: true }), "I1");
  await fill(inst.getByLabel("Calibration due (YYYY-MM-DD)", { exact: true }), "2026-12-31");

  const box = form.locator("[data-test-result-import]");
  const status = box.locator("[data-test-import-status]");
  const csv = box.getByLabel("Test results CSV (paste)", { exact: true });
  const resultRows = () => form.locator('fieldset:has(> legend:text-matches("^Test result [0-9]+$"))');
  const HEAD = "circuit,test,value,unit,date,instrument id";
  const GOOD = [HEAD, "C1,insulation,20,MOhm,2026-10-20,I1", "C2,insulation,0.5,MOhm,2026-10-20,I1"].join("\n");
  const BAD = [HEAD, "C1,insulation,20,MOhm,2026-10-20,I1", "C2,insulation,Unknown,MOhm,2026-10-20,I1", "C2,insulation,0.5,MOhm,20/10/2026,I1"].join("\n");

  // 1. A bad file is refused in plain sentences naming its lines, and nothing is imported.
  await fill(csv, BAD);
  await fill(box.getByLabel("Tested by for rows without a tester column", { exact: true }), "QA Tester");
  await press(box.getByRole("button", { name: "Import test results", exact: true }));
  assert.equal(await status.getAttribute("data-test-import-status"), "refused");
  const refused = (await status.innerText()).replace(/\s+/g, " ");
  assert.match(refused, /Line 3: the value "Unknown" is not a plain number, so the row was not imported\. Unknown is never turned into zero\./);
  assert.match(refused, /Line 4: the date "20\/10\/2026" is not a real date written YYYY-MM-DD\./);
  assert.match(refused, /Nothing was imported/);
  assert.equal(await resultRows().count(), 0, "no result row was added by a refused file");
  await shot("01-bad-file-refused.png", "A file with an Unknown value and a bad date is refused in sentences naming lines 3 and 4; nothing is imported", box);
  check("bad-file-refused", { sentences: refused.slice(0, 400) });

  // 2. A good file uploaded through a real file chooser imports every row with its file and line as the source.
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), box.getByLabel("Or upload a CSV file", { exact: true }).click({ force: true })]);
  await chooser.setFiles({ name: "synthetic-results.csv", mimeType: "text/csv", buffer: Buffer.from(GOOD) });
  await page.waitForFunction(() => document.querySelector("[data-test-result-import] textarea").value.includes("C2,insulation,0.5"), null, { timeout: 10_000 });
  await press(box.getByRole("button", { name: "Import test results", exact: true }));
  assert.equal(await status.getAttribute("data-test-import-status"), "imported");
  assert.match((await status.innerText()).replace(/\s+/g, " "), /Imported 2 test results from synthetic-results\.csv/);
  assert.equal(await resultRows().count(), 2);
  assert.equal(await section("Test result 1").getByLabel("Result", { exact: true }).inputValue(), "synthetic-results:line 2");
  assert.equal(await section("Test result 2").getByLabel("Measured value", { exact: true }).inputValue(), "0.5");
  assert.equal(await section("Test result 2").getByLabel("Tested by", { exact: true }).inputValue(), "QA Tester");
  await shot("02-good-file-imported.png", "A good file uploaded through a file chooser: two results imported into the same list as typed ones", section("Test result 1"));
  check("good-file-imported", { rows: 2 });

  // 3. The handover check judges them exactly as typed ones, and says where each came from.
  await calculate();
  const handover = await sectionText("test-handover");
  assert.match(handover, /Handover not complete/);
  assert.match(handover, /Test result synthetic-results:line 3: 0\.5 is not at least your limit of 1\./);
  assert.match(handover, /Imported results and where each came from/);
  assert.match(handover, /synthetic-results:line 2: Imported from synthetic-results\.csv, line 2/);
  assert.match(handover, /synthetic-results:line 3: Imported from synthetic-results\.csv, line 3/);
  assert.doesNotMatch(handover, /line 2: 20 is not/, "the 20 MOhm result passes");
  await shot("03-handover-judges-imported-rows.png", "The handover check fails the 0.5 MOhm imported result against the 1 MOhm limit, and names the file and line of each imported result", form.locator('[data-electrical-section="test-handover"]'));
  check("handover-judges-imported", { handover: handover.slice(0, 500) });

  // 4. The same file again is refused rather than doubled.
  const [again] = await Promise.all([page.waitForEvent("filechooser"), box.getByLabel("Or upload a CSV file", { exact: true }).click({ force: true })]);
  await again.setFiles({ name: "synthetic-results.csv", mimeType: "text/csv", buffer: Buffer.from(GOOD) });
  await page.waitForFunction(() => document.querySelector("[data-test-result-import] textarea").value.includes("C2,insulation,0.5"), null, { timeout: 10_000 });
  await press(box.getByRole("button", { name: "Import test results", exact: true }));
  assert.equal(await status.getAttribute("data-test-import-status"), "refused");
  assert.match((await status.innerText()).replace(/\s+/g, " "), /already in the list, so this file looks already imported/);
  assert.equal(await resultRows().count(), 2);
  check("same-file-refused", {});

  // 5. The imported rows and their source survive a reload.
  await page.reload();
  await settle();
  await openWorksheet();
  assert.equal(await resultRows().count(), 2);
  assert.equal(await section("Test result 1").getByLabel("Result", { exact: true }).inputValue(), "synthetic-results:line 2");
  await calculate();
  assert.match(await sectionText("test-handover"), /Imported from synthetic-results\.csv, line 3/);
  await shot("04-after-reload.png", "After a reload the imported results and their sources are still there", form.locator('[data-electrical-section="test-handover"]'));
  check("survives-reload", {});
  await context.close();
}

for (const spec of RUNS) await runOne(spec);
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
evidence.result = "PASS";
evidence.screenshots = evidence.runs.flatMap((r) => r.screenshots);
evidence.source.changes = evidence.source.srcChanges ?? "";
writeFileSync(join(browserDir, "n14-test-result-import.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
