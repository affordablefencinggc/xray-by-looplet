import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "q07-export-staleness.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-q07-export-staleness/fixtures/";
const fixtures = { aud: "proof/growth/2026-10-22-e14-cost-control/fixtures/e14-aud.csv" };
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.q07.export-staleness/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/exportLog.ts",
  "src/studio/exportLogBrowser.ts",
  "src/studio/ExportLogPanel.tsx",
  "src/studio/exportLog.test.ts",
  "src/studio/TakeoffItemsPanel.tsx",
  "src/studio/Studio.tsx",
  "src/studio/architect/ArchitectSheets.tsx",
  "src/studio/pricing/PriceBookPanel.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic export source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const exportsPanel = (page) => page.locator('section[aria-label="Exports from this project"]');
const rows = (page) => exportsPanel(page).locator("li").evaluateAll((els) => els.map((e) => ({ state: e.getAttribute("data-export-state"), text: e.innerText.replace(/\s+/g, " ") })));
const openChecks = async (page) => { await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700); await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click(); await page.waitForTimeout(900); };

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    const addItem = async (name) => { await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(800); await page.getByPlaceholder("e.g. Boundary fence").fill(name); await page.getByRole("button", { name: "Add item" }).click(); await page.waitForTimeout(1500); };

    // 1. Nothing exported yet: the list says so.
    await openChecks(page);
    assert.match(await exportsPanel(page).innerText(), /Nothing exported yet\./);

    // 2. Export the takeoff summary: it is listed as current, with the revision and a SHA-256 of the exact bytes.
    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(600);
    await openSyntheticDrawing(page, "q07-exports.svg", SVG);
    await addItem("First item");
    const [dl1] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download summary CSV" }).click()]);
    const bytes1 = readFileSync(await dl1.path());
    await page.waitForTimeout(800);
    await openChecks(page);
    let list = await rows(page);
    assert.equal(list.length, 1);
    assert.equal(list[0].state, "current");
    assert.match(list[0].text, /Takeoff summary \(CSV\) takeoff-items-.*\.csv/);
    assert.ok(list[0].text.includes(sha(bytes1).slice(0, 12)), "the listed SHA-256 prefix is the hash of the downloaded bytes");
    assert.match(list[0].text, /Current: made from project record revision \d+, which is still the latest\./);
    await shot(page, vp.name, "01-export-listed-current.png", "after exporting the takeoff summary it is listed as current with its SHA-256", '[aria-label="Exports from this project"]');
    found["export listed"] = "current; SHA-256 prefix matches the downloaded file";

    // 3. Change the project: the same export is now marked out of date, in words.
    await addItem("Second item, added after the export");
    await openChecks(page);
    list = await rows(page);
    assert.equal(list[0].state, "out-of-date");
    assert.match(list[0].text, /Out of date: made from project record revision \d+; it is now revision \d+\. Export again to get a current copy\./);
    assert.match(await exportsPanel(page).innerText(), /1 out of date: the project changed after it was made\./);
    await shot(page, vp.name, "02-export-out-of-date.png", "after another edit the export is marked out of date", '[aria-label="Exports from this project"]');
    found["marked out of date"] = "after one more edit the earlier export says Out of date with both revisions";

    // 4. Export again: the new file is current and the old one stays out of date.
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForTimeout(800);
    const [dl2] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download evidence CSV" }).click()]);
    void dl2;
    await page.waitForTimeout(800);
    await openChecks(page);
    list = await rows(page);
    assert.deepEqual(list.map((r) => r.state), ["current", "out-of-date"], "newest first: the new export is current, the earlier one is still out of date");
    assert.match(list[0].text, /Takeoff evidence \(CSV\)/);
    found["export again"] = "new export current, earlier one still out of date";

    // 5. The evidence manifest and the drawing sheet PDF.
    const [dl3] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export current manifest" }).click()]);
    void dl3;
    await page.waitForTimeout(800);
    list = await rows(page);
    assert.equal(list[0].state, "current");
    assert.match(list[0].text, /Evidence manifest \(JSON\) xray-evidence\.json/);
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(2000);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click();
    await page.waitForTimeout(1200);
    const [dl4] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), page.getByRole("button", { name: "Export sheet as PDF" }).click()]);
    assert.match(dl4.suggestedFilename(), /\.pdf$/);
    await page.waitForTimeout(800);
    await openChecks(page);
    list = await rows(page);
    const pdf = list.find((r) => /Drawing sheet \(PDF\)/.test(r.text));
    assert.ok(pdf, "the sheet PDF is listed");
    assert.equal(pdf.state, "current");
    assert.match(pdf.text, /made from architectural design revision \d+/);
    // Edit the design: only the sheet PDF goes out of date, not the project exports (they come from different records).
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click();
    await page.waitForTimeout(800);
    await page.getByLabel("Design name", { exact: true }).first().fill("Renamed after the sheet export");
    await page.keyboard.press("Tab");
    await page.waitForTimeout(1500);
    await openChecks(page);
    list = await rows(page);
    assert.equal(list.find((r) => /Drawing sheet \(PDF\)/.test(r.text)).state, "out-of-date", "editing the design makes the sheet PDF out of date");
    assert.equal(list.find((r) => /Evidence manifest/.test(r.text)).state, "current", "the manifest, made from the project record, is unaffected by a design edit");
    await shot(page, vp.name, "03-sheet-pdf-out-of-date-manifest-current.png", "the sheet PDF is out of date after a design edit while the project-record exports are not", '[aria-label="Exports from this project"]');
    found["sheet pdf and manifest"] = "PDF out of date after a design edit; manifest still current";

    // 6. The log survives a reload and belongs to this project only.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await openChecks(page);
    assert.ok((await rows(page)).length >= 4, "the list is still there after a reload");
    found["reload"] = "list survives a reload";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 500));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Q-07 PASS");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
