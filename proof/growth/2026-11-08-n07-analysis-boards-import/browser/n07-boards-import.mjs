// N-07 acceptance (bounded boards import): a CSV of synthetic boards and their total ways is pasted or uploaded into the electrical worksheet. A bad file is refused in sentences naming the lines and imports nothing; a good file adds boards with their file and line as the source; the board schedule judges them exactly as typed boards.
// Real pointer events and a real file chooser at desktop 1280x800 and tablet 834x1112, with a synthetic file.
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
  schema: "xray.n07.boards-import/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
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
  // Typed rows the boards are judged against: C1 on DB-1 way 3.
  const load = await addRow("Add circuit load", "Circuit load 1");
  await fill(load.getByLabel("Circuit", { exact: true }), "C1");
  await fill(load.getByLabel("Board", { exact: true }), "DB-1");
  await fill(load.getByLabel("Connected load (kW)", { exact: true }), "2");
  await fill(load.getByLabel("Connected load (kW) source reference", { exact: true }), "QA synthetic load list");
  const way = await addRow("Add circuit way", "Circuit way 1");
  await fill(way.getByLabel("Board", { exact: true }), "DB-1");
  await fill(way.getByLabel("Circuit", { exact: true }), "C1");
  await fill(way.getByLabel("Way number", { exact: true }), "3");

  const box = form.locator("[data-board-import]");
  const status = box.locator("[data-board-import-status]");
  const csv = box.getByLabel("Boards CSV (paste)", { exact: true });
  const boardRows = () => form.locator('fieldset:has(> legend:text-matches("^Board [0-9]+$"))');
  const HEAD = "board,total ways";
  const GOOD = [HEAD, "DB-1,2", "DB-2,1"].join("\n");
  const BAD = [HEAD, "DB-1,", "DB-2,Unknown", ",4"].join("\n");
  const importButton = box.getByRole("button", { name: "Import boards", exact: true });

  // 1. A bad file is refused in plain sentences naming its lines, and nothing is imported.
  await fill(csv, BAD);
  await press(importButton);
  assert.equal(await status.getAttribute("data-board-import-status"), "refused");
  const refused = (await status.innerText()).replace(/\s+/g, " ");
  assert.match(refused, /Line 2: the number of ways is blank\. It is not guessed, so the row was not imported\./);
  assert.match(refused, /Line 3: the number of ways "Unknown" is not a whole number of 1 or more\./);
  assert.match(refused, /Line 4: the board is blank\. It is not guessed\./);
  assert.match(refused, /Nothing was imported/);
  assert.equal(await boardRows().count(), 0, "no board was added by a refused file");
  await shot("01-bad-file-refused.png", "A file with a blank way count, an Unknown one and a blank board is refused in sentences naming lines 2, 3 and 4; nothing is imported", box);
  check("bad-file-refused", { sentences: refused.slice(0, 400) });

  // 2. A good file through a real file chooser adds a board per row, each way count sourced to its file and line.
  const upload = async () => {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), box.getByLabel("Or upload a boards CSV file", { exact: true }).click({ force: true })]);
    await chooser.setFiles({ name: "synthetic-boards.csv", mimeType: "text/csv", buffer: Buffer.from(GOOD) });
    await page.waitForFunction(() => document.querySelector("[data-board-import] textarea").value.includes("DB-2,1"), null, { timeout: 10_000 });
  };
  await upload();
  await press(importButton);
  assert.equal(await status.getAttribute("data-board-import-status"), "imported");
  assert.match((await status.innerText()).replace(/\s+/g, " "), /Imported 2 boards from synthetic-boards\.csv/);
  assert.equal(await boardRows().count(), 2);
  assert.equal(await section("Board 1").getByLabel("Total ways", { exact: true }).inputValue(), "2");
  assert.equal(await section("Board 1").getByLabel("Source reference for the number of ways", { exact: true }).inputValue(), "Imported from synthetic-boards.csv, line 2");
  await shot("02-good-file-imported.png", "A good file uploaded through a file chooser: two boards, each way count sourced to the file and line", section("Board 1"));
  check("good-file-imported", { boards: 2 });

  // 3. The board schedule judges them exactly as typed boards: way 3 on a two-way board is out of range.
  await calculate();
  const ways = await sectionText("board-schedule");
  assert.match(ways, /Circuit C1 is on way 3, but board DB-1 only has 2 ways\./);
  await shot("03-schedule-judges-imported-boards.png", "The board schedule reports circuit C1 on way 3 of a two-way imported board", form.locator('[data-electrical-section="board-schedule"]'));
  check("schedule-judges-imported", { ways: ways.slice(0, 300) });

  // 4. The same file again is refused rather than doubled.
  await upload();
  await press(importButton);
  assert.equal(await status.getAttribute("data-board-import-status"), "refused");
  assert.match((await status.innerText()).replace(/\s+/g, " "), /already in the list, so this file looks already imported/);
  assert.equal(await boardRows().count(), 2);
  check("same-file-refused", {});

  // 5. The imported boards and their sources survive a reload.
  await page.reload();
  await settle();
  await openWorksheet();
  assert.equal(await boardRows().count(), 2);
  assert.equal(await section("Board 2").getByLabel("Source reference for the number of ways", { exact: true }).inputValue(), "Imported from synthetic-boards.csv, line 3");
  await shot("04-after-reload.png", "After a reload the imported boards and their sources are still there", section("Board 2"));
  check("survives-reload", {});

  await context.close();
}

for (const spec of RUNS) await runOne(spec);
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
evidence.result = "PASS";
evidence.screenshots = evidence.runs.flatMap((r) => r.screenshots);
evidence.source.changes = evidence.source.srcChanges ?? "";
writeFileSync(join(browserDir, "n07-boards-import.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
