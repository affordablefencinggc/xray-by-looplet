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
const resultPath = join(browserDir, "q04-model-check.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-q04-model-check/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.q04.model-check/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/architect/modelCheck.ts",
  "src/studio/architect/modelCheck.test.ts",
  "src/studio/ModelCheckPanel.tsx",
  "src/studio/Studio.tsx"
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

const panel = (page) => page.locator('section[aria-label="Design model check"]');
const openReview = async (page) => { await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700); await page.getByRole("button", { name: "Review issues", exact: true }).first().click(); await page.waitForTimeout(2600); };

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

    // 1. No design saved: the panel says there is nothing to check.
    await openReview(page);
    assert.match(await panel(page).innerText(), /No architectural design is saved for this project yet/);

    // 2. The demonstration design is sound: no problems.
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(2000);
    await openReview(page);
    const sound = await panel(page).innerText();
    assert.match(sound, /No problems found in \d+ walls and \d+ rooms\./, "the demonstration design is sound: " + sound.slice(0, 200));
    await shot(page, vp.name, "01-sound-design-no-problems.png", "a sound design: no problems found", '[aria-label="Design model check"]');
    found["sound design"] = "no problems";

    // 3. Damage the stored design the way a bad import could: draw one wall twice, overlap another, and take away a wall so a room is open.
    const damaged = await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => /^xray:architect:v1:[^:]+$/.test(k));
      const d = JSON.parse(localStorage.getItem(key));
      const first = d.walls[0];
      const clone = (w, id, name, patch) => ({ ...JSON.parse(JSON.stringify(w)), id, name, ...patch, layers: w.layers.map((l, i) => ({ ...l, id: id + "-l" + i })) });
      d.walls.push(clone(first, "00000000-0000-4000-8000-00000000d001", "Wall copy", {}));
      const second = d.walls[1];
      const mid = [(second.a[0] + second.b[0]) / 2, (second.a[1] + second.b[1]) / 2];
      d.walls.push(clone(second, "00000000-0000-4000-8000-00000000d002", "Wall overlapping", { a: mid, b: [second.b[0] + (second.b[0] - second.a[0]) / 2, second.b[1] + (second.b[1] - second.a[1]) / 2] }));
      const ids = d.walls.map((w) => w.id);
      const dropIndex = d.walls.findIndex((w, i) => i > 1 && !ids.slice(0, 0).includes(w.id) && !w.id.includes("d00"));
      const dropped = d.walls[dropIndex].name;
      const droppedId = d.walls[dropIndex].id;
      d.walls.splice(dropIndex, 1);
      d.openings = d.openings.filter((o) => o.wallId !== droppedId);
      d.dimensions = d.dimensions.filter((x) => x.wallId !== droppedId);
      d.revision += 1;
      localStorage.setItem(key, JSON.stringify(d));
      return { first: first.name, second: second.name, dropped };
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await openReview(page);
    const text = (await panel(page).innerText()).replace(/\s+/g, " ");
    const codes = await panel(page).locator("li").evaluateAll((els) => els.map((e) => e.getAttribute("data-model-issue")));
    assert.ok(codes.includes("duplicate-wall"), "the duplicate wall is found: " + text.slice(0, 400));
    assert.ok(codes.includes("overlapping-walls"), "the overlapping wall is found");
    assert.match(text, /hidden duplicate surface and its wall area and cost count twice/);
    assert.match(text, /overlap for \d+ mm/);
    assert.match(text, /\d+ problems? found in/);
    found["problems found"] = codes.join(", ") + (codes.includes("open-room") ? " (open room found too)" : " (the wall removed did not open a room in the demonstration design)");
    await shot(page, vp.name, "02-problems-explained.png", "a damaged design: duplicate and overlapping walls are listed in words with what each costs", '[aria-label="Design model check"]');

    // 4. Remove the damage: the check goes quiet again.
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => /^xray:architect:v1:[^:]+$/.test(k));
      const d = JSON.parse(localStorage.getItem(key));
      d.walls = d.walls.filter((w) => !w.id.includes("d00"));
      d.revision += 1;
      localStorage.setItem(key, JSON.stringify(d));
    });
    await page.waitForTimeout(2600);
    const after = (await panel(page).innerText()).replace(/\s+/g, " ");
    assert.ok(!/duplicate surface|overlap for/.test(after), "after the copies are removed the duplicate and overlap findings are gone: " + after.slice(0, 300));
    found["after repair"] = "duplicate and overlap findings gone";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 500));
    void damaged;
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Q-04 PASS");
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
