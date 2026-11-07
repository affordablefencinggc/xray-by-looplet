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
const resultPath = join(browserDir, "c12-free-dimensions.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-c12-free-dimensions/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.c12.free-dimensions/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/architect/model.ts",
  "src/studio/architect/drawing.ts",
  "src/studio/architect/ArchitectWorkspace.tsx",
  "src/studio/architect/ArchitectInspector.tsx",
  "src/studio/architect/freeDimensions.test.ts"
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
const plan = 'svg.architect-plan';
/** Screen point for a model coordinate in the plan svg (the svg's own user space is model millimetres). */
const toScreen = (page, x, y) => page.evaluate(([x, y]) => { const svg = document.querySelector("svg.architect-plan"); const pt = svg.createSVGPoint(); pt.x = x; pt.y = y; const m = pt.matrixTransform(svg.getScreenCTM()); return { x: m.x, y: m.y }; }, [x, y]);
const drawn = (page, id) => page.evaluate((id) => [...document.querySelectorAll('svg.architect-plan text[data-entity-id="' + id + '"]')].map((t) => t.textContent), id);
const dimTexts = (page) => page.evaluate(() => [...document.querySelectorAll("svg.architect-plan text")].map((t) => t.textContent));

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(2500);
    assert.equal((await stored(page)).freeDimensions, undefined, "the demonstration has no free dimensions");

    // 1. The tool exists, and two real clicks inside the studio floor (not along a wall) place a diagonal dimension.
    const tool = page.getByRole("button", { name: "Free dimension", exact: true });
    await tool.scrollIntoViewIfNeeded();
    await tool.click();
    assert.equal(await tool.getAttribute("aria-pressed"), "true");
    await page.getByLabel("Tracking").selectOption("free");
    await page.locator(plan).scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    const p1 = await toScreen(page, 1500, 1500), p2 = await toScreen(page, 4500, 4500);
    await page.mouse.click(p1.x, p1.y); await page.waitForTimeout(300);
    await page.mouse.click(p2.x, p2.y); await page.waitForTimeout(1200);
    const design = await stored(page);
    assert.equal(design.freeDimensions.length, 1, "one free dimension was stored");
    const d = design.freeDimensions[0];
    const measured = Math.round(Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]));
    assert.ok(measured > 3500 && measured < 5000, "a diagonal of about 4243 mm was picked: " + measured);
    assert.equal(d.a[0] === d.b[0] || d.a[1] === d.b[1], false, "the dimension is diagonal, which a wall-hosted dimension cannot be");
    assert.deepEqual(await drawn(page, d.id), [String(measured)], "the plan draws the measured length between the two picked points");
    await shot(page, vp.name, "01-free-dimension-drawn.png", "a diagonal free dimension drawn between two picked points, reading " + measured + " mm", plan);
    found["drawn"] = "diagonal, " + measured + " mm, drawn text equals the distance between the stored points";

    // 2. Select it from the design objects list, change its offset: the stored offset changes and the text still reads the same length.
    await page.getByRole("button", { name: "Select", exact: true }).first().click();
    await page.getByText(/^Design objects/).first().click();
    await page.getByRole("button", { name: /^Free dimension /, }).first().click();
    await page.waitForTimeout(500);
    const field = page.getByLabel("Free dimension offset mm");
    await field.scrollIntoViewIfNeeded();
    await field.click();
    await page.keyboard.press("Control+A"); await page.keyboard.type("1200"); await page.keyboard.press("Tab");
    await page.waitForTimeout(1200);
    const after = (await stored(page)).freeDimensions[0];
    assert.equal(after.offset, 1200, "the offset was changed");
    assert.deepEqual([after.a, after.b], [d.a, d.b], "its measured points did not move");
    assert.deepEqual(await drawn(page, d.id), [String(measured)], "the measured length is unchanged by the offset");
    assert.match(await page.locator(".arch-note", { hasText: "Free dimension:" }).innerText(), new RegExp(measured + " mm between its two picked points"));
    found["edited"] = "offset 650 -> 1200; points and reading unchanged";

    // 3. It survives a reload.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.waitForTimeout(1500);
    assert.deepEqual(await drawn(page, d.id), [String(measured)], "still drawn after a reload");
    await shot(page, vp.name, "02-after-reload-offset-changed.png", "after the offset change and a reload the dimension is still there and still reads " + measured + " mm", plan);
    found["reload"] = "still drawn with the same reading";

    // 4. Delete it: it goes, the walls stay, and a wall-hosted dimension still works as before.
    await page.getByText(/^Design objects/).first().click();
    await page.getByRole("button", { name: /^Free dimension /, }).first().click();
    await page.waitForTimeout(400);
    const walls = (await stored(page)).walls.length;
    await page.getByRole("button", { name: /^Delete selected/ }).click();
    await page.waitForTimeout(1200);
    const gone = await stored(page);
    assert.equal((gone.freeDimensions ?? []).length, 0, "the free dimension is deleted");
    assert.equal(gone.walls.length, walls, "nothing else was deleted");
    const hostedBefore = gone.dimensions.length;
    await page.getByRole("button", { name: "Dimension", exact: true }).click();
    const wallPt = await toScreen(page, 4500, 0);
    await page.mouse.click(wallPt.x, wallPt.y); await page.waitForTimeout(1000);
    assert.equal((await stored(page)).dimensions.length, hostedBefore + 1, "the wall-hosted Dimension tool still works");
    found["delete and hosted"] = "free dimension deleted alone; wall-hosted dimension unaffected";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 600));
    void dimTexts;
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("C-12 PASS");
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
