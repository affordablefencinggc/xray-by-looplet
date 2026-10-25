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
const resultPath = join(browserDir, "takeoff-first-screen.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.takeoff.first-screen/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/Studio.tsx",
  "src/studio/AdjustableTopRow.tsx",
  "src/studio/topRowPersistence.ts",
  "src/studio/PrintedScaleAction.tsx",
  "src/studio/workspacePanels.css",
  "src/styles.css",
  "src/studio/measureFirstScreen.test.ts"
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


// Takeoff > Measure, first screen: how much of the plan is on screen when the screen opens, and that the controls still work.
// --measure records the numbers only (used on the unchanged code to get the "before" figures).
const MEASURE_ONLY = process.argv.includes("--measure");
const FIXTURE = "proof/growth/2026-10-25-plan-trace-locked-scale/fixture/Synthetic-Unscaled-Plan.pdf";
const fixture = readFileSync(join(repoRoot, FIXTURE));
evidence.fixtures = { "Synthetic-Unscaled-Plan.pdf": { path: FIXTURE, sha256: sha(fixture) } };
evidence.mode = MEASURE_ONLY ? "measure-only" : "acceptance";
evidence.measurements = [];
// Measured on the unchanged code (9bfce5bd) with this fixture, scale not set: the first screen as it opens.
const BEFORE = {
  "desktop-1280x800": { planTop: 640, planVisible: 115, above: 472 },
  "tablet-834x1112": { planTop: 621, planVisible: 446, above: 453 },
};

const FIRST_SCREEN = () => {
  const winH = innerHeight, usableBottom = winH - 45;
  const scroller = document.querySelector(".workspace-central-content");
  const pageTop = scroller ? Math.round(scroller.getBoundingClientRect().top) : 0;
  const vp = document.querySelector(".measure-document-preview .document-preview-viewport");
  const r = vp ? vp.getBoundingClientRect() : null;
  let clipTop = 0, clipBottom = usableBottom;
  for (let node = vp?.parentElement; node && node !== document.documentElement; node = node.parentElement) {
    if (/(auto|scroll|hidden)/.test(getComputedStyle(node).overflowY)) { const nr = node.getBoundingClientRect(); clipTop = Math.max(clipTop, nr.top); clipBottom = Math.min(clipBottom, nr.bottom); }
  }
  const main = document.querySelector(".measure-main-column"), inspector = document.querySelector(".measure-inspector");
  const tools = document.querySelector('[data-top-row="measure-tools"]');
  const toolsRow = tools ?? document.querySelector("fieldset.measure-tools");
  return {
    window: { w: innerWidth, h: winH }, pageTop, usableBottom,
    plan: r ? { top: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width), visible: Math.max(0, Math.round(Math.min(r.bottom, clipBottom) - Math.max(r.top, clipTop))), above: Math.max(0, Math.round(r.top - pageTop)) } : null,
    notices: main ? [...main.querySelectorAll(":scope > .integrity-notice")].map((n) => ({ role: n.getAttribute("role"), text: n.innerText.replace(/\s+/g, " ").trim().slice(0, 600), h: Math.round(n.getBoundingClientRect().height) })) : [],
    printedInMain: main ? Boolean(main.querySelector(".printed-scale-action")) : null,
    printedInInspector: inspector ? Boolean(inspector.querySelector(".printed-scale-action")) : null,
    toolsCollapsed: tools ? tools.getAttribute("data-collapsed") === "true" : null,
    toolsHasTopRow: Boolean(tools),
    toolsH: toolsRow ? Math.round(toolsRow.getBoundingClientRect().height) : null,
  };
};

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) errors.push(m.text()); });
    const found = {};
    const resetScroll = async () => { await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0; }); await page.waitForTimeout(450); };
    const measure = async (label) => { await page.waitForTimeout(900); await resetScroll(); const d = await page.evaluate(FIRST_SCREEN); evidence.measurements.push({ viewport: vp.name, label, ...d }); return d; };
    const settle = async () => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2200); };
    const openTakeoff = async () => { await page.getByRole("button", { name: "Takeoff", exact: true }).first().click(); await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor(); await page.waitForTimeout(700); };
    const toolsRow = page.locator('[data-top-row="measure-tools"]');

    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await settle();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: "Synthetic-Unscaled-Plan.pdf", mimeType: "application/pdf", buffer: fixture });
    await page.waitForTimeout(3500);
    await openTakeoff();

    // 1. The first screen as it opens, scale not set.
    let m = await measure("scale not set, as it opens");
    found["scale not set"] = "plan starts at y " + m.plan.top + ", " + m.plan.visible + " px of " + m.plan.h + " on the first screen, " + m.plan.above + " px above it; " + m.notices.length + " notice(s); tools " + (m.toolsHasTopRow ? (m.toolsCollapsed ? "collapsed" : "expanded") : "not in a collapsible row");
    await shot(page, vp.name, "01-first-screen-scale-not-set.png", "Takeoff > Measure as it opens, scale not set");
    if (MEASURE_ONLY) {
      // Like for like with the acceptance journey: lock the scale the same way (the printed-scale card, wherever it is) and measure again.
      const printed = page.locator(".printed-scale-action");
      await printed.getByLabel("Printed scale denominator").fill("100");
      await printed.getByRole("button", { name: "Apply printed scale" }).click();
      await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
      const locked = await measure("scale locked from the printed-scale card");
      found["scale locked"] = "plan starts at y " + locked.plan.top + ", " + locked.plan.visible + " px visible, " + locked.plan.above + " px above; tools " + locked.toolsH + " px tall";
      evidence.checks.push({ viewport: vp.name, found }); evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors }); console.log("[" + vp.name + "] " + JSON.stringify(found)); await context.close(); continue; }

    const before = BEFORE[vp.name];
    assert.equal(m.notices.length, 1, "one merged notice above the plan, not two cards: " + JSON.stringify(m.notices));
    assert.match(m.notices[0].text, /Set the scale to start measuring/);
    assert.match(m.notices[0].text, /Lock a calibration tied to the active source drawing and sheet/, "the lineage message is kept in the merged notice");
    assert.equal(m.notices[0].role, "alert", "a drawing-lineage problem keeps the alert role");
    assert.ok(await page.locator(".measure-main-column").getByRole("button", { name: "Review drawing register" }).count() === 1, "the Review drawing register button is still there");
    assert.equal(m.printedInMain, false, "the printed-scale card is no longer above the plan");
    assert.equal(m.printedInInspector, true, "the printed-scale card is in the Calibration column");
    assert.equal(m.toolsHasTopRow, true, "the tool row is in a collapsible row");
    assert.equal(m.toolsCollapsed, true, "the tool row starts collapsed while the scale is not set");
    assert.ok(m.plan.top <= before.planTop - 100, "the plan starts at least 100 px higher: " + m.plan.top + " vs " + before.planTop);
    assert.ok(m.plan.visible >= before.planVisible + 100, "at least 100 px more of the plan is on the first screen: " + m.plan.visible + " vs " + before.planVisible);
    found["gain"] = "plan top " + before.planTop + " -> " + m.plan.top + "; visible " + before.planVisible + " -> " + m.plan.visible + " px; above " + before.above + " -> " + m.plan.above;
    const collapsedTop = m.plan.top;

    // 2. The collapsed row opens with a real click, the plan moves down by the row's height, and the choice survives a reload.
    await page.getByRole("button", { name: /^Expand measurement tools/ }).click();
    await page.waitForTimeout(500);
    m = await measure("tools expanded by click");
    assert.equal(m.toolsCollapsed, false);
    assert.ok(m.plan.top > collapsedTop + 20, "expanding the tool row pushes the plan down: " + collapsedTop + " -> " + m.plan.top);
    assert.ok(await page.getByRole("button", { name: /^Run/ }).first().isVisible(), "the Run tool is visible once expanded");
    await shot(page, vp.name, "02-tools-expanded-scale-not-set.png", "The tool row expanded by hand before the scale is set: the tools are disabled until the scale is locked");
    await page.reload({ waitUntil: "domcontentloaded" }); await settle(); await openTakeoff();
    m = await measure("after reload, expanded");
    assert.equal(m.toolsCollapsed, false, "an expanded tool row stays expanded after a reload");
    await page.getByRole("button", { name: /^Collapse measurement tools/ }).click();
    await page.waitForTimeout(500);
    await page.reload({ waitUntil: "domcontentloaded" }); await settle(); await openTakeoff();
    m = await measure("after reload, collapsed");
    assert.equal(m.toolsCollapsed, true, "a collapsed tool row stays collapsed after a reload");
    found["collapse state"] = "expand and collapse by click; each survives a reload";

    // 3. The printed-scale card, now in Calibration, still locks the scale; the tool row opens by itself and Run works.
    const card = page.locator(".measure-inspector .printed-scale-action");
    await card.scrollIntoViewIfNeeded();
    await card.getByLabel("Printed scale denominator").fill("100");
    await card.getByRole("button", { name: "Apply printed scale" }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
    await page.waitForTimeout(700);
    m = await measure("scale locked from the Calibration card");
    assert.equal(m.toolsCollapsed, false, "the tool row opens by itself when the scale is locked");
    assert.equal(m.notices.filter((n) => /Set the scale|Measurement paused/.test(n.text)).length, 0, "the notice is gone once the scale is locked: " + JSON.stringify(m.notices));
    const ready = page.locator(".measure-main-column .printed-scale-ready");
    assert.equal(await ready.count(), 1, "the Scale set card stays above the plan");
    assert.match(await ready.innerText(), /Scale set: 1:100/);
    await page.getByRole("button", { name: "Measure a run" }).click();
    assert.equal(await page.getByRole("button", { name: /^Run/ }).first().getAttribute("aria-pressed"), "true", "Measure a run selects the Run tool");
    found["printed scale"] = "applied from Calibration: scale locked, tool row opened by itself, Measure a run selects Run";
    await shot(page, vp.name, "03-scale-locked-tools-open.png", "After applying the printed scale from the Calibration card: the tool row has opened by itself and Run is selected");

    // 4. Collapsing the row after the scale is locked still works and gives the plan the room; the tools stay mounted (keyboard shortcuts keep working).
    await page.getByRole("button", { name: /^Collapse measurement tools/ }).click();
    await page.waitForTimeout(500);
    const collapsedLocked = await measure("scale locked, tools collapsed");
    assert.equal(collapsedLocked.toolsCollapsed, true);
    await page.keyboard.press("Escape");
    await page.mouse.click(5, 5);
    await page.keyboard.press("a");
    await page.waitForTimeout(300);
    // Collapsed, the row is hidden from the page but stays mounted, so the button is read with includeHidden.
    const areaPressed = await page.getByRole("button", { name: /^Area/, includeHidden: true }).first().getAttribute("aria-pressed");
    assert.equal(areaPressed, "true", "the A shortcut still selects Area while the tool row is collapsed");
    found["locked and collapsed"] = "plan starts at y " + collapsedLocked.plan.top + ", " + collapsedLocked.plan.visible + " px visible; the A shortcut still selects Area";
    await page.getByRole("button", { name: /^Expand measurement tools/ }).click();
    await page.waitForTimeout(400);
    const lockedOpen = await measure("scale locked, tools expanded");
    found["scale locked"] = "plan starts at y " + lockedOpen.plan.top + ", " + lockedOpen.plan.visible + " px visible on the first screen";

    // 5. The tool row still sticks to the top of the scrolling area when the column scrolls (the row, not the fieldset, is what sticks now).
    const sticky = await page.evaluate(async () => {
      const row = document.querySelector('[data-top-row="measure-tools"]');
      let el = row.parentElement, scroller = null;
      for (; el && el !== document.documentElement; el = el.parentElement) { const cs = getComputedStyle(el); if (/(auto|scroll|hidden)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 10) { scroller = el; break; } }
      if (!scroller) return { scroller: null };
      const scrollerTop = Math.round(scroller.getBoundingClientRect().top), before = Math.round(row.getBoundingClientRect().top);
      scroller.scrollTop = Math.min(scroller.scrollHeight - scroller.clientHeight, 220);
      await new Promise((resolve) => setTimeout(resolve, 350));
      const after = Math.round(row.getBoundingClientRect().top), scrolled = Math.round(scroller.scrollTop);
      scroller.scrollTop = 0;
      return { scroller: String(scroller.className).slice(0, 40), scrolled, before, after, scrollerTop };
    });
    evidence.measurements.push({ viewport: vp.name, label: "tool row sticks while the column scrolls", sticky });
    assert.ok(sticky.scroller, "a scrolling column was found for the tool row");
    assert.ok(sticky.scrolled > 50, "the column scrolled: " + JSON.stringify(sticky));
    assert.ok(sticky.after >= sticky.scrollerTop - 14 && sticky.after <= sticky.scrollerTop + 24, "the tool row stays at the top of the scrolling area: " + JSON.stringify(sticky));
    found["sticky"] = "scrolled " + sticky.scrolled + " px; the tool row moved from y " + sticky.before + " to y " + sticky.after + " (area top y " + sticky.scrollerTop + ")";
    await page.waitForTimeout(300);

    evidence.checks.push({ viewport: vp.name, found, before, after: { planTop: collapsedTop } });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found, null, 1));
    await context.close();
  }
  if (!MEASURE_ONLY) assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.source.changes = evidence.source.changes ?? "";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log(MEASURE_ONLY ? "Takeoff first screen measured" : "Takeoff first screen PASS");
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
