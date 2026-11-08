// DERIVED COPY (N-07 analysis, 2026-11-08): the original n07-wave1.mjs, with the source name the page now gives a pasted CSV batch ("Imported from pasted CSV 1, line 2": each pasted batch is numbered since nextPastedCsvName) in the three places it expects the old "pasted CSV, line 2". Exact change in diffs/n07-wave1.mjs.diff. Nothing else differs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const red = process.argv.includes("--expect-red");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8101/";
const runRoot = join(packageDir, "h1", red ? "runs-red" : "runs");
const allViewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
  { name: "mobile-390x844", width: 390, height: 844 },
];
const viewports = red ? allViewports.slice(0, 2) : allViewports;
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); } catch { return null; } };
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const evidence = {
  schema: "xray.electrical.n07-phase-equipment/v1", mode: red ? "expect-red" : "green", baseUrl,
  startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { branch: git(["branch", "--show-current"]), commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/industries/electrical"]) ?? "" },
  input: "Synthetic board and circuit/way CSV only. The cited rating is labelled SYNTHETIC TEST TABLE - not a standard.",
  runs: [], browserErrors: [],
};
const boardCsv = "board,total ways\nDB-1,6";
const loadCsv = [
  "circuit,board,way,load kw,diversity,circuit phase,way phase,device,rating a,rating source,revision",
  "C1,DB-1,1,9,,L1,L2,CB-SYN-1,37,SYNTHETIC TEST TABLE - not a standard,SYNTH-REV-A",
  "C2,DB-1,2,3,,L2,L2,,,,",
  "C3,DB-1,3,6,,L3,L3,,,,",
].join("\n");

async function journey(spec, browser) {
  const dir = join(runRoot, spec.name);
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { name: spec.name, viewport: { width: spec.width, height: spec.height }, checks: [], screenshots: [] };
  evidence.runs.push(run);
  page.on("console", (message) => { if (message.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${message.text()}`); });
  page.on("pageerror", (error) => evidence.browserErrors.push(`page[${spec.name}]: ${error.message}`));
  const click = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); };
  const check = (id, facts = {}) => run.checks.push({ id, pass: true, ...facts });
  const openElectrical = async () => {
    await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor();
    if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) await click(workbench.locator(":scope > summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
    const form = workbench.locator('form[data-electrical-worksheet="true"]');
    await form.waitFor();
    return form;
  };
  const waitSaved = () => page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 30000 });
  const rows = (form) => Promise.all([
    form.locator('fieldset:has(> legend:text-matches("^Circuit load [0-9]+$"))').count(),
    form.locator('fieldset:has(> legend:text-matches("^Circuit way [0-9]+$"))').count(),
    form.locator('fieldset:has(> legend:text-matches("^Board [0-9]+$"))').count(),
  ]);
  const capture = async (file, label, target, right = false) => {
    await target.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
    const scroll = await target.evaluate((element, moveRight) => {
      element.scrollLeft = moveRight ? element.scrollWidth - element.clientWidth : 0;
      return { clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, scrollLeft: element.scrollLeft };
    }, right);
    if (right && scroll.scrollWidth > scroll.clientWidth) assert.ok(scroll.scrollLeft > 0, `the table scrolls horizontally at ${spec.name}: ${JSON.stringify(scroll)}`);
    const bytes = await page.screenshot({ path: join(dir, file), animations: "disabled" });
    assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG");
    run.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${spec.name}/${file}`, label, bytes: bytes.length, sha256: digest(bytes), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), scroll });
  };

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('.workbench[data-hydration-status="ready"]', { timeout: 60000 });
  let form = await openElectrical();
  const boardBox = form.locator("[data-board-import]");
  await fill(boardBox.getByLabel("Boards CSV (paste)", { exact: true }), boardCsv);
  await click(boardBox.getByRole("button", { name: "Import boards", exact: true }));
  assert.equal(await boardBox.locator("[data-board-import-status]").getAttribute("data-board-import-status"), "imported");
  check("synthetic-board-imported", { boardId: "DB-1", totalWays: 6 });

  const loadBox = form.locator("[data-load-schedule-import]");
  await fill(loadBox.getByLabel("Circuit loads CSV (paste)", { exact: true }), loadCsv);
  await click(loadBox.getByRole("button", { name: "Import circuit loads", exact: true }));
  if (red) {
    assert.equal(await loadBox.locator("[data-load-import-status]").getAttribute("data-load-import-status"), "refused", "baseline refuses the new phase/equipment columns");
    assert.deepEqual(await rows(form), [0, 0, 1]);
    assert.equal(await form.getByLabel("Circuit phase", { exact: true }).count(), 0);
    const refusal = (await loadBox.innerText()).replace(/\s+/g, " ");
    await capture("01-new-columns-refused.png", "The baseline refuses phase and equipment CSV columns and imports no circuit rows", loadBox);
    check("new-columns-refused", { refusal: refusal.slice(0, 450) });
    await waitSaved();
    await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForSelector('.workbench[data-hydration-status="ready"]', { timeout: 60000 });
    form = await openElectrical();
    assert.deepEqual(await rows(form), [0, 0, 1], "the refused CSV did not add data; the imported board persisted");
    check("refusal-state-survives-reload", {});
  } else {
    assert.equal(await loadBox.locator("[data-load-import-status]").getAttribute("data-load-import-status"), "imported");
    assert.deepEqual(await rows(form), [3, 3, 1]);
    const circuit = form.locator('fieldset:has(> legend:text-is("Circuit load 1"))');
    const way = form.locator('fieldset:has(> legend:text-is("Circuit way 1"))');
    assert.equal(await circuit.locator("select").inputValue(), "L1");
    assert.equal(await way.locator("select").inputValue(), "L2");
    assert.equal(await circuit.getByLabel("Connected load (kW) source reference", { exact: true }).inputValue(), "Imported from pasted CSV 1, line 2");
    check("circuit-way-phases-and-file-line-source-imported", { circuitPhase: "L1", wayPhase: "L2" });
    await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
    const equipment = form.locator("[data-electrical-way-equipment]");
    const boardWays = form.locator("[data-electrical-board-ways]");
    const join = form.locator('[data-electrical-section="circuit-board-join"]');
    await equipment.waitFor(); await boardWays.waitFor(); await join.waitFor();
    const boardWaysText = (await boardWays.innerText()).replace(/\s+/g, " ");
    assert.match(boardWaysText, /DB-1 6 3 3 4, 5, 6/);
    check("board-way-counts-and-spare-numbers-rendered", { board: "DB-1", totalWays: 6, used: 3, spare: 3, spareWayNumbers: [4, 5, 6] });
    const equipmentText = (await equipment.innerText()).replace(/\s+/g, " ");
    assert.match(equipmentText, /DB-1 1 C1 L2 CB-SYN-1 37 SYNTHETIC TEST TABLE - not a standard; Imported from pasted CSV 1, line 2 SYNTH-REV-A/);
    const joinText = (await join.innerText()).replace(/\s+/g, " ");
    assert.ok(joinText.includes("Circuit C1 is marked L1, but DB-1 way 1 is marked L2."), joinText);
    check("way-equipment-and-sourced-rating-rendered", { equipment: equipmentText.slice(0, 400) });
    check("phase-mismatch-names-board-way-and-both-phases", { sentence: "Circuit C1 is marked L1, but DB-1 way 1 is marked L2." });
    await waitSaved();
    await capture("00-board-ways-left.png", "Board way totals and spare way numbers", boardWays);
    await capture("00-board-ways-right.png", "The board way table can scroll to all columns", boardWays, true);
    await capture("01-way-equipment-left.png", "The board schedule shows the imported phase, circuit, device and rating", equipment);
    await capture("02-way-equipment-source.png", "The way record carries the synthetic rating source and revision", equipment, true);
    await capture("03-phase-mismatch.png", "The finding names DB-1 way 1 and circuit phase L1 versus way phase L2", join);

    await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForSelector('.workbench[data-hydration-status="ready"]', { timeout: 60000 });
    form = await openElectrical();
    assert.deepEqual(await rows(form), [3, 3, 1]);
    assert.equal(await form.locator('fieldset:has(> legend:text-is("Circuit load 1"))').getByLabel("Connected load (kW) source reference", { exact: true }).inputValue(), "Imported from pasted CSV 1, line 2");
    await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
    const after = (await form.locator('[data-electrical-section="circuit-board-join"]').innerText()).replace(/\s+/g, " ");
    assert.ok(after.includes("Circuit C1 is marked L1, but DB-1 way 1 is marked L2."), after);
    check("phases-equipment-and-sources-survive-reload", {});
    await capture("04-after-reload.png", "Imported phase assignments and the way mismatch remain after reload", form.locator('[data-electrical-section="circuit-board-join"]'));
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  assert.equal(overflow, false, `no page-width horizontal overflow at ${spec.name}`);
  check("no-page-width-horizontal-overflow", { overflow, viewport: spec });
  await context.close();
}

mkdirSync(runRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
try { for (const spec of viewports) await journey(spec, browser); }
finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, "browser errors: " + evidence.browserErrors.join(" | "));
evidence.result = red ? "EXPECTED RED: baseline refuses N-07 phase/equipment import" : "PASS";
evidence.screenshots = evidence.runs.flatMap((run) => run.screenshots);
writeFileSync(join(browserDir, red ? "N-07-red.json" : "N-07-green.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, branch: evidence.source.branch, commit: evidence.source.commit, runs: evidence.runs.map((run) => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
