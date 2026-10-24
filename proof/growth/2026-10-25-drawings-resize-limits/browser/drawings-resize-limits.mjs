import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "drawings-resize-limits.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.drawings.resize-limits/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/sheetsLayout.ts",
  "src/studio/SheetsResize.tsx",
  "src/studio/sheetsLayout.css",
  "src/studio/sheetsLayout.test.ts",
  "src/studio/SheetManager.tsx",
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


const KEY = "xray:sheets-layout:v1";
const FIXTURE = "proof/growth/2026-10-25-drawings-resizable-plan/fixture/Synthetic-14-Sheet-Set.pdf";
const fixture = readFileSync(join(repoRoot, FIXTURE));
evidence.fixtures = { "Synthetic-14-Sheet-Set.pdf": { path: FIXTURE, sha256: sha(fixture) } };
const BLANK_LIMIT = 40; // the plan keeps 16 px of margin on each side; a box any emptier than this is wasting space

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    const found = {};
    const settle = async () => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2000); };
    const showDrawings = async () => { await page.getByRole("button", { name: "Drawings", exact: true }).first().click(); await page.waitForSelector("img.document-source-page"); await page.waitForTimeout(1500); };
    const measure = () => page.evaluate(() => {
      const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), w: Math.round(b.width) }; };
      const q = (s) => document.querySelector(s);
      const bar = q('[role="separator"][aria-label="Resize the plan"]'), box = q(".sheets-document-preview");
      return {
        scroller: r(q(".workspace-central-content")), heading: r(q(".pane-heading-row")), plan: r(box), img: r(q("img.document-source-page")), viewport: r(q(".document-preview-viewport")),
        bar: r(bar), now: Number(bar?.getAttribute("aria-valuenow")), max: Number(bar?.getAttribute("aria-valuemax")), min: Number(bar?.getAttribute("aria-valuemin")),
        summary: r(q(".drawing-sheet-manager > summary")), registerOpen: q(".drawing-sheet-manager")?.open ?? null, listBar: r(q('[role="separator"][aria-label="Resize the sheet list"]')),
        h1: q(".pane-heading-row h1")?.textContent ?? null,
        controls: r([...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Sheet controls")),
        archive: r([...document.querySelectorAll("button")].find((b) => /^Archive/.test(b.textContent.trim()) && !/^Archived/.test(b.textContent.trim()))),
        group: r([...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Group by discipline")),
        archivedTab: r([...document.querySelectorAll("button")].find((b) => /^Archived \(/.test(b.textContent.trim()))),
      };
    });
    const handle = page.locator('[role="separator"][aria-label="Resize the plan"]');
    const centre = () => handle.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const drag = async (dy) => {
      await centre(); await page.waitForTimeout(250);
      const b = await handle.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
      await page.mouse.move(x, y); await page.mouse.down();
      for (let i = 1; i <= 12; i++) await page.mouse.move(x, y + (dy * i) / 12);
      await page.mouse.up(); await page.waitForTimeout(500);
    };
    const near = (actual, expected, tolerance, what) => assert.ok(Math.abs(actual - expected) <= tolerance, what + ": " + actual + " is not within " + tolerance + " of " + expected);
    const fills = (m, what) => {
      const blank = m.viewport.h - m.img.h;
      assert.ok(blank <= BLANK_LIMIT, what + ": the plan fills its box (blank " + blank + " px): " + JSON.stringify({ viewport: m.viewport, img: m.img }));
      assert.ok(m.viewport.w - m.img.w <= BLANK_LIMIT, what + ": the plan fills the width: " + JSON.stringify({ viewport: m.viewport, img: m.img }));
    };

    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await settle();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: "Synthetic-14-Sheet-Set.pdf", mimeType: "application/pdf", buffer: fixture });
    await page.waitForTimeout(3500);
    await showDrawings();

    // 1. First screen: the plan comes first, and where its bar and the register are.
    let m = await measure();
    assert.ok(m.heading.top < m.plan.top && m.plan.top < m.summary.top, "heading, then the plan, then Manage sheets: " + JSON.stringify([m.heading.top, m.plan.top, m.summary.top]));
    assert.ok(m.img.top < m.scroller.bottom - 200, "the plan is on the first screen without scrolling: " + JSON.stringify({ imgTop: m.img.top, scrollerBottom: m.scroller.bottom }));
    assert.equal(m.registerOpen, true, "the register is still open for a multi-page drawing");
    assert.ok(m.controls && m.controls.top >= m.scroller.top && m.controls.bottom <= m.scroller.bottom, "the Sheet controls button is on the first screen: " + JSON.stringify({ controls: m.controls, scroller: m.scroller }));
    if (vp.name.startsWith("tablet")) {
      assert.ok(m.bar.bottom <= m.scroller.bottom, "on tablet the plan's resize bar is reachable without scrolling: " + JSON.stringify({ bar: m.bar, scroller: m.scroller }));
      assert.ok(m.summary.bottom <= m.scroller.bottom, "and the Manage sheets line is one tap away: " + JSON.stringify({ summary: m.summary, scroller: m.scroller }));
    }
    found["sheet controls button"] = "on the first screen at y " + m.controls.top + "-" + m.controls.bottom;
    found["first screen"] = "scroller " + m.scroller.top + "-" + m.scroller.bottom + "; plan " + m.plan.top + "-" + m.plan.bottom + "; bar " + m.bar.top + "-" + m.bar.bottom + (m.bar.bottom <= m.scroller.bottom ? " (on the first screen)" : " (below the first screen)") + "; Manage sheets line at " + m.summary.top + (m.summary.bottom <= m.scroller.bottom ? " (on the first screen)" : " (below the first screen)");
    await shot(page, vp.name, "01-first-screen.png", "the first screen of Sheets & files: the plan comes first" + (vp.name.startsWith("tablet") ? ", with its resize bar and the Manage sheets line still on screen" : ", with the Manage sheets register below it"));
    const first = m;
    const maxAtDefault = m.max;

    // 2. End goes to what the plan can use at this width, not to 2400, and the plan fills the box.
    await centre(); await handle.focus();
    await page.keyboard.press("End");
    await page.waitForTimeout(500);
    m = await measure();
    assert.ok(m.max < 1200, "the bar's largest size is what the plan can use, not 2400: " + m.max);
    assert.equal(m.now, m.max, "End reaches the bar's largest size");
    assert.equal(m.max, maxAtDefault, "the largest size does not change with the box height (no flicker): " + m.max + " vs " + maxAtDefault);
    near(m.plan.h, m.max, 2, "the box is that tall");
    fills(m, "at End");
    found["End"] = "box " + m.plan.h + " px (the bar's maximum " + m.max + "); the plan is " + m.img.w + "x" + m.img.h + " in a " + m.viewport.w + "x" + m.viewport.h + " area";
    await centre();
    await shot(page, vp.name, "02-end-fills-the-plan.png", "after End on the plan bar the box is exactly as tall as the plan can use and the plan fills it");
    const atEnd = m;

    // 3. A drag past the end stops at the same size; the floor is still reachable.
    await handle.dblclick(); await page.waitForTimeout(400);
    m = await measure();
    assert.equal(m.now, Math.min(640, m.max), "double-click resets to 640 px, or to the most the plan can use if that is less");
    await drag(600);
    m = await measure();
    assert.equal(m.now, atEnd.max, "a long drag down stops at the bar's maximum: " + JSON.stringify({ now: m.now, max: atEnd.max }));
    near(m.plan.h, atEnd.max, 2, "the box stopped growing");
    await centre(); await handle.focus();
    await page.keyboard.press("Home");
    await page.waitForTimeout(400);
    m = await measure();
    assert.equal(m.now, 240, "Home still goes to the 240 px floor");
    assert.equal(m.max, maxAtDefault, "and the largest size is unchanged with the small box: " + m.max + " vs " + maxAtDefault);
    near(m.plan.h, 240, 2, "a person can still make the box smaller than the plan");
    assert.ok(m.img.h < atEnd.img.h, "and the plan shrinks with it");
    found["drag and floor"] = "a drag past the end stops at " + atEnd.max + "; Home gives " + m.plan.h + " px";
    await handle.dblclick(); await page.waitForTimeout(300);

    // 4. A saved 99999 (kept as 2400) is shown at what the plan can use, not as a 2400 px blank box; the saved value is not rewritten.
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ listHeight: 300, planHeight: 99999 })), KEY);
    await page.reload({ waitUntil: "domcontentloaded" });
    await settle(); await showDrawings();
    m = await measure();
    assert.equal(m.now, m.max, "a saved 99999 is applied as the bar's maximum: " + JSON.stringify({ now: m.now, max: m.max }));
    assert.equal(m.max, atEnd.max, "the same maximum as before");
    near(m.plan.h, m.max, 2, "the box is not 2400 px tall");
    fills(m, "with a saved 99999");
    assert.equal(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY)).planHeight, 99999, "reading the saved size does not rewrite it");
    found["saved 99999"] = "shown as " + m.plan.h + " px (maximum " + m.max + "), saved value untouched";
    await page.evaluate((k) => localStorage.removeItem(k), KEY);

    // 5. The register is still there under the plan and still works.
    await page.reload({ waitUntil: "domcontentloaded" });
    await settle(); await showDrawings();
    const before = await measure();
    assert.ok(!(before.archive.bottom <= before.scroller.bottom), "before the tap the register's Archive button is below the first screen: " + JSON.stringify({ archive: before.archive, scroller: before.scroller }));
    await page.getByRole("button", { name: "Sheet controls", exact: true }).click();
    await page.waitForTimeout(500);
    m = await measure();
    const inView = (box) => box && box.top >= m.scroller.top - 2 && box.bottom <= m.scroller.bottom;
    assert.ok(inView(m.archive), "after one tap the Archive button is on screen: " + JSON.stringify({ archive: m.archive, scroller: m.scroller }));
    assert.ok(inView(m.group), "and Group by discipline: " + JSON.stringify({ group: m.group, scroller: m.scroller }));
    assert.ok(inView(m.archivedTab), "and the Archived tab: " + JSON.stringify({ tab: m.archivedTab, scroller: m.scroller }));
    assert.ok(Math.abs(m.summary.top - m.scroller.top) <= 6, "the register is brought to the top of the page: " + JSON.stringify({ summary: m.summary, scroller: m.scroller }));
    found["one tap to the register"] = "Archive at y " + m.archive.top + ", Group by discipline at y " + m.group.top + ", Archived tab at y " + m.archivedTab.top + " (page area " + m.scroller.top + "-" + m.scroller.bottom + ")";
    await shot(page, vp.name, "03-register-under-the-plan.png", "after one tap on Sheet controls the register is at the top of the page with Archive, Group by discipline and the Archived tab on screen");
    await page.getByRole("button", { name: "View page 3", exact: true }).click();
    await page.waitForTimeout(1200);
    m = await measure();
    assert.equal(m.h1, "Sheet 3", "View page 3 on the register changes the sheet: " + m.h1);
    assert.ok(m.summary.top > m.plan.bottom, "the register stays under the plan");
    found["register"] = "still open under the plan; View page 3 switches the sheet to " + m.h1;

    evidence.checks.push({ viewport: vp.name, found, firstScreen: { scroller: first.scroller, plan: first.plan, bar: first.bar, summary: first.summary }, atEnd: { max: atEnd.max, plan: atEnd.plan, img: atEnd.img } });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 800));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.source.changes = evidence.source.changes ?? "";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Drawings resize limits PASS");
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
