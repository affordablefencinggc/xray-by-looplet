// N-02 and N-07 acceptance (bounded loads and board ways import): a CSV of synthetic circuit loads is pasted or uploaded into the electrical worksheet.
// A bad file is refused in sentences naming the lines and imports nothing; a good file adds loads and ways with their file and line as the source; the load
// schedule, board schedule and join judge them exactly as typed ones. Real pointer events and a real file chooser at desktop 1280x800 and tablet 834x1112.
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
  schema: "xray.n02-n07.load-board-import/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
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
  // Boards are still typed: DB-1 has 6 ways and DB-2 has 1.
  for (const [n, id, ways] of [[1, "DB-1", "6"], [2, "DB-2", "1"]]) {
    const board = await addRow("Add board", "Board " + n);
    await fill(board.getByLabel("Board", { exact: true }), id);
    await fill(board.getByLabel("Total ways", { exact: true }), ways);
    await fill(board.getByLabel("Source reference for the number of ways", { exact: true }), "QA synthetic board schedule");
  }
  const box = form.locator("[data-load-schedule-import]");
  const status = box.locator("[data-load-import-status]");
  const csv = box.getByLabel("Circuit loads CSV (paste)", { exact: true });
  const loadRows = () => form.locator('fieldset:has(> legend:text-matches("^Circuit load [0-9]+$"))');
  const wayRows = () => form.locator('fieldset:has(> legend:text-matches("^Circuit way [0-9]+$"))');
  const HEAD = "circuit,board,way,load kw,diversity";
  const GOOD = [HEAD, "C1,DB-1,1,2.5,0.8", "C2,DB-1,1,4,", "C3,DB-2,1,1.2,0.5", "C4,DB-9,2,3,0.7"].join("\n");
  const BAD = [HEAD, "C1,DB-1,1,2.5,0.8", "C2,DB-1,2,Unknown,", "C3,DB-1,x,1,0.5", "C4,DB-1,3,2,n/a"].join("\n");

  // 1. A bad file is refused in plain sentences naming its lines, and nothing is imported.
  await fill(csv, BAD);
  await press(box.getByRole("button", { name: "Import circuit loads", exact: true }));
  assert.equal(await status.getAttribute("data-load-import-status"), "refused");
  const refused = (await status.innerText()).replace(/\s+/g, " ");
  assert.match(refused, /Line 3: the load "Unknown" is not a plain number greater than zero, so the row was not imported\. Unknown is never turned into zero\./);
  assert.match(refused, /Line 4: the way "x" is not a whole number of 1 or more\./);
  assert.match(refused, /Line 5: the diversity "n\/a" is neither blank nor a plain number greater than zero\./);
  assert.match(refused, /Nothing was imported/);
  assert.equal(await loadRows().count(), 0, "no load was added by a refused file");
  assert.equal(await wayRows().count(), 0, "no way was added by a refused file");
  await shot("01-bad-file-refused.png", "A file with an Unknown load, a bad way and a bad diversity is refused in sentences naming lines 3, 4 and 5; nothing is imported", box);
  check("bad-file-refused", { sentences: refused.slice(0, 500) });

  // 2. A good file uploaded through a real file chooser adds a load and a way per row, each value sourced to its file and line.
  const upload = async () => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), box.getByLabel("Or upload a loads CSV file", { exact: true }).click({ force: true })]);
    await chooser.setFiles({ name: "synthetic-loads.csv", mimeType: "text/csv", buffer: Buffer.from(GOOD) });
    await page.waitForFunction(() => document.querySelector("[data-load-schedule-import] textarea").value.includes("C4,DB-9"), null, { timeout: 10_000 });
  };
  await upload();
  await press(box.getByRole("button", { name: "Import circuit loads", exact: true }));
  assert.equal(await status.getAttribute("data-load-import-status"), "imported");
  assert.match((await status.innerText()).replace(/\s+/g, " "), /Imported 4 circuit loads and ways from synthetic-loads\.csv/);
  assert.equal(await loadRows().count(), 4);
  assert.equal(await wayRows().count(), 4);
  assert.equal(await section("Circuit load 2").getByLabel("Connected load (kW) source reference", { exact: true }).inputValue(), "Imported from synthetic-loads.csv, line 3");
  assert.equal(await section("Circuit load 2").getByLabel("Diversity factor (0 to 1, optional)", { exact: true }).inputValue(), "", "a blank diversity stays blank: not supplied");
  assert.equal(await section("Circuit load 1").getByLabel("Diversity factor (0 to 1, optional)", { exact: true }).inputValue(), "0.8");
  assert.equal(await section("Circuit way 3").getByLabel("Way number", { exact: true }).inputValue(), "1");
  await shot("02-good-file-imported.png", "A good file uploaded through a file chooser: four loads and four ways, each load's source reference names the file and line", section("Circuit load 2"));
  check("good-file-imported", { loads: 4, ways: 4 });

  // 3. The schedules and the join judge them exactly as typed rows, and a blank diversity leaves demand Unknown.
  await calculate();
  const loads = await sectionText("load-schedule");
  assert.match(loads, /DB-1 C1, C2 6\.5 Unknown/, "DB-1 connected 6.5 kW with demand Unknown (C2 has no diversity): " + loads.slice(0, 400));
  assert.match(loads, /DB-2 C3 1\.2 0\.6/);
  const ways = await sectionText("board-schedule");
  assert.match(ways, /Board DB-1 way 1 is used by C1 and C2\./);
  assert.match(ways, /Circuit C4 is placed on board DB-9, which is not in the list of boards\./);
  await shot("03-schedules-judge-imported-rows.png", "The load schedule leaves DB-1 demand Unknown, and the board schedule reports way 1 used twice and the unlisted board DB-9", form.locator('[data-electrical-section="load-schedule"]'));
  check("schedules-judge-imported", { loads: loads.slice(0, 300), ways: ways.slice(0, 300) });

  // 4. The same file again is refused rather than doubled.
  await upload();
  await press(box.getByRole("button", { name: "Import circuit loads", exact: true }));
  assert.equal(await status.getAttribute("data-load-import-status"), "refused");
  assert.match((await status.innerText()).replace(/\s+/g, " "), /already in the list, so this file looks already imported/);
  assert.equal(await loadRows().count(), 4);
  check("same-file-refused", {});

  // 5. The imported rows and their sources survive a reload.
  await page.reload();
  await settle();
  await openWorksheet();
  assert.equal(await loadRows().count(), 4);
  assert.equal(await section("Circuit load 4").getByLabel("Connected load (kW) source reference", { exact: true }).inputValue(), "Imported from synthetic-loads.csv, line 5");
  await shot("04-after-reload.png", "After a reload the imported loads and their sources are still there", section("Circuit load 4"));
  check("survives-reload", {});
  await context.close();
}

for (const spec of RUNS) await runOne(spec);
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
evidence.result = "PASS";
evidence.screenshots = evidence.runs.flatMap((r) => r.screenshots);
evidence.source.changes = evidence.source.srcChanges ?? "";
writeFileSync(join(browserDir, "n02-n07-load-board-import.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
