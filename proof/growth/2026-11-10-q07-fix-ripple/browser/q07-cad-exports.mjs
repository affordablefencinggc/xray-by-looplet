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
const resultPath = join(browserDir, "q07-cad-exports.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-q07-export-staleness/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.q07.cad-exports/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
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
  "src/studio/architect/ArchitectCadExchange.tsx"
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

const openArchitect = async (page, load) => {
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
  await page.waitForTimeout(1000);
  if (load) { await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2000); }
};
const exportFile = async (page, name) => {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), page.getByRole("button", { name, exact: true }).click()]);
  const bytes = readFileSync(await dl.path());
  await page.waitForTimeout(800);
  return { bytes, filename: dl.suggestedFilename() };
};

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

    // 1. Nothing exported yet, and the empty list now names the CAD exports among the files it will list.
    await openChecks(page);
    const empty = (await exportsPanel(page).innerText()).replace(/\s+/g, " ");
    assert.match(empty, /Nothing exported yet\./);
    // Wording since 1d2f3f20 (N-14): the empty list names "architectural design files" instead of DXF, DWG or IFC one by one.
    assert.match(empty, /the priced worksheet, architectural design files, and electrical summary pages, CSVs and JSON\) are listed here with the revision they were made from\./);
    found["empty"] = "Nothing exported yet; the text names architectural design files among the exports it will list";

    // 2. Export the design as DXF and as IFC with real clicks. DWG is not available in the web build and says why.
    await openArchitect(page, true);
    const dwg = page.getByRole("button", { name: "Export DWG", exact: true });
    assert.equal(await dwg.isDisabled(), true, "DWG export is disabled in the web build");
    assert.match((await dwg.getAttribute("title")) ?? "", /DWG conversion is available in the Windows desktop app/);
    const dxf = await exportFile(page, "Export DXF");
    const ifc = await exportFile(page, "Export IFC");
    assert.equal(dxf.filename, "architect-design.dxf");
    assert.equal(ifc.filename, "architect-design.ifc");
    await shot(page, vp.name, "01-cad-exchange-footer.png", "the CAD exchange footer: Export DXF, Export DWG (disabled in the web build, with its reason) and Export IFC", ".arch-exchange");
    found["dwg"] = "disabled in the web build: " + (await dwg.getAttribute("title"));

    // 3. Both are listed as current, against the architectural design revision, with the SHA-256 of the exact downloaded bytes.
    await openChecks(page);
    let list = await rows(page);
    assert.equal(list.length, 2, "two exports are listed");
    assert.deepEqual(list.map((r) => r.state), ["current", "current"]);
    assert.match(list[0].text, /Architectural design \(IFC\) architect-design\.ifc/);
    assert.match(list[1].text, /Architectural design \(DXF\) architect-design\.dxf/);
    assert.ok(list[0].text.includes(sha(ifc.bytes).slice(0, 12)), "the IFC SHA-256 prefix is the hash of the downloaded bytes");
    assert.ok(list[1].text.includes(sha(dxf.bytes).slice(0, 12)), "the DXF SHA-256 prefix is the hash of the downloaded bytes");
    const made = list.map((r) => Number(/made from architectural design revision (\d+)/.exec(r.text)?.[1]));
    assert.ok(made[0] > 0 && made[0] === made[1], "both name the same design revision: " + made);
    assert.match(await exportsPanel(page).innerText(), /2 recorded\. All current\./);
    await shot(page, vp.name, "02-cad-exports-current.png", "the DXF and IFC exports are listed as current against the architectural design revision, with SHA-256 prefixes", '[aria-label="Exports from this project"]');
    found["listed"] = "DXF and IFC current at design revision " + made[0] + "; SHA-256 prefixes equal the downloaded bytes";

    // 4. One more design edit marks both out of date, in words, with both revisions.
    await openArchitect(page, false);
    await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click();
    await page.waitForTimeout(800);
    await page.getByLabel("Design name", { exact: true }).first().fill("Renamed after the CAD exports");
    await page.keyboard.press("Tab");
    await page.waitForTimeout(1500);
    await openChecks(page);
    list = await rows(page);
    assert.deepEqual(list.map((r) => r.state), ["out-of-date", "out-of-date"]);
    for (const r of list) assert.match(r.text, new RegExp("Out of date: made from architectural design revision " + made[0] + "; it is now revision (\\d+)\\. Export again to get a current copy\\."));
    assert.match(await exportsPanel(page).innerText(), /2 out of date: the source changed after they were made\./);
    await shot(page, vp.name, "03-cad-exports-out-of-date.png", "after a design edit both CAD exports say Out of date with both revisions", '[aria-label="Exports from this project"]');
    found["out of date"] = "both say Out of date after one design edit";

    // 5. Export the DXF again: the new file is current, the two earlier ones stay out of date.
    await openArchitect(page, false);
    await exportFile(page, "Export DXF");
    await openChecks(page);
    list = await rows(page);
    assert.deepEqual(list.map((r) => r.state), ["current", "out-of-date", "out-of-date"]);
    assert.match(list[0].text, /Architectural design \(DXF\)/);
    found["export again"] = "new DXF current; earlier IFC and DXF still out of date";

    // 6. The list survives a reload.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await openChecks(page);
    assert.deepEqual((await rows(page)).map((r) => r.state), ["current", "out-of-date", "out-of-date"]);
    found["reload"] = "list and states survive a reload";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 600));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.source.changes = evidence.source.changes ?? "";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Q-07 CAD exports PASS");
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
