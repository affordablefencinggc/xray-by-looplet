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
const resultPath = join(browserDir, "t05-roof-basis.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-t05-roof-basis/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.t05.roof-basis/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/architect/geometry.ts",
  "src/studio/architect/assemblyBreakdown.ts",
  "src/studio/architect/ArchitectWorkspace.tsx",
  "src/studio/architect/roofBasis.test.ts"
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
const num = (text, re, label) => { const m = text.match(re); assert.ok(m, label + ": no match in " + JSON.stringify(text)); return Number(m[1]); };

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
    await page.locator("svg.architect-plan").waitFor();
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(2000);
    await page.getByRole("button", { name: "Materials & cost" }).click();
    const section = page.locator("section.arch-assembly");
    await section.waitFor();
    const design = await stored(page);
    assert.ok(design.roofs.length >= 1, "the demonstration has a roof");
    const sums = section.locator("details > summary");
    for (let i = 0; i < await sums.count(); i++) {
      const d = section.locator("details").nth(i);
      if ((await d.getAttribute("open")) === null) await sums.nth(i).click();
    }

    // 1. Every roof line states both bases and says which one is the quantity; walls and slabs do not.
    const bases = section.locator('[data-testid="line-area-basis"]');
    assert.equal(await bases.count(), design.roofs.length, "one area basis line per roof");
    const li = section.locator("details > ul > li").filter({ has: page.locator('[data-testid="line-area-basis"]') }).first();
    await li.scrollIntoViewIfNeeded();
    const basisText = (await bases.first().innerText()).replace(/\s+/g, " ");
    const sloped = num(basisText, /sloped surface ([\d.]+) m/, "sloped");
    const projected = num(basisText, /\(projected\) ([\d.]+) m/, "projected");
    assert.match(basisText, /\(the quantity\)/);
    assert.match(basisText, /\(not the quantity\)/);
    assert.ok(sloped > projected, "a pitched roof is larger on the slope: " + sloped + " vs " + projected);

    // 2. The quantity on the same line is the sloped area, and the ratio matches the stated pitch.
    const lineText = (await li.innerText()).replace(/\s+/g, " ");
    const net = num(lineText, /([\d.]+) m\u00b2 net/, "net");
    assert.ok(Math.abs(net - sloped) < 0.0015, "the quantity " + net + " is the sloped area " + sloped);
    const pitch = basisText.match(/pitch ([\d.]+)\u00b0(?: to ([\d.]+)\u00b0)?/);
    assert.ok(pitch, "pitch stated: " + basisText);
    const lo = Number(pitch[1]), hi = Number(pitch[2] ?? pitch[1]);
    const ratio = sloped / projected, f = (d) => 1 / Math.cos((d * Math.PI) / 180);
    assert.ok(ratio >= f(lo) - 0.002 && ratio <= f(hi) + 0.002, "ratio " + ratio.toFixed(4) + " within " + f(lo).toFixed(4) + " to " + f(hi).toFixed(4));
    const assumptions = (await li.locator('ul[aria-label="Assumptions"]').innerText()).replace(/\s+/g, " ");
    assert.match(assumptions, /Area basis: the quantity is the sloped surface/);
    await shot(page, vp.name, "01-roof-line-states-both-areas.png", "the roof material line states the sloped surface as the quantity, the projected plan area, the pitch and the face count", "section.arch-assembly li:has([data-testid=\"line-area-basis\"])");
    found["roof line"] = "sloped " + sloped + " m2 (quantity), projected " + projected + " m2, ratio " + ratio.toFixed(4) + ", pitch " + lo + (hi !== lo ? " to " + hi : "") + " deg";

    // 3. Setting every roof edge to a flat pitch through the stored design makes the two areas equal after a reload.
    await page.evaluate(() => {
      const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x));
      const p = JSON.parse(localStorage.getItem(k));
      for (const r of p.roofs) for (const e of r.edges) e.pitch = 0;
      localStorage.setItem(k, JSON.stringify(p));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.locator("svg.architect-plan").waitFor();
    await page.getByRole("button", { name: "Materials & cost" }).click();
    await section.waitFor();
    const flatSums = section.locator("details > summary");
    for (let i = 0; i < await flatSums.count(); i++) {
      const d = section.locator("details").nth(i);
      if ((await d.getAttribute("open")) === null) await flatSums.nth(i).click();
    }
    const flat = (await section.locator('[data-testid="line-area-basis"]').first().innerText()).replace(/\s+/g, " ");
    const flatSloped = num(flat, /sloped surface ([\d.]+) m/, "flat sloped"), flatProjected = num(flat, /\(projected\) ([\d.]+) m/, "flat projected");
    assert.ok(Math.abs(flatSloped - flatProjected) < 0.0015, "flat roof: " + flatSloped + " vs " + flatProjected);
    await shot(page, vp.name, "02-flat-roof-areas-equal.png", "with a flat pitch the sloped and projected areas are equal", "section.arch-assembly li:has([data-testid=\"line-area-basis\"])");
    found["flat roof"] = "sloped " + flatSloped + " = projected " + flatProjected;

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 600));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("T-05 PASS");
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
