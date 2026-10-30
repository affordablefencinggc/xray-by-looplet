import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = resolve(browserDir, "..");
const repoRoot = resolve(packageDir, "../../..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8136/";
const expectedRed = process.argv.includes("--expected-red");
const SPECS = expectedRed
  ? [{ name: "expected-red-desktop", viewport: { width: 1280, height: 800 }, activate: "pointer", mva: false }]
  : [
      { name: "desktop-1280x800", viewport: { width: 1280, height: 800 }, activate: "pointer", mva: true },
      { name: "tablet-834x1112", viewport: { width: 834, height: 1112 }, activate: "keyboard", mva: false },
      { name: "phone-390x844", viewport: { width: 390, height: 844 }, activate: "pointer", mva: false }
    ];
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const git = args => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const readerPath = join(packageDir, "verify", "read-ifc.mjs");
const injector = readFileSync(join(browserDir, "multi-view-audit.inject.js"), "utf8");
const evidence = {
  schema: "xray.i03-current-ifc-reread/v1",
  baseUrl,
  codeCommit: git(["rev-parse", "HEAD"]),
  sourceChanges: git(["status", "--porcelain", "--", "src/studio/architect/ifc.ts", "src/studio/architect/ArchitectCadExchange.tsx"]),
  mode: expectedRed ? "expected-red-negative-control" : "green",
  viewports: SPECS.map(item => item.viewport),
  runs: [],
  browserErrors: []
};

function pngInfo(bytes) {
  assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG", "capture is a PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}
function readIfc(path) {
  return JSON.parse(execFileSync("node", [readerPath, path], {
    cwd: repoRoot, encoding: "utf8", timeout: 120000, maxBuffer: 16 * 1024 * 1024
  }).trim().split("\n").at(-1));
}
function expectedFromProject(project) {
  return {
    projectName: project.name,
    counts: {
      project: 1, site: 1, building: 1, storeys: project.levels.length,
      walls: project.walls.length,
      doors: project.openings.filter(item => item.kind === "door").length,
      windows: project.openings.filter(item => item.kind === "window").length,
      slabs: project.slabs.length, roofs: project.roofs.length
    },
    wallTags: project.walls.map(item => item.id).sort(),
    storeyNames: project.levels.map(item => item.name).sort()
  };
}
function checkReadback(actual, expected) {
  assert.equal(actual.schema, "IFC4");
  assert.equal(actual.projectName, expected.projectName);
  assert.deepEqual(actual.counts, expected.counts);
  assert.deepEqual(actual.wallTags, expected.wallTags, "IFC wall tags preserve design wall IDs");
  assert.deepEqual(actual.storeyNames, expected.storeyNames);
  assert.equal(new Set(actual.globalIds).size, actual.globalIds.length, "all exported GUIDs are unique");
  assert.ok(actual.globalIds.every(value => typeof value === "string" && value.length === 22), "IFC GlobalIds are 22-character strings");
  assert.deepEqual(actual.units, [
    { unitType: "AREAUNIT", prefix: null, name: "SQUARE_METRE" },
    { unitType: "LENGTHUNIT", prefix: "MILLI", name: "METRE" },
    { unitType: "VOLUMEUNIT", prefix: null, name: "CUBIC_METRE" }
  ]);
}
async function takeCapture(page, run, name, label) {
  const path = join(run.dir, name);
  const bytes = await page.screenshot({ path });
  run.captures.push({ path: "runs/" + run.name + "/" + name, label, sha256: sha(bytes), bytes: bytes.length, ...pngInfo(bytes) });
}
async function loadDemo(page) {
  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.locator("svg.architect-plan").waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "Load demonstration", exact: true }).click();
  const confirmDemo = page.getByRole("button", { name: "Confirm design change", exact: true });
  if (await confirmDemo.isVisible()) await confirmDemo.click();
  await confirmDemo.waitFor({ state: "detached", timeout: 10000 });
  await page.waitForFunction(() => {
    const key = Object.keys(localStorage).find(value => /^xray:architect:v1:[^:]+$/.test(value));
    if (!key) return false;
    const p = JSON.parse(localStorage.getItem(key));
    return Array.isArray(p.walls) && p.walls.length >= 5;
  }, null, { timeout: 30000 });
  const project = await page.evaluate(() => {
    const key = Object.keys(localStorage).find(value => /^xray:architect:v1:[^:]+$/.test(value));
    return key ? JSON.parse(localStorage.getItem(key)) : null;
  });
  assert.ok(project, "the demonstration design is stored in the browser project record");
  return project;
}
async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name);
  mkdirSync(runDir, { recursive: true });
  const profileDir = mkdtempSync(join(tmpdir(), "xray-i03-" + spec.name + "-"));
  const context = await chromium.launchPersistentContext(profileDir, {
    headless: true, viewport: spec.viewport, acceptDownloads: true,
    args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"]
  });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { name: spec.name, viewport: spec.viewport, activation: spec.activate, dir: runDir, captures: [], files: [], checks: [] };
  evidence.runs.push(run);
  page.on("console", message => { if (message.type() === "error") evidence.browserErrors.push("console[" + spec.name + "]: " + message.text()); });
  page.on("pageerror", error => evidence.browserErrors.push("page[" + spec.name + "]: " + error.message));

  try {
    const project = await loadDemo(page);
    const expected = expectedFromProject(project);
    run.expected = expected;
    const footer = page.locator("footer.arch-exchange");
    await footer.waitFor({ state: "visible" });
    if (spec.mva) {
      const activation = await page.evaluate(injector);
      assert.match(activation, /^multi-view audit on: Phone/);
      await page.waitForFunction(() => {
        const frame = document.querySelector("#__multi_view_audit iframe");
        const doc = frame?.contentDocument;
        const body = doc?.body?.innerText ?? "";
        return frame && doc?.readyState === "complete" && frame.contentWindow?.innerWidth === 390 &&
          body.includes("Read-Only Mode") && body.includes("Editing tools stay closed") && body.includes("Take Over Session");
      }, null, { timeout: 30000 });
      await takeCapture(page, run, "mva-desktop-with-phone.png", "Desktop with read-only phone frame");
      await page.evaluate(() => window.__mva.tablet());
      await page.waitForFunction(() => {
        const frame = document.querySelector("#__multi_view_audit iframe");
        const doc = frame?.contentDocument;
        const body = doc?.body?.innerText ?? "";
        return frame && doc?.readyState === "complete" && frame.contentWindow?.innerWidth === 820 &&
          body.includes("Read-Only Mode") && body.includes("Editing tools stay closed") && body.includes("Take Over Session");
      }, null, { timeout: 30000 });
      await takeCapture(page, run, "mva-desktop-with-tablet.png", "Desktop with read-only tablet frame");
      run.multiView = { result: activation, phoneWidth: 390, tabletWidth: 820, phoneShowsReadOnlyLock: true, tabletShowsReadOnlyLock: true, takeOverClicked: false, lookOnly: true };
      await page.evaluate(() => window.__mva.close());
    }
    await footer.evaluate(element => element.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(200);
    await takeCapture(page, run, "01-before-ifc-export.png", "CAD exchange controls before IFC export");
    const exportButton = footer.getByRole("button", { name: "Export IFC", exact: true });
    let downloadPromise;
    if (spec.activate === "keyboard") {
      await exportButton.focus();
      const focused = await page.evaluate(() => document.activeElement?.textContent?.trim());
      assert.equal(focused, "Export IFC", "keyboard target is visibly focused");
      downloadPromise = page.waitForEvent("download");
      await page.keyboard.press("Enter");
      run.keyboard = { focused, key: "Enter" };
    } else {
      downloadPromise = page.waitForEvent("download");
      await exportButton.click();
      run.pointer = { action: "Playwright real pointer click on Export IFC" };
    }
    const download = await downloadPromise;
    const filePath = join(runDir, "architect-design.ifc");
    await download.saveAs(filePath);
    const bytes = readFileSync(filePath);
    const actual = readIfc(filePath);
    run.files.push({ name: "architect-design.ifc", suggested: download.suggestedFilename(), bytes: bytes.length, sha256: sha(bytes), reader: actual });
    if (expectedRed) {
      const wrongExpectedWalls = expected.counts.walls + 1;
      let failure = "";
      try {
        assert.equal(actual.counts.walls, wrongExpectedWalls, "expected-red: deliberately incorrect wall count should be rejected");
      } catch (error) {
        failure = String(error.message);
      }
      assert.ok(failure.includes(String(wrongExpectedWalls)) && failure.includes(String(actual.counts.walls)), "the deliberately wrong assertion must fail on the actual downloaded file");
      run.expectedRed = { status: "EXPECTED_RED_CAUGHT", actualWalls: actual.counts.walls, wrongExpectedWalls, assertionFailure: failure };
      writeFileSync(join(runDir, "expected-red.json"), JSON.stringify(run.expectedRed, null, 2) + "\n");
    } else {
      checkReadback(actual, expected);
      run.checks.push({ name: "independent web-ifc readback matches design counts, units, names and IDs", result: "PASS" });
    }
    await page.waitForFunction(() => document.querySelector("footer.arch-exchange .arch-note")?.textContent?.includes("architect-design.ifc"), null, { timeout: 10000 });
    await takeCapture(page, run, "02-after-ifc-export.png", "CAD exchange after IFC download completed");
    assert.equal(await footer.locator('[role="alert"]').count(), 0, "no error was shown");
    run.checks.push({ name: "real export interaction completed without UI error", result: "PASS" });
    const status = await footer.locator('[role="status"]').allTextContents();
    run.statusText = status;
    run.consoleErrors = evidence.browserErrors.filter(value => value.includes("[" + spec.name + "]"));
  } finally {
    await context.close();
  }
}

try {
  for (const spec of SPECS) await runOne(spec);
  evidence.finishedAt = new Date().toISOString();
  evidence.result = expectedRed ? "EXPECTED_RED_CAUGHT" : "PASS";
  assert.deepEqual(evidence.browserErrors, []);
  writeFileSync(join(browserDir, expectedRed ? "i03-expected-red.json" : "i03-export.json"), JSON.stringify(evidence, null, 2) + "\n");
  console.log(expectedRed ? "I-03 negative-control assertion failed as expected on the actual IFC download." : "I-03 current IFC export and independent readback passed.");
} catch (error) {
  evidence.finishedAt = new Date().toISOString();
  evidence.result = "FAIL";
  evidence.error = String(error.stack ?? error);
  writeFileSync(join(browserDir, expectedRed ? "i03-expected-red.json" : "i03-export.json"), JSON.stringify(evidence, null, 2) + "\n");
  throw error;
}