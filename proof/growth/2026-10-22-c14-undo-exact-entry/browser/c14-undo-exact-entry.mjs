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
const resultPath = join(browserDir, "c14-undo-exact-entry.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-c14-undo-exact-entry/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.c14.undo-exact-entry/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/architect/ArchitectWorkspace.tsx",
  "src/studio/architect/historyKeys.ts",
  "src/studio/architect/historyKeys.test.ts"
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

const stored = (page) => page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); return JSON.parse(localStorage.getItem(k)); });
const wallCount = async (page) => (await stored(page))?.walls?.length ?? 0;
const toScreen = (page, x, y) => page.evaluate(([x, y]) => { const svg = document.querySelector("svg.architect-plan"); const pt = svg.createSVGPoint(); pt.x = x; pt.y = y; const m = pt.matrixTransform(svg.getScreenCTM()); return { x: m.x, y: m.y }; }, [x, y]);
const click = async (page, x, y) => { const p = await toScreen(page, x, y); await page.mouse.click(p.x, p.y); await page.waitForTimeout(350); };

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.locator("svg.architect-plan").waitFor();
    await page.waitForTimeout(800);
    assert.equal(await wallCount(page), 0, "a new design has no walls");

    // 1. Two walls drawn with the Wall tool (which leaves the Exact entry field in use).
    await page.getByRole("button", { name: "Wall", exact: true }).click();
    await page.locator("svg.architect-plan").scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await click(page, 1000, 1000); await click(page, 4000, 1000);
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    await page.getByRole("button", { name: "Wall", exact: true }).click();
    await click(page, 1000, 3000); await click(page, 4000, 3000);
    await page.waitForTimeout(800);
    assert.equal(await wallCount(page), 2, "two walls were drawn");
    const exact = page.getByLabel("Exact drawing length mm");
    await exact.scrollIntoViewIfNeeded();
    found["drawn"] = "2 walls, Wall tool active";

    // 2. With the empty Exact entry field focused, Ctrl+Z steps the design history.
    await exact.click();
    assert.equal(await exact.evaluate((e) => document.activeElement === e), true, "the Exact entry field has focus");
    await page.keyboard.press("Control+z"); await page.waitForTimeout(900);
    assert.equal(await wallCount(page), 1, "Ctrl+Z in the empty Exact entry field removed the last wall");
    await shot(page, vp.name, "01-undo-from-exact-entry.png", "with the empty Exact entry field focused, Ctrl+Z removed the second wall", ".architect-workspace");
    found["undo from exact entry"] = "walls 2 -> 1";

    // 3. With a length typed in the field, Ctrl+Z is the field's own text undo and leaves the design alone.
    await exact.click();
    await page.keyboard.type("4500");
    await page.keyboard.press("Control+z"); await page.waitForTimeout(700);
    assert.equal(await wallCount(page), 1, "Ctrl+Z with typed text did not change the design");
    found["typed text"] = "Ctrl+Z left the design alone (field value now '" + (await exact.inputValue()) + "')";
    await exact.fill(""); await page.waitForTimeout(200);

    // 4. Empty again: undo reaches the first wall, and Ctrl+Y brings one back.
    await page.keyboard.press("Control+z"); await page.waitForTimeout(900);
    assert.equal(await wallCount(page), 0, "Ctrl+Z removed the first wall");
    await page.keyboard.press("Control+y"); await page.waitForTimeout(900);
    assert.equal(await wallCount(page), 1, "Ctrl+Y restored a wall from the Exact entry field");
    await shot(page, vp.name, "02-redo-from-exact-entry.png", "Ctrl+Y from the empty Exact entry field restored a wall", ".architect-workspace");
    found["undo then redo"] = "walls 1 -> 0 -> 1";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 600));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.screenshots = evidence.runs.flatMap((r) => r.screenshots ?? []);
  evidence.source.changes = evidence.source.srcChanges ?? "";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("C-14 PASS");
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
