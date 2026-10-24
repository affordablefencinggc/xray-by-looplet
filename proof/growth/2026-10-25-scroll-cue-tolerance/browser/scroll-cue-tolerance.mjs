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
const resultPath = join(browserDir, "scroll-cue-tolerance.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.t03.scroll-cue-tolerance/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/scrollCue.ts",
  "src/studio/scrollCue.test.ts",
  "src/studio/ScrollableTable.tsx",
  "src/studio/TakeoffItemsView.tsx"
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

/** The sideways-scrolling items table's wrapper, as the app builds it. */
const wrapState = (page) => page.evaluate(() => {
  const table = [...document.querySelectorAll("table.takeoff-items-table")].find((t) => !t.classList.contains("takeoff-measurements-table"));
  const wrap = table.parentElement;
  const hint = wrap.nextElementSibling && wrap.nextElementSibling.matches("[data-scroll-hint]") ? wrap.nextElementSibling : null;
  return { overflow: wrap.scrollWidth - wrap.clientWidth, scrollLeft: Math.round(wrap.scrollLeft), table: Math.round(table.getBoundingClientRect().width), box: wrap.clientWidth, hint: !!hint, hintVisible: hint ? hint.getBoundingClientRect().height > 0 : false, attr: wrap.dataset.moreColumns ?? null };
});
const TOLERANCE = 8;

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  // ONLY=tablet (or desktop) runs one viewport: used to show the organic tablet case failing with the old tolerance.
  for (const vp of viewports.filter((v) => !process.env.ONLY || v.name.startsWith(process.env.ONLY))) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    const settle = (ms = 350) => page.waitForTimeout(ms);
    const addItem = async (name) => { await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.waitForTimeout(800); await page.getByPlaceholder("e.g. Boundary fence").fill(name); await page.getByRole("button", { name: "Add item" }).click(); await page.waitForTimeout(1200); };
    const tableWrap = page.locator(".takeoff-items-table-scroll").first();
    /** Narrow or widen the real wrapper so the table overflows it by exactly k px (the table is 780 px wide whatever the wrapper). */
    const overflowBy = async (k) => {
      await tableWrap.evaluate((wrap, extra) => { const table = wrap.querySelector("table"); const width = Math.round(table.getBoundingClientRect().width) - extra; wrap.style.width = width + "px"; wrap.style.maxWidth = width + "px"; wrap.style.flex = "0 0 auto"; wrap.scrollLeft = 0; }, k);
      await settle(450);
    };
    const resetWrap = () => tableWrap.evaluate((wrap) => { wrap.style.width = ""; wrap.style.maxWidth = ""; wrap.style.flex = ""; wrap.scrollLeft = 0; });
    const scrollTo = async (left) => { await tableWrap.evaluate((wrap, x) => { wrap.scrollLeft = x; }, left); await settle(); };

    await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
    await page.waitForTimeout(600);
    await openSyntheticDrawing(page, "t03-cue.svg", SVG);
    await addItem("Boundary fence");
    await addItem("Floor slab");
    await tableWrap.scrollIntoViewIfNeeded();

    // 1. As the app lays it out: the cue shows exactly when more than a few pixels are hidden.
    let s = await wrapState(page);
    assert.equal(s.table, 780, "the items table is its 780 px minimum width: " + JSON.stringify(s));
    assert.equal(s.hint, s.overflow > TOLERANCE, "the cue shows only when more than " + TOLERANCE + " px overflow: " + JSON.stringify(s));
    assert.equal(s.attr, s.overflow > TOLERANCE ? "right" : null);
    if (vp.name.startsWith("desktop")) assert.ok(s.overflow > TOLERANCE && s.hint && s.hintVisible, "at desktop the table overflows its column, so the cue shows: " + JSON.stringify(s));
    found["as laid out"] = "table " + s.table + " px in a " + s.box + " px box: overflow " + s.overflow + " px, cue " + (s.hint ? "shown" : "not shown");
    await shot(page, vp.name, "01-as-laid-out.png", s.hint ? "the items table as laid out: more than a few pixels hidden, so the cue shows" : "the items table as laid out: it overflows by only " + s.overflow + " px, so no cue shows", ".takeoff-items-table-scroll");
    const organic = s;

    // 2. A few pixels over: nothing is hidden, so no cue (the tablet case from the re-walk was 2 px).
    for (const k of [0, 2, 8]) {
      await overflowBy(k);
      s = await wrapState(page);
      assert.ok(Math.abs(s.overflow - k) <= 1, "the wrapper overflows by " + k + " px: " + JSON.stringify(s));
      assert.deepEqual([s.hint, s.attr], [false, null], k + " px of overflow shows no cue: " + JSON.stringify(s));
      found["overflow " + k + " px"] = "no cue";
    }
    await overflowBy(2);
    // The forced-width captures are taken at tablet only: at desktop a 778 px wrapper does not fit its 564 px column and spills over the layout.
    if (vp.name.startsWith("tablet")) await shot(page, vp.name, "02-overflow-2px-no-cue.png", "the items table forced to overflow by 2 px: nothing hidden, no cue", ".takeoff-items-table-scroll");

    // 3. Just past the tolerance the cue shows, and it goes away once the last column is in view.
    await overflowBy(9);
    s = await wrapState(page);
    assert.deepEqual([s.hint, s.attr], [true, "right"], "9 px of overflow shows the cue: " + JSON.stringify(s));
    await scrollTo(9); s = await wrapState(page);
    assert.deepEqual([s.hint, s.attr], [false, null], "scrolled to the end, the cue is gone: " + JSON.stringify(s));
    await overflowBy(40);
    s = await wrapState(page);
    assert.deepEqual([s.hint, s.hintVisible, s.attr], [true, true, "right"], "40 px of overflow shows the cue: " + JSON.stringify(s));
    assert.match(await page.locator("[data-scroll-hint]").first().innerText(), /More columns to the right\. Scroll sideways to see them\./);
    if (vp.name.startsWith("tablet")) await shot(page, vp.name, "03-overflow-40px-cue.png", "the items table forced to overflow by 40 px: a column is hidden, so the edge shadow and the line show", ".takeoff-items-table-scroll");
    await scrollTo(20); s = await wrapState(page);
    assert.equal(s.hint, true, "20 px still hidden, cue stays: " + JSON.stringify(s));
    await scrollTo(33); s = await wrapState(page);
    assert.equal(s.hint, false, "7 px left is within the tolerance of the end, cue gone: " + JSON.stringify(s));
    await scrollTo(40); s = await wrapState(page);
    assert.equal(s.hint, false, "at the end, cue gone");
    found["past the tolerance"] = "9 px and 40 px show the cue; it goes at the end and within " + TOLERANCE + " px of the end";
    await resetWrap();

    evidence.checks.push({ viewport: vp.name, found, organic });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 700));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.source.changes = evidence.source.changes ?? "";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("T-03 scroll cue tolerance PASS");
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
