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
const resultPath = join(browserDir, "design-first-screen.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.design.first-screen/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/architect/ArchitectWorkspace.tsx",
  "src/studio/architect/architect.css",
  "src/studio/architect/alterationStagePreview.css",
  "src/studio/designFirstScreen.test.ts"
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


// Design > Architectural workspace, first screen: how much of the plan and the 3D model is on screen when the workspace opens, and that the controls still work.
// --measure records the numbers only (used on the unchanged code to get the "before" figures).
const MEASURE_ONLY = process.argv.includes("--measure");
evidence.mode = MEASURE_ONLY ? "measure-only" : "acceptance";
evidence.measurements = [];
// Measured on the unchanged code (4df895ac) with the labelled demonstration design: the first screen as the workspace opens.
const BEFORE = {
  "desktop-1280x800": { planTop: 634, planVisible: 121, above: 454, header: 114 },
  "tablet-834x1112": { planTop: 664, planVisible: 360, above: 484, header: 109 },
};

const FIRST_SCREEN = () => {
  const winH = innerHeight, usableBottom = winH - 45;
  const scroller = document.querySelector(".workspace-central-content");
  const pageTop = scroller ? Math.round(scroller.getBoundingClientRect().top) : 0;
  const clipOf = (el) => {
    let top = 0, bottom = usableBottom;
    for (let node = el?.parentElement; node && node !== document.documentElement; node = node.parentElement) {
      if (/(auto|scroll|hidden)/.test(getComputedStyle(node).overflowY)) { const nr = node.getBoundingClientRect(); top = Math.max(top, nr.top); bottom = Math.min(bottom, nr.bottom); }
    }
    return { top, bottom };
  };
  const boxOf = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect(), clip = clipOf(el);
    return { top: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width), visible: Math.max(0, Math.round(Math.min(r.bottom, clip.bottom) - Math.max(r.top, clip.top))), above: Math.max(0, Math.round(r.top - pageTop)) };
  };
  const row = (sel) => { const el = document.querySelector(sel); if (!el || el.closest("[hidden]")) return null; const r = el.getBoundingClientRect(); return r.height > 0 ? Math.round(r.height) : null; };
  return {
    window: { w: innerWidth, h: winH }, pageTop, usableBottom,
    plan: boxOf(document.querySelector("svg.architect-plan")),
    model3d: boxOf(document.querySelector('canvas[aria-label="Live architectural 3D model"]')),
    rows: { header: row(".architect-header"), tabs: row(".arch-tabs"), preview: row(".alteration-stage-preview"), toolbar: row(".arch-toolbar"), precision: row(".arch-precision") },
    topRows: [...document.querySelectorAll(".architect-workspace [data-top-row]")].map((r) => ({ id: r.getAttribute("data-top-row"), collapsed: r.getAttribute("data-collapsed") === "true", h: Math.round(r.getBoundingClientRect().height) })),
    summary: (document.querySelector(".architect-header")?.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, 160),
  };
};

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) errors.push(m.text()); });
    const found = {};
    const resetScroll = async () => { await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll("*")) if (el.scrollTop > 0) el.scrollTop = 0; }); await page.waitForTimeout(450); };
    const measure = async (label) => { await page.waitForTimeout(900); await resetScroll(); const d = await page.evaluate(FIRST_SCREEN); evidence.measurements.push({ viewport: vp.name, label, ...d }); return d; };
    const settle = async () => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2200); };
    const openDesign = async () => {
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(1500);
    };
    const wallCount = async () => Number(/(\d+) walls/.exec(await page.locator(".architect-header").innerText())?.[1] ?? -1);

    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await settle();
    await openDesign();
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(2500);

    // 1. The first screen as the workspace opens.
    let m = await measure("as it opens");
    found["as it opens"] = "plan starts at y " + m.plan.top + ", " + m.plan.visible + " px of " + m.plan.h + " on the first screen, " + m.plan.above + " px above it; 3D model at y " + m.model3d.top + " (" + m.model3d.visible + " px visible); rows " + JSON.stringify(m.rows);
    await shot(page, vp.name, "01-first-screen.png", "Design > Architectural workspace as it opens with the demonstration design");
    if (MEASURE_ONLY) { evidence.checks.push({ viewport: vp.name, found }); evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors }); console.log("[" + vp.name + "] " + JSON.stringify(found)); await context.close(); continue; }

    const before = BEFORE[vp.name];
    assert.equal(m.topRows.map((r) => r.id).sort().join(","), "design-header,design-tools", "the header and the tool rows are collapsible rows: " + JSON.stringify(m.topRows));
    assert.ok(m.topRows.every((r) => !r.collapsed), "both rows start expanded: nothing is hidden by default");
    assert.ok(m.plan.top <= before.planTop - 60, "the plan starts at least 60 px higher with nothing collapsed: " + m.plan.top + " vs " + before.planTop);
    assert.ok(m.rows.header <= before.header - 30, "the header is at least 30 px shorter: " + m.rows.header + " vs " + before.header);
    found["gain by default"] = "plan top " + before.planTop + " -> " + m.plan.top + "; visible " + before.planVisible + " -> " + m.plan.visible + " px; above " + before.above + " -> " + m.plan.above;
    const defaultTop = m.plan.top;

    // 2. The header's Backup button still works, and the header collapses with a real click and stays collapsed after a reload.
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Backup", exact: true }).click()]);
    assert.equal(download.suggestedFilename(), "architect-design-backup.json");
    await page.getByRole("button", { name: /^Collapse design header/ }).click();
    m = await measure("header collapsed");
    assert.ok(m.topRows.find((r) => r.id === "design-header").collapsed);
    assert.ok(m.plan.top <= defaultTop - 20, "collapsing the header moves the plan up: " + defaultTop + " -> " + m.plan.top);
    const headerCollapsedTop = m.plan.top;
    await shot(page, vp.name, "02-header-collapsed.png", "The sketch header collapsed to a thin bar");
    await page.reload({ waitUntil: "domcontentloaded" }); await settle(); await openDesign();
    m = await measure("after reload, header collapsed");
    assert.ok(m.topRows.find((r) => r.id === "design-header").collapsed, "a collapsed header stays collapsed after a reload");
    found["header"] = "Backup works; collapses with a click (plan top " + defaultTop + " -> " + headerCollapsedTop + "); stays collapsed after a reload";

    // 3. The tool rows collapse; the tools stay mounted (the W shortcut still picks Wall); expanded again, a real wall can be drawn with real clicks.
    await page.getByRole("button", { name: /^Collapse drawing tools/ }).click();
    m = await measure("header and tools collapsed");
    const bothTop = m.plan.top;
    assert.ok(bothTop <= headerCollapsedTop - 40, "collapsing the tool rows moves the plan up again: " + headerCollapsedTop + " -> " + bothTop);
    await shot(page, vp.name, "03-header-and-tools-collapsed.png", "Header and tool rows both collapsed: the plan and the 3D model have the room");
    // The shortcuts belong to the workspace, so put focus inside it first: a click on an empty corner of the plan.
    await page.locator("svg.architect-plan").click({ position: { x: 6, y: 6 } });
    await page.keyboard.press("w");
    await page.waitForTimeout(300);
    assert.equal(await page.getByRole("button", { name: /^Wall/, includeHidden: true }).first().getAttribute("aria-pressed"), "true", "the W shortcut still picks Wall while the tool rows are collapsed");
    await page.reload({ waitUntil: "domcontentloaded" }); await settle(); await openDesign();
    m = await measure("after reload, both collapsed");
    assert.deepEqual(m.topRows.map((r) => r.collapsed), [true, true], "both collapsed rows stay collapsed after a reload: " + JSON.stringify(m.topRows));
    await page.getByRole("button", { name: /^Expand drawing tools/ }).click();
    await page.getByRole("button", { name: /^Expand design header/ }).click();
    m = await measure("both expanded again");
    assert.ok(m.topRows.every((r) => !r.collapsed));
    // After a reload the status line under the title reads Saved design workspace instead of Demonstration design loaded, which wraps differently: allow that.
    assert.ok(Math.abs(m.plan.top - defaultTop) <= 14, "expanding both returns the plan to its default place: " + m.plan.top + " vs " + defaultTop + " (header text: " + m.summary + ")");
    const walls0 = await wallCount();
    await page.getByRole("button", { name: /^Wall/ }).first().click();
    assert.equal(await page.getByRole("button", { name: /^Wall/ }).first().getAttribute("aria-pressed"), "true");
    const svg = page.locator("svg.architect-plan");
    await svg.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(500);
    const box = await svg.boundingBox();
    const p1 = { x: box.x + box.width * 0.30, y: box.y + box.height * 0.80 }, p2 = { x: box.x + box.width * 0.60, y: box.y + box.height * 0.80 };
    await page.mouse.click(p1.x, p1.y); await page.waitForTimeout(250);
    await page.mouse.click(p2.x, p2.y); await page.waitForTimeout(250);
    await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    await page.evaluate(() => window.scrollTo(0, 0)); await resetScroll();
    const walls1 = await wallCount();
    assert.equal(walls1, walls0 + 1, "two real clicks on the plan draw one wall: " + walls0 + " -> " + walls1);
    found["tools"] = "collapse hides the rows but the W shortcut still picks Wall; both stay collapsed after a reload; expanded again, two clicks draw a wall (" + walls0 + " -> " + walls1 + ")";

    evidence.checks.push({ viewport: vp.name, found, before, after: { defaultTop, headerCollapsedTop, bothTop } });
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
  console.log(MEASURE_ONLY ? "Design first screen measured" : "Design first screen PASS");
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
